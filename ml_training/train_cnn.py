"""
Train VoiceDetectorCNN on log-mel spectrograms.

Usage:
  python train_cnn.py --data_dir ./data --out_dir ./weights --epochs 50
"""

import argparse
import sys
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from torch.optim import AdamW
from torch.optim.lr_scheduler import CosineAnnealingLR
from torch.utils.data import DataLoader
from sklearn.metrics import roc_auc_score, classification_report
import structlog

sys.path.insert(0, str(Path(__file__).parents[1]))

from dataset_loader import collect_file_paths, make_splits, SpectrogramDataset

logger = structlog.get_logger()


def build_model():
    from backend.app.ml.cnn_model import VoiceDetectorCNN
    return VoiceDetectorCNN(input_size=128, dropout=0.4)


class EarlyStopping:
    def __init__(self, patience: int = 7, min_delta: float = 1e-4):
        self.patience = patience
        self.min_delta = min_delta
        self.counter = 0
        self.best_score = None
        self.should_stop = False

    def __call__(self, val_auc: float) -> bool:
        if self.best_score is None or val_auc > self.best_score + self.min_delta:
            self.best_score = val_auc
            self.counter = 0
        else:
            self.counter += 1
            if self.counter >= self.patience:
                self.should_stop = True
        return self.should_stop


def train_one_epoch(model, loader, optimizer, criterion, device) -> dict:
    model.train()
    total_loss, correct, total = 0.0, 0, 0
    all_probs, all_labels = [], []

    for specs, labels in loader:
        specs = specs.to(device)
        labels = labels.float().to(device)

        optimizer.zero_grad()
        probs = model(specs)
        loss = criterion(probs, labels)
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()

        total_loss += loss.item() * len(labels)
        preds = (probs >= 0.5).long()
        correct += (preds == labels.long()).sum().item()
        total += len(labels)
        all_probs.extend(probs.detach().cpu().numpy())
        all_labels.extend(labels.cpu().numpy())

    auc = roc_auc_score(all_labels, all_probs) if len(set(all_labels)) > 1 else 0.5
    return {
        "loss": total_loss / total,
        "acc": correct / total,
        "auc": auc,
    }


@torch.no_grad()
def evaluate(model, loader, criterion, device) -> dict:
    model.eval()
    total_loss, correct, total = 0.0, 0, 0
    all_probs, all_labels = [], []

    for specs, labels in loader:
        specs = specs.to(device)
        labels = labels.float().to(device)
        probs = model(specs)
        loss = criterion(probs, labels)
        total_loss += loss.item() * len(labels)
        preds = (probs >= 0.5).long()
        correct += (preds == labels.long()).sum().item()
        total += len(labels)
        all_probs.extend(probs.cpu().numpy())
        all_labels.extend(labels.cpu().numpy())

    auc = roc_auc_score(all_labels, all_probs) if len(set(all_labels)) > 1 else 0.5
    return {
        "loss": total_loss / total,
        "acc": correct / total,
        "auc": auc,
        "probs": all_probs,
        "labels": all_labels,
    }


def train(args):
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Device: {device}")

    # ── Data ───────────────────────────────────────────────────
    files, labels = collect_file_paths(args.data_dir)
    print(f"Total samples: {len(files)} (human: {labels.count(0)}, ai: {labels.count(1)})")
    X_train, X_val, X_test, y_train, y_val, y_test = make_splits(files, labels)

    train_loader = DataLoader(
        SpectrogramDataset(X_train, y_train, augment=True),
        batch_size=args.batch_size, shuffle=True, num_workers=args.workers, pin_memory=True,
    )
    val_loader = DataLoader(
        SpectrogramDataset(X_val, y_val),
        batch_size=args.batch_size, shuffle=False, num_workers=args.workers,
    )
    test_loader = DataLoader(
        SpectrogramDataset(X_test, y_test),
        batch_size=args.batch_size, shuffle=False, num_workers=args.workers,
    )

    # ── Model, optimizer, loss ─────────────────────────────────
    model = build_model().to(device)
    print(f"Parameters: {sum(p.numel() for p in model.parameters()):,}")

    # Weighted loss for class imbalance
    n_fake = labels.count(1)
    n_real = labels.count(0)
    pos_weight = torch.tensor([n_real / max(n_fake, 1)], device=device)
    criterion = nn.BCELoss(weight=None)  # use pos_weight if imbalanced

    optimizer = AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
    scheduler = CosineAnnealingLR(optimizer, T_max=args.epochs, eta_min=1e-6)
    early_stop = EarlyStopping(patience=args.patience)

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    best_auc = 0.0
    history = []

    # ── Training loop ──────────────────────────────────────────
    print(f"\nTraining for up to {args.epochs} epochs...")
    for epoch in range(1, args.epochs + 1):
        t0 = time.time()
        train_m = train_one_epoch(model, train_loader, optimizer, criterion, device)
        val_m = evaluate(model, val_loader, criterion, device)
        scheduler.step()
        elapsed = time.time() - t0

        history.append({"epoch": epoch, "train": train_m, "val": val_m})
        print(
            f"Epoch {epoch:03d} | "
            f"Loss {train_m['loss']:.4f}/{val_m['loss']:.4f} | "
            f"Acc {train_m['acc']:.4f}/{val_m['acc']:.4f} | "
            f"AUC {train_m['auc']:.4f}/{val_m['auc']:.4f} | "
            f"{elapsed:.1f}s"
        )

        # Save best model
        if val_m["auc"] > best_auc:
            best_auc = val_m["auc"]
            torch.save(model.state_dict(), out_dir / "cnn_v1.pt")
            print(f"  ✓ Saved best model (AUC {best_auc:.4f})")

        if early_stop(val_m["auc"]):
            print(f"\nEarly stopping at epoch {epoch}")
            break

    # ── Final test evaluation ──────────────────────────────────
    print("\nLoading best model for test evaluation...")
    model.load_state_dict(torch.load(out_dir / "cnn_v1.pt", map_location=device))
    test_m = evaluate(model, test_loader, criterion, device)

    preds = [1 if p >= 0.5 else 0 for p in test_m["probs"]]
    print(f"\nTest AUC:  {test_m['auc']:.4f}")
    print(f"Test Acc:  {test_m['acc']:.4f}")
    print("\nClassification Report:")
    print(classification_report(test_m["labels"], preds, target_names=["human", "ai_generated"]))

    # Save training history
    import json
    with open(out_dir / "cnn_training_history.json", "w") as f:
        json.dump(history, f, indent=2, default=lambda x: float(x) if hasattr(x, 'item') else str(x))
    print(f"\nWeights saved to: {out_dir / 'cnn_v1.pt'}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--data_dir", default="./data")
    parser.add_argument("--out_dir", default="../backend/ml_weights")
    parser.add_argument("--epochs", type=int, default=50)
    parser.add_argument("--batch_size", type=int, default=64)
    parser.add_argument("--lr", type=float, default=5e-4)
    parser.add_argument("--patience", type=int, default=7)
    parser.add_argument("--workers", type=int, default=4)
    args = parser.parse_args()
    train(args)
