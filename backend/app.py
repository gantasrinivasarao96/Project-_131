"""FastAPI service wrapping the preserved Project 131 development engine.

Deploy separately (via backend/Dockerfile) for full Ruff + Bandit execution.
Never executes uploaded repository source code.
"""

import asyncio
import os
import shutil
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse, Response

APP_ROOT = Path(__file__).resolve().parent.parent
ENGINE_DIR = Path(
    os.environ.get("PROJECT131_ENGINE_DIR", str(APP_ROOT / "project131_dev"))
).resolve()

if str(APP_ROOT) not in sys.path:
    sys.path.insert(0, str(APP_ROOT))
if str(ENGINE_DIR) not in sys.path:
    sys.path.insert(0, str(ENGINE_DIR))

from backend.cli_bridge import _collect_limitations, _resolve_allowlisted_repo
from backend.db import HistoryStore
from backend.extensions.html_report import render_html_report
from backend.extensions.modernization import build_modernization_insights
from backend.schemas import (
    CommitInspectionRequest,
    CommitReviewCreateRequest,
    HistoryRequest,
    ImpactRequest,
    PrefixFeaturesRequest,
)
from src.analysis.change_impact import analyze_change_impact
from src.analysis.repository_analyzer import analyze_repository
from src.ingestion.zip_ingestion import extract_source_zip
from src.main import _find_python_project
from src.prediction.defect_validation import inspect_commit
from src.prediction.historical_defects import extract_historical_commits
from src.prediction.prefix_features import extract_prefix_features

MAX_UPLOAD_MB = int(os.environ.get("MAX_UPLOAD_MB", "25"))
MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024
MAX_CONCURRENT_ANALYSES = int(os.environ.get("MAX_CONCURRENT_ANALYSES", "2"))
ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.environ.get("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
    if origin.strip()
]

app = FastAPI(
    title="Project 131 Analysis API",
    version="0.2.0",
    description=(
        "Automated Code Review & Defect Prediction backend wrapping the "
        "preserved Project 131 Python engine."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type", "Accept"],
)

store = HistoryStore()
analysis_semaphore = asyncio.Semaphore(MAX_CONCURRENT_ANALYSES)


def _tool_available(name: str) -> bool:
    env_bin = Path(sys.prefix) / "bin" / name
    return env_bin.is_file() or (shutil.which(name) is not None)


@app.get("/api/health")
async def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "mode": "remote_fastapi",
        "python_version": sys.version.split()[0],
        "engine_dir": str(ENGINE_DIR),
        "engine_available": (
            ENGINE_DIR / "src" / "analysis" / "repository_analyzer.py"
        ).is_file(),
        "ruff_available": _tool_available("ruff"),
        "bandit_available": _tool_available("bandit"),
        "git_available": _tool_available("git"),
        "max_upload_mb": MAX_UPLOAD_MB,
    }


@app.post("/api/analyze/zip", status_code=201)
async def analyze_zip(
    file: UploadFile = File(...),
    changed_module: str | None = Form(default=None),
) -> dict[str, Any]:
    filename = file.filename or "upload.zip"
    if not filename.lower().endswith(".zip"):
        raise HTTPException(status_code=400, detail="Only .zip archives are accepted.")

    async with analysis_semaphore:
        start = time.monotonic()
        with tempfile.TemporaryDirectory(prefix="p131_api_") as workspace:
            archive_path = Path(workspace) / "upload.zip"
            total_read = 0
            header = b""
            with archive_path.open("wb") as out:
                while True:
                    chunk = await file.read(1024 * 1024)
                    if not chunk:
                        break
                    if not header:
                        header = chunk[:4]
                    total_read += len(chunk)
                    if total_read > MAX_UPLOAD_BYTES:
                        raise HTTPException(
                            status_code=413,
                            detail=f"ZIP upload exceeds {MAX_UPLOAD_MB} MB limit.",
                        )
                    out.write(chunk)

            if total_read == 0 or not header.startswith((b"PK\x03\x04", b"PK\x05\x06")):
                raise HTTPException(
                    status_code=400,
                    detail="Uploaded file is not a valid ZIP archive.",
                )

            try:
                extracted = extract_source_zip(
                    archive_path, Path(workspace) / "extracted"
                )
                repo_root = _find_python_project(extracted)
                report = await asyncio.to_thread(
                    analyze_repository,
                    repo_root,
                    changed_module=changed_module or None,
                )
                report["repository"] = Path(filename).stem or report["repository"]
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc
            except (OSError, RuntimeError, TimeoutError) as exc:
                raise HTTPException(
                    status_code=500, detail=f"{type(exc).__name__}: {exc}"
                ) from exc

        duration_ms = int((time.monotonic() - start) * 1000)
        modernization = build_modernization_insights(report)
        limitations = _collect_limitations(report)
        return store.save_analysis(
            repository_name=report["repository"],
            source_type="zip",
            engine_mode="remote_fastapi",
            python_version=sys.version.split()[0],
            changed_module=changed_module or None,
            duration_ms=duration_ms,
            report=report,
            modernization=modernization,
            limitations=limitations,
        )


@app.post("/api/analyze/sample", status_code=201)
async def analyze_sample(changed_module: str | None = None) -> dict[str, Any]:
    sample_dir = ENGINE_DIR / "data" / "sample" / "demo_project"
    if not sample_dir.is_dir():
        raise HTTPException(status_code=404, detail="Built-in sample repository missing.")
    start = time.monotonic()
    try:
        report = await asyncio.to_thread(
            analyze_repository, sample_dir, changed_module=changed_module or None
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    duration_ms = int((time.monotonic() - start) * 1000)
    modernization = build_modernization_insights(report)
    limitations = _collect_limitations(report)
    return store.save_analysis(
        repository_name=report["repository"],
        source_type="sample",
        engine_mode="remote_fastapi",
        python_version=sys.version.split()[0],
        changed_module=changed_module or None,
        duration_ms=duration_ms,
        report=report,
        modernization=modernization,
        limitations=limitations,
    )


@app.post("/api/analyze/impact")
async def api_analyze_impact(req: ImpactRequest) -> dict[str, Any]:
    graph = req.dependency_graph
    if graph is None:
        if not req.analysis_id:
            raise HTTPException(
                status_code=400,
                detail="Provide either analysis_id or dependency_graph.",
            )
        record = store.get_analysis(req.analysis_id)
        if record is None:
            raise HTTPException(status_code=404, detail="Analysis not found.")
        graph = record["report"]["dependency_graph"]
    try:
        return analyze_change_impact(graph, req.changed_module)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/analyze/history")
async def api_analyze_history(req: HistoryRequest) -> dict[str, Any]:
    try:
        repo_root = _resolve_allowlisted_repo(req.path)
        return await asyncio.to_thread(
            extract_historical_commits, repo_root, max_commits=req.max_commits
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/analyze/commit")
async def api_analyze_commit(req: CommitInspectionRequest) -> dict[str, Any]:
    try:
        repo_root = _resolve_allowlisted_repo(req.path)
        return await asyncio.to_thread(
            inspect_commit,
            repo_root,
            req.commit_hash,
            review_status=req.review_status,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/analyze/prefix-features")
async def api_analyze_prefix_features(req: PrefixFeaturesRequest) -> dict[str, Any]:
    try:
        repo_root = _resolve_allowlisted_repo(req.path)
        return await asyncio.to_thread(
            extract_prefix_features, repo_root, req.fixing_commit
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/analyses")
async def list_analyses(
    limit: int = 20, offset: int = 0, search: str = ""
) -> dict[str, Any]:
    return store.list_analyses(limit=limit, offset=offset, search=search)


@app.get("/api/analyses/{analysis_id}")
async def get_analysis(analysis_id: str) -> dict[str, Any]:
    record = store.get_analysis(analysis_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Analysis not found.")
    return record


@app.delete("/api/analyses/{analysis_id}", status_code=204)
async def delete_analysis(analysis_id: str) -> Response:
    if not store.delete_analysis(analysis_id):
        raise HTTPException(status_code=404, detail="Analysis not found.")
    return Response(status_code=204)


@app.post("/api/analyses/{analysis_id}/commit-reviews", status_code=201)
async def create_commit_review(
    analysis_id: str, req: CommitReviewCreateRequest
) -> dict[str, Any]:
    record = store.get_analysis(analysis_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Analysis not found.")
    return store.save_commit_review(
        analysis_id=analysis_id,
        repository_name=req.repository_name,
        commit_hash=req.commit_hash,
        review_status=req.review_status,
        notes=req.notes,
    )


@app.get("/api/reports/{analysis_id}/json")
async def download_json_report(analysis_id: str) -> JSONResponse:
    record = store.get_analysis(analysis_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Report not found.")
    safe_name = "".join(
        ch if ch.isalnum() or ch in ("-", "_") else "_"
        for ch in record["repository_name"]
    )
    return JSONResponse(
        content=record["report"],
        headers={
            "Content-Disposition": f'attachment; filename="project131_{safe_name}.json"'
        },
    )


@app.get("/api/reports/{analysis_id}/html")
async def download_html_report(analysis_id: str) -> HTMLResponse:
    record = store.get_analysis(analysis_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Report not found.")
    safe_name = "".join(
        ch if ch.isalnum() or ch in ("-", "_") else "_"
        for ch in record["repository_name"]
    )
    return HTMLResponse(
        content=render_html_report(record),
        headers={
            "Content-Disposition": f'attachment; filename="project131_{safe_name}.html"'
        },
    )
