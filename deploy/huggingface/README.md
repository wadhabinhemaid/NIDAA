---
title: NIDAA
emoji: 🕌
colorFrom: green
colorTo: blue
sdk: docker
app_port: 7860
pinned: false
short_description: Multilingual visitor assistance prototype (Al Madinah Thon 2026)
---

# نِداء | NIDAA — public demo

Hackathon prototype (Al Madinah Thon 2026). **Simulation only — no report is sent to any emergency or government
service.** In an emergency call 997 (ambulance) or 911. Use synthetic data only.

- Visitor app: `/` · Operations dashboard: `/operations/` (staff token required)
- Source: https://github.com/wadhabinhemaid/NIDAA

Required Space secrets: `OPENAI_API_KEY`, `STAFF_TOKEN` (random, at least 32 characters).
Requests that call OpenAI are limited per visitor (15 per 10 minutes) and per day (300). Reports are stored on
the Space's temporary disk and disappear when the Space restarts.
