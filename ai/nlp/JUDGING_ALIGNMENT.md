# Judging Alignment — how Member 01 supports the Al Madinah Thon criteria

| Criterion (points) | Member 01 evidence |
|---|---|
| **Problem & solution clarity (20)** | One function turns a visitor's text or voice into a clear operations ticket: Arabic translation + category + priority + recommended responder + human-review flag, plus a reply in the visitor's own language. |
| **Innovation (20)** | Hybrid design: an LLM handles meaning (negation, dialect, multiple needs, injection) while deterministic safety layers enforce what a model must not decide: a priority floor that can only raise, no dispatch claims, no coordinates, verified emergency numbers. A speech confidence gate stops the model from inventing what a visitor said. |
| **Expected impact (10)** | Removes the language barrier between non-Arabic speakers and Arabic-speaking responders. Urgent cases are prioritised and get emergency guidance immediately. Tested in 6 languages, including the 3 mandatory ones. |
| **Real-world feasibility (20)** | One API call per request (~2 s median, ~1.7k tokens), standard Python/Pydantic stack, environment-based secrets, structured errors with HTTP status, retries with backoff, fail-safe behaviour on outages and bad audio, and no frontend access to keys. |
| **MVP quality & functionality (20)** | Works live end to end (text + audio). 101 automated tests pass. Frozen held-out set: 95.9% category accuracy, macro-F1 0.957, 100% urgent recall. Fresh final set: 100% category accuracy, 100% urgent recall. Results, charts and failure lists are reproducible. |
| **Presentation clarity (5)** | Ready-made demo scenarios (`evaluation/scenarios.py`): a Turkish lost visitor, the "ما أحتاج إسعاف" negation case, an unconscious father with 911/997 guidance, and a prompt-injection attempt. |
| **Explanation & questions (5)** | Honest numbers with the protocol, a failure analysis, documented limitations, and a confusion-matrix image in each results folder (`classification_confusion.png`). |

## Suggested 30-second slide (for Member 04's deck)
* **What it does:** "NIDAA understands the request in the visitor's language, translates it for the
  operations team, classifies and prioritises it, and recommends the responder. It never claims that help was dispatched."
* **Proof:** 98-item frozen test → 95.9% category accuracy, 100% of urgent cases caught. Fresh 42-item test → 100% category accuracy.
* **Safety story:** in noisy audio the speech model started inventing sentences. We measured it, added a confidence gate,
  and on the same 24 noisy held-out clips, safe outcomes rose from 42% to 92%.
