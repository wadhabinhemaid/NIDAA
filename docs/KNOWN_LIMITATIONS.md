# NIDAA — Known Limitations

## Not real yet
- **No connection to any emergency or government service.** Reports go to the NIDAA dashboard only; the UI
  says so. 997/911 guidance is advice to call, not a dispatch.
- **Synthetic data only.** Text sets were written by the team; voice clips are OpenAI TTS; there is no real
  pilgrim speech, and labels were not reviewed by independent native speakers.
- **Not tested on real phones**, real microphones or real cameras, nor with real crowds/noise. Browser tests ran
  in desktop Chromium with simulated devices.
- **Not deployed.** No public URL; Docker was verified in CI only.

## AI
- Text accuracy (95.9% category, 100% urgent recall) is from prompt v1.5 on 98 synthetic items; the final v1.6
  prompt was not re-evaluated on the held-out set.
- Borderline classes confuse the model (e.g. "knee pain, can't walk far, is there a vehicle?" → medical vs
  mobility, 2 of 4 live runs wrong).
- At 10 dB SNR most audio is rejected (safe, but the visitor must repeat or type); 2/24 noisy transcripts were
  accepted with high word error. Whisper-style hallucinations other than "context:" may exist.
- Languages: ar, en, tr evaluated in depth; fr, id, ur only 4 items each; UI in ar/en/tr only.
- Landmark recognition: 60.7% correct-and-accepted, 4/28 wrong landmarks accepted, 1/18 unknown place accepted;
  threshold tuned on the test set; only 10 landmarks; 2–3 test photos each. Similarity is not a probability.
- CLIP on CPU: ~3.6 s per photo, 1–3 minutes to load at startup, ~1.7 GB weights.
- Each request depends on OpenAI availability; a transient error gives a 503 and the visitor retries.
  Speech-to-text latency is uneven (5.5–29 s for one 5 s clip on 2026-12-16): with the default 15 s limit
  voice requests can fail at busy times; `NIDAA_ANALYSIS_TIMEOUT_SECONDS` (up to 60) trades waiting for success.

## Product / operations
- No rate limiting, no spending cap in the app.
- One shared staff token; no staff accounts, roles, assignment to a person, or audit log.
- No Content-Security-Policy header.
- SQLite, single instance; no backups configured.
- The visitor's latest tracking token is kept in `localStorage` on their phone.
- Dashboard updates by polling every 3 s (no push).
- A true "microphone blocked" state could not be reproduced in headless Chromium (unit-level only).
