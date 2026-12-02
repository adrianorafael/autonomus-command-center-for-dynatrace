/**
 * Approvals — "What is waiting for my decision, and what was decided?"
 * Focal point: one decision at a time, large, in the centre; Approve is the only filled colour. The queue and the
 * decisions (left) and the incident, approver and audit trail (right) stay in a lower tone.
 * Error prevention (Nielsen #5): why, evidence, effect, blast radius and the way back come before the buttons.
 * Efficiency: J / K move through the queue, A approves, R rejects. The same request reaches people by Teams, Slack,
 * e-mail or notification; every link opens this screen on the right decision (?id=<approval id>).
 */
import React, { useCallback, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { PageLayout, Flex, Grid } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useAcc } from "../data/AccContext";
import { Panel, Subtle } from "../components/ui";
import { DecidedList, PendingQueue, decidedAt } from "../components/approvals/ApprovalQueue";
import { DecisionCard } from "../components/approvals/DecisionCard";
import { AuditTrail, IncidentSummary, WhoApproves } from "../components/approvals/ApprovalContext";
import { useDecision } from "../components/approvals/decision";

const editable = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.getAttribute("role") === "textbox");
};

export const ApprovalsPage = () => {
  const { approvals, incidents, loading, config } = useAcc();
  const [params, setParams] = useSearchParams();
  const pending = useMemo(() => approvals.filter((a) => a.status === "pending").sort((x, y) => x.expiresAt.localeCompare(y.expiresAt)), [approvals]);
  const decided = useMemo(() => approvals.filter((a) => a.status !== "pending").sort((x, y) => decidedAt(y).localeCompare(decidedAt(x))), [approvals]);
  const wanted = params.get("id") ?? undefined;
  const selected = approvals.find((a) => a.id === wanted) ?? pending[0] ?? decided[0];
  const inc = selected?.incidentId ? incidents.find((i) => i.id === selected.incidentId) : undefined;
  const { busy, act } = useDecision(selected);
  const select = useCallback(
    (id: string) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("id", id);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || editable(e.target)) return;
      const k = e.key.toLowerCase();
      if (k === "j" || k === "k") {
        const list = [...pending, ...decided];
        if (list.length === 0) return;
        const i = Math.max(0, list.findIndex((a) => a.id === selected?.id));
        const next = list[Math.min(list.length - 1, Math.max(0, i + (k === "j" ? 1 : -1)))];
        select(next.id);
        e.preventDefault();
      } else if ((k === "a" || k === "r") && selected?.status === "pending" && !busy) {
        e.preventDefault();
        void act(k === "a" ? "approved" : "rejected");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pending, decided, selected, busy, act, select]);

  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={16} gap={16} style={{ minWidth: 0 }}>
        <Flex alignItems="baseline" gap={12} flexWrap="wrap">
          <Heading level={2}>Approvals</Heading>
          <Text style={{ color: Colors.Text.Neutral.Subdued }}>
            High-impact actions wait here for a person. Requests expire after {config.approvalTimeoutMinutes} minutes; nothing runs on expiry.
          </Text>
        </Flex>
        <Grid gridTemplateColumns="minmax(240px, 300px) minmax(0, 1fr) minmax(260px, 328px)" gap={16} style={{ alignItems: "start" }}>
          <Flex flexDirection="column" gap={16} style={{ minWidth: 0 }}>
            <PendingQueue pending={pending} incidents={incidents} selectedId={selected?.id} onSelect={select} />
            <DecidedList decided={decided} selectedId={selected?.id} onSelect={select} />
          </Flex>
          {selected ? (
            <DecisionCard a={selected} inc={inc} busy={busy} onDecide={(d) => void act(d)} />
          ) : (
            <Panel title={loading ? "Loading approvals…" : "Nothing to decide"}>
              <Subtle>No approval request yet. When an agent asks for an L2 action, it appears here with its context.</Subtle>
            </Panel>
          )}
          <Flex flexDirection="column" gap={16} style={{ minWidth: 0 }}>
            {selected && (
              <>
                <IncidentSummary inc={inc} incidentId={selected.incidentId} />
                <WhoApproves a={selected} />
                <AuditTrail a={selected} inc={inc} />
              </>
            )}
          </Flex>
        </Grid>
      </Flex>
    </PageLayout.Content>
  );
};
