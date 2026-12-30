import React, { useMemo, useRef, useState } from "react";
import { ExternalLink, Loader2, Play, Upload } from "lucide-react";
import { useAnalysis } from "../context/AnalysisContext";
import {
  ApiError,
  isRunningInIframe,
  readZipFileImmediately,
  type PreparedZipUpload,
} from "../services/api";
import { ErrorBanner, NoticeBar, PageHeader } from "../components/StateViews";

interface UploadErrorState {
  stageLabel?: string;
  message: string;
  detail?: string;
}

export function UploadPage() {
  const { health, uploadZipAnalysis, runSampleAnalysis, setPage, analysisLoading } =
    useAnalysis();
  const [preparedZip, setPreparedZip] = useState<PreparedZipUpload | null>(null);
  const [readingFile, setReadingFile] = useState(false);
  const [readingFileName, setReadingFileName] = useState<string | null>(null);
  const [changedModule, setChangedModule] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [localError, setLocalError] = useState<UploadErrorState | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const readSeqRef = useRef(0);

  const maxMb = health?.max_upload_mb ?? 25;
  const inIframe = useMemo(() => isRunningInIframe(), []);
  const standaloneHref =
    typeof window !== "undefined" ? window.location.href : undefined;

  const setErrorFromUnknown = (err: unknown, fallback: string) => {
    if (err instanceof ApiError) {
      setLocalError({
        stageLabel: err.stageLabel,
        message: err.message,
        detail: err.detail,
      });
      return;
    }
    setLocalError({
      message: err instanceof Error ? err.message : fallback,
    });
  };

  const resetSelection = () => {
    readSeqRef.current += 1;
    setPreparedZip(null);
    setReadingFile(false);
    setReadingFileName(null);
    setLocalError(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const selectFile = async (file: File | null) => {
    const seq = ++readSeqRef.current;
    setLocalError(null);
    setPreparedZip(null);

    if (!file) {
      setReadingFile(false);
      setReadingFileName(null);
      return;
    }
    if (!file.name.toLowerCase().endsWith(".zip")) {
      setLocalError({
        stageLabel: "File validation",
        message: "Only .zip source-code archives are supported.",
      });
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    if (file.size === 0) {
      setLocalError({
        stageLabel: "File validation",
        message: "The selected ZIP file is empty (0 bytes).",
      });
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    if (file.size > maxMb * 1024 * 1024) {
      setLocalError({
        stageLabel: "File validation",
        message: `Archive exceeds the server upload limit of ${maxMb} MB.`,
      });
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    // Read bytes immediately inside the selection handler before Android can
    // revoke temporary content:// URI permissions.
    setReadingFile(true);
    setReadingFileName(file.name);
    try {
      const prepared = await readZipFileImmediately(file);
      if (readSeqRef.current !== seq) return;
      setPreparedZip(prepared);
    } catch (err) {
      if (readSeqRef.current !== seq) return;
      setErrorFromUnknown(err, `Could not read '${file.name}' in the browser.`);
    } finally {
      if (readSeqRef.current === seq) {
        setReadingFile(false);
        setReadingFileName(null);
        // Clear input only AFTER reading completes so Android does not drop the File reference early.
        if (inputRef.current) inputRef.current.value = "";
      }
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preparedZip) {
      setLocalError({
        stageLabel: "File validation",
        message: "Select a valid .zip archive and wait for it to finish loading before starting analysis.",
      });
      return;
    }
    setLocalError(null);
    try {
      await uploadZipAnalysis(preparedZip, changedModule);
      setPage("overview");
    } catch (err) {
      setErrorFromUnknown(err, "Upload analysis failed.");
    }
  };

  const handleSampleRun = async () => {
    setLocalError(null);
    try {
      await runSampleAnalysis(changedModule);
      setPage("overview");
    } catch (err) {
      setErrorFromUnknown(err, "Sample analysis failed.");
    }
  };

  const isBusy = analysisLoading || readingFile;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Repository Upload"
        description="Submit a Python source-code ZIP archive or run the real Project 131 engine against the built-in sample project. Archives are validated safely and never executed."
        meta={[
          `Max upload: ${maxMb} MB`,
          "Archive cap: 5,000 files / 100 MB uncompressed",
          health ? `Mode: ${health.mode}` : "Checking backend...",
        ]}
      />

      {localError && (
        <div className="space-y-2">
          <ErrorBanner message={localError.message} />
          {(localError.stageLabel || localError.detail) && (
            <p className="text-xs font-mono text-slate-600 px-1 break-all">
              {localError.stageLabel ? `Stage: ${localError.stageLabel}` : ""}
              {localError.stageLabel && localError.detail ? " · " : ""}
              {localError.detail ? `Detail: ${localError.detail}` : ""}
            </p>
          )}
        </div>
      )}

      {inIframe && standaloneHref && (
        <NoticeBar tone="amber" title="Preview Iframe Notice (Android / Mobile Browsers)">
          Some mobile browsers revoke file-picker permissions inside embedded preview iframes. Selected archives are now read into memory immediately upon selection; if reading still fails, open{" "}
          <a
            href={standaloneHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium underline underline-offset-2 text-amber-950 hover:text-blue-800"
          >
            <span>standalone preview tab</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>{" "}
          and pick the ZIP from local <span className="font-mono">Downloads</span> storage.
        </NoticeBar>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <form
          onSubmit={handleUploadSubmit}
          className="lg:col-span-2 rounded-lg border border-slate-200 bg-white p-6 space-y-5"
        >
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              void selectFile(e.dataTransfer.files?.[0] ?? null);
            }}
            onClick={() => {
              if (!isBusy) inputRef.current?.click();
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (!isBusy && (e.key === "Enter" || e.key === " ")) {
                inputRef.current?.click();
              }
            }}
            className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-12 text-center transition-colors cursor-pointer ${
              dragActive
                ? "border-blue-600 bg-blue-50/50"
                : "border-slate-300 bg-slate-50 hover:border-slate-400"
            }`}
          >
            {readingFile ? (
              <Loader2 className="h-7 w-7 text-blue-700 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="h-7 w-7 text-slate-500" aria-hidden="true" />
            )}
            <p className="mt-3 text-sm font-medium text-slate-900">
              {readingFile
                ? `Reading ${readingFileName ?? "archive"}...`
                : preparedZip
                  ? preparedZip.name
                  : "Drop a Python repository .zip archive here, or click to browse"}
            </p>
            <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
              {readingFile
                ? "Copying archive bytes into memory immediately after selection"
                : preparedZip
                  ? `${(preparedZip.size / 1024).toFixed(1)} KB buffered in memory (${preparedZip.readMethod}, ${preparedZip.readDurationMs} ms)`
                  : `Accepted format: .zip · up to ${maxMb} MB`}
            </p>
            <input
              ref={inputRef}
              type="file"
              accept=".zip,application/zip,application/x-zip-compressed,application/octet-stream"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0] ?? null;
                void selectFile(picked);
              }}
            />
          </div>

          <div>
            <label
              htmlFor="changed-module-input"
              className="block text-sm font-medium text-slate-800"
            >
              Optional changed module for initial impact analysis
            </label>
            <input
              id="changed-module-input"
              type="text"
              value={changedModule}
              onChange={(e) => setChangedModule(e.target.value)}
              placeholder="e.g., src/main.py or database.py"
              className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            <p className="mt-1 text-xs text-slate-500">
              Must match a repository-relative Python path present in the dependency graph. You can also run change impact interactively after analysis.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={isBusy || !preparedZip}
              className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {analysisLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{analysisLoading ? "Analyzing Archive..." : "Analyze ZIP Archive"}</span>
            </button>
            {(preparedZip || readingFile) && (
              <button
                type="button"
                onClick={resetSelection}
                disabled={analysisLoading}
                className="rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </form>

        <div className="space-y-4">
          <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Built-in Sample Repository</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Executes the real Project 131 engine on <span className="font-mono">data/sample/demo_project</span> (3 Python modules: <span className="font-mono">main.py</span>, <span className="font-mono">auth.py</span>, <span className="font-mono">database.py</span>) and stores the resulting report in SQLite.
            </p>
            <button
              type="button"
              onClick={handleSampleRun}
              disabled={isBusy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {analysisLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span>Run Real Sample Analysis</span>
            </button>
          </section>

          <NoticeBar title="Safety Guarantees">
            ZIP files are checked for path traversal, symlinks, duplicate entries, file/directory conflicts, and compression limits before AST-only inspection. Git co-change history is unavailable for ZIP uploads without a <span className="font-mono">.git</span> folder.
          </NoticeBar>
        </div>
      </div>
    </div>
  );
}
