"""Configuration for the NIDAA visual geolocation engine (Member 05).

Every value can be overridden with an environment variable so M02 can tune
the deployed server without code changes.
"""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

VISION_DIR = Path(__file__).resolve().parent
DATA_DIR = VISION_DIR / "data"
REFERENCE_DIR = DATA_DIR / "reference"   # data/reference/<landmark_id>/*.jpg
TEST_DIR = DATA_DIR / "test"             # data/test/<landmark_id|unknown>/*.jpg
INDEX_PATH = DATA_DIR / "index.npz"
LANDMARKS_PATH = VISION_DIR / "landmarks.json"
REPORTS_DIR = VISION_DIR / "reports"

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "MPO"}  # MPO = some phone JPEGs


def _env_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    return float(raw) if raw not in (None, "") else default


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    return int(raw) if raw not in (None, "") else default


@dataclass(frozen=True)
class VisionConfig:
    # Pretrained CLIP checkpoint (no fine-tuning).
    # ViT-L/14 beat ViT-B/32 on our held-out set (see reports/), at ~2 s/image on CPU.
    model_name: str = os.getenv("NIDAA_CLIP_MODEL", "openai/clip-vit-large-patch14")
    # Cosine similarity a candidate must reach to be accepted.
    # NOT a calibrated probability. 0.87 chosen on 10 landmarks / 50 test images
    # (eval_20261215T212005Z): same accepted matches as 0.85, fewer wrong matches
    # (4 vs 5), better unknown rejection (94.7% vs 89.5%).
    # Re-tune with `python -m ai.vision.evaluate --gps` after adding photos.
    similarity_threshold: float = _env_float("NIDAA_VISION_THRESHOLD", 0.87)
    # Required gap between the best and second-best landmark (0 disables).
    min_margin: float = _env_float("NIDAA_VISION_MIN_MARGIN", 0.0)
    # A visual match is consistent with GPS when the landmark is this close.
    gps_radius_m: float = _env_float("NIDAA_GPS_RADIUS_M", 2000.0)
    top_k: int = _env_int("NIDAA_VISION_TOP_K", 3)
    max_image_bytes: int = _env_int("NIDAA_MAX_IMAGE_BYTES", 8 * 1024 * 1024)
    max_image_pixels: int = _env_int("NIDAA_MAX_IMAGE_PIXELS", 40_000_000)
