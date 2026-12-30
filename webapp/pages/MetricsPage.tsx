import React, { useMemo, useState } from "react";
import { ArrowUpDown } from "lucide-react";
import { useAnalysis } from "../context/AnalysisContext";
import {
  EmptyState,
  LoadingSkeleton,
  NoticeBar,
  PageHeader,
} from "../components/StateViews";

type SortKey =
  | "file"
  | "lines_of_code"
  | "function_count"
  | "class_count"
  | "import_count"
  | "in_degree"
  | "out_degree";

export function MetricsPage() {
  const { activeAnalysis, analysisLoading, setPage, runSampleAnalysis } = useAnalysis();
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("lines_of_code");
  const [sortDesc, setSortDesc] = useState(true);

  const rows = useMemo(() => {
    if (!activeAnalysis) return [];
    const gm = activeAnalysis.report.graph_metrics;
    const isolatedSet = new Set(gm.isolated_nodes);
    const term = search.trim().toLowerCase();

    return activeAnalysis.report.code_metrics
      .map((item) => ({
        ...item,
        in_degree: gm.in_degree[item.file] ?? 0,
        out_degree: gm.out_degree[item.file] ?? 0,
        isolated: isolatedSet.has(item.file),
      }))
      .filter((row) => !term || row.file.toLowerCase().includes(term))
      .sort((a, b) => {
        if (sortKey === "file") {
          return sortDesc ? b.file.localeCompare(a.file) : a.file.localeCompare(b.file);
        }
        return sortDesc ? b[sortKey] - a[sortKey] : a[sortKey] - b[sortKey];
      });
  }, [activeAnalysis, search, sortKey, sortDesc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDesc((d) => !d);
    } else {
      setSortKey(key);
      setSortDesc(key !== "file");
    }
  };

  if (analysisLoading && !activeAnalysis) {
    return <LoadingSkeleton label="Loading code metrics..." />;
  }

  if (!activeAnalysis) {
    return (
      <div className="space-y-6">
        <PageHeader title="Code Metrics" />
        <EmptyState
          title="No metrics available yet"
          description="Analyze a repository first to inspect per-file lines of code, functions, classes, imports, and dependency degrees."
          onUpload={() => setPage("upload")}
          onSample={() => void runSampleAnalysis()}
          busy={analysisLoading}
        />
      </div>
    );
  }

  const totalLoc = activeAnalysis.report.code_metrics.reduce((s, r) => s + r.lines_of_code, 0);
  const totalFns = activeAnalysis.report.code_metrics.reduce((s, r) => s + r.function_count, 0);
  const totalClasses = activeAnalysis.report.code_metrics.reduce((s, r) => s + r.class_count, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analysis & Code Metrics"
        description="Per-module AST metrics extracted by Project 131 combined with static dependency degrees. Excluded vendor and build directories are omitted."
        meta={[
          `${activeAnalysis.report.python_file_count} Python files`,
          `${totalLoc} total LOC`,
          `${totalFns} functions`,
          `${totalClasses} classes`,
        ]}
      />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by file path..."
          className="w-full sm:max-w-sm rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-mono placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
        />
        <span className="text-xs text-slate-500 font-mono tabular-nums">
          {rows.length} of {activeAnalysis.report.code_metrics.length} files shown
        </span>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                {(
                  [
                    ["file", "Module Path", "left"],
                    ["lines_of_code", "LOC", "right"],
                    ["function_count", "Functions", "right"],
                    ["class_count", "Classes", "right"],
                    ["import_count", "Imports", "right"],
                    ["in_degree", "In-Degree", "right"],
                    ["out_degree", "Out-Degree", "right"],
                  ] as Array<[SortKey, string, "left" | "right"]>
                ).map(([key, label, align]) => (
                  <th
                    key={key}
                    className={`px-4 py-2.5 font-semibold whitespace-nowrap ${
                      align === "right" ? "text-right" : "text-left"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort(key)}
                      className={`inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer ${
                        align === "right" ? "flex-row-reverse" : ""
                      }`}
                    >
                      <span>{label}</span>
                      <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                ))}
                <th className="px-4 py-2.5 text-left font-semibold whitespace-nowrap">
                  Graph Role
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    No modules match your search filter.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.file} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-900 break-all">
                      {row.file}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                      {row.lines_of_code}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                      {row.function_count}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                      {row.class_count}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                      {row.import_count}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                      {row.in_degree}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                      {row.out_degree}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-500">
                      {row.isolated ? "Isolated" : "Connected"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {activeAnalysis.report.parse_errors.length > 0 && (
        <section className="rounded-lg border border-red-200 bg-white overflow-hidden">
          <div className="border-b border-red-200 bg-red-50 px-5 py-3">
            <h2 className="text-sm font-semibold text-red-900">
              Parse Errors ({activeAnalysis.report.parse_errors.length})
            </h2>
          </div>
          <ul className="divide-y divide-slate-100 text-xs font-mono">
            {activeAnalysis.report.parse_errors.map((pe) => (
              <li key={pe.file} className="px-5 py-2.5 flex justify-between gap-4">
                <span className="text-slate-900 break-all">{pe.file}</span>
                <span className="text-red-700 shrink-0">{pe.error}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {activeAnalysis.report.code_metrics.length > 0 &&
        activeAnalysis.report.parse_errors.length === 0 && (
          <NoticeBar>
            All analyzed Python modules parsed cleanly. Cyclomatic complexity is not currently computed by the Project 131 engine.
          </NoticeBar>
        )}
    </div>
  );
}
