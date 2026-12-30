# Project 131 — Automated Code Review and Defect Prediction via Graph-based Dependency Analysis for Refactoring

**Official Title:** *Automated Code Review and Defect Prediction via Graph-based Dependency Analysis for Refactoring, Applied to Enterprise Legacy System Modernization*  
**Domain:** Software Engineering & DevOps  
**Reference Engine:** [`gantasrinivasarao96/project131`](https://github.com/gantasrinivasarao96/project131) (preserved untouched at commit `3830d7f060af6788d29fcbb01bd3b26bfdd766ee`)  
**Current Milestone Status:** Phase 2 — **M1, M2, and M3 Complete** (Dashboard Pages 1–9 & 13 built) · **M4 Not Started** (awaiting approval for Pages 10–12)

---

## Table of Contents

1. [Overview & Core Objectives](#1-overview--core-objectives)
2. [Current Project Status](#2-current-project-status)
3. [Architecture & Dual-Mode Execution](#3-architecture--dual-mode-execution)
4. [Workspace Directory Structure](#4-workspace-directory-structure)
5. [Project Mechanics, Algorithms & Thresholds](#5-project-mechanics-algorithms--thresholds)
6. [Approved M1 Engine Patches](#6-approved-m1-engine-patches)
7. [Dashboard Pages (M3 Complete & M4 Planned)](#7-dashboard-pages-m3-complete--m4-planned)
8. [REST API Reference](#8-rest-api-reference)
9. [SQLite Persistence Schema](#9-sqlite-persistence-schema)
10. [Configuration & Environment Variables](#10-configuration--environment-variables)
11. [Running Locally & With Docker](#11-running-locally--with-docker)
12. [Browser ZIP Upload Architecture (Android & Preview Iframe)](#12-browser-zip-upload-architecture-android--preview-iframe)
13. [Testing & Verification Summary](#13-testing--verification-summary)
14. [Security & Preservation Guarantees](#14-security--preservation-guarantees)
15. [Research Paper References & Links](#15-research-paper-references--links)
16. [Known Limitations & Roadmap](#16-known-limitations--roadmap)

---

## 1. Overview & Core Objectives

Project 131 wraps a deterministic, AST-based Python static and dependency-graph analysis engine inside a full-stack web platform designed for auditing, prioritizing review, and planning incremental modernization of legacy Python repositories.

### Objectives
- **Safe static analysis without code execution:** Parse Python source files strictly with `ast.parse` — uploaded repository code is never imported or executed.
- **Graph-based architecture visibility:** Resolve absolute, relative, and `src/`-layout imports into a directed dependency graph (`importer → imported`).
- **Deterministic cycle & impact analysis:** Detect circular dependencies via Tarjan's strongly connected components and compute change-impact blast radius via reverse dependency traversal.
- **Explainable review prioritization (not black-box probabilities):** Score modules with a transparent `0–4` heuristic baseline (`review_priority_not_defect_probability`) combining structural coupling, file size, and repeated Git co-change evidence.
- **Static quality & security checks when available:** Integrate Ruff (lint/quality) and Bandit (security) without fabricating findings when those tools are absent.
- **Legacy modernization support:** Pair rule-based refactoring suggestions with a 4-stage advisory modernization roadmap and optional human-in-the-loop Git commit review tooling.
- **Metadata-only persistence:** Record lightweight run metadata and immutable JSON report references in SQLite — never storing source code or uploaded ZIP blobs in the database.

---

## 2. Current Project Status

| Phase / Milestone | Scope | Status | Verification Record |
|---|---|---|---|
| **Phase 0 & 1** | Audit of upstream Project 131, architecture design, and 3 reviewable bug-fix patches | **Complete** | `docs/PHASE1_DESIGN.md`, `proposed_patches/` |
| **M1** | Untouched `project131_ref/`, patched `project131_dev/` (3 approved patches applied) | **Complete** | `docs/M1_M2_VERIFICATION.md` |
| **M2** | Express API gateway (`server.ts`), dual-mode Python bridge (`cli_bridge.py` + `app.py`), SQLite schema, HTML/JSON reports, optional Gemini explainer | **Complete** | `docs/M1_M2_VERIFICATION.md` |
| **M3** | React/TypeScript dashboard UI — Pages 1–9 & Page 13 | **Complete** | `docs/M3_VERIFICATION.md` |
| **M4** | Pages 10 (Historical Defect Analysis), 11 (Legacy Modernization Insights), 12 (Reports & History Console) | **Not Started** | Locked in sidebar pending explicit approval |

---

## 3. Architecture & Dual-Mode Execution

The application runs as a single Express gateway on port `3000` (serving Vite middleware in development) backed by either a local stdlib Python bridge (**Mode A**) or a separately deployed FastAPI Docker service (**Mode B**).

```text
+-----------------------------------------------------------------------+
|                     Browser UI  (webapp/ — React + TS)                |
|  Pages 1-9 & 13 | Immediate ZIP Byte Buffering | Graph Canvas         |
+-----------------------------------+-----------------------------------+
                                    |  HTTP / JSON / multipart FormData
                                    v
+-----------------------------------------------------------------------+
|                   Express API Gateway  (server.ts :3000)              |
|  - multer ZIP cap (MAX_UPLOAD_MB) & PK magic-byte verification        |
|  - server/config.ts env validation & CONTROL_PLANE_PORT safeguard     |
|  - server/pythonBridge.ts (Mode A execFile OR Mode B HTTP proxy)      |
|  - server/geminiExplainer.ts (optional server-side POST /api/explain) |
+-------------------+---------------------------+-----------------------+
                    |                           |
        Mode A      |                           |  Mode B
   (local_python)   |                           |  (remote_fastapi)
   [PYTHON_API_URL  |                           |  [PYTHON_API_URL set]
    unset/ignored]  v                           v
+-------------------------------+   +-----------------------------------+
|   backend/cli_bridge.py       |   |  backend/app.py (FastAPI :8000)   |
|   Stdlib Python via execFile  |   |  Docker (python:3.12-slim)        |
|   (no shell invocation)       |   |  Includes git, ruff, bandit       |
+---------------+---------------+   +-----------------+-----------------+
                |                                     |
                +------------------+------------------+
                                   v
+-----------------------------------------------------------------------+
|              Analysis Engine  (project131_dev/ — Patched)             |
|  AST Metrics | Graph Builder | Tarjan SCC | Impact | Risk Baseline    |
|  Refactoring Rules | Git History / Co-change | Pre-fix Features       |
|  + backend/extensions/{html_report.py, modernization.py}              |
+----------------------------------+------------------------------------+
                                   |
                                   v
+-----------------------------------------------------------------------+
|             Persistence Layer  (database/)                            |
|  - database/project131_history.db (SQLite metadata only)              |
|  - database/reports/<uuid>.json   (immutable JSON report artifacts)   |
+-----------------------------------------------------------------------+
```

### Why Dual-Mode?
- **Mode A (`local_python`):** Runs immediately with standard-library Python (`python3`) and zero external services. Reports Ruff and Bandit honestly as `"unavailable"` if those binaries are not installed.
- **Mode B (`remote_fastapi`):** Connects to the containerized Python 3.12 FastAPI service (`backend/Dockerfile`) via `PYTHON_API_URL` to enable full Ruff and Bandit execution while keeping the same Express API contract and SQLite schema.

---

## 4. Workspace Directory Structure

```text
/
├── server.ts                      # Express API gateway, upload caps, Vite dev mount
├── server/
│   ├── config.ts                  # Validated runtime config & env safeguards
│   ├── pythonBridge.ts            # Mode A execFile bridge & Mode B FastAPI proxy
│   └── geminiExplainer.ts         # Optional server-side Gemini Interactions explainer
├── webapp/                        # M3 React/TypeScript dashboard UI
│   ├── DashboardApp.tsx           # Hash-routed shell (Pages 1–9 & 13)
│   ├── context/AnalysisContext.tsx
│   ├── services/api.ts            # Typed client + immediate ZIP byte reader
│   ├── types/project131.ts
│   ├── components/                # AppShell, DependencyGraphCanvas, ExplainDrawer, StateViews
│   └── pages/                     # Overview, Upload, Metrics, Graph, Quality, Security,
│                                  # Risk, Impact, Refactoring, Settings
├── src/                           # Thin Vite root mount rendering webapp/DashboardApp.tsx
├── backend/                       # Python service & extensions
│   ├── cli_bridge.py              # Mode A controlled stdlib CLI bridge
│   ├── app.py                     # Mode B FastAPI service
│   ├── db.py                      # Python sqlite3 layer sharing database/schema.sql
│   ├── schemas.py                 # Pydantic request/response schemas
│   ├── Dockerfile                 # python:3.12-slim + git + ruff + bandit (non-root)
│   ├── requirements.txt           # FastAPI, Uvicorn, Ruff, Bandit, pytest, httpx
│   ├── README.md                  # Docker build & run instructions
│   └── extensions/
│       ├── html_report.py         # XSS-safe escaped HTML report exporter
│       └── modernization.py       # 4-stage advisory modernization roadmap generator
├── database/
│   ├── schema.sql                 # Shared SQLite DDL (3 tables)
│   ├── db.ts                      # Node node:sqlite (DatabaseSync) repository
│   ├── project131_history.db      # SQLite metadata database (gitignored)
│   └── reports/                   # Generated <uuid>.json reports (gitignored)
├── project131_dev/                # Development copy of upstream engine (3 M1 patches applied)
│   └── src/
│       ├── analysis/              # code_metrics, graph_metrics, dependency_cycles,
│       │                          # change_impact, risk_analysis, static_analysis,
│       │                          # git_history, repository_analyzer
│       ├── graph/                 # dependency_extractor, graph_builder
│       ├── ingestion/             # zip_ingestion
│       ├── prediction/            # risk_baseline, historical_defects,
│       │                          # defect_validation, prefix_features
│       ├── refactoring/           # recommendation_engine
│       └── main.py                # Engine CLI entry point
├── project131_ref/                # Untouched read-only baseline copy (3830d7f)
├── proposed_patches/              # Reviewable M1 diff patches + standalone tests
│   ├── 0001-fix-graph-builder-relative-imports.patch
│   ├── 0002-fix-prefix-features-python3112-tarfile.patch
│   ├── 0003-fix-excluded-dirs-analyzer-and-cli.patch
│   ├── test_proposed_patches.py
│   └── README.md
├── docs/
│   ├── PHASE1_DESIGN.md           # Full Phase 1 design specification
│   ├── M1_M2_VERIFICATION.md      # Engine parity & live API test record
│   └── M3_VERIFICATION.md         # Dashboard UI & live-preview diagnosis record
├── .env.example                   # Non-secret environment template
├── package.json                   # Node scripts (dev, build, start, lint)
├── tsconfig.json
└── vite.config.ts
```

---

## 5. Project Mechanics, Algorithms & Thresholds

Every algorithm, threshold, and label below is taken directly from the verified source code in `project131_dev/` and `backend/extensions/`.

### 5.1 AST Code Metrics (`src/analysis/code_metrics.py`)
Parses each Python source file with `ast.parse(source, filename=filename)` without executing it:
- `lines_of_code`: `len(source.splitlines())`
- `function_count`: count of `ast.FunctionDef` and `ast.AsyncFunctionDef` nodes via `ast.walk(tree)`
- `class_count`: count of `ast.ClassDef` nodes via `ast.walk(tree)`
- `import_count`: count of `ast.Import` and `ast.ImportFrom` nodes via `ast.walk(tree)`

### 5.2 Dependency Graph Construction (`src/graph/graph_builder.py`)
Builds a deterministic directed graph $G = (V, E)$ where:
- **Nodes ($V$):** Sorted repository-relative Python file paths.
- **Edges ($E$):** Deduplicated, sorted pairs `{"source": importer, "target": imported}` (excluding self-edges where `target_file == relative_path`).
- **Excluded Directories (`EXCLUDED_DIRS`):** `.git`, `.venv`, `venv`, `__pycache__`, `.pytest_cache`, `.mypy_cache`, `.ruff_cache`, `site-packages`, `node_modules`, `build`, `dist`.
- **Module Alias Rules:** Only strips a leading `src/` segment (`parts[0] == "src" and len(parts) > 1`) to avoid silent collisions across sibling directories.
- **Relative Import Resolution:** Computes `level` from leading dots (`.`, `..`, etc.), resolves relative to the enclosing package parts (stripping leading `src/` if present), and falls back via `_resolve_package_initializer()` to the nearest enclosing `__init__.py` for package attribute imports (e.g., `from . import ATTR`).

### 5.3 Graph Structural Metrics (`src/analysis/graph_metrics.py`)
For each node $v \in V$:
- `in_degree(v)`: number of incoming edges (how many modules depend on $v$ — fan-in).
- `out_degree(v)`: number of outgoing edges (how many modules $v$ imports — fan-out).
- `isolated_nodes`: sorted list of nodes with $\text{in\_degree}(v) = 0 \land \text{out\_degree}(v) = 0$.
- Summary counts: `node_count` ($|V|$) and `edge_count` ($|E|$).

### 5.4 Circular Dependency Detection (`src/analysis/dependency_cycles.py`)
- **Method:** `tarjan_strongly_connected_components` — **Tarjan's SCC algorithm**, time complexity $O(|V| + |E|)$.
- Sorts adjacency lists and root iteration order for deterministic output.
- Reports any SCC that is either:
  - `circular_dependency_group`: $|C| > 1$ (multi-module cycle where every module can reach every other).
  - `self_loop`: $|C| = 1$ with $(v, v) \in E$.

### 5.5 Change-Impact Analysis (`src/analysis/change_impact.py`)
- **Method:** `reverse_dependency_traversal`.
- Because graph edges point `importer → imported`, the engine reverses edges to map `target → {dependents}`:
  - `direct_dependents`: immediate importers of `changed_module`.
  - `transitive_dependents`: reachable upstream importers beyond direct dependents (cycle-safe DFS/worklist using a `visited` set).
  - `impacted_modules`: sorted union of direct and transitive dependents.
  - `impact_count`: total number of impacted modules.
- **Verified `demo_project` Example** (`main.py → auth.py → database.py`):
  - Changing `database.py` → direct: `["auth.py"]`, transitive: `["main.py"]`, `impact_count: 2`
  - Changing `auth.py` → direct: `["main.py"]`, transitive: `[]`, `impact_count: 1`
  - Changing `main.py` → direct: `[]`, transitive: `[]`, `impact_count: 0`
- **Caveat:** Identifies potential static dependents, not guaranteed runtime failures.

### 5.6 Structural Risk Indicators (`src/analysis/risk_analysis.py`)
- **Method:** `rule_based_structural_indicators`

| Indicator Type | Condition / Threshold | Meaning |
|---|---|---|
| `high_in_degree` | `in_degree >= 3` | Many modules depend on this file; changes carry wider blast radius. |
| `high_out_degree` | `out_degree >= 3` | Module depends on many other files; higher coupling and maintenance effort. |
| `large_source_file` | `lines_of_code >= 300` | Large source file that may benefit from maintainability review. |

### 5.7 Review-Priority Risk Baseline (`src/prediction/risk_baseline.py`)
- **Method:** `transparent_rule_based_review_baseline`
- **Label:** **`review_priority_not_defect_probability`** *(explicitly NOT a trained ML defect predictor or calibrated probability).*

Each module receives an integer `review_score` in $[0, 4]$ (sum of 4 binary indicators):

$$\text{review\_score}(v) = \mathbb{1}[\text{in\_degree}(v) \ge 3] + \mathbb{1}[\text{out\_degree}(v) \ge 3] + \mathbb{1}[\text{LOC}(v) \ge 300] + \mathbb{1}[\text{repeated\_cochange}(v)]$$

where `repeated_cochange(v)` is true when completed Git history shows at least one file pair containing $v$ with `cochange_count >= 2`.

| Score Range | `review_priority` Tier |
|---|---|
| `3–4` | `high` |
| `1–2` | `medium` |
| `0` | `low` |

Modules are sorted deterministically by `(-review_score, file)`.

### 5.8 Refactoring Recommendation Engine (`src/refactoring/recommendation_engine.py`)
- **Method:** `rule_based_refactoring_recommendations`
- Emits explainable `priority: "medium"` heuristic suggestions for any module meeting:
  - `high_fan_in` (`in_degree >= 3`): Review public interface, add focused tests, inspect change impact before editing.
  - `high_fan_out` (`out_degree >= 3`): Review responsibilities and separate unrelated concerns behind clear interfaces.
  - `large_source_file` (`lines_of_code >= 300`): Split distinct responsibilities into cohesive modules.

### 5.9 Static Quality & Security Analysis (`src/analysis/static_analysis.py`)
- Runs **Ruff** (`ruff check --output-format=json ...`) and **Bandit** (`bandit -f json ...`) with a 120-second timeout while skipping `EXCLUDED_DIRS`.
- Status values: `completed` (exit code 0 or 1), `unavailable` (binary missing), `not_applicable` (no Python files), `timeout`, or `error`.
- **Never fabricates findings** when Ruff or Bandit are unavailable (as in the default Mode A AI Studio container).

### 5.10 Git History, Co-change & Historical Defect Tooling (Local Git Only — Disabled by Default)
All three endpoints return `403 Forbidden` unless `ALLOW_LOCAL_PATHS=true` and the repository path is inside `ALLOWED_REPO_ROOTS`:
1. **Pairwise Co-change (`src/analysis/git_history.py`, `method: "git_commit_pairwise_cochange"`):** Scans up to `max_commits` (default `500`), deduplicates files per commit, counts unordered pairs using `itertools.combinations(files, 2)`, and emits pairs with `cochange_count >= min_cochange_count` (default `2`).
2. **Candidate Defect-Fix Extraction (`src/prediction/historical_defects.py`, `method: "historical_git_commit_candidate_extraction"`):** Matches commit messages against `\b(fix|bugfix|bug|regression|correct|prevent)\b` (case-insensitive). Tags matches strictly as `label: "needs_review"` (`labeling_method: "commit_message_keyword_candidate"`) — never auto-confirmed defects. Separates `production_files` from `test_files`.
3. **Manual Commit Validation (`src/prediction/defect_validation.py`):** Inspects one non-merge commit, classifies changed files (`test`, `ci_cd`, `configuration_or_dependency`, `documentation`, `production`, `other`), records `--numstat` line counts and patch diff, and enforces `label_source: "manual_reviewer"` with valid statuses `confirmed`, `rejected`, or `uncertain`.
4. **Pre-Fix Parent-Snapshot Features (`src/prediction/prefix_features.py`, `method: "pre_fix_parent_snapshot"`):** Archives the fixing commit's **parent** snapshot via `git archive` (preventing data leakage from the fix itself), computes pre-fix AST code metrics, dependency graph degrees, isolated status, and `prior_change_count` (excluding initial file additions `status != "A"`). Rejects root commits and merge commits. Uses `filter="data"` on Python `>= 3.11.4` and a hardened traversal/symlink-skipping fallback on older Python 3.11.x.

### 5.11 Legacy Modernization Roadmap Extension (`backend/extensions/modernization.py`)
- **Method:** `heuristic_modernization_roadmap` (`status: "new_extension_advisory"`)
- Ranks candidate modules by `(-in_cycle, -review_score, -in_degree, file)` and flags reasons (`Member of a circular dependency group`, `High fan-in`, `High fan-out`, `Large module`).
- Organizes advisory guidance into 4 incremental stages:
  1. **Baseline & Test Protection** — Add characterization tests around high fan-in modules; record parse errors and unavailable static checks.
  2. **Break Circular Dependencies** — Review SCC groups and introduce clear interfaces or shared contracts.
  3. **Decompose High-Coupling Modules** — Split large (`>= 300 LOC`) or high fan-out (`>= 3`) modules along domain boundaries.
  4. **Re-Analyze & Verify Regression Safety** — Re-run Project 131 to confirm coupling decreased without regressions.

### 5.12 Safe ZIP Ingestion (`src/ingestion/zip_ingestion.py` + `server.ts`)
- **Express layer (`server.ts`):** Enforces `MAX_UPLOAD_MB` (default `25 MB`), single-file limit (`files: 1`), and checks the first 4 bytes for `PK\x03\x04` or `PK\x05\x06` magic bytes.
- **Python layer (`zip_ingestion.py`):** Defaults `DEFAULT_MAX_FILES = 5000`, `DEFAULT_MAX_UNCOMPRESSED_BYTES = 100 MB`. Rejects null bytes, backslashes (`\`), absolute paths, empty/`.`.`..` segments, drive colons (`C:`), duplicate entries, paths escaping destination root, symbolic links (`stat.S_ISLNK`), negative sizes, and file/directory path collisions. Cleans up temp workspace immediately on any error.

### 5.13 Escaped HTML Reports & Optional AI Explanations
- **HTML export (`backend/extensions/html_report.py`):** Escapes all dynamic values with `html.escape` to prevent stored/reflected XSS (verified with `<script>alert(1)</script>` payload).
- **Optional explanations (`server/geminiExplainer.ts`):** Server-side `POST /api/explain` uses `@google/genai` Interactions API (`gemini-helium`, `store: false`) strictly grounded in the existing JSON report. Never modifies analysis results and requires no client-side API keys.

---

## 6. Approved M1 Engine Patches

Applied **only** to `project131_dev/` (branch `dev/phase2-m1`, baseline tag `baseline-3830d7f`). `project131_ref/` and the upstream GitHub repo remain untouched.

| Patch File | Target File(s) | Problem Fixed | Verified Impact |
|---|---|---|---|
| `0001-fix-graph-builder-relative-imports.patch` | `src/graph/graph_builder.py` | Upstream commit `6054df1` hardcoded relative-import `level=0`, dropped `__init__.py` fallback, and stripped any top-level dir segment (risking sibling collisions). | `test_graph.py`: 4/9 pass → **9/9 pass** |
| `0002-fix-prefix-features-python3112-tarfile.patch` | `src/prediction/prefix_features.py` | `tar.extractall(..., filter="data")` raises `TypeError` on Python `< 3.11.4` (container runs `3.11.2`). | `test_prefix_features.py`: 3/7 pass (4 errors) → **7/7 pass** |
| `0003-fix-excluded-dirs-analyzer-and-cli.patch` | `src/analysis/repository_analyzer.py`, `src/main.py` | Unfiltered `rglob("*.py")` counted `.venv/`, `node_modules/`, `build/`, and `dist/` in metrics and CLI root detection. | Consistent counts across graph, metrics, and static analysis |

Standalone regression tests: `proposed_patches/test_proposed_patches.py` (**5/5 pass**).

---

## 7. Dashboard Pages (M3 Complete & M4 Planned)

| # | Page | Hash Route | Primary Data / Endpoints | Status |
|---|---|---|---|---|
| 1 | Overview Dashboard | `#/overview` | `GET /api/analyses`, `POST /api/analyze/sample`, export/delete actions | Built (M3) |
| 2 | Repository Upload | `#/upload` | `POST /api/analyze/zip` (immediate byte read + diagnostics), `POST /api/analyze/sample` | Built (M3) |
| 3 | Analysis & Code Metrics | `#/metrics` | `code_metrics`, `graph_metrics`, `parse_errors` | Built (M3) |
| 4 | Dependency Graph Explorer | `#/graph` | Interactive canvas (`source → target`), cycles, optional `POST /api/explain` | Built (M3) |
| 5 | Static Analysis (Ruff) | `#/quality` | `static_analysis.ruff` (shows `unavailable` when absent) | Built (M3) |
| 6 | Security Analysis (Bandit) | `#/security` | `static_analysis.bandit`, optional `POST /api/explain` | Built (M3) |
| 7 | Review-Risk Assessment | `#/risk` | `risk_baseline` (`0–4`) + `structural_risk`, optional `POST /api/explain` | Built (M3) |
| 8 | Change-Impact Explorer | `#/impact` | Live `POST /api/analyze/impact` with target/direct/transitive highlighting | Built (M3) |
| 9 | Refactoring Recommendations | `#/refactoring` | `refactoring_recommendations`, optional `POST /api/explain` | Built (M3) |
| 10 | Historical Defect Analysis | *(locked)* | `history`, `commit`, `prefix-features`, manual reviews | Planned (M4) |
| 11 | Legacy Modernization Insights | *(locked)* | `modernization` 4-stage advisory roadmap | Planned (M4) |
| 12 | Reports & History Console | *(locked)* | Full archive filtering, comparison, JSON/HTML exports | Planned (M4) |
| 13 | Settings & Engine Diagnostics | `#/settings` | `GET /api/health` (mode, Python, Git, Ruff, Bandit, limits) | Built (M3) |

---

## 8. REST API Reference

| Method & Endpoint | Purpose | Default Status / Guard |
|---|---|---|
| `GET /api/health` | Runtime diagnostics (`mode`, Python version, `git`, `ruff`, `bandit`, `gemini_available`, upload limit) | `200 OK` |
| `POST /api/analyze/sample` | Run analysis on built-in `demo_project` and persist metadata + JSON report | `201 Created` |
| `POST /api/analyze/zip` | Multipart upload (`field: "file"`) of a Python repository `.zip` archive | `201 Created` (`400` on invalid/unsafe ZIP) |
| `POST /api/analyze/impact` | Recompute reverse-dependency change impact for a module in a stored graph | `200 OK` (`400` if module unknown) |
| `POST /api/analyze/history` | Extract Git commit history, co-change pairs, and keyword fix candidates | `403 Forbidden` unless `ALLOW_LOCAL_PATHS=true` + allowlist |
| `POST /api/analyze/commit` | Inspect a single non-merge Git commit for manual review evidence | `403 Forbidden` unless `ALLOW_LOCAL_PATHS=true` + allowlist |
| `POST /api/analyze/prefix-features` | Extract leak-free pre-fix features from a commit's parent snapshot | `403 Forbidden` unless `ALLOW_LOCAL_PATHS=true` + allowlist |
| `GET /api/analyses` | List persisted analysis metadata records (newest first) | `200 OK` |
| `GET /api/analyses/:id` | Fetch metadata + loaded JSON report for a specific analysis | `200 OK` |
| `DELETE /api/analyses/:id` | Delete SQLite record and its referenced JSON report file | `204 No Content` |
| `POST /api/analyses/:id/commit-reviews` | Persist a manual reviewer label (`confirmed` / `rejected` / `uncertain`) | `201 Created` |
| `GET /api/reports/:id/json` | Download Project 131–compatible JSON report | `200 OK` |
| `GET /api/reports/:id/html` | Download XSS-escaped standalone HTML report | `200 OK` |
| `POST /api/explain` | Optional server-side AI explanation grounded in report JSON (Express only) | `200 OK` |

---

## 9. SQLite Persistence Schema

Defined in `database/schema.sql` and shared by `database/db.ts` (Node `node:sqlite`) and `backend/db.py` (Python `sqlite3`). **Stores metadata and report paths only — never source code or uploaded ZIP blobs.**

| Table | Purpose | Key Constraints / Notes |
|---|---|---|
| `schema_migrations` | Schema version tracking | `version PRIMARY KEY`, `applied_at` |
| `analyses` | One row per completed analysis run | `source_type IN ('zip','sample','local_git')`, `engine_mode IN ('local_python','remote_fastapi')`, summary counts, `ruff_status`, `bandit_status`, `duration_ms`, `report_path` (`database/reports/<uuid>.json`), `modernization_summary_json`, `limitations_json` |
| `manual_commit_reviews` | Human reviewer labels on Git commits | `review_status IN ('confirmed','rejected','uncertain')`, `label_source` defaults to `'manual_reviewer'`, optional FK to `analyses(id) ON DELETE SET NULL` |

---

## 10. Configuration & Environment Variables

Configured via environment variables (see `.env.example` and `server/config.ts`). **No secrets are ever rendered in the frontend UI.**

| Variable | Default (`server/config.ts`) | Required for Mode A? | Description |
|---|---|---|---|
| `PORT` | `3000` | No | Express listen port (honors `--port` CLI flag; avoids `NGINX_PORT` collision) |
| `PYTHON_BIN` | `python3` | No | Python executable used by Mode A `cli_bridge.py` |
| `PROJECT131_ENGINE_DIR` | `./project131_dev` | No | Path to preserved patched analysis engine |
| `PROJECT131_DATA_DIR` | `./database` | No | Directory for SQLite DB & `reports/*.json` |
| `MAX_UPLOAD_MB` | `25` | No | Maximum HTTP ZIP upload size (bounds `1–200`) |
| `ANALYSIS_TIMEOUT_MS` | `120000` | No | Subprocess / upstream proxy timeout (bounds `5000–600000`) |
| `ALLOW_LOCAL_PATHS` | `false` | No | Gates local Git history, commit, and prefix-feature endpoints |
| `ALLOWED_REPO_ROOTS` | `""` (ignored when `false`) | Optional | Path-delimited allowlist required only when `ALLOW_LOCAL_PATHS=true` |
| `PYTHON_API_URL` | `null` (unset) | Optional (Mode B) | Base URL of separately deployed FastAPI Docker backend |
| `GEMINI_API_KEY` | *(server secret)* | Optional | Enables server-side `POST /api/explain` (never exposed to browser) |
| `APP_URL` | *(runtime URL)* | Optional | Hosted application URL |

> **AI Studio Control-Plane Safeguard:** In hosted preview containers where an outer panel injects `PYTHON_API_URL=http://127.0.0.1:8000` targeting the internal `CONTROL_PLANE_PORT`, `server/config.ts` detects the loopback collision, logs a warning, and automatically falls back to `local_python` mode so `GET /api/health` does not fail with `401 Unauthorized`.

---

## 11. Running Locally & With Docker

### Mode A — Local Development (Express + Vite + `local_python` Bridge)
Requires Node.js (with `node:sqlite`) and Python `3.11+` (no `pip` dependencies required for Mode A):

```bash
npm install
npm run dev
```

Verify the server at `http://localhost:3000/api/health` (`mode: "local_python"`).

Build and type-check:

```bash
npm run lint
npm run build
```

### Mode B — Production FastAPI Container (Enables Ruff & Bandit)
*Note: `docker`, `pip`, `fastapi`, `uvicorn`, `ruff`, and `bandit` are not installed in the AI Studio preview container; Mode B has not been live-tested inside this container and must be executed on a Docker-enabled host.*

From workspace root (also documented in `backend/README.md`):

```bash
docker build -f backend/Dockerfile -t project131-backend:0.2.0 .
docker run -d \
  --name project131-backend \
  -p 8000:8000 \
  -v "$(pwd)/database:/app/database" \
  -e ALLOWED_ORIGINS="http://localhost:3000" \
  project131-backend:0.2.0

curl http://127.0.0.1:8000/api/health
```

Then set `PYTHON_API_URL=http://127.0.0.1:8000` on the Express gateway to switch from `local_python` to `remote_fastapi`.

---

## 12. Browser ZIP Upload Architecture (Android & Preview Iframe)

Mobile browsers (especially Android Chrome picking via `content://` URIs) can revoke temporary file-read permissions before a user clicks **Upload**, producing `NotReadableError` / `Failed to fetch`.

To address this without relaxing ZIP validation, `webapp/services/api.ts` implements:
1. **Immediate in-handler buffering (`readZipFileImmediately`):** Reads the selected `File` into an in-memory `ArrayBuffer` immediately inside `onChange`/`onDrop` using a 3-strategy fallback:
   - `file.arrayBuffer()`
   - `FileReader.readAsArrayBuffer(file)`
   - `file.slice(0, file.size).arrayBuffer()`
2. **Client-side ZIP header check:** Confirms non-empty bytes and `PK\x03\x04` / `PK\x05\x06` magic bytes before storing the buffer.
3. **Retained-byte upload:** Posts the retained `ArrayBuffer` as `Blob` under multipart field `"file"` with browser-managed `Content-Type` boundary (never re-reads the OS `File` handle at submit time).
4. **Stage-classified diagnostics (`UploadFailureStage`):** Distinguishes:
   - `file_picker_permission`
   - `file_reference_invalid`
   - `iframe_restriction`
   - `file_read_error`
   - `network_error`
   - `backend_rejection`
5. **Iframe awareness (`isRunningInIframe`):** Detects sandboxed preview iframes and displays guidance plus a standalone-tab link when file access is restricted.

---

## 13. Testing & Verification Summary

Recorded from `docs/M1_M2_VERIFICATION.md` and `docs/M3_VERIFICATION.md`:

| Test Suite / Check | Result | Notes |
|---|---|---|
| `project131_ref/` `unittest` (11 tests) | 7 pass, 4 errors | Baseline Python 3.11.2 `tarfile filter="data"` crash |
| `project131_dev/` `unittest` (11 tests) | **11/11 pass** | Fixed by Patch 2 |
| `project131_dev/` plain `test_*()` (62 tests) | **60/62 pass** | 2 env-dependent failures (`test_static_analysis`, `test_json_report`) because `ruff`/`bandit` are `unavailable` |
| `proposed_patches/test_proposed_patches.py` | **5/5 pass** | Sibling alias collision, excluded dirs, tarfile traversal/symlink safety |
| `demo_project` JSON parity (`ref` vs `dev`) | **Exact match** | Top-level keys & values preserved |
| Express API tests (`health`, `sample`, `zip`, `impact`, `json`, `html`, `analyses`, `commit-reviews`, `explain`) | **PASS** | Validated on `http://127.0.0.1:3000` (Mode A) |
| Security checks (`fake.zip`, `../escape.py`, backslash entry, XSS `<script>` in HTML report, default `403` on local Git routes) | **PASS** | Clean JSON `400`/`403` errors; HTML escaped |
| Python syntax check on `backend/*.py` (`py_compile`) & `backend/db.py` runtime check | **PASS** | FastAPI live HTTP serving unverified (no Docker/pip in container) |
| TypeScript (`tsc --noEmit`) & Vite build (`npm run build`) | **PASS** | Clean compilation |

---

## 14. Security & Preservation Guarantees

- **No execution of analyzed code:** AST parsing and text/graph inspection only.
- **No shell injection:** `server/pythonBridge.ts` invokes Python via `execFile` (never a shell). Git commands in Python use argument arrays (`subprocess.run([...])`).
- **Path & archive safety:** Dual-layer ZIP validation (size cap, magic bytes, traversal/symlink/collision rejection) and temp-directory cleanup on completion or error.
- **Allowlist-gated local Git endpoints:** `history`, `commit`, and `prefix-features` return `403 Forbidden` unless `ALLOW_LOCAL_PATHS=true` and target paths resolve inside `ALLOWED_REPO_ROOTS`.
- **URL SSRF guard:** `server/config.ts` rejects non-`http(s)` `PYTHON_API_URL` schemes and cloud metadata host `169.254.169.254`.
- **Server-side secrets only:** `GEMINI_API_KEY` stays strictly in the Node server process; zero secret keys in browser bundles or UI.
- **XSS-safe HTML export:** All dynamic values escaped with `html.escape`.
- **Upstream preservation:** `project131_ref/` and the original GitHub repository remain untouched; all patches are isolated to `project131_dev/`.

---

## 15. Research Paper References & Links

The citations below connect peer-reviewed software engineering research directly to the mechanics implemented in Project 131. All links use verified DOIs, arXiv identifiers, PMC records, or primary author pages.

### A. Cycle Detection & Change-Impact Analysis
1. **Tarjan, R. E. (1972).** *Depth-First Search and Linear Graph Algorithms.* **SIAM Journal on Computing**, 1(2), 146–160.  
   Link: <https://doi.org/10.1137/0201010>  
   *Relevance:* Directly underpins `src/analysis/dependency_cycles.py` ($O(V + E)$ strongly connected components for circular dependency detection).
2. **Bohner, S. A., & Arnold, R. S. (1996).** *Software Change Impact Analysis.* IEEE Computer Society Press / Wiley. ISBN: `978-0-818-67384-9`.  
   *Relevance:* Conceptual foundation for static reverse-dependency traversal and blast-radius estimation in `src/analysis/change_impact.py`.

### B. Dependency Graphs & Defect Prediction
3. **Zimmermann, T., & Nagappan, N. (2008).** *Predicting Defects using Network Analysis on Dependency Graphs.* **Proceedings of the 30th International Conference on Software Engineering (ICSE)**, pp. 531–540.  
   Link: <https://doi.org/10.1145/1368088.1368161>  
   *Relevance:* Foundational empirical evidence linking dependency-graph centrality/fan-in/fan-out metrics to defect-prone modules (informs `graph_metrics.py`, `risk_analysis.py`, and `risk_baseline.py`).
4. **Revisiting the Impact of Dependency Network Metrics on Software Defect Prediction (2021).** *arXiv preprint*.  
   Link: <https://arxiv.org/abs/2110.05371>  
   *Relevance:* Empirical re-evaluation of dependency network metrics across projects, motivating Project 131's transparent, non-probabilistic baseline labeling.
5. **Cross Version Defect Prediction with Class Dependency Embeddings (2022).** *arXiv preprint*.  
   Link: <https://arxiv.org/abs/2212.14404>  
   *Relevance:* Explores learned dependency representations for future ML extensions beyond Project 131's current rule-based baseline.
6. **Qiao, Y.-X., Gong, L., Zhao, Y., Wang, Y.-W., & Wei, M. (2024).** *DeMuVGN: Effective Software Defect Prediction Model by Learning Multi-view Software Dependency via Graph Neural Networks.* *arXiv preprint*.  
   Link: <https://arxiv.org/abs/2410.19550>  
   *Relevance:* Recent multi-view GNN research contextualizing future graph-learning upgrades once verified defect datasets exist.

### C. Evolutionary Coupling, Fix-Inducing Changes & Pre-Fix Analysis
7. **Gall, H., Hajek, K., & Jazayeri, M. (1998).** *Detection of Logical Coupling Based on Product Release History.* **IEEE International Conference on Software Maintenance (ICSM '98)**, pp. 190–198.  
   Link: <https://doi.org/10.1109/ICSM.1998.738508>  
   *Relevance:* Basis for pairwise co-change coupling analysis in `src/analysis/git_history.py` and the `repeated_cochange` indicator in `risk_baseline.py`.
8. **Śliwerski, J., Zimmermann, T., & Zeller, A. (2005).** *When Do Changes Induce Fixes?* **ACM SIGSOFT Software Engineering Notes / MSR 2005**, 30(4), 1–5.  
   Link: <https://doi.org/10.1145/1082983.1083147>  
   *Relevance:* Introduces the SZZ methodology linking bug-fix commits to history — informs `historical_defects.py`, manual validation in `defect_validation.py`, and parent-snapshot extraction in `prefix_features.py`.

### D. Software Metrics, Refactoring & Legacy Modernization
9. **Chidamber, S. R., & Kemerer, C. F. (1994).** *A Metrics Suite for Object Oriented Design.* **IEEE Transactions on Software Engineering**, 20(6), 476–493.  
   Link: <https://doi.org/10.1109/32.295895>  
   *Relevance:* Classical foundation for coupling, cohesion, and structural size metrics informing `code_metrics.py` and `risk_analysis.py`.
10. **Mens, T., & Tourwé, T. (2004).** *A Survey of Software Refactoring.* **IEEE Transactions on Software Engineering**, 30(2), 126–139.  
    Link: <https://doi.org/10.1109/TSE.2004.1265817>  
    *Relevance:* Taxonomy of behavior-preserving refactorings guiding `src/refactoring/recommendation_engine.py`.
11. **Fowler, M. (2004, updated).** *Strangler Fig Application.*  
    Link: <https://martinfowler.com/bliki/StranglerFigApplication.html>  
    *Relevance:* Incremental legacy-modernization strategy echoed by the 4-stage advisory roadmap in `backend/extensions/modernization.py`.

### E. Automated Code Review & Graph-Aware Surveys
12. **Yin, Y., Zhao, Y., Sun, Y., & Chen, C. (2023).** *Automatic Code Review by Learning the Structure Information of Code Graph.* **Sensors** / PubMed Central.  
    Link: <https://pmc.ncbi.nlm.nih.gov/articles/PMC10007218/>  
    *Relevance:* Demonstrates integrating structural code-graph features into automated code review workflows.
13. **Tufano, R., et al. (2025).** *Automating Code Review: A Systematic Literature Review.* *arXiv preprint* (119-paper SLR).  
    Link: <https://arxiv.org/abs/2503.09510>  
    *Relevance:* Broad synthesis of automated code review techniques, benchmarks, evaluation metrics, and human-in-the-loop caveats.
14. **Lu, J., et al. (2025).** *Towards Practical Defect-Focused Automated Code Review.* **ICML** / *arXiv preprint*.  
    Link: <https://arxiv.org/abs/2505.17928>  
    *Relevance:* Highlights AST/dependency-context extraction for practical defect-focused review beyond isolated diffs.

---

## 16. Known Limitations & Roadmap

### Known Honest Limitations
- **Ruff & Bandit absent in AI Studio preview container:** Mode A reports both tools as `"unavailable"`; deploy `backend/Dockerfile` externally and configure `PYTHON_API_URL` for full execution.
- **Docker / FastAPI unverified in this container:** `docker`, `pip`, `fastapi`, and `uvicorn` are not installed in this environment.
- **Android Chrome upload unverified end-to-end inside this container:** Immediate-read buffering and stage diagnostics are implemented and compile cleanly, but no headless browser/Android device binary is available here to test `content://` picker behavior directly.
- **Large repository static-analysis CLI args:** `project131_dev/src/analysis/static_analysis.py` passes all Python file paths directly on the command line (preserved upstream behavior; can hit OS `ARG_MAX` on very large repos).
- **No trained ML defect model:** Risk scoring is strictly a transparent rule-based `0–4` heuristic (`review_priority_not_defect_probability`).
- **`node:sqlite` notice:** Emits an `ExperimentalWarning` on Node 22 while functioning without native addons.
- **Container snapshot history:** The current workspace snapshot does not include `.git` folders in `/app/applet`, `project131_ref/`, or `project131_dev/`.

### Upcoming Roadmap — Milestone M4 *(Not Started — Awaiting Approval)*
- **Page 10:** Historical Defect Analysis (local Git co-change pairs, fix candidates, manual reviewer workflow, pre-fix parent-snapshot feature inspection).
- **Page 11:** Legacy Modernization Insights (visualizing the 4-stage advisory roadmap and ranked refactoring candidates from `backend/extensions/modernization.py`).
- **Page 12:** Reports & History Console (searchable archive, side-by-side run comparison, bulk JSON/HTML export).
