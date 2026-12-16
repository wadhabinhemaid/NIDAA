# NIDAA — Integration Report

Branch `integration/nidaa-full-system`, created from `main` @ `80780c1` on 2026-12-16. Not merged into `main`;
no force-push, no branch deleted.

## Starting point (audit)

| Item | State found |
|---|---|
| PRs #1–#4, #6, #7 | merged (including the M01 engine, its unclear-audio guidance, and the M03 visitor app) |
| PR #5 (M02: connect M01 + M05 with M04, Docker check) | open — only branch with unmerged commits |
| PR #8 (visitor button labels) | open; one CI run failed on a dashboard focus race |
| `main` CI | green |
| Docker image | no PyTorch/transformers → vision silently GPS-only in Docker |

## What was integrated

| Commit | Change |
|---|---|
| `2ecfc45` | merge PR #8 (button labels wrap on small phones) |
| `535786d` | merge PR #5; conflicts resolved: backend error mapping (M01 guidance passes through only for assistance), CI installs, `.env.example` union, Dockerfile |
| `a6bf3a5` | M04: drawer no longer steals focus after Esc + "/" (the PR #8 CI failure); tests run on Node 25+ |
| `aa7fe7b` | server-side analysis cache: the saved report is exactly what the visitor reviewed, one OpenAI call per report; double-tap guard |
| `cd2b87b` | Docker ships CLIP (PyTorch CPU + transformers), weights in a volume, CI checks the full image |
| `98c6502` | M01 × M03: the unclear-audio guidance (with 997) is shown instead of a generic error |
| `ffd1f90` | M05: thread-safe CLIP loading (fixed "cannot import name CLIPModel"); real vision re-evaluation |
| `0a03ac9` | E2E fixes: noise transcribed as "context:" rejected; mic error states; logo overflow; dashboard build wiped by visitor build |
| `af0b475` | M01 warm-up at startup (first request after restart was a 503); E2E evidence |

## Problems found and fixed

| Component | Problem | Root cause | Fix | Test |
|---|---|---|---|---|
| M02×M01 | every report called OpenAI twice; saved analysis could differ from the reviewed one | `POST /reports` re-analysed from scratch | content-hash cache (15 min, successes only) | 3 pytest; E2E S01 saved == reviewed |
| M03 | double tap could create two reports | no in-flight guard | `useRef` guard | E2E S18 |
| M03×M01 | unclear-audio guidance hidden | UI replaced server message | show validated guidance containing 997 | 4 vitest; E2E S08 |
| M04 | "/" focus test failed in CI | drawer close restored focus over search | skip restore if focus already moved | new vitest |
| M04 tests | dark-mode tests failed on Node 25+ | Node's built-in `localStorage` | setup fallback | 187/187 |
| M05 | evaluation / second loader crashed | transformers lazy import not thread-safe with preload thread | process-wide load lock | eval re-run OK |
| Docker | no CLIP; read-only FS blocked model download | optional deps, no writable HF cache | CLIP default, `/models` volume, `HF_HOME` | CI container job |
| Integration | dashboard blank after rebuilding visitor app | Vite empties `dist/` | `npm run build:all`, startup warning | E2E S15 |
| M01 | pure noise → "context:" → analysed | STT hallucination with high confidence | reject lone "word:" transcripts | 2 + 3 pytest; E2E S08 |
| M01 | first request after restart → 503 | cold start (SDK import, prompt load, client) + CLIP CPU > 15 s | background warm-up, no API call | pytest; first call 4.2 s; E2E S01 |
| M03 | "Something went wrong" when no microphone | `NotSupportedError` unmapped | treat as unavailable; retry for other errors | E2E S12 |
| M03 | Arabic logo word 4 px outside its button (EN, 390 px) | header flex shrink | `flex: none` | E2E S19 (27 layouts) |

## Member features kept

All five members' features are present; nothing was removed. M03's mock service and simulation mode remain
for offline demos and are clearly marked; the integrated build talks to the real API (`/api/v1`, checked in CI).
