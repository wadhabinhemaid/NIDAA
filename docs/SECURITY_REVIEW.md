# NIDAA — Security & Privacy Review (2026-12-16)

Scope: the integrated branch. Method: code reading, secret scans, live probes against a local server,
dependency audit. This is a hackathon-level review, not a penetration test.

## Secrets

| Check | Result |
|---|---|
| OpenAI key in any commit on any branch (`git log --all -S`) | not found |
| Key / staff token in tracked files | not found |
| `.env` tracked | no (only `.env.example` files, placeholders) |
| Key, staff token, `sk-…` pattern, `OPENAI_API_KEY`/`STAFF_TOKEN` names in visitor + dashboard bundles | none |
| Key / token in docs, screenshots, E2E results | none (scanned) |
| Key source | server env `OPENAI_API_KEY` or `OPENAI_API_KEY_FILE` (Docker secret); `Settings.__repr__` hides it |
| Staff token | `STAFF_TOKEN` or `STAFF_TOKEN_FILE`; typed by staff, kept in `sessionStorage` (cleared with the tab) |

`backend/demo.py` (fixture mode only) prints a *temporary, random* staff token to the local terminal by design.

## Access control (probed live)

- Report list and status changes require the staff token (`secrets.compare_digest`) → 401/403 otherwise.
- A visitor reads only their own report: tracking tokens are random, stored as SHA-256, compared in constant
  time; another visitor's token → 403; a visitor token cannot list reports (E2E S16).
- Status values are an enum; anything else → 422.

## Input handling

- Pydantic validation on every field; text ≤ 4000 chars; language code pattern `^[a-zA-Z-]+$`; lat/lng ranges.
- Uploads ≤ 5 MiB each, type checked by content (magic bytes), not by name; WAV duration and silence checked
  before any API call; images decoded with size limits (12 MP). Raw uploads are **not stored**.
- Hosted modes: request body ≤ 11 MiB and `Content-Length` required; `/docs` disabled.
- SQLite access uses parameters (no string-built SQL).

## AI safety & honesty controls

- `original_text` is the visitor's own words, never taken from the model.
- Urgent or unclear cases carry 911/997 guidance and `needs_review`; unclear audio → 422 with guidance, not a guess.
- Location: OpenAI never produces coordinates; CLIP below threshold or conflicting with GPS → no landmark.
- Provider failure → 503 with `data: null` (E2E S14); mock/fixture providers refuse to run unless `DEMO_MODE=true`,
  and fixture responses are marked (`X-NIDAA-Mode: fixture`, separate `.fixture.db`).
- The UI states that no report is sent to any government or emergency service (simulation banner).

## Logging & privacy

- Server logs only metadata (input type, language, category, priority, latency) — no visitor text, transcript,
  audio, image, token or key. Uvicorn access logs contain paths and report ids, not tokens.
- The visitor app keeps the language and the most recent report (id + tracking token) in `localStorage` so the
  visitor can track it later. On a shared phone another person could see that one report. Accepted for the demo.
- Images and audio are sent to OpenAI (audio) or processed locally (images, CLIP). Audio is sent to OpenAI under
  its API data policy; production needs a privacy notice and consent text.

## Headers

`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`,
`Cache-Control: no-store`, HSTS on HTTPS in hosted modes. No CORS (same origin).

## Dependencies

`npm audit --omit=dev`: 0 vulnerabilities in both frontend packages. Python dependencies are pinned
(`backend/requirements.txt`, `ai/nlp/requirements-runtime.txt`); a Python CVE scan (pip-audit) was **not** run.

## Open risks (not fixed — see KNOWN_LIMITATIONS.md)

1. **No rate limiting.** Anyone can call `assistance/analyze` repeatedly and spend OpenAI credit. Needed before
   any public deployment (reverse-proxy limit or per-IP limiter, plus an OpenAI spending cap).
2. **No Content-Security-Policy.** The apps load map tiles from OpenStreetMap; a CSP should be added with those hosts.
3. **One shared staff token.** No individual staff accounts, roles or audit trail of who changed a status.
4. Docker container runs as non-root (uid 10001), read-only root filesystem in Compose; not re-verified locally
   (no Docker on this machine) — verified by the CI `container` job.
