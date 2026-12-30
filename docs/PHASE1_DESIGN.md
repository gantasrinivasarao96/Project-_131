# Phase 1 — Complete Application Design

**Project Title:** Automated Code Review and Defect Prediction via Graph-based Dependency Analysis for Refactoring, Applied to Enterprise Legacy System Modernization  
**Domain:** Software Engineering & DevOps  
**Status:** Design Complete — Awaiting User Approval Before Phase 2 Implementation  
**Protected Baseline:** `https://github.com/gantasrinivasarao96/project131` (HEAD `3830d7f`, branch `main`) — **UNTOUCHED**

---

## 0. Status Legend Used Throughout This Design

Every capability in the application is tagged honestly with one of four statuses:

- **[Existing]** — Already implemented in the protected Project 131 engine (`3830d7f`).
- **[New]** — Planned new component (API wrapper, UI view, SQLite persistence, modernization planner, HTML/JSON report export, Docker packaging).
- **[Optional]** — Works only when an optional tool or key is configured (Ruff, Bandit, Git history, Gemini explanations). Core analysis runs without these.
- **[Future Research]** — Out of scope for initial integration (e.g., trained supervised ML defect models, multi-language AST parsers, automated refactoring edits). Never presented as completed.

---

## 1. Complete Proposed System Architecture

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                      React 19 + TypeScript + Tailwind UI                   │
│  13 Views · Interactive Graph Explorer · Findings · Reports · Settings     │
│  Consumes strictly typed Project131Report contract (no mock/fake metrics)  │
└───────────────────────────────────┬────────────────────────────────────────┘
                                    │ HTTP JSON / Multipart ZIP
                                    ▼
┌────────────────────────────────────────────────────────────────────────────┐
│           API Gateway / Backend Abstraction (Two Supported Modes)          │
│                                                                            │
│  MODE A — Development (Google AI Studio / Local Node.js):                  │
│    server.ts (Express)                                                     │
│      ├── Checks /usr/bin/python3 availability & version                    │
│      ├── Invokes controlled Python bridge → preserved Project 131 copy     │
│      ├── Reports Ruff/Bandit honestly as "unavailable" when missing        │
│      ├── Persists analysis runs in SQLite (backend/data/project131.db)     │
│      └── Optional server-side POST /api/explain (Gemini API key secret)    │
│                                                                            │
│  MODE B — Production (Dockerized Python Service via PYTHON_API_URL):       │
│    server.ts (Express) proxies /api/* ──────► FastAPI + Uvicorn (Docker)   │
│                                                 ├── Python 3.12            │
│                                                 ├── Ruff & Bandit installed│
│                                                 ├── Preserved P131 engine  │
│                                                 ├── Extensions (moderniz.) │
│                                                 └── SQLite (swappable ORM) │
└───────────────────────────────────┬────────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────────┐
│            Protected Project 131 Analysis Engine (Read-Only Copy)          │
│  zip_ingestion · dependency_extractor · graph_builder · graph_metrics      │
│  dependency_cycles · change_impact · code_metrics · static_analysis        │
│  git_history · risk_analysis · risk_baseline · recommendation_engine       │
│  historical_defects · defect_validation · prefix_features · json_report    │
└────────────────────────────────────────────────────────────────────────────┘
```

**Core Principle:** Zero duplication of Project 131's Python analysis logic in JavaScript/TypeScript. The Express server (`server.ts`) acts strictly as upload gatekeeper, mode router, optional Gemini proxy, and SQLite/static host when running standalone in development.

---

## 2. Frontend Architecture

- **Stack:** React 19, TypeScript, Vite 8, Tailwind CSS v4, `lucide-react` (existing workspace stack; no extra UI framework required unless graph canvas library is approved in Phase 2 — e.g., pure interactive SVG/pan-zoom or lightweight force layout).
- **State Architecture:**
  - `AnalysisContext`: active `analysisId`, full `Project131Report`, active `HealthStatus` (engine mode, Python version, Ruff/Bandit availability, Gemini availability), loading/error states.
  - Client-side navigation via clean hash/history state (or lightweight router) supporting all 13 pages with persistent left rail (collapsible on mobile).
- **Data Honesty Rules:**
  - Empty state shown until a user uploads a real `.zip` or clicks **Analyze Built-in Sample (`demo_project`)** — which actually invokes the real Python engine on `data/sample/demo_project`.
  - Zero fabricated metrics, zero hardcoded finding arrays, zero fake charts.
  - Explicit badge on Risk page: **Review Priority Heuristic (0–4) — Not a Defect Probability**.
  - Explicit badge on Historical Defects page: **Keyword Candidates Only — Not Verified Defect Labels**.
  - Explicit banner when Ruff or Bandit status is `"unavailable"` or `"not_applicable"`.
  - Explicit notice when Git history is `"unavailable"` (e.g., ZIP upload has no `.git/`).
- **Visual System (Phase 2 preview):**
  - High-clarity engineering workspace aesthetic: dark slate/ink typography or crisp light developer-console palette (crisp white/cool-gray surfaces, slate borders, single restrained indigo/blue primary accent, semantic amber/crimson/emerald severity tokens only for real findings).
  - Monospace (`ui-monospace`/`JetBrains Mono`) for file paths, module names, commit hashes, scores, and JSON output; tabular numerals for all metric columns.

---

## 3. Backend Architecture

### 3.1 Development Mode (AI Studio / Local `server.ts`)
- Express server running on port `3000` with Vite middleware in dev (`"dev": "tsx server.ts"`).
- On boot and on `GET /api/health`, runs a safe non-shell check (`execFile` with `["--version"]`) on `python3` plus checks `ruff`/`bandit` via `shutil.which` and checks whether `PYTHON_API_URL` is configured.
- When `PYTHON_API_URL` is unset, invokes a thin Python runner script (`backend/cli_bridge.py`) via `child_process.execFile` (never `exec` / shell interpolation) with strict arguments, JSON over stdout, 120s timeout, and `PYTHONDONTWRITEBYTECODE=1`.
- Persists completed reports in SQLite (`data/project131_history.db`, gitignored) via a clean `HistoryRepository` interface so SQLite can later be swapped for PostgreSQL without touching analysis or UI code.
- Serves optional `POST /api/explain` calling `@google/genai` server-side using `process.env.GEMINI_API_KEY`. Returns `503 { status: "unavailable" }` cleanly if key is absent.

### 3.2 Production Mode (`backend/` — FastAPI + Docker)
- Python `3.12-slim` Docker image with `git`, `ruff`, `bandit`, `fastapi`, `uvicorn`, `python-multipart`.
- Imports the preserved Project 131 engine via `PYTHONPATH` (original engine mounted or copied read-only into `/app/project131_engine/`).
- Never executes uploaded repository code (AST parsing + subprocess `ruff`/`bandit`/`git` only).
- Enforces upload size limit, temp-workspace cleanup in `try/finally`, concurrency semaphore (default 2 parallel analyses), structured JSON logging, and CORS restricted to configured `ALLOWED_ORIGINS`.
- Health check endpoint returns exact runtime versions and tool availability.

### 3.3 Runtime Parity Check
Both `backend/cli_bridge.py` (Dev Mode A) and `backend/app.py` (Prod Mode B) call the **exact same** Project 131 functions and return the **exact same** response envelope `{ analysis_id, engine_mode, metadata, report }`.

---

## 4. Existing-Engine Integration Design

| Existing P131 Function | Source File | Integration Point | Status |
|---|---|---|---|
| `extract_source_zip()` | `src/ingestion/zip_ingestion.py` | Safe `.zip` extraction with 5,000 files / 100 MB cap | [Existing] |
| `_find_python_project()` | `src/main.py` | Locate repo root inside extracted ZIP | [Existing] (Patch 3 proposed) |
| `analyze_repository()` | `src/analysis/repository_analyzer.py` | Primary analysis entry point | [Existing] (Patch 3 proposed) |
| `analyze_change_impact()` | `src/analysis/change_impact.py` | Re-run interactively on stored graph without re-uploading | [Existing] |
| `build_dependency_graph()` | `src/graph/graph_builder.py` | Called internally by `analyze_repository()` | [Existing] (Patch 1 proposed) |
| `detect_dependency_cycles()` | `src/analysis/dependency_cycles.py` | Tarjan SCC cycle results | [Existing] |
| `calculate_graph_metrics()` | `src/analysis/graph_metrics.py` | In/out degree + isolated nodes | [Existing] |
| `calculate_code_metrics()` | `src/analysis/code_metrics.py` | Per-file LOC/func/class/import | [Existing] |
| `run_static_analysis()` | `src/analysis/static_analysis.py` | Ruff & Bandit JSON findings | [Existing] + [Optional] tools |
| `analyze_git_history()` | `src/analysis/git_history.py` | Pairwise commit co-changes (Git repos only) | [Existing] |
| `calculate_structural_risk()` | `src/analysis/risk_analysis.py` | Structural indicators | [Existing] |
| `calculate_risk_baseline()` | `src/prediction/risk_baseline.py` | Transparent 0–4 review-priority score | [Existing] |
| `generate_refactoring_recommendations()` | `src/refactoring/recommendation_engine.py` | Evidence-based review recommendations | [Existing] |
| `extract_historical_commits()` | `src/prediction/historical_defects.py` | Newly exposed via `/api/analyze/history` | [Existing, newly wired] |
| `inspect_commit()` | `src/prediction/defect_validation.py` | Newly exposed via `/api/analyze/commit` + manual label persistence | [Existing, newly wired] |
| `extract_prefix_features()` | `src/prediction/prefix_features.py` | Newly exposed via `/api/analyze/prefix-features` | [Existing, Patch 2 proposed] |
| `save_json_report()` | `src/reporting/json_report.py` | Export downloadable compatible JSON report | [Existing] |
| `build_modernization_insights()` | `backend/extensions/modernization.py` | Derives hotspot tiers, cycle clusters & staged roadmap from existing report | [New] |

**Protected Copy Strategy:**
- Original GitHub repository `gantasrinivasarao96/project131` remains untouched.
- Development copy lives in a separate location (outside the original repo and outside `src/` of the React app), e.g., `project131_dev/` on a separate branch, so React's `src/main.tsx` and Python's `src/main.py` never collide.

---

## 5. API Endpoint Specifications

All endpoints share prefix `/api` and return JSON errors `{ "error": { "code": string, "message": string, "details"?: unknown } }`.

| Method | Endpoint | Purpose | Request | Response |
|---|---|---|---|---|
| `GET` | `/api/health` | Runtime diagnostics | — | `{ status, mode: "local_python" \| "remote_fastapi", python_version, ruff_available, bandit_available, git_available, gemini_available, engine_path, active_patches_applied: string[] }` |
| `POST` | `/api/analyze/zip` | Upload & analyze real `.zip` repo | `multipart/form-data`: `file` (.zip), `changed_module?` | `201 AnalysisRecord` |
| `POST` | `/api/analyze/sample` | Run real P131 engine on `data/sample/demo_project` | `{ changed_module?: string }` | `201 AnalysisRecord` |
| `POST` | `/api/analyze/local-path` | Analyze a server-allowlisted local Git repo (disabled by default in prod) | `{ path, changed_module?, fixing_commit? }` | `201 AnalysisRecord` |
| `POST` | `/api/analyses/{id}/impact` | Recompute reverse-dependency change impact on stored graph | `{ changed_module: string }` | `200 ChangeImpactResult` |
| `POST` | `/api/analyses/{id}/modernization` | Generate/refresh staged modernization plan from report | — | `200 ModernizationPlan` |
| `POST` | `/api/analyze/history` | Run `extract_historical_commits()` on allowlisted Git repo | `{ path, max_commits?: number }` | `200 HistoricalCommitsResult` |
| `POST` | `/api/analyze/commit` | Run `inspect_commit()` for manual review evidence | `{ path, commit_hash, review_status? }` | `200 CommitInspectionResult` |
| `POST` | `/api/analyses/{id}/commit-reviews` | Persist manual reviewer label (`confirmed` / `rejected` / `uncertain`) | `{ commit_hash, review_status, notes? }` | `201 ManualReviewRecord` |
| `POST` | `/api/analyze/prefix-features` | Run `extract_prefix_features()` on allowlisted Git repo | `{ path, fixing_commit }` | `200 PrefixFeaturesResult` |
| `GET` | `/api/analyses` | List historical analysis runs (paginated) | `?limit=20&offset=0&search=` | `200 { items: AnalysisSummary[], total: number }` |
| `GET` | `/api/analyses/{id}` | Retrieve full stored `AnalysisRecord` | — | `200 AnalysisRecord` |
| `DELETE` | `/api/analyses/{id}` | Delete a stored analysis run from history | — | `204 No Content` |
| `GET` | `/api/analyses/{id}/report.json` | Download original-compatible Project 131 JSON report | — | `application/json` attachment |
| `GET` | `/api/analyses/{id}/report.html` | Download standalone printable HTML report | — | `text/html` attachment |
| `POST` | `/api/explain` | **[Optional]** Gemini explanation grounded in actual finding JSON | `{ analysis_id, topic, payload }` | `200 { explanation, disclaimer }` or `503` |
| `GET` | `/api/settings` | Non-secret effective runtime configuration | — | `200 RuntimeSettings` |
| `PUT` | `/api/settings` | Update non-secret preferences (e.g., external `PYTHON_API_URL` allowlist check, upload limit) | `Partial<RuntimeSettings>` | `200 RuntimeSettings` |

*Note on `POST /api/analyze/local-path`:* Strictly gated by `ALLOW_LOCAL_PATHS=true` and an explicit directory allowlist (`ALLOWED_REPO_ROOTS`) in `.env` — never allows arbitrary filesystem browsing.

---

## 6. Exact JSON-to-TypeScript Mapping

Target file in Phase 2: `src/types/project131.ts`. Maps 1:1 to `analyze_repository()`, `extract_historical_commits()`, and `inspect_commit()`:

```ts
export interface DependencyEdge {
  source: string;
  target: string;
}

export interface DependencyGraph {
  nodes: string[];
  edges: DependencyEdge[];
}

export interface CochangePair {
  file_a: string;
  file_b: string;
  cochange_count: number;
}

export type GitHistoryResult =
  | {
      status: "completed";
      method: "git_commit_pairwise_cochange";
      repository: string;
      commit_count: number;
      max_commits: number;
      min_cochange_count: number;
      cochange_pair_count: number;
      cochange_pairs: CochangePair[];
      interpretation: string;
    }
  | {
      status: "unavailable";
      reason: string;
    };

export interface ChangeImpactResult {
  method: "reverse_dependency_traversal";
  changed_module: string;
  direct_dependents: string[];
  transitive_dependents: string[];
  impacted_modules: string[];
  impact_count: number;
  interpretation: string;
}

export interface DependencyCycleGroup {
  modules: string[];
  size: number;
  type: "self_loop" | "circular_dependency_group";
}

export interface DependencyCyclesResult {
  method: "tarjan_strongly_connected_components";
  cycle_group_count: number;
  cycles: DependencyCycleGroup[];
  interpretation: string;
}

export interface GraphMetrics {
  node_count: number;
  edge_count: number;
  in_degree: Record<string, number>;
  out_degree: Record<string, number>;
  isolated_nodes: string[];
}

export interface FileCodeMetrics {
  file: string;
  lines_of_code: number;
  function_count: number;
  class_count: number;
  import_count: number;
}

export interface ParseErrorItem {
  file: string;
  error: string;
}

export type ToolStatus = "completed" | "unavailable" | "not_applicable" | "timeout" | "error";

export interface RuffFinding {
  code?: string;
  message?: string;
  filename?: string;
  location?: { row: number; column: number };
  end_location?: { row: number; column: number };
  url?: string;
  fix?: unknown;
  [key: string]: unknown;
}

export interface BanditFinding {
  code?: string;
  filename?: string;
  issue_confidence?: string;
  issue_severity?: string;
  issue_text?: string;
  line_number?: number;
  test_id?: string;
  test_name?: string;
  more_info?: string;
  [key: string]: unknown;
}

export interface StaticToolResult<TFinding> {
  status: ToolStatus;
  exit_code?: number;
  findings: TFinding[];
  summary?: Record<string, unknown>;
  error?: string;
}

export interface StaticAnalysisResult {
  ruff: StaticToolResult<RuffFinding>;
  bandit: StaticToolResult<BanditFinding>;
}

export interface StructuralRiskIndicator {
  type: "high_in_degree" | "high_out_degree" | "large_source_file" | string;
  description: string;
}

export interface StructuralRiskFinding {
  file: string;
  in_degree: number;
  out_degree: number;
  lines_of_code: number;
  indicators: StructuralRiskIndicator[];
}

export interface StructuralRiskResult {
  method: "rule_based_structural_indicators";
  thresholds: {
    high_in_degree: number;
    high_out_degree: number;
    large_source_file_lines: number;
  };
  finding_count: number;
  findings: StructuralRiskFinding[];
  interpretation: string;
}

export interface RiskEvidenceItem {
  type: string;
  description: string;
}

export interface RiskBaselineModule {
  file: string;
  review_score: number;
  maximum_score: number; // 4 in current engine
  review_priority: "low" | "medium" | "high";
  evidence: RiskEvidenceItem[];
}

export interface RiskBaselineResult {
  method: "transparent_rule_based_review_baseline";
  label: "review_priority_not_defect_probability";
  module_count: number;
  results: RiskBaselineModule[];
  interpretation: string;
}

export interface RefactoringRecommendation {
  file: string;
  type: "high_fan_in" | "high_fan_out" | "large_source_file" | string;
  priority: "low" | "medium" | "high";
  evidence: Record<string, number | string>;
  reason: string;
  recommendation: string;
}

export interface RefactoringRecommendationsResult {
  method: "rule_based_refactoring_recommendations";
  recommendation_count: number;
  recommendations: RefactoringRecommendation[];
  interpretation: string;
}

export interface PrefixFileFeature {
  file: string;
  change_status: string;
  prior_change_count: number;
  code_metrics: FileCodeMetrics;
  in_degree: number;
  out_degree: number;
  is_isolated: boolean;
}

export interface PrefixFeaturesResult {
  method: "pre_fix_parent_snapshot";
  repository: string;
  fixing_commit: string;
  parent_commit: string;
  changed_python_file_count: number;
  feature_file_count: number;
  new_file_count: number;
  new_files_without_pre_fix_metrics: string[];
  parse_error_count: number;
  parse_errors: string[];
  unavailable_files: string[];
  graph_metrics: { node_count: number; edge_count: number };
  file_features: PrefixFileFeature[];
  interpretation: string;
}

export interface Project131Report {
  repository: string;
  python_file_count: number;
  dependency_graph: DependencyGraph;
  git_history: GitHistoryResult;
  change_impact: ChangeImpactResult | null;
  dependency_cycles: DependencyCyclesResult;
  graph_metrics: GraphMetrics;
  code_metrics: FileCodeMetrics[];
  parse_errors: ParseErrorItem[];
  static_analysis: StaticAnalysisResult;
  structural_risk: StructuralRiskResult;
  risk_baseline: RiskBaselineResult;
  refactoring_recommendations: RefactoringRecommendationsResult;
  prefix_features: PrefixFeaturesResult | null;
}

export interface AnalysisRecord {
  id: string;
  repository_name: string;
  source_type: "zip" | "sample" | "local_git";
  engine_mode: "local_python" | "remote_fastapi";
  python_version: string;
  ruff_status: ToolStatus;
  bandit_status: ToolStatus;
  created_at: string; // ISO-8601
  duration_ms: number;
  changed_module: string | null;
  report: Project131Report;
  limitations: string[];
}
```

---

## 7. Complete Dashboard Page Structure (13 Pages)

| # | Page / Route | Core Data Source | Status Tag | Notes |
|---|---|---|---|---|
| 1 | **Overview Dashboard** (`/`) | `AnalysisRecord` summary + SQLite recent runs | [Existing data] / [New UI] | KPI row (files, nodes, edges, cycle groups, high-priority modules, Ruff/Bandit status), recent runs, honest disclosures bar. |
| 2 | **Repository Upload** (`/upload`) | `POST /api/analyze/zip`, `/sample`, `/local-path` | [Existing engine] / [New UI] | Drag-and-drop `.zip` upload with size/file limits, optional `changed_module`, one-click real sample run, live progress steps. |
| 3 | **Analysis & Code Metrics** (`/metrics`) | `code_metrics`, `parse_errors`, `graph_metrics` | [Existing] | Sortable/searchable table (LOC, functions, classes, imports, in/out degree, isolated flag) + parse-error inspector. |
| 4 | **Dependency Graph Explorer** (`/graph`) | `dependency_graph`, `dependency_cycles`, `graph_metrics` | [Existing] / [New viz] | Interactive zoomable/pannable graph, node detail drawer, highlight cycle groups (Tarjan SCC), isolate nodes, filter by degree/folder. |
| 5 | **Static Analysis (Code Quality)** (`/quality`) | `static_analysis.ruff` | [Existing] + [Optional tool] | File/rule filters, line numbers, Ruff finding table. Clearly shows `"unavailable"` notice if Ruff is absent — never fakes findings. |
| 6 | **Security Analysis** (`/security`) | `static_analysis.bandit` | [Existing] + [Optional tool] | Severity & confidence filters, Bandit test ID/line/snippet. Explicit disclaimer: *a clean scan does not prove absence of vulnerabilities*. |
| 7 | **Review-Risk Assessment** (`/risk`) | `risk_baseline`, `structural_risk` | [Existing] | Stacked 0–4 score bars with exact evidence tags. Explicit banner: **Heuristic Review Priority — NOT Defect Probability or ML Prediction**. |
| 8 | **Change-Impact Explorer** (`/impact`) | `POST /api/analyses/{id}/impact` | [Existing] | Dropdown selecting any node in the graph; visualizes target module, direct dependents, and transitive dependents on subgraph + table. |
| 9 | **Refactoring Recommendations** (`/refactoring`) | `refactoring_recommendations` | [Existing] | Priority/type filters, numeric evidence, rationale, safe manual guidance (never auto-edits user code). Optional Gemini explanation drawer. |
| 10 | **Historical Defect & Pre-Fix Analysis** (`/history-defects`) | `historical_defects`, `defect_validation`, `prefix_features` | [Existing, newly wired] + [Future Research: ML] | Commit candidate list (labeled `needs_review` / `unlabeled`), manual commit inspection + patch viewer, reviewer label recording (`confirmed`/`rejected`/`uncertain`), leakage-safe parent-snapshot feature view. |
| 11 | **Legacy Modernization Insights** (`/modernization`) | `backend/extensions/modernization.py` derived from P131 report | [New] | Clusters tightly coupled/cyclic components, ranks extraction candidates using fan-in/fan-out/LOC/cycles, outputs a 4-stage modernization roadmap. Disclosed as heuristic architectural guidance. |
| 12 | **Reports & Analysis History** (`/reports`) | SQLite `analyses` table + `/report.json` + `/report.html` | [New] (JSON stays compatible) | Search/compare past runs, delete runs, download original-compatible JSON or standalone printable HTML (browser print-to-PDF ready). |
| 13 | **Settings & Engine Diagnostics** (`/settings`) | `/api/health`, `/api/settings` | [New] | Live engine mode indicator (`local_python` vs `remote_fastapi`), Python/Ruff/Bandit/Git/Gemini status, patch status, upload limit display, limitations summary. Never exposes API key values. |

---

## 8. Database Schema for Analysis History (SQLite)

Stored in `data/project131_history.db` (gitignored). Accessed solely via a `HistoryRepository` interface so it can later be replaced with PostgreSQL without modifying analysis or frontend code.

```sql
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
  ruff_finding_count INTEGER,         -- NULL when tool unavailable
  bandit_finding_count INTEGER,       -- NULL when tool unavailable
  changed_module TEXT,
  duration_ms INTEGER NOT NULL,
  report_json TEXT NOT NULL,          -- Exact unmodified Project 131 JSON report
  modernization_json TEXT,            -- Optional derived modernization roadmap
  limitations_json TEXT NOT NULL,     -- Explicit limitations recorded per run
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_analyses_created_at ON analyses (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analyses_repo_name ON analyses (repository_name);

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

CREATE INDEX IF NOT EXISTS idx_reviews_repo_commit ON manual_commit_reviews (repository_name, commit_hash);
```

---

## 9. Security Architecture

- **No Execution of Uploaded Code:** Analysis uses Python `ast.parse`, static analyzers (`ruff`, `bandit`), and `git` read-only commands only. Never imports, executes, or runs `setup.py`/`pytest` on uploaded repos.
- **Safe Archive Extraction:** Reuses Project 131's `extract_source_zip()` (5,000 file cap, 100 MB uncompressed cap, rejects `..`, absolute paths, backslashes, null bytes, symlinks, duplicates, file/dir conflicts, cleans up on error). Express adds HTTP upload cap (`MAX_UPLOAD_MB`, default `25 MB`) and `.zip` MIME/magic-byte check (`PK\x03\x04`).
- **Safe Subprocess Execution:** Uses `execFile` / `subprocess.run([...])` argument arrays only (never shell strings), 120s timeout, stripped environment where appropriate, `PYTHONDONTWRITEBYTECODE=1`.
- **Tarfile Compatibility (Patch 2 proposed):** Prevents `filter="data"` crashes on Python `< 3.11.4` while still blocking symlinks, hard links, devices, and traversal.
- **Path Containment:** `/api/analyze/local-path`, `/api/analyze/history`, `/api/analyze/commit`, and `/api/analyze/prefix-features` validate `realpath` against explicit `ALLOWED_REPO_ROOTS` and are disabled by default unless `ALLOW_LOCAL_PATHS=true`.
- **Secrets Protection:** `GEMINI_API_KEY` stays strictly server-side (`process.env`). Never logged, never returned to frontend, never embedded in downloadable JSON/HTML reports.
- **XSS / Injection Safety:** React escapes all finding strings, filenames, and commit messages; HTML report export escapes all dynamic text server-side; SQLite uses parameterized prepared statements exclusively.
- **API Hardening:** Configurable `ALLOWED_ORIGINS` CORS, rate limiting/concurrency cap on `/api/analyze/*`, automatic temp-dir cleanup in `finally`.

---

## 10. Repository Ingestion and Processing Workflow

```text
1. User uploads .zip (or selects built-in sample / allowlisted local Git repo)
2. Server validates HTTP size limit, extension, and ZIP magic bytes (PK\x03\x04)
3. Server writes upload to unique temp dir (/tmp/p131_job_<uuid>/input.zip)
4. Mode A (local_python): execFile(python3, [cli_bridge.py, input.zip, ...])
   Mode B (remote_fastapi): streams multipart POST to PYTHON_API_URL/api/analyze/zip
5. Project 131 extract_source_zip() validates & extracts safely
6. _find_python_project() locates root (with Patch 3 excluding vendor/build dirs)
7. analyze_repository() executes:
     Git history (if repo root) → Graph → Change Impact → Cycles → Graph Metrics
     → Code Metrics → Ruff/Bandit (if installed) → Structural Risk
     → Refactoring Recommendations → Risk Baseline → Prefix Features (if requested)
8. Extension computes ModernizationPlan (optional, clearly labeled heuristic)
9. Server records exact limitations list (e.g., Ruff unavailable, Git unavailable, Python version)
10. Full AnalysisRecord persisted to SQLite; temp workspace deleted in finally{}
11. Frontend displays real result & allows instant change-impact queries + JSON/HTML export
```

---

## 11. Testing Architecture

- **Preserved Existing Tests (20 files in Project 131):** Kept untouched and used as baseline verification.
- **Proposed Regression Tests (`proposed_patches/test_proposed_patches.py`):** Tests sibling-package collision, excluded-dir filtering, and Python `< 3.11.4` tarfile safety.
- **New Backend API Tests (`backend/tests/`):**
  - Valid ZIP, invalid/corrupt ZIP, ZIP with traversal entry, ZIP with symlinks, empty ZIP, ZIP with no `.py` files, multi-file repo, repo with dependency cycles, repo with syntax errors, repo with unsupported languages (e.g., `.js`/`.java` only), large repo timeout/size enforcement.
  - Missing Git history (ZIP input), valid Git repo co-change & commit inspection, missing Ruff/Bandit graceful `"unavailable"` reporting.
  - JSON report download schema check, HTML escaping/XSS test, SQLite CRUD + persistence across restarts, `/api/health` contract.
- **New Frontend Verification:**
  - TypeScript strict check (`tsc --noEmit`), Vite production build (`npm run build`).
  - Live integration tests against running Express + Python engine (not mocks): upload real ZIP, inspect real graph, re-run change impact, verify `"unavailable"` honesty badges, download JSON/HTML.
- **Evidence Logging:** Every test run records expected result, actual result, pass/fail, and raw output in `docs/TEST_RESULTS.md`.

---

## 12. Deployment Architecture

- **Google AI Studio (Development / Preview):**
  - Runs `server.ts` (Express + Vite build) on port `3000`.
  - Uses Mode A (`local_python`) invoking `/usr/bin/python3` on the preserved Project 131 copy so real dependency/graph/metrics/cycle/impact/risk/refactoring analysis works immediately.
  - Honestly displays Ruff & Bandit as `unavailable` unless `PYTHON_API_URL` points to an external FastAPI backend.
  - Optional Gemini explanations powered by AI Studio `GEMINI_API_KEY` secret.
- **External Production Backend (`backend/Dockerfile`):**
  - Deployable on Cloud Run / Render / Fly.io / VM / Docker Compose.
  - Python `3.12-slim` + `git` + `ruff` + `bandit` + `fastapi` + `uvicorn`.
  - Connects to the frontend via `PYTHON_API_URL` environment variable.
- **Local Full-Stack (`docker-compose.yml`):**
  - Service 1: `backend` (FastAPI + Python 3.12 + Ruff + Bandit + SQLite volume)
  - Service 2: `web` (Node 22 + Express proxy + React static build + `PYTHON_API_URL=http://backend:8000`)

---

## 13. Proposed New Directory and File Structure

```text
/                                   (Google AI Studio Web App — separate from original P131 repo)
├── docs/
│   └── PHASE1_DESIGN.md            (This file)
├── proposed_patches/               (Review-only diffs — NOT applied to original)
│   ├── 0001-fix-graph-builder-relative-imports.patch
│   ├── 0002-fix-prefix-features-python3112-tarfile.patch
│   ├── 0003-fix-excluded-dirs-analyzer-and-cli.patch
│   ├── test_proposed_patches.py
│   └── README.md
├── project131_ref/                 (Planned Phase 2: untouched read-only copy of P131 HEAD 3830d7f)
├── backend/                        (Planned Phase 2+: FastAPI wrapper + CLI bridge + Docker)
│   ├── app.py
│   ├── cli_bridge.py
│   ├── schemas.py
│   ├── db.py                       (SQLite HistoryRepository implementation)
│   ├── extensions/
│   │   ├── modernization.py        (Heuristic modernization clusters & staged roadmap)
│   │   └── html_report.py          (Escaped standalone HTML report exporter)
│   ├── tests/
│   ├── requirements.txt
│   └── Dockerfile
├── docker-compose.yml              (Planned Phase 5+)
├── server.ts                       (Planned Phase 2: Express gateway, upload handler, SQLite, Gemini proxy)
├── server/
│   ├── db.ts                       (SQLite persistence via Node built-in or better-sqlite3)
│   ├── pythonBridge.ts             (Mode A safe execFile bridge + Mode B FastAPI proxy)
│   └── geminiExplainer.ts          (Optional server-side Gemini explanation helper)
└── src/
    ├── types/project131.ts         (Exact TypeScript contract from §6)
    ├── services/api.ts             (Typed client for /api/*)
    ├── context/AnalysisContext.tsx
    ├── components/
    │   ├── Layout.tsx
    │   ├── StatusBadge.tsx
    │   ├── HonestyBanner.tsx
    │   ├── DependencyGraphCanvas.tsx
    │   └── ExplainDrawer.tsx       (Optional Gemini contextual explanation)
    └── pages/                      (13 pages listed in §7)
```

---

## 14. Development Milestones & Dependencies

| Milestone | Scope | Dependency / Gate |
|---|---|---|
| **M1 — Engine Setup & Optional Patch Review** | Copy untouched Project 131 into `project131_ref/` (keep original GitHub untouched). Apply approved patches only in a separate `project131_dev/` copy if approved. | Approval of Phase 1 + patch decisions |
| **M2 — Backend Bridge, FastAPI & SQLite** | Implement `backend/cli_bridge.py`, `backend/app.py`, `backend/Dockerfile`, `backend/extensions/modernization.py`, `backend/extensions/html_report.py`, `server.ts`, SQLite schema. | M1 |
| **M3 — Core Dashboard UI (Pages 1–9, 13)** | Types, API client, Overview, Upload, Metrics, Graph Explorer, Quality, Security, Risk, Impact, Refactoring, Settings. | M2 |
| **M4 — Historical Defects, Modernization & Reports (Pages 10–12)** | Wire `historical_defects`, `defect_validation`, manual reviewer labels, `prefix_features`, modernization roadmap, JSON/HTML downloads. | M3 |
| **M5 — Optional Gemini Explanations** | Server-side `/api/explain` grounded strictly in actual finding payloads; verify full app works with key unset. | M3 |
| **M6 — Comprehensive Testing & Validation** | Run all edge-case ZIP/Git/cycle/syntax/security/API/UI tests and record real evidence in `docs/TEST_RESULTS.md`. | M4–M5 |
| **M7 — Deployment & Final Academic Docs** | `docker-compose.yml`, deployment guide, user manual, architecture/research/viva documentation (properly attributing Zimmermann & Nagappan 2008, Gong et al. 2021, de Oliveira et al. 2019 after bibliographic verification). | M6 |

---

## 15. Research Integrity & Explicit Limitations

1. **Heuristic vs. ML:** `risk_baseline.py` produces a deterministic 0–4 review-priority score based on 4 explicit indicators (`in_degree >= 3`, `out_degree >= 3`, `lines_of_code >= 300`, `cochange_count >= 2`). It is **not** a calibrated defect probability or trained ML classifier.
2. **Candidate Labels vs. Ground Truth:** `historical_defects.py` flags commit messages matching keywords (`fix|bugfix|bug|regression|correct|prevent`). Those are **unverified candidates** (`needs_review`), never ground-truth defect labels.
3. **Static Analysis Coverage:** Ruff and Bandit are Python-specific; when unavailable, their status is `"unavailable"`. Even a clean Bandit scan never proves a repository is vulnerability-free.
4. **Graph Scope:** Current analysis builds file-level static Python import graphs only. Dynamic imports (`importlib`), runtime reflection, monkey-patching, and non-Python files are out of scope.
5. **No Auto-Refactoring:** Refactoring and modernization recommendations are advisory review suggestions requiring human judgment and testing.
