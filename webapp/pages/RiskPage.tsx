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

export function RiskPage() {
  const { activeAnalysis, analysisLoading, health, setPage, runSampleAnalysis } = useAnalysis();
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [explainOpen, setExplainOpen] = useState(false);

  const filtered = useMemo(() => {
    const list = activeAnalysis?.report.risk_baseline.results ?? [];
    if (priorityFilter === "all") return list;
    return list.filter((item) => item.review_priority === priorityFilter);
  }, [activeAnalysis, priorityFilter]);

  if (analysisLoading && !activeAnalysis) {
    return <LoadingSkeleton label="Loading review-risk baseline..." />;
  }

  if (!activeAnalysis) {
    return (
      <div className="space-y-6">
        <PageHeader title="Review-Risk Assessment" />
        <EmptyState
          title="No review-risk baseline loaded"
          description="Analyze a repository to inspect transparent 0–4 heuristic review-priority scores and structural risk indicators."
          onUpload={() => setPage("upload")}
          onSample={() => void runSampleAnalysis()}
          busy={analysisLoading}
        />
      </div>
    );
  }

  const { risk_baseline, structural_risk } = activeAnalysis.report;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Review-Risk Assessment"
        description="Transparent rule-based baseline combining dependency fan-in, fan-out, file size, and Git co-change evidence to prioritize manual code review."
        meta={[
          `label: ${risk_baseline.label}`,
          `${risk_baseline.module_count} modules scored`,
          `${structural_risk.finding_count} structural flags`,
        ]}
        action={
          <button
            type="button"
            onClick={() => setExplainOpen(true)}
            className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            Explain Risk Factors
          </button>
        }
      />

      <NoticeBar tone="amber" title="Not a Defect Probability or ML Prediction">
        {risk_baseline.interpretation}
      </NoticeBar>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {["all", "high", "medium", "low"].map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setPriorityFilter(lvl)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap ${
                priorityFilter === lvl
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
        <div className="text-xs text-slate-500 font-mono tabular-nums">
          Thresholds: in ≥ {structural_risk.thresholds.high_in_degree} · out ≥{" "}
          {structural_risk.thresholds.high_out_degree} · LOC ≥{" "}
          {structural_risk.thresholds.large_source_file_lines}
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">Module</th>
                <th className="px-4 py-2.5 text-left font-semibold">Score (0–4)</th>
                <th className="px-4 py-2.5 text-left font-semibold">Priority</th>
                <th className="px-4 py-2.5 text-left font-semibold">Recorded Evidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-slate-500">
                    No modules match the selected priority filter.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const pct = Math.round(
                    (item.review_score / Math.max(1, item.maximum_score)) * 100
                  );
                  return (
                    <tr key={item.file} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs text-slate-900 break-all">
                        {item.file}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-xs tabular-nums text-slate-900 w-9">
                            {item.review_score} / {item.maximum_score}
                          </span>
                          <div className="h-2 w-24 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className={`h-full ${
                                item.review_priority === "high"
                                  ? "bg-red-600"
                                  : item.review_priority === "medium"
                                    ? "bg-amber-500"
                                    : "bg-emerald-600"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs capitalize">
                        <PriorityText value={item.review_priority} />
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {item.evidence.length === 0
                          ? "No baseline risk indicators triggered."
                          : item.evidence.map((ev) => ev.description).join(" ")}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ExplainDrawer
        open={explainOpen}
        topic={`Review-priority baseline explanation for ${activeAnalysis.repository_name}`}
        payload={{ risk_baseline, structural_risk }}
        geminiAvailable={Boolean(health?.gemini_available)}
        onClose={() => setExplainOpen(false)}
      />
    </div>
  );
}
