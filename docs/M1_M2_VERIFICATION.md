# Milestone M1 & M2 — Verification Report

**Project:** Automated Code Review and Defect Prediction via Graph-based Dependency Analysis for Refactoring, Applied to Enterprise Legacy System Modernization  
**Status:** Milestones M1 & M2 Complete — Awaiting Approval Before Milestone M3 (Dashboard UI)  
**Date:** 2026-12-29

---

## 1. Files Created

| Directory / File | Purpose |
|---|---|
| `project131_ref/` | Untouched read-only reference copy of `https://github.com/gantasrinivasarao96/project131` (HEAD `3830d7f060af6788d29fcbb01bd3b26bfdd766ee`). |
| `project131_dev/` | Separate development copy (branch `dev/phase2-m1`, baseline tag `baseline-3830d7f`) with the 3 approved patches applied. |
| `database/schema.sql` | Shared SQLite schema (`schema_migrations`, `analyses`, `manual_commit_reviews`). Stores metadata and report file references only — no source code or ZIP archives. |
| `database/db.ts` | Node `node:sqlite` (`DatabaseSync`) repository implementation using parameterized prepared statements and UUID-confined report paths. |
| `backend/__init__.py` | Python package marker. |
| `backend/extensions/__init__.py` | Python package marker. |
| `backend/extensions/html_report.py` | Escaped standalone HTML report generator (`html.escape` on all dynamic values). |
| `backend/extensions/modernization.py` | Heuristic modernization roadmap & candidate ranking derived strictly from Project 131 JSON outputs. |
| `backend/cli_bridge.py` | Controlled stdlib-only Python bridge invoked by Express via `execFile` (no shell). |
| `backend/db.py` | Python stdlib `sqlite3` persistence module sharing `database/schema.sql`. |
| `backend/schemas.py` | Pydantic validation models for FastAPI routes. |
| `backend/app.py` | Separately deployable FastAPI service wrapping `project131_dev/`. |
| `backend/requirements.txt` | Pinned FastAPI/Uvicorn/Ruff/Bandit/pytest dependencies for production container. |
| `backend/Dockerfile` | Reproducible Python `3.12-slim` Docker image with `git`, `ruff`, `bandit`, non-root user, and healthcheck. |
| `backend/README.md` | Docker build, run, health check, and Express connection guide. |
| `server/config.ts` | Validated server-side environment config (keeps `GEMINI_API_KEY` server-only). |
| `server/pythonBridge.ts` | Mode A (`local_python` `execFile` bridge) and Mode B (`remote_fastapi` HTTP proxy). |
| `server/geminiExplainer.ts` | Optional server-side Gemini explanation helper using `@google/genai` Interactions API (`gemini-helium`, `store: false`). |
| `server.ts` | Express API gateway on port `3000` with `multer` upload caps, ZIP magic-byte verification, temp cleanup, SQLite persistence, and Vite dev integration. |
| `webapp/README.md` | Reserved directory marker for Milestone M3 React/TypeScript dashboard UI. |
| `docs/M1_M2_VERIFICATION.md` | This verification record. |

## 2. Files Modified in `project131_dev/`
- `src/graph/graph_builder.py` (Patch 1)
- `src/prediction/prefix_features.py` (Patch 2)
- `src/analysis/repository_analyzer.py` (Patch 3)
- `src/main.py` (Patch 3)

## 3. Files Preserved Unchanged
- **Original GitHub repo (`https://github.com/gantasrinivasarao96/project131`):** Completely untouched; zero commits or pushes.
- **`project131_ref/`:** `git status --short` is completely empty (HEAD `3830d7f060af6788d29fcbb01bd3b26bfdd766ee`).
- **AI Studio frontend starter files:** `src/App.tsx`, `src/main.tsx`, `src/index.css`, `vite.config.ts`, `tsconfig.json`, `index.html`, `metadata.json` all preserved unchanged.
- **Minimal root config updates:** `package.json` updated only `"dev"`/`"start"` scripts + added `multer`/`@types/multer`; `.env.example` appended non-secret backend variables; `.gitignore` appended `database/*.db*`, `database/reports/`, `__pycache__/`.

## 4. Patches Applied (to `project131_dev/` ONLY)
Base commit verified: `3830d7f060af6788d29fcbb01bd3b26bfdd766ee`  
Recoverable baseline tag: `baseline-3830d7f`  
Branch: `dev/phase2-m1`

1. `0001-fix-graph-builder-relative-imports.patch`
2. `0002-fix-prefix-features-python3112-tarfile.patch`
3. `0003-fix-excluded-dirs-analyzer-and-cli.patch`

## 5. Milestone M1 — Engine Test Comparison (`ref` vs `dev`)

| Suite | `project131_ref/` (Baseline) | `project131_dev/` (Patched) | Notes |
|---|---|---|---|
| `unittest` (11 tests across 3 files) | 7 passed, **4 errors** | **11 passed, 0 errors** | Fixed Python 3.11.2 `tarfile filter="data"` crash. |
| Plain `test_*()` (62 tests across 17 files) | 55 passed, **7 failed** | **60 passed, 2 failed** | Fixed all 5 relative-import failures in `test_graph.py`. Remaining 2 failures are **environment-dependent** (`test_static_analysis`, `test_json_report`) because `ruff`/`bandit` are not installed in this container. |
| `proposed_patches/test_proposed_patches.py` (5 tests) | — | **5 passed, 0 failed** | Covers sibling-package collision, excluded dirs, tarfile traversal/symlink safety. |
| `demo_project` JSON exact parity | Baseline | **Exact match (`True`)** | Identical top-level keys and values. |
| Relative-import + `.venv` fixture | `file_count: 4`, `edges: []` | **`file_count: 3`, `edges: 2`** | `.venv/vendor.py` excluded; relative edges resolved. |

## 6. Milestone M2 — Live API Endpoint Test Results

Tested live against running Express gateway (`http://127.0.0.1:3000`, Mode A `local_python`) and controlled allowlisted `backend/cli_bridge.py`:

| Endpoint | Test Case | Result | Status |
|---|---|---|---|
| `GET /api/health` | Runtime & tool diagnostics | `200 OK` (`mode: local_python`, `python: 3.11.2`, `ruff: false`, `bandit: false`, `git: true`, `gemini: true`) | **PASS** |
| `POST /api/analyze/sample` | Built-in `demo_project` | `201 Created` (`files: 3, nodes: 3, edges: 2`, saved to SQLite + `reports/*.json`) | **PASS** |
| `POST /api/analyze/zip` | Valid ZIP w/ relative imports, cycle & `.venv` | `201 Created` (`files: 4, nodes: 4, edges: 4, cycles: 1`, `ruff/bandit: unavailable`) | **PASS** |
| `POST /api/analyze/zip` | Invalid non-ZIP bytes (`fake.zip`) | `400 Bad Request` (`invalid_zip`) | **PASS** |
| `POST /api/analyze/zip` | Path traversal ZIP (`../escape.py`) | `400 Bad Request` (`Unsafe ZIP entry path`) | **PASS** |
| `POST /api/analyze/impact` | `database.py` on `demo_project` | `200 OK` (`direct: ["auth.py"]`, `transitive: ["main.py"]`) | **PASS** |
| `POST /api/analyze/impact` | Unknown module | `400 Bad Request` | **PASS** |
| `POST /api/analyze/history` | Disabled default (`ALLOW_LOCAL_PATHS=false`) | `403 Forbidden` | **PASS** |
| `POST /api/analyze/history` | Allowlisted temp Git repo via `cli_bridge.py` | `2 commits`, `1 candidate` (`needs_review`) | **PASS** |
| `POST /api/analyze/commit` | Disabled default (`ALLOW_LOCAL_PATHS=false`) | `403 Forbidden` | **PASS** |
| `POST /api/analyze/commit` | Allowlisted temp Git repo via `cli_bridge.py` | Inspected commit, `label_source: manual_reviewer` | **PASS** |
| `POST /api/analyze/prefix-features` | Disabled default (`ALLOW_LOCAL_PATHS=false`) | `403 Forbidden` | **PASS** |
| `POST /api/analyze/prefix-features` | Allowlisted temp Git repo via `cli_bridge.py` | Extracted pre-fix features on Python `3.11.2` (`feature_file_count: 1`) | **PASS** |
| `GET /api/reports/{id}/json` | Compatible JSON download | `200 OK`, original Project 131 JSON structure | **PASS** |
| `GET /api/reports/{id}/html` | Escaped HTML download w/ `<script>` in repo name | `200 OK`, `<script>` escaped as `&lt;script&gt;` | **PASS** |
| `GET /api/analyses` & `DELETE` | List + delete metadata + report file cleanup | `200 OK` / `204 No Content` | **PASS** |
| `POST /api/analyses/{id}/commit-reviews` | Persist manual reviewer label | `201 Created` | **PASS** |
| `POST /api/explain` | Optional server-side Gemini explanation | `200 OK` (`gemini-helium`, grounded in JSON) | **PASS** |

## 7. Docker Build & FastAPI Status (Honest Disclosure)
- `docker` is **not installed** in this container, and `fastapi`/`uvicorn`/`ruff`/`bandit` are **not installed** in this container's Python (`pip` is absent).
- Therefore:
  - `backend/app.py`, `backend/db.py`, `backend/schemas.py`, `backend/cli_bridge.py`, `backend/extensions/html_report.py`, and `backend/extensions/modernization.py` were verified via `python3 -m py_compile` (**PASS**).
  - `backend/db.py` was additionally verified at runtime with Python stdlib `sqlite3` (**PASS**).
  - `backend/Dockerfile` could **not** be built inside this container; it must be built and live-tested in an environment with Docker (commands in `backend/README.md`).

## 8. SQLite Verification
- Database file: `database/project131_history.db` (gitignored), reports stored as immutable JSON files in `database/reports/<uuid>.json`.
- Verified `analyses` columns contain metadata + `report_path` only (no `source_code` or ZIP blob columns).
- Verified `manual_commit_reviews` persists reviewer-supplied labels (`confirmed` / `rejected` / `uncertain`).
- Verified deletion removes both SQLite row and referenced JSON report file.

## 9. Remaining Limitations & Environment Notes
- `ruff` and `bandit` are absent in the Google AI Studio runtime — Mode A honestly reports them as `"unavailable"` and skips fabricating findings. Deploy `backend/Dockerfile` and set `PYTHON_API_URL` for full Ruff/Bandit execution.
- `node:sqlite` emits an `ExperimentalWarning` on Node 22.24.0; works reliably with zero native addons.
- `project131_dev/` still preserves the original engine limitation that static-analysis `file_args` passes all Python files on the command line (can hit `ARG_MAX` on huge repos).
- FastAPI live HTTP tests (`pytest` + `httpx`) should be executed after Docker build.
- Frontend dashboard (Milestone M3) has **not** started yet.

## 10. How to Run
- **Development (Mode A — works immediately here):** `npm run dev` (starts Express + Vite on `http://localhost:3000`).
- **Production FastAPI backend (Docker):** See `backend/README.md` (`docker build -f backend/Dockerfile -t project131-backend:0.2.0 .`), then set `PYTHON_API_URL=http://127.0.0.1:8000` for Mode B.
