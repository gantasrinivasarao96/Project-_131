import React, { useMemo, useState } from "react";
import { useAnalysis } from "../context/AnalysisContext";
import {
  EmptyState,
  LoadingSkeleton,
  NoticeBar,
  PageHeader,
  PriorityText,
} from "../components/StateViews";

export function QualityPage() {
  const { activeAnalysis, analysisLoading, setPage, runSampleAnalysis } = useAnalysis();
  const [search, setSearch] = useState("");

  const findings = useMemo(() => {
    const list = activeAnalysis?.report.static_analysis.ruff.findings ?? [];
    const term = search.trim().toLowerCase();
    if (!term) return list;
    return list.filter((f) => {
      const hay = `${f.code ?? ""} ${f.message ?? ""} ${f.filename ?? ""}`.toLowerCase();
      return hay.includes(term);
    });
  }, [activeAnalysis, search]);

  if (analysisLoading && !activeAnalysis) {
    return <LoadingSkeleton label="Loading static analysis findings..." />;
  }

  if (!activeAnalysis) {
    return (
      <div className="space-y-6">
        <PageHeader title="Static Analysis" />
        <EmptyState
          title="No static analysis loaded"
          description="Analyze a repository to inspect real Ruff code-quality output and tool execution status."
          onUpload={() => setPage("upload")}
          onSample={() => void runSampleAnalysis()}
          busy={analysisLoading}
        />
      </div>
    );
  }

  const ruff = activeAnalysis.report.static_analysis.ruff;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Static Code Quality (Ruff)"
        description="Real findings reported directly by the Ruff static analyzer when installed in the active backend environment. No placeholder issues are ever shown."
        meta={[
          `status: ${ruff.status}`,
          `findings: ${ruff.findings.length}`,
          `engine: ${activeAnalysis.engine_mode}`,
        ]}
      />

      {ruff.status === "unavailable" && (
        <NoticeBar tone="amber" title="Ruff Is Unavailable in This Runtime">
          The active <span className="font-mono">{activeAnalysis.engine_mode}</span> backend does not have the <span className="font-mono">ruff</span> binary installed. Deploy the Dockerized FastAPI backend (<span className="font-mono">backend/Dockerfile</span>) and configure <span className="font-mono">PYTHON_API_URL</span> to execute real Ruff checks. Zero findings are fabricated here.
        </NoticeBar>
      )}

      {(ruff.status === "error" || ruff.status === "timeout") && (
        <NoticeBar tone="red" title={`Ruff ${ruff.status}`}>
          {ruff.error ?? "Ruff did not complete successfully."}
        </NoticeBar>
      )}

      {ruff.status === "not_applicable" && (
        <NoticeBar title="Not Applicable">
          No Python source files were found for Ruff analysis.
        </NoticeBar>
      )}

      {ruff.status === "completed" && (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by rule code, message, or file..."
              className="w-full sm:max-w-sm rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-mono placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {findings.length} of {ruff.findings.length} findings
            </span>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold">Rule</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Location</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Message</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {findings.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-10 text-center text-slate-500">
                        {ruff.findings.length === 0
                          ? "Ruff completed with zero reported findings."
                          : "No findings match your search."}
                      </td>
                    </tr>
                  ) : (
                    findings.map((item, idx) => (
                      <tr key={`${item.code ?? "r"}-${idx}`} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {item.code ?? "—"}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-600 break-all">
                          {item.filename ?? "—"}
                          {item.location?.row ? `:${item.location.row}:${item.location.column}` : ""}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-800">
                          {item.message ?? "—"}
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

      <div className="rounded-lg border border-slate-200 bg-white px-5 py-4 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
        <span>
          Tool status: <PriorityText value={ruff.status} />
        </span>
        {typeof ruff.exit_code === "number" && (
          <span className="font-mono tabular-nums">exit code: {ruff.exit_code}</span>
        )}
      </div>
    </div>
  );
}
