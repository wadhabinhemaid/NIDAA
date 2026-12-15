# NIDAA | نداء — Visitor App & Design System (Member 03)

*When words fail, places speak. · حين تعجز الكلمات، يتحدث المكان*

The visitor-facing frontend and the shared NIDAA design system. It is built with React 18 and Vite 5, using CSS design tokens, CSS/SVG motion (no 3D or animation libraries), Lucide icons, and Leaflet with OpenStreetMap (a schematic map is the fallback).

**Interactive preview (demo data):** https://claude.ai/artifact/YFi9w6JkE8qYWkbiuLZSD3

> Scope: UI/UX, frontend, prototype, design system and handoff only. This package does **not** touch the backend, the AI engines, GitHub or deployment. Member 02 owns integration and deployment.

---

## 1. Where the files go in the team repository

The structure follows `README.md` → "التكامل المقترح" in `wadhabinhemaid/NIDAA`. It was reviewed read-only at commit `0baf678`.

| This package | Repository path | Owner |
|---|---|---|
| `src/visitor/**` | `frontend/src/visitor/` | M03 |
| `src/shared/ui/**` | `frontend/src/shared/ui/` | M03 (used by M04) |
| `src/main.jsx`, `index.html`, `public/**`, `package.json`, `vite.config.js`, `.env.example` | `frontend/` (visitor app root) | M03, merged by M02 |

`backend/main.py` serves `frontend/dist/index.html` as the visitor site and `frontend/dist/operations/` as the dashboard. `npm run build` here writes `frontend/dist/`. The existing Dockerfile copies the dashboard into `frontend/dist/operations/`, so M02 should build the visitor app **first** (or in its own Docker stage) and then copy the dashboard on top.

## 2. Run

```bash
cd frontend
npm install
npm run dev          # demo data, http://localhost:5173 (no backend needed)
npm run dev:api      # real backend: /api is proxied to VITE_API_TARGET (default http://localhost:8000)
npm run build        # production build in API mode → frontend/dist
npm run build:demo   # static demo build (no backend)
npm run build:preview  # the sandboxed Claude preview (schematic map) → dist-preview
```

Camera, microphone and GPS need **HTTPS** on phones. Use the deployed HTTPS URL, or `localhost` on a computer.

## 3. Environment variables (all public, so no secrets)

| Variable | Values | Purpose |
|---|---|---|
| `VITE_DATA_MODE` | `demo` (default) / `api` | `demo` uses the in-browser demonstration service and is always badged "Demo". `api` uses the real NIDAA backend. `npm run build` sets `api`. |
| `VITE_API_TARGET` | URL | Backend that the dev server proxies `/api` to. Not used in the built app. |
| `VITE_API_BASE` | empty / URL | Leave it empty when FastAPI serves the app (same origin, recommended). Set it only for a separate origin, in which case the backend needs CORS. |
| `VITE_MAP_MODE` | `auto` / `schematic` | `auto` uses Leaflet + OSM and falls back to the schematic map if tiles fail. `schematic` always uses the schematic map. |

The frontend never holds provider keys or the staff token.

## 4. Service layer: replacing demo with the real API

```
src/visitor/services/
  contract.js      ← every backend assumption (endpoints, fields, auth, limits, enums)
  httpService.js   ← real client (envelope parsing, timeouts, error kinds)
  mockService.js   ← demonstration service (same interface, contract-shaped results)
  index.js         ← picks one with VITE_DATA_MODE
src/visitor/demo/  ← demonstration data only (landmarks, photos, copy, demo settings)
```

Screens only call `services.*`. To go live, build with `VITE_DATA_MODE=api`; no UI code changes. See **API_MAPPING.md** for each endpoint, field and error.

## 5. Honesty rules built into the UI

* Demo mode is always visible: a gold "Demo" pill on every screen, plus "Demo" labels on simulated transcripts, camera scenes, GPS, AI replies, submissions and status updates.
* The API build has **no fallback to demo**. Failures show a recovery state, and nothing is faked.
* Similarity scores are never shown as percentages ("similarity score, not a certainty — please confirm").
* The landmark (emerald pin), the visitor's GPS (blue dot with accuracy ring) and a hand-placed point (gold pin) are drawn and labelled separately. An `unknown` result draws no landmark marker.
* Only **device GPS** is ever sent as `lat`/`lng`. A landmark or a hand-placed pin is never disguised as GPS.
* The timeline highlights only the status returned by the backend.
* A prototype notice says routing is simulated and not official dispatch. Emergency guidance (911, 997) is one tap away on every screen, using the team's `emergency_guidance.json` wording.
* The footer says: "prototype for Madinah Thon 2026, not an official government service".

## 6. Design system (shared with M04)

`src/shared/ui/`:
* **Tokens:** `tokens.css` and `tokens.js` (colors, type, 8px spacing, radii, elevation, motion and spring curves).
* **Components:** NidaaOrb, GlassSurface (alias GlassCard), PrimaryButton (spring + magnetic), FloatingNavigation (animated indicator), LanguageSelector, LoadingState, ErrorState, Sheet (spring, drag to close), ArchFrame, StarLattice, Logo, Atmosphere (parallax).
* **Motion:** `motion.css` and `motion.js` (View Transitions with a shared orb element, staggered entrances, parallax, magnetic hover, progress bars).
* **Bridge:** `nidaa-bridge.css` is an optional file that maps M04's `--nidaa-*` variables onto these tokens without editing their components.

Visitor-specific components are in `src/visitor/components/`: VoiceInterface (`screens/VoiceScreen.jsx` + `LiveWave`), CameraInterface (`screens/CameraScreen.jsx`), LocationConfirmation (`screens/LocationScreen.jsx` + `LocationMap`/`SchematicMap`), AssistanceReview, ReportTimeline and Shell.

## 7. Screens (hash routes)

`#splash` · `#language` · `#home` · `#voice` · `#text` · `#camera` · `#analysis` · `#location` · `#review` · `#sent` · `#track` · `#emergency` · `#states` (demo only: a gallery of every loading, error and permission state)

## 8. Assets and licences

* `public/brand/nidaa-mark.svg` is a vector redraw of the team logo (pin + mosque + signal arcs). Replace it with the official vector and every screen updates.
* `public/demo/*.jpg` are three photos from the team dataset (`ai/vision/data/SOURCES.csv`, Wikimedia Commons), credited in the UI:
  * Quba Mosque by Diego Delso (CC BY-SA 4.0)
  * Al-Masjid an-Nabawi by Meshari Alawfi (CC BY 4.0)
  * Mount Uhud by Adilakv (CC BY-SA 4.0)
* The fonts are IBM Plex Sans Arabic and Manrope (OFL), self-hosted through @fontsource.

## 9. Preview vs source: differences

| | Claude preview | Source (API build) |
|---|---|---|
| Data | Demo service | Real backend |
| Microphone | Simulated waveform + demo transcript (labelled); "Use my microphone" switches to the real device where the viewer allows it | Real mic → 16 kHz mono PCM WAV → `/assistance/analyze` |
| Camera | Three demo scenes + photo upload (labelled) | Live rear camera + upload |
| GPS | Demo position (labelled) | Real geolocation after consent |
| Map | Schematic map (street tiles are blocked in the sandbox) | Leaflet + OpenStreetMap, with automatic schematic fallback |
| Demo controls | Available (gold pill) | Not rendered |
