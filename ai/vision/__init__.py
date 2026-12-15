"""NIDAA visual geolocation (Member 05)."""
from .engine import (VisionEngine, VisionError, VisionInputError,
                     VisionUnavailableError, analyze_location)

__all__ = ["analyze_location", "VisionEngine", "VisionError",
           "VisionInputError", "VisionUnavailableError"]


def _preload() -> None:
    """Load CLIP + index in a background thread as soon as the backend imports
    ai.vision, so the first request does not exceed the backend's 15 s timeout.
    Disable with NIDAA_VISION_PRELOAD=false. Skipped under pytest."""
    import os
    import sys
    import threading

    if os.getenv("NIDAA_VISION_PRELOAD", "true").lower() == "false" or "pytest" in sys.modules:
        return

    def run() -> None:
        try:
            from .engine import get_engine
            get_engine()
        except Exception:  # missing index/weights: analyze_location reports 503 later
            pass

    threading.Thread(target=run, name="nidaa-vision-preload", daemon=True).start()


_preload()
