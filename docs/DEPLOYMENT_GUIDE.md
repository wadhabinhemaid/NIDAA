# NIDAA — Deployment Guide

Nothing has been published and no paid resources were created. This guide prepares deployment; running it
on a public host is a separate decision (it will spend OpenAI credit for every visitor request).

## A. Local, Windows (what was tested on 2026-12-16)

Requirements: Python 3.12, Node 22+ (26 tested), ~4 GB free disk (PyTorch CPU + CLIP weights).

```powershell
# the OpenAI key stays server-side: put it in a .env file NEXT TO the repo folder (never inside it)
#   ..\.env  →  OPENAI_API_KEY=...
powershell -ExecutionPolicy Bypass -File scripts\start_windows.ps1
```

The script creates `.venv`, installs the backend, M01 runtime and (unless `-NoVision`) PyTorch CPU +
transformers, builds both UIs (`npm run build:all`), creates a random staff token in
`%LOCALAPPDATA%\NIDAA\secrets\staff.txt`, and starts the server with real providers:

- Visitor app: http://127.0.0.1:8000/
- Dashboard: http://127.0.0.1:8000/operations/ (sign in with the token from the file above)
- API docs: http://127.0.0.1:8000/docs

First start downloads CLIP (~1.7 GB) once; `GET /api/v1/health` shows `"vision":"loaded"` when ready
(62–181 s on the test laptop's CPU, after the download). If the download stalls, `HF_HUB_DISABLE_XET=1`
(set by the script and the Dockerfile) fixes the transfer.

**Build order matters locally:** building the visitor app empties `frontend/dist`. Always use
`npm run build:all` in `frontend/`; the server prints a warning if the dashboard build is missing.

## B. Docker (verified by CI, not locally)

```powershell
$env:NIDAA_STAFF_FILE = "$env:LOCALAPPDATA\NIDAA\secrets\staff.txt"     # one random token per line file
$env:NIDAA_OPENAI_KEY_FILE = "$env:LOCALAPPDATA\NIDAA\secrets\openai.txt" # the key, never committed
docker compose -f compose.yaml -f compose.openai.yaml up --build -d --wait
```

- Multi-stage image: visitor app and dashboard are built in their own stages and copied to
  `frontend/dist/` and `frontend/dist/operations/`.
- `WITH_CLIP=true` (default) installs PyTorch CPU + transformers; weights go to the `models` volume (`/models`),
  reports to the `reports` volume (`/data`). Runs as uid 10001, read-only root filesystem, `/tmp` tmpfs.
- Secrets are Docker secret files, not environment variables and not image layers.
- `compose.openai.yaml` sets `OPENAI_TIMEOUT_SECONDS=8`, `OPENAI_MAX_RETRIES=1` so each call fails before
  the backend's 15 s limit. The E2E run used the code defaults (30 s, 2 retries) under the same 15 s limit.
- Published on `127.0.0.1:8010` only.

## C. Public host (prepared, not done)

Needed before any real visitor uses it:

1. HTTPS, one instance, a persistent disk mounted at `/data`, `NIDAA_MODE=production`, `USE_FIXTURES=false`
   (`backend/serve.py` refuses to start in production without these).
2. Secrets in the host's secret store: `STAFF_TOKEN_FILE`, `OPENAI_API_KEY_FILE`.
3. **Rate limiting** and an OpenAI monthly spending cap (not implemented in the app).
4. ≥ 4 GB RAM for CLIP on CPU (or `WITH_CLIP=false` → GPS-only location).
5. A privacy notice (audio goes to OpenAI), individual staff accounts, backups of `/data`.

`render.yaml` describes a **demo-only** free instance with fixture data (`NIDAA_MODE=demo`, `USE_FIXTURES=true`,
branch `codex/nidaa-deploy`). It does not run the real AI and must not hold real reports.
