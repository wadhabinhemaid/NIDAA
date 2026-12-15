# Operations dashboard — test log (Member 04)

**Date:** 2026-12-15 (UTC+3 local machine, timestamps below in UTC)
**Branch:** `feat/m04-operations-dashboard`
**Machine:** Windows 11, Node 24.19.0, Vite 5.4.21, built-in Chromium browser pane

## Important: what this run is and is not

- **Backend under test: DEV MOCK BACKEND** (`frontend/src/operations/dev/mock-server.mjs`), not M02's
  FastAPI backend. `backend/` and `contracts/` did not exist yet when this was run.
- No AI engines (M01/M05) were involved. Report contents were injected directly; there is no
  analysis latency in these numbers.
- Everything ran on one machine over localhost. Real deployment adds network, HTTPS, the database and
  AI-engine time. **These numbers are a lower bound, not demo-ready results.** Re-run against
  M02's backend (same procedure below) before quoting any number in the pitch.

## Procedure

1. `node dev/mock-server.mjs` (port 8000) and `npm run dev` (Vite, port 5174, `/api` proxied to 8000).
   Dashboard poll interval `VITE_POLL_MS=3000` (default).
2. Signed in on the dashboard with the mock's dev staff token.
3. From the dashboard page, a script sent 10 `POST /api/v1/reports` requests (mixed categories,
   priorities and location types), waiting 0–1.5 s at random between them. For each, it measured
   time from just before sending the request until the report's row (`[data-report-id=<id>]`)
   appeared in the dashboard DOM.
4. Then 5 status updates were made through the detail panel. The time measured was from clicking
   "Update status" until the confirmation appeared.
5. The mock backend was stopped for about 4 s while the dashboard was open, then restarted.

## Results: request → visible on dashboard (n = 10)

| Run | Category | Priority | Location source | POST (ms) | Request → dashboard (ms) |
|---:|---|---|---|---:|---:|
| 1 | lost | normal | visual (matched) | 15 | 1413 |
| 2 | medical | urgent | gps | 10 | 2006 |
| 3 | mobility | high | none (unknown) | 11 | 2705 |
| 4 | security | high | fused (matched) | 10 | 2045 |
| 5 | other | normal | visual (unknown) | 7 | 1959 |
| 6 | lost | normal | visual (matched) | 14 | 2757 |
| 7 | medical | urgent | gps | 10 | 2263 |
| 8 | mobility | high | none (unknown) | 13 | 1598 |
| 9 | security | high | fused (matched) | 10 | 1837 |
| 10 | other | normal | visual (unknown) | 13 | 3748 |

- **Request → dashboard:** min 1413 ms · median 2026 ms · mean 2233 ms · max 3748 ms.
- **POST round-trip alone:** 7–15 ms.
- All 10 returned **201**, and all 10 appeared on the dashboard.

**Reading:** almost all of the delay is the 3 s polling interval, not the server. A new report appears
on the next poll, so the expected delay is about 0–3 s plus fetch time. Run 10 (3748 ms) went past one
interval, most likely because a poll was still in flight when the report was saved or because of
browser timer throttling. That was not investigated further. If the team needs a lower figure, shorten
`VITE_POLL_MS` or ask M02 for a push channel (SSE/WebSocket). That would be a contract change.

## Results: status update (PATCH) → confirmed in UI (n = 5)

| Run | New status | Click → confirmed (ms) |
|---:|---|---:|
| 1 | assigned | 8 |
| 2 | in_progress | 17 |
| 3 | resolved | 15 |
| 4 | assigned | 17 |
| 5 | assigned | 23 |

## Safety and failure checks during the run

| Check | Result |
|---|---|
| Visitor token from the 10 POST responses (named `follow_up_token` in the mock at the time of this run; now `tracking_token`) present anywhere in the dashboard HTML | **Not present** (pass) |
| Staff token present in page HTML | **Not present** (pass) |
| Tokens in the browser console | None. The only console errors were the browser's own `500` lines during the outage |
| Reports with `location.status = unknown` and null lat/lng on the map | Not drawn; listed with "unknown" location (pass) |
| Backend stopped for about 4 s | Dashboard kept the last 15 rows and showed an error banner with Retry (pass) |
| Backend restarted | Dashboard recovered on the next poll without reloading (pass) |
| Outage error wording | **Limitation:** through the Vite dev proxy, a stopped backend arrives as HTTP 500, so the banner says "unexpected server error" instead of "cannot reach server". A real 503 shows the 503 message (covered by component tests) |

## Automated tests (same day)

`npm test` in `frontend/src/operations`: **4 files, 58 tests, 58 passed.** The contract tests in that
run were against the dev mock backend. Re-run them against M02's backend with
`CONTRACT_BASE_URL=... CONTRACT_STAFF_TOKEN=... npm test`.

## Check against M02's real backend (2026-12-15, local)

- Source: https://github.com/wadhabinhemaid/NIDAA `main` at `39d3a6e`, cloned read-only; nothing pushed.
  Run locally with Python 3.11 (their README tests 3.12) in their own fixture mode: `USE_FIXTURES=true`, a throwaway `STAFF_TOKEN`, a scratch `DB_PATH`.
  Fixture mode means fixed classification and no landmark matching: **no real AI engines were involved.**
- `CONTRACT_BASE_URL=http://127.0.0.1:8001 npm test -- tests/contract.test.js`: **17/17 passed** against their server.
  This covers 401 without a token, 403 with a wrong token, a schema-valid 200 from `GET /reports` with no token keys, and PATCH 200 / 422 / 404.
- Dashboard (Vite with `VITE_API_BASE=http://127.0.0.1:8001`):
  - It listed the 3 reports created via multipart `POST /reports`. Quick assign PATCHed the server, which then reported 1 `assigned`. The confirmation toast showed, and there was no error banner.
  - Neither `tracking_token` nor the staff token appeared in the page HTML.
- **Not measured yet:** request → dashboard timings against their backend with real engines. The numbers above this section are from the dev mock.

## To redo against the real backend

Start M02's backend, then set `VITE_PROXY_TARGET` to its URL. Repeat steps 2–5, using the visitor app
(M03) to create reports instead of the script, and time from pressing "send" in the visitor app to the
row appearing on the dashboard. Record the AI analysis time separately.
