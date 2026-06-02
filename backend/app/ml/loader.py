"""
ML Model Loader
Loads CNN (PyTorch) and SVM (scikit-learn) once at startup.
Thread-safe singleton used across all requests.
"""

import os
import asyncio
import structlog
import torch
import joblib
from pathlib import Path
from typing import Optional

from app.core.config import settings
from app.ml.cnn_model import VoiceDetectorCNN

logger = structlog.get_logger()


class ModelLoader:
    """Holds loaded model instances. Attached to app.state."""

    def __init__(self):
        self.cnn: Optional[VoiceDetectorCNN] = None
        self.svm = None
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self._loaded = False

    async def load(self):
        """Load both models asynchronously (offloads to thread pool)."""
        await asyncio.get_event_loop().run_in_executor(None, self._load_sync)
        self._loaded = True
        logger.info("Models ready", device=str(self.device))

    def _load_sync(self):
        cnn_path = Path(settings.CNN_MODEL_PATH)
        svm_path = Path(settings.SVM_MODEL_PATH)

        # CNN
        if cnn_path.exists():
            self.cnn = VoiceDetectorCNN()
            self.cnn.load_state_dict(
                torch.load(cnn_path, map_location=self.device, weights_only=True)
            )
            self.cnn.to(self.device)
            self.cnn.eval()
            logger.info("CNN loaded", path=str(cnn_path))
        else:
            logger.warning("CNN weights not found — using untrained model", path=str(cnn_path))
            self.cnn = VoiceDetectorCNN().to(self.device)
            self.cnn.eval()

        # SVM
        if svm_path.exists():
            self.svm = joblib.load(svm_path)
            logger.info("SVM loaded", path=str(svm_path))
        else:
            logger.warning("SVM weights not found — SVM will return 0.5", path=str(svm_path))
            self.svm = None

    async def unload(self):
        self.cnn = None
        self.svm = None
        self._loaded = False
        if torch.cuda.is_available():
            torch.cuda.empty_cache()

    @property
    def is_loaded(self) -> bool:
        return self._loaded

    def predict_cnn(self, spectrogram_tensor: torch.Tensor) -> float:
        """Returns probability [0,1] that audio is AI-generated."""
        with torch.no_grad():
            x = spectrogram_tensor.unsqueeze(0).unsqueeze(0).to(self.device)  # (1,1,H,W)
            prob = self.cnn(x).item()
        return float(prob)

    def predict_svm(self, mfcc_vector) -> float:
        """Returns probability [0,1] that audio is AI-generated."""
        if self.svm is None:
            return 0.5
        import numpy as np
        vec = np.array(mfcc_vector).reshape(1, -1)
        prob = self.svm.predict_proba(vec)[0][1]
        return float(prob)
