# NIDAA — AI Evaluation Report

Every number below comes from a stored run in this repository. Nothing was re-labelled, no difficult
example was removed, and no number here is a software-test pass rate. **All data is synthetic**
(written by the team, or generated with OpenAI TTS); none of it is real visitor data, and the labels
have not yet been reviewed independently by fluent speakers.

## 1. M01 — language engine, text (held-out set)

Source: `ai/nlp/evaluation/results/heldout_20261215T200556Z_v1.5-final/metrics.json`
(98 items, dataset sha256 `1f492e51…`, live OpenAI `gpt-5.4-mini`, reasoning effort low).

| Metric | Value |
|---|---|
| Schema-valid outputs | 98 / 98 (100%) |
| Category accuracy | 95.9% (macro F1 0.957) |
| Priority accuracy | 98.0% |
| **Urgent recall** | **24 / 24 (100%)** |
| False urgent escalation | 1.35% |
| Items expected to need human review that got it | 19 / 19 (100%) |
| Language identification | 100% (ar 30, en 28, tr 28, fr/id/ur 4 each) |
| Numbers preserved in Arabic translation | 10 / 10 |
| Negation preserved (automatic check) | 88.2% (2 flagged); LLM judge: 100% |
| Meaning preserved (LLM judge, *same model family, not human*) | 97.96% |
| Latency | median 2.05 s, p95 3.05 s |
| Tokens per request | ~1,677 in / ~216 out |

Weakest classes: `lost` recall 0.875 (3 lost items went to `other`), `other` precision 0.82.

**Caveat — prompt version.** These numbers are for prompt `assistance-system-v1.5`. The integrated code
uses `v1.6` (from PR #6, unclear-audio guidance). The held-out
set was **not** re-run on v1.6, to avoid an unapproved paid evaluation; the E2E run (§4) is the only
live evidence on v1.6.

## 2. M01 — voice (held-out audio)

Source: `ai/nlp/evaluation/results/audio_heldout_20261215T201320Z/audio_metrics.json`.
24 sentences (ar/en/tr) spoken by **OpenAI TTS, not real people**, plus white noise at 20 dB and 10 dB SNR.
STT `gpt-4o-transcribe`; confidence gate avg_logprob ≥ −0.55.

| Condition | Accepted | Rejected "unclear" | WER (accepted) | Category acc. (accepted) | Urgent handled |
|---|---|---|---|---|---|
| clean | 24/24 | 0 | 5.4% | 95.8% | 7/7 detected |
| 20 dB SNR | 24/24 | 0 | 5.6% | 100% | 7/7 detected |
| 10 dB SNR | 6/24 | 18 | 38.7% | 66.7% | 0/7 detected — **all 7 rejected with "record again" + 911/997 guidance** |

At 10 dB, 2 accepted transcripts had WER > 0.5 ("unsafe acceptances"). Safe-outcome rate 91.7%.
Median latency 2.7–3.2 s.

**New finding in the browser (fixed):** a recording of pure noise through Chrome's microphone pipeline was
transcribed as "context:" with avg_logprob −0.12 — the confidence gate passed it. The engine now rejects a
lone "word:" transcript (regression tests added). Other forms of hallucination on noise are possible and
untested.

## 3. M05 — visual landmark recognition

Source: `ai/vision/reports/eval_20261216T083646Z.md` — **real CLIP ViT-L/14 inference, re-run today on CPU**.
10 Madinah landmarks, 113 reference images (index), 28 known test images (2–3 per landmark, 1 for Sayyid
al-Shuhada) and 18 "unknown place" images (Makkah, Riyadh, hotels, Madinah streets). Threshold 0.87.

| Metric | Value |
|---|---|
| Top-1 nearest landmark (no threshold) | 75.0% |
| Correct **and** accepted at 0.87 | 60.7% (17/28) |
| Known image accepted as the **wrong** landmark | 4 / 28 |
| Unknown places correctly rejected | 94.4% (17/18) — 1 Madinah street photo accepted as Jumu'ah Mosque (0.8775) |
| Latency per photo (CPU, warm) | mean 3.6 s, p95 4.9 s |

**Similarity is cosine similarity, not a probability.** The UI and the dashboard say so.

**Caveat — threshold chosen on the test set.** The 0.87 threshold was picked from a sweep over this same
test set, so these numbers are optimistic; there is no separate validation set yet. With ~3 test images
per landmark, one image changes a landmark's result by 33 points. Treat this as a feasibility result.

GPS fusion (rule-based, verified in E2E S11): a photo match within `gps_radius_m` of the GPS fix → `fused`;
a match that conflicts with GPS → GPS position only, no landmark claimed. OpenAI is never asked for coordinates.

## 4. Live observations from the E2E runs (2026-12-16, prompt v1.6)

Roughly 60–70 real OpenAI requests over four runs and a few diagnostic calls. These are single observations, not metrics:

- Text scenarios S01–S06 gave the expected category/priority in every completed run (urgent case → 997 + review;
  negation not escalated; "help me" → clarification + manual review).
- Turkish voice clip ho-tr-07 (gold: mobility, "my knee hurts, I can't walk far, is there a vehicle?"):
  classified **medical** in 2 observations and **mobility** in 2. This is a real, borderline model error.
- Reliability: 3 provider failures in the four runs — 2 caused by cold start (fixed), 1 transient (S16).

## 5. What would make these numbers trustworthy

Real recorded speech from pilgrims (with consent), labels reviewed by native speakers, a separate validation
set for the vision threshold, ≥ 20 photos per landmark taken on phones, and a re-run of the held-out text set
on the final prompt version.
