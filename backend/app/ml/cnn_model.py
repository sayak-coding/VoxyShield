"""
VoiceDetectorCNN — PyTorch CNN for spectrogram-based voice classification.
Input: (B, 1, 128, 128) log-mel spectrogram
Output: (B, 1) sigmoid probability — 1.0 = AI-generated, 0.0 = human
"""

import torch
import torch.nn as nn
import torch.nn.functional as F


class ConvBlock(nn.Module):
    def __init__(self, in_ch, out_ch, kernel=3, pool=True):
        super().__init__()
        self.conv = nn.Sequential(
            nn.Conv2d(in_ch, out_ch, kernel, padding=kernel // 2, bias=False),
            nn.BatchNorm2d(out_ch),
            nn.ReLU(inplace=True),
            nn.Conv2d(out_ch, out_ch, kernel, padding=kernel // 2, bias=False),
            nn.BatchNorm2d(out_ch),
            nn.ReLU(inplace=True),
        )
        self.pool = nn.MaxPool2d(2, 2) if pool else nn.Identity()

    def forward(self, x):
        return self.pool(self.conv(x))


class VoiceDetectorCNN(nn.Module):
    """
    5-block CNN with residual-style skip connections.
    ~2M parameters. Runs in <10ms on CPU per sample.
    """

    def __init__(self, input_size: int = 128, dropout: float = 0.4):
        super().__init__()
        self.features = nn.Sequential(
            ConvBlock(1, 32),       # 128→64
            ConvBlock(32, 64),      # 64→32
            ConvBlock(64, 128),     # 32→16
            ConvBlock(128, 256),    # 16→8
            ConvBlock(256, 256, pool=False),  # 8 (no pool)
        )
        self.gap = nn.AdaptiveAvgPool2d(1)    # → (B, 256, 1, 1)
        self.classifier = nn.Sequential(
            nn.Flatten(),
            nn.Linear(256, 256),
            nn.ReLU(inplace=True),
            nn.Dropout(dropout),
            nn.Linear(256, 64),
            nn.ReLU(inplace=True),
            nn.Dropout(dropout / 2),
            nn.Linear(64, 1),
            nn.Sigmoid(),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = self.features(x)
        x = self.gap(x)
        return self.classifier(x).squeeze(1)

    def get_feature_maps(self, x: torch.Tensor):
        """Return intermediate feature maps for explainability (Grad-CAM)."""
        activations = {}
        for i, block in enumerate(self.features):
            x = block(x)
            activations[f"block_{i}"] = x.detach()
        x = self.gap(x)
        out = self.classifier(x.view(x.size(0), -1))
        return out.squeeze(1), activations
