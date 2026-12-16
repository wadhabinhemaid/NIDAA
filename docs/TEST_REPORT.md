# NIDAA — Test Report (integration branch `integration/nidaa-full-system`, 2026-12-16)

Software tests check that the system behaves correctly. They are **not** AI accuracy evidence;
accuracy is in [AI_EVALUATION_REPORT.md](AI_EVALUATION_REPORT.md). All visitor data is synthetic.
No emergency service was contacted.

## 1. Automated suites (no paid calls)

| Suite | Command | Result |
|---|---|---|
| Backend + M01 + M05 (pytest, mock providers) | `python -m pytest -q` | **167 passed** |
| Operations dashboard (vitest, jsdom) | `cd frontend/src/operations; npm test` | **187 passed** |
| Visitor app (vitest) | `cd frontend; npm test` | **4 passed** |
| Visitor + dashboard production builds | `cd frontend; npm run build:all` | OK |
| npm audit (runtime deps, both packages) | `npm audit --omit=dev` | 0 vulnerabilities |
| CI (GitHub Actions) | `.github/workflows/backend.yml` | see the PR; includes the Docker `container` job |

New regression tests added on this branch (each fails without its fix):
- `tests/test_integration.py`: one AI call per report (cache), cache expiry/disable, failures never cached.
- `frontend/src/operations/tests/App.test.jsx`: closing the drawer does not steal focus from search.
- `frontend/src/visitor/state/errorCopy.test.js`: M01 unclear-audio guidance (with 997) is shown.
- `ai/nlp/tests/test_pipeline.py`: "context:" / "Transcript:" transcripts rejected; short real
  requests still accepted; `warm_up()` builds the provider and calls nothing.

## 2. Real end-to-end run (browser + live AI)

`tests/e2e/run_e2e.py` drives the real visitor app and the real dashboard in Chromium 145
(Playwright 1.58) against the real backend on 127.0.0.1:8000, with live OpenAI (gpt-4o-transcribe,
gpt-5.4-mini) and local CLIP ViT-L/14 on CPU. Voice scenarios play a WAV file as the microphone
(`--use-file-for-fake-audio-capture`). S14 uses a second backend on :8001 with an invalid key.

Final run (after all fixes): **22 PASS, 1 FAIL** — the failure (S16) was one transient provider error
while creating one of three reports; S16 then passed when re-run on its own (details below).
Raw results: [docs/e2e/results_final_run.json](e2e/results_final_run.json). Screenshots: [docs/screenshots](screenshots).

| ID | Scenario | Result | Evidence (abridged) |
|---|---|---|---|
| H0 | health: database, language, vision | PASS | all `loaded`/`ok` |
| S01 | Arabic text "lost" → review → send | PASS | lost/normal; 201; saved analysis == reviewed analysis |
| S02 | Turkish text | PASS | tr detected, Arabic translation, Turkish reply, visitor_support |
| S03 | English emergency (collapsed, not responding) | PASS | medical/urgent, 997 in reply, human review, report sent |
| S04 | wheelchair request | PASS | mobility/normal |
| S05 | negation "I don't need an ambulance, just lost" | PASS | lost/normal, not escalated |
| S06 | unclear "help me" | PASS | other, manual_review, clarifying question, no invented emergency |
| S07 | Turkish voice via microphone | PASS | transcript "Dizim ağrıyor, uzun yürüyemiyorum…", tr |
| S07-label | AI observation vs gold label (mobility) | match | 1 sample; in earlier runs the same clip was classified medical (see AI report) |
| S08 | audio with no speech (noise) | PASS | 422 + Arabic re-record guidance + 911/997 shown; nothing analysed |
| S09 | Quba Mosque photo | PASS | matched quba_mosque, similarity 0.8719 |
| S10 | Riyadh Kingdom Centre photo | PASS | unknown, no coordinates, no landmark |
| S11a | Quba photo + GPS at Quba | PASS | fused |
| S11b | Quba photo + GPS at the Prophet's Mosque (3 km away) | PASS | GPS only, no landmark claimed |
| S12 | no microphone / camera / GPS permission | PASS | type-instead, upload, continue without location |
| S13 | backend 503, then network loss, then recovery | PASS | clear messages, text kept, retry reached the next step |
| S14 | OpenAI rejects the key | PASS | 503 UNAVAILABLE, `data: null`, no invented analysis |
| S15 | staff lifecycle in dashboard UI → visitor tracking | PASS | assigned → in_progress → resolved read back each time; visitor timeline "Çözüldü" |
| D1 | dashboard dark mode | PASS | `data-theme=dark` |
| S16 | 3 visitors, token isolation | FAIL in full run → PASS on rerun | own token 200, other tokens 403, visitor token cannot list, statuses isolated |
| S18 | double tap on "Confirm and send" | PASS | exactly one report created |
| S19 | layout audit: 6 screens × 9 widths (320–1920) × ar/en/tr | PASS | no text off-screen or outside its button |
| S20 | MAIN DEMO: Turkish voice + Quba photo + GPS → report → staff → tracking | PASS | voice 200, quba_mosque fused 0.8719, report 201 |

Scenario S17 (persistence): checked separately — 6 reports with their statuses were identical after
stopping and restarting the server (SQLite on disk).

### How the run evolved (fix → retest loop, nothing weakened)

| Run | Result | What it found | Action |
|---|---|---|---|
| 1 | 8/21 | test-script bugs (report `status` field shadowed the HTTP status; upload button timing); **dashboard blank** | script fixed; dashboard: building the visitor app wiped `dist/operations` → `npm run build:all` + startup warning |
| 2 | 15/22 | **noise transcribed as "context:" and analysed**; logo 4 px outside its button; generic "Something went wrong" for no-microphone | M01 gate fixed + tests; CSS fix; mic error states fixed |
| 3 | 20/22 | **first request after every restart → 503** (cold start 8.5 s + CLIP CPU load > 15 s limit) | M01 warm-up at startup (no API call); first request now 4.2 s |
| final | 22/23 | one transient provider error (S16) | S16 re-run alone: PASS |

The S07 check was split into a software check (pipeline works) and a separate AI-label observation, so
that a model classification difference is reported as AI accuracy, not hidden or counted as a software pass.
The S08 input was changed from a 10 dB-SNR speech clip (which Chrome's noise suppression made intelligible,
so it was correctly *accepted*) to a no-speech noise clip, which exercises the rejection path deterministically.

## 3. Security probes (local server, no paid calls) — 13/14 as expected

Unauthenticated / wrong-token list, read and status change → 401/403; unknown status → 422; malformed id →
422 without stack trace; 6 MiB image, non-image bytes named .jpg, text > 4000 chars, injection-shaped
language code, latitude 91 → 422; health shows no secrets; no CORS grant for a foreign origin.
The 11 MiB request cap is enforced only in demo/production mode by design (`tests/test_hosting.py:56`);
in local mode the 12 MiB body was still rejected (422) by the per-file limit.

## 4. Not tested

- Real phones (iOS Safari, Android Chrome) and real microphones/cameras; real human speakers.
- A true "permission blocked" (`NotAllowedError`): headless Chromium reports `NotSupportedError` instead.
- Docker locally (Docker is not installed on this machine); the CI `container` job builds and checks the image.
- Load / concurrency beyond a few users; Python dependency CVE scan (pip-audit not run).
- Any deployment to a public host (not done, no paid resources created).
