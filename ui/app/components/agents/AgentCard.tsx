/**
 * One agent as a colleague: what it does, when it acts, how far it may go, how it has been doing.
 * Every card has the same anatomy (Gestalt similarity) so success rate and last run compare at a glance,
 * whatever the data state; "—" means no data, never zero. Figures come from the agent's workflow
 * executions; the footer line from its App State heartbeat.
 */
import React, { useState } from "react";
import { Flex, Grid, Surface, Divider } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import { Chip, ProgressBar } from "@dynatrace/strato-components/content";
import { Button } from "@dynatrace/strato-components/buttons";
import { AppLink } from "@dynatrace/strato-components/navigation";
import { Sparkline } from "@dynatrace/strato-components/charts";
import { showToast } from "@dynatrace/strato-components/notifications";
import {
  AiIcon,
  ArrowRightIcon,
  CheckmarkIcon,
  ClockIcon,
  ConnectorIcon,
  DocumentIcon,
  DocumentStackIcon,
  EventIcon,
  ExternalLinkIcon,
  InformationIcon,
  OneAgentIcon,
  PlayIcon,
  RepairIcon,
  TargetFilledIcon,
  WarningIcon,
} from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { workflowsClient } from "@dynatrace-sdk/client-automation";
import { LevelChip } from "../ui";
import { ago, clock } from "../format";

/** "just now" under a minute, otherwise the shared relative time. */
const since = (iso: string) => (Date.now() - Date.parse(iso) < 60_000 ? "just now" : ago(iso));
import type { AgentInfo } from "../../core/agents";
import type { AgentHeartbeat } from "../../core/model";
import { rateText, runtimeText, successRate, type Bucket } from "./executionStats";
import type { WfInfo, WfRun } from "./useAgentWorkflows";

/**
 * Dynatrace Workflows app. The navigation SDK takes a page token (declared in the target app's manifest),
 * not a route, and no token for a single workflow is documented, so the link opens the app, not the workflow.
 */
const WORKFLOWS_APP = "dynatrace.automations";

const ICONS: Record<string, React.ReactNode> = {
  "incident-commander": <EventIcon />,
  "sre-agent": <AiIcon />,
  "slo-agent": <TargetFilledIcon />,
  "governance-agent": <DocumentStackIcon />,
  "postmortem-agent": <DocumentIcon />,
  "coverage-agent": <OneAgentIcon />,
  "remediation-agent": <RepairIcon />,
  "external-agent": <ConnectorIcon />,
};

export type Origin = "acc" | "dynatrace" | "external";
export const originOf = (a: AgentInfo): Origin => (a.orchestrated ? "dynatrace" : a.id === "external-agent" ? "external" : "acc");
export const ORIGIN_TEXT: Record<Origin, string> = { acc: "ACC", dynatrace: "Dynatrace", external: "External · MCP" };

export type Tone = "working" | "waiting" | "done" | "failed" | "idle";
export const TONE_COLOR: Record<Tone, string> = {
  working: Colors.Charts.Categorical.Color08.Default,
  waiting: Colors.Text.Warning.Default,
  done: Colors.Text.Success.Default,
  failed: Colors.Text.Critical.Default,
  idle: Colors.Text.Neutral.Subdued,
};

/** State marker: filled dot, hollow when idle, diamond when failed (shape as well as colour). */
export const Dot = ({ tone, hollow }: { tone: Tone; hollow?: boolean }) => (
  <span
    aria-hidden
    style={{
      display: "inline-block",
      width: 8,
      height: 8,
      borderRadius: tone === "failed" ? 1 : "50%",
      transform: tone === "failed" ? "rotate(45deg)" : undefined,
      background: hollow ? "transparent" : TONE_COLOR[tone],
      border: `1.5px solid ${TONE_COLOR[tone]}`,
      flexShrink: 0,
    }}
  />
);

/** Where the workflow list stands: still reading, failed to read, or read. */
export type WfLoad = "loading" | "error" | "ready";

const status = (a: AgentInfo, wf: WfInfo | undefined, step: boolean, offline: boolean, load: WfLoad, hb?: AgentHeartbeat): { tone: Tone; text: string } => {
  if (!a.workflowTitle) return { tone: "idle", text: "Not connected" };
  if (offline) return hb?.lastOutcome === "error" ? { tone: "failed", text: "Last report failed" } : { tone: "idle", text: "Preview" };
  if (load === "loading") return { tone: "idle", text: "Reading workflows…" };
  if (load === "error") return { tone: "idle", text: "State unknown" };
  if (!wf) return { tone: "idle", text: "Not installed" };
  if (wf.isDeployed === false) return { tone: "waiting", text: "Not deployed" };
  if (step) return hb?.lastOutcome === "error" ? { tone: "failed", text: "Last step failed" } : { tone: "idle", text: "Step of the Commander" };
  switch (wf.lastState) {
    case "RUNNING":
      return { tone: "working", text: "Working" };
    case "PAUSED":
      return { tone: "waiting", text: "Paused" };
    case "ERROR":
      return { tone: "failed", text: "Last run failed" };
    case "SUCCESS":
      return { tone: "done", text: "Last run succeeded" };
    case "CANCELLED":
      return { tone: "idle", text: "Last run cancelled" };
    default:
      return { tone: "idle", text: "Idle" };
  }
};

const Label = ({ children }: { children: React.ReactNode }) => (
  <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued, textTransform: "uppercase", letterSpacing: "0.06em", fontSize: 11 }}>
    {children}
  </Text>
);

const Value = ({ children, color }: { children: React.ReactNode; color?: string }) => (
  <Text style={{ fontSize: 16, lineHeight: "22px", fontWeight: 600, fontVariantNumeric: "tabular-nums", color, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
    {children}
  </Text>
);

/** Executions per bucket as a Strato bar sparkline. */
const ExecSparkline = ({ buckets, width, label }: { buckets: Bucket[]; width: number; label: string }) => (
  <Sparkline
    variant="bar"
    height={28}
    color={Colors.Charts.Status.Neutral.Default}
    aria-label={label}
    data={{ name: "Executions", datapoints: buckets.map((b) => ({ start: new Date(b.start), end: new Date(b.start + width), value: b.total })) }}
  />
);

export interface AgentCardProps {
  a: AgentInfo;
  wf?: WfInfo;
  run?: WfRun;
  /** Set when this agent is a step of another agent's workflow (its executions are counted there). */
  stepOf?: string;
  hb?: AgentHeartbeat;
  offline: boolean;
  load: WfLoad;
  loadingRuns: boolean;
  rangeLabel: string;
  rangeMs: number;
  per: string;
}

export const AgentCard = ({ a, wf, run, stepOf, hb, offline, load, loadingRuns, rangeLabel, rangeMs, per }: AgentCardProps) => {
  const [busy, setBusy] = useState(false);
  const origin = originOf(a);
  const st = status(a, wf, !!stepOf, offline, load, hb);
  const own = !stepOf && !!wf && !offline;
  const r = own ? run : undefined;
  const rate = successRate(r?.success, r?.errors);
  const failures = r?.errors;
  const attention = failures !== undefined && failures > 0 && rate !== undefined && rate < 95;
  const scheduled = /^(every|daily|hourly)/i.test(a.trigger);
  const pending = own && loadingRuns && !run;
  const dash = pending ? "…" : "—";
  const buckets = r?.sample.buckets;

  const note = !a.workflowTitle
    ? "Planned: needs MCP gateway support for external servers."
    : offline
      ? "No executions in the offline preview."
      : load === "loading"
        ? "Reading the agent workflows…"
        : load === "error"
          ? "Workflow state unknown: the workflows could not be read."
          : stepOf
            ? `Step of the ${stepOf} workflow: its executions are counted on that card.`
            : !wf
              ? `“${a.workflowTitle}” is not installed. Install it with scripts/install-agents.mjs.`
              : r?.capped
                ? `Bars hidden: ${r.sample.sampled.toLocaleString("en-US")} of ${r.total?.toLocaleString("en-US")} executions read; counts are exact.`
                : undefined;

  const start = async () => {
    if (!wf) return;
    setBusy(true);
    try {
      await workflowsClient.runWorkflow({ id: wf.id, body: { input: {}, params: { startedBy: "ACC agent catalog" } } });
      showToast({ type: "success", title: "Agent started", message: a.workflowTitle });
    } catch (e) {
      showToast({ type: "critical", title: "Could not start the agent", message: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Surface
      style={{
        padding: 16,
        display: "flex",
        flexDirection: "column",
        gap: 12,
        minWidth: 0,
        outline: attention ? `2px solid ${Colors.Border.Warning.Accent}` : undefined,
        outlineOffset: -1,
      }}
    >
      <Flex gap={12} alignItems="flex-start">
        <div
          aria-hidden
          style={{
            width: 36,
            height: 36,
            flexShrink: 0,
            borderRadius: 8,
            display: "grid",
            placeItems: "center",
            background: origin === "external" ? "transparent" : origin === "dynatrace" ? Colors.Background.Container.Primary.Emphasized : Colors.Background.Container.Neutral.Emphasized,
            border: origin === "external" ? `1px dashed ${Colors.Border.Neutral.Default}` : undefined,
          }}
        >
          {ICONS[a.id]}
        </div>
        <Flex flexDirection="column" gap={2} style={{ minWidth: 0, flex: 1 }}>
          <Flex justifyContent="space-between" alignItems="center" gap={8}>
            <Flex alignItems="center" gap={8} style={{ minWidth: 0, flex: 1 }}>
              <span title={a.name} style={{ minWidth: 0, overflow: "hidden" }}>
                <Heading level={5} style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {a.name}
                </Heading>
              </span>
              <Chip size="condensed" color={origin === "dynatrace" ? "primary" : "neutral"} style={{ flexShrink: 0 }}>
                {ORIGIN_TEXT[origin]}
              </Chip>
            </Flex>
            <Flex alignItems="center" gap={8} style={{ flexShrink: 0 }}>
              <Dot tone={st.tone} hollow={st.tone === "idle"} />
              <Text textStyle="small-emphasized" style={{ color: TONE_COLOR[st.tone], whiteSpace: "nowrap" }}>
                {st.text}
              </Text>
            </Flex>
          </Flex>
          <Text
            textStyle="small"
            style={{ color: Colors.Text.Neutral.Subdued, lineHeight: "16px", minHeight: 32, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}
          >
            {a.role}
          </Text>
        </Flex>
      </Flex>

      <Flex justifyContent="space-between" alignItems="center" gap={8}>
        <Flex alignItems="center" gap={8} style={{ color: Colors.Text.Neutral.Subdued, minWidth: 0, flex: 1 }}>
          {scheduled ? <ClockIcon /> : /^(called|step)/i.test(a.trigger) ? <ArrowRightIcon /> : <EventIcon />}
          <Text textStyle="small" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {a.trigger}
          </Text>
        </Flex>
        <Flex alignItems="center" gap={4} style={{ flexShrink: 0 }}>
          <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
            up to
          </Text>
          <LevelChip level={a.maxLevel} />
        </Flex>
      </Flex>

      <Divider />

      <Grid gridTemplateColumns="repeat(4, minmax(0, 1fr))" gap={12} style={{ alignItems: "start" }}>
        <Flex flexDirection="column" gap={2} style={{ minWidth: 0 }}>
          <Label>Last</Label>
          <Value>{own && wf?.lastAt ? clock(wf.lastAt) : "—"}</Value>
        </Flex>
        <Flex flexDirection="column" gap={2} style={{ minWidth: 0 }}>
          <Label>Success</Label>
          <Value color={rate !== undefined && rate < 95 ? Colors.Text.Warning.Default : undefined}>{rate !== undefined ? rateText(rate) : dash}</Value>
          {rate !== undefined && (
            <ProgressBar value={rate} max={100} density="condensed" color={rate >= 95 ? "success" : "warning"} aria-label={`Success rate ${rateText(rate)}`} />
          )}
        </Flex>
        <Flex flexDirection="column" gap={2} style={{ minWidth: 0 }}>
          <Label>Mean time</Label>
          <Value>{r ? runtimeText(r.sample.meanSec) : dash}</Value>
        </Flex>
        <Flex flexDirection="column" gap={2} style={{ minWidth: 0 }}>
          <Label>Heartbeat</Label>
          <Value>{hb?.lastRunAt ? since(hb.lastRunAt) : "—"}</Value>
        </Flex>
      </Grid>

      <Flex alignItems="flex-end" gap={12}>
        <Flex flexDirection="column" gap={2} style={{ minWidth: 72 }}>
          <Label>Executions</Label>
          <Value>{r?.total !== undefined ? r.total.toLocaleString("en-US") : dash}</Value>
        </Flex>
        <div style={{ flex: 1, minWidth: 0, height: 28 }}>
          {buckets && !r?.capped && <ExecSparkline buckets={buckets} width={rangeMs / buckets.length} label={`${a.name}: ${per}, ${rangeLabel}`} />}
        </div>
        <Flex alignItems="center" gap={6} style={{ minWidth: 76, justifyContent: "flex-end" }}>
          {failures !== undefined && failures > 0 && <Dot tone="failed" />}
          <Text textStyle="small" style={{ color: failures ? Colors.Text.Critical.Default : Colors.Text.Neutral.Subdued, whiteSpace: "nowrap" }}>
            {failures === undefined ? "" : failures === 0 ? "no failures" : `${failures} ${failures === 1 ? "failure" : "failures"}`}
          </Text>
        </Flex>
      </Flex>

      <div style={{ minHeight: 40, display: "flex", flexDirection: "column", justifyContent: "center" }}>
      {attention ? (
        <Flex alignItems="center" gap={8} style={{ padding: "8px 12px", borderRadius: 6, background: Colors.Background.Container.Warning.Default, color: Colors.Text.Warning.Default }}>
          <span style={{ flexShrink: 0, display: "inline-flex" }}>
            <WarningIcon />
          </span>
          <Text textStyle="small">
            <strong>
              {failures} {failures === 1 ? "failure" : "failures"} in {rangeLabel.toLowerCase()}
            </strong>
            {r?.sample.lastError ? `: ${r.sample.lastError}` : ""}
          </Text>
        </Flex>
      ) : note ? (
        <Flex alignItems="center" gap={8} style={{ color: Colors.Text.Neutral.Subdued }}>
          <span style={{ flexShrink: 0, display: "inline-flex" }}>
            <InformationIcon />
          </span>
          <Text textStyle="small">{note}</Text>
        </Flex>
      ) : null}
      </div>

      <Flex justifyContent="space-between" alignItems="center" gap={8} style={{ marginTop: "auto", minHeight: 32 }}>
        <Flex alignItems="center" gap={8} style={{ minWidth: 0, flex: 1, color: Colors.Text.Neutral.Subdued }}>
          {hb?.lastMessage ? (
            <>
              <span style={{ flexShrink: 0, display: "inline-flex" }}>{hb.lastOutcome === "error" ? <WarningIcon /> : <CheckmarkIcon />}</span>
              <Text textStyle="small" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {hb.lastMessage}
              </Text>
            </>
          ) : (
            <Text textStyle="small">No heartbeat recorded yet</Text>
          )}
        </Flex>
        <Flex gap={8} alignItems="center" style={{ flexShrink: 0 }}>
          {own && !a.orchestrated && (
            <Button size="condensed" disabled={busy} onClick={() => void start()}>
              <Button.Prefix>
                <PlayIcon />
              </Button.Prefix>
              Run now
            </Button>
          )}
          {a.workflowTitle && (
            <AppLink appId={WORKFLOWS_APP}>
              <Flex alignItems="center" gap={4} style={{ whiteSpace: "nowrap" }}>
                <Text textStyle="small-emphasized">Open in Workflows</Text>
                <ExternalLinkIcon />
              </Flex>
            </AppLink>
          )}
        </Flex>
      </Flex>
    </Surface>
  );
};
