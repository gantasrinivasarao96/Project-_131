/**
 * Typed HTTP client for the real Project 131 Express / FastAPI backend routes.
 * Never returns mock or fabricated data.
 */

import type {
  AnalysesListResponse,
  AnalysisRecord,
  ChangeImpactResult,
  ExplainResponse,
  HealthStatus,
} from "../types/project131";

export type UploadFailureStage =
  | "file_picker_permission"
  | "file_reference_invalid"
  | "file_read_error"
  | "iframe_restriction"
  | "network_error"
  | "backend_rejection";

export interface PreparedZipUpload {
  name: string;
  size: number;
  bytes: ArrayBuffer;
  readMethod: "arrayBuffer" | "fileReader" | "sliceArrayBuffer";
  readDurationMs: number;
}

export class ApiError extends Error {
  status: number;
  code: string;
  stage?: UploadFailureStage;
  stageLabel?: string;
  detail?: string;
  inIframe?: boolean;

  constructor(
    status: number,
    code: string,
    message: string,
    meta?: {
      stage?: UploadFailureStage;
      stageLabel?: string;
      detail?: string;
      inIframe?: boolean;
    }
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.stage = meta?.stage;
    this.stageLabel = meta?.stageLabel;
    this.detail = meta?.detail;
    this.inIframe = meta?.inIframe;
  }
}

export function isRunningInIframe(): boolean {
  try {
    return typeof window !== "undefined" && window.self !== window.top;
  } catch {
    return true;
  }
}

function readViaFileReader(file: File): Promise<ArrayBuffer> {
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error("FileReader returned an unexpected result type."));
      }
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error("FileReader failed to read the selected file."));
    };
    reader.onabort = () => {
      reject(new DOMException("File read was aborted by the browser.", "AbortError"));
    };
    reader.readAsArrayBuffer(file);
  });
}

function hasZipMagicBytes(bytes: ArrayBuffer): boolean {
  if (bytes.byteLength < 4) return false;
  const view = new Uint8Array(bytes, 0, 4);
  return (
    (view[0] === 0x50 && view[1] === 0x4b && view[2] === 0x03 && view[3] === 0x04) ||
    (view[0] === 0x50 && view[1] === 0x4b && view[2] === 0x05 && view[3] === 0x06)
  );
}

function classifyReadFailure(
  fileName: string,
  err: unknown,
  attempts: string[]
): ApiError {
  const inIframe = isRunningInIframe();
  const domName =
    err && typeof err === "object" && "name" in err ? String((err as { name: unknown }).name) : "";
  const rawMessage = err instanceof Error ? err.message : String(err);
  const attemptsSummary = attempts.length > 0 ? ` Attempts: ${attempts.join("; ")}.` : "";

  if (domName === "NotAllowedError" || domName === "SecurityError") {
    const stage: UploadFailureStage = inIframe ? "iframe_restriction" : "file_picker_permission";
    const stageLabel = inIframe
      ? "Browser iframe restriction"
      : "File picker permission failure";
    return new ApiError(
      0,
      stage,
      `[${stageLabel}] The browser denied access to '${fileName}'. ` +
        (inIframe
          ? "Open this app in a standalone browser tab outside the preview iframe and select the file from local device storage (Downloads)."
          : "Re-select the file directly from local device storage (Downloads) rather than a cloud shortcut.") +
        attemptsSummary,
      { stage, stageLabel, detail: `${domName}: ${rawMessage}`, inIframe }
    );
  }

  if (domName === "NotReadableError" || domName === "NotFoundError" || domName === "AbortError") {
    const stage: UploadFailureStage = inIframe ? "iframe_restriction" : "file_reference_invalid";
    const stageLabel = inIframe
      ? "File reference invalid inside preview iframe"
      : "File reference became unreadable";
    return new ApiError(
      0,
      stage,
      `[${stageLabel}] Android/browser lost read access to '${fileName}' immediately after selection (${domName}). ` +
        (inIframe
          ? "Open the app in a standalone tab (outside the AI Studio preview iframe), or copy the ZIP to local Downloads and pick it with the Files app (not Google Drive/Recent/cloud shortcuts)."
          : "Copy the ZIP to local Downloads and re-select it from the device Files picker rather than a Recent or cloud provider shortcut.") +
        attemptsSummary,
      { stage, stageLabel, detail: `${domName}: ${rawMessage}`, inIframe }
    );
  }

  return new ApiError(
    0,
    "file_read_error",
    `[File read error] Could not read bytes from '${fileName}' in the browser (${rawMessage}).` +
      attemptsSummary,
    {
      stage: "file_read_error",
      stageLabel: "File read / arrayBuffer failure",
      detail: domName ? `${domName}: ${rawMessage}` : rawMessage,
      inIframe,
    }
  );
}

/**
 * Immediately reads the selected File into an in-memory ArrayBuffer inside the
 * file-picker change/drop handler, before Android can revoke temporary
 * content:// URI permissions.
 */
export async function readZipFileImmediately(file: File): Promise<PreparedZipUpload> {
  const start = typeof performance !== "undefined" ? performance.now() : Date.now();
  const attempts: string[] = [];
  let lastError: unknown = null;

  const strategies: Array<{
    method: PreparedZipUpload["readMethod"];
    run: () => Promise<ArrayBuffer>;
  }> = [
    { method: "arrayBuffer", run: () => file.arrayBuffer() },
    { method: "fileReader", run: () => readViaFileReader(file) },
    { method: "sliceArrayBuffer", run: () => file.slice(0, file.size).arrayBuffer() },
  ];

  for (const strategy of strategies) {
    try {
      const bytes = await strategy.run();
      if (bytes.byteLength === 0) {
        attempts.push(`${strategy.method}=empty_0_bytes`);
        lastError = new Error("Selected file returned 0 bytes when read.");
        continue;
      }
      if (!hasZipMagicBytes(bytes)) {
        throw new ApiError(
          0,
          "file_read_error",
          `[File read error] '${file.name}' was read (${bytes.byteLength} bytes), but does not begin with a valid ZIP header (PK). Select a valid .zip archive.`,
          {
            stage: "file_read_error",
            stageLabel: "Invalid ZIP header",
            detail: `Read ${bytes.byteLength} bytes without PK ZIP signature.`,
            inIframe: isRunningInIframe(),
          }
        );
      }
      const end = typeof performance !== "undefined" ? performance.now() : Date.now();
      return {
        name: file.name,
        size: bytes.byteLength,
        bytes,
        readMethod: strategy.method,
        readDurationMs: Math.max(0, Math.round(end - start)),
      };
    } catch (err) {
      if (err instanceof ApiError) {
        throw err;
      }
      lastError = err;
      const errName =
        err && typeof err === "object" && "name" in err ? String((err as { name: unknown }).name) : "Error";
      attempts.push(`${strategy.method}=${errName}`);
    }
  }

  throw classifyReadFailure(file.name, lastError, attempts);
}

async function parseResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }
  if (!response.ok) {
    const errObj = (payload as { error?: { code?: string; message?: string }; detail?: string } | null);
    const code = errObj?.error?.code ?? `http_${response.status}`;
    const message =
      errObj?.error?.message ??
      errObj?.detail ??
      (text || `Request failed with status ${response.status}.`);
    throw new ApiError(response.status, code, `[Backend rejection · HTTP ${response.status}] ${message}`, {
      stage: "backend_rejection",
      stageLabel: `Backend rejection (HTTP ${response.status})`,
      detail: `${code}: ${message}`,
      inIframe: isRunningInIframe(),
    });
  }
  return payload as T;
}

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await fetch("/api/health", { headers: { Accept: "application/json" } });
  const text = await res.text();
  let parsed: HealthStatus | null = null;
  try {
    parsed = JSON.parse(text) as HealthStatus;
  } catch {
    parsed = null;
  }
  if (parsed && (res.ok || res.status === 503)) {
    return parsed;
  }
  throw new ApiError(res.status, "health_error", text || "Could not check backend health.");
}

export async function listAnalyses(limit = 20, offset = 0, search = ""): Promise<AnalysesListResponse> {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  if (search.trim()) {
    params.set("search", search.trim());
  }
  const res = await fetch(`/api/analyses?${params.toString()}`, {
    headers: { Accept: "application/json" },
  });
  return parseResponse<AnalysesListResponse>(res);
}

export async function fetchAnalysis(id: string): Promise<AnalysisRecord> {
  const res = await fetch(`/api/analyses/${encodeURIComponent(id)}`, {
    headers: { Accept: "application/json" },
  });
  return parseResponse<AnalysisRecord>(res);
}

export async function deleteAnalysis(id: string): Promise<void> {
  const res = await fetch(`/api/analyses/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    await parseResponse(res);
  }
}

export async function analyzeSample(changedModule?: string): Promise<AnalysisRecord> {
  const res = await fetch("/api/analyze/sample", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(changedModule?.trim() ? { changed_module: changedModule.trim() } : {}),
  });
  return parseResponse<AnalysisRecord>(res);
}

export async function analyzeZip(
  input: File | PreparedZipUpload,
  changedModule?: string
): Promise<AnalysisRecord> {
  const prepared =
    input instanceof File ? await readZipFileImmediately(input) : input;

  const formData = new FormData();
  formData.append(
    "file",
    new Blob([prepared.bytes], { type: "application/zip" }),
    prepared.name
  );
  if (changedModule?.trim()) {
    formData.append("changed_module", changedModule.trim());
  }

  let res: Response;
  try {
    res = await fetch("/api/analyze/zip", {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
      body: formData,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    const inIframe = isRunningInIframe();
    throw new ApiError(
      0,
      "network_error",
      `[Fetch / network failure] The archive bytes (${(prepared.size / 1024).toFixed(1)} KB) were read into memory successfully, but POST /api/analyze/zip did not reach the backend (${detail}).` +
        (inIframe
          ? " Try opening the app in a standalone browser tab outside the preview iframe."
          : " Check that the server is running and inspect the browser Network tab."),
      {
        stage: "network_error",
        stageLabel: "Fetch / network failure",
        detail,
        inIframe,
      }
    );
  }
  return parseResponse<AnalysisRecord>(res);
}

export async function runChangeImpact(params: {
  analysisId: string;
  changedModule: string;
}): Promise<ChangeImpactResult> {
  const res = await fetch("/api/analyze/impact", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      analysis_id: params.analysisId,
      changed_module: params.changedModule,
    }),
  });
  return parseResponse<ChangeImpactResult>(res);
}

export async function requestExplanation(params: {
  topic: string;
  payload: unknown;
}): Promise<ExplainResponse> {
  const res = await fetch("/api/explain", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(params),
  });
  return parseResponse<ExplainResponse>(res);
}

export function getJsonReportUrl(id: string): string {
  return `/api/reports/${encodeURIComponent(id)}/json`;
}

export function getHtmlReportUrl(id: string): string {
  return `/api/reports/${encodeURIComponent(id)}/html`;
}
