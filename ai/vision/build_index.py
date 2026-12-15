"""Build the reference embedding index.

    python -m ai.vision.build_index [--allow-unverified]

Reads data/reference/<landmark_id>/*.jpg, embeds with pretrained CLIP and
writes data/index.npz. Refuses any image that also exists in data/test/.
"""
from __future__ import annotations

import argparse
import sys

from .config import INDEX_PATH, LANDMARKS_PATH, REFERENCE_DIR, TEST_DIR, VisionConfig
from .embedder import ClipEmbedder
from .index import build_index, file_sha256, list_images, load_landmarks


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--allow-unverified", action="store_true",
                    help="dev only: index landmarks whose coordinates are not verified yet")
    args = ap.parse_args(argv)

    landmarks = load_landmarks(LANDMARKS_PATH)
    unverified = [lm.id for lm in landmarks.values() if not lm.coords_verified]
    if unverified and not args.allow_unverified:
        print(f"ERROR: unverified coordinates for {unverified}. Verify them in "
              "landmarks.json (coords_source + coords_verified) or pass --allow-unverified.")
        return 2
    if unverified:
        print(f"WARNING (dev only): unverified coordinates for {unverified}")

    test_hashes = {file_sha256(p) for d in TEST_DIR.glob("*") if d.is_dir()
                   for p in list_images(d)}
    counts = {lm_id: len(list_images(REFERENCE_DIR / lm_id)) for lm_id in landmarks}
    for lm_id, n in counts.items():
        print(f"  {lm_id:<20} {n} reference images" + ("   <-- none!" if n == 0 else ""))

    cfg = VisionConfig()
    index = build_index(REFERENCE_DIR, landmarks, ClipEmbedder(cfg.model_name), test_hashes)
    index.save(INDEX_PATH)
    print(f"Saved {len(index.labels)} embeddings ({cfg.model_name}) -> {INDEX_PATH}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
