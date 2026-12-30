/**
 * Project 131 Express API Gateway (Milestone M2)
 * Serves real Project 131 analysis endpoints (Mode A local Python bridge or
 * Mode B remote FastAPI proxy), SQLite analysis metadata history, optional
 * server-side Gemini explanations, and mounts Vite middleware in dev.
 */

import dotenv from "dotenv";
dotenv.config();

import express, { type NextFunction, type Request, type Response } from "express";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import multer from "multer";
import { HistoryRepository, type AnalysisRecord } from "./database/db.ts";
import { loadConfig } from "./server/config.ts";
import { generateContextualExplanation } from "./server/geminiExplainer.ts";
import {
  BridgeError,
  proxyJsonToFastApi,
  proxyZipToFastApi,
  runPythonBridge,
} from "./server/pythonBridge.ts";

const config = loadConfig();
const historyStore = new HistoryRepository(config.dataDir, config.schemaPath);
const app = express();

app.use(express.json({ limit: "5mb" }));

const uploadTempDir = fs.mkdtempSync(path.join(os.tmpdir(), "p131_upload_"));
const upload = multer({
  dest: uploadTempDir,
  limits: {
    fileSize: config.maxUploadBytes,
    files: 1,
  },
});

function isZipMagicBytes(filePath: string): boolean {
  let fd: number | null = null;
  try {
    fd = fs.openSync(filePath, "r");
    const header = Buffer.alloc(4);
    const bytesRead = fs.readSync(fd, header, 0, 4, 0);
    if (bytesRead < 4) return false;
    return (
      (header[0] === 0x50 &&
        header[1] === 0x4b &&
        header[2] === 0x03 &&
        header[3] === 0x04) ||
      (header[0] === 0x50 &&
        header[1] === 0x4b &&
        header[2] === 0x05 &&
        header[3] === 0x06)
    );
  } finally {
    if (fd !== null) fs.closeSync(fd);
  }
}

function safeRemove(filePath?: string): void {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Best-effort cleanup
  }
}

function safeDownloadName(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80) || "report";
}

function sendError(res: Response, status: number, code: string, message: string) {
  res.status(status).json({ error: { code, message } });
}

interface BridgeAnalysisPayload {
  python_version: string;
  duration_ms: number;
  report: Record<string, unknown>;
  modernization: Record<string, unknown>;
  limitations: string[];
}

// 1. Health & runtime diagnostics
app.get("/api/health", async (_req: Request, res: Response) => {
  if (config.pythonApiUrl) {
    try {
      const upstream = await proxyJsonToFastApi<Record<string, unknown>>(
        config,
        "/api/health",
        "GET"
      );
      res.json({
        ...upstream,
        gateway: "express",
        mode: "remote_fastapi",
        gemini_available: config.geminiConfigured,
        max_upload_mb: config.maxUploadMb,
        allow_local_paths: config.allowLocalPaths,
      });
      return;
    } catch (err) {
      const be = err as BridgeError;
      sendError(res, be.status || 502, be.code || "backend_unreachable", be.message);
      return;
    }
  }

  try {
    const health = await runPythonBridge<Record<string, unknown>>(config, "health");
    res.json({
      ...health,
      gateway: "express",
      mode: "local_python",
      gemini_available: config.geminiConfigured,
      max_upload_mb: config.maxUploadMb,
      allow_local_paths: config.allowLocalPaths,
    });
  } catch (err) {
    const be = err as BridgeError;
    res.status(503).json({
      status: "degraded",
      gateway: "express",
      mode: "local_python",
      python_available: false,
      ruff_available: false,
      bandit_available: false,
      gemini_available: config.geminiConfigured,
      error: { code: be.code || "python_unavailable", message: be.message },
    });
  }
});

// 2. Analyze uploaded repository ZIP
app.post(
  "/api/analyze/zip",
  upload.single("file"),
  async (req: Request, res: Response) => {
    const uploaded = req.file;
    try {
      if (!uploaded) {
        sendError(res, 400, "missing_file", "A .zip archive file field named 'file' is required.");
        return;
      }
      if (!uploaded.originalname.toLowerCase().endsWith(".zip")) {
        sendError(res, 400, "invalid_file_type", "Only .zip repository archives are accepted.");
        return;
      }
      if (uploaded.size === 0 || !isZipMagicBytes(uploaded.path)) {
        sendError(res, 400, "invalid_zip", "The uploaded file is empty or not a valid ZIP archive.");
        return;
      }

      const changedModule =
        typeof req.body?.changed_module === "string" &&
        req.body.changed_module.trim()
          ? req.body.changed_module.trim()
          : undefined;

      if (config.pythonApiUrl) {
        const remote = await proxyZipToFastApi<AnalysisRecord>(
          config,
          uploaded.path,
          uploaded.originalname,
          changedModule
        );
        const saved = historyStore.saveAnalysis({
          repository_name: remote.repository_name,
          source_type: "zip",
          engine_mode: "remote_fastapi",
          python_version: remote.python_version,
          changed_module: changedModule ?? null,
          duration_ms: remote.duration_ms,
          report: remote.report,
          modernization: remote.modernization_summary ?? null,
          limitations: remote.limitations ?? [],
        });
        res.status(201).json(saved);
        return;
      }

      const args = [
        "--zip-path",
        uploaded.path,
        "--display-name",
        path.basename(uploaded.originalname),
      ];
      if (changedModule) {
        args.push("--changed-module", changedModule);
      }

      const result = await runPythonBridge<BridgeAnalysisPayload>(
        config,
        "analyze_zip",
        args
      );
      const saved = historyStore.saveAnalysis({
        repository_name: String(result.report.repository ?? "uploaded_repo"),
        source_type: "zip",
        engine_mode: "local_python",
        python_version: result.python_version,
        changed_module: changedModule ?? null,
        duration_ms: result.duration_ms,
        report: result.report,
        modernization: result.modernization,
        limitations: result.limitations,
      });
      res.status(201).json(saved);
    } catch (err) {
      if (err instanceof BridgeError) {
        sendError(res, err.status, err.code, err.message);
        return;
      }
      sendError(
        res,
        500,
        "analysis_error",
        err instanceof Error ? err.message : "ZIP analysis failed."
      );
    } finally {
      safeRemove(uploaded?.path);
    }
  }
);

// 3. Analyze built-in demo_project using the REAL Project 131 engine
app.post("/api/analyze/sample", async (req: Request, res: Response) => {
  try {
    const changedModule =
      typeof req.body?.changed_module === "string" &&
      req.body.changed_module.trim()
        ? req.body.changed_module.trim()
        : undefined;

    if (config.pythonApiUrl) {
      const remote = await proxyJsonToFastApi<AnalysisRecord>(
        config,
        changedModule
          ? `/api/analyze/sample?changed_module=${encodeURIComponent(changedModule)}`
          : "/api/analyze/sample",
        "POST"
      );
      const saved = historyStore.saveAnalysis({
        repository_name: remote.repository_name,
        source_type: "sample",
        engine_mode: "remote_fastapi",
        python_version: remote.python_version,
        changed_module: changedModule ?? null,
        duration_ms: remote.duration_ms,
        report: remote.report,
        modernization: remote.modernization_summary ?? null,
        limitations: remote.limitations ?? [],
      });
      res.status(201).json(saved);
      return;
    }

    const args = changedModule ? ["--changed-module", changedModule] : [];
    const result = await runPythonBridge<BridgeAnalysisPayload>(
      config,
      "analyze_sample",
      args
    );
    const saved = historyStore.saveAnalysis({
      repository_name: String(result.report.repository ?? "demo_project"),
      source_type: "sample",
      engine_mode: "local_python",
      python_version: result.python_version,
      changed_module: changedModule ?? null,
      duration_ms: result.duration_ms,
      report: result.report,
      modernization: result.modernization,
      limitations: result.limitations,
    });
    res.status(201).json(saved);
  } catch (err) {
    if (err instanceof BridgeError) {
      sendError(res, err.status, err.code, err.message);
      return;
    }
    sendError(
      res,
      500,
      "analysis_error",
      err instanceof Error ? err.message : "Sample analysis failed."
    );
  }
});

// 4. Change-impact analysis
app.post("/api/analyze/impact", async (req: Request, res: Response) => {
  try {
    const changedModule = req.body?.changed_module;
    if (typeof changedModule !== "string" || !changedModule.trim()) {
      sendError(res, 400, "invalid_request", "changed_module (string) is required.");
      return;
    }

    let dependencyGraph = req.body?.dependency_graph;
    if (!dependencyGraph && typeof req.body?.analysis_id === "string") {
      const record = historyStore.getAnalysis(req.body.analysis_id);
      if (!record) {
        sendError(res, 404, "not_found", "Analysis record not found.");
        return;
      }
      dependencyGraph = record.report.dependency_graph;
    }
    if (!dependencyGraph || typeof dependencyGraph !== "object") {
      sendError(
        res,
        400,
        "invalid_request",
        "Provide either a valid analysis_id or dependency_graph."
      );
      return;
    }

    const payload = {
      dependency_graph: dependencyGraph,
      changed_module: changedModule.trim(),
    };

    const data = config.pythonApiUrl
      ? await proxyJsonToFastApi(config, "/api/analyze/impact", "POST", payload)
      : await runPythonBridge(config, "analyze_impact", [], payload);
    res.json(data);
  } catch (err) {
    if (err instanceof BridgeError) {
      sendError(res, err.status, err.code, err.message);
      return;
    }
    sendError(res, 500, "analysis_error", err instanceof Error ? err.message : String(err));
  }
});

// 5. Historical defect-fix candidate extraction (allowlisted local Git repos only)
app.post("/api/analyze/history", async (req: Request, res: Response) => {
  try {
    const repoPath = req.body?.path;
    const maxCommits = req.body?.max_commits ?? 500;
    if (typeof repoPath !== "string" || !repoPath.trim()) {
      sendError(res, 400, "invalid_request", "path (string) is required.");
      return;
    }
    const payload = { path: repoPath.trim(), max_commits: Number(maxCommits) };
    const data = config.pythonApiUrl
      ? await proxyJsonToFastApi(config, "/api/analyze/history", "POST", payload)
      : await runPythonBridge(config, "analyze_history", [], payload);
    res.json(data);
  } catch (err) {
    if (err instanceof BridgeError) {
      sendError(res, err.status, err.code, err.message);
      return;
    }
    sendError(res, 500, "analysis_error", err instanceof Error ? err.message : String(err));
  }
});

// 6. Commit inspection for manual defect validation (allowlisted local Git repos only)
app.post("/api/analyze/commit", async (req: Request, res: Response) => {
  try {
    const repoPath = req.body?.path;
    const commitHash = req.body?.commit_hash;
    const reviewStatus = req.body?.review_status ?? "uncertain";
    if (
      typeof repoPath !== "string" ||
      !repoPath.trim() ||
      typeof commitHash !== "string" ||
      !commitHash.trim()
    ) {
      sendError(
        res,
        400,
        "invalid_request",
        "path (string) and commit_hash (string) are required."
      );
      return;
    }
    const payload = {
      path: repoPath.trim(),
      commit_hash: commitHash.trim(),
      review_status: String(reviewStatus),
    };
    const data = config.pythonApiUrl
      ? await proxyJsonToFastApi(config, "/api/analyze/commit", "POST", payload)
      : await runPythonBridge(config, "analyze_commit", [], payload);
    res.json(data);
  } catch (err) {
    if (err instanceof BridgeError) {
      sendError(res, err.status, err.code, err.message);
      return;
    }
    sendError(res, 500, "analysis_error", err instanceof Error ? err.message : String(err));
  }
});

// 7. Pre-fix parent snapshot feature extraction (allowlisted local Git repos only)
app.post("/api/analyze/prefix-features", async (req: Request, res: Response) => {
  try {
    const repoPath = req.body?.path;
    const fixingCommit = req.body?.fixing_commit;
    if (
      typeof repoPath !== "string" ||
      !repoPath.trim() ||
      typeof fixingCommit !== "string" ||
      !fixingCommit.trim()
    ) {
      sendError(
        res,
        400,
        "invalid_request",
        "path (string) and fixing_commit (string) are required."
      );
      return;
    }
    const payload = {
      path: repoPath.trim(),
      fixing_commit: fixingCommit.trim(),
    };
    const data = config.pythonApiUrl
      ? await proxyJsonToFastApi(
          config,
          "/api/analyze/prefix-features",
          "POST",
          payload
        )
      : await runPythonBridge(config, "analyze_prefix", [], payload);
    res.json(data);
  } catch (err) {
    if (err instanceof BridgeError) {
      sendError(res, err.status, err.code, err.message);
      return;
    }
    sendError(res, 500, "analysis_error", err instanceof Error ? err.message : String(err));
  }
});

// 8. SQLite analysis history routes
app.get("/api/analyses", (req: Request, res: Response) => {
  const limit = Number(req.query.limit ?? 20);
  const offset = Number(req.query.offset ?? 0);
  const search = typeof req.query.search === "string" ? req.query.search : "";
  res.json(historyStore.listAnalyses(limit, offset, search));
});

app.get("/api/analyses/:id", (req: Request, res: Response) => {
  const record = historyStore.getAnalysis(req.params.id);
  if (!record) {
    sendError(res, 404, "not_found", "Analysis record not found.");
    return;
  }
  res.json(record);
});

app.delete("/api/analyses/:id", (req: Request, res: Response) => {
  const deleted = historyStore.deleteAnalysis(req.params.id);
  if (!deleted) {
    sendError(res, 404, "not_found", "Analysis record not found.");
    return;
  }
  res.status(204).end();
});

app.post("/api/analyses/:id/commit-reviews", (req: Request, res: Response) => {
  const record = historyStore.getAnalysis(req.params.id);
  if (!record) {
    sendError(res, 404, "not_found", "Analysis record not found.");
    return;
  }
  const { repository_name, commit_hash, review_status, notes } = req.body ?? {};
  if (
    typeof repository_name !== "string" ||
    !repository_name.trim() ||
    typeof commit_hash !== "string" ||
    !commit_hash.trim() ||
    !["confirmed", "rejected", "uncertain"].includes(String(review_status))
  ) {
    sendError(
      res,
      400,
      "invalid_request",
      "repository_name, commit_hash, and review_status (confirmed|rejected|uncertain) are required."
    );
    return;
  }
  const review = historyStore.saveCommitReview({
    analysis_id: req.params.id,
    repository_name: repository_name.trim(),
    commit_hash: commit_hash.trim(),
    review_status: review_status as "confirmed" | "rejected" | "uncertain",
    notes: typeof notes === "string" ? notes.slice(0, 2000) : null,
  });
  res.status(201).json(review);
});

// 9. Report download routes (JSON & escaped HTML)
app.get("/api/reports/:id/json", (req: Request, res: Response) => {
  const record = historyStore.getAnalysis(req.params.id);
  if (!record) {
    sendError(res, 404, "not_found", "Report not found.");
    return;
  }
  const filename = `project131_${safeDownloadName(record.repository_name)}.json`;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(JSON.stringify(record.report, null, 2) + "\n");
});

app.get("/api/reports/:id/html", async (req: Request, res: Response) => {
  const record = historyStore.getAnalysis(req.params.id);
  if (!record) {
    sendError(res, 404, "not_found", "Report not found.");
    return;
  }
  try {
    const rendered = await runPythonBridge<{ html: string }>(
      config,
      "render_html",
      [],
      record
    );
    const filename = `project131_${safeDownloadName(record.repository_name)}.html`;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(rendered.html);
  } catch (err) {
    if (err instanceof BridgeError) {
      sendError(res, err.status, err.code, err.message);
      return;
    }
    sendError(res, 500, "render_error", err instanceof Error ? err.message : String(err));
  }
});

// 10. Optional server-side Gemini explanation route
app.post("/api/explain", async (req: Request, res: Response) => {
  const topic = req.body?.topic;
  if (typeof topic !== "string" || !topic.trim()) {
    sendError(res, 400, "invalid_request", "topic (string) is required.");
    return;
  }
  try {
    const data = await generateContextualExplanation({
      topic: topic.trim(),
      payload: req.body?.payload ?? {},
    });
    res.json(data);
  } catch (err) {
    const status = (err as { status?: number }).status ?? 502;
    sendError(
      res,
      status,
      status === 503 ? "gemini_unavailable" : "gemini_error",
      err instanceof Error ? err.message : "Explanation request failed."
    );
  }
});

// Multer & global error handler (no stack traces leaked)
app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (!err) {
    next();
    return;
  }
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      sendError(
        res,
        413,
        "file_too_large",
        `Uploaded archive exceeds ${config.maxUploadMb} MB limit.`
      );
      return;
    }
    sendError(res, 400, "upload_error", err.message);
    return;
  }
  if (err instanceof SyntaxError && "body" in err) {
    sendError(res, 400, "invalid_json", "Request body contains invalid JSON.");
    return;
  }
  sendError(res, 500, "internal_error", "Unexpected server error.");
});

// Cleanup upload temp folder on exit
process.on("exit", () => {
  try {
    fs.rmSync(uploadTempDir, { recursive: true, force: true });
  } catch {
    // ignore
  }
});

async function startServer() {
  if (process.env.NODE_ENV === "production") {
    const distDir = path.join(config.appRoot, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (req, res, next) => {
        if (req.path.startsWith("/api/")) return next();
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(config.port, "0.0.0.0", () => {
    console.log(
      `Project 131 gateway listening on http://0.0.0.0:${config.port} ` +
        `(mode=${config.pythonApiUrl ? "remote_fastapi" : "local_python"})`
    );
  });
}

startServer().catch((err) => {
  console.error("Failed to start Project 131 gateway:", err);
  process.exit(1);
});
