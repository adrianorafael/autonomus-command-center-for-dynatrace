/**
 * Side pieces of the Settings screen: section navigation, the always-visible "Pause autonomy" card
 * (user control and freedom), and the right rail with the integrations ACC uses and the last change.
 * Connection health and a per-change history have no data source in ACC; they are said to be not
 * checked / not recorded rather than shown.
 */
import React from "react";
import { Flex, Grid, Surface, Divider } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Switch } from "@dynatrace/strato-components/forms";
import { ChatIcon, ConnectorIcon, DocumentStackIcon, HistoryIcon, LockIcon, MailIcon, PauseIcon, SecurityIcon, ViewIcon, WarningIcon } from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { ago, dateTime } from "../format";
import type { AccConfig } from "../../core/model";

export type SectionId = "integrations" | "autonomy" | "incidents" | "demo";

export const SECTIONS: { id: SectionId; label: string; icon: React.ReactNode }[] = [
  { id: "integrations", label: "Integrations", icon: <ConnectorIcon /> },
  { id: "autonomy", label: "Autonomy policies", icon: <SecurityIcon /> },
  { id: "incidents", label: "Incident rules", icon: <WarningIcon /> },
  { id: "demo", label: "Audit and demo mode", icon: <ViewIcon /> },
];

const Caption = ({ children }: { children: React.ReactNode }) => (
  <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued, textTransform: "uppercase", letterSpacing: "0.08em", fontSize: 11, padding: "0 8px" }}>
    {children}
  </Text>
);

export const SettingsNav = ({
  section,
  onSection,
  paused,
  pausedSaved,
  onPause,
}: {
  section: SectionId;
  onSection: (s: SectionId) => void;
  paused: boolean;
  pausedSaved: boolean;
  onPause: (v: boolean) => void;
}) => (
  <Flex flexDirection="column" gap={16} style={{ minWidth: 0, height: "100%" }}>
    <Flex flexDirection="column" gap={4} role="navigation" aria-label="Settings sections">
      <Caption>Configuration</Caption>
      {SECTIONS.map((s) => (
        <Button
          key={s.id}
          width="full"
          textAlign="start"
          variant={section === s.id ? "emphasized" : "default"}
          color={section === s.id ? "primary" : "neutral"}
          aria-current={section === s.id ? "page" : undefined}
          onClick={() => onSection(s.id)}
        >
          <Button.Prefix>{s.icon}</Button.Prefix>
          {s.label}
        </Button>
      ))}
    </Flex>
    <Surface style={{ padding: 16, marginTop: 8, display: "flex", flexDirection: "column", gap: 8, outline: paused ? `2px solid ${Colors.Border.Warning.Accent}` : undefined, outlineOffset: -1 }}>
      <Flex alignItems="center" gap={8}>
        <PauseIcon />
        <Heading level={6}>Pause autonomy</Heading>
      </Flex>
      <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
        Downgrades every action to L1 at once. Agents keep investigating and recommending.
      </Text>
      <Switch value={paused} onChange={(v: boolean) => onPause(v)} name="paused">
        {paused ? "On: actions are recommendations only" : "Off"}
      </Switch>
      {paused !== pausedSaved && (
        <Text textStyle="small" style={{ color: Colors.Text.Primary.Default }}>
          Takes effect when you save.
        </Text>
      )}
    </Surface>
  </Flex>
);

const ITSM_TEXT: Record<AccConfig["itsm"], string> = { servicenow: "ServiceNow", jira: "Jira Service Management", none: "None" };
const CHANNEL_TEXT: Record<AccConfig["approvalChannel"], string> = {
  app: "ACC Approvals inbox",
  slack: "Slack (buttons)",
  teams: "Microsoft Teams (link to ACC)",
  email: "E-mail",
};

const IntegrationRow = ({ icon, name, role, state }: { icon: React.ReactNode; name: string; role: string; state: React.ReactNode }) => (
  <Flex gap={12} alignItems="flex-start" style={{ padding: "12px 8px", borderBottom: `1px solid ${Colors.Border.Neutral.Default}` }}>
    <span style={{ color: Colors.Text.Neutral.Subdued, marginTop: 2, flexShrink: 0, display: "inline-flex" }}>{icon}</span>
    <Flex flexDirection="column" gap={2} style={{ minWidth: 0, flex: 1 }}>
      <Flex justifyContent="space-between" gap={8}>
        <Text textStyle="base-emphasized">{name}</Text>
      </Flex>
      <Flex justifyContent="space-between" gap={8} flexWrap="wrap">
        <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
          {role}
        </Text>
        {state}
      </Flex>
    </Flex>
  </Flex>
);

const NotChecked = () => (
  <Flex alignItems="center" gap={4}>
    <span aria-hidden style={{ width: 8, height: 8, borderRadius: "50%", border: `1.5px solid ${Colors.Text.Neutral.Subdued}` }} />
    <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
      connection not checked
    </Text>
  </Flex>
);

export const SettingsRail = ({ draft, saved, onEdit, row = false }: { draft: AccConfig; saved: AccConfig; onEdit: () => void; row?: boolean }) => (
  <Grid gridTemplateColumns={row ? "repeat(auto-fit, minmax(300px, 1fr))" : "minmax(0, 1fr)"} gap={16} style={{ minWidth: 0, alignContent: "start" }}>
    <Surface style={{ padding: 16, display: "flex", flexDirection: "column", gap: 4 }}>
      <Flex justifyContent="space-between" alignItems="center" gap={8}>
        <Flex alignItems="center" gap={8}>
          <ConnectorIcon />
          <Heading level={5}>Integrations</Heading>
        </Flex>
        <Button size="condensed" onClick={onEdit}>
          Change
        </Button>
      </Flex>
      <IntegrationRow icon={<DocumentStackIcon />} name={ITSM_TEXT[draft.itsm]} role="ITSM for official records" state={draft.itsm === "none" ? <Text textStyle="small">not configured</Text> : <NotChecked />} />
      <IntegrationRow
        icon={draft.approvalChannel === "email" ? <MailIcon /> : <ChatIcon />}
        name={CHANNEL_TEXT[draft.approvalChannel]}
        role="Approval requests"
        state={draft.approvalChannel === "app" ? <Text textStyle="small" style={{ color: Colors.Text.Success.Default }}>built in</Text> : <NotChecked />}
      />
      <Flex gap={8} alignItems="flex-start" style={{ padding: "12px 8px 0", color: Colors.Text.Neutral.Subdued }}>
        <span style={{ flexShrink: 0, display: "inline-flex" }}>
          <LockIcon />
        </span>
        <Text textStyle="small">Connections are created in Dynatrace (Settings → Connections). Credentials never pass through ACC and never appear here.</Text>
      </Flex>
    </Surface>
    <Surface style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
      <Flex alignItems="center" gap={8}>
        <HistoryIcon />
        <Heading level={5}>Latest change</Heading>
      </Flex>
      {saved.updatedAt ? (
        <Text textStyle="small">
          Settings saved <strong>{ago(saved.updatedAt)}</strong> ({dateTime(saved.updatedAt)}).
        </Text>
      ) : (
        <Text textStyle="small">Never saved: the default policy is in use.</Text>
      )}
      <Divider />
      <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
        Who changed what is not recorded yet; every action decided under this policy is in the incident journal.
      </Text>
    </Surface>
  </Grid>
);
