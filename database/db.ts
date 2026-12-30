/**
 * SQLite analysis history repository for Project 131 Express gateway.
 * Uses Node.js built-in node:sqlite (DatabaseSync) against the shared
 * database/schema.sql schema. Stores metadata and report file references only —
 * never duplicates uploaded repository archives or source code.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export interface AnalysisSummary {
  id: string;
  repository_name: string;
  source_type: "zip" | "sample" | "local_git";
  engine_mode: "local_python" | "remote_fastapi";
  python_version: string;
  python_file_count: number;
  node_count: number;
  edge_count: number;
  cycle_group_count: number;
  high_priority_count: number;
  ruff_status: string;
  bandit_status: string;
  ruff_finding_count: number | null;
  bandit_finding_count: number | null;
  changed_module: string | null;
  duration_ms: number;
  report_path: string;
  limitations: string[];
  created_at: string;
}

export interface AnalysisRecord extends AnalysisSummary {
  modernization_summary: Record<string, unknown> | null;
  report: Record<string, unknown>;
}

export interface ManualCommitReview {
  id: string;
  analysis_id: string | null;
  repository_name: string;
  commit_hash: string;
  review_status: "confirmed" | "rejected" | "uncertain";
  label_source: "manual_reviewer";
  notes: string | null;
  reviewed_at: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class HistoryRepository {
  readonly dataDir: string;
  readonly reportsDir: string;
  readonly dbPath: string;
  private db: DatabaseSync;

  constructor(dataDir: string, schemaPath: string) {
    this.dataDir = path.resolve(dataDir);
    this.reportsDir = path.join(this.dataDir, "reports");
    this.dbPath = path.join(this.dataDir, "project131_history.db");

    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.mkdirSync(this.reportsDir, { recursive: true });

    this.db = new DatabaseSync(this.dbPath);
    this.db.exec("PRAGMA foreign_keys = ON;");
    const schemaSql = fs.readFileSync(schemaPath, "utf-8");
    this.db.exec(schemaSql);
    this.db
      .prepare(
        "INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)"
      )
      .run(1, new Date().toISOString());
  }

  private safeReportFile(analysisId: string): string {
    if (!UUID_REGEX.test(analysisId)) {
      throw new Error("Invalid analysis identifier.");
    }
    const resolved = path.resolve(this.reportsDir, `${analysisId}.json`);
    if (!resolved.startsWith(this.reportsDir + path.sep)) {
      throw new Error("Report path escaped storage boundary.");
    }
    return resolved;
  }

  saveAnalysis(params: {
    repository_name: string;
    source_type: "zip" | "sample" | "local_git";
    engine_mode: "local_python" | "remote_fastapi";
    python_version: string;
    changed_module: string | null;
    duration_ms: number;
    report: Record<string, unknown>;
    modernization?: Record<string, unknown> | null;
    limitations: string[];
  }): AnalysisRecord {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const reportFile = this.safeReportFile(id);
    fs.writeFileSync(
      reportFile,
      JSON.stringify(params.report, null, 2) + "\n",
      "utf-8"
    );

    const relPath = `reports/${id}.json`;
    const gm = (params.report.graph_metrics ?? {}) as Record<string, unknown>;
    const cyc = (params.report.dependency_cycles ?? {}) as Record<string, unknown>;
    const rb = (params.report.risk_baseline ?? {}) as Record<string, unknown>;
    const rbResults = Array.isArray(rb.results)
      ? (rb.results as Array<Record<string, unknown>>)
      : [];
    const highPriorityCount = rbResults.filter(
      (r) => r.review_priority === "high"
    ).length;

    const staticAnalysis = (params.report.static_analysis ?? {}) as Record<
      string,
      Record<string, unknown>
    >;
    const ruff = staticAnalysis.ruff ?? {};
    const bandit = staticAnalysis.bandit ?? {};
    const ruffStatus = String(ruff.status ?? "unavailable");
    const banditStatus = String(bandit.status ?? "unavailable");
    const ruffCount =
      ruffStatus === "completed" && Array.isArray(ruff.findings)
        ? ruff.findings.length
        : null;
    const banditCount =
      banditStatus === "completed" && Array.isArray(bandit.findings)
        ? bandit.findings.length
        : null;

    const modSummary = params.modernization
      ? {
          candidate_count: Number(params.modernization.candidate_count ?? 0),
          cycle_group_count: Number(params.modernization.cycle_group_count ?? 0),
          stages: params.modernization.stages ?? [],
        }
      : null;

    this.db
      .prepare(
        `INSERT INTO analyses (
          id, repository_name, source_type, engine_mode, python_version,
          python_file_count, node_count, edge_count, cycle_group_count,
          high_priority_count, ruff_status, bandit_status,
          ruff_finding_count, bandit_finding_count, changed_module,
          duration_ms, report_path, modernization_summary_json,
          limitations_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        params.repository_name,
        params.source_type,
        params.engine_mode,
        params.python_version,
        Number(params.report.python_file_count ?? 0),
        Number(gm.node_count ?? 0),
        Number(gm.edge_count ?? 0),
        Number(cyc.cycle_group_count ?? 0),
        highPriorityCount,
        ruffStatus,
        banditStatus,
        ruffCount,
        banditCount,
        params.changed_module,
        Math.max(0, Math.round(params.duration_ms)),
        relPath,
        modSummary ? JSON.stringify(modSummary) : null,
        JSON.stringify(params.limitations),
        createdAt
      );

    const record = this.getAnalysis(id);
    if (!record) {
      throw new Error("Failed to read saved analysis record.");
    }
    return record;
  }

  listAnalyses(limit = 20, offset = 0, search = ""): {
    items: AnalysisSummary[];
    total: number;
  } {
    const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 100));
    const safeOffset = Math.max(0, Number(offset) || 0);
    const trimmed = search.trim();

    let totalRow: { cnt: number };
    let rows: Array<Record<string, unknown>>;

    if (trimmed) {
      const pattern = `%${trimmed}%`;
      totalRow = this.db
        .prepare("SELECT COUNT(*) AS cnt FROM analyses WHERE repository_name LIKE ?")
        .get(pattern) as { cnt: number };
      rows = this.db
        .prepare(
          `SELECT id, repository_name, source_type, engine_mode, python_version,
                  python_file_count, node_count, edge_count, cycle_group_count,
                  high_priority_count, ruff_status, bandit_status,
                  ruff_finding_count, bandit_finding_count, changed_module,
                  duration_ms, report_path, limitations_json, created_at
           FROM analyses
           WHERE repository_name LIKE ?
           ORDER BY created_at DESC
           LIMIT ? OFFSET ?`
        )
        .all(pattern, safeLimit, safeOffset) as Array<Record<string, unknown>>;
    } else {
      totalRow = this.db
        .prepare("SELECT COUNT(*) AS cnt FROM analyses")
        .get() as { cnt: number };
      rows = this.db
        .prepare(
          `SELECT id, repository_name, source_type, engine_mode, python_version,
                  python_file_count, node_count, edge_count, cycle_group_count,
                  high_priority_count, ruff_status, bandit_status,
                  ruff_finding_count, bandit_finding_count, changed_module,
                  duration_ms, report_path, limitations_json, created_at
           FROM analyses
           ORDER BY created_at DESC
           LIMIT ? OFFSET ?`
        )
        .all(safeLimit, safeOffset) as Array<Record<string, unknown>>;
    }

    return {
      items: rows.map((row) => this.rowToSummary(row)),
      total: Number(totalRow.cnt),
    };
  }

  getAnalysis(analysisId: string): AnalysisRecord | null {
    if (!UUID_REGEX.test(analysisId)) {
      return null;
    }
    const row = this.db
      .prepare("SELECT * FROM analyses WHERE id = ?")
      .get(analysisId) as Record<string, unknown> | undefined;
    if (!row) {
      return null;
    }
    const reportFile = this.safeReportFile(analysisId);
    if (!fs.existsSync(reportFile)) {
      throw new Error("Stored JSON report file is missing.");
    }
    const report = JSON.parse(fs.readFileSync(reportFile, "utf-8")) as Record<
      string,
      unknown
    >;
    const summary = this.rowToSummary(row);
    const modRaw = row.modernization_summary_json as string | null;
    return {
      ...summary,
      modernization_summary: modRaw
        ? (JSON.parse(modRaw) as Record<string, unknown>)
        : null,
      report,
    };
  }

  deleteAnalysis(analysisId: string): boolean {
    if (!UUID_REGEX.test(analysisId)) {
      return false;
    }
    const result = this.db
      .prepare("DELETE FROM analyses WHERE id = ?")
      .run(analysisId);
    if (Number(result.changes) === 0) {
      return false;
    }
    const reportFile = this.safeReportFile(analysisId);
    if (fs.existsSync(reportFile)) {
      fs.unlinkSync(reportFile);
    }
    return true;
  }

  saveCommitReview(params: {
    analysis_id: string | null;
    repository_name: string;
    commit_hash: string;
    review_status: "confirmed" | "rejected" | "uncertain";
    notes: string | null;
  }): ManualCommitReview {
    const id = crypto.randomUUID();
    const reviewedAt = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO manual_commit_reviews (
          id, analysis_id, repository_name, commit_hash,
          review_status, label_source, notes, reviewed_at
        ) VALUES (?, ?, ?, ?, ?, 'manual_reviewer', ?, ?)`
      )
      .run(
        id,
        params.analysis_id,
        params.repository_name,
        params.commit_hash,
        params.review_status,
        params.notes,
        reviewedAt
      );
    return {
      id,
      analysis_id: params.analysis_id,
      repository_name: params.repository_name,
      commit_hash: params.commit_hash,
      review_status: params.review_status,
      label_source: "manual_reviewer",
      notes: params.notes,
      reviewed_at: reviewedAt,
    };
  }

  close(): void {
    this.db.close();
  }

  private rowToSummary(row: Record<string, unknown>): AnalysisSummary {
    return {
      id: String(row.id),
      repository_name: String(row.repository_name),
      source_type: row.source_type as AnalysisSummary["source_type"],
      engine_mode: row.engine_mode as AnalysisSummary["engine_mode"],
      python_version: String(row.python_version),
      python_file_count: Number(row.python_file_count),
      node_count: Number(row.node_count),
      edge_count: Number(row.edge_count),
      cycle_group_count: Number(row.cycle_group_count),
      high_priority_count: Number(row.high_priority_count),
      ruff_status: String(row.ruff_status),
      bandit_status: String(row.bandit_status),
      ruff_finding_count:
        row.ruff_finding_count === null ? null : Number(row.ruff_finding_count),
      bandit_finding_count:
        row.bandit_finding_count === null
          ? null
          : Number(row.bandit_finding_count),
      changed_module:
        row.changed_module === null ? null : String(row.changed_module),
      duration_ms: Number(row.duration_ms),
      report_path: String(row.report_path),
      limitations: JSON.parse(String(row.limitations_json)) as string[],
      created_at: String(row.created_at),
    };
  }
}
