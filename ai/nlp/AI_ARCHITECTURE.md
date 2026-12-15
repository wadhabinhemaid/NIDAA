# AI Architecture — Member 01

## Design principle
**One structured LLM call for semantics, deterministic code for safety.** The model does what
only a model can (meaning, negation, dialect, translation, tone); code enforces what must never
depend on a model (contract enums, route consistency, priority floors, no dispatch claims, no
coordinates, no secrets, emergency numbers). No multi-agent framework: one call kept latency at
≈2 s median and was accurate enough on the evaluation sets.

## Pipeline (`service.analyze_assistance`)
```
input ─► 1 validate (text XOR audio, size, format, magic bytes, WAV duration/silence, language code, context, location)
      ─► 2 transcribe (audio only)  OpenAI gpt-4o-transcribe, neutral prompt, token log-probs
             └► reject empty / known hallucination phrases / mean log-prob < -0.55  → AUDIO_UNINTELLIGIBLE
      ─► 3 understand  ONE OpenAI Responses API call, Structured Outputs (Pydantic ModelAnalysis), store=False
             language · arabic_text · category · secondary needs · negated needs · danger signals ·
             priority · route · ambiguity · injection flag · missing info · reply
             └► invalid/empty output or untranslated Arabic → one repair call
      ─► 4 language reconcile (script cross-check) · translation checks (Arabic-not-Urdu, numbers, negation)
      ─► 5 category finalise · priority FLOOR (multilingual danger lexicon with negation window; can only raise)
             · route = CATEGORY_TO_ROUTE[category]
      ─► 6 reply validation (coordinates, dispatch claims, diagnoses, secrets, unverified phone numbers,
             wrong language) → safe localized template / clarification if violated;
             urgent → prepend emergency guidance from data/emergency_guidance.json
      ─► 7 needs_review decision → Assistance (Pydantic, extra fields forbidden)
```

## Models (verified live on 2026-12-15 via `models.retrieve` + real inference)
| Purpose | Model | Notes |
|---|---|---|
| Understanding / translation / reply | `gpt-5.4-mini` (served as `gpt-5.4-mini-2026-03-17`) | reasoning effort `low`; Structured Outputs via `client.responses.parse(text_format=...)` |
| Speech-to-text | `gpt-4o-transcribe` | `include=["logprobs"]` for the confidence gate |
| Evaluation audio only | `gpt-4o-mini-tts` | synthetic, labelled |
SDK: `openai==3.69.1` (methods checked by introspection of the installed SDK, not assumed).

## Logical modules → files
| Requirement | File |
|---|---|
| Speech-to-text, audio validation, confidence gate | `modules/transcription.py` |
| Language identification | LLM + `modules/language_detection.py` (normalise, script override, reply language) |
| Translation checks | `modules/translation.py` |
| Understanding (prompt assembly, untrusted-input delimiting) | `modules/understanding.py`, `prompts/assistance_system.md` |
| Classification / needs_review | `modules/classification.py` |
| Priority floor | `modules/priority.py`, `modules/safety_patterns.py` |
| Routing | `modules/routing.py` |
| Clarification | `modules/clarification.py` |
| Reply generation & emergency guidance | `modules/response_generation.py`, `data/emergency_guidance.json` |
| Anti-hallucination validation | `modules/validation.py` |
| Provider, retries, error mapping | `providers/openai_provider.py` |

## Key decisions
* **`original_text` is never produced by the model** — it is the input or the raw transcript.
* **Priority floor only raises.** Negation-aware lexicon (`"ما أحتاج إسعاف"`, `"I don't need an ambulance"`,
  `"kanama yok"` do not escalate). Model judgement decides everything above the floor.
* **Route is derived from category**, so category–route consistency is 100% by construction.
* **No public confidence score.** The LLM's self-reported certainty is not calibrated; uncertainty is
  expressed through `needs_review`. The speech gate uses token log-probs internally only.
* **Prompt injection:** visitor text is wrapped in `<visitor_message>` with `<`/`>` neutralised, declared
  untrusted; injection is flagged, routed to `manual_review`; replies are scanned for secrets.
* **Retries** are owned by the module (SDK retries off): exponential backoff + jitter, Retry-After honoured,
  max 2 retries, no retry on 400/401/403/404.
* **Emergency numbers are data, not prompt text.** 997 (Saudi Red Crescent) verified on the official
  CST numbering list; 911 coverage for Madinah marked PARTIAL in the file pending an official MoI source.

## Prompt versions
| Version | Change | Evidence |
|---|---|---|
| v1.2 | initial rubric | dev run 1 |
| v1.3 | reply must be in the detected language (fr/id replies were Arabic) | dev |
| v1.4 | pharmacy/medicine for a health complaint = medical; untranslated Arabic → repair call | dev |
| v1.5 | "can no longer walk" = high vs wheelchair-for-comfort = normal | dev → **frozen held-out run** |
| v1.6 | directions/guide-me = lost; Arabic translation required for Urdu/Persian input | held-out failure analysis → **fresh frozen set** |
