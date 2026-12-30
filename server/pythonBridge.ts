/**
 * Controlled bridge between Express and Project 131 Python analysis engine.
 * - Mode A (local_python): invokes backend/cli_bridge.py via execFile (no shell).
 * - Mode B (remote_fastapi): forwards requests to operator-configured PYTHON_API_URL.
 * Never fabricates or mocks analysis results.
 */

import { execFile } from "node:child_process";
import fs from "node:fs";
import type { AppConfig } from "./config.ts";

export class BridgeError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

interface BridgeEnvelope<T> {
  ok: boolean;
  data?: T;
  code?: string;
  message?: string;
}

function mapCodeToStatus(code?: string): number {
  switch (code) {
    case "forbidden":
      return 403;
    case "not_found":
      return 404;
    case "invalid_request":
      return 400;
    default:
      return 500;
  }
}

export async function runPythonBridge<T>(
  config: AppConfig,
  command: string,
  args: string[] = [],
  stdinPayload?: unknown
): Promise<T> {
  const fullArgs = [
    config.bridgeScript,
    command,
    "--engine-dir",
    config.engineDir,
    ...args,
  ];

  return await new Promise<T>((resolve, reject) => {
    const child = execFile(
      config.pythonBin,
      fullArgs,
      {
        timeout: config.analysisTimeoutMs,
        maxBuffer: 25 * 1024 * 1024,
        env: {
          ...process.env,
          PYTHONDONTWRITEBYTECODE: "1",
          PROJECT131_ENGINE_DIR: config.engineDir,
        },
      },
      (err, stdout, stderr) => {
        const trimmedOut = stdout.trim();
        if (trimmedOut) {
          try {
            const parsed = JSON.parse(trimmedOut) as BridgeEnvelope<T>;
            if (parsed.ok && parsed.data !== undefined) {
              resolve(parsed.data);
              return;
            }
            reject(
              new BridgeError(
                mapCodeToStatus(parsed.code),
                parsed.code ?? "analysis_error",
                parsed.message ?? "Python engine returned an error."
              )
            );
            return;
          } catch {
            // Fall through to generic error below.
          }
        }

        if (err) {
          const isMissing =
            (err as NodeJS.ErrnoException).code === "ENOENT";
          if (isMissing) {
            reject(
              new BridgeError(
                503,
                "python_unavailable",
                "Python executable is not available in this runtime. Configure PYTHON_API_URL to use the FastAPI Docker backend."
              )
            );
            return;
          }
          if (err.killed) {
            reject(
              new BridgeError(
                504,
                "analysis_timeout",
                "Python analysis exceeded the configured timeout."
              )
            );
            return;
          }
          reject(
            new BridgeError(
              500,
              "python_error",
              stderr.trim() || err.message || "Python bridge execution failed."
            )
          );
          return;
        }

        reject(
          new BridgeError(
            500,
            "invalid_bridge_output",
            "Python bridge returned empty or non-JSON output."
          )
        );
      }
    );

    if (stdinPayload !== undefined && child.stdin) {
      child.stdin.write(JSON.stringify(stdinPayload));
      child.stdin.end();
    }
  });
}

export async function proxyJsonToFastApi<T>(
  config: AppConfig,
  endpointPath: string,
  method: "GET" | "POST" | "DELETE",
  body?: unknown
): Promise<T> {
  if (!config.pythonApiUrl) {
    throw new BridgeError(500, "config_error", "PYTHON_API_URL is not configured.");
  }
  const url = `${config.pythonApiUrl}${endpointPath}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.analysisTimeoutMs);
  try {
    const response = await fetch(url, {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (!response.ok) {
      const errBody = await response.text();
      let message = errBody || `Upstream backend returned ${response.status}`;
      try {
        const parsed = JSON.parse(errBody) as { detail?: string };
        if (parsed.detail) message = parsed.detail;
      } catch {
        // Keep raw message
      }
      throw new BridgeError(response.status, "upstream_error", message);
    }
    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof BridgeError) throw err;
    throw new BridgeError(
      502,
      "backend_unreachable",
      `Could not reach external FastAPI backend: ${err instanceof Error ? err.message : String(err)}`
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function proxyZipToFastApi<T>(
  config: AppConfig,
  zipFilePath: string,
  originalFilename: string,
  changedModule?: string
): Promise<T> {
  if (!config.pythonApiUrl) {
    throw new BridgeError(500, "config_error", "PYTHON_API_URL is not configured.");
  }
  const fileBuffer = fs.readFileSync(zipFilePath);
  const formData = new FormData();
  formData.append(
    "file",
    new Blob([fileBuffer], { type: "application/zip" }),
    originalFilename
  );
  if (changedModule) {
    formData.append("changed_module", changedModule);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.analysisTimeoutMs);
  try {
    const response = await fetch(`${config.pythonApiUrl}/api/analyze/zip`, {
      method: "POST",
      body: formData,
      signal: controller.signal,
    });
    if (!response.ok) {
      const errBody = await response.text();
      let message = errBody || `Upstream backend returned ${response.status}`;
      try {
        const parsed = JSON.parse(errBody) as { detail?: string };
        if (parsed.detail) message = parsed.detail;
      } catch {
        // Keep raw message
      }
      throw new BridgeError(response.status, "upstream_error", message);
    }
    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof BridgeError) throw err;
    throw new BridgeError(
      502,
      "backend_unreachable",
      `Could not forward ZIP to external FastAPI backend: ${err instanceof Error ? err.message : String(err)}`
    );
  } finally {
    clearTimeout(timer);
  }
}
