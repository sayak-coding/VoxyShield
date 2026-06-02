"""
Object storage service (MinIO / S3 compatible).
Handles audio file upload, download, and URL generation.
"""

import io
import structlog
from minio import Minio
from minio.error import S3Error
from app.core.config import settings

logger = structlog.get_logger()

_client: Minio | None = None


def get_minio_client() -> Minio:
    global _client
    if _client is None:
        _client = Minio(
            endpoint=settings.MINIO_ENDPOINT,
            access_key=settings.MINIO_ROOT_USER,
            secret_key=settings.MINIO_ROOT_PASSWORD,
            secure=settings.MINIO_USE_SSL,
        )
        _ensure_buckets(_client)
    return _client


def _ensure_buckets(client: Minio):
    for bucket in [settings.MINIO_BUCKET_AUDIO, settings.MINIO_BUCKET_MODELS]:
        try:
            if not client.bucket_exists(bucket):
                client.make_bucket(bucket)
                logger.info("Bucket created", bucket=bucket)
        except S3Error as e:
            logger.warning("Bucket check failed", bucket=bucket, error=str(e))


async def upload_audio_to_storage(
    audio_bytes: bytes,
    detection_id: str,
    filename: str,
) -> str:
    """Upload audio bytes to MinIO. Returns storage key."""
    client = get_minio_client()
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "bin"
    key = f"detections/{detection_id}.{ext}"

    client.put_object(
        bucket_name=settings.MINIO_BUCKET_AUDIO,
        object_name=key,
        data=io.BytesIO(audio_bytes),
        length=len(audio_bytes),
        content_type="audio/wav",
    )
    logger.info("Audio uploaded", key=key, size=len(audio_bytes))
    return key


async def get_audio_bytes(storage_key: str) -> bytes:
    """Download audio bytes from MinIO."""
    client = get_minio_client()
    response = client.get_object(settings.MINIO_BUCKET_AUDIO, storage_key)
    try:
        return response.read()
    finally:
        response.close()
        response.release_conn()


def get_presigned_url(storage_key: str, expires_seconds: int = 3600) -> str:
    """Generate a presigned download URL accessible from the browser."""
    from datetime import timedelta
    from minio import Minio

    public_endpoint = settings.MINIO_PUBLIC_URL.replace("http://", "").replace("https://", "")

    # By explicitly defining the region, we prevent the client from making
    # an internal network call to localhost inside the Docker container.
    public_client = Minio(
        endpoint=public_endpoint,
        access_key=settings.MINIO_ROOT_USER,
        secret_key=settings.MINIO_ROOT_PASSWORD,
        secure=settings.MINIO_USE_SSL,
        region="us-east-1"  # <-- THIS PREVENTS THE CRASH
    )

    url = public_client.presigned_get_object(
        settings.MINIO_BUCKET_AUDIO,
        storage_key,
        expires=timedelta(seconds=expires_seconds),
    )

    return url



