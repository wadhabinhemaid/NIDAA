# نِداء | NIDAA

**A multilingual help channel for visitors to Al Madinah.** A visitor speaks or types in their own language,
optionally shows a photo of where they are; NIDAA understands the request, translates it into Arabic for staff,
recognises nearby landmarks, and puts a report on the operations dashboard. The visitor tracks it in their language.

> Hackathon prototype (Al Madinah Thon 2026). **Simulation only — no report is sent to any emergency or
> government service.** In an emergency call 997 (ambulance) or 911. All test data is synthetic.

نداء قناة مساعدة متعددة اللغات لزوار المدينة المنورة: يتحدث الزائر بلغته أو يكتب، ويمكنه تصوير المكان، فيفهم النظام
الطلب ويترجمه للعربية ويحدد المعلم القريب ويرسل بلاغاً إلى لوحة العمليات، ويتابع الزائر حالته بلغته. نموذج تجريبي فقط.

| Part | Member | Path |
|---|---|---|
| Language & speech engine (OpenAI) | M01 | `ai/nlp/` |
| Backend API, storage, contracts | M02 | `backend/`, `contracts/` |
| Visitor app (ar / en / tr) | M03 | `frontend/src/visitor/` |
| Operations dashboard | M04 | `frontend/src/operations/` |
| Visual landmark recognition (CLIP) | M05 | `ai/vision/` |

## Run it (Windows)

```powershell
# 1. put your OpenAI key in a .env file next to the repo folder (never inside it):  ..\.env  →  OPENAI_API_KEY=...
# 2. from the repo root:
powershell -ExecutionPolicy Bypass -File scripts\start_windows.ps1
```

Visitor app http://127.0.0.1:8000/ · Dashboard http://127.0.0.1:8000/operations/ · API docs http://127.0.0.1:8000/docs.
Docker and hosting: [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md).

## Test it

```powershell
python -m pytest -q                                   # backend + engines (mock providers)
cd frontend; npm test; cd src/operations; npm test    # visitor + dashboard
python tests/e2e/run_e2e.py --staff-file <token file> # real browser + live AI (~15 paid calls)
```

## Documents
- [System architecture](docs/SYSTEM_ARCHITECTURE.md) · [Integration report](docs/INTEGRATION_REPORT.md)
- [Test report](docs/TEST_REPORT.md) · [AI evaluation](docs/AI_EVALUATION_REPORT.md)
- [Security & privacy](docs/SECURITY_REVIEW.md) · [Known limitations](docs/KNOWN_LIMITATIONS.md)
- [Deployment](docs/DEPLOYMENT_GUIDE.md) · [Demo guide](docs/HACKATHON_DEMO_GUIDE.md) · [Changelog](CHANGELOG.md)
- Member docs: [backend/API_WALKTHROUGH_AR.md](backend/API_WALKTHROUGH_AR.md) (M02 API walkthrough, Arabic), [backend/INTEGRATION.md](backend/INTEGRATION.md), [backend/HOSTING.md](backend/HOSTING.md),
  [frontend/README.md](frontend/README.md), `ai/nlp/README.md`, `ai/vision/README.md`

## Key numbers (synthetic data — see the AI evaluation for caveats)
- Text: 95.9% category accuracy, **100% urgent recall** (98 held-out items, prompt v1.5).
- Voice (TTS audio): 5.4% WER clean; at 10 dB SNR 18/24 rejected with "record again" + 997 guidance.
- Landmarks: 60.7% correct-and-accepted, 94.4% of unknown places correctly rejected (threshold tuned on the test set).
- End-to-end browser run: 22/23 checks passed; the one failure was a transient provider error that passed on rerun.
