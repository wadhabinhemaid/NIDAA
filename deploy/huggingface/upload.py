"""Upload NIDAA to a Hugging Face Docker Space.

Usage (after `hf auth login` with a write token, done by the account owner):
    python deploy/huggingface/upload.py <owner>/<space-name>

Uploads only what the Docker build needs (the .dockerignore whitelist), plus this folder's Dockerfile and README
at the Space root. Never uploads .env files, databases, node_modules, tests, evaluation data or screenshots.
Secrets are not uploaded: set OPENAI_API_KEY and STAFF_TOKEN in the Space settings.
"""
import shutil
import sys
import tempfile
from pathlib import Path

from huggingface_hub import HfApi

REPO = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
INCLUDE = [
    "backend/*.py", "backend/requirements.txt",
    "ai/**/*.py", "ai/nlp/requirements-runtime.txt", "ai/nlp/data/emergency_guidance.json",
    "ai/nlp/contracts/fixtures/*.json", "ai/nlp/prompts/*.md", "ai/vision/landmarks.json", "ai/vision/data/index.npz",
    "frontend/package.json", "frontend/package-lock.json", "frontend/index.html", "frontend/vite.config.js",
    "frontend/public/**/*", "frontend/src/main.jsx", "frontend/src/visitor/**/*", "frontend/src/shared/**/*",
    "frontend/src/operations/package.json", "frontend/src/operations/package-lock.json",
    "frontend/src/operations/index.html", "frontend/src/operations/vite.config.js",
    "frontend/src/operations/src/**/*", "frontend/src/operations/contract/**/*", "frontend/src/operations/fixtures/**/*",
    ".dockerignore",
]
EXCLUDE_PARTS = {"node_modules", "dist", "tests", "evaluation", "__pycache__"}


def collect():
    files = set()
    for pattern in INCLUDE:
        for p in REPO.glob(pattern):
            rel = p.relative_to(REPO)
            if p.is_file() and not (EXCLUDE_PARTS & set(rel.parts)) and not p.name.startswith(".env") \
                    and p.suffix not in {".db", ".pem", ".key"}:
                files.add(rel)
    return sorted(files)


def main():
    if len(sys.argv) != 2 or "/" not in sys.argv[1]:
        raise SystemExit("usage: upload.py <owner>/<space-name>")
    space = sys.argv[1]
    files = collect()
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        for rel in files:
            (root / rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(REPO / rel, root / rel)
        # Linux line endings: a CRLF Dockerfile breaks "\" line continuations (Windows checkouts use CRLF).
        for name in ("Dockerfile", "README.md"):
            (root / name).write_bytes((HERE / name).read_bytes().replace(b"\r\n", b"\n"))
        leaked = [p for p in root.rglob("*") if p.name.startswith(".env") or p.suffix == ".db"]
        if leaked:
            raise SystemExit(f"refusing to upload: {leaked}")
        print(f"uploading {len(files) + 2} files to spaces/{space}")
        api = HfApi()
        api.upload_folder(repo_id=space, repo_type="space", folder_path=str(root),
                          commit_message="Deploy NIDAA from GitHub wadhabinhemaid/NIDAA")
    print(f"done: https://huggingface.co/spaces/{space}")


if __name__ == "__main__":
    main()
