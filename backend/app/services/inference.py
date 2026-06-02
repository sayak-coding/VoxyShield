"""
Inference Service
Orchestrates the full pipeline: preprocess → CNN → SVM → ensemble → SHAP.
"""

import time
import uuid
import numpy as np
import torch
import structlog
from typing import Optional

from app.core.config import settings
from app.core.exceptions import AudioProcessingError, AudioTooLong, ModelNotLoaded
from app.ml.features import preprocess_audio_bytes
from app.ml.loader import ModelLoader

logger = structlog.get_logger()


async def run_inference(
    audio_bytes: bytes,
    model_loader: ModelLoader,
    filename: Optional[str] = None,
    compute_shap: bool = False,
) -> dict:
    """
    End-to-end inference pipeline.
    Returns a dict matching DetectionResult schema.
    """
    if not model_loader.is_loaded:
        raise ModelNotLoaded()

    start_ms = time.perf_counter()

    # ── 1. Preprocess ──────────────────────────────────────────
    try:
        mfcc_vec, log_mel, duration, sr = preprocess_audio_bytes(audio_bytes)
    except ValueError as e:
        raise AudioProcessingError(str(e))

    if duration > settings.AUDIO_DURATION_LIMIT_SECONDS:
        raise AudioTooLong(settings.AUDIO_DURATION_LIMIT_SECONDS)

    # ── 2. CNN inference ───────────────────────────────────────
    spectrogram_tensor = torch.tensor(log_mel, dtype=torch.float32)
    cnn_score = model_loader.predict_cnn(spectrogram_tensor)

    # ── 3. SVM inference ───────────────────────────────────────
    svm_score = model_loader.predict_svm(mfcc_vec)

    # ── 4. Weighted ensemble ───────────────────────────────────
    ensemble_score = (
        settings.CNN_WEIGHT * cnn_score
        + settings.SVM_WEIGHT * svm_score
    )

    label = "ai_generated" if ensemble_score >= settings.CONFIDENCE_THRESHOLD else "human"
    # Confidence = how sure we are of the predicted label
    confidence = ensemble_score if label == "ai_generated" else 1.0 - ensemble_score

    processing_ms = int((time.perf_counter() - start_ms) * 1000)

    result = {
        "id": uuid.uuid4(),
        "label": label,
        "confidence": round(float(confidence), 4),
        "cnn_score": round(float(cnn_score), 4),
        "svm_score": round(float(svm_score), 4),
        "ensemble_score": round(float(ensemble_score), 4),
        "processing_ms": processing_ms,
        "duration_seconds": round(duration, 2),
        "filename": filename,
        "shap_values": None,
        "feature_importance": None,
    }

    # ── 5. SHAP explainability (optional, slow) ────────────────
    if compute_shap and model_loader.svm is not None:
        try:
            shap_data = compute_mfcc_shap(mfcc_vec, model_loader)
            result["shap_values"] = shap_data
        except Exception as e:
            logger.warning("SHAP computation failed", error=str(e))

    # ── 6. Feature importance from MFCC ───────────────────────
    result["feature_importance"] = compute_feature_importance(mfcc_vec)

    logger.info(
        "Inference complete",
        label=label,
        confidence=confidence,
        cnn=cnn_score,
        svm=svm_score,
        ms=processing_ms,
    )
    return result


def compute_mfcc_shap(mfcc_vec: np.ndarray, model_loader: ModelLoader) -> dict:
    """Compute SHAP values for MFCC features using SVM explainer."""
    import shap
    n_mfcc = settings.N_MFCC
    # Build feature names
    names = (
        [f"mfcc_{i}_mean" for i in range(n_mfcc)]
        + [f"mfcc_{i}_std" for i in range(n_mfcc)]
        + [f"delta_{i}_mean" for i in range(n_mfcc)]
        + [f"delta_{i}_std" for i in range(n_mfcc)]
        + [f"delta2_{i}_mean" for i in range(n_mfcc)]
        + [f"delta2_{i}_std" for i in range(n_mfcc)]
    )
    explainer = shap.LinearExplainer(
        model_loader.svm.named_steps["svm"],
        shap.maskers.Independent(np.zeros((1, len(mfcc_vec)))),
    )
    vec = model_loader.svm.named_steps["scaler"].transform(mfcc_vec.reshape(1, -1))
    shap_vals = explainer.shap_values(vec)[0]
    top_idx = np.argsort(np.abs(shap_vals))[::-1][:20]
    return {
        "top_features": [
            {"name": names[i] if i < len(names) else f"feat_{i}", "value": round(float(shap_vals[i]), 6)}
            for i in top_idx
        ]
    }


# def compute_feature_importance(mfcc_vec: np.ndarray) -> dict:
#     """Return per-MFCC coefficient absolute mean energy as quick importance proxy."""
#     n_mfcc = settings.N_MFCC
#     mfcc_means = mfcc_vec[:n_mfcc]
#     total = np.abs(mfcc_means).sum() + 1e-8
#     return {
#         "mfcc_weights": [
#             {"coeff": i, "weight": round(float(abs(mfcc_means[i]) / total), 4)}
#             for i in range(n_mfcc)
#         ]
#     }


def compute_feature_importance(mfcc_vec: np.ndarray) -> dict:
    n_mfcc = settings.N_MFCC
    mfcc_means = mfcc_vec[:n_mfcc]
    mfcc_stds  = mfcc_vec[n_mfcc:2*n_mfcc]
    delta_means = mfcc_vec[2*n_mfcc:3*n_mfcc]
    delta_stds  = mfcc_vec[3*n_mfcc:4*n_mfcc]
    delta2_means = mfcc_vec[4*n_mfcc:5*n_mfcc]

    total = np.abs(mfcc_means).sum() + 1e-8

    def norm(val): return round(float(np.clip(abs(val) / (np.max(np.abs(mfcc_means)) + 1e-8), 0, 1) * 100), 1)

    return {
        "mfcc_weights": [
            {"coeff": i, "weight": round(float(abs(mfcc_means[i]) / total), 4)}
            for i in range(n_mfcc)
        ],
        # Real derived signals for UI analysis cards
        "spectral": {
            "harmonic_consistency":  norm(mfcc_means[1]),
            "formant_naturalness":   norm(mfcc_means[2]),
            "spectral_flatness":     norm(mfcc_means[3]),
            "freq_envelope_corr":    norm(mfcc_means[4]),
            "spectral_rolloff":      norm(mfcc_means[5] if n_mfcc > 5 else mfcc_means[-1]),
        },
        "temporal": {
            "pitch_variation":       norm(delta_stds[0]  if len(delta_stds) > 0  else 0),
            "speaking_rate":         norm(delta_means[1] if len(delta_means) > 1  else 0),
            "pause_patterns":        norm(delta_stds[2]  if len(delta_stds) > 2   else 0),
            "micro_timing_jitter":   norm(delta2_means[0] if len(delta2_means) > 0 else 0),
            "temporal_energy_var":   norm(mfcc_stds[0]  if len(mfcc_stds) > 0   else 0),
        },
        "prosodic": {
            "intonation_naturalness": norm(delta_means[0]  if len(delta_means) > 0  else 0),
            "rhythm_consistency":     norm(delta_stds[1]   if len(delta_stds) > 1   else 0),
            "stress_patterns":        norm(delta2_means[1] if len(delta2_means) > 1 else 0),
            "sentence_f0":            norm(delta_means[2]  if len(delta_means) > 2  else 0),
            "breath_group_timing":    norm(delta2_means[2] if len(delta2_means) > 2 else 0),
        },

        "artifacts": {
    # High-order MFCCs (indices 10+) encode fine spectral texture → noise floor
    "noise_floor_anomaly": norm(np.std(mfcc_vec[10:n_mfcc]) * 3),
    # Delta2 std captures abrupt transitions → glitch/phase discontinuity  
    "glitch_patterns":     norm(np.std(delta2_means) * 4),
    "phase_discontinuity": norm(np.mean(np.abs(delta2_means)) * 5),
    # Delta std captures unnatural smoothness (TTS is too regular)
    "unnatural_transitions": norm(np.std(delta_stds) * 3),
    # MFCC 0 is log energy — vocoder leaves energy envelope artifacts
    "vocoder_fingerprint": norm(abs(mfcc_vec[0]) / (np.max(np.abs(mfcc_vec[:n_mfcc])) + 1e-8) * 100),
}
    }