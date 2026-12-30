import React from "react";
import { AppShell } from "./components/AppShell";
import { AnalysisProvider, useAnalysis } from "./context/AnalysisContext";
import { GraphPage } from "./pages/GraphPage";
import { ImpactPage } from "./pages/ImpactPage";
import { MetricsPage } from "./pages/MetricsPage";
import { OverviewPage } from "./pages/OverviewPage";
import { QualityPage } from "./pages/QualityPage";
import { RefactoringPage } from "./pages/RefactoringPage";
import { RiskPage } from "./pages/RiskPage";
import { SecurityPage } from "./pages/SecurityPage";
import { SettingsPage } from "./pages/SettingsPage";
import { UploadPage } from "./pages/UploadPage";

function ActivePage() {
  const { page } = useAnalysis();

  switch (page) {
    case "overview":
      return <OverviewPage />;
    case "upload":
      return <UploadPage />;
    case "metrics":
      return <MetricsPage />;
    case "graph":
      return <GraphPage />;
    case "quality":
      return <QualityPage />;
    case "security":
      return <SecurityPage />;
    case "risk":
      return <RiskPage />;
    case "impact":
      return <ImpactPage />;
    case "refactoring":
      return <RefactoringPage />;
    case "settings":
      return <SettingsPage />;
    default:
      return <OverviewPage />;
  }
}

export function DashboardApp() {
  return (
    <AnalysisProvider>
      <AppShell>
        <ActivePage />
      </AppShell>
    </AnalysisProvider>
  );
}
