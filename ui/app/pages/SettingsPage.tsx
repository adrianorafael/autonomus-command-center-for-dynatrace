/**
 * Configuration — "How much may the agents do on their own, and who approves the rest?"
 * The autonomy matrix is the product's most consequential setting, so it sits first, with the
 * global pause next to it (user control and freedom, Nielsen #3). Saved to App State; every agent
 * reads it at run time, so no workflow needs editing.
 */
import React, { useEffect, useState } from "react";
import { PageLayout, Flex, Grid } from "@dynatrace/strato-components/layouts";
import { Text, Strong } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Select, Switch, NumberInput, FormField, Label } from "@dynatrace/strato-components/forms";
import { DataTable } from "@dynatrace/strato-components/tables";
import { MessageContainer } from "@dynatrace/strato-components/content";
import { showToast } from "@dynatrace/strato-components/notifications";
import { useAcc } from "../data/AccContext";
import { PageTitle, Panel, Subtle } from "../components/ui";
import { ACTION_LABELS, LEVEL_TEXT } from "../core/policy";
import type { AccConfig, AutonomyLevel, Environment, PolicyRule } from "../core/model";

const LEVELS: AutonomyLevel[] = ["L0", "L1", "L2", "L3"];
const ENVS: Environment[] = ["production", "staging", "development"];

const LevelSelect = ({ value, onChange, label }: { value: AutonomyLevel; onChange: (v: AutonomyLevel) => void; label: string }) => (
  <Select value={value} onChange={(v) => v && onChange(v as AutonomyLevel)} aria-label={label}>
    <Select.Content>
      {LEVELS.map((l) => (
        <Select.Option key={l} value={l}>
          {`${l} · ${LEVEL_TEXT[l].name}`}
        </Select.Option>
      ))}
    </Select.Content>
  </Select>
);

export const SettingsPage = () => {
  const { config, saveConfig, loadDemo, clearDemo, offline } = useAcc();
  const [draft, setDraft] = useState<AccConfig>(config);
  const [busy, setBusy] = useState(false);
  useEffect(() => setDraft(config), [config]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(config);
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

  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={24} gap={16}>
        <PageTitle
          title="Settings"
          subtitle="Saved in App State and read by every agent at run time."
          actions={
            <>
              <Button disabled={!dirty || busy} onClick={() => setDraft(config)}>Discard</Button>
              <Button variant="emphasized" color="primary" disabled={!dirty || busy} onClick={() => void save()}>Save settings</Button>
            </>
          }
        />
        <Panel title="Global pause" question="Stop every autonomous action at once. Agents keep observing and recommending.">
          <Flex gap={12} alignItems="center">
            <Switch value={draft.paused} onChange={(v: boolean) => setDraft({ ...draft, paused: v })} name="paused">
              {draft.paused ? "Paused: every action becomes a recommendation (L1)" : "Running: the autonomy policy below applies"}
            </Switch>
          </Flex>
          {draft.paused && (
            <MessageContainer variant="warning">
              <MessageContainer.Description>While paused, nothing is executed or sent for approval; agents only record what they would do.</MessageContainer.Description>
            </MessageContainer>
          )}
        </Panel>
        <Panel title="Autonomy policy" question="Per action and environment: L0 observe · L1 recommend · L2 execute after approval · L3 execute and inform.">
          <DataTable
            data={draft.policy}
            rowId={(r) => r.action}
            fullWidth
            columns={[
              { id: "action", header: "Action", accessor: (r: PolicyRule) => ACTION_LABELS[r.action], width: 260 },
              ...ENVS.map((env) => ({
                id: env,
                header: env[0].toUpperCase() + env.slice(1),
                accessor: (r: PolicyRule) => r[env],
                width: 230,
                cell: ({ rowData }: { rowData: PolicyRule }) => <LevelSelect value={rowData[env]} label={`${ACTION_LABELS[rowData.action]} in ${env}`} onChange={(l) => setRule(rowData.action, env, l)} />,
              })),
              { id: "approver", header: "Approver", accessor: (r: PolicyRule) => r.approverRole, width: 170 },
              { id: "risk", header: "Risk", accessor: (r: PolicyRule) => r.risk, width: "content" },
            ]}
          />
        </Panel>
        <Grid gridTemplateColumns="repeat(2, minmax(0, 1fr))" gap={16}>
          <Panel title="Incidents and approvals" question="When is an incident major, and how long does a request wait?">
            <Flex flexDirection="column" gap={12}>
              <FormField>
                <Label>Major incident from affected users</Label>
                <NumberInput value={draft.majorIncident.minAffectedUsers} min={1} max={1000000} onChange={(v) => setDraft({ ...draft, majorIncident: { ...draft.majorIncident, minAffectedUsers: Number(v ?? 500) } })} />
              </FormField>
              <Subtle>Severities {draft.majorIncident.severities.join(" and ")} are always major.</Subtle>
              <FormField>
                <Label>Approval timeout (minutes)</Label>
                <NumberInput value={draft.approvalTimeoutMinutes} min={5} max={1440} onChange={(v) => setDraft({ ...draft, approvalTimeoutMinutes: Number(v ?? 60) })} />
              </FormField>
              <FormField>
                <Label>Minimum confidence for an agent to act alone (%)</Label>
                <NumberInput value={Math.round(draft.minConfidenceToAct * 100)} min={50} max={100} onChange={(v) => setDraft({ ...draft, minConfidenceToAct: Number(v ?? 80) / 100 })} />
              </FormField>
            </Flex>
          </Panel>
          <Panel title="Integrations" question="Where do official records and approval requests go?">
            <Flex flexDirection="column" gap={12}>
              <FormField>
                <Label>ITSM for official records</Label>
                <Select value={draft.itsm} onChange={(v) => v && setDraft({ ...draft, itsm: v as AccConfig["itsm"] })}>
                  <Select.Content>
                    <Select.Option value="servicenow">ServiceNow</Select.Option>
                    <Select.Option value="jira">Jira Service Management</Select.Option>
                    <Select.Option value="none">None</Select.Option>
                  </Select.Content>
                </Select>
              </FormField>
              <FormField>
                <Label>Approval channel</Label>
                <Select value={draft.approvalChannel} onChange={(v) => v && setDraft({ ...draft, approvalChannel: v as AccConfig["approvalChannel"] })}>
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
              <Subtle>The connections themselves are created in Dynatrace (Settings → Connections). Credentials never pass through ACC.</Subtle>
            </Flex>
          </Panel>
        </Grid>
        <Panel title="Demonstration scenario" question="Load a realistic major incident to explore ACC; remove it when done.">
          <Text textStyle="small">
            Loads three incidents, three approvals, one post-mortem and SLO and coverage snapshots, all flagged <Strong>demo</Strong>. Live problems, real SLOs and your own records are never touched.
          </Text>
          <Flex gap={8}>
            <Button disabled={busy} onClick={() => void demo(true)}>Load demonstration scenario</Button>
            <Button disabled={busy} onClick={() => void demo(false)}>Remove demonstration records</Button>
          </Flex>
          {offline && <Subtle>Offline preview: the scenario lives in memory and is reloaded on every visit.</Subtle>}
        </Panel>
      </Flex>
    </PageLayout.Content>
  );
};
