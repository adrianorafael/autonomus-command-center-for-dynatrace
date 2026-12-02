/**
 * Autonomy matrix: one row per action type, one level picker per environment, the four levels side
 * by side with the current one filled. Cells at L2 form the amber band (a person approves first);
 * rows changed since the last save are marked with what they were.
 */
import React from "react";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { ClockIcon, CheckmarkIcon, HostsIcon } from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { ACTION_LABELS, LEVEL_TEXT } from "../../core/policy";
import type { AccConfig, AutonomyLevel, Environment, PolicyRule } from "../../core/model";

export const LEVELS: AutonomyLevel[] = ["L0", "L1", "L2", "L3"];
export const ENVS: Environment[] = ["production", "staging", "development"];
export const ENV_TEXT: Record<Environment, string> = { production: "Production", staging: "Staging", development: "Development" };

/** Same semantic colours as LevelChip: L1 primary, L2 warning (a person decides), L3 success. */
const LEVEL_COLOR: Record<AutonomyLevel, "neutral" | "primary" | "warning" | "success"> = { L0: "neutral", L1: "primary", L2: "warning", L3: "success" };

const ITSM_NAME: Record<AccConfig["itsm"], string> = { servicenow: "ServiceNow", jira: "Jira Service Management", none: "no ITSM selected" };

/** Four-level segmented picker built from Strato buttons (toggle buttons in a labelled group). */
export const LevelPicker = ({ value, onChange, label, disabled }: { value: AutonomyLevel; onChange: (l: AutonomyLevel) => void; label: string; disabled?: boolean }) => (
  <div role="group" aria-label={label} style={{ display: "inline-flex", gap: 4, padding: 4, borderRadius: 8, border: `1px solid ${Colors.Border.Neutral.Default}` }}>
    {LEVELS.map((l) => {
      const on = l === value;
      return (
        <Button
          key={l}
          size="condensed"
          aria-pressed={on}
          aria-label={`${l} · ${LEVEL_TEXT[l].name}`}
          variant={on ? "accent" : "default"}
          color={on ? LEVEL_COLOR[l] : "neutral"}
          disabled={disabled}
          onClick={() => onChange(l)}
          style={{ minWidth: 30, justifyContent: "center" }}
        >
          {l}
        </Button>
      );
    })}
  </div>
);

const COLS = "minmax(170px, 1.4fr) repeat(3, 156px) minmax(150px, 0.8fr)";

const HeaderCell = ({ children }: { children: React.ReactNode }) => (
  <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued, textTransform: "uppercase", letterSpacing: "0.06em", fontSize: 11 }}>
    {children}
  </Text>
);

export const PolicyMatrix = ({
  draft,
  saved,
  onChange,
}: {
  draft: AccConfig;
  saved: AccConfig;
  onChange: (action: PolicyRule["action"], env: Environment, level: AutonomyLevel) => void;
}) => (
  <div style={{ overflowX: "auto", minWidth: 0 }}>
    <div role="table" aria-label="Autonomy policy by action type and environment" style={{ minWidth: 830 }}>
      <div role="row" style={{ display: "grid", gridTemplateColumns: COLS, gap: 8, alignItems: "center", padding: "8px 8px", borderBottom: `1px solid ${Colors.Border.Neutral.Default}` }}>
        <span role="columnheader">
          <HeaderCell>Action type</HeaderCell>
        </span>
        {ENVS.map((e) => (
          <span role="columnheader" key={e}>
            <Flex alignItems="center" gap={4}>
              {e === "production" && <HostsIcon />}
              <HeaderCell>{ENV_TEXT[e]}</HeaderCell>
            </Flex>
          </span>
        ))}
        <span role="columnheader">
          <HeaderCell>Who approves at L2</HeaderCell>
        </span>
      </div>
      {draft.policy.map((r) => {
        const before = saved.policy.find((p) => p.action === r.action);
        const changed = ENVS.filter((e) => before && before[e] !== r[e]);
        const hasL2 = ENVS.some((e) => r[e] === "L2");
        const sub =
          changed.length > 0
            ? changed.map((e) => `${ENV_TEXT[e]} was ${before?.[e]}`).join(" · ")
            : `${r.action.startsWith("itsm-") ? `${ITSM_NAME[draft.itsm]} · ` : r.action === "annotate-problem" ? "Dynatrace · incident journal · " : ""}${r.risk} risk`;
        return (
          <div
            role="row"
            key={r.action}
            style={{
              display: "grid",
              gridTemplateColumns: COLS,
              gap: 8,
              alignItems: "center",
              padding: "8px 8px",
              borderBottom: `1px solid ${Colors.Border.Neutral.Default}`,
              background: changed.length ? Colors.Background.Container.Primary.Default : undefined,
              boxShadow: changed.length ? `inset 3px 0 0 ${Colors.Border.Primary.Accent}` : undefined,
            }}
          >
            <span role="rowheader" style={{ minWidth: 0 }}>
              <Flex flexDirection="column" gap={2}>
                <Text textStyle="base-emphasized">{ACTION_LABELS[r.action]}</Text>
                <Text textStyle="small" style={{ color: changed.length ? Colors.Text.Primary.Default : Colors.Text.Neutral.Subdued }}>
                  {changed.length > 0 && <strong>changed · </strong>}
                  {sub}
                </Text>
              </Flex>
            </span>
            {ENVS.map((e) => (
              <span
                role="cell"
                key={e}
                style={{
                  padding: 6,
                  borderRadius: 8,
                  border: `1px solid ${r[e] === "L2" ? Colors.Border.Warning.Accent : "transparent"}`,
                  background: r[e] === "L2" ? Colors.Background.Container.Warning.Default : undefined,
                  justifySelf: "start",
                }}
              >
                <LevelPicker value={r[e]} label={`${ACTION_LABELS[r.action]} in ${ENV_TEXT[e]}`} onChange={(l) => onChange(r.action, e, l)} />
              </span>
            ))}
            <span role="cell" style={{ minWidth: 0 }}>
              {hasL2 ? (
                <Flex flexDirection="column" gap={2}>
                  <Text textStyle="small-emphasized" style={{ color: Colors.Text.Warning.Default }}>
                    {r.approverRole && r.approverRole !== "—" ? r.approverRole : "Operations lead"}
                  </Text>
                  <Flex alignItems="center" gap={4} style={{ color: Colors.Text.Neutral.Subdued }}>
                    <ClockIcon />
                    <Text textStyle="small">expires in {draft.approvalTimeoutMinutes} min</Text>
                  </Flex>
                </Flex>
              ) : ENVS.some((e) => r[e] === "L3") ? (
                <Flex flexDirection="column" gap={2}>
                  <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
                    {r.approverRole && r.approverRole !== "—" ? r.approverRole : "Operations lead"}
                  </Text>
                  <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
                    if confidence is low
                  </Text>
                </Flex>
              ) : (
                <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
                  — not applicable
                </Text>
              )}
            </span>
          </div>
        );
      })}
    </div>
  </div>
);

/** Level legend with the amber-band explanation. */
export const LevelLegend = () => (
  <Flex alignItems="center" gap={16} flexWrap="wrap">
    {LEVELS.map((l) => (
      <Flex key={l} alignItems="center" gap={8}>
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            padding: "1px 6px",
            borderRadius: 4,
            background:
              l === "L0"
                ? Colors.Background.Container.Neutral.Emphasized
                : l === "L1"
                  ? Colors.Background.Container.Primary.Emphasized
                  : l === "L2"
                    ? Colors.Background.Container.Warning.Emphasized
                    : Colors.Background.Container.Success.Emphasized,
          }}
        >
          {l}
        </span>
        <Text textStyle="small">{LEVEL_TEXT[l].name}</Text>
      </Flex>
    ))}
    <Flex alignItems="center" gap={8} style={{ color: Colors.Text.Warning.Default }}>
      <CheckmarkIcon />
      <Text textStyle="small">Amber band: a person approves first</Text>
    </Flex>
  </Flex>
);
