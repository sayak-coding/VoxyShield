"""Pydantic request/response schemas."""

import uuid
from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, EmailStr, Field, ConfigDict


# ── Auth ───────────────────────────────────────────────────────

class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=100)
    full_name: Optional[str] = Field(None, max_length=255)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    email: str
    full_name: Optional[str]
    is_active: bool
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int


class RefreshRequest(BaseModel):
    refresh_token: str


# ── Detection ──────────────────────────────────────────────────

class DetectionResult(BaseModel):
    """Returned immediately after a synchronous detection."""
    id: uuid.UUID
    label: str                          # "human" | "ai_generated"
    confidence: float = Field(ge=0, le=1)
    cnn_score: Optional[float] = None
    svm_score: Optional[float] = None
    ensemble_score: Optional[float]
    processing_ms: int
    filename: Optional[str]
    duration_seconds: Optional[float]
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class DetectionWithExplainability(DetectionResult):
    shap_values: Optional[dict] = None
    feature_importance: Optional[dict] = None


class DetectionListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    label: str
    confidence: float
    filename: Optional[str]
    duration_seconds: Optional[float]
    processing_ms: Optional[int]
    status: str
    created_at: datetime


class DetectionListResponse(BaseModel):
    items: List[DetectionListItem]
    total: int
    page: int
    page_size: int
    has_next: bool


class DetectionStats(BaseModel):
    total: int
    human_count: int
    ai_count: int
    ai_percentage: float
    avg_confidence: float
    avg_processing_ms: float


# ── Jobs ───────────────────────────────────────────────────────

class JobSubmitted(BaseModel):
    job_id: str
    status: str = "pending"
    message: str = "Job submitted. Poll /jobs/{job_id} for status."


class JobStatus(BaseModel):
    job_id: str
    status: str           # pending | processing | completed | failed
    progress: Optional[int] = None
    result: Optional[DetectionResult] = None
    error: Optional[str] = None
    created_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None


# ── Health ─────────────────────────────────────────────────────

class HealthResponse(BaseModel):
    status: str
    version: str
    models_loaded: bool
    database: str
    redis: str
