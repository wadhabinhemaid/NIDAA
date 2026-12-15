# Operations dashboard: 60-second demo script (Member 04)

This is the dashboard beat of the 3-minute pitch (`pitch_outline.md`, 1:40–2:10). Arabic UI, light mode, browser at 1600×900 or larger.

## Before going on stage

| Check | With the dev mock (rehearsal) | With M02's real backend (the demo) |
|---|---|---|
| Backend | `npm run mock` | M02's server running; `VITE_API_BASE` points at it (README → *Switch to the real backend*) |
| Dashboard | `npm run dev`, open http://localhost:5174, sign in with `dev-staff-token` | Same, signed in with the staff method M02 confirms |
| Report source | `node dev/post-sample-report.mjs gps` from a second terminal | A teammate (M03) sends a real request from the visitor app on a phone |
| Clean state | Restart the mock (it keeps data in memory only) | Agree with M02 how to clear old test reports |
| Toasts / sound | Toasts on, no sound | Same |

Keep the drawer closed and all filters cleared before you start (click **كل البلاغات**).

## Click path (about 60 s)

| Time | Do | Say (short) | Needs the real backend? |
|---|---|---|---|
| 0:00 | Point at the summary cards and the map | "This is what the operations team sees: every report, sorted with urgent first." | No |
| 0:05 | The teammate sends a request (or run `post-sample-report.mjs gps`). Wait for the **وصل بلاغ جديد** toast and the highlighted row marked **لم يُفتح** | "A visitor just asked for help in Turkish. It appears here on the next refresh, within about 3 seconds." | **Yes** for a genuine end-to-end moment (visitor app → AI → backend). With the mock, say it is a test report |
| 0:15 | Click **فتح** on the toast | "Original text, Arabic translation, the reply the visitor received, and whether it needs human review." | Real AI output needs M01 through the backend |
| 0:25 | Point at the location line and the marker | "The location is the visitor's device GPS. When we only have a photo, it says **تقريبي**: the landmark's position, not the visitor's exact spot." | Real landmark match needs M05 through the backend |
| 0:30 | Press Esc, then click the **البلاغات العاجلة** card (or choose الأولوية: عاجل) | "One click filters to urgent reports." | No |
| 0:35 | Click **إسناد** on the row | "One click assigns it." (A toast confirms; the status changes to **مُسند**) | PATCH works against either backend |
| 0:40 | Open the report again → **التوجيه (محاكاة)** → **تجهيز ملخص التسليم** | "A handoff summary for the responsible team, ready to copy. This part is a **simulation**: nothing is sent to any agency, and in an emergency the visitor is directed to official emergency services." | No (local only, by design) |
| 0:50 | **تغيير الحالة إلى** → قيد المعالجة → **تغيير الحالة** → **تأكيد** | "Status changes need a confirmation, and they are recorded in the action log." | PATCH works against either backend |
| 0:55 | (Optional) The teammate refreshes the visitor follow-up page | "The visitor sees the new status with their private tracking token. The token is never shown on this dashboard." | **Yes**: follow-up is M02's `GET /reports/{id}` plus M03's visitor app |

## If something fails on stage

- **No toast after 5 s:** check the live indicator in the top bar. "التحديث متوقف" means the backend is unreachable. Click **إعادة المحاولة**, or switch to the rehearsal setup with the mock and say so.
- **Map tiles missing (venue network):** the list, drawer and actions still work, and markers still show without tiles. Carry on.
- **Fallback:** the recorded run of the full flow (`pitch_outline.md` backup).

## Do not say

- That the system contacts government or emergency services. It does not; that part is a simulation.
- Any figure (response time, accuracy, market size) unless it is in a test log or in `market_study.md` with its source.
  The request-to-dashboard time in `ops_dashboard_test_log.md` was measured against the dev mock, so it is a lower bound.
