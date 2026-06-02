"""Unit tests for inference service and security utilities."""

import pytest
import numpy as np
from unittest.mock import MagicMock, patch, AsyncMock
from app.core.security import hash_password, verify_password, create_access_token, decode_token
from app.core.exceptions import Unauthorized
from tests.conftest import make_wav_bytes, make_mock_model_loader


class TestSecurity:
    def test_password_hash_verify(self):
        pw = "MySecurePass123!"
        hashed = hash_password(pw)
        assert verify_password(pw, hashed)
        assert not verify_password("wrongpass", hashed)

    def test_hash_is_different_each_time(self):
        h1 = hash_password("samepassword")
        h2 = hash_password("samepassword")
        assert h1 != h2

    def test_access_token_roundtrip(self):
        token = create_access_token("user-123")
        payload = decode_token(token)
        assert payload["sub"] == "user-123"
        assert payload["type"] == "access"

    def test_wrong_token_type_raises(self):
        from app.core.security import create_refresh_token
        refresh = create_refresh_token("user-abc")
        with pytest.raises(Unauthorized):
            decode_token(refresh, token_type="access")

    def test_invalid_token_raises(self):
        with pytest.raises(Unauthorized):
            decode_token("totally.invalid.token")

    def test_token_contains_subject(self):
        token = create_access_token("subject-xyz", extra={"role": "admin"})
        payload = decode_token(token)
        assert payload["sub"] == "subject-xyz"
        assert payload["role"] == "admin"


class TestInference:
    @pytest.mark.asyncio
    async def test_inference_returns_expected_fields(self):
        from app.services.inference import run_inference
        wav = make_wav_bytes(duration_s=3.0)
        loader = make_mock_model_loader()
        result = await run_inference(wav, loader, filename="test.wav")
        required = ["id", "label", "confidence", "cnn_score", "svm_score", "ensemble_score", "processing_ms"]
        for field in required:
            assert field in result, f"Missing field: {field}"

    @pytest.mark.asyncio
    async def test_inference_label_is_valid(self):
        from app.services.inference import run_inference
        wav = make_wav_bytes()
        loader = make_mock_model_loader()
        result = await run_inference(wav, loader)
        assert result["label"] in ("human", "ai_generated")

    @pytest.mark.asyncio
    async def test_inference_confidence_in_range(self):
        from app.services.inference import run_inference
        wav = make_wav_bytes()
        loader = make_mock_model_loader()
        result = await run_inference(wav, loader)
        assert 0.0 <= result["confidence"] <= 1.0

    @pytest.mark.asyncio
    async def test_ensemble_weights_applied(self):
        from app.services.inference import run_inference
        wav = make_wav_bytes()
        loader = make_mock_model_loader()
        loader.predict_cnn = MagicMock(return_value=1.0)
        loader.predict_svm = MagicMock(return_value=0.0)
        result = await run_inference(wav, loader)
        # Ensemble = 0.6*1.0 + 0.4*0.0 = 0.6 → ai_generated
        assert result["ensemble_score"] == pytest.approx(0.6, abs=0.01)
        assert result["label"] == "ai_generated"

    @pytest.mark.asyncio
    async def test_model_not_loaded_raises(self):
        from app.services.inference import run_inference
        from app.core.exceptions import ModelNotLoaded
        wav = make_wav_bytes()
        loader = MagicMock()
        loader.is_loaded = False
        with pytest.raises(ModelNotLoaded):
            await run_inference(wav, loader)

    @pytest.mark.asyncio
    async def test_invalid_audio_raises(self):
        from app.services.inference import run_inference
        from app.core.exceptions import AudioProcessingError
        loader = make_mock_model_loader()
        with pytest.raises(AudioProcessingError):
            await run_inference(b"not audio data", loader)


class TestCNNModel:
    def test_model_forward_pass(self):
        import torch
        from app.ml.cnn_model import VoiceDetectorCNN
        model = VoiceDetectorCNN()
        model.eval()
        x = torch.randn(2, 1, 128, 128)
        with torch.no_grad():
            out = model(x)
        assert out.shape == (2,)
        assert (out >= 0).all() and (out <= 1).all()

    def test_model_parameter_count(self):
        from app.ml.cnn_model import VoiceDetectorCNN
        model = VoiceDetectorCNN()
        params = sum(p.numel() for p in model.parameters())
        assert params > 100_000
        assert params < 20_000_000  # sanity upper bound
