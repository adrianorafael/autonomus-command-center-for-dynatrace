/**
 * Mission Control — mockup M1. "Is anything on fire, and is someone (or something) on it?"
 * Focal point: the incident in focus, in the centre, with the Incident Commander and its agents around it.
 * Nielsen #1 (visibility of system status): a status strip with clock and freshness on top; the next step and who
 * must act are written on screen. Gestalt: common region splits lenses | focus | activity; the three lens cards
 * share one anatomy so a colour change stands out.
 */
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageLayout, Flex, Grid, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Text, Strong } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Chip } from "@dynatrace/strato-components/content";
import { ProgressBar } from "@dynatrace/strato-components/content";
import {
  AgentIcon,
  CheckmarkIcon,
  CriticalIcon,
  MoneyIcon,
  SecurityIcon,
  HostsIcon,
  ServiceLevelObjectivesIcon,
  PendingIcon,
} from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useAcc } from "../data/AccContext";
import { useLensProblems } from "../data/problems";
import { LevelChip, SeverityChip, Subtle, AiMark } from "../components/ui";
import { duration, since } from "../components/format";
import { agentName } from "../core/agents";
import { ACTION_LABELS } from "../core/policy";
import type { Approval, Incident, JournalEntry, Lens, Severity } from "../core/model";
import { Constellation, Live, PhaseRail, Ring, toneColor, type Tone } from "../components/mission/parts";

const SEV_ORDER: Record<Severity, number> = { P1: 0, P2: 1, P3: 2, P4: 3, P5: 4 };
const STATUS_LABEL: Record<Incident["status"], string> = {
  declared: "Declared",
  investigating: "Investigating",
  mitigating: "Mitigating",
  monitoring: "Monitoring recovery",
  resolved: "Resolved",
  closed: "Closed",
};

const useNow = (ms = 1000) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
};

const mmss = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  return s >= 3600 ? duration(s) : `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

/** A rounded card in the M1 style. */
const Card = ({ children, accent, style }: { children: React.ReactNode; accent?: string; style?: React.CSSProperties }) => (
  <Surface
    style={{
      padding: 16,
      display: "flex",
      flexDirection: "column",
      gap: 12,
      minWidth: 0,
      ...(accent ? { borderTop: `3px solid ${accent}` } : {}),
      ...style,
    }}
  >
    {children}
  </Surface>
);

const CardTitle = ({ icon, children, right }: { icon?: React.ReactNode; children: React.ReactNode; right?: React.ReactNode }) => (
  <Flex justifyContent="space-between" alignItems="center" gap={8}>
    <Flex gap={8} alignItems="center">
      {icon}
      <Text>
        <Strong>{children}</Strong>
      </Text>
    </Flex>
    {right}
  </Flex>
);

const Pill = ({ tone, children }: { tone: Tone; children: React.ReactNode }) => (
  <span
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 6,
      padding: "3px 10px",
      borderRadius: 999,
      fontSize: 12,
      fontWeight: 600,
      whiteSpace: "nowrap",
      color: toneColor(tone),
      border: `1px solid ${toneColor(tone)}`,
    }}
  >
    {children}
  </span>
);

const Metric = ({ label, value, tone }: { label: string; value: React.ReactNode; tone?: Tone }) => (
  <Flex justifyContent="space-between" gap={8}>
    <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued, whiteSpace: "nowrap" }}>
      {label}
    </Text>
    <Text textStyle="small" style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", color: tone ? toneColor(tone) : undefined }}>
      {value}
    </Text>
  </Flex>
);

const LENS_META: Record<Lens, { icon: React.ReactNode; sub: string }> = {
  NOC: { icon: <HostsIcon />, sub: "services" },
  SOC: { icon: <SecurityIcon />, sub: "security" },
  BOC: { icon: <MoneyIcon />, sub: "business" },
};

const LensCard = ({
  lens,
  problems,
  incidents,
  waiting,
  loading,
}: {
  lens: Lens;
  problems: { total: number; open: number };
  incidents: Incident[];
  waiting: number;
  loading: boolean;
}) => {
  const resolved = problems.total ? ((problems.total - problems.open) / problems.total) * 100 : undefined;
  const tone: Tone = resolved === undefined ? "neutral" : resolved >= 95 ? "success" : resolved >= 80 ? "warning" : "critical";
  const worst = [...incidents].sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity])[0];
  return (
    <Card>
      <Flex justifyContent="space-between" alignItems="center" gap={8} flexWrap="wrap">
        <Flex gap={8} alignItems="center" style={{ whiteSpace: "nowrap" }}>
          {LENS_META[lens].icon}
          <Text>
            <Strong>{lens}</Strong> <span style={{ color: Colors.Text.Neutral.Subdued }}>· {LENS_META[lens].sub}</span>
          </Text>
        </Flex>
        {worst ? (
          <Pill tone={worst.severity === "P1" || worst.severity === "P2" ? "critical" : "warning"}>
            {worst.severity} {STATUS_LABEL[worst.status].toLowerCase()}
          </Pill>
        ) : (
          <Pill tone="success">
            <CheckmarkIcon size="small" /> No open incident
          </Pill>
        )}
      </Flex>
      <Flex gap={16} alignItems="center">
        <Ring value={loading ? undefined : resolved} label="resolved" tone={tone} size={100} />
        <Flex flexDirection="column" gap={8} style={{ flex: 1, minWidth: 0 }}>
          <Metric label="Open problems" value={loading ? "…" : problems.open} tone={problems.open ? "warning" : undefined} />
          <Metric label="Problems, 24 h" value={loading ? "…" : problems.total} />
          <Metric label="Incidents open" value={incidents.length} tone={incidents.length ? "critical" : undefined} />
          <Metric label="Approvals waiting" value={waiting} tone={waiting ? "warning" : undefined} />
        </Flex>
      </Flex>
    </Card>
  );
};

const KIND_TONE: Record<JournalEntry["kind"], Tone> = {
  signal: "critical",
  agent: "ai",
  hypothesis: "ai",
  approval: "warning",
  decision: "success",
  action: "success",
  itsm: "neutral",
  comms: "neutral",
};

export const MissionControl = () => {
  const { incidents, approvals, slo, offline, lastLoadedAt } = useAcc();
  const navigate = useNavigate();
  const now = useNow();
  const { lenses, loading: lLoading } = useLensProblems(offline);

  const open = incidents.filter((i) => i.status !== "resolved" && i.status !== "closed");
  const pending = approvals.filter((a) => a.status === "pending");
  const focus = [...open].sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity] || Number(b.major) - Number(a.major) || a.declaredAt.localeCompare(b.declaredAt))[0];
  const others = open.filter((i) => i !== focus);
  const focusPending = focus ? pending.filter((a) => a.incidentId === focus.id) : [];
  // The mitigation decision is the one that moves the incident; a freeze proposal comes second.
  const focusApproval = focusPending.find((a) => a.request.action !== "freeze-deployments") ?? focusPending[0];
  const leading = focus ? [...focus.hypotheses].filter((h) => h.status !== "discarded").sort((a, b) => b.confidence - a.confidence)[0] : undefined;
  const agentsWorking = open.reduce((n, i) => n + i.agents.filter((a) => a.state === "working").length, 0);
  const freezes = (slo?.slos ?? []).filter((s) => s.freeze === "active").length;

  // Share of the last 24 h incidents that needed no human decision (no "decision" entry in the journal).
  const day = incidents.filter((i) => since(i.declaredAt, now) <= 86_400);
  const noHuman = day.length ? Math.round((day.filter((i) => !i.journal.some((e) => e.kind === "decision")).length / day.length) * 100) : undefined;

  const majorOpen = open.filter((i) => i.major);
  const headline = !open.length
    ? "Autonomous operation stable, no open incident"
    : majorOpen.length
      ? `Autonomous operation, with ${majorOpen.length} major incident${majorOpen.length > 1 ? "s" : ""} ${majorOpen.length === 1 ? STATUS_LABEL[majorOpen[0].status].toLowerCase() : "open"}`
      : `Autonomous operation stable, with ${open.length} incident${open.length > 1 ? "s" : ""} handled by agents`;
  const subline = pending.length
    ? `The agents are in charge. ${pending.length} decision${pending.length > 1 ? "s are" : " is"} waiting for a person.`
    : "The agents are in charge. Nothing is waiting for a person.";

  const feed = useMemo(() => {
    const all: (JournalEntry & { inc: Incident })[] = [];
    for (const i of incidents) for (const e of i.journal) all.push({ ...e, inc: i });
    return all.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 7);
  }, [incidents]);

  const budgets = [...(slo?.slos ?? [])]
    .filter((s) => s.budgetRemainingPct !== undefined)
    .sort((a, b) => (a.budgetRemainingPct ?? 100) - (b.budgetRemainingPct ?? 100))
    .slice(0, 5);

  const lensIncidents = (l: Lens) => open.filter((i) => i.lens === l);
  const lensWaiting = (l: Lens) => pending.filter((a) => lensIncidents(l).some((i) => i.id === a.incidentId)).length;
  const fresh = lastLoadedAt ? Math.max(0, Math.round((now - lastLoadedAt.getTime()) / 1000)) : undefined;

  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={16} gap={16}>
        {/* Status strip */}
        <Card style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
          <Flex gap={12} alignItems="center" style={{ minWidth: 0 }}>
            <span
              style={{
                width: 40,
                height: 40,
                borderRadius: 8,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                background: majorOpen.length ? Colors.Background.Container.Critical.Default : Colors.Background.Container.Success.Default,
                color: majorOpen.length ? Colors.Text.Critical.Default : Colors.Text.Success.Default,
                flex: "none",
              }}
            >
              {majorOpen.length ? <CriticalIcon /> : <CheckmarkIcon />}
            </span>
            <Flex flexDirection="column" gap={2} style={{ minWidth: 0 }}>
              <Heading level={4}>{headline}</Heading>
              <Subtle>{subline}</Subtle>
            </Flex>
          </Flex>
          <Flex gap={8} alignItems="center" flexWrap="wrap">
            <Pill tone="ai">
              <AgentIcon size="small" /> {agentsWorking} agents working
            </Pill>
            <Pill tone={pending.length ? "warning" : "success"}>
              <PendingIcon size="small" /> {pending.length} approvals
            </Pill>
            <Pill tone={freezes ? "warning" : "neutral"}>
              <ServiceLevelObjectivesIcon size="small" /> {freezes} freeze{freezes === 1 ? "" : "s"}
            </Pill>
            <Pill tone="success">
              <CheckmarkIcon size="small" /> {noHuman === undefined ? "—" : `${noHuman}%`} without a person, 24 h
            </Pill>
            <Flex flexDirection="column" alignItems="flex-end" gap={0} style={{ marginLeft: 8 }}>
              <span style={{ fontSize: 26, fontWeight: 700, fontVariantNumeric: "tabular-nums", lineHeight: 1.1 }}>
                {new Date(now).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })}
              </span>
              <Subtle>{fresh === undefined ? "loading…" : `updated ${fresh}s ago`}</Subtle>
            </Flex>
          </Flex>
        </Card>

        <Grid gridTemplateColumns="minmax(256px, 0.95fr) minmax(0, 2.3fr) minmax(272px, 1.1fr)" gap={16}>
          {/* Lenses */}
          <Flex flexDirection="column" gap={16} style={{ minWidth: 0 }}>
            {(["NOC", "SOC", "BOC"] as Lens[]).map((l) => (
              <LensCard key={l} lens={l} problems={lenses[l]} incidents={lensIncidents(l)} waiting={lensWaiting(l)} loading={lLoading} />
            ))}
          </Flex>

          {/* Focus */}
          <Flex flexDirection="column" gap={16} style={{ minWidth: 0 }}>
            {focus ? (
              <Card accent={focus.severity === "P1" || focus.severity === "P2" ? Colors.Charts.Status.Critical.Default : Colors.Charts.Status.Warning.Default}>
                <Flex justifyContent="space-between" alignItems="center" gap={12} flexWrap="wrap">
                  <Flex gap={12} alignItems="center" style={{ minWidth: 0 }}>
                    <SeverityChip severity={focus.severity} />
                    <button type="button" onClick={() => navigate(`/incidents/${focus.id}`)} style={{ all: "unset", cursor: "pointer", minWidth: 0 }}>
                      <Heading level={4}>{focus.title}</Heading>
                    </button>
                  </Flex>
                  <Flex gap={12} alignItems="center">
                    <Live />
                    <span style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{mmss(since(focus.declaredAt, now))}</span>
                  </Flex>
                </Flex>
                <PhaseRail status={focus.status} />
                <Constellation agents={focus.agents} />
                <Grid gridTemplateColumns="minmax(0, 1fr) minmax(0, 1fr)" gap={12}>
                  <Surface style={{ padding: 12, border: `1px solid ${Colors.Border.Neutral.Default}` }}>
                    <Text textStyle="small" style={{ letterSpacing: 1, color: Colors.Text.Neutral.Subdued }}>
                      {leading ? `LEADING HYPOTHESIS · ${leading.confidence.toFixed(2)}` : "HYPOTHESIS"}
                    </Text>
                    <Text style={{ display: "block", marginTop: 6 }}>
                      {leading ? (
                        <>
                          <AiMark>{agentName(leading.agent)}:</AiMark> {leading.text.length > 200 ? `${leading.text.slice(0, 197)}…` : leading.text}
                        </>
                      ) : (
                        "The investigators have not converged yet."
                      )}
                    </Text>
                  </Surface>
                  <NextStep approval={focusApproval} incident={focus} now={now} onOpen={() => navigate(`/incidents/${focus.id}`)} />
                </Grid>
              </Card>
            ) : (
              <Card>
                <CardTitle icon={<CheckmarkIcon />}>No incident in focus</CardTitle>
                <Subtle>When Dynatrace raises a problem, the Incident Commander opens an incident and it appears here with its agents.</Subtle>
              </Card>
            )}

            <Card>
              <CardTitle icon={<CriticalIcon />} right={<Subtle>{open.length ? `${others.length} more, run by agents` : ""}</Subtle>}>
                Other active incidents
              </CardTitle>
              {others.length === 0 ? (
                <Subtle>Nothing else open.</Subtle>
              ) : (
                <Flex flexDirection="column" gap={0}>
                  {others.map((i) => (
                    <button
                      key={i.id}
                      type="button"
                      onClick={() => navigate(`/incidents/${i.id}`)}
                      style={{
                        all: "unset",
                        cursor: "pointer",
                        display: "grid",
                        gridTemplateColumns: "44px minmax(0, 1fr) 64px 150px 64px",
                        gap: 12,
                        alignItems: "center",
                        padding: "8px 4px",
                        borderTop: `1px solid ${Colors.Border.Neutral.Default}`,
                      }}
                    >
                      <SeverityChip severity={i.severity} />
                      <Text style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{i.title}</Text>
                      <Chip size="condensed">{i.lens}</Chip>
                      <Text textStyle="small" style={{ color: Colors.Charts.Categorical.Color08.Default }}>
                        ● {STATUS_LABEL[i.status]}
                      </Text>
                      <Text textStyle="small" style={{ fontVariantNumeric: "tabular-nums", textAlign: "right" }}>
                        {mmss(since(i.declaredAt, now))}
                      </Text>
                    </button>
                  ))}
                </Flex>
              )}
            </Card>
          </Flex>

          {/* Activity */}
          <Flex flexDirection="column" gap={16} style={{ minWidth: 0 }}>
            <Card>
              <CardTitle icon={<AgentIcon />} right={feed.length ? <Live /> : undefined}>
                Agents in action
              </CardTitle>
              <Flex flexDirection="column" gap={12}>
                {feed.map((e) => (
                  <div key={e.id} style={{ display: "grid", gridTemplateColumns: "60px minmax(0, 1fr) 10px", gap: 8, alignItems: "start" }}>
                    <span style={{ fontSize: 12, fontFamily: "monospace", color: Colors.Text.Neutral.Subdued }}>
                      {new Date(e.at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })}
                    </span>
                    <Flex flexDirection="column" gap={2} style={{ minWidth: 0 }}>
                      <Flex gap={6} alignItems="center">
                        <Text textStyle="small">
                          <Strong>{agentName(e.actor)}</Strong>
                        </Text>
                        {e.level && <LevelChip level={e.level} />}
                      </Flex>
                      <Text textStyle="small">{e.text.length > 140 ? `${e.text.slice(0, 137)}…` : e.text}</Text>
                    </Flex>
                    <span style={{ width: 8, height: 8, borderRadius: 4, marginTop: 5, background: toneColor(KIND_TONE[e.kind] ?? "neutral") }} />
                  </div>
                ))}
                {feed.length === 0 && <Subtle>No activity recorded yet.</Subtle>}
              </Flex>
            </Card>

            <Card>
              <CardTitle icon={<ServiceLevelObjectivesIcon />}>Error budget consumed</CardTitle>
              {budgets.length === 0 ? (
                <Subtle>The SLO Agent has not evaluated any SLO yet.</Subtle>
              ) : (
                <Flex flexDirection="column" gap={12}>
                  {budgets.map((s) => {
                    const used = Math.max(0, Math.min(100, 100 - (s.budgetRemainingPct ?? 100)));
                    const color = used >= 70 ? "critical" : used >= 50 ? "warning" : "success";
                    return (
                      <div key={s.id} style={{ cursor: "pointer" }} onClick={() => navigate("/slos")}>
                        <Flex justifyContent="space-between" alignItems="center" gap={8}>
                          <Text textStyle="small" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            <Strong>{s.name}</Strong>
                          </Text>
                          <Flex gap={6} alignItems="center">
                            <Text textStyle="small" style={{ fontWeight: 700, color: toneColor(color) }}>
                              {Math.round(used)}%
                            </Text>
                            {s.freeze === "proposed" && <Pill tone="warning">freeze proposed</Pill>}
                            {s.freeze === "active" && <Pill tone="neutral">frozen</Pill>}
                          </Flex>
                        </Flex>
                        <ProgressBar value={used} color={color} density="condensed" aria-label={`${s.name}: ${Math.round(used)}% of the error budget consumed`} />
                      </div>
                    );
                  })}
                </Flex>
              )}
            </Card>

            <Card
              style={pending.length ? { border: `1px solid ${Colors.Border.Warning.Accent}` } : undefined}
            >
              <CardTitle icon={<PendingIcon />} right={<Pill tone={pending.length ? "warning" : "success"}>{pending.length}</Pill>}>
                Waiting for a person
              </CardTitle>
              {pending.length === 0 ? (
                <Subtle>No decision is waiting.</Subtle>
              ) : (
                <Flex flexDirection="column" gap={8}>
                  {pending.slice(0, 5).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => navigate(a.incidentId ? `/incidents/${a.incidentId}` : "/approvals")}
                      style={{ all: "unset", cursor: "pointer", display: "grid", gridTemplateColumns: "32px minmax(0, 1fr) 52px", gap: 8, alignItems: "center" }}
                    >
                      <LevelChip level={a.level} />
                      <Text textStyle="small" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        <Strong>{ACTION_LABELS[a.request.action] ?? a.request.action}</Strong> · {a.request.target}
                      </Text>
                      <Text textStyle="small" style={{ fontVariantNumeric: "tabular-nums", textAlign: "right", color: Colors.Text.Warning.Default }}>
                        {mmss((new Date(a.expiresAt).getTime() - now) / 1000)}
                      </Text>
                    </button>
                  ))}
                </Flex>
              )}
            </Card>
          </Flex>
        </Grid>
      </Flex>
    </PageLayout.Content>
  );
};

const NextStep = ({ approval, incident, now, onOpen }: { approval?: Approval; incident: Incident; now: number; onOpen: () => void }) => {
  if (!approval) {
    return (
      <Surface style={{ padding: 12, border: `1px solid ${Colors.Border.Neutral.Default}` }}>
        <Text textStyle="small" style={{ letterSpacing: 1, color: Colors.Text.Neutral.Subdued }}>
          NEXT STEP · AGENTS
        </Text>
        <Text style={{ display: "block", marginTop: 6 }}>
          {incident.status === "monitoring"
            ? "Mitigation done. The agents verify the recovery; nothing waits for a person."
            : "The agents are working. Nothing waits for a person right now."}
        </Text>
      </Surface>
    );
  }
  const left = (new Date(approval.expiresAt).getTime() - now) / 1000;
  return (
    <Surface style={{ padding: 12, border: `1.5px solid ${Colors.Border.Warning.Accent}`, background: Colors.Background.Container.Warning.Default }}>
      <Text textStyle="small" style={{ letterSpacing: 1, fontWeight: 700, color: Colors.Text.Warning.Default }}>
        NEXT STEP · {approval.level} · WAITS FOR {approval.approverRole.toUpperCase()}
      </Text>
      <Text style={{ display: "block", marginTop: 6 }}>
        {ACTION_LABELS[approval.request.action] ?? approval.request.action} on {approval.request.target}. Expires in <Strong>{mmss(left)}</Strong>.
      </Text>
      <Flex justifyContent="flex-end" style={{ marginTop: 8 }}>
        <Button variant="emphasized" color="primary" size="condensed" onClick={onOpen}>
          View approval
        </Button>
      </Flex>
    </Surface>
  );
};
