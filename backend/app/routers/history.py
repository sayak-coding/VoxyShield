"""
History endpoints.
GET  /history         — paginated list of user's detections
GET  /history/stats   — aggregate stats
GET  /history/{id}    — single detection with explainability
DELETE /history/{id}  — soft-delete a detection
"""

import uuid
from fastapi import APIRouter, Depends, Query
from sqlalchemy import select, func, desc
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.db.models import Detection, User
from app.models.schemas import (
    DetectionListResponse, DetectionWithExplainability, DetectionStats
)
from app.dependencies import get_current_user, Pagination
from app.core.exceptions import DetectionNotFound, Forbidden

router = APIRouter()


@router.get("", response_model=DetectionListResponse)
async def list_detections(
    label: str | None = Query(None, description="Filter by 'human' or 'ai_generated'"),
    pagination: Pagination = Depends(),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return paginated detection history for the current user."""
    q = select(Detection).where(Detection.user_id == current_user.id)
    if label:
        q = q.where(Detection.label == label)

    count_q = select(func.count()).select_from(q.subquery())
    total = (await db.execute(count_q)).scalar_one()

    q = q.order_by(desc(Detection.created_at)).offset(pagination.offset).limit(pagination.page_size)
    rows = (await db.execute(q)).scalars().all()

    return DetectionListResponse(
        items=list(rows),
        total=total,
        page=pagination.page,
        page_size=pagination.page_size,
        has_next=(pagination.offset + pagination.page_size) < total,
    )


@router.get("/stats", response_model=DetectionStats)
async def detection_stats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Aggregate statistics for the current user's detections."""
    q = select(
        func.count().label("total"),
        func.sum(
            func.cast(Detection.label == "human", db.bind.dialect.type_descriptor(
                __import__("sqlalchemy").Integer
            ))
        ).label("human_count"),
        func.avg(Detection.confidence).label("avg_confidence"),
        func.avg(Detection.processing_ms).label("avg_ms"),
    ).where(Detection.user_id == current_user.id)

    # Simpler cross-DB approach
    all_q = select(Detection.label, Detection.confidence, Detection.processing_ms).where(
        Detection.user_id == current_user.id
    )
    rows = (await db.execute(all_q)).all()

    if not rows:
        return DetectionStats(
            total=0, human_count=0, ai_count=0,
            ai_percentage=0.0, avg_confidence=0.0, avg_processing_ms=0.0,
        )

    total = len(rows)
    human_count = sum(1 for r in rows if r.label == "human")
    ai_count = total - human_count
    avg_conf = sum(r.confidence for r in rows if r.confidence) / total
    avg_ms = sum(r.processing_ms for r in rows if r.processing_ms) / total

    return DetectionStats(
        total=total,
        human_count=human_count,
        ai_count=ai_count,
        ai_percentage=round(ai_count / total * 100, 1),
        avg_confidence=round(avg_conf, 4),
        avg_processing_ms=round(avg_ms, 1),
    )


@router.get("/{detection_id}", response_model=DetectionWithExplainability)
async def get_detection(
    detection_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get a single detection with full explainability data."""
    result = await db.execute(
        select(Detection).where(Detection.id == detection_id)
    )
    detection = result.scalar_one_or_none()
    if not detection:
        raise DetectionNotFound(str(detection_id))
    if detection.user_id != current_user.id and not current_user.is_superuser:
        raise Forbidden()
    return detection


@router.delete("/{detection_id}", status_code=204)
async def delete_detection(
    detection_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete a detection record."""
    result = await db.execute(
        select(Detection).where(Detection.id == detection_id)
    )
    detection = result.scalar_one_or_none()
    if not detection:
        raise DetectionNotFound(str(detection_id))
    if detection.user_id != current_user.id and not current_user.is_superuser:
        raise Forbidden()
    await db.delete(detection)

from fastapi.responses import StreamingResponse
from app.services.storage import get_audio_bytes, get_presigned_url

@router.get("/{detection_id}/audio-url")
async def get_audio_url(
    detection_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Detection).where(Detection.id == detection_id)
    )
    detection = result.scalar_one_or_none()
    if not detection:
        raise DetectionNotFound(str(detection_id))
    if detection.user_id != current_user.id:
        raise Forbidden()
    if not detection.audio_storage_key:
        raise AppException("Audio file not available", "NO_AUDIO", 404)
    url = get_presigned_url(detection.audio_storage_key, expires_seconds=300)
    return {"url": url}