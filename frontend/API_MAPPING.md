# API mapping — visitor app ↔ NIDAA backend

This mapping was made from a read-only review of `wadhabinhemaid/NIDAA` at commit `0baf678`, covering:
* `contracts/openapi.yaml`
* `contracts/schemas/*.json`
* `backend/main.py` and `backend/analysis.py`
* `backend/models.py`

All requests are relative to `/api/v1`. All responses use the envelope `{ok, data, error:{code,message}}`, which `httpService.request()` unwraps.

## Endpoints

| Screen / action | Call (`services.*`) | HTTP | Request | Response used |
|---|---|---|---|---|
| Voice → "Understand my request" | `analyzeAssistance({audio, language})` | `POST /assistance/analyze` multipart | `language` + `audio` (WAV) | `Assistance`: original_text, language, arabic_text, category, priority, route, reply, needs_review |
| Text → "Understand my request"; Review → edit | `analyzeAssistance({text, language})` | same | `language` + `text` (≤4000) | same |
| Camera → "Use this photo" (Analysis screen) | `analyzeLocation({image, gps})` | `POST /location/analyze` multipart | `image` (JPEG ≤1600 px, ≤5 MiB) + optional `lat` & `lng` together | `Location`: status, landmark_id, landmark_name, lat, lng, similarity, source, candidates[] |
| Review → "Confirm and send" | `createReport({text|audio, language, image, gps})` | `POST /reports` multipart → **201** | the same fields again: `language` + (`text` XOR `audio`) + `image`? + `lat`/`lng`? | `Created`: Report + **`tracking_token`** |
| Track → "Show status", polling every 20 s | `getReport({id, token})` | `GET /reports/{id}` + `Authorization: Bearer <tracking_token>` | — | `Report`: status, id, created_at, assistance, location |
| (optional) | `health()` | `GET /health` | — | database, language, vision, staff_configured |

The backend **re-runs both analyses** inside `POST /reports` (`backend/main.py:create`). The frontend therefore resends the visitor's confirmed text (or audio), photo and device GPS. It does not send the earlier analysis result.

## Rules the frontend enforces

| Backend rule (source) | Frontend behaviour |
|---|---|
| `text` XOR `audio` → 422 otherwise (`analysis.request_input`) | Typed or edited text is sent as `text`. Audio is sent only when there is no text. |
| `lat` and `lng` both or neither (`analysis.position`) | `gpsFields()` sends both or nothing. |
| Audio is PCM WAV ≤60 s, ≤5 MiB (README) | `lib/wav.js` converts the recording to 16 kHz mono 16-bit WAV (~1.9 MB at 60 s), and the recorder stops at 60 s. |
| Images JPEG/PNG ≤12 MP, ≤5 MiB | Canvas re-encode to JPEG, longest edge 1600 px (this also strips EXIF/GPS metadata). |
| `source == none` ⇔ `lat == null` (`models.Location`) | No coordinates means no marker, ever. |
| Visitor token is `secrets.token_urlsafe(32)`, ~43 chars | The token is shown in monospace with Copy, saved on the device (localStorage, `nidaa.recentReport`), and pasted into Track. |
| Report status ∈ new, assigned, in_progress, resolved | The timeline highlights only the returned value. Unknown values are shown verbatim. |

## Error handling

| HTTP | `kind` | Visitor sees | Recovery |
|---|---|---|---|
| 400 / 413 / 415 / 422 | input | "We couldn't read that" | Retry, edit, or retake |
| 401 / 403 | auth | "Report not found" (does not reveal which field was wrong) | Re-enter the code |
| 404 | not_found | "Report not found" | Re-enter the code |
| 502 / 503 / 504 | unavailable | "Service temporarily unavailable — your message is kept" | Retry, or type instead |
| fetch failure / offline | network | "No connection" | Retry |
| client timeout (30–45 s) | timeout | "This is taking too long" | Retry |
| non-envelope body | contract | "Something went wrong" + code | Retry |

## Open items for Member 02

1. **Corrected location.** `position` accepts only device lat/lng, so a location the visitor confirmed or corrected by hand is **not sent** (it would look like GPS). If the team wants it, add fields such as `confirmed_lat`, `confirmed_lng` and `confirmed_source`, then set `CONFIRMED_LOCATION_FIELDS` in `services/contract.js`.
2. **Status timestamps.** `Report` has only `created_at`. If you add a `history` array (`[{status, at}]`), the timeline shows a time beside each step automatically.
3. **Audio container.** The frontend already sends WAV. Check that the STT engine (M01) accepts 16 kHz mono.
4. **Build order in Docker.** Build the visitor app to `frontend/dist`, then copy the dashboard to `frontend/dist/operations/`.
5. **911 coverage.** `ai/nlp/data/emergency_guidance.json` marks 911 in Madinah as "PARTIAL". Several public sources list 911 as the unified number for Madinah. Please confirm it against an official Ministry of Interior page before the demo.
