import React from "react";
import { Route, Routes } from "react-router-dom";
import { MissionControl } from "./pages/MissionControl";
import { IncidentsPage } from "./pages/IncidentsPage";
import { IncidentPage } from "./pages/IncidentPage";
import { ApprovalsPage } from "./pages/ApprovalsPage";
import { SloPage } from "./pages/SloPage";
import { GovernancePage } from "./pages/GovernancePage";
import { PostmortemDoc, PostmortemsPage } from "./pages/PostmortemsPage";
import { CoveragePage } from "./pages/CoveragePage";
import { AgentsPage } from "./pages/AgentsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { HelpPage } from "./pages/HelpPage";

export const AppRoutes = () => (
  <Routes>
    <Route path="/" element={<MissionControl />} />
    <Route path="/incidents" element={<IncidentsPage />} />
    <Route path="/incidents/:id" element={<IncidentPage />} />
    <Route path="/approvals" element={<ApprovalsPage />} />
    <Route path="/slos" element={<SloPage />} />
    <Route path="/governance" element={<GovernancePage />} />
    <Route path="/postmortems" element={<PostmortemsPage />} />
    <Route path="/postmortems/:id" element={<PostmortemDoc />} />
    <Route path="/coverage" element={<CoveragePage />} />
    <Route path="/agents" element={<AgentsPage />} />
    <Route path="/settings" element={<SettingsPage />} />
    <Route path="/help" element={<HelpPage />} />
    <Route path="*" element={<MissionControl />} />
  </Routes>
);
