/**
 * Server-side configuration validation for the Project 131 Express gateway.
 * Secrets (GEMINI_API_KEY) remain strictly server-side and are never logged.
 */

import path from "node:path";

export interface AppConfig {
  port: number;
  appRoot: string;
  pythonBin: string;
  engineDir: string;
  bridgeScript: string;
  dataDir: string;
  schemaPath: string;
  pythonApiUrl: string | null;
  maxUploadMb: number;
  maxUploadBytes: number;
  analysisTimeoutMs: number;
  allowLocalPaths: boolean;
  allowedRepoRoots: string[];
  geminiConfigured: boolean;
}

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "0.0.0.0"]);

function validateRemoteUrl(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return null;
  }
  const parsed = new URL(trimmed);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("PYTHON_API_URL must use http:// or https://.");
  }
  if (parsed.hostname === "169.254.169.254") {
    throw new Error("PYTHON_API_URL cannot target cloud metadata endpoints.");
  }
  const controlPlanePort = process.env.CONTROL_PLANE_PORT?.trim();
  if (
    controlPlanePort &&
    LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase()) &&
    parsed.port === controlPlanePort
  ) {
    console.warn(
      `[config] Ignoring PYTHON_API_URL=${parsed.origin} because it targets ` +
        `this container's internal control-plane port (${controlPlanePort}); ` +
        `falling back to local_python mode. Remove PYTHON_API_URL from the ` +
        `environment settings to clear this warning.`
    );
    return null;
  }
  return trimmed.replace(/\/+$/, "");
}

function parsePositiveInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return fallback;
  }
  return parsed;
}

function parsePortFromArgs(argv: string[]): number | null {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--port" && i + 1 < argv.length) {
      const parsed = Number.parseInt(argv[i + 1], 10);
      if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 65535) {
        return parsed;
      }
    } else if (arg.startsWith("--port=")) {
      const parsed = Number.parseInt(arg.slice("--port=".length), 10);
      if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 65535) {
        return parsed;
      }
    }
  }
  return null;
}

export function loadConfig(): AppConfig {
  const appRoot = path.resolve(process.cwd());
  const argPort = parsePortFromArgs(process.argv.slice(2));
  const envPort = parsePositiveInt(process.env.PORT, 3000, 1, 65535);
  const nginxPort = process.env.NGINX_PORT
    ? parsePositiveInt(process.env.NGINX_PORT, 0, 1, 65535)
    : 0;
  const defaultAppPort = parsePositiveInt(
    process.env.DEFAULT_APP_PORT,
    3000,
    1,
    65535
  );
  const port =
    argPort ?? (nginxPort && envPort === nginxPort ? defaultAppPort : envPort);

  const maxUploadMb = parsePositiveInt(process.env.MAX_UPLOAD_MB, 25, 1, 200);
  const allowLocalPaths =
    (process.env.ALLOW_LOCAL_PATHS ?? "false").toLowerCase() === "true";
  const allowedRepoRoots = allowLocalPaths
    ? (process.env.ALLOWED_REPO_ROOTS ?? "")
        .split(path.delimiter)
        .map((entry) => entry.trim())
        .filter(Boolean)
        .map((entry) => path.resolve(entry))
    : [];

  return {
    port,
    appRoot,
    pythonBin: process.env.PYTHON_BIN?.trim() || "python3",
    engineDir: path.resolve(
      process.env.PROJECT131_ENGINE_DIR?.trim() ||
        path.join(appRoot, "project131_dev")
    ),
    bridgeScript: path.join(appRoot, "backend", "cli_bridge.py"),
    dataDir: path.resolve(
      process.env.PROJECT131_DATA_DIR?.trim() || path.join(appRoot, "database")
    ),
    schemaPath: path.join(appRoot, "database", "schema.sql"),
    pythonApiUrl: validateRemoteUrl(process.env.PYTHON_API_URL),
    maxUploadMb,
    maxUploadBytes: maxUploadMb * 1024 * 1024,
    analysisTimeoutMs: parsePositiveInt(
      process.env.ANALYSIS_TIMEOUT_MS,
      120_000,
      5_000,
      600_000
    ),
    allowLocalPaths,
    allowedRepoRoots,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  };
}
