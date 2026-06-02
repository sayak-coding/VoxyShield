"""Jobs router — poll Celery task status."""

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.db.models import Detection, User
from app.models.schemas import JobStatus
from app.dependencies import get_current_user
from app.core.exceptions import JobNotFound, Forbidden

router = APIRouter()


@router.get("/{job_id}", response_model=JobStatus)
async def get_job_status(
    job_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Poll the status of an async detection job."""
    result = await db.execute(
        select(Detection).where(Detection.job_id == job_id)
    )
    detection = result.scalar_one_or_none()
    if not detection:
        raise JobNotFound(job_id)
    if detection.user_id != current_user.id and not current_user.is_superuser:
        raise Forbidden()

    return JobStatus(
        job_id=job_id,
        status=detection.status,
        result=detection if detection.status == "completed" else None,
        error=detection.error_message,
        created_at=detection.created_at,
        completed_at=detection.completed_at,
    )
