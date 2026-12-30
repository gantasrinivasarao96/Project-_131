import React, { useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import { requestExplanation } from "../services/api";
import type { ExplainResponse } from "../types/project131";
import { ErrorBanner, NoticeBar } from "./StateViews";

export function ExplainDrawer({
  open,
  topic,
  payload,
  geminiAvailable,
  onClose,
}: {
  open: boolean;
  topic: string;
  payload: unknown;
  geminiAvailable: boolean;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExplainResponse | null>(null);

  useEffect(() => {
    if (!open) return;
    setResult(null);
    setError(null);
    if (!geminiAvailable) return;

    let cancelled = false;
    setLoading(true);
    requestExplanation({ topic, payload })
      .then((res) => {
        if (!cancelled) setResult(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load explanation.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, topic, payload, geminiAvailable]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35"
      role="dialog"
      aria-modal="true"
      aria-label="Contextual Explanation"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-lg flex-col bg-white border-l border-slate-200 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 truncate">
              Contextual Explanation
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate">{topic}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close explanation panel"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
          {!geminiAvailable && (
            <NoticeBar tone="amber" title="Optional Assistant Unavailable">
              Server-side Gemini explanation is not configured in this environment. Core repository analysis remains fully operational.
            </NoticeBar>
          )}

          {loading && (
            <div className="flex items-center gap-2 text-sm text-slate-600 py-8">
              <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
              <span>Requesting grounded explanation from server...</span>
            </div>
          )}

          {error && <ErrorBanner message={error} />}

          {result && (
            <>
              <NoticeBar tone="blue" title="Advisory Only">
                {result.disclaimer}
              </NoticeBar>
              <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                {result.explanation || "No explanation text was returned."}
              </div>
              <p className="pt-3 border-t border-slate-200 text-xs text-slate-500 font-mono">
                Source payload grounded · model: {result.model}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
