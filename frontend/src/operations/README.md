# NIDAA Operations Dashboard (Member 04)

A staff-only dashboard that uses `GET /api/v1/reports` and `PATCH /api/v1/reports/{id}/status`.
React + Vite, Leaflet / OpenStreetMap, Arabic (RTL, default) and English (LTR).

## Run

```powershell
cd frontend/src/operations
npm install
```

| Goal | Command | Notes |
|---|---|---|
| Against M02's backend | `npm run dev` | Proxies `/api` to `VITE_API_BASE` (default `http://localhost:8000`). Open http://localhost:5174 |
| Against the dev mock backend | `npm run mock` then `npm run dev` (two terminals) | Mock staff token: `dev-staff-token` (`MOCK_STAFF_TOKEN` to change). **Not the real backend.** |
| Make a report arrive (mock only) | `node dev/post-sample-report.mjs gps` (or `landmark`, `unknown`) | Shows the new-report toast and badge without the visitor app |
| Fixtures only, no server | `npm run dev:fixtures` | A "DEV FIXTURES" banner is always shown. Any non-empty token is accepted |
| Tests | `npm test` | Unit, component and contract tests |
| Contract tests vs real backend | `CONTRACT_BASE_URL=http://localhost:8000 CONTRACT_STAFF_TOKEN=<staff token> npm test` | Bash syntax. In PowerShell, set `$env:CONTRACT_BASE_URL` and `$env:CONTRACT_STAFF_TOKEN` first |
| Production build | `npm run build` | Output goes to `dist/` |

Copy `.env.example` to `.env` to change `VITE_API_BASE` or the poll interval. No provider keys
belong here: the dashboard only ever talks to the NIDAA server.

## Switch to the real backend

The dashboard always calls **same-origin** `/api/v1/...`; `src/api/client.js` has no base URL and is unchanged.
How the requests reach M02's backend depends on how the dashboard is served:

1. **Development or the demo laptop:** set `VITE_API_BASE` in `.env` to M02's server, for example `VITE_API_BASE=https://nidaa-staging.example`.
   Then run `npm run dev`. The Vite dev server forwards `/api` there, so the browser needs no CORS and no keys.
2. **FastAPI build:** from `frontend/src/operations` run `npm ci` and `npm run build:backend`.
   This writes `frontend/dist/operations/` with asset URLs under `/operations/`. Build it after
   the visitor app, before starting FastAPI or building the Docker image. Leave
   `VITE_USE_FIXTURES` unset so the dashboard calls FastAPI. From the repository root run
   `python -m backend.demo`, then open http://127.0.0.1:8000/operations/ and enter the
   temporary staff token printed in your terminal. Use synthetic reports only in demo mode.
   `VITE_API_BASE` is only read by the dev server, not baked into the build.
   If the team instead wants the dashboard on a different origin from the API, that needs a small change in `client.js` plus CORS on the backend.
   That is a contract-level decision for M02 and M04 together.
3. **Staff login (checked against M02's repo, commit `39d3a6e`):** M02's backend uses `Authorization: Bearer <STAFF_TOKEN>`.
   `STAFF_TOKEN` is set on the server, and `python -m backend.demo` prints a temporary one. That is exactly what this dashboard sends, so no change is needed.
   Missing token → 401, wrong token → 403; `GET /reports` returns a plain array, newest first.
   Still to agree with M02: how staff get the token at the demo, and per-staff accounts before any real deployment (their README lists this as pending).
4. **Check the switch:** run `CONTRACT_BASE_URL=<backend> CONTRACT_STAFF_TOKEN=<token> npm test` (contract tests against the real server).
   Then follow `research/demo_script.md` once end to end.

## What it does

**Screen layout:** a top bar, summary cards and a filter bar sit above the list and the map. The details drawer opens beside them. The page never scrolls; the list and drawer scroll inside their own panels.
- **Wide screens (1400 px and up):** list | map | drawer.
- **Below 1100 px (half-screen):** the map is stacked above the list, and the drawer covers the list so the selected marker stays visible.
- **Screenshots:** see `research/screenshots/`.

- **New reports:** a report that arrives after the first load shows a toast (with *Open*), a short row highlight, and a **لم يُفتح / Unopened** badge until it is opened.
- **Sorting and quick actions:** priority, status and created time are sortable (`aria-sort` and an arrow show the current sort).
  Each row has **Open** and **Assign** buttons. Assign is enabled only for `new` reports: one click PATCHes `assigned` and shows a toast.
- **Keyboard:** `↓`/`↑` move between reports (and open them), `Esc` closes the drawer, `/` focuses search, `?` shows the shortcut list.
  Keys are ignored while typing in a field.
- **Map extras:**
  - Nearby markers cluster into a numbered circle, colored by its most urgent report.
  - Clicking a cluster zooms in. Reports at identical coordinates are listed instead of being spread out, because spreading them would invent positions.
  - **Show all reports** fits every marker; hovering a marker shows a preview. The legend collapses on small maps.
- **Dark mode:** a toggle in the top bar, remembered in `localStorage`. The dark palette is the `[data-theme="dark"]` block in `tokens.css`, and both themes are checked for WCAG AA by `tests/tokens.test.js`.
- **Wording:** every user-visible string is in `src/strings.js`, with a glossary at the top (بلاغ، الأولوية، عاجل، مُسند، محاكاة، تقريبي، …).
  `tests/strings.test.js` fails if Arabic text contains Latin letters or a banned synonym. The one allowed exception is the "English" label on the language switch.
- **Staff guard:** staff enter an access token, and it is checked against the staff-only `GET /reports` before it is accepted.
  It is kept in `sessionStorage` only and sent as `Authorization: Bearer`. A 401 or 403 at any later point signs the user out with a message.
- **Top bar:** title, Arabic/English toggle (RTL is the default), sign out, the last update time (UTC), and a live pulse.
  The pulse turns into "paused" while refreshes are failing.
- **Summary cards:** total, urgent, unassigned (`new`) and resolved, counted over all reports. Clicking a card applies that filter; *Total* clears all filters.
- **Search and filters:** free-text search (visitor text, translation, reply, landmark, report ID), plus category, priority and status.
  Active filters show as removable chips with *Clear all*. Sorting is urgent → high → normal, newest first. Skeleton rows show during the first load.
- **Map (Leaflet / OSM):** markers are colored by priority (urgent red, high orange, normal gray), with a legend.
  - `location.status == "matched"`: dashed marker labelled **APPROXIMATE** (landmark coordinates).
  - `location.source == "gps"`: solid marker labelled "visitor GPS (unverified)".
  - Null coordinates: list only. Nothing is ever placed by guessing.
  - Selecting a row zooms to its marker and highlights both; clicking a marker selects its row.
  - Marker colors are read from the design tokens.
- **Details drawer:**
  - Priority, status, category and needs-review chips.
  - Original text, Arabic translation (hidden when the original is Arabic), reply, location, and `created_at` in UTC plus Asia/Riyadh local time.
  - Status change with a confirmation step (`PATCH /reports/{id}/status`), and a 4-step status stepper.
  - A timeline of the changes made or seen *in this session*. The contract has no history endpoint, and the UI says so.
  - Esc closes the drawer and returns focus to the row.
- **Simulated routing (labelled SIMULATION, no external call):**
  - Suggests the responsible unit from `route`.
  - Builds a copyable handoff summary: category, priority, original and Arabic text, and location (labelled approximate or visitor GPS, never invented).
  - On confirm, sets a `new` report to `assigned` via PATCH. A report that is already further along is not moved backwards; the routing is only logged.
  - Every action goes to an in-session audit log (last 5 shown).
  - The banner on every screen says that government and emergency integration is simulated and that visitors are directed to official emergency services. It shows no emergency number until one is confirmed for Saudi Arabia.
- **Failure states:** loading, empty, filtered-empty, 401, 403, 404, 400/422, 503, network or timeout (10 s), and contract mismatch.
  After a failed refresh the last good data stays on screen with a Retry button. Records that fail schema validation are skipped and counted.
- **Secrets:** any `*token*`, `*secret*` or `*password*` key is removed from API data before it reaches state, the DOM, the handoff text or the logs. Nothing is written to `console`.
- **Design tokens:** every color, font, radius, spacing, shadow and motion value is in `src/ui/tokens.css`.
  `src/ui/ui.css` and `src/app.css` only reference the variables, and all text/background pairs meet WCAG AA (lowest 5.9:1).
  Focus rings use `:focus-visible`; reduced-motion is respected.

## Layout

```
contract/report.schema.json   PROVISIONAL mirror of the v1 report/envelope (playbook V2 p.8-9)
fixtures/reports.dev.json     DEV FIXTURES (labelled), used by tests and dev:fixtures
dev/mock-server.mjs           DEV MOCK BACKEND for local end-to-end runs and contract tests
src/api/                      HTTP client, schema validation, fixtures adapter
src/lib/reports.js            sorting, filtering, map placement, secret stripping
src/components/               TopBar, LoginScreen, SummaryCards, FilterBar, ReportList, MapView, ReportDrawer, Toasts, ShortcutsHelp
src/lib/handoff.js            simulated-routing unit + handoff lines/summary (text only)
src/lib/cluster.js            screen-space marker clustering (pure, tested)
src/strings.js                ALL wording (Arabic + English) and the Arabic glossary
dev/post-sample-report.mjs    DEV: send one sample report to the mock
src/ui/                       TEMPORARY shim for M03's shared/ui; tokens.css = the one tokens file
tests/                        vitest: unit, component, contract
```

## Stand-ins that must be replaced (owners)

These exist only because `backend/`, `contracts/` and `frontend/src/shared/ui/` did not exist yet.

| Stand-in | Replace with | Owner | What to ask |
|---|---|---|---|
| `contract/report.schema.json` | M02's `contracts/schemas/report.json` | **M02** | Published in their repo. Same fields, enums and required keys as ours; ours adds the both-or-neither lat/lng rule. The visitor token is `tracking_token` here too, matching M02; the dashboard strips any `*token*` key and never shows or logs it |
| Bearer-token staff login | M02's `STAFF_TOKEN` bearer (confirmed in their repo) | **M02** | Matches already. Agree how staff get the token for the demo |
| `dev/mock-server.mjs` | M02's FastAPI backend | **M02** | Then re-run the contract tests and the timing log against it |
| `src/ui/index.jsx` + `tokens.css` + `ui.css` | `frontend/src/shared/ui/` | **M03** | Publish Button, Card, Badge, Banner, Spinner and Field (or the equivalents) and the design tokens. Swapping is a one-file change in `src/ui/index.jsx` |
| Own `package.json` / `vite.config.js` | Shared `frontend/` root | **M03/M02** | Where the single frontend app lives, so `/operations` and the visitor app ship together from one link |
| Map rule for GPS-only reports | Team decision | **M02 + M05** | The contract gives GPS-only reports `status=unknown` *with* coordinates. This dashboard maps them as "visitor GPS" and keeps all null-coordinate reports off the map. Confirm this is wanted |
