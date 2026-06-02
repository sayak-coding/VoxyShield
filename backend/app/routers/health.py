"""Health check router."""

from fastapi import APIRouter, Request
from sqlalchemy import text
from app.db.session import AsyncSessionLocal
from app.core.config import settings
from app.models.schemas import HealthResponse
import redis.asyncio as aioredis

router = APIRouter()


@router.get("", response_model=HealthResponse)
async def health_check(request: Request):
    db_status = "ok"
    redis_status = "ok"

    try:
        async with AsyncSessionLocal() as session:
            await session.execute(text("SELECT 1"))
    except Exception:
        db_status = "error"

    try:
        r = aioredis.from_url(settings.REDIS_URL)
        await r.ping()
        await r.aclose()
    except Exception:
        redis_status = "error"

    models_loaded = (
        hasattr(request.app.state, "model_loader")
        and request.app.state.model_loader.is_loaded
    )

    return HealthResponse(
        status="healthy" if db_status == "ok" and redis_status == "ok" else "degraded",
        version=settings.APP_VERSION,
        models_loaded=models_loaded,
        database=db_status,
        redis=redis_status,
    )
