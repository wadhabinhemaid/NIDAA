"""Landmark catalogue + reference embedding index."""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable

import numpy as np
from PIL import Image, ImageOps

from .config import IMAGE_EXTENSIONS
from .embedder import Embedder, l2_normalize


@dataclass(frozen=True)
class Landmark:
    id: str
    name_ar: str
    name_en: str
    lat: float
    lng: float
    coords_verified: bool
    coords_source: str = ""


def load_landmarks(path: Path) -> dict[str, Landmark]:
    raw = json.loads(Path(path).read_text(encoding="utf-8"))
    out: dict[str, Landmark] = {}
    for item in raw["landmarks"]:
        lm = Landmark(
            id=item["id"],
            name_ar=item["name_ar"],
            name_en=item["name_en"],
            lat=float(item["lat"]),
            lng=float(item["lng"]),
            coords_verified=bool(item.get("coords_verified", False)),
            coords_source=item.get("coords_source", ""),
        )
        if not (-90 <= lm.lat <= 90 and -180 <= lm.lng <= 180):
            raise ValueError(f"landmark {lm.id}: coordinates out of range")
        if lm.id in out:
            raise ValueError(f"duplicate landmark id {lm.id}")
        out[lm.id] = lm
    return out


@dataclass
class ReferenceIndex:
    embeddings: np.ndarray   # (N, D) normalised float32
    labels: np.ndarray       # (N,) landmark ids
    model_name: str

    def save(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        np.savez(path, embeddings=self.embeddings, labels=self.labels,
                 model_name=np.array(self.model_name))

    @classmethod
    def load(cls, path: Path) -> "ReferenceIndex":
        with np.load(path, allow_pickle=False) as z:
            return cls(embeddings=z["embeddings"].astype(np.float32),
                       labels=z["labels"].astype(str),
                       model_name=str(z["model_name"]))

    def scores_by_landmark(self, query: np.ndarray) -> dict[str, float]:
        """Max cosine similarity between the query and each landmark's references."""
        sims = self.embeddings @ l2_normalize(query.reshape(1, -1))[0]
        best: dict[str, float] = {}
        for label, s in zip(self.labels, sims):
            if s > best.get(label, -1.0):
                best[label] = float(s)
        return best


def list_images(folder: Path) -> list[Path]:
    if not folder.is_dir():
        return []
    return sorted(p for p in folder.iterdir()
                  if p.is_file() and p.suffix.lower() in IMAGE_EXTENSIONS)


def file_sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def open_rgb(path_or_file) -> Image.Image:
    img = Image.open(path_or_file)
    img = ImageOps.exif_transpose(img)  # respect phone orientation
    return img.convert("RGB")


def build_index(reference_dir: Path, landmarks: dict[str, Landmark], embedder: Embedder,
                exclude_hashes: Iterable[str] = (), batch_size: int = 16) -> ReferenceIndex:
    excluded = set(exclude_hashes)
    paths: list[Path] = []
    labels: list[str] = []
    for lm_id in landmarks:
        for p in list_images(reference_dir / lm_id):
            if file_sha256(p) in excluded:
                raise ValueError(f"{p} also appears in the test set; keep them separate")
            paths.append(p)
            labels.append(lm_id)
    if not paths:
        raise ValueError(f"no reference images under {reference_dir}")

    chunks = []
    for i in range(0, len(paths), batch_size):
        chunks.append(embedder.embed([open_rgb(p) for p in paths[i:i + batch_size]]))
    return ReferenceIndex(embeddings=l2_normalize(np.concatenate(chunks)),
                          labels=np.array(labels), model_name=embedder.model_name)
