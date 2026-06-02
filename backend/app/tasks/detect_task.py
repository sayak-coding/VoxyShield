"""
Celery task: run ML inference in background worker.
Updates Detection row in DB on completion.
"""

import uuid
import asyncio
from datetime import datetime, timezone
from celery import Task
from sqlalchemy import select
import structlog

from app.tasks.celery_app import celery_app
from app.core.config import settings

logger = structlog.get_logger()


class DetectionTask(Task):
    """Custom task base that loads models once per worker process."""
    _model_loader = None

    @property
    def model_loader(self):
        if self._model_loader is None:
            from app.ml.loader import ModelLoader
            self._model_loader = ModelLoader()
            asyncio.get_event_loop().run_until_complete(self._model_loader.load())
        return self._model_loader


@celery_app.task(
    bind=True,
    base=DetectionTask,
    name="app.tasks.detect_task.run_detection_task",
    max_retries=3,
    default_retry_delay=5,
)
def run_detection_task(
    self,
    audio_bytes: bytes,
    job_id: str,
    user_id: str,
    filename: str,
):
    """Run ML inference and update DB record."""
    from app.db.session import AsyncSessionLocal
    from app.db.models import Detection
    from app.services.inference import run_inference

    async def _run():
        async with AsyncSessionLocal() as db:
            # Mark as processing
            result_q = await db.execute(
                select(Detection).where(Detection.job_id == job_id)
            )
            detection = result_q.scalar_one_or_none()
            if detection:
                detection.status = "processing"
                await db.commit()

            try:
                result = await run_inference(
                    audio_bytes=audio_bytes,
                    model_loader=self.model_loader,
                    filename=filename,
                )
                if detection:
                    detection.label = result["label"]
                    detection.confidence = result["confidence"]
                    detection.cnn_score = result["cnn_score"]
                    detection.svm_score = result["svm_score"]
                    detection.ensemble_score = result["ensemble_score"]
                    detection.shap_values = result["shap_values"]
                    detection.feature_importance = result["feature_importance"]
                    detection.processing_ms = result["processing_ms"]
                    detection.duration_seconds = result["duration_seconds"]
                    detection.status = "completed"
                    detection.completed_at = datetime.now(timezone.utc)
                    await db.commit()

                logger.info("Async detection complete", job_id=job_id, label=result["label"])
                return result

            except Exception as exc:
                if detection:
                    detection.status = "failed"
                    detection.error_message = str(exc)
                    await db.commit()
                logger.error("Async detection failed", job_id=job_id, error=str(exc))
                raise

    try:
        loop = asyncio.get_event_loop()
        return loop.run_until_complete(_run())
    except Exception as exc:
        self.retry(exc=exc)
