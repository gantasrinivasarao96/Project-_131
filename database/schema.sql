-- Project 131 Analysis History Schema (SQLite)
-- Stores analysis metadata and report file references only.
-- Never stores uploaded repository archives or source code contents.

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS analyses (
  id TEXT PRIMARY KEY,
  repository_name TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('zip', 'sample', 'local_git')),
  engine_mode TEXT NOT NULL CHECK (engine_mode IN ('local_python', 'remote_fastapi')),
  python_version TEXT NOT NULL,
  python_file_count INTEGER NOT NULL,
  node_count INTEGER NOT NULL,
  edge_count INTEGER NOT NULL,
  cycle_group_count INTEGER NOT NULL,
  high_priority_count INTEGER NOT NULL,
  ruff_status TEXT NOT NULL,
  bandit_status TEXT NOT NULL,
  ruff_finding_count INTEGER,
  bandit_finding_count INTEGER,
  changed_module TEXT,
  duration_ms INTEGER NOT NULL,
  report_path TEXT NOT NULL,
  modernization_summary_json TEXT,
  limitations_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_analyses_created_at
  ON analyses (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_analyses_repo_name
  ON analyses (repository_name);

CREATE TABLE IF NOT EXISTS manual_commit_reviews (
  id TEXT PRIMARY KEY,
  analysis_id TEXT,
  repository_name TEXT NOT NULL,
  commit_hash TEXT NOT NULL,
  review_status TEXT NOT NULL CHECK (review_status IN ('confirmed', 'rejected', 'uncertain')),
  label_source TEXT NOT NULL DEFAULT 'manual_reviewer',
  notes TEXT,
  reviewed_at TEXT NOT NULL,
  FOREIGN KEY (analysis_id) REFERENCES analyses (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_reviews_repo_commit
  ON manual_commit_reviews (repository_name, commit_hash);
