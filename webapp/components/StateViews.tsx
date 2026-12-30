import React from "react";
import { AlertCircle, Info, Loader2, Upload } from "lucide-react";

export function PageHeader({
  title,
  description,
  meta,
  action,
}: {
  title: string;
  description?: string;
  meta?: string[];
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-5 mb-6">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 text-balance">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 text-sm text-slate-600 max-w-3xl leading-relaxed">
            {description}
          </p>
        )}
        {meta && meta.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 font-mono tabular-nums">
            {meta.map((item, idx) => (
              <React.Fragment key={item + idx}>
                {idx > 0 && <span aria-hidden="true">·</span>}
                <span>{item}</span>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function NoticeBar({
  tone = "neutral",
  title,
  children,
}: {
  tone?: "neutral" | "amber" | "red" | "blue";
  title?: string;
  children: React.ReactNode;
}) {
  const styles =
    tone === "amber"
      ? "bg-amber-50 border-amber-200 text-amber-900"
      : tone === "red"
        ? "bg-red-50 border-red-200 text-red-900"
        : tone === "blue"
          ? "bg-blue-50 border-blue-200 text-blue-900"
          : "bg-slate-100 border-slate-200 text-slate-800";

  const Icon = tone === "red" ? AlertCircle : Info;

  return (
    <div
      role="note"
      className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm leading-relaxed ${styles}`}
    >
      <Icon className="h-4 w-4 mt-0.5 shrink-0 opacity-80" aria-hidden="true" />
      <div className="min-w-0">
        {title && <span className="font-semibold mr-1.5">{title}</span>}
        <span>{children}</span>
      </div>
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-red-700" aria-hidden="true" />
        <span className="break-words">{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-3 py-1.5 text-xs font-medium rounded-md border border-red-300 bg-white text-red-900 hover:bg-red-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function LoadingSkeleton({ label = "Loading analysis data..." }: { label?: string }) {
  return (
    <div className="space-y-4 py-2" aria-busy="true" aria-label={label}>
      <div className="flex items-center gap-2 text-sm text-slate-600">
        <Loader2 className="h-4 w-4 animate-spin text-blue-700" aria-hidden="true" />
        <span>{label}</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-lg border border-slate-200 bg-white p-4">
            <div className="h-3 w-24 rounded bg-slate-200" />
            <div className="mt-4 h-7 w-16 rounded bg-slate-200" />
          </div>
        ))}
      </div>
      <div className="h-64 rounded-lg border border-slate-200 bg-white p-4 space-y-3">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-8 w-full rounded bg-slate-100" />
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  onUpload,
  onSample,
  busy,
}: {
  title: string;
  description: string;
  onUpload: () => void;
  onSample?: () => void;
  busy?: boolean;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
        <Upload className="h-5 w-5" aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-lg font-semibold text-slate-900">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 leading-relaxed">
        {description}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onUpload}
          disabled={busy}
          className="px-4 py-2 text-sm font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Upload Repository ZIP
        </button>
        {onSample && (
          <button
            type="button"
            onClick={onSample}
            disabled={busy}
            className="px-4 py-2 text-sm font-medium rounded-md border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {busy ? "Running Engine..." : "Analyze Built-in Sample"}
          </button>
        )}
      </div>
    </div>
  );
}

export function PriorityText({ value }: { value: string }) {
  const norm = value.toLowerCase();
  const cls =
    norm === "high" || norm === "critical" || norm === "error"
      ? "text-red-700 font-semibold"
      : norm === "medium" || norm === "warning" || norm === "unavailable"
        ? "text-amber-700 font-semibold"
        : norm === "completed" || norm === "ok" || norm === "low"
          ? "text-emerald-700 font-medium"
          : "text-slate-600 font-medium";
  return <span className={cls}>{value}</span>;
}
