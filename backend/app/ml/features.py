"""
Audio preprocessing and feature extraction.
Used by both the ML training pipeline and the FastAPI inference service.
"""

import io
import numpy as np
import librosa
import soundfile as sf
from typing import Tuple
import structlog

from app.core.config import settings

logger = structlog.get_logger()

SUPPORTED_FORMATS = {
    "audio/wav", "audio/wave", "audio/x-wav",
    "audio/mpeg", "audio/mp3",
    "audio/ogg", "audio/flac",
    "audio/mp4", "audio/aac",
}


def load_audio_bytes(audio_bytes: bytes, sr: int = None) -> Tuple[np.ndarray, int]:
    target_sr = sr or settings.SAMPLE_RATE
    try:
        buf = io.BytesIO(audio_bytes)
        y, original_sr = librosa.load(buf, sr=target_sr, mono=True)
        return y, target_sr
    except Exception:
        pass

    # Fallback: use ffmpeg to convert to wav first
    try:
        import subprocess
        import tempfile
        import os

        with tempfile.NamedTemporaryFile(suffix='.webm', delete=False) as tmp_in:
            tmp_in.write(audio_bytes)
            tmp_in_path = tmp_in.name

        tmp_out_path = tmp_in_path.replace('.webm', '.wav')

        result = subprocess.run(
            ['ffmpeg', '-y', '-i', tmp_in_path, '-ar', str(target_sr), '-ac', '1', tmp_out_path],
            capture_output=True, timeout=30
        )

        if result.returncode == 0 and os.path.exists(tmp_out_path):
            y, _ = librosa.load(tmp_out_path, sr=target_sr, mono=True)
            os.unlink(tmp_in_path)
            os.unlink(tmp_out_path)
            return y, target_sr
        else:
            os.unlink(tmp_in_path)
            raise ValueError(f"ffmpeg conversion failed: {result.stderr.decode()}")

    except Exception as e:
        logger.error("Audio load failed", error=str(e))
        raise ValueError(f"Could not decode audio: {e}") from e


def trim_silence(y: np.ndarray, top_db: int = 20) -> np.ndarray:
    """Remove leading/trailing silence."""
    trimmed, _ = librosa.effects.trim(y, top_db=top_db)
    return trimmed


def normalize_audio(y: np.ndarray) -> np.ndarray:
    """Peak normalize to [-1, 1]."""
    peak = np.abs(y).max()
    if peak == 0:
        return y
    return y / peak


def extract_mfcc_vector(
    y: np.ndarray,
    sr: int,
    n_mfcc: int = None,
) -> np.ndarray:
    """
    Extract MFCC + delta + delta-delta, compute per-feature mean and std.
    Returns flat vector of length n_mfcc * 6.
    """
    n_mfcc = n_mfcc or settings.N_MFCC

    mfcc = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=n_mfcc, n_fft=1024, hop_length=512)
    delta1 = librosa.feature.delta(mfcc, order=1)
    delta2 = librosa.feature.delta(mfcc, order=2)

    stack = np.vstack([mfcc, delta1, delta2])  # (3*n_mfcc, T)
    vector = np.concatenate([stack.mean(axis=1), stack.std(axis=1)])  # (6*n_mfcc,)
    return vector.astype(np.float32)


def extract_log_mel_spectrogram(
    y: np.ndarray,
    sr: int,
    n_mels: int = 128,
    target_size: int = None,
) -> np.ndarray:
    """
    Extract log-mel spectrogram and resize to (target_size, target_size).
    Returns float32 array in range approximately [-80, 0] dB.
    """
    target_size = target_size or settings.CNN_INPUT_SIZE

    mel = librosa.feature.melspectrogram(
        y=y, sr=sr, n_mels=n_mels, n_fft=1024, hop_length=512, fmax=8000
    )
    log_mel = librosa.power_to_db(mel, ref=np.max)  # (n_mels, T)

    # Resize to fixed (target_size, target_size)
    from scipy.ndimage import zoom
    h, w = log_mel.shape
    zoom_h = target_size / h
    zoom_w = target_size / w
    log_mel_resized = zoom(log_mel, (zoom_h, zoom_w), order=1)

    # Normalize to [0, 1]
    log_mel_norm = (log_mel_resized - log_mel_resized.min()) / (
        log_mel_resized.max() - log_mel_resized.min() + 1e-8
    )
    return log_mel_norm.astype(np.float32)


def preprocess_audio_bytes(
    audio_bytes: bytes,
) -> Tuple[np.ndarray, np.ndarray, float, int]:
    """
    Full preprocessing pipeline.
    Returns (mfcc_vector, log_mel_spectrogram, duration_seconds, sample_rate).
    """
    y, sr = load_audio_bytes(audio_bytes)
    duration = len(y) / sr

    y = trim_silence(y)
    y = normalize_audio(y)

    # Pad or truncate to uniform length (3 seconds for consistent features)
    target_len = sr * 3
    if len(y) < target_len:
        y = np.pad(y, (0, target_len - len(y)), mode="constant")
    else:
        y = y[:target_len]

    mfcc_vec = extract_mfcc_vector(y, sr)
    log_mel = extract_log_mel_spectrogram(y, sr)

    return mfcc_vec, log_mel, duration, sr
