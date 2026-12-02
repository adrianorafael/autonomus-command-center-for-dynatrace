/**
 * Configuration — "How much may the agents do on their own, and who approves the rest?"
 * Focal point: the autonomy matrix. Each row is an action type, each picker shows the four levels side
 * by side with the current one filled; the amber band shows where a person gates the action. "Pause
 * autonomy" stays visible on every section (user control and freedom). Saved to App State; every agent
 * reads it at run time, so no workflow needs editing.
 */
import React, { useEffect, useRef, useState } from "react";
import { PageLayout, Flex, Grid, Surface, useBreakpoint } from "@dynatrace/strato-components/layouts";
import { Heading, Text, Strong } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Select, NumberInputV2 as NumberInput, FormField, Label } from "@dynatrace/strato-components/forms";
import { MessageContainer } from "@dynatrace/strato-components/content";
import { showToast } from "@dynatrace/strato-components/notifications";
import { CheckmarkIcon, InformationIcon, SecurityIcon } from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useAcc } from "../data/AccContext";
import { Panel, Subtle } from "../components/ui";
import { ENVS, LevelLegend, PolicyMatrix } from "../components/settings/PolicyMatrix";
import { SECTIONS, SettingsNav, SettingsRail, type SectionId } from "../components/settings/SettingsSide";
import type { AccConfig, AutonomyLevel, Environment, PolicyRule } from "../core/model";

const SUBTITLE: Record<SectionId, string> = {
  integrations: "Where official records and approval requests go.",
  autonomy: "The level belongs to the action type, combined with the environment. It does not belong to the agent.",
  incidents: "When an incident is major, how long a request waits, and how sure an agent must be to act alone.",
  demo: "Load a realistic major incident to explore ACC; remove it when done.",
};

/** Number of individual settings that differ between the draft and the saved configuration. */
function countChanges(draft: AccConfig, saved: AccConfig): number {
  let n = 0;
  for (const r of draft.policy) {
    const s = saved.policy.find((p) => p.action === r.action);
    for (const e of ENVS) if (!s || s[e] !== r[e]) n++;
  }
  const keys: (keyof AccConfig)[] = ["paused", "itsm", "approvalChannel", "approvalTimeoutMinutes", "minConfidenceToAct"];
  for (const k of keys) if (draft[k] !== saved[k]) n++;
  if (draft.majorIncident.minAffectedUsers !== saved.majorIncident.minAffectedUsers) n++;
  if (draft.wallMode.rotateSeconds !== saved.wallMode.rotateSeconds) n++;
  return n;
}

export const SettingsPage = () => {
  const { config, saveConfig, loadDemo, clearDemo, offline } = useAcc();
  const [draft, setDraft] = useState<AccConfig>(config);
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState<SectionId>("autonomy");
  const wide = useBreakpoint("(min-width: 1600px)");
  const narrow = useBreakpoint("(max-width: 1000px)");

  // The context refreshes every 15 s with a new object; reset the draft only when the saved content changes.
  const savedKey = JSON.stringify(config);
  const lastKey = useRef(savedKey);
  useEffect(() => {
    if (lastKey.current !== savedKey) {
      lastKey.current = savedKey;
      setDraft(config);
    }
  }, [savedKey, config]);

  const changes = countChanges(draft, config);
  const dirty = changes > 0;
  const setRule = (action: PolicyRule["action"], env: Environment, level: AutonomyLevel) =>
    setDraft((d) => ({ ...d, policy: d.policy.map((r) => (r.action === action ? { ...r, [env]: level } : r)) }));

  const save = async () => {
    setBusy(true);
    try {
      await saveConfig(draft);
      showToast({ type: "success", title: "Settings saved", message: "Agents use them from their next run." });
    } catch (e) {
      showToast({ type: "critical", title: "Not saved", message: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };
  const demo = async (load: boolean) => {
    setBusy(true);
    try {
      const n = load ? await loadDemo() : await clearDemo();
      showToast({ type: "success", title: load ? "Demonstration scenario loaded" : "Demonstration records removed", message: `${n} records` });
    } catch (e) {
      showToast({ type: "critical", title: "Failed", message: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const title = SECTIONS.find((s) => s.id === section)?.label ?? "Settings";

  const center = (
    <Surface style={{ padding: 16, display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
      <Flex justifyContent="space-between" alignItems="center" gap={12} flexWrap="wrap">
        <Heading level={3}>{title}</Heading>
        <Flex alignItems="center" gap={8} flexWrap="wrap">
          {dirty && (
            <Flex alignItems="center" gap={4} style={{ color: Colors.Text.Primary.Default }}>
              <InformationIcon />
              <Text textStyle="small">
                {changes} unsaved {changes === 1 ? "change" : "changes"}
              </Text>
            </Flex>
          )}
          <Button disabled={!dirty || busy} onClick={() => setDraft(config)}>
            Discard
          </Button>
          <Button variant="emphasized" color="primary" disabled={!dirty || busy} onClick={() => void save()}>
            <Button.Prefix>
              <CheckmarkIcon />
            </Button.Prefix>
            Save
          </Button>
        </Flex>
      </Flex>
      <Text style={{ color: Colors.Text.Neutral.Subdued, marginTop: -8 }}>{SUBTITLE[section]}</Text>

      {section === "autonomy" && (
        <>
          <LevelLegend />
          {draft.paused && (
            <MessageContainer variant="warning">
              <MessageContainer.Description>
                Autonomy is paused{draft.paused !== config.paused ? " (after you save)" : ""}: every action is recorded as a recommendation (L1); nothing is executed or sent for approval.
              </MessageContainer.Description>
            </MessageContainer>
          )}
          <PolicyMatrix draft={draft} saved={config} onChange={setRule} />
          <Flex
            gap={8}
            alignItems="flex-start"
            style={{ padding: "10px 12px", borderRadius: 8, background: Colors.Background.Container.Neutral.Default, color: Colors.Text.Neutral.Subdued }}
          >
            <span style={{ flexShrink: 0, display: "inline-flex" }}>
              <SecurityIcon />
            </span>
            <Text textStyle="small">
              Every action is written to the incident journal before anything runs. An approval that expires is not executed. Below {Math.round(draft.minConfidenceToAct * 100)}% confidence, an L3
              action asks a person first. The executor is simulated in this version: policy, approvals, journal and audit are real; the final effect is not.
            </Text>
          </Flex>
        </>
      )}

      {section === "incidents" && (
        <Grid gridTemplateColumns="repeat(auto-fit, minmax(260px, 1fr))" gap={16}>
          <FormField>
            <Label>Major incident from affected users</Label>
            <NumberInput value={draft.majorIncident.minAffectedUsers} min={1} max={1000000} onChange={(v) => setDraft({ ...draft, majorIncident: { ...draft.majorIncident, minAffectedUsers: Number(v ?? 500) } })} />
          </FormField>
          <FormField>
            <Label>Approval timeout (minutes)</Label>
            <NumberInput value={draft.approvalTimeoutMinutes} min={5} max={1440} onChange={(v) => setDraft({ ...draft, approvalTimeoutMinutes: Number(v ?? 60) })} />
          </FormField>
          <FormField>
            <Label>Minimum confidence for an agent to act alone (%)</Label>
            <NumberInput value={Math.round(draft.minConfidenceToAct * 100)} min={50} max={100} onChange={(v) => setDraft({ ...draft, minConfidenceToAct: Number(v ?? 80) / 100 })} />
          </FormField>
          <Subtle>Severities {draft.majorIncident.severities.join(" and ")} are always major.</Subtle>
        </Grid>
      )}

      {section === "integrations" && (
        <Grid gridTemplateColumns="repeat(auto-fit, minmax(260px, 1fr))" gap={16}>
          <FormField>
            <Label>ITSM for official records</Label>
            <Select value={draft.itsm} onChange={(v) => v && setDraft({ ...draft, itsm: v })}>
              <Select.Content>
                <Select.Option value="servicenow">ServiceNow</Select.Option>
                <Select.Option value="jira">Jira Service Management</Select.Option>
                <Select.Option value="none">None</Select.Option>
              </Select.Content>
            </Select>
          </FormField>
          <FormField>
            <Label>Approval channel</Label>
            <Select value={draft.approvalChannel} onChange={(v) => v && setDraft({ ...draft, approvalChannel: v })}>
              <Select.Content>
                <Select.Option value="app">ACC Approvals inbox</Select.Option>
                <Select.Option value="slack">Slack (buttons)</Select.Option>
                <Select.Option value="teams">Microsoft Teams (link to ACC)</Select.Option>
                <Select.Option value="email">E-mail</Select.Option>
              </Select.Content>
            </Select>
          </FormField>
          <FormField>
            <Label>Wall mode rotation (seconds)</Label>
            <NumberInput value={draft.wallMode.rotateSeconds} min={10} max={300} onChange={(v) => setDraft({ ...draft, wallMode: { rotateSeconds: Number(v ?? 20) } })} />
          </FormField>
          <Subtle>The connections themselves are created in Dynatrace (Settings → Connections). ACC does not check their health. Credentials never pass through ACC.</Subtle>
        </Grid>
      )}

      {section === "demo" && (
        <Panel title="Demonstration scenario" question="Separate from live data: everything it creates is flagged demo.">
          <Text textStyle="small">
            Loads three incidents, three approvals, one post-mortem and SLO and coverage snapshots, all flagged <Strong>demo</Strong>. Live problems, real SLOs and your own records are never touched.
          </Text>
          <Flex gap={8} flexWrap="wrap">
            <Button disabled={busy} onClick={() => void demo(true)}>
              Load demonstration scenario
            </Button>
            <Button disabled={busy} onClick={() => void demo(false)}>
              Remove demonstration records
            </Button>
          </Flex>
          {offline && <Subtle>Offline preview: the scenario lives in memory and is reloaded on every visit.</Subtle>}
          <Subtle>Audit: every gateway decision, approval and execution is in each incident&apos;s journal.</Subtle>
        </Panel>
      )}
    </Surface>
  );

  const nav = (
    <SettingsNav section={section} onSection={setSection} paused={draft.paused} pausedSaved={config.paused} onPause={(v) => setDraft({ ...draft, paused: v })} />
  );
  const rail = <SettingsRail draft={draft} saved={config} onEdit={() => setSection("integrations")} />;

  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={24} gap={16}>
        {narrow ? (
          <Flex flexDirection="column" gap={16}>
            {nav}
            {center}
            {rail}
          </Flex>
        ) : wide ? (
          <Grid gridTemplateColumns="200px minmax(0, 1fr) 280px" gap={16} style={{ alignItems: "stretch" }}>
            {nav}
            {center}
            {rail}
          </Grid>
        ) : (
          <Grid gridTemplateColumns="200px minmax(0, 1fr)" gap={16} style={{ alignItems: "stretch" }}>
            {nav}
            <Flex flexDirection="column" gap={16} style={{ minWidth: 0 }}>
              {center}
              <SettingsRail draft={draft} saved={config} onEdit={() => setSection("integrations")} row />
            </Flex>
          </Grid>
        )}
      </Flex>
    </PageLayout.Content>
  );
};
