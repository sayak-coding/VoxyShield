"""
Celery application and async detection task.
"""

from celery import Celery
from app.core.config import settings

celery_app = Celery(
    "VoxyShield",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
    include=["app.tasks.detect_task"],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    result_expires=3600,
    task_routes={
        "app.tasks.detect_task.run_detection_task": {"queue": "detection"},
    },
)
