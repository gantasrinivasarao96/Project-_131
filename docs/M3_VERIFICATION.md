# Milestone M3 — Core Dashboard UI Verification Report

**Project:** Automated Code Review and Defect Prediction via Graph-based Dependency Analysis for Refactoring, Applied to Enterprise Legacy System Modernization  
**Status:** Milestone M3 Complete (Pages 1–9 & Page 13) — Awaiting Approval Before Milestone M4 (Pages 10–12)  
**Date:** 2026-12-29

---

## 1. Exact 10 Pages Implemented (inside `/webapp/`)

| # | Page Name | Route Hash | File | Real Backend Endpoint(s) |
|---|---|---|---|---|
| 1 | **Overview Dashboard** | `#/overview` | `webapp/pages/OverviewPage.tsx` | `GET /api/analyses`, `GET /api/analyses/:id`, `DELETE /api/analyses/:id`, `POST /api/analyze/sample`, `GET /api/reports/:id/{json,html}` |
| 2 | **Repository Upload** | `#/upload` | `webapp/pages/UploadPage.tsx` | `POST /api/analyze/zip`, `POST /api/analyze/sample`, `GET /api/health` |
| 3 | **Analysis & Code Metrics** | `#/metrics` | `webapp/pages/MetricsPage.tsx` | Active `AnalysisRecord.report.{code_metrics, graph_metrics, parse_errors}` |
| 4 | **Dependency Graph Explorer** | `#/graph` | `webapp/pages/GraphPage.tsx` | Active `AnalysisRecord.report.{dependency_graph, graph_metrics, dependency_cycles}`, optional `POST /api/explain` |
| 5 | **Static Analysis (Ruff)** | `#/quality` | `webapp/pages/QualityPage.tsx` | Active `AnalysisRecord.report.static_analysis.ruff` (honestly displays `unavailable` when absent) |
| 6 | **Security Analysis (Bandit)** | `#/security` | `webapp/pages/SecurityPage.tsx` | Active `AnalysisRecord.report.static_analysis.bandit`, optional `POST /api/explain` |
| 7 | **Review-Risk Assessment** | `#/risk` | `webapp/pages/RiskPage.tsx` | Active `AnalysisRecord.report.{risk_baseline, structural_risk}`, optional `POST /api/explain` |
| 8 | **Change-Impact Explorer** | `#/impact` | `webapp/pages/ImpactPage.tsx` | `POST /api/analyze/impact` (live recomputation on stored graph) |
| 9 | **Refactoring Recommendations** | `#/refactoring` | `webapp/pages/RefactoringPage.tsx` | Active `AnalysisRecord.report.refactoring_recommendations`, optional `POST /api/explain` |
| 13 | **Settings & Engine Diagnostics** | `#/settings` | `webapp/pages/SettingsPage.tsx` | `GET /api/health` |

**Not implemented in M3 (shown as locked upcoming items in sidebar):**
- Page 10: Historical Defect Analysis (M4)
- Page 11: Legacy Modernization Insights (M4)
- Page 12: Reports & History Console (M4)

---

## 2. Files Created & Modified

### Created (all UI strictly inside `/webapp/`)
- `webapp/types/project131.ts`
- `webapp/services/api.ts`
- `webapp/context/AnalysisContext.tsx`
- `webapp/components/AppShell.tsx`
- `webapp/components/StateViews.tsx`
- `webapp/components/ExplainDrawer.tsx`
- `webapp/components/DependencyGraphCanvas.tsx`
- `webapp/pages/OverviewPage.tsx`
- `webapp/pages/UploadPage.tsx`
- `webapp/pages/MetricsPage.tsx`
- `webapp/pages/GraphPage.tsx`
- `webapp/pages/QualityPage.tsx`
- `webapp/pages/SecurityPage.tsx`
- `webapp/pages/RiskPage.tsx`
- `webapp/pages/ImpactPage.tsx`
- `webapp/pages/RefactoringPage.tsx`
- `webapp/pages/SettingsPage.tsx`
- `webapp/DashboardApp.tsx`
- `docs/M3_VERIFICATION.md` (this report)

### Minimally Modified Root Entry Files
- `src/App.tsx` — thin mount rendering `<DashboardApp />` from `../webapp/DashboardApp`.
- `index.html` — synced `<title>`/`<meta>` with `metadata.json` and loaded `Plus Jakarta Sans`, `DM Sans`, and `IBM Plex Mono` fonts.
- `metadata.json` — set official Project 131 name & description (preserved `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API`).
- `src/index.css` — Tailwind v4 typography tokens and `tabular-nums` helper.

### Preserved Unchanged During M3
- `project131_ref/` (`git status --short` clean at `3830d7f060af6788d29fcbb01bd3b26bfdd766ee`).
- `project131_dev/` (still contains only the 4 files from the 3 approved M1 patches).
- Original GitHub repository (`https://github.com/gantasrinivasarao96/project131`) — untouched.
- `backend/`, `database/schema.sql`, `database/db.ts`, `server/`, and `server.ts` — untouched during M3.

---

## 3. Environment Configuration Findings (Verified from `server/config.ts`)

**No custom environment variables are required** to run local development (`local_python` mode) in this environment. Verified defaults:

| Variable | Default in `server/config.ts` | Required for Local Dev? | Purpose |
|---|---|---|---|
| `PORT` | `3000` | No | Express + Vite listen port |
| `PYTHON_BIN` | `python3` | No | Python executable for Mode A bridge |
| `PROJECT131_ENGINE_DIR` | `./project131_dev` | No | Path to preserved patched dev engine |
| `PROJECT131_DATA_DIR` | `./database` | No | SQLite DB & JSON reports directory |
| `MAX_UPLOAD_MB` | `25` | No | HTTP ZIP upload size limit |
| `ANALYSIS_TIMEOUT_MS` | `120000` | No | Subprocess / proxy timeout |
| `ALLOW_LOCAL_PATHS` | `false` | No | Keeps local Git path endpoints disabled by default |
| `PYTHON_API_URL` | `null` (unset) | Optional (Prod Mode B) | URL of Dockerized FastAPI container for Ruff/Bandit |
| `GEMINI_API_KEY` | AI Studio Secret | Optional | Enables server-side `POST /api/explain` explanations |
| `ALLOWED_REPO_ROOTS` | `""` | Optional | Directory allowlist if `ALLOW_LOCAL_PATHS=true` |

No secret values are rendered, stored, or editable in the frontend UI.

---

## 4. Verification & Test Results

| Check | Result | Evidence |
|---|---|---|
| TypeScript (`tsc --noEmit`) | **PASS** | `Linting completed successfully` |
| Production Build (`vite build`) | **PASS** | `Build succeeded - the applet is compiled` |
| Live Vite HTML serving (`GET /`) | **PASS** | `200 OK`, title `Project 131 — Legacy Code Analyzer`, `/src/main.tsx` mounted |
| `GET /api/health` contract | **PASS** | `200 OK` (`mode: local_python`, `python: 3.11.2`, `ruff: false`, `bandit: false`) |
| `POST /api/analyze/sample` | **PASS** | `201 Created`, `demo_project` (`files: 3`, `label: review_priority_not_defect_probability`) |
| `POST /api/analyze/zip` | **PASS** | `201 Created`, multi-module fixture w/ relative imports, cycle, >300 LOC file, and `.venv/` excluded (`files: 5`, `cycles: 1`, `recs: 2`) |
| `POST /api/analyze/impact` | **PASS** | `200 OK` (`direct_dependents: ["auth.py"]`, `transitive_dependents: ["main.py"]`, `impact_count: 2`) |
| `GET /api/analyses`, `/report/json`, `/report/html` | **PASS** | `200 OK`, original JSON schema preserved, escaped HTML returned |
| Cleanup (`DELETE /api/analyses/:id`) | **PASS** | Test records deleted; SQLite left clean for first user run |
| `project131_ref/` integrity | **PASS** | `git status --short` empty |
| `project131_dev/` integrity | **PASS** | Only the 4 approved M1 patch files modified |

---

## 5. Honest Limitations & Unfinished Work
- **Browser screenshot capture:** Headless browser/screenshot automation is not available in this container; visual layout was verified via strict responsive Tailwind layout design, clean semantic markup, and live Vite serving checks. Please inspect the live preview on desktop and mobile widths.
- **Ruff & Bandit:** Unavailable in this container's Mode A `local_python` runtime; Pages 5 and 6 explicitly display `"unavailable"` with zero fabricated findings.
- **Docker / Production FastAPI:** Still unverified inside this container (Docker, FastAPI, Uvicorn, Ruff, Bandit are not installed here).
- **Upcoming Milestone M4:** Pages 10 (Historical Defect Analysis), 11 (Legacy Modernization Insights), and 12 (Full Reports & History Console) are intentionally **not** implemented yet and await your approval.

---

## 6. Live Preview Bug Report Resolution (Pre-M4)

**Reported Issue:** In the live preview UI, built-in sample analysis (`POST /api/analyze/sample`) and health check (`GET /api/health`) succeeded, but uploading `project131_test_repository.zip` (2 KB) displayed `"Failed to fetch"`. Ruff and Bandit also showed as `unavailable`.

### 6.1 ZIP Upload Diagnosis & Reproduction Evidence

Every layer accessible inside this environment was inspected and tested:
- **Frontend URL & `FormData` contract (`webapp/services/api.ts`):** Sends relative `POST /api/analyze/zip`, appends the file under field name `"file"` matching Express `upload.single("file")`, and does **not** manually override the `Content-Type` multipart boundary.
- **Express & Vite server (`server.ts`, `vite.config.ts`):** Single Express server on port `3000` (`tsx server.ts`) mounts `/api/*` routes before Vite middleware. Container nginx on port `8080` proxies `/` to `localhost:3000` with `client_max_body_size 32M`.
- **Server-side reproduction results (synthetic `project131_test_repository.zip` fixtures):**
  - `POST http://127.0.0.1:3000/api/analyze/zip` — **201 Created** across `application/zip`, `application/x-zip-compressed`, `application/octet-stream`, no file-part `Content-Type`, empty/present `changed_module`, trailing slash `/api/analyze/zip/`, spaces/parentheses filenames, UTF-8 README fixture (820–849 B), `Transfer-Encoding: chunked`, `Expect: 100-continue`, Node `fetch(FormData)`, and simulated browser `Origin`/`Referer`/`Sec-Fetch-*` headers.
  - `POST http://127.0.0.1:8080/api/analyze/zip` (through container nginx) — **201 Created** with both `application/zip` and `application/x-zip-compressed`.
  - Negative cases — invalid ZIP bytes (`400 invalid_zip`), path traversal `../escape.py` (`400 invalid_request`), Windows backslash entry (`400 invalid_request`), and macOS `__MACOSX` binary metadata (`400 invalid_request`) all returned clean JSON errors without crashing or resetting the connection.
- **Honest root-cause finding:** The `"Failed to fetch"` error could **not** be reproduced server-side or through container nginx. Backend routing, port binding, `multer` field name, multipart boundary handling, and ZIP extraction are confirmed working. In Chromium inside the AI Studio preview iframe, `"Failed to fetch"` on `POST /api/analyze/zip` indicates a browser- or edge-layer abort before an HTTP response is received (e.g., stale OS `File` handle / `ERR_UPLOAD_FILE_CHANGED`, sandboxed picker stream failure, or preview-proxy handling of `multipart/form-data`). Because the browser DevTools network error status is not visible from inside this container, no unverified server-side change was made.

### 6.2 Exact Frontend Fixes Applied (Zero Changes to `server.ts`, `backend/`, `project131_dev/`, or `project131_ref/`)

1. **`webapp/services/api.ts` (`analyzeZip`):**
   - Buffers the selected `File` via `await file.arrayBuffer()` **before** starting `fetch`, then wraps the bytes in `new Blob([fileBytes], { type: "application/zip" })` with the original `file.name` (eliminates live file-handle read failures during upload and normalizes the part MIME type).
   - Explicitly sets `credentials: "same-origin"` and `headers: { Accept: "application/json" }` to match the rest of the API client.
   - Translates local file-read failures (`file_read_error`) and browser network aborts (`network_error`) into clear messages identifying `POST /api/analyze/zip` instead of raw `"Failed to fetch"`.
2. **`webapp/pages/UploadPage.tsx`:**
   - Updated file input `accept` to `.zip,application/zip,application/x-zip-compressed`.
   - Reset `inputRef.current.value = ""` and `localError` on **Clear** so re-selecting the exact same ZIP file triggers `onChange`.

**If `"Failed to fetch"` still occurs in the live preview:** check the browser DevTools **Network** tab for the failed `POST /api/analyze/zip` request (exact status code or `net::ERR_*` error) so we can verify whether the Cloud Run / AI Studio preview edge is blocking `multipart/form-data` specifically.

### 6.3 Change-Impact Direction Verification

Verified directly against the stored `demo_project` analysis (`main.py -> auth.py -> database.py`, edges `{"source": "auth.py", "target": "database.py"}` and `{"source": "main.py", "target": "auth.py"}`):
- `POST /api/analyze/impact` with `changed_module: "database.py"` → `direct_dependents: ["auth.py"]`, `transitive_dependents: ["main.py"]`, `impact_count: 2` (**PASS**).
- `POST /api/analyze/impact` with `changed_module: "auth.py"` → `direct_dependents: ["main.py"]`, `transitive_dependents: []`, `impact_count: 1` (**PASS**).
- `POST /api/analyze/impact` with `changed_module: "main.py"` → `direct_dependents: []`, `transitive_dependents: []`, `impact_count: 0` (**PASS**).
- UI mapping verified in `webapp/pages/ImpactPage.tsx` and `webapp/components/DependencyGraphCanvas.tsx`: arrows render `source -> target` (importer → imported); target node is blue (`#eff6ff`/`#1d4ed8`), direct dependents are amber (`#fef3c7`/`#d97706`), transitive dependents are pale yellow (`#fefce8`/`#ca8a04`).

### 6.4 Ruff & Bandit Setup in a Supported Environment (Unverified Here)

Neither `pip`, `ruff`, `bandit`, `fastapi`, `uvicorn`, nor `docker` is installed in this AI Studio container, so Ruff/Bandit execution remains **unverified** here and Pages 5–6 honestly display `unavailable`.

From `backend/Dockerfile`, `backend/requirements.txt`, and `backend/README.md`:
- `backend/requirements.txt` pins `ruff>=0.8.0` and `bandit>=1.8.0` (alongside `fastapi>=0.115.0,<1.0.0`, `uvicorn[standard]>=0.32.0,<1.0.0`, `python-multipart>=0.0.12,<1.0.0`, `pydantic>=2.9.0,<3.0.0`, `pytest>=8.3.0`, `httpx>=0.27.0`).
- `backend/Dockerfile` uses `python:3.12-slim`, installs `git`, runs `pip install --no-cache-dir -r /app/backend/requirements.txt`, copies `project131_dev/`, `backend/`, and `database/schema.sql`, and starts `uvicorn backend.app:app --host 0.0.0.0 --port 8000` on port `8000`.

To run Ruff and Bandit in a supported external Docker host (from workspace root):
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
Then set `PYTHON_API_URL=http://127.0.0.1:8000` in the Express gateway environment to switch from Mode A (`local_python`) to Mode B (`remote_fastapi`). Or in a local Python 3.12 venv:
```bash
pip install -r backend/requirements.txt
ruff --version && bandit --version
uvicorn backend.app:app --host 127.0.0.1 --port 8000
```
*Note: Do not treat Ruff, Bandit, or Docker FastAPI as verified until executed in that external environment.*

### 6.5 Regression Test Summary (Re-run After Frontend Fix)

| Check | Result | Evidence |
|---|---|---|
| TypeScript (`npm run lint` / `tsc --noEmit`) | **PASS** | `Linting completed successfully` |
| Vite production build (`npm run build`) | **PASS** | `Build succeeded - the applet is compiled` |
| `project131_dev/` `unittest` (`test_code_metrics`, `test_graph_builder`, `test_prefix_features`) | **PASS (11/11)** | `Ran 11 tests in 0.587s - OK` |
| `proposed_patches/test_proposed_patches.py` | **PASS (5/5)** | `Ran 5 tests in 0.014s - OK` |
| `project131_dev/` plain test functions | **60/62 PASS** | Only 2 env-dependent failures: `test_json_report.py::test_json_report` & `test_static_analysis.py::test_static_analysis` (`ruff`/`bandit` `unavailable`) |
| `GET /api/health` | **PASS** | `200 OK` (`mode=local_python`, `python=3.11.2`, `ruff=False`, `bandit=False`) |
| `POST /api/analyze/sample` | **PASS** | `201 Created` (`files=3`, `nodes=3`, `edges=2`, `cycles=0`) |
| `POST /api/analyze/impact` (`database.py`) | **PASS** | `200 OK` (`direct=['auth.py']`, `transitive=['main.py']`) |
| `POST /api/analyze/zip` (`:3000` & `:8080`) | **PASS** | `201 Created` (820 B fixture, `files=3`, `nodes=3`, `edges=2`) |
| `POST /api/analyze/zip` (negative tests) | **PASS** | `400 invalid_zip` (bad bytes), `400 invalid_request` (path traversal) |
| `GET /api/reports/:id/json` & `/html` | **PASS** | `200 OK`, original JSON schema preserved, HTML `Content-Disposition` attachment |
| HTML report XSS escaping unit check | **PASS** | `<script>alert(1)</script>` escaped to `&lt;script&gt;alert(1)&lt;/script&gt;` |
| SQLite cleanup | **PASS** | Synthetic test records deleted; user's existing sample record (`84713b93-529f-4e07-b100-0ca74f87a168`) preserved |
| `project131_ref/` integrity | **PASS** | `git status --short` empty |
| `project131_dev/` integrity | **PASS** | Only the 4 approved M1 patch files modified |

