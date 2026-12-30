import React from "react";
import { Download, Trash2 } from "lucide-react";
import { useAnalysis } from "../context/AnalysisContext";
import { getHtmlReportUrl, getJsonReportUrl } from "../services/api";
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  NoticeBar,
  PageHeader,
  PriorityText,
} from "../components/StateViews";

export function OverviewPage() {
  const {
    activeAnalysis,
    analysisLoading,
    analysisError,
    recentAnalyses,
    health,
    setPage,
    loadAnalysis,
    runSampleAnalysis,
    removeAnalysis,
    clearError,
  } = useAnalysis();

  if (analysisLoading && !activeAnalysis) {
    return <LoadingSkeleton label="Running Project 131 analysis..." />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analysis Overview"
        description="Real-time summary of the most recently analyzed Python repository, its structural dependency graph, static checks, and transparent heuristic review priorities."
        meta={
          activeAnalysis
            ? [
                activeAnalysis.repository_name,
                `engine: ${activeAnalysis.engine_mode}`,
                `python ${activeAnalysis.python_version}`,
                `${activeAnalysis.duration_ms} ms`,
              ]
            : ["No active analysis loaded"]
        }
        action={
          activeAnalysis && (
            <div className="flex items-center gap-2">
              <a
                href={getJsonReportUrl(activeAnalysis.id)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>JSON Report</span>
              </a>
              <a
                href={getHtmlReportUrl(activeAnalysis.id)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>HTML Report</span>
              </a>
            </div>
          )
        }
      />

      {analysisError && <ErrorBanner message={analysisError} onRetry={clearError} />}

      {!activeAnalysis ? (
        <EmptyState
          title="No repository analyzed yet"
          description="Upload a Python repository ZIP archive or run the real Project 131 engine against the built-in sample project to inspect live dependency, cycle, metric, and review-priority results."
          onUpload={() => setPage("upload")}
          onSample={() => {
            void runSampleAnalysis();
          }}
          busy={analysisLoading}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">Python Source Files</div>
              <div className="mt-2 text-3xl font-bold text-slate-900 font-mono tabular-nums">
                {activeAnalysis.report.python_file_count}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {activeAnalysis.report.parse_errors.length} parse errors
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">Dependency Graph</div>
              <div className="mt-2 text-3xl font-bold text-slate-900 font-mono tabular-nums">
                {activeAnalysis.report.graph_metrics.node_count}
                <span className="text-base font-normal text-slate-400"> / </span>
                {activeAnalysis.report.graph_metrics.edge_count}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                nodes / directed edges
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">Cycle Groups (Tarjan)</div>
              <div className="mt-2 text-3xl font-bold text-slate-900 font-mono tabular-nums">
                {activeAnalysis.report.dependency_cycles.cycle_group_count}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {activeAnalysis.report.graph_metrics.isolated_nodes.length} isolated nodes
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">High Review Priority</div>
              <div className="mt-2 text-3xl font-bold text-slate-900 font-mono tabular-nums">
                {activeAnalysis.high_priority_count}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                of {activeAnalysis.report.risk_baseline.module_count} modules (heuristic)
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Analyzer Coverage</h2>
                <button
                  type="button"
                  onClick={() => setPage("settings")}
                  className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                >
                  Diagnostics
                </button>
              </div>
              <div className="divide-y divide-slate-100 text-sm">
                <div className="flex items-center justify-between px-5 py-3">
                  <span className="text-slate-700">Ruff Static Analysis</span>
                  <span className="font-mono text-xs">
                    <PriorityText value={activeAnalysis.ruff_status} />
                    {activeAnalysis.ruff_finding_count !== null &&
                      ` · ${activeAnalysis.ruff_finding_count} findings`}
                  </span>
                </div>
                <div className="flex items-center justify-between px-5 py-3">
                  <span className="text-slate-700">Bandit Security Scanner</span>
                  <span className="font-mono text-xs">
                    <PriorityText value={activeAnalysis.bandit_status} />
                    {activeAnalysis.bandit_finding_count !== null &&
                      ` · ${activeAnalysis.bandit_finding_count} findings`}
                  </span>
                </div>
                <div className="flex items-center justify-between px-5 py-3">
                  <span className="text-slate-700">Git Co-change History</span>
                  <span className="font-mono text-xs">
                    <PriorityText value={activeAnalysis.report.git_history.status} />
                    {activeAnalysis.report.git_history.status === "completed" &&
                      ` · ${activeAnalysis.report.git_history.cochange_pair_count} pairs`}
                  </span>
                </div>
                <div className="flex items-center justify-between px-5 py-3">
                  <span className="text-slate-700">Refactoring Suggestions</span>
                  <span className="font-mono text-xs text-slate-700 tabular-nums">
                    {activeAnalysis.report.refactoring_recommendations.recommendation_count} items
                  </span>
                </div>
                <div className="flex items-center justify-between px-5 py-3">
                  <span className="text-slate-700">Optional Gemini Explanations</span>
                  <span className="font-mono text-xs">
                    <PriorityText
                      value={health?.gemini_available ? "completed" : "unavailable"}
                    />
                  </span>
                </div>
              </div>
            </section>

            <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 px-5 py-3.5">
                <h2 className="text-sm font-semibold text-slate-900">Recorded Limitations</h2>
              </div>
              <ul className="divide-y divide-slate-100 text-sm text-slate-700">
                {activeAnalysis.limitations.map((item, idx) => (
                  <li key={idx} className="px-5 py-3 leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <NoticeBar tone="amber" title="Research Integrity">
            Review-priority scores (0–4) are transparent rule-based heuristics for manual code review prioritization. They are not calibrated defect probabilities or trained machine-learning predictions.
          </NoticeBar>
        </>
      )}

      {recentAnalyses.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Recent Analyses (SQLite History)
            </h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {recentAnalyses.length} shown
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold">Repository</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Source</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Files</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Edges</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Cycles</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Ruff / Bandit</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentAnalyses.map((item) => {
                  const isCurrent = activeAnalysis?.id === item.id;
                  return (
                    <tr
                      key={item.id}
                      className={isCurrent ? "bg-blue-50/40" : "hover:bg-slate-50"}
                    >
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-900">
                        <button
                          type="button"
                          onClick={() => void loadAnalysis(item.id)}
                          className="hover:underline text-left font-medium cursor-pointer"
                        >
                          {item.repository_name}
                        </button>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">
                        {item.source_type}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                        {item.python_file_count}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                        {item.edge_count}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                        {item.cycle_group_count}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-mono text-slate-600">
                        {item.ruff_status} / {item.bandit_status}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void loadAnalysis(item.id)}
                            className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                          >
                            {isCurrent ? "Loaded" : "Open"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeAnalysis(item.id)}
                            aria-label={`Delete analysis ${item.repository_name}`}
                            className="text-slate-400 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
