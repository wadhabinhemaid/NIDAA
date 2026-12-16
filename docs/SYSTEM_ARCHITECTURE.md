# NIDAA | نِداء — System Architecture

One FastAPI process serves the visitor app, the operations dashboard and the API from one origin.
No secret ever reaches the browser: the OpenAI key and the staff token live only on the server.

```
                 Visitor phone (browser)                         Staff (browser)
           ┌──────────────────────────────┐            ┌──────────────────────────┐
           │ M03 Visitor app  (React/Vite)│            │ M04 Operations dashboard │
           │  /  (#home #voice #text      │            │  /operations/            │
           │      #camera #review #sent   │            │  staff token in          │
           │      #track #emergency)      │            │  sessionStorage only     │
           └──────────────┬───────────────┘            └────────────┬─────────────┘
                          │ same origin, /api/v1/*  (no CORS)         │ Bearer staff token
                          ▼                                           ▼
           ┌─────────────────────────────────────────────────────────────────────────┐
           │ M02 Backend — FastAPI (backend/main.py, backend/analysis.py)            │
           │  • strict Pydantic validation, 5 MiB per upload, 4000 chars text        │
           │  • one 15 s limit per AI call, error codes 422 / 503 (never fake data)  │
           │  • server-side analysis cache (15 min) = review and saved report agree  │
           │  • SQLite (DB_PATH, /data in Docker); tracking tokens stored as SHA-256 │
           │  • security headers, Cache-Control: no-store, /docs off when hosted     │
           └───────┬───────────────────────────────┬─────────────────────────────────┘
                   │ ai.nlp.analyze_assistance     │ ai.vision.analyze_location
                   ▼                               ▼
     ┌───────────────────────────────┐   ┌────────────────────────────────────────┐
     │ M01 Language engine (ai/nlp)  │   │ M05 Visual location engine (ai/vision) │
     │  audio checks → OpenAI STT    │   │  CLIP ViT-L/14 (local, CPU)            │
     │  (gpt-4o-transcribe) → gates  │   │  10 Madinah landmarks, 113 ref. images │
     │  → structured analysis        │   │  cosine similarity ≥ 0.87 + margin     │
     │  (gpt-5.4-mini) → safety rules│   │  → else "unknown" (never invented)     │
     │  (997/911, negation, review)  │   │  GPS fusion: agree → fused,            │
     │  warm-up thread at startup    │   │  conflict → GPS only, no landmark      │
     └───────────────┬───────────────┘   └────────────────────────────────────────┘
                     ▼
              OpenAI API (server-side key; OPENAI_API_KEY or OPENAI_API_KEY_FILE)
```

## Routes

| Path | What | Auth |
|---|---|---|
| `/` | Visitor app (SPA, hash routes, en/ar/tr, RTL for Arabic) | none |
| `/operations/` | Operations dashboard | staff token (typed by staff, kept in sessionStorage) |
| `/api/v1/health` | engine and database status | none, no secrets |
| `POST /api/v1/assistance/analyze` | text or audio → assistance object | none |
| `POST /api/v1/location/analyze` | photo and/or GPS → location object | none |
| `POST /api/v1/reports` | create report (server re-uses the reviewed analysis) | none → returns id + tracking token |
| `GET /api/v1/reports/{id}` | one report | its tracking token, or staff |
| `GET /api/v1/reports` | list | staff |
| `PATCH /api/v1/reports/{id}/status` | new → assigned → in_progress → resolved | staff |
| `/docs` | Swagger UI | local mode only (404 in demo/production) |

## Report lifecycle (verified end to end, E2E S15/S20)

1. Visitor speaks or types → `assistance/analyze` (M01). The visitor sees the category, the reply in
   their language and the Arabic translation for staff.
2. Optional photo and/or GPS → `location/analyze` (M05). The visitor confirms the place on a map.
3. Review screen → "Confirm and send" (guarded against double taps) → `POST /reports`.
   The server recomputes the analysis from the same inputs; the 15-minute cache makes it the
   exact analysis the visitor reviewed (no second OpenAI call, no drift).
4. Staff see the report within 3 s (dashboard polling), open it (original text, Arabic translation,
   priority, location with similarity shown as "not a confidence"), change its status.
5. The visitor's tracking screen shows the new status.

## Failure behaviour (all verified)

| Failure | What the visitor sees |
|---|---|
| OpenAI unavailable / bad key / timeout | 503 "service temporarily unavailable", text kept, retry — no invented result |
| Unclear or empty audio | 422 with localized "record again or type" + 911/997 guidance |
| No landmark match / conflicting GPS | "No landmark recognized", map confirmation; GPS used, no landmark claimed |
| No microphone / camera / GPS | type instead / upload photo / continue without location |
| Network loss | "No connection", text kept, retry succeeds |

## Repository map

| Path | Owner | Content |
|---|---|---|
| `ai/nlp/` | M01 | language engine, prompts, evaluation sets and reports |
| `backend/`, `contracts/`, `tests/` | M02 | API, schemas, OpenAPI, integration + hosting tests |
| `frontend/src/visitor/`, `frontend/src/shared/ui/` | M03 | visitor app and shared design system |
| `frontend/src/operations/` | M04 | dashboard (own package, built to `frontend/dist/operations`) |
| `ai/vision/` | M05 | CLIP engine, landmark index, evaluation |
| `tests/e2e/` | integration | real-browser end-to-end scenarios |
| `docs/` | integration | these documents, screenshots, E2E results |
