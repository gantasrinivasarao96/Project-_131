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

export function RefactoringPage() {
  const { activeAnalysis, analysisLoading, health, setPage, runSampleAnalysis } = useAnalysis();
  const [typeFilter, setTypeFilter] = useState("all");
  const [explainItem, setExplainItem] = useState<unknown | null>(null);
  const [explainTopic, setExplainTopic] = useState("");

  const types = useMemo(() => {
    const list = activeAnalysis?.report.refactoring_recommendations.recommendations ?? [];
    return ["all", ...Array.from(new Set(list.map((r) => r.type)))];
  }, [activeAnalysis]);

  const filtered = useMemo(() => {
    const list = activeAnalysis?.report.refactoring_recommendations.recommendations ?? [];
    if (typeFilter === "all") return list;
    return list.filter((r) => r.type === typeFilter);
  }, [activeAnalysis, typeFilter]);

  if (analysisLoading && !activeAnalysis) {
    return <LoadingSkeleton label="Loading refactoring recommendations..." />;
  }

  if (!activeAnalysis) {
    return (
      <div className="space-y-6">
        <PageHeader title="Refactoring Recommendations" />
        <EmptyState
          title="No refactoring suggestions loaded"
          description="Analyze a repository to inspect evidence-based manual refactoring review recommendations."
          onUpload={() => setPage("upload")}
          onSample={() => void runSampleAnalysis()}
          busy={analysisLoading}
        />
      </div>
    );
  }

  const { refactoring_recommendations } = activeAnalysis.report;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Refactoring Recommendations"
        description="Advisory, evidence-based review suggestions generated from dependency fan-in, fan-out, and module size. Project 131 never automatically edits your source code."
        meta={[
          `method: ${refactoring_recommendations.method}`,
          `${refactoring_recommendations.recommendation_count} recommendations`,
        ]}
      />

      {types.length > 1 && (
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {types.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                typeFilter === t
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {t === "all" ? "All types" : t.replaceAll("_", " ")}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-600">
          {refactoring_recommendations.recommendation_count === 0
            ? "No refactoring thresholds were triggered for this repository (fan-in ≥ 3, fan-out ≥ 3, or LOC ≥ 300)."
            : "No recommendations match the selected filter."}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((rec, idx) => (
            <article
              key={`${rec.file}-${rec.type}-${idx}`}
              className="rounded-lg border border-slate-200 bg-white p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-mono text-sm font-semibold text-slate-900 break-all">
                    {rec.file}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                    <span className="font-mono">{rec.type}</span>
                    <span aria-hidden="true">·</span>
                    <PriorityText value={rec.priority} />
                    {Object.entries(rec.evidence).map(([k, v]) => (
                      <React.Fragment key={k}>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {k.replaceAll("_", " ")}: {v}
                        </span>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setExplainTopic(`Refactoring guidance for ${rec.file} (${rec.type})`);
                    setExplainItem(rec);
                  }}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Explain
                </button>
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">{rec.reason}</p>
              <p className="text-sm text-slate-900 leading-relaxed">
                <span className="font-semibold">Suggested review: </span>
                {rec.recommendation}
              </p>
            </article>
          ))}
        </div>
      )}

      <NoticeBar>{refactoring_recommendations.interpretation}</NoticeBar>

      <ExplainDrawer
        open={explainItem !== null}
        topic={explainTopic}
        payload={explainItem}
        geminiAvailable={Boolean(health?.gemini_available)}
        onClose={() => setExplainItem(null)}
      />
    </div>
  );
}
