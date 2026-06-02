"""
Train SVM on MFCC feature vectors.

Usage:
  python train_svm.py --data_dir ./data --out_dir ./weights
"""

import argparse
import sys
import time
from pathlib import Path

import numpy as np
import joblib
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from sklearn.model_selection import GridSearchCV, StratifiedKFold
from sklearn.metrics import (
    roc_auc_score, classification_report, confusion_matrix, roc_curve
)
import matplotlib.pyplot as plt

sys.path.insert(0, str(Path(__file__).parents[1]))
from dataset_loader import collect_file_paths, make_splits, MFCCDataset


def compute_eer(y_true, y_scores) -> float:
    """Equal Error Rate — the primary ASVspoof metric."""
    fpr, tpr, thresholds = roc_curve(y_true, y_scores)
    fnr = 1 - tpr
    eer_idx = np.argmin(np.abs(fpr - fnr))
    return float((fpr[eer_idx] + fnr[eer_idx]) / 2)


def train(args):
    # ── Load and extract features ──────────────────────────────
    print("Collecting file paths...")
    files, labels = collect_file_paths(args.data_dir)
    X_train_f, X_val_f, X_test_f, y_train, y_val, y_test = make_splits(files, labels)

    # Combine train+val for SVM (cross-val handles splitting internally)
    all_train_files = X_train_f + X_val_f
    all_train_labels = y_train + y_val

    print(f"Extracting MFCC features from {len(all_train_files)} training files...")
    t0 = time.time()
    train_ds = MFCCDataset(all_train_files, all_train_labels)
    X_train, y_train_arr = train_ds.load_all(n_jobs=args.workers)
    print(f"Extraction done in {time.time()-t0:.1f}s — shape: {X_train.shape}")

    print(f"Extracting test features from {len(X_test_f)} files...")
    test_ds = MFCCDataset(X_test_f, y_test)
    X_test, y_test_arr = test_ds.load_all(n_jobs=args.workers)

    # ── Pipeline: StandardScaler → SVC ────────────────────────
    pipeline = Pipeline([
        ("scaler", StandardScaler()),
        ("svm", SVC(probability=True, class_weight="balanced", cache_size=2000)),
    ])

    # ── Grid search with stratified CV ────────────────────────
    param_grid = {
        "svm__kernel": ["linear"],
        "svm__C": [0.1, 1.0],
        # "svm__gamma": ["scale", "auto"],
    }

    print(f"\nRunning GridSearchCV (cv={args.cv}, n_jobs={args.workers})...")
    cv = StratifiedKFold(n_splits=args.cv, shuffle=True, random_state=42)
    grid = GridSearchCV(
        pipeline,
        param_grid,
        cv=cv,
        scoring="roc_auc",
        n_jobs=args.workers,
        verbose=2,
        refit=True,
    )
    grid.fit(X_train, y_train_arr)

    print(f"\nBest params: {grid.best_params_}")
    print(f"Best CV AUC: {grid.best_score_:.4f}")

    # ── Test evaluation ────────────────────────────────────────
    best_model = grid.best_estimator_
    y_probs = best_model.predict_proba(X_test)[:, 1]
    y_preds = (y_probs >= 0.5).astype(int)

    auc = roc_auc_score(y_test_arr, y_probs)
    eer = compute_eer(y_test_arr, y_probs)

    print(f"\nTest AUC:  {auc:.4f}")
    print(f"Test EER:  {eer:.4f} ({eer*100:.2f}%)")
    print("\nClassification Report:")
    print(classification_report(y_test_arr, y_preds, target_names=["human", "ai_generated"]))

    print("\nConfusion Matrix (rows=actual, cols=predicted):")
    cm = confusion_matrix(y_test_arr, y_preds)
    print(f"  [human]        TN={cm[0,0]:5d}  FP={cm[0,1]:5d}")
    print(f"  [ai_generated] FN={cm[1,0]:5d}  TP={cm[1,1]:5d}")

    # ── Save model ─────────────────────────────────────────────
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    model_path = out_dir / "svm_v1.pkl"
    joblib.dump(best_model, model_path)
    print(f"\nModel saved to: {model_path}")

    # ── Save ROC curve plot ────────────────────────────────────
    fpr, tpr, _ = roc_curve(y_test_arr, y_probs)
    plt.figure(figsize=(7, 5))
    plt.plot(fpr, tpr, lw=2, label=f"SVM (AUC={auc:.3f}, EER={eer*100:.1f}%)")
    plt.plot([0, 1], [0, 1], "k--", lw=1)
    plt.xlabel("False Positive Rate")
    plt.ylabel("True Positive Rate")
    plt.title("SVM ROC Curve — Voice Detection")
    plt.legend()
    plt.tight_layout()
    plt.savefig(out_dir / "svm_roc_curve.png", dpi=150)
    print(f"ROC curve saved to: {out_dir / 'svm_roc_curve.png'}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--data_dir", default="./data")
    parser.add_argument("--out_dir", default="../backend/ml_weights")
    parser.add_argument("--cv", type=int, default=3)
    parser.add_argument("--workers", type=int, default=-1)
    args = parser.parse_args()
    train(args)
