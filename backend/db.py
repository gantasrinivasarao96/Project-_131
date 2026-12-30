"""SQLite persistence module for Project 131 FastAPI backend.

Stores analysis metadata and file references to immutable JSON reports.
Never stores uploaded repository archives or source code in SQLite.
"""

import json
import os
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

APP_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB_DIR = Path(
    os.environ.get("PROJECT131_DATA_DIR", str(APP_ROOT / "database"))
).resolve()
SCHEMA_PATH = APP_ROOT / "database" / "schema.sql"


class HistoryStore:
    def __init__(self, data_dir: Path = DEFAULT_DB_DIR) -> None:
        self.data_dir = Path(data_dir).resolve()
        self.reports_dir = self.data_dir / "reports"
        self.db_path = self.data_dir / "project131_history.db"
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.reports_dir.mkdir(parents=True, exist_ok=True)
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    def _init_db(self) -> None:
        schema_sql = SCHEMA_PATH.read_text(encoding="utf-8")
        with self._connect() as conn:
            conn.executescript(schema_sql)
            conn.execute(
                "INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)",
                (1, datetime.now(timezone.utc).isoformat()),
            )
            conn.commit()

    def _safe_report_path(self, report_id: str) -> Path:
        # Strict UUID filename confinement inside reports_dir
        parsed = uuid.UUID(report_id)
        candidate = (self.reports_dir / f"{parsed}.json").resolve()
        if candidate.parent != self.reports_dir:
            raise ValueError("Invalid report path")
        return candidate

    def save_analysis(
        self,
        *,
        repository_name: str,
        source_type: str,
        engine_mode: str,
        python_version: str,
        changed_module: str | None,
        duration_ms: int,
        report: dict[str, Any],
        modernization: dict[str, Any] | None,
        limitations: list[str],
    ) -> dict[str, Any]:
        analysis_id = str(uuid.uuid4())
        created_at = datetime.now(timezone.utc).isoformat()
        report_file = self._safe_report_path(analysis_id)
        report_file.write_text(
            json.dumps(report, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        rel_report_path = f"reports/{analysis_id}.json"

        graph_metrics = report.get("graph_metrics", {})
        cycles = report.get("dependency_cycles", {})
        risk_results = report.get("risk_baseline", {}).get("results", [])
        high_priority_count = sum(
            1 for item in risk_results if item.get("review_priority") == "high"
        )
        ruff = report.get("static_analysis", {}).get("ruff", {})
        bandit = report.get("static_analysis", {}).get("bandit", {})
        ruff_status = str(ruff.get("status", "unavailable"))
        bandit_status = str(bandit.get("status", "unavailable"))
        ruff_count = (
            len(ruff.get("findings", [])) if ruff_status == "completed" else None
        )
        bandit_count = (
            len(bandit.get("findings", [])) if bandit_status == "completed" else None
        )
        mod_summary = (
            {
                "candidate_count": modernization.get("candidate_count", 0),
                "cycle_group_count": modernization.get("cycle_group_count", 0),
                "stages": modernization.get("stages", []),
            }
            if modernization
            else None
        )

        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO analyses (
                    id, repository_name, source_type, engine_mode, python_version,
                    python_file_count, node_count, edge_count, cycle_group_count,
                    high_priority_count, ruff_status, bandit_status,
                    ruff_finding_count, bandit_finding_count, changed_module,
                    duration_ms, report_path, modernization_summary_json,
                    limitations_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    analysis_id,
                    repository_name,
                    source_type,
                    engine_mode,
                    python_version,
                    int(report.get("python_file_count", 0)),
                    int(graph_metrics.get("node_count", 0)),
                    int(graph_metrics.get("edge_count", 0)),
                    int(cycles.get("cycle_group_count", 0)),
                    high_priority_count,
                    ruff_status,
                    bandit_status,
                    ruff_count,
                    bandit_count,
                    changed_module,
                    int(duration_ms),
                    rel_report_path,
                    json.dumps(mod_summary) if mod_summary is not None else None,
                    json.dumps(limitations),
                    created_at,
                ),
            )
            conn.commit()

        return self.get_analysis(analysis_id)  # type: ignore[return-value]

    def list_analyses(
        self, limit: int = 20, offset: int = 0, search: str = ""
    ) -> dict[str, Any]:
        safe_limit = max(1, min(limit, 100))
        safe_offset = max(0, offset)
        pattern = f"%{search.strip()}%"
        with self._connect() as conn:
            if search.strip():
                total = conn.execute(
                    "SELECT COUNT(*) FROM analyses WHERE repository_name LIKE ?",
                    (pattern,),
                ).fetchone()[0]
                rows = conn.execute(
                    """
                    SELECT id, repository_name, source_type, engine_mode, python_version,
                           python_file_count, node_count, edge_count, cycle_group_count,
                           high_priority_count, ruff_status, bandit_status,
                           ruff_finding_count, bandit_finding_count, changed_module,
                           duration_ms, report_path, limitations_json, created_at
                    FROM analyses
                    WHERE repository_name LIKE ?
                    ORDER BY created_at DESC
                    LIMIT ? OFFSET ?
                    """,
                    (pattern, safe_limit, safe_offset),
                ).fetchall()
            else:
                total = conn.execute("SELECT COUNT(*) FROM analyses").fetchone()[0]
                rows = conn.execute(
                    """
                    SELECT id, repository_name, source_type, engine_mode, python_version,
                           python_file_count, node_count, edge_count, cycle_group_count,
                           high_priority_count, ruff_status, bandit_status,
                           ruff_finding_count, bandit_finding_count, changed_module,
                           duration_ms, report_path, limitations_json, created_at
                    FROM analyses
                    ORDER BY created_at DESC
                    LIMIT ? OFFSET ?
                    """,
                    (safe_limit, safe_offset),
                ).fetchall()

        items = [self._row_to_summary(row) for row in rows]
        return {"items": items, "total": int(total)}

    def get_analysis(self, analysis_id: str) -> dict[str, Any] | None:
        try:
            report_file = self._safe_report_path(analysis_id)
        except ValueError:
            return None
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM analyses WHERE id = ?", (analysis_id,)
            ).fetchone()
        if row is None:
            return None
        if not report_file.is_file():
            raise FileNotFoundError("Stored JSON report file is missing.")
        report = json.loads(report_file.read_text(encoding="utf-8"))
        summary = self._row_to_summary(row)
        mod_raw = row["modernization_summary_json"]
        summary["modernization_summary"] = json.loads(mod_raw) if mod_raw else None
        summary["report"] = report
        return summary

    def delete_analysis(self, analysis_id: str) -> bool:
        try:
            report_file = self._safe_report_path(analysis_id)
        except ValueError:
            return False
        with self._connect() as conn:
            cursor = conn.execute("DELETE FROM analyses WHERE id = ?", (analysis_id,))
            conn.commit()
        if cursor.rowcount == 0:
            return False
        if report_file.is_file():
            report_file.unlink()
        return True

    def save_commit_review(
        self,
        *,
        analysis_id: str | None,
        repository_name: str,
        commit_hash: str,
        review_status: str,
        notes: str | None,
    ) -> dict[str, Any]:
        review_id = str(uuid.uuid4())
        reviewed_at = datetime.now(timezone.utc).isoformat()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO manual_commit_reviews (
                    id, analysis_id, repository_name, commit_hash,
                    review_status, label_source, notes, reviewed_at
                ) VALUES (?, ?, ?, ?, ?, 'manual_reviewer', ?, ?)
                """,
                (
                    review_id,
                    analysis_id,
                    repository_name,
                    commit_hash,
                    review_status,
                    notes,
                    reviewed_at,
                ),
            )
            conn.commit()
        return {
            "id": review_id,
            "analysis_id": analysis_id,
            "repository_name": repository_name,
            "commit_hash": commit_hash,
            "review_status": review_status,
            "label_source": "manual_reviewer",
            "notes": notes,
            "reviewed_at": reviewed_at,
        }

    @staticmethod
    def _row_to_summary(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": row["id"],
            "repository_name": row["repository_name"],
            "source_type": row["source_type"],
            "engine_mode": row["engine_mode"],
            "python_version": row["python_version"],
            "python_file_count": row["python_file_count"],
            "node_count": row["node_count"],
            "edge_count": row["edge_count"],
            "cycle_group_count": row["cycle_group_count"],
            "high_priority_count": row["high_priority_count"],
            "ruff_status": row["ruff_status"],
            "bandit_status": row["bandit_status"],
            "ruff_finding_count": row["ruff_finding_count"],
            "bandit_finding_count": row["bandit_finding_count"],
            "changed_module": row["changed_module"],
            "duration_ms": row["duration_ms"],
            "report_path": row["report_path"],
            "limitations": json.loads(row["limitations_json"]),
            "created_at": row["created_at"],
        }
