"""Single-process entry point for a host with a persistent SQLite volume."""
import os
from pathlib import Path

import uvicorn
from dotenv import load_dotenv


def validate_environment():
    mode = os.getenv("NIDAA_MODE", "local")
    if mode not in {"local", "demo", "production"}:
        raise SystemExit("Unknown NIDAA_MODE")
    if mode == "production" and os.getenv("USE_FIXTURES", "false").lower() != "false":
        raise SystemExit("Production requires real providers")
    if mode == "demo" and os.getenv("USE_FIXTURES", "").lower() != "true":
        raise SystemExit("Hosted demo requires synthetic data")
    secret_path = os.getenv("STAFF_TOKEN_FILE")
    if secret_path:
        if os.getenv("STAFF_TOKEN"):
            raise SystemExit("Choose either STAFF_TOKEN or STAFF_TOKEN_FILE")
        os.environ["STAFF_TOKEN"] = Path(secret_path).read_text(encoding="utf-8").strip()
    token = os.getenv("STAFF_TOKEN", "")
    if len(token) < 32 or not token.isascii() or any(c.isspace() for c in token):
        raise SystemExit("Configure a random STAFF_TOKEN of at least 32 characters")
    path = Path(os.getenv("DB_PATH", ""))
    if not path.is_absolute() or not path.parent.is_dir() or path.is_dir():
        raise SystemExit("DB_PATH needs an absolute filename on a writable volume")
    if mode == "production":
        if not path.resolve().is_relative_to(Path("/data").resolve()) or not os.path.ismount("/data"):
            raise SystemExit("Production requires a dedicated /data mount")
        from .analysis import provider_status
        if provider_status("assistance") != "loaded":
            raise SystemExit("Required providers are unavailable")
        from ai.vision.engine import get_engine
        get_engine()
    if os.getenv("USE_FIXTURES", "false").lower() not in {"true", "false"}:
        raise SystemExit("USE_FIXTURES must be true or false")


if __name__ == "__main__":
    load_dotenv()
    validate_environment()
    uvicorn.run("backend.main:app", host="0.0.0.0", port=int(os.getenv("PORT", "8000")),
                access_log=False)
