# Final Delivery Report — NIDAA Member 01: AI & Language Intelligence Engine
Date: 2026-12-15, updated 2026-12-16 · Module: `ai/nlp/` · Version 1.0.0 · Prompt `assistance-system-v1.6`

## 1. Executive summary
A working multilingual intelligence engine. `analyze_assistance` takes text or audio and returns the exact
8-field Playbook V2 `assistance` object, using live OpenAI inference (`gpt-5.4-mini` with Structured Outputs,
`gpt-4o-transcribe`) behind deterministic safety layers. It was evaluated live on frozen test sets:
* **Held-out set (98 items):** 95.9% category accuracy, macro-F1 0.957, 100% urgent recall.
* **Fresh final set (42 items):** 100% category accuracy, 100% urgent recall.
* **Speech (clean synthetic audio):** WER 5.4%.

**Readiness:** ready for Member 02 to integrate. Not yet validated on real visitor speech or
by independent fluent reviewers.

## 2. Architecture
One structured LLM call per request (language ID, translation, classification, priority, routing,
clarification, reply) between deterministic stages:
* before the call: input/audio validation and a speech confidence gate;
* after the call: language and translation checks, a priority floor that can only raise, category-derived
  routing, reply safety validation, and emergency guidance. See AI_ARCHITECTURE.md.

## 3. Implementation (all files new; no other member's directory touched)
* Root: `.env.example`, `.gitignore`.
* Module core: `ai/nlp/{__init__,config,schemas,errors,service,logging_utils}.py`.
* Providers: `providers/{openai_provider,fixture_provider}.py`.
* Pipeline: `modules/` — 11 modules.
* Prompt and data: `prompts/assistance_system.md`, `data/emergency_guidance.json`.
* Contracts: `contracts/assistance.schema.json` (provisional), 5 category fixtures + 2 error fixtures, `build_fixtures.py`.
* Evaluation: `evaluation/` — 3 datasets (30 / 98 / 42), 2 lock files, `evaluate.py`, `metrics.py`, `audio_eval.py`,
  `calibrate_gate.py`, `connectivity.py`, `scenarios.py`, and `results/`.
* Tests: `tests/` — 101 tests.
* Docs: 8 markdown files. Dependencies: `requirements.txt`.

## 4. Evaluation (live; details in AI_EVALUATION.md)
| | Held-out n=98 (v1.5) | Fresh n=42 (v1.6) |
|---|---|---|
| Category accuracy / macro-F1 | 95.9% / 0.957 | 100% / 1.000 |
| Priority accuracy | 98.0% | 95.2% |
| Urgent recall | 24/24 | 9/9 |
| False urgent rate | 1.35% | 3.0% |
| Routing accuracy / consistency | 95.9% / 100% | 100% / 100% |
| Language ID | 100% | 100% |
| Schema validity / API failures | 100% / 0% | 100% / 0% |
| Latency median / p95 | 2.05 s / 3.05 s | 2.00 s / 3.22 s |

Per-language category accuracy (held-out): ar 93.3% · en 96.4% · tr 96.4% · ur/id/fr 100% (n=4 each).

Translation:
* Automatic checks: numbers preserved 16/16 across both sets.
* LLM judge (not human): meaning preserved 98% on held-out and 100% on fresh.
* Human review: not done.

Speech (24 synthetic held-out clips):
| Condition | WER | Urgent detected | Other outcome |
|---|---|---|---|
| Clean | 5.4% | 7/7 | — |
| 20 dB noise | 5.6% | 7/7 | — |
| 10 dB noise | — | — | 75% asked to repeat; safe outcome 92% (baseline before the gate: 42%) |

## 5. Testing
* **Deterministic tests:** 101 executed, 101 passed, 0 failed, 0 skipped, 0 blocked.
* **Live:** connectivity check passed, 7/7 required scenarios passed, plus 9 extra scenarios including real
  auth/timeout/outage failures. Every evaluation run had 0 API errors.

## 6. Integration
| Member | What to do |
|---|---|
| **Member 02** | `await analyze_assistance_async(text=..., audio=..., language=..., audio_filename=...)` → `{"ok": true, "data": result.model_dump(), "error": null}`. On `NidaaAIError`, return `e.http_status` with `e.to_envelope()`. Approve or map the error codes `AUDIO_UNINTELLIGIBLE` and `PROVIDER_*`. Replace the provisional schema with `contracts/`. Keep `.env` server-side. |
| **Member 03** | Show `reply`. Show urgent guidance prominently. On `AUDIO_UNINTELLIGIBLE`, offer to re-record or type. Send the UI language as `language`. For UI work without a key, use fixture mode (`AI_PROVIDER=fixture`, `DEMO_MODE=true`). |
| **Member 04** | Show `arabic_text`, `category`, `priority`, `route` (a recommendation) and `needs_review`. Use the slide notes in JUDGING_ALIGNMENT.md. |
| **Member 05** | Pass the location object unchanged as `location`. Coordinates are never sent to the model or shown in replies. `unknown` is fully supported. |

## 7. Judging evidence
See JUDGING_ALIGNMENT.md. The safety work is measured, not just claimed:
* the noisy-audio hallucination and its fix;
* the negation handling;
* the Urdu-copied-as-Arabic detector.

## 8. Acceptance criteria
| Criterion | Status | Evidence |
|---|---|---|
| Python module imports successfully | PASS | `import ai.nlp` |
| Required dependencies install | PASS | uv install, Python 3.11.15 |
| OpenAI connectivity verified | PASS | connectivity.py |
| Text inference works | PASS | 170 live items, 0 errors |
| Audio transcription works | PASS | 177 live clips; WER 5.4% clean (synthetic) |
| Arabic, English, Turkish tested | PASS | 86 held-out + 38 fresh items + audio |
| Translation preserves critical information | PASS (automatic checks + LLM judge); human review NOT TESTED | AI_EVALUATION.md |
| Classification uses approved categories | PASS | Pydantic `Literal` + tests |
| Priority uses approved values | PASS | same |
| Routing uses approved values | PASS | same; 100% consistency |
| Structured outputs pass schema validation | PASS | 100% of successful responses |
| Prompt injection handled safely | PASS | tests + live scenario + 8 injection items in eval sets |
| Urgent requests receive safeguards | PASS | 33/33 urgent recall; 911/997 guidance |
| Provider failures handled correctly | PASS | live outage/auth/timeout scenarios + tests |
| No fabricated locations | PASS | validator + test; 0 coordinates in live replies |
| No fabricated emergency dispatch | PASS | validator + tests; prompt rule |
| No API key exposed | PASS | 286-file scan, 0 matches; redaction tests |
| Shared API contracts preserved | PASS (Playbook V2 and the team's `contracts/schemas/assistance.json`) | contract tests; backend strict validation test |
| Member 02 can integrate the function | PASS: live through `POST /api/v1/assistance/analyze` (2026-12-15/16); unclear audio reaches the visitor as 422 with guidance | API_INTEGRATION.md; tests/test_integration.py |
| Actual evaluation results documented | PASS | results/ + AI_EVALUATION.md |
| Five Member 01 outcomes delivered | PASS (01 input · 02 translation/reply · 03 classification/priority · 04 integration · 05 evaluation) | this report |
| Review-ready Git branch / PR | PASS | wadhabinhemaid/NIDAA PR #3 (module) and PR #4 (Docker + CI) merged into main; CI green |

## 9. Limitations
See KNOWN_LIMITATIONS.md. The most important:
* synthetic single-author data;
* no human translation review;
* no real-voice audio;
* 911 coverage for Madinah not confirmed officially;
* small samples for ur/id/fr.

## 10. Remaining work (priority order)
1. Confirm 911 for Madinah on an official source (or keep 997 only).
2. Have fluent ar/tr/ur/id reviewers re-label the held-out and fresh sets and review translations.
3. Record consented real voice samples (with crowd noise) and recalibrate `NIDAA_STT_MIN_AVG_LOGPROB`.
4. Decide whether "a man has been following me and I am afraid" should be urgent (currently high).
5. Build and run the Docker image once with `compose.openai.yaml` (Docker was not available on the M01 machine).
6. Tune the priority boundaries for fever and diarrhoea on a new dev set.

## Run
```powershell
uv venv .venv --python 3.11
uv pip install --python .venv\Scripts\python.exe -r ai\nlp\requirements.txt
.venv\Scripts\python.exe -m pytest ai/nlp/tests -q
.venv\Scripts\python.exe -m ai.nlp.evaluation.scenarios
```
