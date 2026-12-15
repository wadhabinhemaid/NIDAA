# Known Limitations — Member 01 (honest status, 2026-12-15)

## Evidence limits
1. **Synthetic datasets, single author.** All 170 text items were written by the developer and labelled
   against the module's own rubric. Accuracy on real pilgrims' phrasing, spelling and dialects is unknown.
   *Needed:* independent fluent reviewers (ar, tr, ur, id) to re-label and to write new items.
2. **No human translation review.** Translation quality is measured by automatic checks plus an LLM judge
   (same model family), and that judge also made a mistake. Human review: NOT TESTED.
3. **Synthetic audio only.** TTS voices are clean and standard; real recordings (accents, elderly
   speakers, crowd noise, phone microphones, mixed-language speech) have not been tested. Arabic WER is
   higher than English (11% vs 0% clean), partly from dialect words.
4. **Small samples for Urdu, Indonesian and French** (4 held-out + 1–2 fresh each). Treat these
   languages as "works in tests", not as validated. Romanised Urdu may be detected as Hindi (`hi`).
5. **LLM non-determinism:** repeated runs varied by about ±1 item on the dev set.

## Behaviour limits
6. **Heavy noise (≈10 dB SNR):** 75% of recordings are rejected (the visitor is asked to repeat or type, with
   911/997 guidance). Urgent requests in very noisy audio are therefore **not detected automatically**, which is safe but slower.
   2/24 low-quality transcripts still passed the gate (both ended in `manual_review`).
7. **The confidence threshold (−0.55)** was calibrated on 81 synthetic dev clips; recalibrate on real recordings.
8. **Priority boundaries:** fever/diarrhoea (normal vs high) and fever+rash (high vs urgent) are the main
   remaining errors. No urgent case was missed in any evaluation set, but the false-urgent rate is 1–3%.
9. **Deterministic lexicons** (danger signals, negation, dispatch and diagnosis patterns) are hand-written
   and incomplete, especially for Urdu, Indonesian and French. They are a safety floor, not a classifier.
10. **`needs_review` is true for about half of requests** (urgent, other, multi-need, ambiguous, injection). This
    is conservative by design; operations staffing must plan for it.
11. **Context** uses only the turns that the backend passes (max 6); this module stores no conversation state.
12. **Emergency numbers:** 997 (Red Crescent) is verified on the official CST list. **911 coverage in Madinah
    is not confirmed from an official Ministry of Interior source**: confirm it before the demo
    (`data/emergency_guidance.json`).
13. **Cost per request is not reported**: no price table is assumed. Measured usage: ~1.7k input + ~0.2k
    output tokens per text request; set `OPENAI_PRICE_*` to compute cost.

## Integration limits
14. `contracts/openapi.yaml` and shared schemas were not present; `ai/nlp/contracts/assistance.schema.json`
    is provisional. Error codes `AUDIO_UNINTELLIGIBLE` and `PROVIDER_*` need Member 02 approval.
15. **No git branch or PR:** git is not installed on this machine, and the workspace is not a repository.
16. Not integrated yet with the Member 02 backend, Member 03/04 frontends or Member 05 location engine.
    Compatibility was tested only through the contract tests and fixtures.
17. Optional visitor-facing TTS replies were not implemented. TTS is used only to generate evaluation audio.
