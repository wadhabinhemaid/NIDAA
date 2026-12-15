# NIDAA | نِداء — Member 01: AI & Language Intelligence Engine (`ai/nlp/`)

> حين تعجز الكلمات، يتحدث المكان.

This module answers **WHAT** the visitor needs and recommends **WHO** should respond.
It turns a typed or spoken request in any of the tested languages into the approved
`assistance` object (Playbook V2 data contract), using OpenAI for semantic understanding
and deterministic safeguards for safety.

```python
from ai.nlp import analyze_assistance
result = analyze_assistance(text="Kayboldum")
result.model_dump()
# {"original_text": "Kayboldum", "language": "tr", "arabic_text": "أنا تائه", "category": "lost",
#  "priority": "normal", "route": "visitor_support",
#  "reply": "Kaybolduğunuzu anladım. ... lütfen nerede olduğunuzu yazın.", "needs_review": false}
```
(Live output from the connectivity check, 2026-12-15, model `gpt-5.4-mini-2026-03-17`.)

## Install
```powershell
uv venv .venv --python 3.11
uv pip install --python .venv\Scripts\python.exe -r ai\nlp\requirements.txt
Copy-Item .env.example .env   # then put OPENAI_API_KEY=... in .env (server side only)
```

## Configuration (environment)
| Variable | Default | Purpose |
|---|---|---|
| `OPENAI_API_KEY` | — | Server-side only. Never logged or returned. |
| `OPENAI_TEXT_MODEL` | `gpt-5.4-mini` | Structured understanding (verified available) |
| `OPENAI_TRANSCRIPTION_MODEL` | `gpt-4o-transcribe` | Speech-to-text (verified available) |
| `OPENAI_TTS_MODEL` | `gpt-4o-mini-tts` | Used only to synthesise labelled evaluation audio |
| `OPENAI_REASONING_EFFORT` | `low` | Sent only to reasoning models |
| `OPENAI_TIMEOUT_SECONDS` | `30` | Per-request timeout |
| `OPENAI_MAX_RETRIES` | `2` | Retries for transient errors only |
| `AI_PROVIDER` | `openai` | `fixture` = labelled dev fixtures (needs `DEMO_MODE=true`) |
| `DEMO_MODE` | `false` | Enables fixture mode for UI development |
| `NIDAA_STT_MIN_AVG_LOGPROB` | `-0.55` | Speech confidence gate (calibrated on dev audio) |
| `OPENAI_PRICE_*` | empty | Optional prices for cost estimates (no prices are assumed) |

## Commands
```powershell
.venv\Scripts\python.exe -m pytest ai/nlp/tests -q                                  # 101 deterministic tests (no API)
.venv\Scripts\python.exe -m ai.nlp.evaluation.connectivity                          # live auth/model/STT check
.venv\Scripts\python.exe -m ai.nlp.evaluation.evaluate --split dev                  # live dev evaluation
.venv\Scripts\python.exe -m ai.nlp.evaluation.evaluate --split fresh_v2 --judge     # frozen final test set
.venv\Scripts\python.exe -m ai.nlp.evaluation.audio_eval --split heldout            # synthetic-audio evaluation
.venv\Scripts\python.exe -m ai.nlp.evaluation.scenarios                             # live end-to-end scenarios
.venv\Scripts\python.exe -m ai.nlp.contracts.build_fixtures                         # rebuild labelled fixtures
```

## Layout
```
ai/nlp/
  __init__.py  config.py  schemas.py  errors.py  service.py  logging_utils.py
  providers/   openai_provider.py (only code that calls OpenAI) · fixture_provider.py (dev only)
  modules/     transcription · language_detection · translation · understanding · classification
               priority · safety_patterns · routing · clarification · response_generation · validation
  prompts/     assistance_system.md (versioned system prompt)
  data/        emergency_guidance.json (central, verifiable emergency numbers)
  contracts/   assistance.schema.json (PROVISIONAL) · fixtures/ (labelled) · build_fixtures.py
  evaluation/  development.jsonl · heldout.jsonl(+lock) · fresh_v2.jsonl(+lock) · evaluate.py · metrics.py
               audio_eval.py · calibrate_gate.py · connectivity.py · scenarios.py · results/
  tests/       test_pipeline.py · test_provider_and_security.py · test_contract.py
```

## Headline results (live, measured 2026-12-15 — details in AI_EVALUATION.md)
| Set | n | Category acc | Macro F1 | Priority acc | Urgent recall | Routing acc |
|---|---|---|---|---|---|---|
| Held-out (frozen, prompt v1.5) | 98 | 95.9% | 0.957 | 98.0% | 100% (24/24) | 95.9% |
| Fresh final set (frozen, prompt v1.6) | 42 | 100% | 1.000 | 95.2% | 100% (9/9) | 100% |

Datasets are synthetic and developer-written; labels are not yet reviewed by independent fluent
speakers (see KNOWN_LIMITATIONS.md).

## Docs
[API_INTEGRATION.md](API_INTEGRATION.md) · [AI_ARCHITECTURE.md](AI_ARCHITECTURE.md) ·
[AI_EVALUATION.md](AI_EVALUATION.md) · [TEST_REPORT.md](TEST_REPORT.md) ·
[KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) · [JUDGING_ALIGNMENT.md](JUDGING_ALIGNMENT.md) ·
[FINAL_DELIVERY_REPORT.md](FINAL_DELIVERY_REPORT.md)
