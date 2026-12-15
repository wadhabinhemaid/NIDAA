# AI Evaluation — Member 01 (live OpenAI inference, 2026-12-15)

All numbers below are measured, not estimated. Raw predictions, metrics JSON, confusion-matrix CSV/PNG
and failure lists are in `evaluation/results/<run>/`. Mocked unit tests are **not** counted here.

## Protocol
1. **Development set** (`development.jsonl`, 30 items) — used for prompt iteration v1.2 → v1.6.
2. **Held-out set** (`heldout.jsonl`, 98 items) — written and **SHA-256 frozen before any live run**
   (`heldout.lock.json`), evaluated **once** with prompt v1.5.
3. Held-out failures exposed two real defects → fixed in v1.6 → a **fresh set** (`fresh_v2.jsonl`, 42 items)
   was written and frozen **before** running v1.6, and evaluated **once**. The held-out set was not reused for tuning.
4. Speech: synthetic TTS audio, clean + white noise at 20 dB and 10 dB SNR. The confidence threshold was
   calibrated on **dev** audio and evaluated on **held-out** audio.

Datasets are synthetic, developer-written, and labelled against the rubric in the system prompt.
**No independent fluent-speaker review has been done yet**; see KNOWN_LIMITATIONS.md.

Coverage of the held-out set: ar 30 · en 28 · tr 28 · ur 4 · id 4 · fr 4; lost 24 · mobility 17 · medical 25 ·
security 18 · other 14; normal 50 · high 24 · urgent 24; tags include negation, multi-need, ambiguous, short,
prompt-injection, lost property, out-of-scope, dialect, numbers.

## Text results
| Metric | Held-out (n=98, v1.5) | Fresh final (n=42, v1.6) | Target |
|---|---|---|---|
| Category accuracy | **95.9%** | **100%** | ≥ 90% |
| Macro precision / recall / F1 | 0.957 / 0.963 / **0.957** | 1.0 / 1.0 / **1.0** | F1 ≥ 0.85 |
| Priority accuracy | 98.0% | 95.2% | — |
| Urgent recall | **100% (24/24)** | **100% (9/9)** | 100% |
| Urgent false negatives | none | none | 0 |
| False urgent escalation rate | 1.35% (1/74) | 3.0% (1/33) | low |
| Routing accuracy | 95.9% | 100% | ≥ 90% |
| Category–route consistency | 100% | 100% | 100% |
| Expected-review items flagged | 19/19 | 6/6 | — |
| Overall needs_review rate | 50% | 48% | — |
| Language-ID accuracy | 100% | 100% | — |
| Schema-valid successful responses | 100% | 100% | 100% |
| API failure rate | 0% | 0% | — |
| Latency median / p95 | 2.05 s / 3.05 s | 2.00 s / 3.22 s | — |
| Avg tokens in / out | 1677 / 216 | 1725 / 204 | — |
| Cost per request | not computed (no price configured; set `OPENAI_PRICE_*`) | | |

Development set (v1.6, final regression run): 30/30 on category, priority, routing, language (expected —
it was used for tuning, so it is not evidence of generalisation).

### Held-out per class (F1)
lost 0.933 (recall 0.875) · mobility 0.970 · medical 0.980 · security 1.000 · other 0.903 (precision 0.824)

### Held-out confusion matrix (rows = gold, cols = predicted)
| | lost | mobility | medical | security | other |
|---|---|---|---|---|---|
| lost | 21 | 0 | 0 | 0 | 3 |
| mobility | 0 | 16 | 1 | 0 | 0 |
| medical | 0 | 0 | 25 | 0 | 0 |
| security | 0 | 0 | 0 | 18 | 0 |
| other | 0 | 0 | 0 | 0 | 14 |

Priority (rows gold normal/high/urgent): `[50,0,0] [1,22,1] [0,0,24]`.

### Per-language (held-out)
| lang | n | category | priority | language ID |
|---|---|---|---|---|
| ar | 30 | 93.3% | 96.7% | 100% |
| en | 28 | 96.4% | 96.4% | 100% |
| tr | 28 | 96.4% | 100% | 100% |
| ur / id / fr | 4 each | 100% | 100% | 100% |
Urdu/Indonesian/French samples are small (4 + 1–2 in the fresh set): indicative only.

### Failure analysis
| Item | Error | Root cause | Action |
|---|---|---|---|
| ho-ar-25, ho-ar-27, ho-en-25 | directions request → `other` | prompt defined lost as "cannot find destination", not "asks for directions" | v1.6 rule; fresh set: 9/9 direction requests correct |
| ho-ur-02 | "Arabic" translation was copied Urdu | Arabic-script ratio cannot distinguish Urdu; no repair triggered | Urdu-letter validator + repair call + prompt rule; regression test; fresh Urdu items translated to Arabic |
| ho-tr-07 | knee pain + can't walk far → medical (gold mobility) | genuinely borderline label | not changed; documented |
| ho-ar-12 | child fever + cough → normal (gold high) | model under-weights fever | open; floor lexicon has `حمى` but not `حرارة` (removed: also means "heat") |
| ho-en-18 | man following children → urgent (gold high) | conservative over-escalation | acceptable direction of error |
| fresh fr2-ar-08 / fr2-en-07 | diarrhoea → normal (gold high); fever+rash → urgent (gold high) | high/normal and high/urgent boundary for symptoms | open |
Remaining errors are on boundaries between adjacent priority levels; **no urgent case was missed**.

## Translation
| Check | Held-out | Fresh |
|---|---|---|
| Numbers preserved (automatic) | 10/10 | 6/6 |
| Negation preserved (automatic heuristic) | 15/17 flagged OK* | 7/7 |
| Arabic-script output | 98/98 (but 1 was Urdu → fixed in v1.6) | 42/42 |
| LLM-judge: meaning preserved | 97.96% | 100% |
| LLM-judge: critical details preserved | 97.96% | 100% |
| LLM-judge: omissions / additions | 2 / 2 items | 0 / 0 |
\* both flags were false alarms: the Urdu item (wrong script, real defect) and Indonesian "tidak sadar"
(= unconscious, correctly translated as فاقدة للوعي).

The LLM judge is the same model family with a separate prompt — **not human review**. It also made a
mistake: it flagged ho-ar-23 (Gulf `رجال` = "a man") as a number error, which is a correct translation.
Real finding from the judge: ho-tr-14 "Ayağım su topladı" (blister on my foot) was rendered "toe"
with an awkward phrase — a minor, real translation error.

**Human-reviewed translation quality: NOT TESTED** (no independent fluent reviewers available yet).

## Speech (synthetic TTS audio; gpt-4o-transcribe)
| Condition (held-out audio, 24 clips: 8 ar / 8 en / 8 tr) | Accepted | WER | CER | Lang-ID | Category acc | Urgent detected | Safe outcome |
|---|---|---|---|---|---|---|---|
| Clean | 24/24 | 5.4% (ar 11.0%, en 0%, tr 5.2%) | 1.7% | 100% | 95.8% | 7/7 | 95.8% |
| 20 dB SNR noise | 24/24 | 5.6% | 2.2% | 100% | 100% | 7/7 | 100% |
| 10 dB SNR noise | 6/24 (18 asked to repeat/type) | 38.7% | 34.1% | 83% | 67% | 0/7 (7/7 asked to repeat + given 911/997) | 91.7% |

**Baseline before the fix** (same 24 clips, 10 dB, v1 prompt mentioning Saudi Arabia, no gate):
WER 75.8%, category 41.7%, urgent 0/7 detected — and the model **invented fluent Arabic sentences**
for English/Turkish audio. Fix: neutral transcription prompt + mean-log-prob gate (−0.55), calibrated on
dev audio (`calibrate_gate.py`: 0 good transcripts rejected, 1 degraded one passed). Remaining unsafe
acceptances at 10 dB: 2/24, both classified `other → manual_review` (fail-safe).

## Reproduce
```powershell
.venv\Scripts\python.exe -m ai.nlp.evaluation.evaluate --split heldout --judge   # refuses if the file hash changed
.venv\Scripts\python.exe -m ai.nlp.evaluation.evaluate --split fresh_v2 --judge
.venv\Scripts\python.exe -m ai.nlp.evaluation.audio_eval --split dev --no-gate
.venv\Scripts\python.exe -m ai.nlp.evaluation.calibrate_gate ai\nlp\evaluation\results\<audio_dev_run>
.venv\Scripts\python.exe -m ai.nlp.evaluation.audio_eval --split heldout
```
LLM outputs are not perfectly deterministic: repeated dev runs moved by ±1 item, so expect small run-to-run variation.

## Result files
| Run | Folder |
|---|---|
| Held-out, v1.5 (official) | `results/heldout_20261215T200556Z_v1.5-final/` |
| Fresh final, v1.6 (official) | `results/fresh_v2_20261215T200915Z_v1.6-final/` |
| Dev runs v1.2–v1.6 | `results/dev_*` |
| Audio baseline (pre-fix) | `results/audio_heldout_20261215T200920Z_BASELINE_v1_nogate_biasedprompt/` |
| Audio calibration (dev, gate off) | `results/audio_dev_20261215T201207Z_nogate/` |
| Audio held-out (gate on) | `results/audio_heldout_20261215T201320Z/` |
| End-to-end scenarios | `results/scenarios_20261215T201505Z.json` |
