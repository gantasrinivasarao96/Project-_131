"""Pydantic request and response models for the Project 131 FastAPI backend."""

from typing import Any, Literal

from pydantic import BaseModel, Field


class ImpactRequest(BaseModel):
    analysis_id: str | None = None
    dependency_graph: dict[str, Any] | None = None
    changed_module: str = Field(..., min_length=1, max_length=512)


class HistoryRequest(BaseModel):
    path: str = Field(..., min_length=1, max_length=1024)
    max_commits: int = Field(default=500, ge=1, le=5000)


class CommitInspectionRequest(BaseModel):
    path: str = Field(..., min_length=1, max_length=1024)
    commit_hash: str = Field(..., min_length=4, max_length=64)
    review_status: Literal["confirmed", "rejected", "uncertain"] = "uncertain"


class PrefixFeaturesRequest(BaseModel):
    path: str = Field(..., min_length=1, max_length=1024)
    fixing_commit: str = Field(..., min_length=4, max_length=64)


class CommitReviewCreateRequest(BaseModel):
    repository_name: str = Field(..., min_length=1, max_length=256)
    commit_hash: str = Field(..., min_length=4, max_length=64)
    review_status: Literal["confirmed", "rejected", "uncertain"]
    notes: str | None = Field(default=None, max_length=2000)
