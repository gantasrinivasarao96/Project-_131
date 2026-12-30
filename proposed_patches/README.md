# Proposed Bug-Fix Patches for Project 131 (Review Only — NOT Applied)

> **Preservation notice:** None of these patches have been applied to your original GitHub repository (`https://github.com/gantasrinivasarao96/project131`) or to the read-only inspection copy (`/tmp/project131_inspect`). Each patch was validated with `git apply --check` against commit `3830d7f` and tested in a throwaway copy (`/tmp/p131_diffgen`, deleted after verification).

---

## Summary Table

| Patch File | Target File(s) | Severity | Status Before | Status in Throwaway Copy After Patch |
|---|---|---|---|---|
| `0001-fix-graph-builder-relative-imports.patch` | `src/graph/graph_builder.py` | **High (Regression)** | `test_graph.py`: 4 passed / 5 failed | `test_graph.py`: **9 passed / 0 failed** |
| `0002-fix-prefix-features-python3112-tarfile.patch` | `src/prediction/prefix_features.py` | **High (Crash on Python < 3.11.4)** | `test_prefix_features.py`: 3 passed / 4 errors | `test_prefix_features.py`: **7 passed / 0 errors** |
| `0003-fix-excluded-dirs-analyzer-and-cli.patch` | `src/analysis/repository_analyzer.py`, `src/main.py` | **Medium (Metric Contamination)** | Included `.venv/`, `node_modules/`, `build/`, `dist/` | Excludes `EXCLUDED_DIRS` consistently across CLI & analyzer |

---

## Patch 1 — `0001-fix-graph-builder-relative-imports.patch`

### Root Cause
In commit `6054df1` (`feat: integrate prefix defect prediction analysis`), `src/graph/graph_builder.py` was rewritten (93 insertions, 88 deletions) to introduce `EXCLUDED_DIRS`. That rewrite introduced three defects:
1. It called `_resolve_relative_import(module_name, imported, 0)` with `level` hardcoded to `0`. Because `_resolve_relative_import` returns `imported_module` unchanged when `level <= 0`, leading-dot imports emitted by `dependency_extractor.py` (e.g., `.simple`, `..common.helper`) never resolved.
2. It removed the fallback that resolves `from . import ATTR` / `from .. import PARENT_ATTR` to the nearest enclosing package initializer (`__init__.py`).
3. It changed `_module_names()` from stripping only a leading `src/` directory (`parts[0] == "src"`) to stripping **any** top-level directory (`if len(parts) > 1`), risking silent module-name collisions across sibling directories (e.g., `pkg_a/utils.py` and `pkg_b/utils.py` both registering `"utils"`).

### Exact Original Behavior
- Relative imports in `src/sample/helper.py` (`from .simple import add_one`), `src/sample/__init__.py` (`from . import simple`), `src/sample/sub/consumer.py` (`from ..common import helper`), and package attribute imports (`from . import SNIMissingWarning`, `from .. import PARENT_ATTRIBUTE`) all resolve to `set()` (missing edges).
- Any non-`src` top-level directory name is stripped to create an extra unprefixed alias in `module_to_file`.

### Proposed Change
- Restore the pre-`6054df1` `_resolve_relative_import(source_file, imported_module)` algorithm (computes `level` from leading dots and handles parent traversal safely).
- Restore `_resolve_package_initializer()` fallback to the enclosing `__init__.py` for relative attribute imports.
- Restrict prefix stripping in `_module_names()` strictly to `parts[0] == "src" and len(parts) > 1`.
- Preserve `EXCLUDED_DIRS` filtering and deterministic sorted output added in commits `6054df1` and `5b0a3ca`.

### Possible Side Effects
- Repositories that previously relied on accidental non-`src` top-level directory stripping (e.g., `app/utils.py` imported as `import utils` from outside `app/`) will no longer get that unintended alias. If a specific repo uses custom source roots (e.g., `lib/`), those should be configured explicitly in a future phase rather than silently stripping every first path segment.
- Increasing resolved relative edges will raise `in_degree`, `out_degree`, `edge_count`, cycle detection hits, and `risk_baseline` scores on repositories that use relative imports (this reflects true dependencies previously missed).
- Calling code that imported the private helper `_resolve_relative_import(module_name, imported_module, level)` with 3 positional arguments would break; it is internal (leading underscore) and not called elsewhere in the repository.

### Regression Verification
- Existing suite (`tests/test_graph.py`): all 9 tests pass (previously 5 failed).
- Existing suite (`tests/test_graph_builder.py`): passes (`EXCLUDED_DIRS` preserved).
- Additional standalone tests in `proposed_patches/test_proposed_patches.py`: sibling-package alias collision check and excluded-dir + relative-import combo.

---

## Patch 2 — `0002-fix-prefix-features-python3112-tarfile.patch`

### Root Cause
`src/prediction/prefix_features.py:219` calls `tar.extractall(snapshot, filter="data")`. The `filter` keyword argument was added in Python `3.11.4` (and `3.12+`). On Python `3.11.2` (the exact version in this environment), every valid call raises:
`TypeError: TarFile.extractall() got an unexpected keyword argument 'filter'`.

### Exact Original Behavior
- `test_prefix_features.py` passes only the 3 error-path tests (invalid hash, merge commit, root commit) and crashes on all 4 snapshot-extraction tests on Python `3.11.2`.

### Proposed Change
- Guard with `if hasattr(tarfile, "data_filter"):` to keep using the official `filter="data"` on Python `>= 3.11.4`.
- On older Python versions, skip symlinks (`issym()`), hard links (`islnk()`), and device files (`isdev()`), and verify every resolved member path stays inside `snapshot.resolve()` (raising `ValueError` on traversal) before calling `tar.extractall(snapshot, members=safe_members)`.

### Possible Side Effects
- Zero behavior change on Python `>= 3.11.4` or `3.12+` (production Docker target).
- On Python `< 3.11.4`, symlinks/hardlinks/device nodes inside `git archive` tarballs are intentionally skipped rather than extracted; repositories storing source files behind symlinks would omit those symlink entries during snapshot analysis (matching `zip_ingestion.py`'s safety posture).

### Regression Verification
- Existing suite (`tests/test_prefix_features.py`): **7/7 passed** on Python `3.11.2`.
- Additional standalone test in `proposed_patches/test_proposed_patches.py` verifies safe fallback rejects path traversal (`../escape.py`) and skips symlinks.

---

## Patch 3 — `0003-fix-excluded-dirs-analyzer-and-cli.patch`

### Root Cause
While `dependency_extractor.py`, `graph_builder.py`, and `static_analysis.py` all exclude `EXCLUDED_DIRS` (`.git`, `.venv`, `venv`, `__pycache__`, `.pytest_cache`, `.mypy_cache`, `.ruff_cache`, `site-packages`, `node_modules`, `build`, `dist`), two call sites still use unfiltered `rglob("*.py")`:
1. `src/analysis/repository_analyzer.py:33` — inflates `python_file_count`, `code_metrics`, and `parse_errors` with third-party/generated files.
2. `src/main.py:59` (`_find_python_project`) — can mistake a `.venv/` or `build/` directory for the project root or fail to detect an archive with no user Python files.

### Exact Original Behavior
- A repository containing `app.py` and `.venv/lib/pkg.py` reports `python_file_count: 2`, `code_metrics` for both files, and `dependency_graph.nodes: ["app.py"]` (inconsistent counts across the same JSON report!).
- A ZIP containing only `.venv/something.py` passes `_find_python_project()` even though zero user source files exist.

### Proposed Change
- Reuse `EXCLUDED_DIRS` from `src.graph.graph_builder` in both `src/analysis/repository_analyzer.py` and `src/main.py`.
- Filter `rglob("*.py")` by checking `not any(part in EXCLUDED_DIRS for part in path.relative_to(root).parts)`.

### Possible Side Effects
- `python_file_count` and `code_metrics` length will decrease on repositories that contain vendor/generated directories inside the root — this makes them consistent with `dependency_graph.nodes` and `static_analysis`.
- On very large repositories with huge `node_modules/` or `.venv/`, `rglob()` still traverses into those directories before filtering; a future performance optimization can replace `rglob()` with `os.walk()` pruning (matching `dependency_extractor.py`).
- Reuses `EXCLUDED_DIRS` from `graph_builder.py` (no duplication of the list).

### Regression Verification
- Additional standalone tests in `proposed_patches/test_proposed_patches.py` verify that `.venv/`, `node_modules/`, and `dist/` files are excluded from `python_file_count`, `code_metrics`, and `_find_python_project()`.

---

## How to Apply Safely (Only After Your Explicit Approval)

In a **separate development copy/branch** (never directly on your protected original `main` branch):

```bash
git checkout -b dev/phase2-integration
git apply --check /app/applet/proposed_patches/0001-fix-graph-builder-relative-imports.patch
git apply --check /app/applet/proposed_patches/0002-fix-prefix-features-python3112-tarfile.patch
git apply --check /app/applet/proposed_patches/0003-fix-excluded-dirs-analyzer-and-cli.patch
# Only after review:
git apply /app/applet/proposed_patches/0001-fix-graph-builder-relative-imports.patch
git apply /app/applet/proposed_patches/0002-fix-prefix-features-python3112-tarfile.patch
git apply /app/applet/proposed_patches/0003-fix-excluded-dirs-analyzer-and-cli.patch
```
