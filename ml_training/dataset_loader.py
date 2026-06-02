"""
Dataset loader for ML training.
Supports ASVspoof 2019, LibriSpeech, and custom folder structure.

Expected folder structure:
  data/
    real/       ← human voice samples (.wav/.flac/.mp3/.npz)
    fake/       ← AI-generated voice samples
"""

import os
import random
from pathlib import Path
from typing import Tuple, List
import numpy as np
import torch
from torch.utils.data import Dataset, DataLoader
from sklearn.model_selection import train_test_split
import structlog

logger = structlog.get_logger()

# Added .npz to recognize preprocessed files
AUDIO_EXTENSIONS = {".wav", ".flac", ".mp3", ".ogg", ".m4a", ".npz"}


def collect_file_paths(data_dir: str) -> Tuple[List[str], List[int]]:
    """
    Scan data_dir/real/ and data_dir/fake/ and return
    (file_paths, labels) where label 0=human, 1=ai_generated.
    """
    data_dir = Path(data_dir)
    files, labels = [], []

    for label_val, subdir in [(0, "real"), (1, "fake")]:
        subpath = data_dir / subdir
        if not subpath.exists():
            logger.warning("Directory not found", path=str(subpath))
            continue
        
        found = [
            str(p) for p in subpath.rglob("*")
            if p.suffix.lower() in AUDIO_EXTENSIONS
        ]
        files.extend(found)
        labels.extend([label_val] * len(found))
        logger.info("Loaded class", label=subdir, count=len(found))

    return files, labels


def make_splits(
    files: List[str],
    labels: List[int],
    val_ratio: float = 0.15,
    test_ratio: float = 0.15,
    seed: int = 42,
) -> Tuple:
    """Stratified split into train/val/test."""
    X_tmp, X_test, y_tmp, y_test = train_test_split(
        files, labels, test_size=test_ratio, stratify=labels, random_state=seed
    )
    val_relative = val_ratio / (1 - test_ratio)
    X_train, X_val, y_train, y_val = train_test_split(
        X_tmp, y_tmp, test_size=val_relative, stratify=y_tmp, random_state=seed
    )
    return X_train, X_val, X_test, y_train, y_val, y_test


class SpectrogramDataset(Dataset):
    """PyTorch dataset: returns (spectrogram_tensor, label) for CNN training."""

    def __init__(self, file_paths: List[str], labels: List[int], augment: bool = False):
        self.file_paths = file_paths
        self.labels = labels
        self.augment = augment
        # Import here so training scripts don't need app context
        from sys import path as syspath
        syspath.insert(0, str(Path(__file__).parents[2]))

    def __len__(self):
        return len(self.file_paths)

    def __getitem__(self, idx) -> Tuple[torch.Tensor, int]:
        from ml_training.preprocess import load_and_extract
        path = self.file_paths[idx]
        label = self.labels[idx]

        try:
            # Check if we are loading a preprocessed .npz file or raw audio
            if path.endswith(".npz"):
                data = np.load(path)
                # 'mel' matches the key used in preprocess.py (np.savez_compressed)
                log_mel = data['mel']
            else:
                # Fallback for raw audio files
                _, log_mel = load_and_extract(path)
                
        except Exception as e:
            logger.warning("Failed to load file", path=path, error=str(e))
            log_mel = np.zeros((128, 128), dtype=np.float32)

        tensor = torch.tensor(log_mel, dtype=torch.float32).unsqueeze(0)  # (1, H, W)

        if self.augment:
            tensor = self._augment(tensor)

        return tensor, label

    def _augment(self, x: torch.Tensor) -> torch.Tensor:
        """Simple spectrogram augmentation."""
        # Frequency masking
        if random.random() < 0.5:
            f = random.randint(0, 20)
            f0 = random.randint(0, x.shape[1] - f)
            x[:, f0:f0 + f, :] = 0
        # Time masking
        if random.random() < 0.5:
            t = random.randint(0, 20)
            t0 = random.randint(0, x.shape[2] - t)
            x[:, :, t0:t0 + t] = 0
        return x


class MFCCDataset:
    """Sklearn-compatible dataset: extracts MFCC vectors for SVM training."""

    def __init__(self, file_paths: List[str], labels: List[int]):
        self.file_paths = file_paths
        self.labels = labels

    def load_all(self, n_jobs: int = -1) -> Tuple[np.ndarray, np.ndarray]:
        """Load all files and return (X, y) arrays."""
        from joblib import Parallel, delayed

        def _extract(path):
            from ml_training.preprocess import load_and_extract
            try:
                if path.endswith(".npz"):
                    data = np.load(path)
                    return data['mfcc']
                else:
                    mfcc_vec, _ = load_and_extract(path)
                    return mfcc_vec
            except Exception as e:
                logger.warning(f"Failed to process {path}: {e}")
                return None

        # Process all files in parallel
        vectors = Parallel(n_jobs=n_jobs, verbose=1)(
            delayed(_extract)(p) for p in self.file_paths
        )
        
        # Filter out any files that failed to load
        valid = [(v, l) for v, l in zip(vectors, self.labels) if v is not None]
        
        # Handle the edge case where no files were loaded
        if not valid:
            return np.array([]), np.array([])
            
        X = np.array([v for v, _ in valid])
        y = np.array([l for _, l in valid])
        return X, y


def make_dataloaders(
    data_dir: str,
    batch_size: int = 32,
    num_workers: int = 4,
) -> Tuple[DataLoader, DataLoader, DataLoader]:
    files, labels = collect_file_paths(data_dir)
    X_train, X_val, X_test, y_train, y_val, y_test = make_splits(files, labels)

    train_ds = SpectrogramDataset(X_train, y_train, augment=True)
    val_ds = SpectrogramDataset(X_val, y_val)
    test_ds = SpectrogramDataset(X_test, y_test)

    kwargs = dict(batch_size=batch_size, num_workers=num_workers, pin_memory=True)
    return (
        DataLoader(train_ds, shuffle=True, **kwargs),
        DataLoader(val_ds, shuffle=False, **kwargs),
        DataLoader(test_ds, shuffle=False, **kwargs),
    )