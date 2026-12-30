"""Controlled Python bridge for invoking the preserved Project 131 dev engine.

Used by the Node/Express development gateway (Mode A) via execFile with strict
argument arrays (no shell). Uses Python standard library only.
"""

import argparse
import json
import os
import shutil
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

BACKEND_DIR = Path(__file__).resolve().parent
APP_ROOT = BACKEND_DIR.parent
DEFAULT_ENGINE_DIR = Path(
    os.environ.get("PROJECT131_ENGINE_DIR", str(APP_ROOT / "project131_dev"))
).resolve()


def _configure_engine(engine_dir: Path) -> None:
    engine_str = str(engine_dir.resolve())
    if engine_str not in sys.path:
        sys.path.insert(0, engine_str)


def _check_tool(name: str) -> bool:
    env_bin = Path(sys.prefix) / "bin" / name
    return env_bin.is_file() or (shutil.which(name) is not None)


def _collect_limitations(report: dict[str, Any]) -> list[str]:
    limitations: list[str] = []
    static = report.get("static_analysis", {})
    ruff_status = static.get("ruff", {}).get("status")
    bandit_status = static.get("bandit", {}).get("status")
    if ruff_status == "unavailable":
        limitations.append("Ruff static analyzer is not installed in this runtime.")
    if bandit_status == "unavailable":
        limitations.append("Bandit security scanner is not installed in this runtime.")
    git_history = report.get("git_history", {})
    if git_history.get("status") == "unavailable":
        limitations.append(
            f"Git history analysis unavailable: {git_history.get('reason', 'not a Git repository')}."
        )
    if report.get("parse_errors"):
        limitations.append(
            f"{len(report['parse_errors'])} Python file(s) could not be parsed and were excluded from code metrics."
        )
    limitations.append(
        "Review-priority scores (0-4) are transparent heuristics, not defect probabilities or ML predictions."
    )
    limitations.append(
        "Dependency analysis covers static Python imports only; uploaded code is never executed."
    )
    return limitations


def _resolve_allowlisted_repo(raw_path: str) -> Path:
    if os.environ.get("ALLOW_LOCAL_PATHS", "false").lower() != "true":
        raise PermissionError(
            "Local repository path analysis is disabled. Set ALLOW_LOCAL_PATHS=true and ALLOWED_REPO_ROOTS."
        )
    allowed_raw = os.environ.get("ALLOWED_REPO_ROOTS", "").strip()
    if not allowed_raw:
        raise PermissionError(
            "ALLOWED_REPO_ROOTS is empty; local path analysis is denied."
        )
    target = Path(raw_path).expanduser().resolve()
    roots = [
        Path(entry).expanduser().resolve()
        for entry in allowed_raw.split(os.pathsep)
        if entry.strip()
    ]
    if not any(target == root or root in target.parents for root in roots):
        raise PermissionError("Requested path is outside ALLOWED_REPO_ROOTS.")
    if not target.is_dir():
        raise FileNotFoundError(f"Repository directory not found: {target}")
    return target


def _cmd_health(engine_dir: Path) -> dict[str, Any]:
    return {
        "status": "ok",
        "mode": "local_python",
        "python_version": sys.version.split()[0],
        "python_executable": sys.executable,
        "engine_dir": str(engine_dir),
        "engine_available": (engine_dir / "src" / "analysis" / "repository_analyzer.py").is_file(),
        "ruff_available": _check_tool("ruff"),
        "bandit_available": _check_tool("bandit"),
        "git_available": _check_tool("git"),
        "patches_applied_in_dev": [
            "0001-fix-graph-builder-relative-imports.patch",
            "0002-fix-prefix-features-python3112-tarfile.patch",
            "0003-fix-excluded-dirs-analyzer-and-cli.patch",
        ],
    }


def _cmd_analyze_zip(
    engine_dir: Path,
    zip_path: Path,
    changed_module: str | None,
    display_name: str | None,
) -> dict[str, Any]:
    _configure_engine(engine_dir)
    from backend.extensions.modernization import build_modernization_insights
    from src.analysis.repository_analyzer import analyze_repository
    from src.ingestion.zip_ingestion import extract_source_zip
    from src.main import _find_python_project

    start = time.monotonic()
    with tempfile.TemporaryDirectory(prefix="project131_bridge_") as workspace:
        extracted = extract_source_zip(zip_path, Path(workspace) / "extracted")
        repo_root = _find_python_project(extracted)
        report = analyze_repository(repo_root, changed_module=changed_module)
        if display_name:
            report["repository"] = Path(display_name).stem or report["repository"]
    duration_ms = int((time.monotonic() - start) * 1000)
    return {
        "python_version": sys.version.split()[0],
        "duration_ms": duration_ms,
        "report": report,
        "modernization": build_modernization_insights(report),
        "limitations": _collect_limitations(report),
    }


def _cmd_analyze_sample(
    engine_dir: Path,
    changed_module: str | None,
) -> dict[str, Any]:
    _configure_engine(engine_dir)
    from backend.extensions.modernization import build_modernization_insights
    from src.analysis.repository_analyzer import analyze_repository

    sample_dir = engine_dir / "data" / "sample" / "demo_project"
    if not sample_dir.is_dir():
        raise FileNotFoundError(f"Built-in sample not found: {sample_dir}")
    start = time.monotonic()
    report = analyze_repository(sample_dir, changed_module=changed_module)
    duration_ms = int((time.monotonic() - start) * 1000)
    return {
        "python_version": sys.version.split()[0],
        "duration_ms": duration_ms,
        "report": report,
        "modernization": build_modernization_insights(report),
        "limitations": _collect_limitations(report),
    }


def _cmd_analyze_impact(engine_dir: Path, payload: dict[str, Any]) -> dict[str, Any]:
    _configure_engine(engine_dir)
    from src.analysis.change_impact import analyze_change_impact

    graph = payload.get("dependency_graph")
    changed_module = payload.get("changed_module")
    if not isinstance(graph, dict) or not isinstance(changed_module, str):
        raise ValueError("dependency_graph (dict) and changed_module (str) are required.")
    return analyze_change_impact(graph, changed_module)


def _cmd_analyze_history(engine_dir: Path, payload: dict[str, Any]) -> dict[str, Any]:
    _configure_engine(engine_dir)
    from src.prediction.historical_defects import extract_historical_commits

    repo_root = _resolve_allowlisted_repo(str(payload.get("path", "")))
    max_commits = int(payload.get("max_commits", 500))
    return extract_historical_commits(repo_root, max_commits=max_commits)


def _cmd_analyze_commit(engine_dir: Path, payload: dict[str, Any]) -> dict[str, Any]:
    _configure_engine(engine_dir)
    from src.prediction.defect_validation import inspect_commit

    repo_root = _resolve_allowlisted_repo(str(payload.get("path", "")))
    commit_hash = str(payload.get("commit_hash", "")).strip()
    review_status = str(payload.get("review_status", "uncertain")).strip()
    return inspect_commit(repo_root, commit_hash, review_status=review_status)


def _cmd_analyze_prefix(engine_dir: Path, payload: dict[str, Any]) -> dict[str, Any]:
    _configure_engine(engine_dir)
    from src.prediction.prefix_features import extract_prefix_features

    repo_root = _resolve_allowlisted_repo(str(payload.get("path", "")))
    fixing_commit = str(payload.get("fixing_commit", "")).strip()
    return extract_prefix_features(repo_root, fixing_commit)


def _cmd_render_html(payload: dict[str, Any]) -> dict[str, Any]:
    from backend.extensions.html_report import render_html_report

    return {"html": render_html_report(payload)}


def main() -> int:
    # Ensure backend package is importable when invoked as script.
    if str(APP_ROOT) not in sys.path:
        sys.path.insert(0, str(APP_ROOT))

    parser = argparse.ArgumentParser(description="Project 131 controlled Python bridge")
    parser.add_argument(
        "command",
        choices=[
            "health",
            "analyze_zip",
            "analyze_sample",
            "analyze_impact",
            "analyze_history",
            "analyze_commit",
            "analyze_prefix",
            "render_html",
        ],
    )
    parser.add_argument("--engine-dir", type=Path, default=DEFAULT_ENGINE_DIR)
    parser.add_argument("--zip-path", type=Path)
    parser.add_argument("--display-name")
    parser.add_argument("--changed-module")
    args = parser.parse_args()

    engine_dir = args.engine_dir.resolve()
    try:
        if args.command == "health":
            result = _cmd_health(engine_dir)
        elif args.command == "analyze_zip":
            if not args.zip_path:
                raise ValueError("--zip-path is required for analyze_zip")
            result = _cmd_analyze_zip(
                engine_dir,
                args.zip_path.resolve(),
                args.changed_module or None,
                args.display_name or None,
            )
        elif args.command == "analyze_sample":
            result = _cmd_analyze_sample(engine_dir, args.changed_module or None)
        else:
            raw_stdin = sys.stdin.read()
            payload = json.loads(raw_stdin) if raw_stdin.strip() else {}
            if args.command == "analyze_impact":
                result = _cmd_analyze_impact(engine_dir, payload)
            elif args.command == "analyze_history":
                result = _cmd_analyze_history(engine_dir, payload)
            elif args.command == "analyze_commit":
                result = _cmd_analyze_commit(engine_dir, payload)
            elif args.command == "analyze_prefix":
                result = _cmd_analyze_prefix(engine_dir, payload)
            elif args.command == "render_html":
                result = _cmd_render_html(payload)
            else:
                raise ValueError(f"Unsupported command: {args.command}")
    except PermissionError as exc:
        print(json.dumps({"ok": False, "code": "forbidden", "message": str(exc)}))
        return 2
    except FileNotFoundError as exc:
        print(json.dumps({"ok": False, "code": "not_found", "message": str(exc)}))
        return 3
    except ValueError as exc:
        print(json.dumps({"ok": False, "code": "invalid_request", "message": str(exc)}))
        return 4
    except Exception as exc:
        print(
            json.dumps(
                {
                    "ok": False,
                    "code": "analysis_error",
                    "message": f"{type(exc).__name__}: {exc}",
                }
            )
        )
        return 1

    print(json.dumps({"ok": True, "data": result}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
