/**
 * Live time pieces for the incident and approval screens. Each ticking value is its own leaf component with its own
 * interval, so a clock never re-renders the journal around it.
 */
import React, { useEffect, useState } from "react";
import { Text } from "@dynatrace/strato-components/typography";
import { CircleFilledIcon } from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import Typography from "@dynatrace/strato-design-tokens/typography";
import type { Incident } from "../../core/model";

export const MONO: React.CSSProperties = { fontFamily: Typography.Code.Base.Default.Family, fontVariantNumeric: "tabular-nums" };

/** Current time, refreshed every `ms` milliseconds while mounted. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return now;
}

/** mm:ss below one hour, h:mm:ss above. */
export function mmss(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${String(m).padStart(2, "0")}:${r}`;
}

export const isOpen = (inc: Incident) => inc.status !== "resolved" && inc.status !== "closed";

/** Time since `from`; stops at `until` when given. */
export const Elapsed = ({ from, until, style }: { from: string; until?: string; style?: React.CSSProperties }) => {
  const now = useNow(1000);
  const end = until ? new Date(until).getTime() : now;
  return <span style={{ ...MONO, ...style }}>{mmss((end - new Date(from).getTime()) / 1000)}</span>;
};

/** Time left until `to`, never negative. */
export const Countdown = ({ to, style }: { to: string; style?: React.CSSProperties }) => {
  const now = useNow(1000);
  return <span style={{ ...MONO, ...style }}>{mmss((new Date(to).getTime() - now) / 1000)}</span>;
};

/** "LIVE" marker for an open incident. */
export const LiveMark = () => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: Colors.Text.Critical.Default }}>
    <CircleFilledIcon size="small" />
    <Text textStyle="small" style={{ fontWeight: 700, letterSpacing: "0.08em", color: "inherit" }}>
      LIVE
    </Text>
  </span>
);
