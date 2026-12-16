"""Image embedders. The real one is pretrained CLIP; tests inject a fake."""
from __future__ import annotations

import threading
from typing import Protocol, Sequence

import numpy as np
from PIL import Image

# transformers' lazy imports are not thread-safe: the startup preload thread (ai/vision/__init__.py)
# and a second loader (e.g. `python -m ai.vision.evaluate`) importing at the same time failed with
# "cannot import name 'CLIPModel'". Serialise every model load.
_LOAD_LOCK = threading.Lock()


class Embedder(Protocol):
    model_name: str

    def embed(self, images: Sequence[Image.Image]) -> np.ndarray:
        """Return an (N, D) float32 array of L2-normalised embeddings."""


class ClipEmbedder:
    """Pretrained CLIP image encoder (Hugging Face transformers), loaded lazily."""

    def __init__(self, model_name: str, device: str | None = None) -> None:
        self.model_name = model_name
        self._device = device
        self._model = None
        self._processor = None

    def _load(self) -> None:
        if self._model is not None:
            return
        with _LOAD_LOCK:
            if self._model is not None:
                return
            import torch  # imported lazily so tests/docs never need torch
            from transformers import CLIPModel, CLIPProcessor

            self._torch = torch
            self._device = self._device or ("cuda" if torch.cuda.is_available() else "cpu")
            model = CLIPModel.from_pretrained(self.model_name).to(self._device).eval()
            self._processor = CLIPProcessor.from_pretrained(self.model_name)
            self._model = model  # set last: other threads only see a fully loaded embedder

    def embed(self, images: Sequence[Image.Image]) -> np.ndarray:
        self._load()
        torch = self._torch
        inputs = self._processor(images=list(images), return_tensors="pt").to(self._device)
        with torch.no_grad():
            feats = self._model.get_image_features(**inputs)
        if not isinstance(feats, torch.Tensor):  # transformers >= 5 returns an output object
            feats = feats.pooler_output              # projected image embedding (D=512 for B/32)
        feats = feats / feats.norm(dim=-1, keepdim=True)
        return feats.cpu().numpy().astype(np.float32)


def l2_normalize(x: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(x, axis=-1, keepdims=True)
    return (x / np.clip(norms, 1e-12, None)).astype(np.float32)
