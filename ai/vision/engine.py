"""analyze_location: image and/or GPS -> contract `location` object.

Contract (v1):
  location = {"status": "matched"|"unknown", "landmark_id", "landmark_name",
              "lat", "lng", "similarity", "source": "visual"|"gps"|"fused"|"none",
              "candidates": [...]}

Rules implemented here:
  * visual only  -> lat/lng are the LANDMARK's approximate coordinates.
  * GPS only     -> status=unknown, source=gps, lat/lng are the VISITOR's GPS.
  * image + GPS  -> a visual match is accepted only if the landmark lies within
                    gps_radius_m of the visitor (source=fused). If the image and
                    GPS disagree we do not guess: status=unknown, source=gps.
  * nothing reliable -> status=unknown, source=none, lat/lng null.
Never returns invented coordinates.
"""
from __future__ import annotations

import io
import threading
from typing import Any

import numpy as np
from PIL import Image, UnidentifiedImageError

from .config import ALLOWED_FORMATS, INDEX_PATH, LANDMARKS_PATH, VisionConfig
from .embedder import ClipEmbedder, Embedder
from .geo import haversine_m
from .index import Landmark, ReferenceIndex, load_landmarks


class VisionError(Exception):
    code = "VISION_ERROR"
    http_status = 500

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class VisionInputError(VisionError):
    code = "INVALID_INPUT"
    http_status = 422


class VisionUnavailableError(VisionError):
    code = "PROVIDER_UNAVAILABLE"
    http_status = 503


def _unknown(source: str = "none", lat: float | None = None, lng: float | None = None,
             candidates: list | None = None) -> dict[str, Any]:
    return {"status": "unknown", "landmark_id": None, "landmark_name": None,
            "lat": lat, "lng": lng, "similarity": None, "source": source,
            "candidates": candidates or []}


def _validate_gps(lat: Any, lng: Any) -> tuple[float, float] | None:
    if lat is None and lng is None:
        return None
    if lat is None or lng is None:
        raise VisionInputError("lat and lng must be sent together or both omitted")
    try:
        lat_f, lng_f = float(lat), float(lng)
    except (TypeError, ValueError):
        raise VisionInputError("lat/lng must be numbers") from None
    if not np.isfinite([lat_f, lng_f]).all() or not (-90 <= lat_f <= 90) or not (-180 <= lng_f <= 180):
        raise VisionInputError("lat/lng out of WGS84 range")
    return lat_f, lng_f


class VisionEngine:
    def __init__(self, index: ReferenceIndex, landmarks: dict[str, Landmark],
                 embedder: Embedder, config: VisionConfig | None = None,
                 lang: str = "ar") -> None:
        self.index = index
        self.landmarks = landmarks
        self.embedder = embedder
        self.config = config or VisionConfig()
        self.lang = lang
        if index.model_name != embedder.model_name:
            raise ValueError(f"index built with {index.model_name!r}, embedder is "
                             f"{embedder.model_name!r}; rebuild the index")
        missing = set(index.labels.tolist()) - set(landmarks)
        if missing:
            raise ValueError(f"index references unknown landmarks: {sorted(missing)}")

    # -- input -------------------------------------------------------------
    def decode_image(self, data: bytes) -> Image.Image:
        if not data:
            raise VisionInputError("empty image")
        if len(data) > self.config.max_image_bytes:
            raise VisionInputError("image too large")
        try:
            img = Image.open(io.BytesIO(data))
            if img.format not in ALLOWED_FORMATS:
                raise VisionInputError(f"unsupported image format {img.format}")
            if img.width * img.height > self.config.max_image_pixels:
                raise VisionInputError("image resolution too large")
            img.load()
        except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
            raise VisionInputError("file is not a valid image") from None
        from PIL import ImageOps
        return ImageOps.exif_transpose(img).convert("RGB")

    def _name(self, lm: Landmark) -> str:
        return lm.name_ar if self.lang == "ar" else lm.name_en

    # -- main --------------------------------------------------------------
    def analyze(self, image: bytes | Image.Image | None = None,
                lat: Any = None, lng: Any = None) -> dict[str, Any]:
        gps = _validate_gps(lat, lng)
        if image is None and gps is None:
            raise VisionInputError("send an image, GPS coordinates, or both")

        if image is None:
            return _unknown("gps", gps[0], gps[1])

        img = image if isinstance(image, Image.Image) else self.decode_image(image)
        try:
            query = self.embedder.embed([img])[0]
        except VisionError:
            raise
        except Exception as exc:  # model missing, OOM, ...
            raise VisionUnavailableError(f"vision model unavailable: {exc}") from exc

        scores = self.index.scores_by_landmark(query)
        ranked = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
        candidates = []
        for lm_id, sim in ranked[: self.config.top_k]:
            lm = self.landmarks[lm_id]
            cand = {"landmark_id": lm_id, "landmark_name": self._name(lm),
                    "lat": lm.lat, "lng": lm.lng, "similarity": round(sim, 4),
                    "distance_m": None}
            if gps:
                cand["distance_m"] = round(haversine_m(gps[0], gps[1], lm.lat, lm.lng))
            candidates.append(cand)

        thr = self.config.similarity_threshold
        accepted = [c for c in candidates if c["similarity"] >= thr]
        if accepted and self.config.min_margin > 0 and len(ranked) > 1:
            if ranked[0][1] - ranked[1][1] < self.config.min_margin:
                accepted = []  # ambiguous between two landmarks

        if gps:
            near = [c for c in accepted if c["distance_m"] <= self.config.gps_radius_m]
            if near:
                return self._matched(near[0], "fused", candidates)
            return _unknown("gps", gps[0], gps[1], candidates)

        if accepted:
            return self._matched(accepted[0], "visual", candidates)
        return _unknown("none", candidates=candidates)

    @staticmethod
    def _matched(c: dict, source: str, candidates: list) -> dict[str, Any]:
        return {"status": "matched", "landmark_id": c["landmark_id"],
                "landmark_name": c["landmark_name"], "lat": c["lat"], "lng": c["lng"],
                "similarity": c["similarity"], "source": source, "candidates": candidates}


# -- module-level entry point for M02 ----------------------------------------
_engine: VisionEngine | None = None
_lock = threading.Lock()


def get_engine() -> VisionEngine:
    global _engine
    with _lock:
        if _engine is None:
            if not INDEX_PATH.exists():
                raise VisionUnavailableError(
                    "reference index missing; run `python -m ai.vision.build_index`")
            cfg = VisionConfig()
            engine = VisionEngine(ReferenceIndex.load(INDEX_PATH),
                                  load_landmarks(LANDMARKS_PATH),
                                  ClipEmbedder(cfg.model_name), cfg)
            # Force weight loading + one tiny inference now, not on the first request.
            engine.embedder.embed([Image.new("RGB", (32, 32))])
            _engine = engine
        return _engine


def analyze_location(image: bytes | None = None, lat: float | None = None,
                     lng: float | None = None) -> dict[str, Any]:
    """Public function called by the backend for POST /api/v1/location/analyze.

    Returns the contract `location` dict. Raises VisionInputError (422) or
    VisionUnavailableError (503); both carry `.code` and `.message`.
    """
    if image is None:  # GPS-only requests never need the model
        gps = _validate_gps(lat, lng)
        if gps is None:
            raise VisionInputError("send an image, GPS coordinates, or both")
        return _unknown("gps", gps[0], gps[1])
    return get_engine().analyze(image, lat, lng)
