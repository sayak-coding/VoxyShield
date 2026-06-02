"""
Detection endpoints.
POST /detect/upload   — synchronous file upload + inference
POST /detect/async    — submit to Celery queue, return job_id
WS   /detect/stream   — real-time microphone stream
"""

import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, File, UploadFile, Query, WebSocket, WebSocketDisconnect, Request
from sqlalchemy.ext.asyncio import AsyncSession
import structlog

from app.db.session import get_db
from app.db.models import Detection, AuditLog
from app.ml.loader import ModelLoader
from app.models.schemas import DetectionResult, DetectionWithExplainability, JobSubmitted
from app.services.inference import run_inference
from app.services.storage import upload_audio_to_storage
from app.dependencies import get_current_user, get_model_loader
from app.core.config import settings
from app.core.exceptions import FileTooLarge, InvalidAudioFormat
from app.db.models import User

logger = structlog.get_logger()

router = APIRouter()

ALLOWED_CONTENT_TYPES = {
    "audio/wav", "audio/wave", "audio/x-wav",
    "audio/mpeg", "audio/mp3",
    "audio/ogg", "audio/flac",
    "audio/mp4", "audio/aac",
    "application/octet-stream",  # some browsers send this
}


@router.post("/upload", response_model=DetectionWithExplainability, status_code=201)
async def detect_upload(
    request: Request,
    file: UploadFile = File(...),
    explain: bool = Query(False, description="Include SHAP explainability values"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    model_loader: ModelLoader = Depends(get_model_loader),
):
    """
    Upload an audio file and get an immediate detection result.
    Supports wav, mp3, ogg, flac (max 50 MB).
    """
    # Validate content type
    ct = (file.content_type or "").lower()
    if ct not in ALLOWED_CONTENT_TYPES and not file.filename.lower().endswith(
        (".wav", ".mp3", ".ogg", ".flac", ".m4a", ".aac")
    ):
        raise InvalidAudioFormat(ct)

    # Read and size-check
    audio_bytes = await file.read()
    if len(audio_bytes) > settings.max_file_size_bytes:
        raise FileTooLarge(settings.MAX_FILE_SIZE_MB)

    # Run inference
    result = await run_inference(
        audio_bytes=audio_bytes,
        model_loader=model_loader,
        filename=file.filename,
        compute_shap=explain,
    )

    # Persist to DB
    detection = Detection(
        id=result["id"],
        user_id=current_user.id,
        filename=file.filename,
        file_size_bytes=len(audio_bytes),
        duration_seconds=result["duration_seconds"],
        label=result["label"],
        confidence=result["confidence"],
        cnn_score=result["cnn_score"],
        svm_score=result["svm_score"],
        ensemble_score=result["ensemble_score"],
        shap_values=result["shap_values"],
        feature_importance=result["feature_importance"],
        processing_ms=result["processing_ms"],
        status="completed",
        completed_at=datetime.now(timezone.utc),
    )
    db.add(detection)

    # Optionally store audio file
    try:
        storage_key = await upload_audio_to_storage(audio_bytes, str(result["id"]), file.filename)
        detection.audio_storage_key = storage_key
    except Exception as e:
        logger.warning("Audio storage failed (non-fatal)", error=str(e))

    db.add(AuditLog(
        user_id=current_user.id,
        action="detection.create",
        resource_type="detection",
        resource_id=str(result["id"]),
        ip_address=request.client.host if request.client else None,
        extra_data={"label": result["label"], "confidence": result["confidence"]},
    ))

    result["created_at"] = detection.completed_at
    return result


@router.post("/async", response_model=JobSubmitted, status_code=202)
async def detect_async(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Submit audio for async detection via Celery.
    Returns job_id immediately. Poll /jobs/{job_id} for result.
    Recommended for files > 10 seconds.
    """
    from app.tasks.detect_task import run_detection_task

    audio_bytes = await file.read()
    if len(audio_bytes) > settings.max_file_size_bytes:
        raise FileTooLarge(settings.MAX_FILE_SIZE_MB)

    job_id = str(uuid.uuid4())

    # Create pending detection record
    detection = Detection(
        id=uuid.UUID(job_id),
        user_id=current_user.id,
        filename=file.filename,
        file_size_bytes=len(audio_bytes),
        status="pending",
        job_id=job_id,
    )
    db.add(detection)
    await db.flush()

    # Dispatch Celery task
    run_detection_task.apply_async(
        args=[audio_bytes, job_id, str(current_user.id), file.filename],
        task_id=job_id,
    )

    return JobSubmitted(job_id=job_id)


@router.websocket("/stream")
async def detect_stream(
    websocket: WebSocket,
    token: str,
    request: Request,
):
    """
    WebSocket endpoint for real-time mic stream detection.
    Client sends audio chunks (bytes); server responds with JSON results.

    Protocol:
      Client → binary audio chunk (PCM 16kHz mono)
      Server → JSON { label, confidence, cnn_score, svm_score }
    """
    from app.core.security import decode_token
    from app.core.exceptions import Unauthorized

    # Auth via query param token
    try:
        payload = decode_token(token)
    except Exception:
        await websocket.close(code=1008, reason="Unauthorized")
        return

    model_loader: ModelLoader = request.app.state.model_loader
    await websocket.accept()
    logger.info("WebSocket stream opened", user=payload["sub"])

    audio_buffer = bytearray()
    CHUNK_SIZE = 16000 * 2 * 3  # 3 seconds of 16-bit PCM at 16kHz

    try:
        while True:
            chunk = await websocket.receive_bytes()
            audio_buffer.extend(chunk)

            if len(audio_buffer) >= CHUNK_SIZE:
                segment = bytes(audio_buffer[:CHUNK_SIZE])
                audio_buffer = audio_buffer[CHUNK_SIZE:]

                try:
                    result = await run_inference(
                        audio_bytes=segment,
                        model_loader=model_loader,
                        filename="stream",
                    )
                    await websocket.send_json({
                        "label": result["label"],
                        "confidence": result["confidence"],
                        "cnn_score": result["cnn_score"],
                        "svm_score": result["svm_score"],
                        "processing_ms": result["processing_ms"],
                    })
                except Exception as e:
                    await websocket.send_json({"error": str(e)})

    except WebSocketDisconnect:
        logger.info("WebSocket stream closed", user=payload["sub"])
