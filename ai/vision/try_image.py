"""Try the engine on one image (real inference) and print the contract JSON.

    python -m ai.vision.try_image path/to/photo.jpg [--lat 24.4392 --lng 39.6172]
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

from .engine import VisionError, analyze_location, get_engine


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("image", nargs="?", help="image file (omit for GPS-only)")
    ap.add_argument("--lat", type=float)
    ap.add_argument("--lng", type=float)
    args = ap.parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):  # Windows consoles default to cp1252
        sys.stdout.reconfigure(encoding="utf-8")

    data = Path(args.image).read_bytes() if args.image else None
    if data is not None:
        print("Loading model...", file=sys.stderr)
        get_engine()
    t0 = time.perf_counter()
    try:
        out = analyze_location(data, args.lat, args.lng)
    except VisionError as e:
        print(json.dumps({"ok": False, "data": None,
                          "error": {"code": e.code, "message": e.message}}, ensure_ascii=False, indent=2))
        return 1
    print(json.dumps({"ok": True, "data": out, "error": None}, ensure_ascii=False, indent=2))
    print(f"({(time.perf_counter() - t0) * 1000:.0f} ms)", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
