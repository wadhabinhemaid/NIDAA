# API Integration — Member 01 → Members 02 / 03 / 04 / 05

## Ownership
* **Member 02** owns `POST /api/v1/assistance/analyze`, the response envelope, persistence and deployment.
* **Member 01** owns the callable `analyze_assistance` (this module) and its tests.
* The frontend never calls OpenAI and never sees the key.

> The official contract is the team's `contracts/schemas/assistance.json` (Member 02).
> `ai/nlp/contracts/assistance.schema.json` is an older mirror of the same 8 fields, kept for the M01
> contract tests. No shared schema was modified.

## Errors the visitor sees
Engine input errors (`InvalidInputError` family, 4xx: empty input, bad audio, **unclear audio**) reach the
visitor through `backend/analysis.py` as **422 `INVALID_INPUT`** with the engine's message. For unclear audio
that message is in the visitor's language (from the `language` field; Arabic + English when unknown) and
always includes 911 / 997. Provider failures stay **503 `UNAVAILABLE`** with a generic message.

## Function signature
```python
from ai.nlp import analyze_assistance, analyze_assistance_async

analyze_assistance(
    text: str | None = None,          # typed message      (exactly one of text / audio)
    audio: bytes | None = None,       # raw upload bytes   (wav, mp3, m4a, mp4, ogg, webm, flac)
    language: str | None = None,      # visitor preference, ISO 639-1 ("ar", "en", "tr", ...)
    *,
    audio_filename: str | None = None,   # original filename (extension is validated)
    context: list[dict] | None = None,   # earlier turns of the SAME session: [{"role": "visitor"|"assistant", "text": "..."}]
    location: dict | None = None,        # Member 05 location object (context only)
    return_diagnostics: bool = False,    # evaluation only; never expose publicly
) -> AssistanceResult   # a plain dict with the 8 fields (also supports result.category / result.model_dump())
```
* **Returns a `dict`**, so `backend/analysis.py`'s `Assistance.model_validate(result, strict=True)`
  accepts it (strict mode rejects an instance of another Pydantic class). Verified live through
  `POST /api/v1/assistance/analyze` on 2026-12-15 (tr lost / ar urgent medical / en injection → 200).
* The backend calls it as `analyze_assistance(language=..., text=..., audio=...)`; that matches this signature.
* Runtime dependency: `ai/nlp/requirements-runtime.txt` (`openai`). The Dockerfile and backend CI install it
  next to `backend/requirements.txt`. Without it `/health` reports `language: unavailable` and the endpoint returns 503.
* Key: `OPENAI_API_KEY`, or `OPENAI_API_KEY_FILE` (path to a file holding the key, like `STAFF_TOKEN_FILE`). Set one, not both.
* Docker with the real engine (key file kept outside the project, like the staff token):
  ```powershell
  $env:NIDAA_OPENAI_KEY_FILE = Join-Path $env:LOCALAPPDATA 'NIDAA\secrets\openai.txt'   # file contains only the key
  docker compose -f compose.yaml -f compose.openai.yaml up --build -d --wait
  ```
  `compose.openai.yaml` sets `OPENAI_TIMEOUT_SECONDS=8` and `OPENAI_MAX_RETRIES=1` so the engine fails cleanly
  inside the backend's 15 s limit. Plain `compose.yaml` alone still works with `USE_FIXTURES=true` and no key.
* Text limit is 4000 characters, the same as the backend's form validation.
* **Synchronous.** For FastAPI use `await analyze_assistance_async(...)` (runs in a worker thread;
  an in-flight OpenAI call is bounded by `OPENAI_TIMEOUT_SECONDS`).
* `language` (input) = UI/visitor preference → reply language and transcription hint.
  `language` (output) = **detected** language of the visitor's message.
* Typical latency (live, text): median ≈ 2.0 s, p95 ≈ 3.1–3.2 s. Audio adds ≈ 0.6–1 s.

## Returned object (public contract — exactly 8 fields)
```json
{"original_text": "...", "language": "tr", "arabic_text": "...", "category": "lost|mobility|medical|security|other",
 "priority": "normal|high|urgent", "route": "visitor_support|mobility_support|medical_support|security_support|manual_review",
 "reply": "...", "needs_review": false}
```
Guarantees: `route` always matches `category` (`other → manual_review`); `original_text` is the
verbatim input (or verbatim transcript), never model-rewritten; no coordinates, confidence scores,
diagnoses or responder assignments are added; urgent replies start with verified emergency guidance.

## Errors → shared envelope
Every exception is a `NidaaAIError` with `.code`, `.message` (safe to show), `.http_status`, and `.to_envelope()`.

| Exception | `code` | HTTP | When |
|---|---|---|---|
| `InvalidInputError` | `INVALID_INPUT` | 400 | empty, both text+audio, too long, bad language code, malformed context/location |
| `UnsupportedAudioError` | `INVALID_INPUT` | 422 | bad extension, corrupted/unknown audio, too large/long |
| `AudioUnintelligibleError` | `AUDIO_UNINTELLIGIBLE` | 422 | silence, too short, low-confidence or hallucinated transcript (message includes 911/997 guidance) |
| `ProviderUnavailableError` | `PROVIDER_UNAVAILABLE` | 503 | network / 5xx after retries |
| `ProviderTimeoutError` | `PROVIDER_TIMEOUT` | 503 | timeout after retries |
| `ProviderRateLimitError` | `PROVIDER_RATE_LIMITED` | 503 | 429 after retries (Retry-After honoured) |
| `ProviderAuthError` | `PROVIDER_AUTH_FAILED` | 503 | server key rejected (not the visitor's fault → not 401) |
| `ProviderConfigError` | `PROVIDER_NOT_CONFIGURED` | 503 | missing key / model unavailable / bad provider setting |
| `InvalidModelOutputError` | `AI_OUTPUT_INVALID` | 503 | invalid structured output after one repair attempt |

`AUDIO_UNINTELLIGIBLE` and `PROVIDER_*` codes are proposed additions to the shared code list —
**Member 02 to approve** (or map them to `INVALID_INPUT` / a generic 503 code).

## Member 02 — FastAPI example
```python
from fastapi import APIRouter, File, Form, UploadFile
from fastapi.responses import JSONResponse
from ai.nlp import analyze_assistance_async, NidaaAIError

router = APIRouter(prefix="/api/v1")

@router.post("/assistance/analyze")
async def analyze(text: str | None = Form(None), language: str | None = Form(None),
                  audio: UploadFile | None = File(None)):
    try:
        audio_bytes = await audio.read() if audio else None
        result = await analyze_assistance_async(text=text, audio=audio_bytes, language=language,
                                                audio_filename=audio.filename if audio else None)
        return {"ok": True, "data": result.model_dump(), "error": None}
    except NidaaAIError as e:
        return JSONResponse(status_code=e.http_status, content=e.to_envelope())
```
Cap upload size at the web server too (module limit: 10 MB / 120 s). Do not store audio longer than needed.

## Member 03 (visitor app)
* Show `reply` to the visitor (already in their language). Urgent replies begin with 911/997 guidance: show it prominently.
* On `AUDIO_UNINTELLIGIBLE`, ask the visitor to record again or type, and show the message (it contains emergency guidance).
* Pass the UI language as `language`. Fixture mode for UI work without a key: `AI_PROVIDER=fixture DEMO_MODE=true`
  with the exact texts in `contracts/fixtures/` (replies are prefixed `[FIXTURE]`).

## Member 04 (operations dashboard)
Display `arabic_text`, `category`, `priority`, `route`, `needs_review` (+ `original_text`). Treat `route` as a
**recommendation**; `needs_review=true` means a human must confirm before acting. Sort urgent first.

## Member 05 (location)
Pass your `location` object unchanged. Only `landmark_name` is shown to the model ("approximate, not
confirmed"); coordinates are never sent to the model and never appear in replies. `status: "unknown"`
(or no location) keeps the analysis working and the reply asks the visitor to confirm where they are.

## Fixtures (all five categories)
`contracts/fixtures/assistance_{lost,mobility,medical,security,other}.json` contain the request,
the hand-written model analysis, the resulting assistance object and envelope. `error_*.json` show
error envelopes. They are labelled FIXTURE and are not accuracy evidence.
