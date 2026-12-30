import React from "react";
import { RefreshCw } from "lucide-react";
import { useAnalysis } from "../context/AnalysisContext";
import { ErrorBanner, NoticeBar, PageHeader, PriorityText } from "../components/StateViews";

export function SettingsPage() {
  const { health, healthLoading, healthError, refreshHealth } = useAnalysis();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings & Engine Diagnostics"
        description="Live configuration and runtime diagnostics fetched from GET /api/health. Secrets remain strictly server-side and are never displayed or edited in the browser."
        action={
          <button
            type="button"
            onClick={() => void refreshHealth()}
            disabled={healthLoading}
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${healthLoading ? "animate-spin" : ""}`} />
            <span>Refresh Diagnostics</span>
          </button>
        }
      />

      {healthError && <ErrorBanner message={healthError} onRetry={() => void refreshHealth()} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">Active Backend Runtime</h2>
          </div>
          <div className="divide-y divide-slate-100 text-sm">
            {[
              ["Status", health?.status ?? (healthLoading ? "Checking..." : "unreachable")],
              ["Mode", health?.mode ?? "—"],
              ["Python Version", health?.python_version ?? "unavailable"],
              ["Engine Available", health?.engine_available ? "completed" : "unavailable"],
              ["Ruff Static Analyzer", health?.ruff_available ? "completed" : "unavailable"],
              ["Bandit Security Scanner", health?.bandit_available ? "completed" : "unavailable"],
              ["Git CLI", health?.git_available ? "completed" : "unavailable"],
              ["Optional Gemini Explanations", health?.gemini_available ? "completed" : "unavailable"],
              ["Max ZIP Upload", health?.max_upload_mb ? `${health.max_upload_mb} MB` : "—"],
              ["Local Git Path Endpoints", health?.allow_local_paths ? "enabled (allowlisted)" : "disabled (safe default)"],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-4 px-5 py-3">
                <span className="text-slate-700">{label}</span>
                <span className="font-mono text-xs text-right">
                  {["completed", "unavailable", "ok", "degraded", "unreachable"].includes(value) ? (
                    <PriorityText value={value} />
                  ) : (
                    <span className="text-slate-900">{value}</span>
                  )}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">
              Minimum Environment Variables (Local Dev)
            </h2>
          </div>
          <div className="p-5 space-y-3 text-xs text-slate-700 leading-relaxed">
            <p>
              <strong>No custom environment variables are required</strong> to run Mode A (<span className="font-mono">local_python</span>) in this development environment. All defaults are resolved in <span className="font-mono">server/config.ts</span>:
            </p>
            <ul className="space-y-2 font-mono text-[11px] bg-slate-50 border border-slate-200 rounded-md p-3.5">
              <li>PORT=3000</li>
              <li>PYTHON_BIN=python3</li>
              <li>PROJECT131_ENGINE_DIR=./project131_dev</li>
              <li>PROJECT131_DATA_DIR=./database</li>
              <li>MAX_UPLOAD_MB=25</li>
              <li>ALLOW_LOCAL_PATHS=false</li>
            </ul>
            <p className="text-slate-600">
              <strong>Optional production variables:</strong> set <span className="font-mono">PYTHON_API_URL</span> to connect the separately deployed FastAPI Docker container for real Ruff and Bandit checks. Optional AI explanations use the server-side <span className="font-mono">GEMINI_API_KEY</span> secret configured outside the browser.
            </p>
          </div>
        </section>
      </div>

      {health?.patches_applied_in_dev && health.patches_applied_in_dev.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">
              Applied Patches in <span className="font-mono">project131_dev/</span> (Reference Untouched)
            </h2>
          </div>
          <ul className="divide-y divide-slate-100 text-xs font-mono text-slate-700">
            {health.patches_applied_in_dev.map((patch) => (
              <li key={patch} className="px-5 py-2.5">
                {patch}
              </li>
            ))}
          </ul>
        </section>
      )}

      <NoticeBar tone="amber" title="Deployment Verification Status">
        Docker image building (<span className="font-mono">backend/Dockerfile</span>) and live Uvicorn FastAPI serving are not verified inside this container because Docker, FastAPI, Ruff, and Bandit are not installed here. Verify them in a Docker-enabled host before claiming production deployment complete.
      </NoticeBar>
    </div>
  );
}
