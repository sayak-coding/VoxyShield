"""Unit tests for audio preprocessing and feature extraction."""

import io
import numpy as np
import pytest
from tests.conftest import make_wav_bytes
from app.ml.features import (
    load_audio_bytes,
    trim_silence,
    normalize_audio,
    extract_mfcc_vector,
    extract_log_mel_spectrogram,
    preprocess_audio_bytes,
)
from app.core.config import settings


class TestLoadAudio:
    def test_loads_valid_wav(self):
        wav = make_wav_bytes(duration_s=2.0)
        y, sr = load_audio_bytes(wav)
        assert sr == settings.SAMPLE_RATE
        assert len(y) > 0
        assert y.dtype == np.float32

    def test_resamples_to_target_sr(self):
        wav = make_wav_bytes(duration_s=1.0, sample_rate=44100)
        y, sr = load_audio_bytes(wav, sr=16000)
        assert sr == 16000

    def test_raises_on_invalid_bytes(self):
        with pytest.raises(ValueError):
            load_audio_bytes(b"not audio data")


class TestNormalize:
    def test_peak_normalized(self):
        y = np.array([0.0, 0.5, -1.5, 1.0], dtype=np.float32)
        out = normalize_audio(y)
        assert np.abs(out).max() == pytest.approx(1.0)

    def test_zero_array_unchanged(self):
        y = np.zeros(100, dtype=np.float32)
        out = normalize_audio(y)
        assert (out == 0).all()


class TestMFCCExtraction:
    def test_output_shape(self):
        wav = make_wav_bytes(duration_s=3.0)
        y, sr = load_audio_bytes(wav)
        vec = extract_mfcc_vector(y, sr, n_mfcc=40)
        # 40 MFCCs × 3 (mfcc + delta + delta2) × 2 (mean + std) = 240
        assert vec.shape == (240,)

    def test_output_dtype(self):
        wav = make_wav_bytes()
        y, sr = load_audio_bytes(wav)
        vec = extract_mfcc_vector(y, sr)
        assert vec.dtype == np.float32

    def test_no_nans(self):
        wav = make_wav_bytes()
        y, sr = load_audio_bytes(wav)
        vec = extract_mfcc_vector(y, sr)
        assert not np.any(np.isnan(vec))


class TestLogMelSpectrogram:
    def test_output_shape(self):
        wav = make_wav_bytes()
        y, sr = load_audio_bytes(wav)
        mel = extract_log_mel_spectrogram(y, sr, target_size=128)
        assert mel.shape == (128, 128)

    def test_values_in_range(self):
        wav = make_wav_bytes()
        y, sr = load_audio_bytes(wav)
        mel = extract_log_mel_spectrogram(y, sr, target_size=128)
        assert mel.min() >= 0.0
        assert mel.max() <= 1.0 + 1e-6

    def test_dtype_float32(self):
        wav = make_wav_bytes()
        y, sr = load_audio_bytes(wav)
        mel = extract_log_mel_spectrogram(y, sr)
        assert mel.dtype == np.float32


class TestFullPipeline:
    def test_preprocess_returns_correct_types(self):
        wav = make_wav_bytes(duration_s=4.0)
        mfcc, mel, duration, sr = preprocess_audio_bytes(wav)
        assert isinstance(mfcc, np.ndarray)
        assert isinstance(mel, np.ndarray)
        assert isinstance(duration, float)
        assert isinstance(sr, int)

    def test_duration_correct(self):
        wav = make_wav_bytes(duration_s=5.0)
        _, _, duration, _ = preprocess_audio_bytes(wav)
        assert 4.5 <= duration <= 5.5  # librosa may vary slightly

    def test_mel_shape_fixed(self):
        wav = make_wav_bytes(duration_s=2.0)
        _, mel, _, _ = preprocess_audio_bytes(wav)
        assert mel.shape == (settings.CNN_INPUT_SIZE, settings.CNN_INPUT_SIZE)
