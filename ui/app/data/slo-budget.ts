/**
 * Error budget history and multi-window burn rates for one SLO (SLO screen).
 *
 * Live source: the SLO evaluation API (@dynatrace-sdk/client-service-level-objectives, scope slo:slos:read),
 * called with `customTimeframe`. Each history point is the SLO evaluated over a window of its own length
 * that ends at that time, so every point means the same thing as the budget the SLO Agent reports now.
 * Burn rates use windows of 1 h, 6 h and 24 h that end now. Verified on a tenant on 2026-12-02: ISO and
 * relative (`now-6h`) timeframes are accepted; a window without data returns status ERROR, which becomes
 * a gap, never a zero.
 *
 * Demo source: the scenario snapshot only carries today's budget and burn rate. The demo series is a
 * smooth path from a full budget to that value, labelled as demonstration data on screen.
 */
import { useEffect, useState } from "react";
import { serviceLevelObjectivesClient, serviceLevelObjectivesEvaluationClient } from "@dynatrace-sdk/client-service-level-objectives";
import { budgetRemainingPct, burnRate } from "../core/slo";
import type { SloStatus } from "../core/model";

export interface BudgetPoint {
  at: Date;
  remaining: number; // 0..100 share of the error budget left
}

export interface BurnWindow {
  label: string; // "1 h", "6 h", "24 h" or "window"
  hours: number;
  burn?: number; // undefined when the window had no data
}

export interface BudgetHistory {
  source: "slo-api" | "demo" | "none";
  windowHours: number;
  windowLabel: string; // "7-day rolling window"
  windowAssumed: boolean; // true when the window length is not known from the SLO definition
  points: BudgetPoint[];
  burns: BurnWindow[];
  loading: boolean;
  error?: string;
}

const HOUR = 3_600_000;
const POINTS = 8; // history points across one window (+1 for "now")
const SHORT_WINDOWS = [1, 6, 24];

/** "now-7d" → 168. Undefined when the expression is not a plain relative offset ending now. */
export function windowHoursOf(from?: string, to?: string): number | undefined {
  if (to && to !== "now") return undefined;
  const m = /^now-(\d+)([mhdw])$/.exec(from ?? "");
  if (!m) return undefined;
  const n = Number(m[1]);
  const unit = { m: 1 / 60, h: 1, d: 24, w: 168 }[m[2] as "m" | "h" | "d" | "w"];
  return n * unit;
}

export function windowLabelOf(hours: number): string {
  return hours % 24 === 0 ? `${hours / 24}-day rolling window` : `${hours}-hour rolling window`;
}

type Eval = { status?: string; value?: number };

async function evaluate(id: string, timeframeFrom: string, timeframeTo: string, signal: AbortSignal): Promise<Eval | undefined> {
  let r = await serviceLevelObjectivesEvaluationClient.startSloEvaluation({ body: { id, customTimeframe: { timeframeFrom, timeframeTo }, requestTimeoutMilliseconds: 8000 }, abortSignal: signal });
  for (let i = 0; i < 3 && !r.evaluationResults && r.evaluationToken; i++) {
    r = await serviceLevelObjectivesEvaluationClient.pollSloEvaluation({ evaluationToken: r.evaluationToken, requestTimeoutMilliseconds: 5000, abortSignal: signal });
  }
  return r.evaluationResults?.[0];
}

/** Runs the tasks with at most `limit` in flight. */
async function pooled<T>(tasks: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const out: T[] = [];
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++;
      out[i] = await tasks[i]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return out;
}

/** Demo window: the scenario talks about a monthly budget. */
const DEMO_WINDOW_HOURS = 30 * 24;

function demoHistory(s: SloStatus, now: number): BudgetHistory {
  const end = s.budgetRemainingPct ?? 100;
  const points: BudgetPoint[] = Array.from({ length: POINTS + 1 }, (_, k) => {
    const f = k / POINTS;
    return { at: new Date(now - (1 - f) * DEMO_WINDOW_HOURS * HOUR), remaining: Math.round((100 - (100 - end) * Math.pow(f, 1.8)) * 10) / 10 };
  });
  return {
    source: "demo",
    windowHours: DEMO_WINDOW_HOURS,
    windowLabel: "30-day window (demonstration)",
    windowAssumed: true,
   
    points,
    burns: s.burnRate !== undefined ? [{ label: "window", hours: DEMO_WINDOW_HOURS, burn: s.burnRate }] : [],
    loading: false,
  };
}

const EMPTY: BudgetHistory = { source: "none", windowHours: 7 * 24, windowLabel: "", windowAssumed: true, points: [], burns: [], loading: false };

/**
 * History and burn windows of the selected SLO. `live` must be true only when the snapshot came from the
 * SLO API (demo ids do not exist on a tenant).
 */
export function useSloBudgetHistory(slo: SloStatus | undefined, live: boolean): BudgetHistory {
  const [state, setState] = useState<BudgetHistory>(EMPTY);
  const id = slo?.id;
  const target = slo?.target;
  useEffect(() => {
    if (!slo || !id || target === undefined) {
      setState(EMPTY);
      return;
    }
    const now = Date.now();
    if (!live) {
      setState(demoHistory(slo, now));
      return;
    }
    const ctrl = new AbortController();
    setState({ ...EMPTY, source: "slo-api", loading: true });
    (async () => {
      const def = await serviceLevelObjectivesClient.getSloById({ id, abortSignal: ctrl.signal });
      const c = def.criteria?.[0];
      const known = windowHoursOf(c?.timeframeFrom, c?.timeframeTo);
      const windowHours = known ?? 7 * 24;
      const tgt = c?.target ?? target;
      const ends = Array.from({ length: POINTS + 1 }, (_, k) => now - (POINTS - k) * (windowHours / POINTS) * HOUR);
      const historyTasks = ends.map((end) => () => evaluate(id, new Date(end - windowHours * HOUR).toISOString(), new Date(end).toISOString(), ctrl.signal).catch(() => undefined));
      const burnTasks = SHORT_WINDOWS.map((h) => () => evaluate(id, `now-${h}h`, "now", ctrl.signal).catch(() => undefined));
      const results = await pooled([...historyTasks, ...burnTasks], 4);
      const hist = results.slice(0, ends.length);
      const burnRes = results.slice(ends.length);
      const ok = (e: Eval | undefined): e is { status: string; value: number } => !!e && e.status !== "ERROR" && typeof e.value === "number";
      const points: BudgetPoint[] = [];
      hist.forEach((e, i) => {
        if (ok(e)) points.push({ at: new Date(ends[i]), remaining: budgetRemainingPct(e.value, tgt) });
      });
      const burns: BurnWindow[] = SHORT_WINDOWS.map((h, i) => {
        const e = burnRes[i];
        return { label: `${h} h`, hours: h, burn: ok(e) ? burnRate(e.value, tgt) : undefined };
      });
      if (!ctrl.signal.aborted) {
        setState({ source: "slo-api", windowHours, windowLabel: windowLabelOf(windowHours), windowAssumed: known === undefined, points, burns, loading: false });
      }
    })().catch((e: unknown) => {
      if (!ctrl.signal.aborted) setState({ ...EMPTY, source: "slo-api", error: e instanceof Error ? e.message : String(e) });
    });
    return () => ctrl.abort();
    // The SLO object changes identity on every refresh; its id, target and live flag are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, target, live, slo?.budgetRemainingPct, slo?.burnRate]);
  return state;
}

export interface Projection {
  /** Burn rate used for the projection and the window it came from. */
  burn?: number;
  basis?: string;
  /** Hours until the budget reaches 0 at that burn rate; undefined when it is not on course to run out. */
  hoursLeft?: number;
  exhausted: boolean;
}

/**
 * Linear projection: at burn rate b the budget drops b × 100 % per window. It ignores errors that leave a
 * rolling window, so it is the pessimistic case. Prefers the 6 h window, then 24 h, 1 h and the full window.
 */
export function projectExhaustion(remaining: number | undefined, h: BudgetHistory, fallbackBurn?: number): Projection {
  if (remaining === undefined) return { exhausted: false };
  if (remaining <= 0) return { exhausted: true };
  const pick = ["6 h", "24 h", "1 h", "window"].map((l) => h.burns.find((b) => b.label === l && b.burn !== undefined)).find(Boolean);
  const burn = pick?.burn ?? fallbackBurn;
  const basis = pick ? (pick.label === "window" ? "the window burn rate" : `the ${pick.label} burn rate`) : fallbackBurn !== undefined ? "the window burn rate" : undefined;
  if (burn === undefined || burn <= 1) return { burn, basis, exhausted: false };
  return { burn, basis, exhausted: false, hoursLeft: (remaining / 100) * (h.windowHours / burn) };
}

export function formatHours(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${Math.floor(hours)} h ${Math.round((hours % 1) * 60)} min`;
  return `${Math.floor(hours / 24)} d ${Math.round(hours % 24)} h`;
}
