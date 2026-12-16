# NIDAA — Hackathon Demo Guide (5 minutes)

Use synthetic data only. Say clearly: "This is a simulation; no report goes to any official service."

## Before judging (15 min early)
1. Start: `powershell -ExecutionPolicy Bypass -File scripts\start_windows.ps1`
2. Wait for http://127.0.0.1:8000/api/v1/health → `"language":"loaded","vision":"loaded"` (CLIP takes 1–3 min).
3. Make **one** warm-up request (type "test" on the text screen) so the first judge-facing call is fast.
4. Open two windows on the laptop: the visitor app in a phone-sized window (browser dev tools → device mode),
   and the dashboard at `/operations/` signed in with the token from `%LOCALAPPDATA%\NIDAA\secrets\staff.txt`.
   Do **not** demo voice from a phone via `http://<laptop-ip>:8000`: browsers allow the microphone and camera
   only on HTTPS or localhost, so the phone would fall back to typing/upload.
5. Have the Quba Mosque photo ready: `ai/vision/data/test/quba_mosque/`.
6. Backup: screenshots in `docs/screenshots/` if Wi-Fi or OpenAI fails.

## Script
| Time | Action | Say |
|---|---|---|
| 0:00 | Home screen, switch ع / EN / TR | "A pilgrim who speaks Turkish, lost near a mosque." |
| 0:30 | Speak (or type) in Turkish: *"Otelimin yolunu bulamıyorum."* → Understand my request | "Speech to text, language detected, category, priority, Arabic translation for staff — about 3 seconds." |
| 1:15 | Upload the Quba photo → Use this photo | "CLIP compares it with 10 Madinah landmarks. Similarity 0.87 — a score, not a probability." |
| 1:45 | Confirm on the map → Confirm and send | "One tap; double taps can't create duplicates." |
| 2:15 | Dashboard: new row appears, open it | "Original Turkish, Arabic translation, location, priority. Staff speak Arabic, visitor speaks Turkish." |
| 2:45 | Status → Assigned → In progress → Resolved | |
| 3:15 | Visitor: Track this report → Refresh | "The pilgrim sees 'Çözüldü' (resolved) in their own language." |
| 3:40 | Safety: type "My father collapsed and is not responding" | "Urgent, 997 shown immediately, flagged for human review." |
| 4:10 | Honesty: upload a non-Madinah photo (`ai/vision/data/test/unknown/`) | "It says it doesn't know — it never invents a location." |
| 4:40 | Close | Numbers: 100% urgent recall, 95.9% category accuracy on 98 synthetic held-out items; landmarks 60.7% at 94.4% unknown rejection — prototype-level, synthetic data. |

## If something fails
- 503 "service temporarily unavailable": OpenAI slow/unreachable → press Try again; nothing is invented.
  The server log says which (`NIDAA assistance: timed out after N s` or the error type). OpenAI speech-to-text
  latency varied from 5.5 s to 29 s for the same clip on 2026-12-16; the start script therefore sets
  `NIDAA_ANALYSIS_TIMEOUT_SECONDS=35` (code default 15).
- Voice/camera do nothing inside an embedded preview pane: use Chrome or Edge on the laptop and press Allow.
- Vision `not_ready`: CLIP still loading → continue without photo or use GPS.
- Never claim a real ambulance, police or government body received the report.
