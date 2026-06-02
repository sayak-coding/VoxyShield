"""
Central configuration — reads from environment / .env file
"""

from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import field_validator


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # ── App ─────────────────────────────────────────────
    APP_ENV: str = "development"
    APP_NAME: str = "VoxyShield"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = True
    SECRET_KEY: str = "change-me-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # ── Database ─────────────────────────────────────────
    DATABASE_URL: str = "postgresql+asyncpg://vduser:vdpassword@localhost:5432/voicedetector"
    DATABASE_URL_SYNC: str = "postgresql://vduser:vdpassword@localhost:5432/voicedetector"
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 20

    # ── Redis / Celery ────────────────────────────────────
    REDIS_URL: str = "redis://localhost:6379/0"
    CELERY_BROKER_URL: str = "redis://localhost:6379/1"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/2"

    # ── Storage ───────────────────────────────────────────
    MINIO_ENDPOINT: str = "localhost:9000"
    MINIO_ROOT_USER: str = "minioadmin"
    MINIO_ROOT_PASSWORD: str = "minioadmin"
    MINIO_BUCKET_AUDIO: str = "voice-audio"
    MINIO_BUCKET_MODELS: str = "ml-models"
    MINIO_USE_SSL: bool = False
    MINIO_PUBLIC_URL: str = "http://localhost:9000"


    # ── ML ────────────────────────────────────────────────
    ML_WEIGHTS_DIR: str = "./ml_weights"
    CNN_MODEL_PATH: str = "./ml_weights/cnn_v1.pt"
    SVM_MODEL_PATH: str = "./ml_weights/svm_v1.pkl"
    CNN_INPUT_SIZE: int = 128
    N_MFCC: int = 40
    SAMPLE_RATE: int = 16000
    AUDIO_DURATION_LIMIT_SECONDS: int = 60
    MAX_FILE_SIZE_MB: int = 50
    CONFIDENCE_THRESHOLD: float = 0.5
    CNN_WEIGHT: float = 0.6
    SVM_WEIGHT: float = 0.4

    # ── CORS ──────────────────────────────────────────────
    ALLOWED_ORIGINS: str = "http://localhost:5173"
    ALLOWED_HOSTS: str = "localhost"

    # ── Rate Limiting ─────────────────────────────────────
    RATE_LIMIT_REQUESTS: int = 100
    RATE_LIMIT_WINDOW_SECONDS: int = 60

    # ── Logging ───────────────────────────────────────────
    LOG_LEVEL: str = "INFO"



    @property
    def max_file_size_bytes(self) -> int:
        return self.MAX_FILE_SIZE_MB * 1024 * 1024

    @property
    def is_production(self) -> bool:
        return self.APP_ENV == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
