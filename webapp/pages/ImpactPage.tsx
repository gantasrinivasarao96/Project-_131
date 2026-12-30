import React, { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { useAnalysis } from "../context/AnalysisContext";
import { runChangeImpact } from "../services/api";
import type { ChangeImpactResult } from "../types/project131";
import { DependencyGraphCanvas } from "../components/DependencyGraphCanvas";
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  NoticeBar,
  PageHeader,
} from "../components/StateViews";

export function ImpactPage() {
  const { activeAnalysis, analysisLoading, setPage, runSampleAnalysis } = useAnalysis();
  const [selectedModule, setSelectedModule] = useState("");
  const [impact, setImpact] = useState<ChangeImpactResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeAnalysis) {
      setSelectedModule("");
      setImpact(null);
      return;
    }
    const existing = activeAnalysis.report.change_impact;
    if (existing) {
      setSelectedModule(existing.changed_module);
      setImpact(existing);
    } else {
      setSelectedModule(activeAnalysis.report.dependency_graph.nodes[0] ?? "");
      setImpact(null);
    }
    setError(null);
  }, [activeAnalysis]);

  const cyclicNodes = useMemo(() => {
    const s = new Set<string>();
    activeAnalysis?.report.dependency_cycles.cycles.forEach((g) => {
      g.modules.forEach((m) => s.add(m));
    });
    return s;
  }, [activeAnalysis]);

  const handleAnalyze = async (moduleName?: string) => {
    if (!activeAnalysis) return;
    const target = moduleName ?? selectedModule;
    if (!target) return;
    setLoading(true);
    setError(null);
    try {
      const res = await runChangeImpact({
        analysisId: activeAnalysis.id,
        changedModule: target,
      });
      setSelectedModule(target);
      setImpact(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not compute change impact.");
    } finally {
      setLoading(false);
    }
  };

  if (analysisLoading && !activeAnalysis) {
    return <LoadingSkeleton label="Loading change-impact explorer..." />;
  }

  if (!activeAnalysis) {
    return (
      <div className="space-y-6">
        <PageHeader title="Change-Impact Explorer" />
        <EmptyState
          title="No graph available for change impact"
          description="Analyze a repository first, then select any module to trace its direct and transitive dependents using the real Project 131 backend."
          onUpload={() => setPage("upload")}
          onSample={() => void runSampleAnalysis()}
          busy={analysisLoading}
        />
      </div>
    );
  }

  const { dependency_graph, graph_metrics } = activeAnalysis.report;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Change-Impact Explorer"
        description="Traces direct and transitive reverse dependents using Project 131's static dependency graph endpoint (POST /api/analyze/impact)."
        meta={[
          `${graph_metrics.node_count} selectable modules`,
          impact ? `${impact.impact_count} impacted` : "Select a module to run",
        ]}
      />

      <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-end gap-4">
        <div className="flex-1 min-w-0">
          <label
            htmlFor="impact-module-select"
            className="block text-sm font-medium text-slate-800"
          >
            Changed module
          </label>
          <select
            id="impact-module-select"
            value={selectedModule}
            onChange={(e) => setSelectedModule(e.target.value)}
            className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            {dependency_graph.nodes.map((node) => (
              <option key={node} value={node}>
                {node}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => void handleAnalyze()}
          disabled={loading || !selectedModule}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-blue-700 px-5 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>Compute Impact</span>
        </button>
      </div>

      {error && <ErrorBanner message={error} />}

      {impact && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="text-xs font-medium text-slate-500">Target Module</div>
            <div className="mt-2 font-mono text-sm font-semibold text-blue-800 break-all">
              {impact.changed_module}
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums">
              {impact.impact_count} total potential dependents
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="text-xs font-medium text-slate-500">
              Direct Dependents ({impact.direct_dependents.length})
            </div>
            {impact.direct_dependents.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">None in static graph.</p>
            ) : (
              <ul className="mt-2 space-y-1 font-mono text-xs text-amber-900">
                {impact.direct_dependents.map((m) => (
                  <li key={m} className="break-all">
                    {m}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="text-xs font-medium text-slate-500">
              Transitive Dependents ({impact.transitive_dependents.length})
            </div>
            {impact.transitive_dependents.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">None in static graph.</p>
            ) : (
              <ul className="mt-2 space-y-1 font-mono text-xs text-slate-800">
                {impact.transitive_dependents.map((m) => (
                  <li key={m} className="break-all">
                    {m}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <DependencyGraphCanvas
        graph={dependency_graph}
        inDegree={graph_metrics.in_degree}
        outDegree={graph_metrics.out_degree}
        cyclicNodes={cyclicNodes}
        selectedNode={impact?.changed_module ?? selectedModule ?? null}
        highlightTarget={impact?.changed_module ?? null}
        highlightDirect={new Set(impact?.direct_dependents ?? [])}
        highlightTransitive={new Set(impact?.transitive_dependents ?? [])}
        onSelectNode={(node) => {
          if (node) void handleAnalyze(node);
        }}
      />

      <NoticeBar>
        {impact
          ? impact.interpretation
          : "Blue: target module · Amber: direct dependent · Pale yellow: transitive dependent. Click any node or use Compute Impact above."}
      </NoticeBar>
    </div>
  );
}
