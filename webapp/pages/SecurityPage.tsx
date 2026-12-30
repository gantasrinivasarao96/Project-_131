import React, { useMemo, useState } from "react";
import { useAnalysis } from "../context/AnalysisContext";
import { ExplainDrawer } from "../components/ExplainDrawer";
import {
  EmptyState,
  LoadingSkeleton,
  NoticeBar,
  PageHeader,
  PriorityText,
} from "../components/StateViews";

export function SecurityPage() {
  const { activeAnalysis, analysisLoading, health, setPage, runSampleAnalysis } = useAnalysis();
  const [severity, setSeverity] = useState("all");
  const [explainOpen, setExplainOpen] = useState(false);

  const findings = useMemo(() => {
    const list = activeAnalysis?.report.static_analysis.bandit.findings ?? [];
    if (severity === "all") return list;
    return list.filter(
      (f) => String(f.issue_severity ?? "").toLowerCase() === severity
    );
  }, [activeAnalysis, severity]);

  if (analysisLoading && !activeAnalysis) {
    return <LoadingSkeleton label="Loading security findings..." />;
  }

  if (!activeAnalysis) {
    return (
      <div className="space-y-6">
        <PageHeader title="Security Analysis" />
        <EmptyState
          title="No security scan loaded"
          description="Analyze a repository to review real Bandit security findings and scanner availability status."
          onUpload={() => setPage("upload")}
          onSample={() => void runSampleAnalysis()}
          busy={analysisLoading}
        />
      </div>
    );
  }

  const bandit = activeAnalysis.report.static_analysis.bandit;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security Analysis (Bandit)"
        description="Security issues reported directly by Bandit when installed in the active backend runtime. A clean scan never proves a repository is free of security vulnerabilities."
        meta={[
          `status: ${bandit.status}`,
          `findings: ${bandit.findings.length}`,
          `engine: ${activeAnalysis.engine_mode}`,
        ]}
        action={
          bandit.status === "completed" && bandit.findings.length > 0 ? (
            <button
              type="button"
              onClick={() => setExplainOpen(true)}
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              Summarize Findings
            </button>
          ) : undefined
        }
      />

      {bandit.status === "unavailable" && (
        <NoticeBar tone="amber" title="Bandit Is Unavailable in This Runtime">
          The active <span className="font-mono">{activeAnalysis.engine_mode}</span> backend does not have <span className="font-mono">bandit</span> installed. Deploy <span className="font-mono">backend/Dockerfile</span> and set <span className="font-mono">PYTHON_API_URL</span> to run real Bandit scans. No security findings are simulated or fabricated here.
        </NoticeBar>
      )}

      {(bandit.status === "error" || bandit.status === "timeout") && (
        <NoticeBar tone="red" title={`Bandit ${bandit.status}`}>
          {bandit.error ?? "Bandit did not complete successfully."}
        </NoticeBar>
      )}

      {bandit.status === "completed" && (
        <>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            {["all", "high", "medium", "low"].map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setSeverity(lvl)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  severity === lvl
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold">Test ID</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Severity</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Confidence</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Location</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Issue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {findings.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                        {bandit.findings.length === 0
                          ? "Bandit completed with zero reported findings. This does not guarantee absence of vulnerabilities."
                          : "No findings match the selected severity filter."}
                      </td>
                    </tr>
                  ) : (
                    findings.map((item, idx) => (
                      <tr key={`${item.test_id ?? "b"}-${idx}`} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {item.test_id ?? "—"}
                        </td>
                        <td className="px-4 py-2.5 text-xs">
                          <PriorityText value={String(item.issue_severity ?? "unknown")} />
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600">
                          {item.issue_confidence ?? "—"}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-600 break-all">
                          {item.filename ?? "—"}
                          {item.line_number ? `:${item.line_number}` : ""}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-800">
                          {item.issue_text ?? "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <NoticeBar title="Security Disclosure">
        Automated static scanners detect known patterns only. Clean output does not prove security, and Bandit checks Python source code only.
      </NoticeBar>

      <ExplainDrawer
        open={explainOpen}
        topic={`Security findings summary for ${activeAnalysis.repository_name}`}
        payload={findings.slice(0, 40)}
        geminiAvailable={Boolean(health?.gemini_available)}
        onClose={() => setExplainOpen(false)}
      />
    </div>
  );
}
