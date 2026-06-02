"""
Evaluate both CNN and SVM against a held-out test set.
Generates a full markdown report with metrics, confusion matrix, and ROC curves.

Usage:
  python evaluate.py --data_dir ./data/test --weights_dir ../backend/ml_weights
"""

import argparse
import sys
import json
from pathlib import Path
from datetime import datetime

import numpy as np
import torch
import joblib
import matplotlib.pyplot as plt
import matplotlib.gridspec as gridspec
from sklearn.metrics import (
    roc_auc_score, roc_curve, confusion_matrix,
    precision_score, recall_score, f1_score, accuracy_score,
)

sys.path.insert(0, str(Path(__file__).parents[1]))
from preprocess import load_and_extract
from dataset_loader import collect_file_paths


def compute_eer(y_true, y_scores) -> float:
    fpr, tpr, _ = roc_curve(y_true, y_scores)
    fnr = 1 - tpr
    idx = np.argmin(np.abs(fpr - fnr))
    return float((fpr[idx] + fnr[idx]) / 2)


def load_cnn(weights_path: str, device):
    from backend.app.ml.cnn_model import VoiceDetectorCNN
    model = VoiceDetectorCNN()
    model.load_state_dict(torch.load(weights_path, map_location=device, weights_only=True))
    model.to(device).eval()
    return model


def run_evaluation(args):
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    weights_dir = Path(args.weights_dir)
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    # ── Load test files ────────────────────────────────────────
    print("Loading test files...")
    files, labels = collect_file_paths(args.data_dir)
    print(f"Test set: {len(files)} files")

    # ── Extract features ───────────────────────────────────────
    mfcc_vecs, mel_specs, valid_labels = [], [], []
    for path, label in zip(files, labels):
        try:
            mfcc, mel = load_and_extract(path)
            mfcc_vecs.append(mfcc)
            mel_specs.append(mel)
            valid_labels.append(label)
        except Exception as e:
            print(f"  SKIP {Path(path).name}: {e}")

    y_true = np.array(valid_labels)
    X_mfcc = np.array(mfcc_vecs)
    print(f"Valid samples: {len(y_true)}")

    results = {}

    # ── CNN evaluation ─────────────────────────────────────────
    cnn_path = weights_dir / "cnn_v1.pt"
    if cnn_path.exists():
        print("\nEvaluating CNN...")
        model = load_cnn(str(cnn_path), device)
        cnn_probs = []
        with torch.no_grad():
            for mel in mel_specs:
                t = torch.tensor(mel).unsqueeze(0).unsqueeze(0).to(device)
                prob = model(t).item()
                cnn_probs.append(prob)
        cnn_probs = np.array(cnn_probs)
        cnn_preds = (cnn_probs >= 0.5).astype(int)
        results["cnn"] = {
            "auc": float(roc_auc_score(y_true, cnn_probs)),
            "eer": compute_eer(y_true, cnn_probs),
            "acc": float(accuracy_score(y_true, cnn_preds)),
            "precision": float(precision_score(y_true, cnn_preds)),
            "recall": float(recall_score(y_true, cnn_preds)),
            "f1": float(f1_score(y_true, cnn_preds)),
            "probs": cnn_probs,
        }
        print(f"  AUC: {results['cnn']['auc']:.4f} | EER: {results['cnn']['eer']*100:.2f}%")

    # ── SVM evaluation ─────────────────────────────────────────
    svm_path = weights_dir / "svm_v1.pkl"
    if svm_path.exists():
        print("\nEvaluating SVM...")
        svm = joblib.load(svm_path)
        svm_probs = svm.predict_proba(X_mfcc)[:, 1]
        svm_preds = (svm_probs >= 0.5).astype(int)
        results["svm"] = {
            "auc": float(roc_auc_score(y_true, svm_probs)),
            "eer": compute_eer(y_true, svm_probs),
            "acc": float(accuracy_score(y_true, svm_preds)),
            "precision": float(precision_score(y_true, svm_preds)),
            "recall": float(recall_score(y_true, svm_preds)),
            "f1": float(f1_score(y_true, svm_preds)),
            "probs": svm_probs,
        }
        print(f"  AUC: {results['svm']['auc']:.4f} | EER: {results['svm']['eer']*100:.2f}%")

    # ── Ensemble evaluation ────────────────────────────────────
    if "cnn" in results and "svm" in results:
        ens_probs = 0.6 * results["cnn"]["probs"] + 0.4 * results["svm"]["probs"]
        ens_preds = (ens_probs >= 0.5).astype(int)
        results["ensemble"] = {
            "auc": float(roc_auc_score(y_true, ens_probs)),
            "eer": compute_eer(y_true, ens_probs),
            "acc": float(accuracy_score(y_true, ens_preds)),
            "precision": float(precision_score(y_true, ens_preds)),
            "recall": float(recall_score(y_true, ens_preds)),
            "f1": float(f1_score(y_true, ens_preds)),
            "probs": ens_probs,
        }
        print(f"\nEnsemble AUC: {results['ensemble']['auc']:.4f} | EER: {results['ensemble']['eer']*100:.2f}%")

    # ── Plot ROC curves ────────────────────────────────────────
    fig, axes = plt.subplots(1, 2, figsize=(14, 5))
    colors = {"cnn": "#534AB7", "svm": "#D85A30", "ensemble": "#1D9E75"}

    for name, r in results.items():
        fpr, tpr, _ = roc_curve(y_true, r["probs"])
        axes[0].plot(fpr, tpr, color=colors.get(name, "gray"), lw=2,
                     label=f"{name.upper()} (AUC={r['auc']:.3f})")

    axes[0].plot([0, 1], [0, 1], "k--", lw=1)
    axes[0].set_xlabel("False Positive Rate")
    axes[0].set_ylabel("True Positive Rate")
    axes[0].set_title("ROC Curves")
    axes[0].legend()

    # Confusion matrix (ensemble or best available)
    best = results.get("ensemble") or results.get("cnn") or results.get("svm")
    if best:
        cm = confusion_matrix(y_true, (best["probs"] >= 0.5).astype(int))
        im = axes[1].imshow(cm, cmap="Blues")
        axes[1].set_xticks([0, 1]); axes[1].set_yticks([0, 1])
        axes[1].set_xticklabels(["Human", "AI-Gen"])
        axes[1].set_yticklabels(["Human", "AI-Gen"])
        axes[1].set_xlabel("Predicted"); axes[1].set_ylabel("Actual")
        axes[1].set_title("Confusion Matrix (Ensemble)")
        for i in range(2):
            for j in range(2):
                axes[1].text(j, i, str(cm[i, j]), ha="center", va="center", fontsize=14)

    plt.tight_layout()
    plt.savefig(out_dir / "evaluation_plots.png", dpi=150)
    print(f"\nPlots saved to: {out_dir / 'evaluation_plots.png'}")

    # ── Write markdown report ──────────────────────────────────
    report = generate_markdown_report(results)
    with open(out_dir / "evaluation_report.md", "w") as f:
        f.write(report)
    print(f"Report saved to: {out_dir / 'evaluation_report.md'}")

    # Save raw metrics (strip numpy arrays)
    for r in results.values():
        r.pop("probs", None)
    with open(out_dir / "metrics.json", "w") as f:
        json.dump(results, f, indent=2)


def generate_markdown_report(results: dict) -> str:
    ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    lines = [
        "# VoxyShield — Model Evaluation Report",
        f"\nGenerated: {ts}\n",
        "## Metrics Summary\n",
        "| Model | AUC | EER (%) | Accuracy | Precision | Recall | F1 |",
        "|-------|-----|---------|----------|-----------|--------|----|",
    ]
    for name, r in results.items():
        lines.append(
            f"| {name.upper()} "
            f"| {r['auc']:.4f} "
            f"| {r['eer']*100:.2f} "
            f"| {r['acc']:.4f} "
            f"| {r['precision']:.4f} "
            f"| {r['recall']:.4f} "
            f"| {r['f1']:.4f} |"
        )
    lines += [
        "\n## Notes",
        "- EER (Equal Error Rate): lower is better. Industry target < 5%.",
        "- AUC: higher is better. Target > 0.95 for production use.",
        "- Ensemble weights: CNN 60%, SVM 40%.",
        "\n![Evaluation plots](evaluation_plots.png)",
    ]
    return "\n".join(lines)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--data_dir", default="./data/test")
    parser.add_argument("--weights_dir", default="../backend/ml_weights")
    parser.add_argument("--out_dir", default="./reports")
    args = parser.parse_args()
    run_evaluation(args)
