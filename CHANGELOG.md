# Changelog

## Integration — 2026-12-16 (`integration/nidaa-full-system`)

### Added
- Real-browser end-to-end suite `tests/e2e/run_e2e.py` (Chromium, live OpenAI, local CLIP; 23 checks).
- `scripts/start_windows.ps1`: one-command local start with real providers.
- `npm run build:all` in `frontend/` (visitor app, then dashboard).
- M01 startup warm-up (no API call), `NIDAA_NLP_PRELOAD=false` to disable.
- Server-side analysis cache (`NIDAA_ANALYSIS_CACHE_SECONDS`, default 900).
- Docker: CLIP by default (`WITH_CLIP`), `/models` volume, CI `container` and `visitor` jobs.
- Docs: `docs/` (architecture, tests, AI evaluation, deployment, security, limitations, demo, integration),
  real screenshots and E2E results.

### Merged
- PR #5 (M02: M01 + M05 connected to M04, Docker offline check) and PR #8 (button labels on small phones).

### Fixed
- One OpenAI call per report; saved report equals reviewed analysis; no duplicate report on double tap.
- Unclear-audio guidance (911/997) visible to the visitor.
- Pure-noise recordings transcribed as "context:" are rejected.
- First request after restart no longer exceeds the 15 s limit.
- CLIP loading is thread-safe.
- Dashboard: search focus after Esc + "/"; tests on Node 25+; dashboard build no longer lost on visitor rebuild.
- Visitor: microphone-unavailable states, header logo overflow.

### Evaluated (no change to data or labels)
- M05 re-run with real CLIP: top-1 75.0%, accepted 60.7%, unknown rejection 94.4% (threshold 0.87, tuned on test set).
