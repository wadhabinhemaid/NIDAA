"""Loopback integration server. Warm up CLIP before accepting requests."""
import os
from pathlib import Path

import uvicorn
from dotenv import load_dotenv

from .serve import validate_environment


def run():
    load_dotenv()
    os.environ.update(NIDAA_MODE="local", USE_FIXTURES="false", NIDAA_VISION_PRELOAD="false")
    os.environ.setdefault("OPENAI_MAX_RETRIES", "0")
    os.environ.setdefault("OPENAI_TIMEOUT_SECONDS", "12")
    os.environ.setdefault("NIDAA_MAX_TEXT_CHARS", "4000")
    if not os.getenv("OPENAI_API_KEY") or os.getenv("AI_PROVIDER") == "fixture":
        os.environ.update(AI_PROVIDER="fixture", DEMO_MODE="true")
        print("M01: labelled text fixtures only. Audio needs a provider key.", flush=True)
    path = Path(os.environ.get("LOCALAPPDATA", Path.home())) / "NIDAA"
    path.mkdir(exist_ok=True)
    os.environ["DB_PATH"] = str(path / "m02-integration.db")
    if not os.getenv("STAFF_TOKEN"):
        local_secret = path / "secrets" / "staff.txt"
        if local_secret.is_file():
            os.environ.setdefault("STAFF_TOKEN_FILE", str(local_secret))
        elif not os.getenv("STAFF_TOKEN_FILE"):
            raise SystemExit("Set STAFF_TOKEN_FILE to a private local staff token file")
    models = path / "models"
    if (models / "models--openai--clip-vit-large-patch14" / "refs" / "main").is_file():
        os.environ.setdefault("HF_HUB_CACHE", str(models))
        os.environ.setdefault("HF_HUB_OFFLINE", "1")
    validate_environment()
    from ai.vision.engine import get_engine
    get_engine()
    print("M05: model and landmark index loaded.", flush=True)
    uvicorn.run("backend.main:app", host="127.0.0.1", port=8014, access_log=False)


if __name__ == "__main__":
    run()
