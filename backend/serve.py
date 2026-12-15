"""Single-process entry point for a host with a persistent SQLite volume."""
import os
from pathlib import Path

import uvicorn
from dotenv import load_dotenv


def validate_environment():
    if len(os.getenv("STAFF_TOKEN", "").strip()) < 32:
        raise SystemExit("Configure a random STAFF_TOKEN of at least 32 characters")
    path = Path(os.getenv("DB_PATH", ""))
    if not path.is_absolute() or not path.parent.is_dir() or path.is_dir():
        raise SystemExit("DB_PATH needs an absolute filename on a writable volume")
    if os.getenv("USE_FIXTURES", "false").lower() not in {"true", "false"}:
        raise SystemExit("USE_FIXTURES must be true or false")


if __name__ == "__main__":
    load_dotenv()
    validate_environment()
    uvicorn.run("backend.main:app", host="0.0.0.0", port=int(os.getenv("PORT", "8000")),
                access_log=False)
