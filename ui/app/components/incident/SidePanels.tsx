/**
 * Supporting panels of the live incident: impact, affected entities and people, ITSM records (left);
 * hypotheses and actions (right). They support the war room and do not compete with it.
 */
import React from "react";
import { useNavigate } from "react-router-dom";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Text, Strong, Strikethrough } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Chip, ProgressBar } from "@dynatrace/strato-components/content";
import {
  AccountIcon,
  CheckmarkIcon,
  CircleFilledIcon,
  CircleIcon,
  ClockIcon,
  AiIcon,
  GroupIcon,
  HistoryIcon,
  MoneyIcon,
  PlayIcon,
  ServicesIcon,
  XmarkIcon,
} from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import Borders from "@dynatrace/strato-design-tokens/borders";
import { LevelChip, Panel, Subtle } from "../ui";
import { ago, clock, money, num } from "../format";
import { agentName } from "../../core/agents";
import { ACTION_LABELS } from "../../core/policy";
import type { Approval, Incident } from "../../core/model";
import { useDecision } from "../approvals/decision";
import { Countdown, MONO } from "./live";

const Row = ({ label, value, tone }: { label: React.ReactNode; value: React.ReactNode; tone?: string }) => (
  <Flex justifyContent="space-between" alignItems="baseline" gap={8}>
    <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
      {label}
    </Text>
    <Text style={{ ...MONO, fontWeight: 600, color: tone }}>{value}</Text>
  </Flex>
);

const SOURCE: Record<NonNullable<Incident["impact"]>["source"], string> = { bizevents: "from business events", estimate: "estimated", none: "no source" };

export const ImpactPanel = ({ inc }: { inc: Incident }) => {
  const i = inc.impact;
  return (
    <Panel title="Impact now" icon={<MoneyIcon />} actions={i ? <Subtle>{SOURCE[i.source]}</Subtle> : undefined}>
      {!i || i.source === "none" ? (
        <Subtle>No business impact measured. Business events for this flow would make it visible here.</Subtle>
      ) : (
        <Flex flexDirection="column" gap={8}>
          <Flex alignItems="baseline" gap={8} flexWrap="wrap">
            <Text style={{ ...MONO, fontSize: 36, lineHeight: "40px", fontWeight: 700, color: Colors.Text.Critical.Default }}>{num(i.ordersAtRisk)}</Text>
            <Subtle>orders at risk</Subtle>
          </Flex>
          <Row label="Revenue at risk" value={money(i.revenueAtRisk)} tone={i.revenueAtRisk ? Colors.Text.Critical.Default : undefined} />
          <Row label="Affected users" value={num(i.affectedUsers)} />
        </Flex>
      )}
    </Panel>
  );
};

export const EntitiesPanel = ({ inc, pending }: { inc: Incident; pending: Approval[] }) => {
  const approvers = [...new Set(pending.map((a) => a.approverRole))];
  const room = inc.humanWarRoom;
  return (
    <Panel title="Affected entities" icon={<ServicesIcon />} actions={<Subtle>{inc.services.length}</Subtle>}>
      <Flex flexDirection="column" gap={6}>
        {inc.services.map((s) => (
          <Flex key={s} alignItems="center" gap={8} style={{ minWidth: 0 }}>
            <ServicesIcon size="small" />
            <Text style={{ ...MONO, overflowWrap: "anywhere" }}>{s}</Text>
          </Flex>
        ))}
        {inc.services.length === 0 && <Subtle>No entity linked yet.</Subtle>}
      </Flex>
      <Flex alignItems="center" gap={6} style={{ marginTop: 4 }}>
        <GroupIcon />
        <Strong>People</Strong>
      </Flex>
      <Flex flexDirection="column" gap={8}>
        {approvers.map((r) => (
          <Flex key={`a-${r}`} alignItems="center" gap={8}>
            <AccountIcon />
            <Flex flexDirection="column" style={{ minWidth: 0, flex: 1 }}>
              <Strong>{r}</Strong>
              <Subtle>Approves</Subtle>
            </Flex>
            <span title="A decision is waiting" style={{ color: Colors.Text.Warning.Default }}>
              <CircleFilledIcon size="small" />
            </span>
          </Flex>
        ))}
        {room?.open &&
          room.joinedRoles.map((r) => (
            <Flex key={`r-${r}`} alignItems="center" gap={8}>
              <AccountIcon />
              <Flex flexDirection="column" style={{ minWidth: 0, flex: 1 }}>
                <Strong>{r}</Strong>
                <Subtle>In the human war room</Subtle>
              </Flex>
              <span title="In the room" style={{ color: Colors.Text.Success.Default }}>
                <CircleFilledIcon size="small" />
              </span>
            </Flex>
          ))}
        {approvers.length === 0 && !(room?.open && room.joinedRoles.length) && <Subtle>Nobody paged yet.</Subtle>}
      </Flex>
    </Panel>
  );
};

export const ItsmPanel = ({ inc }: { inc: Incident }) => {
  const t = inc.itsm;
  if (t.system === "none") {
    return (
      <Panel title="ITSM records" icon={<HistoryIcon />}>
        <Subtle>No ITSM connected. ACC keeps the journal; official records live in your ITSM.</Subtle>
      </Panel>
    );
  }
  const status = t.syncError ? (
    <Text textStyle="small" style={{ color: Colors.Text.Critical.Default }}>
      sync failed
    </Text>
  ) : (
    <Flex alignItems="center" gap={4} style={{ color: Colors.Text.Success.Default }}>
      <CircleFilledIcon size="small" />
      <Text textStyle="small" style={{ color: "inherit" }}>
        synced {ago(t.lastSyncAt)}
      </Text>
    </Flex>
  );
  const rec = (ref: string | undefined, what: string) => (
    <Flex key={`${what}-${ref ?? ""}`} gap={12} alignItems="baseline">
      <Text style={{ ...MONO, color: ref ? Colors.Text.Primary.Default : Colors.Text.Neutral.Subdued, minWidth: 96 }}>{ref ?? "pending"}</Text>
      <Subtle>{what}</Subtle>
    </Flex>
  );
  return (
    <Panel title="ITSM records" icon={<HistoryIcon />} actions={status}>
      <Flex flexDirection="column" gap={4}>
        {rec(t.incident, "Incident")}
        {t.problem && rec(t.problem, "Problem")}
        {(t.changes ?? []).map((c) => rec(c, "Change"))}
        {t.syncError && <Subtle style={{ color: Colors.Text.Critical.Default }}>{t.syncError}</Subtle>}
      </Flex>
    </Panel>
  );
};

export const HypothesesPanel = ({ inc }: { inc: Incident }) => {
  const list = [...inc.hypotheses].sort((a, b) => (a.status === "discarded" ? 1 : 0) - (b.status === "discarded" ? 1 : 0) || b.confidence - a.confidence);
  const leader = list.find((h) => h.status !== "discarded");
  return (
    <Panel title="Hypotheses" icon={<AiIcon />} actions={<Subtle>by confidence</Subtle>}>
      <Flex flexDirection="column" gap={12}>
        {list.map((h) => {
          const discarded = h.status === "discarded";
          const lead = h === leader;
          return (
            <Flex key={h.id} flexDirection="column" gap={4} style={{ opacity: discarded ? 0.6 : 1 }}>
              <Flex justifyContent="space-between" alignItems="flex-start" gap={8}>
                <Text style={{ fontWeight: lead ? 600 : 400, minWidth: 0, overflowWrap: "anywhere" }}>{discarded ? <Strikethrough>{h.text}</Strikethrough> : h.text}</Text>
                <Flex alignItems="center" gap={6} style={{ flexShrink: 0 }}>
                  {discarded ? (
                    <Chip size="condensed">Discarded</Chip>
                  ) : h.status === "confirmed" ? (
                    <Chip size="condensed" color="success">
                      Confirmed
                    </Chip>
                  ) : lead ? (
                    <Chip size="condensed" color="primary">
                      Leading
                    </Chip>
                  ) : null}
                  <Text style={{ ...MONO, fontWeight: 700 }}>{h.confidence.toFixed(2)}</Text>
                </Flex>
              </Flex>
              <ProgressBar value={Math.round(h.confidence * 100)} max={100} density="condensed" color={discarded ? "neutral" : lead ? "primary" : "neutral"} aria-label={`Confidence ${Math.round(h.confidence * 100)}%`} />
              <Subtle>
                {h.evidence.length} {h.evidence.length === 1 ? "piece of evidence" : "pieces of evidence"} · {agentName(h.agent)}
              </Subtle>
            </Flex>
          );
        })}
        {list.length === 0 && <Subtle>No hypothesis yet. The SRE Agent reports within minutes.</Subtle>}
      </Flex>
    </Panel>
  );
};

const PendingAction = ({ a }: { a: Approval }) => {
  const navigate = useNavigate();
  const { busy, act } = useDecision(a);
  return (
    <div
      style={{
        border: `1px solid ${Colors.Border.Warning.Accent}`,
        background: Colors.Background.Container.Warning.Default,
        borderRadius: Borders.Radius.Container.Default,
        padding: 10,
        display: "flex",
        flexDirection: "column",
        gap: 6,
      }}
    >
      <Flex justifyContent="space-between" alignItems="flex-start" gap={8}>
        <Flex alignItems="flex-start" gap={6} style={{ minWidth: 0 }}>
          <span style={{ color: Colors.Text.Warning.Default, marginTop: 2 }}>
            <CircleFilledIcon size="small" />
          </span>
          <Strong style={{ overflowWrap: "anywhere" }}>
            {ACTION_LABELS[a.request.action]}: {a.request.target}
          </Strong>
        </Flex>
        <LevelChip level={a.level} />
      </Flex>
      <Subtle>
        Action Gateway · waits for {a.approverRole} · expires in <Countdown to={a.expiresAt} style={{ color: Colors.Text.Warning.Default, fontWeight: 700 }} />
      </Subtle>
      <Flex gap={6} flexWrap="wrap">
        <Button variant="emphasized" color="success" size="condensed" disabled={busy} onClick={() => void act("approved")}>
          <Button.Prefix>
            <CheckmarkIcon />
          </Button.Prefix>
          Approve
        </Button>
        <Button size="condensed" disabled={busy} onClick={() => void act("rejected")}>
          <Button.Prefix>
            <XmarkIcon />
          </Button.Prefix>
          Reject
        </Button>
        <Button size="condensed" onClick={() => navigate(`/approvals?id=${encodeURIComponent(a.id)}`)}>
          See context
        </Button>
      </Flex>
    </div>
  );
};

const DoneRow = ({ icon, title, sub, level }: { icon: React.ReactNode; title: string; sub: string; level?: Approval["level"] }) => (
  <Flex alignItems="flex-start" gap={8}>
    <span style={{ marginTop: 2 }}>{icon}</span>
    <Flex flexDirection="column" style={{ minWidth: 0, flex: 1 }}>
      <Text style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{title}</Text>
      <Subtle>{sub}</Subtle>
    </Flex>
    {level && <LevelChip level={level} />}
  </Flex>
);

/** Done (executed L3 actions and decided approvals), pending approvals with in-place decision, and the fallback the agent planned. */
export const ActionsPanel = ({ inc, approvals }: { inc: Incident; approvals: Approval[] }) => {
  const mine = approvals.filter((a) => a.incidentId === inc.id);
  const pending = mine.filter((a) => a.status === "pending");
  const decided = mine.filter((a) => a.status !== "pending");
  const done = inc.journal.filter((e) => (e.kind === "action" || e.kind === "itsm" || e.kind === "comms") && e.level === "L3" && !e.text.startsWith("Executing:"));
  const fallbacks = pending.filter((a) => typeof a.request.params?.rollbackFallback === "string");
  const ok = <CircleFilledIcon size="small" style={{ color: Colors.Text.Success.Default }} />;
  const failed = <XmarkIcon size="small" style={{ color: Colors.Text.Critical.Default }} />;
  const nFailed = done.filter((e) => e.text.startsWith("Failed:")).length + decided.filter((a) => a.status === "approved" && a.execution && !a.execution.ok).length;
  return (
    <Panel title="Actions" icon={<PlayIcon />} actions={<Subtle>{`${done.length + decided.length - nFailed} done${nFailed ? ` · ${nFailed} failed` : ""} · ${pending.length} pending${fallbacks.length ? ` · ${fallbacks.length} planned` : ""}`}</Subtle>}>
      <Flex flexDirection="column" gap={12}>
        {done.map((e) => (
          <DoneRow key={e.id} icon={e.text.startsWith("Failed:") ? failed : ok} title={e.text} sub={`${agentName(e.actor)} · ${clock(e.at)}`} level={e.level} />
        ))}
        {decided.map((a) => (
          <DoneRow
            key={a.id}
            icon={a.status === "approved" ? (a.execution && !a.execution.ok ? failed : ok) : a.status === "rejected" ? failed : <ClockIcon size="small" style={{ color: Colors.Text.Neutral.Subdued }} />}
            title={`${ACTION_LABELS[a.request.action]}: ${a.request.target}`}
            sub={`${a.status === "approved" ? (a.execution && !a.execution.ok ? "Approved, execution failed" : "Approved") : a.status === "rejected" ? "Rejected" : "Expired"}${a.decidedBy ? ` by ${a.decidedBy}` : ""} · ${clock(a.decidedAt ?? a.expiresAt)}`}
            level={a.level}
          />
        ))}
        {pending.map((a) => (
          <PendingAction key={a.id} a={a} />
        ))}
        {fallbacks.map((a) => (
          <DoneRow
            key={`fb-${a.id}`}
            icon={<CircleIcon size="small" style={{ color: Colors.Text.Neutral.Subdued }} />}
            title={`Fallback: roll back ${String(a.request.params?.rollbackFallback)}`}
            sub={`Planned by ${agentName(String(a.request.requestedBy))} if “${ACTION_LABELS[a.request.action]}” does not resolve it`}
          />
        ))}
        {done.length + mine.length === 0 && <Subtle>No action yet. Every action goes through the Action Gateway.</Subtle>}
      </Flex>
    </Panel>
  );
};
