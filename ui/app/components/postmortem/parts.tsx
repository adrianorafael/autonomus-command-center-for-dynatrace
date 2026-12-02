/**
 * Post-mortem document pieces: section anchors, vertical timeline, numbered factors, lesson cards,
 * impact facts and suggested business events. Blameless: every actor shown is a role or a system.
 */
import React, { useState } from "react";
import { Flex, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { showToast } from "@dynatrace/strato-components/notifications";
import Colors from "@dynatrace/strato-design-tokens/colors";
import type { AccConfig, ActionRequest, GatewayOutcome, Incident, Postmortem } from "../../core/model";
import { decide } from "../../core/policy";
import { LevelChip, Subtle } from "../ui";
import { clock } from "../format";

/** Small uppercase section label, as in a printed document. */
export const Eyebrow = ({ children, tone }: { children: React.ReactNode; tone?: string }) => (
  <Text textStyle="small-emphasized" style={{ textTransform: "uppercase", letterSpacing: "0.06em", color: tone ?? Colors.Text.Primary.Default }}>
    {children}
  </Text>
);

/** Section wrapper with an id so the table of contents can scroll to it. */
export const Section = ({ id, children, gap = 8 }: { id: string; children: React.ReactNode; gap?: 4 | 8 | 12 }) => (
  <section id={id} style={{ scrollMarginTop: 16, minWidth: 0 }}>
    <Flex flexDirection="column" gap={gap}>
      {children}
    </Flex>
  </section>
);

export const scrollToSection = (id: string) => {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
};

/** Vertical timeline (Gestalt continuity). Key moments get a filled amber marker and bold text. */
export const Timeline = ({ items }: { items: Postmortem["timeline"] }) => (
  <Flex flexDirection="column" gap={0}>
    {items.map((t, i) => {
      const last = i === items.length - 1;
      return (
        <Flex key={t.at + t.text} gap={8} style={{ minWidth: 0 }}>
          <Flex flexDirection="column" alignItems="center" style={{ width: 12, flex: "none", paddingTop: 4 }} aria-hidden>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                border: `2px solid ${t.key ? Colors.Border.Warning.Accent : Colors.Border.Primary.Accent}`,
                background: t.key ? Colors.Border.Warning.Accent : "transparent",
                boxSizing: "border-box",
              }}
            />
            {!last && <span style={{ flex: 1, width: 2, minHeight: 12, background: Colors.Border.Neutral.Default }} />}
          </Flex>
          <Flex gap={8} style={{ paddingBottom: last ? 0 : 8, minWidth: 0 }}>
            <Text textStyle="small" style={{ fontFamily: "monospace", fontWeight: 600, flex: "none", fontVariantNumeric: "tabular-nums" }}>
              {clock(t.at)}
            </Text>
            <Text textStyle="small" style={{ fontWeight: t.key ? 600 : 400, overflowWrap: "anywhere" }}>
              {t.text}
            </Text>
          </Flex>
        </Flex>
      );
    })}
    {items.length === 0 && <Subtle>No timeline recorded.</Subtle>}
  </Flex>
);

export const NumberedList = ({ items }: { items: string[] }) => (
  <Flex flexDirection="column" gap={8}>
    {items.map((f, i) => (
      <Flex key={f} gap={8} alignItems="flex-start">
        <span
          aria-hidden
          style={{
            flex: "none",
            width: 20,
            height: 20,
            borderRadius: "50%",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 11,
            fontWeight: 600,
            background: Colors.Background.Container.Neutral.Accent,
            color: Colors.Text.Neutral.OnAccent.Default,
          }}
        >
          {i + 1}
        </span>
        <Text textStyle="small">{f}</Text>
      </Flex>
    ))}
    {items.length === 0 && <Subtle>No contributing factor listed yet.</Subtle>}
  </Flex>
);

/** One of the three lesson columns. Same anatomy, different colour and label (Gestalt similarity). */
export const LessonCard = ({ title, items, color }: { title: string; items: string[]; color: "success" | "critical" | "warning" }) => (
  <Surface color={color} style={{ padding: 12, display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
    <Eyebrow tone={Colors.Text[color === "success" ? "Success" : color === "critical" ? "Critical" : "Warning"].Default}>{title}</Eyebrow>
    {items.length === 0 ? <Subtle>Nothing listed yet.</Subtle> : <Text textStyle="small">{items.join(" ")}</Text>}
  </Surface>
);

export const FactRow = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <Flex justifyContent="space-between" alignItems="center" gap={8}>
    <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
      {label}
    </Text>
    <Text textStyle="small-emphasized" style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
      {children}
    </Text>
  </Flex>
);

/** Date-only strings (YYYY-MM-DD) are formatted in UTC so they never shift a day west of UTC. */
export function dueDate(due: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return due;
  return new Date(`${due}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
}

const OUTCOME_TEXT = (o: GatewayOutcome): { type: "success" | "info" | "warning"; title: string; message: string } => {
  switch (o.outcome) {
    case "recorded":
      return { type: "info", title: `Recorded as a recommendation (${o.level})`, message: "The rule proposal is in the incident journal for the observability lead." };
    case "approval-requested":
      return { type: "success", title: "Approval requested", message: `${o.approval.approverRole} decides on the Approvals page.` };
    case "executed":
      return { type: o.result.ok ? "success" : "warning", title: o.result.ok ? "Rule request executed" : "Rule request failed", message: o.result.message };
    case "blocked":
      return { type: "warning", title: "Blocked by the Action Gateway", message: o.reason };
  }
};

/** A suggested business event, with a request that goes through the Action Gateway (the only exit for side effects). */
export const BizeventCard = ({
  event,
  incident,
  config,
  request,
}: {
  event: Postmortem["suggestedBizevents"][number];
  incident?: Incident;
  config: AccConfig;
  request: (r: ActionRequest) => Promise<GatewayOutcome>;
}) => {
  const [busy, setBusy] = useState(false);
  const req: ActionRequest = {
    incidentId: incident?.id,
    action: "create-bizevent-rule",
    environment: incident?.environment ?? "production",
    target: event.name,
    reason: `Suggested by the post-mortem: ${event.why} Source: ${event.source}.`,
    requestedBy: "Post-mortem reviewer",
  };
  const level = decide(config, req).level;
  const verb = level === "L3" ? "Create rule" : level === "L2" ? "Request rule" : "Propose rule";
  const onClick = async () => {
    setBusy(true);
    try {
      const t = OUTCOME_TEXT(await request(req));
      showToast({ type: t.type, title: t.title, message: t.message });
    } catch (e) {
      showToast({ type: "critical", title: "The gateway did not answer", message: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Surface style={{ padding: 12, display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
      <Text style={{ fontFamily: "monospace", fontWeight: 600, overflowWrap: "anywhere" }}>{event.name}</Text>
      <Text textStyle="small">{event.why}</Text>
      <Subtle>
        Source: <span style={{ fontFamily: "monospace" }}>{event.source}</span>
      </Subtle>
      <Flex justifyContent="space-between" alignItems="center" gap={8} style={{ borderTop: `1px solid ${Colors.Border.Neutral.Default}`, paddingTop: 8 }}>
        <LevelChip level={level} long />
        <Button size="condensed" variant="emphasized" onClick={() => void onClick()} loading={busy} disabled={!incident}>
          {verb}
        </Button>
      </Flex>
      {!incident && <Subtle>The incident record is no longer in ACC, so the request has nothing to attach to.</Subtle>}
    </Surface>
  );
};

export const RailHeading = ({ icon, children, actions }: { icon: React.ReactNode; children: React.ReactNode; actions?: React.ReactNode }) => (
  <Flex justifyContent="space-between" alignItems="center" gap={8}>
    <Flex alignItems="center" gap={8}>
      {icon}
      <Heading level={5}>{children}</Heading>
    </Flex>
    {actions}
  </Flex>
);
