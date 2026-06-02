"""
Shared preprocessing for training and inference.
Run standalone to preprocess a dataset to disk:
  python preprocess.py --data_dir ./data --out_dir ./processed
"""

import argparse
import os
import sys
from pathlib import Path
from typing import Tuple

import numpy as np
import librosa
from scipy.ndimage import zoom
from tqdm import tqdm

sys.path.insert(0, str(Path(__file__).parents[1]))

SAMPLE_RATE = 16000
N_MFCC = 40
N_MELS = 128
TARGET_SIZE = 128
TARGET_DURATION_S = 3


def load_and_extract(
    file_path: str,
    sr: int = SAMPLE_RATE,
    duration: float = TARGET_DURATION_S,
) -> Tuple[np.ndarray, np.ndarray]:
    """
    Load audio file and extract both MFCC vector and log-mel spectrogram.
    Returns (mfcc_vector [float32], log_mel [float32 TARGET_SIZE×TARGET_SIZE]).
    """
    y, _ = librosa.load(file_path, sr=sr, mono=True, duration=duration + 1)

    # Trim silence
    y, _ = librosa.effects.trim(y, top_db=20)

    # Normalize
    peak = np.abs(y).max()
    if peak > 0:
        y = y / peak

    # Fixed length
    target_len = int(sr * duration)
    if len(y) < target_len:
        y = np.pad(y, (0, target_len - len(y)), mode="constant")
    else:
        y = y[:target_len]

    mfcc_vec = _extract_mfcc_vector(y, sr)
    log_mel = _extract_log_mel(y, sr)
    return mfcc_vec, log_mel


def _extract_mfcc_vector(y: np.ndarray, sr: int) -> np.ndarray:
    mfcc = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=N_MFCC, n_fft=1024, hop_length=512)
    d1 = librosa.feature.delta(mfcc, order=1)
    d2 = librosa.feature.delta(mfcc, order=2)
    stack = np.vstack([mfcc, d1, d2])
    return np.concatenate([stack.mean(1), stack.std(1)]).astype(np.float32)


def _extract_log_mel(y: np.ndarray, sr: int) -> np.ndarray:
    mel = librosa.feature.melspectrogram(
        y=y, sr=sr, n_mels=N_MELS, n_fft=1024, hop_length=512, fmax=8000
    )
    log_mel = librosa.power_to_db(mel, ref=np.max)
    h, w = log_mel.shape
    resized = zoom(log_mel, (TARGET_SIZE / h, TARGET_SIZE / w), order=1)
    norm = (resized - resized.min()) / (resized.max() - resized.min() + 1e-8)
    return norm.astype(np.float32)


def preprocess_dataset(data_dir: str, out_dir: str):
    """
    Pre-extract features for all files to disk as .npz archives.
    Speeds up training by skipping repeated librosa calls.
    """
    data_dir = Path(data_dir)
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    for label_name in ["real", "fake"]:
        src = data_dir / label_name
        dst = out_dir / label_name
        dst.mkdir(exist_ok=True)

        files = [p for p in src.rglob("*") if p.suffix.lower() in {".wav", ".flac", ".mp3"}]
        print(f"\nProcessing {label_name}: {len(files)} files")

        for path in tqdm(files, desc=label_name):
            out_path = dst / (path.stem + ".npz")
            if out_path.exists():
                continue
            try:
                mfcc_vec, log_mel = load_and_extract(str(path))
                np.savez_compressed(out_path, mfcc=mfcc_vec, mel=log_mel)
            except Exception as e:
                print(f"  SKIP {path.name}: {e}")

    print("\nPreprocessing complete.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--data_dir", default="./data", help="Root of real/ and fake/ dirs")
    parser.add_argument("--out_dir", default="./processed", help="Output directory for .npz files")
    args = parser.parse_args()
    preprocess_dataset(args.data_dir, args.out_dir)
