/**
 * One decision at a time, large, in the centre. Error prevention: why, the evidence, what will happen, the blast
 * radius and the way back all come before the buttons. Approve is the only filled colour on the screen.
 */
import React from "react";
import { useNavigate } from "react-router-dom";
import { Flex, Grid, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Link, Strong, Text } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Chip, KeyboardShortcut } from "@dynatrace/strato-components/content";
import { AccountIcon, ArrowRightIcon, CheckmarkIcon, ChatIcon, AiIcon, PlayIcon, SecurityIcon, ServicesIcon, TargetFilledIcon, UndoIcon, XmarkIcon } from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import Borders from "@dynatrace/strato-design-tokens/borders";
import { LevelChip, SeverityChip, Subtle } from "../ui";
import { clock } from "../format";
import { agentName } from "../../core/agents";
import { ACTION_LABELS } from "../../core/policy";
import type { Approval, Incident } from "../../core/model";
import { Countdown, MONO } from "../incident/live";
import { ACTION_CATEGORY, deciderName, undoText } from "./decision";

const CHANNEL: Record<Approval["channel"], string> = { app: "the app", slack: "Slack", teams: "Teams", email: "e-mail" };

const Block = ({ title, icon, children, extra }: { title: string; icon: React.ReactNode; children: React.ReactNode; extra?: React.ReactNode }) => (
  <div
    style={{
      background: Colors.Background.Container.Neutral.Subdued,
      border: `1px solid ${Colors.Border.Neutral.Default}`,
      borderRadius: Borders.Radius.Container.Default,
      padding: "11px 13px",
      display: "flex",
      flexDirection: "column",
      gap: 8,
      minWidth: 0,
    }}
  >
    <Flex alignItems="center" gap={6}>
      <span style={{ color: Colors.Text.Neutral.Subdued, display: "inline-flex" }}>{icon}</span>
      <Strong>{title}</Strong>
      {extra && <span style={{ marginLeft: "auto" }}>{extra}</span>}
    </Flex>
    {children}
  </div>
);

const Deadline = ({ a }: { a: Approval }) => {
  if (a.status === "pending") {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          gap: 2,
          padding: "8px 14px",
          borderRadius: Borders.Radius.Container.Default,
          border: `1px solid ${Colors.Border.Warning.Accent}`,
          background: Colors.Background.Container.Warning.Default,
          flexShrink: 0,
        }}
      >
        <Text textStyle="small" style={{ color: Colors.Text.Warning.Default, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" }}>
          Expires in
        </Text>
        <Countdown to={a.expiresAt} style={{ fontSize: 40, lineHeight: "44px", fontWeight: 700, color: Colors.Text.Warning.Default }} />
        <Subtle>at {clock(a.expiresAt)} · with no answer,</Subtle>
        <Subtle>nothing is executed</Subtle>
      </div>
    );
  }
  const tone = a.status === "approved" ? Colors.Text.Success.Default : a.status === "rejected" ? Colors.Text.Critical.Default : Colors.Text.Neutral.Subdued;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2, padding: "8px 14px", borderRadius: Borders.Radius.Container.Default, border: `1px solid ${Colors.Border.Neutral.Default}`, flexShrink: 0 }}>
      <Text style={{ fontWeight: 700, textTransform: "capitalize", color: tone }}>{a.status}</Text>
      <Subtle>
        {a.decidedBy ? `by ${a.decidedBy} · ` : ""}
        {clock(a.decidedAt ?? a.expiresAt)}
      </Subtle>
    </div>
  );
};

export const DecisionCard = ({ a, inc, busy, onDecide }: { a: Approval; inc?: Incident; busy: boolean; onDecide: (d: "approved" | "rejected") => void }) => {
  const navigate = useNavigate();
  const label = ACTION_LABELS[a.request.action];
  const provider = typeof a.request.params?.provider === "string" ? a.request.params.provider : undefined;
  // The incident's leading hypothesis justifies a mitigation; other requests (a freeze, a ticket) carry their own reason only.
  const hyp = inc && ACTION_CATEGORY[a.request.action] === "Mitigation" ? [...inc.hypotheses].filter((h) => h.status !== "discarded").sort((x, y) => y.confidence - x.confidence)[0] : undefined;
  const params = Object.entries(a.request.params ?? {}).filter(([k]) => k !== "provider" && k !== "rollbackFallback");
  const scope = typeof a.request.params?.scope === "string" ? a.request.params.scope.split(",").map((x) => x.trim()).filter(Boolean) : undefined;
  const radius = scope?.length ? scope : [a.request.target];
  const fallback = a.request.params?.rollbackFallback;
  const pending = a.status === "pending";

  return (
    <Surface style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16, minWidth: 0, borderTop: `3px solid ${pending ? Colors.Border.Warning.Accent : Colors.Border.Neutral.Default}` }}>
      <Flex gap={16} alignItems="flex-start">
        <Flex flexDirection="column" gap={8} style={{ flex: 1, minWidth: 0 }}>
          <Flex gap={6} alignItems="center" flexWrap="wrap">
            <LevelChip level={a.level} long />
            <Chip size="condensed">{ACTION_CATEGORY[a.request.action]}</Chip>
            {provider && (
              <Chip size="condensed" aria-label={`Provider ${provider}, named by the request; no integration is connected`}>
                {provider} · named, not connected
              </Chip>
            )}
            <Chip size="condensed" color={a.risk === "high" ? "critical" : a.risk === "medium" ? "warning" : "neutral"}>
              {a.risk} risk
            </Chip>
          </Flex>
          <Heading level={2} style={{ overflowWrap: "anywhere" }}>
            {label}: {a.request.target}
            <Text as="span" style={{ color: Colors.Text.Neutral.Subdued, fontSize: "inherit", fontWeight: 400 }}>
              {" "}
              in {a.request.environment}
            </Text>
          </Heading>
          <Flex alignItems="center" gap={6} style={{ color: Colors.Text.Neutral.Subdued }}>
            <SecurityIcon size="small" />
            <Text textStyle="small">
              Requested through the <Strong>Action Gateway</Strong> by <Strong>{agentName(String(a.request.requestedBy))}</Strong>
            </Text>
          </Flex>
          <Flex alignItems="center" gap={8} flexWrap="wrap">
            {a.incidentId ? (
              <>
                <Subtle>For incident</Subtle>
                {inc && <SeverityChip severity={inc.severity} />}
                <Link as="button" type="button" onClick={() => navigate(`/incidents/${a.incidentId}`)} style={{ ...MONO, display: "inline-flex", alignItems: "center", gap: 4 }}>
                  {a.incidentId} <ArrowRightIcon size="small" />
                </Link>
              </>
            ) : (
              <Subtle>Not linked to an incident</Subtle>
            )}
            <Text textStyle="small" style={{ ...MONO, color: Colors.Text.Neutral.Subdued }}>
              · requested at {clock(a.requestedAt)}
            </Text>
          </Flex>
        </Flex>
        <Deadline a={a} />
      </Flex>

      <Block
        title="Why"
        icon={<AiIcon />}
        extra={
          typeof a.request.confidence === "number" ? (
            <Chip size="condensed" color="primary">
              confidence {a.request.confidence.toFixed(2)}
            </Chip>
          ) : undefined
        }
      >
        <Text style={{ overflowWrap: "anywhere" }}>{a.request.reason}</Text>
        {hyp && hyp.evidence.length > 0 && (
          <Flex flexDirection="column" gap={6}>
            <Subtle>
              Evidence for the {hyp.status === "confirmed" ? "confirmed" : "leading"} hypothesis · {agentName(hyp.agent)}
            </Subtle>
            {hyp.evidence.map((ev) => (
              <Flex key={ev} gap={8} alignItems="flex-start">
                <CheckmarkIcon size="small" style={{ color: Colors.Text.Success.Default, marginTop: 3, flexShrink: 0 }} />
                <Text style={{ overflowWrap: "anywhere" }}>{ev}</Text>
              </Flex>
            ))}
          </Flex>
        )}
      </Block>

      <Grid gridTemplateColumns="repeat(auto-fit, minmax(200px, 1fr))" gap={12}>
        <Block title="What will happen" icon={<PlayIcon />}>
          <Text>
            <Strong>{label}</Strong> on <span style={MONO}>{a.request.target}</span> in {a.request.environment}
            {provider ? `, in ${provider}` : ""}.
          </Text>
          {params.length > 0 && (
            <Flex flexDirection="column" gap={4}>
              {params.map(([k, v]) => (
                <Flex key={k} gap={8}>
                  <Subtle style={{ minWidth: 72 }}>{k}</Subtle>
                  <Text textStyle="small" style={{ ...MONO, overflowWrap: "anywhere" }}>
                    {String(v)}
                  </Text>
                </Flex>
              ))}
            </Flex>
          )}
          <Subtle>The executor is simulated in this version: policy, approval, journal and audit are real; the change on the target system is not.</Subtle>
        </Block>
        <Block title="Blast radius" icon={<TargetFilledIcon />}>
          <Flex gap={6} flexWrap="wrap">
            {radius.map((s) => (
              <Chip key={s} size="condensed">
                <Chip.Prefix>
                  <ServicesIcon />
                </Chip.Prefix>
                {s}
              </Chip>
            ))}
          </Flex>
          <Subtle>{scope?.length ? "The scope named in the request." : "The target named in the request. Dependencies are not resolved here; check Smartscape for what calls it."}</Subtle>
        </Block>
        <Block title="Way back" icon={<UndoIcon />}>
          <Text>{undoText(a)}</Text>
          {typeof fallback === "string" && <Subtle>If this does not resolve it, the planned fallback is a rollback of {fallback}.</Subtle>}
        </Block>
      </Grid>

      {pending && (
        <Flex flexDirection="column" gap={8}>
          <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" }}>
            After you approve
          </Text>
          <Grid gridTemplateColumns="repeat(auto-fit, minmax(180px, 1fr))" gap={12}>
            {[
              ["Audit first", "Your decision is written to the incident journal before anything runs."],
              ["Policy checked again", "The Action Gateway re-checks the autonomy policy, then executes."],
              ["Result recorded", "The outcome goes to the journal; verification starts as pending."],
            ].map(([t, d], i) => (
              <Flex key={t} gap={8} alignItems="flex-start">
                <span
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: "50%",
                    border: `1.5px solid ${Colors.Border.Neutral.Accent}`,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    fontSize: 11,
                    fontWeight: 700,
                    ...MONO,
                  }}
                >
                  {i + 1}
                </span>
                <Flex flexDirection="column">
                  <Strong>{t}</Strong>
                  <Subtle>{d}</Subtle>
                </Flex>
              </Flex>
            ))}
          </Grid>
        </Flex>
      )}

      <Flex flexDirection="column" gap={8} style={{ paddingTop: 14, borderTop: `1px solid ${Colors.Border.Neutral.Default}` }}>
        {pending ? (
          <>
            <Flex gap={8} flexWrap="wrap" alignItems="center">
              <Button variant="emphasized" color="success" disabled={busy} onClick={() => onDecide("approved")} style={{ padding: "0 24px", minHeight: 44, fontSize: 16 }}>
                <Button.Prefix>
                  <CheckmarkIcon />
                </Button.Prefix>
                Approve
                <Button.Suffix>
                  <KeyboardShortcut keys="A" variant="minimal" />
                </Button.Suffix>
              </Button>
              <Button disabled={busy} onClick={() => onDecide("rejected")} style={{ minHeight: 44 }}>
                <Button.Prefix>
                  <XmarkIcon />
                </Button.Prefix>
                Reject
                <Button.Suffix>
                  <KeyboardShortcut keys="R" variant="minimal" />
                </Button.Suffix>
              </Button>
            </Flex>
            <Flex alignItems="center" gap={6} style={{ color: Colors.Text.Neutral.Subdued }}>
              <AccountIcon size="small" />
              <Text textStyle="small">
                Approver role: <Strong>{a.approverRole}</Strong>. ACC records the decision as {deciderName()}.
              </Text>
            </Flex>
            <Flex alignItems="center" gap={6} style={{ color: Colors.Text.Neutral.Subdued }}>
              <ChatIcon size="small" />
              <Text textStyle="small">{a.channel === "app" ? "Waiting in this app." : `Also sent by ${CHANNEL[a.channel]}.`} The first answer counts.</Text>
            </Flex>
          </>
        ) : (
          <Text style={{ color: Colors.Text.Neutral.Subdued }}>
            {a.execution ? `Result: ${a.execution.message}` : a.comment ? `“${a.comment}”` : a.status === "expired" ? "Expired without an answer. Nothing was executed." : "No execution recorded."}
          </Text>
        )}
      </Flex>
    </Surface>
  );
};
