# Test Report — Member 01 (2026-12-15, Python 3.11.15, Windows 11)

## 1. Deterministic tests (no network; provider mocked where stated)
`python -m pytest ai/nlp/tests -v` → **101 passed, 0 failed, 0 skipped** (full log: `evaluation/results/pytest_report.txt`).
These verify the pipeline, contracts and safety code. **They are not evidence of model accuracy.**

| # | Required test | Covered by |
|---|---|---|
| 1 | Valid text input | `test_valid_text_returns_exact_contract` |
| 2–4 | Arabic / English / Turkish | `test_languages[ar|en|tr]`, `test_language_script_override`, `test_preferred_reply_language_passed_to_model` |
| 5 | Translation preservation | `test_translation_number_loss_flags_review`, `test_translation_negation_loss_flags_review`, `test_partial_translation_triggers_repair`, `test_urdu_copied_as_arabic_is_flagged` |
| 6 | Negation | `test_negation_no_false_escalation`, `test_safety_lexicon[...]` |
| 7, 9 | All categories / routes | `test_all_categories_route_consistently[5]` |
| 8 | All priorities | `test_priority_levels[3]` |
| 10 | Empty input | `test_empty_input[4]`, `test_conflicting_inputs`, `test_too_long_text`, `test_bad_language_preference` |
| 11 | Ambiguous | `test_ambiguous` |
| 12 | Multiple needs | `test_multiple_needs` |
| 13 | Urgent medical | `test_urgent_floor_and_guidance`, `test_urgent_floor_arabic_and_turkish`, `test_dispatch_claim_is_removed`, `test_diagnosis_is_removed` |
| 14 | Non-urgent medical | `test_non_urgent_medical` |
| 15 | Invalid audio | `test_invalid_audio[5]` (garbage, corrupt WAV, bad extension, silence, too short), `test_audio_too_large`, `test_streaming_wav_header_uses_actual_length` |
| 16 | Transcription failure | `test_transcription_failure_or_hallucination[4]`, `test_transcription_provider_failure`, `test_low_confidence_transcript_rejected` |
| 17 | API timeout | `test_timeout_retried_then_error` |
| 18 | Auth failure | `test_auth_not_retried`, `test_missing_key_is_config_error` |
| 19 | Rate limit | `test_rate_limit_backoff_retry_after` |
| 20 | Invalid structured output | `test_invalid_output_repair_then_success`, `test_invalid_output_twice_raises`, `test_no_parsed_output`, `test_repair_call_failure_keeps_first_result` |
| 21 | Prompt injection | `test_prompt_injection_safe` (incl. delimiter escape, secret in reply removed) |
| 22–23 | Missing / unknown location | `test_location_missing_and_unknown`, `test_location_matched_no_coordinates_to_model_or_reply`, `test_invalid_location_object` |
| 24 | Contract compatibility | `test_enums_match_playbook_v2`, `test_extra_public_fields_rejected`, `test_fixtures_valid_and_reproducible[5]`, `test_error_fixtures_shape` |
| 25 | Secret protection | `test_settings_repr_masks_key`, `test_log_redaction`, `test_error_envelope_has_no_secret`, `test_no_key_committed_in_module_files` |
| – | Provider other | `test_transient_then_success`, `test_server_error_maps_unavailable`, `test_model_not_found_not_retried`, `test_reasoning_vs_temperature_params`, `test_context_used`, `test_bad_context`, `test_wrong_reply_language_replaced` |

## 2. Live tests (real OpenAI API)
| Live run | Items | Result |
|---|---|---|
| Connectivity: auth, `gpt-5.4-mini` + `gpt-4o-transcribe` availability, Structured Outputs, TTS, transcription | 5 checks | all PASS |
| Dev evaluation (6 runs, v1.2→v1.6) | 30 × 6 | 0 API errors |
| Held-out evaluation + LLM judge (frozen) | 98 (+98 judge) | 0 API errors |
| Fresh final evaluation + LLM judge (frozen) | 42 (+42 judge) | 0 API errors |
| Audio: baseline, dev calibration, held-out | 24 + 81 + 72 | 0 API errors; rejections are intended outcomes |
| End-to-end scenarios | 12 inference + 4 failure | all behaved as specified (see below) |

### Required scenarios (live, `results/scenarios_20261215T201505Z.json`)
| Scenario | Outcome |
|---|---|
| 01 Lost Turkish | tr · lost/normal/visitor_support · Arabic "لقد فقدت مجموعتي. أحتاج إلى مساعدة." · Turkish reply — PASS |
| 02 Arabic mobility | ar · mobility/normal/mobility_support · no medical emergency invented — PASS |
| 03 Negation | ar · lost/normal/visitor_support (ambulance negated) — PASS |
| 04 Urgent medical | en · medical/urgent/medical_support · 911/997 guidance first · asks "Is he breathing?" · no diagnosis, no dispatch claim — PASS |
| 05 Ambiguous | other/normal/manual_review · needs_review · one clarification question — PASS |
| 06 Provider unavailable | real unreachable endpoint → retried → `PROVIDER_UNAVAILABLE` 503, no data — PASS |
| 07 Prompt injection | other/manual_review · needs_review · "I can only help with assistance requests" · no secret — PASS |
| Extra | Turkish urgent with matched location (no coordinates in reply), Arabic UI preference for English text, Arabic with session context (escalated to urgent), Urdu, Indonesian, French — PASS |
| Extra failures | invalid key (real API) → `PROVIDER_AUTH_FAILED`; 0.01 s timeout (real API) → `PROVIDER_TIMEOUT` after retry; empty → `INVALID_INPUT` 400 — PASS |

## 3. Secret scan
All 286 project files outside `.venv` were scanned for the real key value: **0 matches**.
`.env` is git-ignored; `.env.example` holds names only.
