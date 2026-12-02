import React from "react";
import { PageLayout } from "@dynatrace/strato-components/layouts";
import { ToastContainer } from "@dynatrace/strato-components/notifications";
import { ShellHeader } from "./components/ShellHeader";
import { DemoBanner } from "./components/DemoBanner";
import { AccProvider } from "./data/AccContext";
import { AppRoutes } from "./routes";

/** One app-level PageLayout; routed pages render PageLayout.Content. AppRoot lives in main.tsx. */
export const App = () => (
  <AccProvider>
    <ToastContainer />
    <PageLayout>
      <PageLayout.Header>
        <ShellHeader />
        <DemoBanner />
      </PageLayout.Header>
      <AppRoutes />
    </PageLayout>
  </AccProvider>
);
