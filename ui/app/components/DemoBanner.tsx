/** Tells the viewer when data is a demonstration (offline preview, or demo records loaded on the tenant). */
import React from "react";
import { MessageContainer } from "@dynatrace/strato-components/content";
import { useAcc } from "../data/AccContext";

export const DemoBanner = () => {
  const { offline, incidents, approvals } = useAcc();
  const demoOnTenant = !offline && (incidents.some((i) => i.demo) || approvals.some((a) => a.demo));
  if (!offline && !demoOnTenant) return null;
  const snapshot = offline && new URLSearchParams(window.location.search).get("snapshot") === "1";
  if (snapshot) {
    return (
      <MessageContainer variant="primary">
        <MessageContainer.Title>Offline review of a tenant snapshot</MessageContainer.Title>
        <MessageContainer.Description>Records exported from App State on a tenant, shown read-only outside Dynatrace. Live problems and workflow states are not available here.</MessageContainer.Description>
      </MessageContainer>
    );
  }
  return (
    <MessageContainer variant="primary">
      <MessageContainer.Title>{offline ? "Offline preview with demonstration data" : "Demonstration records are loaded"}</MessageContainer.Title>
      <MessageContainer.Description>
        {offline
          ? "No Dynatrace runtime was found, so ACC runs on an in-memory scenario. Inside Dynatrace it reads App State, live problems and SLOs."
          : "Records marked demo come from the built-in scenario. Live problems, SLOs and the agent catalog are real. Remove the demo records in Settings."}
      </MessageContainer.Description>
    </MessageContainer>
  );
};
