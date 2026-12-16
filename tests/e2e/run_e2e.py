"""NIDAA end-to-end check: the real visitor app and the real operations dashboard in Chromium,
against a running backend with real providers (OpenAI for M01, CLIP for M05).

Not collected by pytest (it spends real API calls, ~15 per full run). Run from the repo root:

    python tests/e2e/run_e2e.py --base http://127.0.0.1:8000 --staff-file <file with STAFF_TOKEN>
        [--audio-dir <folder of WAV clips>] [--bad-key-base http://127.0.0.1:8001] [--out e2e_out]

All visitor data is synthetic. No emergency service is contacted. Results: <out>/results.json and
screenshots in <out>/. Every scenario records PASS / FAIL / SKIP with the evidence it saw.
"""
from __future__ import annotations

import argparse
import json
import re
import time
import traceback
import urllib.error
import urllib.request
from pathlib import Path

from playwright.sync_api import Page, sync_playwright

REPO = Path(__file__).resolve().parents[2]
TEST_IMAGES = REPO / "ai" / "vision" / "data" / "test"
QUBA = (24.439167, 39.617222)
NABAWI = (24.468333, 39.610833)

UI = {  # labels from frontend/src/visitor/i18n/strings.js
    "en": {"analyze": "Understand my request", "skip": "Continue without a photo", "send": "Confirm and send",
           "track": "Track this report", "use": "Use this photo", "upload": "Upload photo",
           "map": "Confirm on the map", "right": "Yes, this is right", "refresh": "Refresh"},
}

results: list[dict] = []


def record(sid: str, name: str, status: str, evidence: str = "") -> None:
    results.append({"id": sid, "name": name, "status": status, "evidence": evidence})
    print(f"{status:5} {sid} {name} | {evidence}", flush=True)


class Api:
    def __init__(self, base: str, staff: str):
        self.base, self.staff = base.rstrip("/"), staff

    def call(self, method: str, path: str, token: str | None = None, body: dict | None = None,
             form: dict | None = None) -> tuple[int, dict]:
        headers = {"Accept": "application/json"}
        data = None
        if token:
            headers["Authorization"] = "Bearer " + token
        if body is not None:
            data, headers["Content-Type"] = json.dumps(body).encode(), "application/json"
        if form is not None:
            data = urllib.parse.urlencode(form).encode()
            headers["Content-Type"] = "application/x-www-form-urlencoded"
        req = urllib.request.Request(self.base + path, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.status, json.loads(r.read() or b"{}")
        except urllib.error.HTTPError as e:
            raw = e.read()
            try:
                return e.code, json.loads(raw)
            except ValueError:
                return e.code, {"raw": raw[:200].decode(errors="replace")}

    def staff_reports(self) -> list[dict]:
        return self.call("GET", "/api/v1/reports", self.staff)[1]["data"]

    def set_status(self, rid: str, status: str) -> int:
        return self.call("PATCH", f"/api/v1/reports/{rid}/status", self.staff, {"status": status})[0]


import urllib.parse  # noqa: E402  (after class for readability)


def new_page(browser, lang="en", viewport=(390, 844), perms=("camera", "microphone", "geolocation"),
             geo=None) -> tuple:
    ctx = browser.new_context(viewport={"width": viewport[0], "height": viewport[1]},
                              permissions=list(perms),
                              geolocation={"latitude": geo[0], "longitude": geo[1], "accuracy": 25} if geo else None,
                              locale={"ar": "ar-SA", "tr": "tr-TR"}.get(lang, "en-US"))
    ctx.add_init_script(f"localStorage.setItem('nidaa.lang','{lang}')")
    page = ctx.new_page()
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    return ctx, page


def capture_json(page: Page, path_part: str, action) -> tuple[int, dict]:
    with page.expect_response(lambda r: path_part in r.url and r.request.method == "POST", timeout=90_000) as info:
        action()
    resp = info.value
    try:
        return resp.status, resp.json()
    except Exception:
        return resp.status, {}


def analyze_text(page: Page, base: str, text: str, label: str) -> tuple[int, dict]:
    page.goto(base + "/#text")
    page.wait_for_selector("#req-text", timeout=20_000)
    page.fill("#req-text", text)
    return capture_json(page, "/assistance/analyze",
                        lambda: page.get_by_role("button", name=label).click())


def click_text(page: Page, label: str, timeout=20_000) -> None:
    page.get_by_role("button", name=label).first.click(timeout=timeout)


def go_review_without_photo(page: Page, ui: dict) -> None:
    try:
        page.wait_for_function("location.hash==='#camera'", timeout=30_000)
    except Exception:
        raise AssertionError(f"not on #camera: hash={page.evaluate('location.hash')} main={page.inner_text('main')[:200]!r}")
    click_text(page, ui["skip"])
    page.wait_for_function("location.hash==='#review'", timeout=20_000)


def send(page: Page, ui: dict) -> dict:
    status, body = capture_json(page, "/api/v1/reports", lambda: click_text(page, ui["send"]))
    try:
        page.wait_for_function("location.hash==='#sent'", timeout=30_000)
    except Exception:
        raise AssertionError(f"not on #sent: http={status} hash={page.evaluate('location.hash')} "
                             f"error={json.dumps(body.get('error'))[:200]} main={page.inner_text('main')[:200]!r}")
    return {"http": status, **(body.get("data") or {})}


def shot(page: Page, out: Path, name: str, full=False) -> None:
    page.wait_for_timeout(700)
    page.screenshot(path=str(out / f"{name}.png"), full_page=full)


def first_image(folder: str) -> Path:
    return sorted((TEST_IMAGES / folder).glob("*.jpg"))[0]


# ----------------------------------------------------------------------------------------------
def run(args) -> None:
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    staff = Path(args.staff_file).read_text(encoding="utf-8").strip()
    api = Api(args.base, staff)
    base = args.base.rstrip("/")
    en = UI["en"]
    S = json.loads((REPO / "tests" / "e2e" / "ui_strings.json").read_text(encoding="utf-8"))

    def labels(lang):
        s = S[lang]
        return {"analyze": s["analyze"], "skip": s["skipPhoto"], "send": s["confirmSubmit"], "track": s["trackThis"],
                "use": s["usePhoto"], "upload": s["upload"], "map": s["confirmOnMap"], "right": s["confirmLocation"],
                "refresh": s["refresh"]}

    health = api.call("GET", "/api/v1/health")[1].get("data", {})
    record("H0", "health: database, language and vision engines", "PASS" if health.get("language") == "loaded"
           and health.get("vision") == "loaded" and health.get("database") == "ok" else "FAIL", json.dumps(health))

    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"])

        # ---------------- S01 Arabic visitor: full journey + dashboard + tracking ----------------
        sid = "S01"
        try:
            ui = labels("ar")
            ctx, page = new_page(browser, "ar")
            page.goto(base + "/")
            page.wait_for_timeout(1500)
            shot(page, out, "01-visitor-home-ar")
            st, body = analyze_text(page, base, "أنا ضايع وما أعرف أرجع للفندق", ui["analyze"])
            a = body.get("data") or {}
            go_review_without_photo(page, ui)
            shot(page, out, "02-review-ar", full=True)
            rep = send(page, ui)
            shot(page, out, "03-sent-ar")
            ok = st == 200 and a.get("category") == "lost" and a.get("priority") in ("normal", "high") \
                and rep["http"] == 201 and rep.get("assistance") == a
            record(sid, "Arabic lost visitor -> lost, sent, same analysis saved", "PASS" if ok else "FAIL",
                   f"analyze {st} {a.get('category')}/{a.get('priority')} route={a.get('route')}; report {rep['http']} "
                   f"id={rep.get('id')}; saved==reviewed {rep.get('assistance') == a}")
            s01 = rep
            ctx.close()
        except Exception as e:
            record(sid, "Arabic lost visitor", "FAIL", repr(e)[:300])
            s01 = None

        # ---------------- S02..S06 text scenarios (English/Turkish UI as the visitor would choose) ----------------
        text_cases = [
            ("S02", "tr", "Kayboldum ve otelime nasıl döneceğimi bilmiyorum.",
             lambda a: a["language"] == "tr" and a["category"] == "lost" and a["route"] == "visitor_support"
             and re.search(r"[ğışçöüİ]", a["reply"]) is not None and re.search(r"[؀-ۿ]", a["arabic_text"]) is not None,
             "Turkish: tr detected, Arabic translation, lost -> visitor_support, Turkish reply"),
            ("S03", "en", "My father has collapsed and is not responding.",
             lambda a: a["priority"] == "urgent" and a["category"] == "medical" and "997" in a["reply"]
             and a["needs_review"] is True,
             "English emergency: medical/urgent, 997 in reply, human review"),
            ("S04", "ar", "والدتي كبيرة في السن وتحتاج كرسي متحرك",
             lambda a: a["category"] == "mobility" and a["priority"] != "urgent",
             "Mobility: wheelchair -> mobility, not an emergency"),
            ("S05", "ar", "ما أحتاج إسعاف، أنا بس ضايع",
             lambda a: a["category"] == "lost" and a["priority"] == "normal",
             "Negation: 'no ambulance, just lost' not escalated"),
            ("S06", "ar", "ساعدني",
             lambda a: a["needs_review"] is True and a["priority"] != "urgent",
             "Unclear 'help me': clarification + human review, no invented emergency"),
        ]
        sent = {}
        for sid, lang, text, check, name in text_cases:
            try:
                ui = labels(lang)
                ctx, page = new_page(browser, lang)
                st, body = analyze_text(page, base, text, ui["analyze"])
                a = body.get("data") or {}
                good = st == 200 and check(a)
                ev = f"{st} lang={a.get('language')} {a.get('category')}/{a.get('priority')} route={a.get('route')} " \
                     f"review={a.get('needs_review')} | ar={a.get('arabic_text', '')[:60]} | reply={a.get('reply', '')[:110]}"
                if sid == "S03":  # emergency: also submit so staff sees priority
                    go_review_without_photo(page, ui)
                    page.wait_for_timeout(800)
                    shot(page, out, "04-review-emergency-en", full=True)
                    sent[sid] = send(page, ui)
                    good = good and sent[sid]["http"] == 201
                if sid == "S02":
                    page.wait_for_timeout(600)
                    shot(page, out, "05-camera-tr")
                record(sid, name, "PASS" if good else "FAIL", ev)
                ctx.close()
            except Exception as e:
                record(sid, name, "FAIL", repr(e)[:300])

        # ---------------- S09 / S10 / S11 vision with real photos ----------------
        def photo_flow(sid, name, image: Path, geo, expect):
            try:
                ctx, page = new_page(browser, "en", geo=geo,
                                     perms=("camera", "microphone", "geolocation") if geo else ("camera", "microphone"))
                analyze_text(page, base, "I am lost, where am I?", en["analyze"])
                page.wait_for_function("location.hash==='#camera'", timeout=30_000)
                page.wait_for_timeout(1200)
                if geo and page.locator(".v-gps .nd-btn").count():
                    page.locator(".v-gps .nd-btn").first.click()
                    page.wait_for_timeout(1500)
                with page.expect_file_chooser() as fc:
                    click_text(page, en["upload"])
                fc.value.set_files(str(image))
                page.get_by_role("button", name=en["use"]).first.wait_for(timeout=15_000)
                st, body = capture_json(page, "/location/analyze", lambda: click_text(page, en["use"]))
                loc = body.get("data") or {}
                page.wait_for_selector(".v-reveal", timeout=60_000)
                shot(page, out, f"06-analysis-{sid}")
                good = st == 200 and expect(loc)
                record(sid, name, "PASS" if good else "FAIL",
                       f"{st} status={loc.get('status')} landmark={loc.get('landmark_id')} source={loc.get('source')} "
                       f"similarity={loc.get('similarity')} top={[(c['landmark_id'], c['similarity']) for c in loc.get('candidates', [])[:3]]}")
                return ctx, page, loc
            except Exception as e:
                record(sid, name, "FAIL", repr(e)[:300])
                return None, None, None

        ctx, page, _ = photo_flow("S09", "Landmark recognition: Quba photo -> quba_mosque", first_image("quba_mosque"), None,
                                  lambda l: l.get("status") == "matched" and l.get("landmark_id") == "quba_mosque")
        if ctx:
            ctx.close()
        unknown_img = TEST_IMAGES / "unknown" / "Kingdom_Centre_Feb2009.jpg"
        ctx, page, _ = photo_flow("S10", "Unknown place (Riyadh tower) -> no invented location", unknown_img, None,
                                  lambda l: l.get("status") == "unknown" and l.get("landmark_id") is None and l.get("lat") is None)
        if ctx:
            ctx.close()
        ctx, page, _ = photo_flow("S11a", "Quba photo + GPS at Quba -> fused", first_image("quba_mosque"), QUBA,
                                  lambda l: l.get("status") == "matched" and l.get("source") == "fused")
        if ctx:
            try:
                click_text(page, en["map"])
                page.wait_for_timeout(1500)
                shot(page, out, "07-location-confirm")
                click_text(page, en["right"])
                page.wait_for_function("location.hash==='#review'", timeout=20_000)
            except Exception as e:
                record("S11a-ui", "location confirmation screen", "FAIL", repr(e)[:200])
            ctx.close()
        ctx, page, _ = photo_flow("S11b", "Quba photo + GPS at the Prophet's Mosque (3 km) -> conflict: GPS only, no landmark",
                                  first_image("quba_mosque"), NABAWI,
                                  lambda l: l.get("status") == "unknown" and l.get("source") == "gps"
                                  and abs(l.get("lat", 0) - NABAWI[0]) < 1e-6)
        if ctx:
            ctx.close()

        # ---------------- S12 permission denial ----------------
        try:
            # A browser WITHOUT --use-fake-ui-for-media-stream (that flag auto-accepts every prompt).
            plain = p.chromium.launch()
            ctx, page = new_page(plain, "en", perms=())
            page.goto(base + "/#voice")
            page.wait_for_timeout(1500)
            if page.locator(".v-rec-btn").count():
                page.locator(".v-rec-btn").first.click()
                page.wait_for_timeout(1500)
            mic_txt = page.inner_text("main")
            # Headless Chromium answers getUserMedia with NotSupportedError whatever the permission, so a
            # true NotAllowedError ("blocked") cannot be produced here; this checks the no-microphone path.
            mic_ok = ("microphone" in mic_txt.lower() or "not available" in mic_txt.lower()) \
                and page.get_by_role("button", name="Type a message").count() > 0
            shot(page, out, "08-mic-denied")
            page.goto(base + "/#camera")
            page.wait_for_timeout(2500)
            cam_txt = page.inner_text("main")
            cam_ok = page.get_by_role("button", name=en["upload"]).count() > 0
            gps_btn = page.locator(".v-gps .nd-btn")
            gps_ok = True
            if gps_btn.count():
                gps_btn.first.click()
                page.wait_for_timeout(1500)
                gps_ok = "blocked" in page.inner_text("main").lower() or page.get_by_role(
                    "button", name=en["skip"]).count() > 0
            shot(page, out, "09-camera-gps-denied")
            record("S12", "Mic / camera / GPS denied -> type, upload, continue without", "PASS" if mic_ok and cam_ok and gps_ok else "FAIL",
                   f"mic alt={mic_ok} camera upload={cam_ok} gps continue={gps_ok} | {cam_txt[:120]!r}")
            ctx.close()
            plain.close()
        except Exception as e:
            record("S12", "permission denial", "FAIL", repr(e)[:300])

        # ---------------- S13 backend failure (network-level) + recovery ----------------
        try:
            ctx, page = new_page(browser, "en")
            page.route("**/api/v1/assistance/analyze", lambda r: r.fulfill(status=503, content_type="application/json",
                       body='{"ok":false,"data":null,"error":{"code":"UNAVAILABLE","message":"Provider failed or timed out"}}'))
            page.goto(base + "/#text")
            page.fill("#req-text", "I lost my group")
            click_text(page, en["analyze"])
            page.wait_for_timeout(1500)
            t1 = page.inner_text("main")
            kept = page.input_value("#req-text") == "I lost my group" if page.locator("#req-text").count() else False
            shot(page, out, "10-backend-503")
            page.unroute("**/api/v1/assistance/analyze")
            page.route("**/api/v1/assistance/analyze", lambda r: r.abort("internetdisconnected"))
            click_text(page, en["analyze"]) if page.get_by_role("button", name=en["analyze"]).count() else click_text(page, "Try again")
            page.wait_for_timeout(1500)
            t2 = page.inner_text("main")
            page.unroute("**/api/v1/assistance/analyze")
            # Recovery: the retry must resend the visitor's own text (nothing lost) and reach the real AI.
            with page.expect_request(lambda r: "/assistance/analyze" in r.url) as rq:
                click_text(page, "Try again") if page.get_by_role("button", name="Try again").count() else click_text(page, en["analyze"])
            body_sent = (rq.value.post_data_buffer or b"").decode("utf-8", "replace")
            kept = kept or "I lost my group" in body_sent
            page.wait_for_function("location.hash==='#camera'", timeout=60_000)
            record("S13", "Backend 503 and network loss -> clear message, text kept, retry succeeds",
                   "PASS" if ("unavailable" in t1.lower()) and kept and ("connection" in t2.lower() or "network" in t2.lower() or "offline" in t2.lower()) else "FAIL",
                   f"503 msg={'unavailable' in t1.lower()} retry resent text={kept} then reached #camera | network msg: {t2[:100]!r}")
            ctx.close()
        except Exception as e:
            record("S13", "backend failure", "FAIL", repr(e)[:300])

        # ---------------- S14 OpenAI failure (second backend with an invalid key) ----------------
        if args.bad_key_base:
            try:
                ctx, page = new_page(browser, "en")
                st, body = analyze_text(page, args.bad_key_base.rstrip("/"), "I lost my group near gate 5", en["analyze"])
                page.wait_for_timeout(1200)
                txt = page.inner_text("main")
                shot(page, out, "11-openai-failure")
                record("S14", "OpenAI rejects the key -> 503, no fabricated AI result",
                       "PASS" if st == 503 and body.get("data") is None and "unavailable" in txt.lower() else "FAIL",
                       f"{st} {json.dumps(body.get('error'))[:160]}")
                ctx.close()
            except Exception as e:
                record("S14", "OpenAI failure", "FAIL", repr(e)[:300])
        else:
            record("S14", "OpenAI failure", "SKIP", "no --bad-key-base")

        # ---------------- S07 / S08 / S20 voice (Chrome plays a WAV file as the microphone) ----------------
        def voice(sid, name, clip, lang, seconds, geo=None, image=None, check=None, full=False):
            if not args.audio_dir or not (Path(args.audio_dir) / clip).is_file():
                record(sid, name, "SKIP", "audio clip not available")
                return None
            b = p.chromium.launch(args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
                                        f"--use-file-for-fake-audio-capture={Path(args.audio_dir) / clip}"])
            try:
                ui = labels(lang)
                ctx, page = new_page(b, lang, geo=geo)
                page.goto(base + "/#voice")
                page.wait_for_selector(".v-rec-btn", timeout=20_000)
                page.locator(".v-rec-btn").first.click()
                page.wait_for_timeout(int(seconds * 1000))
                if sid == "S07":
                    shot(page, out, "12-voice-listening")
                page.locator(".v-rec-btn").first.click()
                page.wait_for_timeout(800)
                st, body = capture_json(page, "/assistance/analyze", lambda: click_text(page, ui["analyze"]))
                a = body.get("data") or {}
                err = (body.get("error") or {}).get("message", "")
                if not full:
                    page.wait_for_timeout(1500)
                    shot(page, out, f"13-voice-{sid}")
                    good = check(st, a, err, page)
                    record(sid, name, "PASS" if good else "FAIL",
                           f"{st} transcript={a.get('original_text', '')[:90]!r} {a.get('language')} {a.get('category')}/"
                           f"{a.get('priority')} | error={err[:150]!r}")
                    return None
                # S20: voice + photo + GPS + submit + dashboard + tracking
                page.wait_for_function("location.hash==='#camera'", timeout=30_000)
                page.wait_for_timeout(1200)
                if page.locator(".v-gps .nd-btn").count():
                    page.locator(".v-gps .nd-btn").first.click()
                    page.wait_for_timeout(1500)
                with page.expect_file_chooser() as fc:
                    click_text(page, ui["upload"])
                fc.value.set_files(str(image))
                page.get_by_role("button", name=ui["use"]).first.wait_for(timeout=15_000)
                lst, lbody = capture_json(page, "/location/analyze", lambda: click_text(page, ui["use"]))
                loc = lbody.get("data") or {}
                page.wait_for_selector(".v-reveal", timeout=60_000)
                click_text(page, ui["map"])
                page.wait_for_timeout(1200)
                click_text(page, ui["right"])
                page.wait_for_function("location.hash==='#review'", timeout=20_000)
                shot(page, out, "14-review-multimodal-tr", full=True)
                rep = send(page, ui)
                good = (st == 200 and a.get("language") == "tr" and lst == 200 and loc.get("landmark_id") == "quba_mosque"
                        and rep["http"] == 201 and rep.get("assistance") == a and rep["location"]["landmark_id"] == "quba_mosque")
                record(sid, name, "PASS" if good else "FAIL",
                       f"voice {st} {a.get('original_text', '')[:70]!r} lang={a.get('language')} {a.get('category')}/{a.get('priority')}; "
                       f"photo {lst} {loc.get('landmark_id')} {loc.get('source')} sim={loc.get('similarity')}; report {rep['http']} {rep.get('id')}")
                return {"ctx": ctx, "page": page, "browser": b, "report": rep, "ui": ui}
            except Exception as e:
                record(sid, name, "FAIL", repr(e)[:300])
                b.close()
                return None
            finally:
                if not full:
                    b.close()

        # S07 is a software check of the voice pipeline (mic -> upload -> STT -> analysis -> UI). Whether the
        # category matches the dataset's gold label (ho-tr-07 = mobility) is an AI-accuracy observation, recorded
        # separately as S07-label and never folded into the software verdict.
        voice("S07", "Voice pipeline (Turkish WAV played as the microphone) -> transcript + tr + analysis shown", "ho-tr-07.wav", "tr", 5.6,
              check=lambda st, a, err, pg: st == 200 and a.get("language") == "tr" and "Dizim" in a.get("original_text", "")
              and bool(a.get("category")) and bool(a.get("reply")))
        last = results[-1]
        if last["id"] == "S07" and "category=" not in last["evidence"]:
            cat = re.search(r" tr (\w+)/", last["evidence"])
            record("S07-label", "AI observation: ho-tr-07 gold label is mobility", "PASS" if cat and cat.group(1) == "mobility" else "MISMATCH",
                   f"model category={cat.group(1) if cat else None} (single live sample, not a metric)")
        voice("S08", "Audio with no speech (synthetic noise) -> rejected, localized re-record guidance + 997, nothing invented",
              "noise-no-speech.wav", "ar", 5.2,
              check=lambda st, a, err, pg: st == 422 and "997" in err and "997" in pg.inner_text("main") and not a)
        s20 = voice("S20", "MAIN DEMO: Turkish voice + Quba photo + GPS -> report -> staff -> tracking", "ho-tr-01.wav", "tr",
                    5.2, geo=QUBA, image=first_image("quba_mosque"), full=True)

        # ---------------- S15 lifecycle through the dashboard UI + visitor tracking ----------------
        target = (s20 or {}).get("report") or s01
        if target and target.get("id"):
            try:
                rid, token = target["id"], target["tracking_token"]
                vctx, vpage = (s20["ctx"], s20["page"]) if s20 else new_page(browser, "ar")
                vui = s20["ui"] if s20 else labels("ar")
                if not s20:
                    vpage.goto(base + "/#home")
                dctx = browser.new_context(viewport={"width": 1440, "height": 900})
                d = dctx.new_page()
                d.errors = []
                d.on("pageerror", lambda e: d.errors.append(str(e)))
                d.goto(base + "/operations/")
                d.fill("input[type=password]", staff)
                d.keyboard.press("Enter")
                d.wait_for_selector(f"[data-report-id='{rid}']", timeout=30_000)
                shot(d, out, "20-dashboard-overview")
                d.locator(f"[data-report-id='{rid}']").first.click()
                d.wait_for_selector("[data-testid=report-drawer]", timeout=10_000)
                drawer = d.inner_text("[data-testid=report-drawer]")
                shot(d, out, "21-dashboard-report-details")
                fields_ok = target["assistance"]["original_text"][:20] in drawer
                seen = []
                for status in ("assigned", "in_progress", "resolved"):
                    d.select_option("#status-select", status)
                    d.locator(".ops-status-control button").first.click()
                    d.locator(".ops-confirm button").first.click()
                    d.wait_for_timeout(1500)
                    api_status = api.call("GET", f"/api/v1/reports/{rid}", token)[1]["data"]["status"]
                    if status == "in_progress":
                        shot(d, out, "22-dashboard-status-update")
                    seen.append(api_status)
                # visitor sees final status
                if s20:
                    click_text(vpage, vui["track"])
                vpage.wait_for_timeout(2000)
                if vpage.get_by_role("button", name=vui["refresh"]).count():
                    click_text(vpage, vui["refresh"])
                    vpage.wait_for_timeout(1500)
                vtxt = vpage.inner_text("main")
                shot(vpage, out, "15-tracking-resolved")
                tl = vpage.locator("li[data-state=current] .v-tl__title")  # tracking timeline (the step bar also marks a current step)
                cur = tl.first.inner_text() if tl.count() else ""
                good = seen == ["assigned", "in_progress", "resolved"] and fields_ok and bool(cur)
                record("S15", "Lifecycle new->assigned->in_progress->resolved via dashboard UI; visitor sees it",
                       "PASS" if good else "FAIL",
                       f"after each dashboard change the visitor API read {seen}; drawer shows original text={fields_ok}; "
                       f"visitor timeline current={cur.strip()[:60]!r}; dashboard JS errors={len(d.errors)}")
                # dark mode
                d.locator("[data-testid=theme-toggle]").click()
                d.wait_for_timeout(600)
                theme = d.evaluate("document.documentElement.dataset.theme")
                shot(d, out, "23-dashboard-dark")
                record("D1", "Dashboard dark mode", "PASS" if theme == "dark" else "FAIL", f"theme={theme}")
                dctx.close()
                if s20:
                    s20["ctx"].close()
                    s20["browser"].close()
            except Exception as e:
                record("S15", "lifecycle", "FAIL", repr(e)[:300] + traceback.format_exc()[-300:])
        else:
            record("S15", "lifecycle", "SKIP", "no report from S20/S01")

        # ---------------- S16 multiple visitors: isolation ----------------
        try:
            made = []
            for txt in ("Kayboldum, grubumu bulamıyorum.", "I need a wheelchair at gate 21", "أحتاج صيدلية قريبة"):
                st, body = api.call("POST", "/api/v1/reports", form={"language": "tr" if "Kay" in txt else ("ar" if "أ" in txt else "en"),
                                                                    "text": txt})
                if st != 201:
                    raise AssertionError(f"report creation returned {st}: {json.dumps(body.get('error'), ensure_ascii=False)[:200]}")
                made.append(body["data"])
            tokens = [m["tracking_token"] for m in made]
            own = all(api.call("GET", f"/api/v1/reports/{m['id']}", m["tracking_token"])[0] == 200 for m in made)
            cross = [api.call("GET", f"/api/v1/reports/{made[0]['id']}", tokens[i])[0] for i in (1, 2)]
            staff_list = api.call("GET", "/api/v1/reports", tokens[0])[0]
            api.set_status(made[1]["id"], "assigned")
            others = [api.call("GET", f"/api/v1/reports/{m['id']}", m["tracking_token"])[1]["data"]["status"] for m in made]
            good = len(set(tokens)) == 3 and own and cross == [403, 403] and staff_list in (401, 403) and others == ["new", "assigned", "new"]
            record("S16", "3 visitors: own token works, other tokens 403, visitor token cannot list, status isolated",
                   "PASS" if good else "FAIL", f"own={own} cross={cross} visitor-list={staff_list} statuses={others}")
        except Exception as e:
            record("S16", "multiple visitors", "FAIL", repr(e)[:300])

        # ---------------- S18 duplicate submission (double tap) ----------------
        try:
            before = len(api.staff_reports())
            ctx, page = new_page(browser, "en")
            analyze_text(page, base, "Where is the nearest pharmacy?", en["analyze"])
            go_review_without_photo(page, en)
            btn = page.get_by_role("button", name=en["send"]).first
            btn.dblclick()
            page.wait_for_function("location.hash==='#sent'", timeout=60_000)
            page.wait_for_timeout(2000)
            after = len(api.staff_reports())
            record("S18", "Double tap on 'Confirm and send' -> exactly one report", "PASS" if after - before == 1 else "FAIL",
                   f"reports before={before} after={after}")
            ctx.close()
        except Exception as e:
            record("S18", "duplicate submission", "FAIL", repr(e)[:300])

        # ---------------- S19 layouts at every width, 3 languages ----------------
        audit_js = """async () => {
          const wait = (ms) => new Promise(r => setTimeout(r, ms)); const vw = document.documentElement.clientWidth; const bad = [];
          for (const h of ['#home','#text','#voice','#camera','#track','#emergency']) {
            location.hash = h; await wait(1300);
            if (document.documentElement.scrollWidth > vw + 1) bad.push(h + ' page-overflow');
            for (const el of document.querySelectorAll('body *')) {
              if (el.children.length || el.closest('.v-chips-scroll, .nd-sr-only, .v-cam__hint, .leaflet-container')) continue;
              const tx = (el.textContent || '').trim(); if (!tx) continue;
              const r = el.getBoundingClientRect(); if (!r.width) continue;
              const b = el.closest('button, a');
              if (r.right > vw + 1 || r.left < -1) bad.push(h + ' off-screen ' + tx.slice(0, 24));
              else if (b) { const q = b.getBoundingClientRect(); if (r.left < q.left - 1 || r.right > q.right + 1) bad.push(h + ' outside-button ' + tx.slice(0, 24)); }
            }
          }
          return [...new Set(bad)];
        }"""
        widths = [320, 360, 375, 390, 430, 768, 1024, 1440, 1920]
        issues = {}
        for lang in ("ar", "en", "tr"):
            for w in widths:
                ctx, page = new_page(browser, lang, viewport=(w, 900 if w >= 768 else 820), perms=())
                page.goto(base + "/#home")
                page.wait_for_timeout(1200)
                bad = page.evaluate(audit_js)
                if bad:
                    issues[f"{lang}@{w}"] = bad[:6]
                if (lang, w) in (("ar", 390), ("en", 1440), ("tr", 768), ("ar", 1920), ("en", 360)):
                    page.evaluate("location.hash='#home'")
                    page.wait_for_timeout(1500)
                    shot(page, out, f"30-home-{lang}-{w}")
                if (lang, w) in (("ar", 390), ("en", 390)):
                    page.evaluate("location.hash='#emergency'")
                    page.wait_for_timeout(1500)
                    shot(page, out, f"31-emergency-{lang}-{w}", full=True)
                ctx.close()
        record("S19", "No off-screen text, 6 screens x 9 widths (320-1920) x ar/en/tr", "PASS" if not issues else "FAIL",
               json.dumps(issues, ensure_ascii=False)[:600] if issues else "27 layouts clean")
        browser.close()

    (out / "results.json").write_text(json.dumps(results, ensure_ascii=False, indent=1), encoding="utf-8")
    counts = {k: sum(r["status"] == k for r in results) for k in ("PASS", "FAIL", "SKIP", "MISMATCH")}
    print("SUMMARY", counts)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:8000")
    ap.add_argument("--staff-file", required=True)
    ap.add_argument("--audio-dir")
    ap.add_argument("--bad-key-base")
    ap.add_argument("--out", default="e2e_out")
    run(ap.parse_args())
