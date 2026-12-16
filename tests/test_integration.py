"""M02 integration tests. All AI outputs and browser assets are test doubles."""
import asyncio
import io
import json
import sys
import wave
from pathlib import Path
from types import ModuleType

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image

from backend import analysis
from backend.main import app, mount_site

API = "/api/v1"
STAFF = {"Authorization": "Bearer integration-test"}


def test_team_language_and_gps_to_staff(tmp_path, monkeypatch):
    """Real M01 fixture provider and M05 GPS, with no network or model download."""
    monkeypatch.setenv("DB_PATH", str(tmp_path / "team.db"))
    monkeypatch.setenv("STAFF_TOKEN", "integration-test")
    monkeypatch.setenv("USE_FIXTURES", "false")
    monkeypatch.setenv("AI_PROVIDER", "fixture")
    monkeypatch.setenv("DEMO_MODE", "true")
    data = json.loads(Path("ai/nlp/contracts/fixtures/assistance_lost.json")
                      .read_text(encoding="utf8"))["request"]
    with TestClient(app) as client:
        reply = client.post(API + "/reports", data=dict(data, language="tr", lat=0, lng=0))
        assert reply.status_code == 201
        assert reply.headers["X-NIDAA-Mode"] == "language-fixture"
        report = reply.json()["data"]
        assert report["assistance"]["category"] == "lost"
        assert report["assistance"]["language"] == "tr"
        assert report["location"]["source"] == "gps"
        assert report["location"]["status"] == "unknown"
        report.pop("tracking_token")
        assert client.get(API + "/reports", headers=STAFF).json()["data"] == [report]
        monkeypatch.setenv("AI_PROVIDER", "openai")
        assert client.get(API + "/reports", headers=STAFF).json()["data"] == []


def test_team_input_error_is_not_outage(providers):
    from ai.vision.engine import VisionInputError
    client, _, vision = providers

    def invalid(**kwargs):
        raise VisionInputError("private details")

    vision.analyze_location = invalid
    response = client.post(API + "/location/analyze", files={"image": photo()})
    assert response.status_code == 422
    assert "private details" not in response.text


def sample(name):
    path = Path("contracts/fixtures") / f"{name}.fixture.json"
    return json.loads(path.read_text(encoding="utf8"))["data"]


def photo():
    stream = io.BytesIO()
    Image.new("RGB", (3, 3)).save(stream, "PNG")
    return ("test.png", stream.getvalue(), "image/png")


@pytest.fixture
def providers(monkeypatch, tmp_path):
    monkeypatch.setenv("USE_FIXTURES", "false")
    monkeypatch.setenv("STAFF_TOKEN", "integration-test")
    monkeypatch.setenv("DB_PATH", str(tmp_path / "integration.db"))
    nlp, vision = ModuleType("ai.nlp"), ModuleType("ai.vision")
    monkeypatch.setitem(sys.modules, "ai.nlp", nlp)
    monkeypatch.setitem(sys.modules, "ai.vision", vision)
    nlp.analyze_assistance = lambda **kwargs: sample("assistance")
    vision.analyze_location = lambda **kwargs: sample("location")
    with TestClient(app) as client:
        yield client, nlp, vision


def test_audio_photo_to_operations_and_back(providers):
    client, nlp, vision = providers
    stream = io.BytesIO()
    with wave.open(stream, "wb") as wav:
        wav.setparams((1, 2, 8000, 0, "NONE", "NONE"))
        wav.writeframes(bytes(1600))
    image = photo()
    calls = {}

    def speech(*, language, text, audio):
        calls["speech"] = language, text, audio
        return sample("assistance")

    async def locate(*, image, lat, lng):
        calls["vision"] = image, lat, lng
        return dict(sample("location"), lat=lat, lng=lng, source="gps")

    nlp.analyze_assistance = speech
    vision.analyze_location = locate
    health = client.get(API + "/health").json()["data"]
    assert health["language"] == health["vision"] == "loaded"
    response = client.post(API + "/reports", data={"language":"tr", "lat":0, "lng":0},
                           files={"image":image, "audio":("test.wav", stream.getvalue(), "audio/wav")})
    assert response.status_code == 201
    assert calls == {"speech": ("tr", None, stream.getvalue()), "vision": (image[1], 0, 0)}
    report = response.json()["data"]
    visitor = {"Authorization": "Bearer " + report.pop("tracking_token")}
    url = API + "/reports/" + report["id"]
    assert client.get(API + "/reports", headers=STAFF).json()["data"] == [report]
    assert client.patch(url + "/status", headers=STAFF, json={"status":"assigned"}).is_success
    assert client.get(url, headers=visitor).json()["data"]["status"] == "assigned"


def test_visitor_input_error_message_reaches_visitor(providers):
    """ai.nlp rejects unclear audio with a 4xx error whose message tells the visitor to record
    again, with emergency numbers. It must arrive as 422, not as a generic 503."""
    client, nlp, vision = providers

    class Unclear(Exception):
        code, http_status = "AUDIO_UNINTELLIGIBLE", 422

        def __init__(self, message):
            super().__init__(message)
            self.message = message

    message = "لم يكن التسجيل واضحًا. أعد التسجيل. اتصل بالرقم 911 أو بالإسعاف 997."

    def unclear(**kwargs):
        raise Unclear(message)

    nlp.analyze_assistance = unclear
    for url, files in ((API + "/assistance/analyze", {}), (API + "/reports", {"image": photo()})):
        result = client.post(url, data={"language": "ar", "text": "x"}, files=files)
        assert result.status_code == 422
        assert result.json()["error"] == {"code": "INVALID_INPUT", "message": message}
    assert client.get(API + "/reports", headers=STAFF).json()["data"] == []


@pytest.mark.parametrize("failure", ["timeout", "schema", "exception", "gps", "missing"])
def test_failed_analysis_never_saves_partial_report(providers, monkeypatch, failure):
    client, nlp, vision = providers

    async def invalid(**kwargs):
        if failure == "timeout":
            await asyncio.sleep(1)
        if failure == "exception":
            raise RuntimeError("sensitive-detail")
        if failure == "gps":
            return dict(sample("location"), lat=1, lng=2, source="gps")
        return {"status": "invalid"}

    if failure == "missing":
        del nlp.analyze_assistance
    if failure == "timeout":
        monkeypatch.delenv("NIDAA_ANALYSIS_TIMEOUT_SECONDS", raising=False)
    monkeypatch.setattr(analysis, "TIMEOUT_SECONDS", 0.1)
    vision.analyze_location = invalid
    result = client.post(API + "/reports", data={"language":"tr", "text":"Kayboldum"},
                         files={"image":photo()})
    assert result.status_code == 503
    assert result.json()["error"]["code"] == "UNAVAILABLE"
    assert "sensitive-detail" not in result.text
    if failure == "timeout":
        assert "timed out" in result.text
    assert client.get(API + "/reports", headers=STAFF).json()["data"] == []


def test_browser_routes(tmp_path):
    site = FastAPI()
    (tmp_path / "index.html").write_text("fixture")
    mount_site(site, tmp_path)
    with TestClient(site, headers={"Accept":"text/html"}) as client:
        assert client.get("/").text == client.get("/operations").text == "fixture"
        assert client.get("/api/v1/missing").status_code == 404
        assert client.get("/missing.js").status_code == 404
        assert client.get("/docs").is_success


@pytest.mark.parametrize("visitor", [False, True])
def test_operations_mount(tmp_path, visitor):
    site = FastAPI()
    if visitor:
        (tmp_path / "index.html").write_text("visitor")
    operations = tmp_path / "operations"
    operations.mkdir()
    (operations / "index.html").write_text("staff")
    (operations / "app.js").write_text("bundle")
    mount_site(site, tmp_path)
    with TestClient(site, headers={"Accept": "text/html"}) as client:
        assert client.get("/operations").text == "staff"
        assert client.get("/operations/").text == "staff"
        assert client.get("/operations/app.js").text == "bundle"
        assert client.get("/operations/missing.js").status_code == 404
        assert client.get("/api/v1/missing").status_code == 404
        assert client.get("/docs").is_success
        if visitor:
            assert client.get("/").text == "visitor"


def test_report_reuses_the_reviewed_analysis_instead_of_a_second_ai_call(providers):
    """Review screen (analyze) then send (reports) with identical input = one engine call, and the
    saved report carries exactly what the visitor reviewed."""
    client, nlp, vision = providers
    calls = []

    def counted(**kwargs):
        calls.append(kwargs)
        return dict(sample("assistance"), reply="reply #%d" % len(calls))

    nlp.analyze_assistance = counted
    form = {"language": "tr", "text": "Kayboldum"}
    reviewed = client.post(API + "/assistance/analyze", data=form).json()["data"]
    saved = client.post(API + "/reports", data=form)
    assert saved.status_code == 201
    assert len(calls) == 1
    assert saved.json()["data"]["assistance"] == reviewed

    # Different text is a different request: the engine runs again.
    client.post(API + "/reports", data={"language": "tr", "text": "Kayboldum!"})
    assert len(calls) == 2


def test_analysis_cache_can_be_disabled_and_expires(providers, monkeypatch):
    client, nlp, _ = providers
    calls = []
    nlp.analyze_assistance = lambda **kwargs: calls.append(1) or sample("assistance")
    form = {"language": "ar", "text": "ضايع"}

    monkeypatch.setenv("NIDAA_ANALYSIS_CACHE_SECONDS", "0")
    client.post(API + "/assistance/analyze", data=form)
    client.post(API + "/assistance/analyze", data=form)
    assert len(calls) == 2

    monkeypatch.setenv("NIDAA_ANALYSIS_CACHE_SECONDS", "60")
    client.post(API + "/assistance/analyze", data=form)
    clock = analysis.time.monotonic() + 61
    monkeypatch.setattr(analysis.time, "monotonic", lambda: clock)
    client.post(API + "/assistance/analyze", data=form)
    assert len(calls) == 4


def test_failed_analysis_is_never_cached(providers):
    client, nlp, _ = providers
    attempts = []

    def flaky(**kwargs):
        attempts.append(1)
        if len(attempts) == 1:
            raise RuntimeError("provider down")
        return sample("assistance")

    nlp.analyze_assistance = flaky
    form = {"language": "en", "text": "I am lost"}
    assert client.post(API + "/assistance/analyze", data=form).status_code == 503
    assert client.post(API + "/assistance/analyze", data=form).status_code == 200
    assert len(attempts) == 2


@pytest.mark.parametrize("raw, expected", [("", 15), ("35", 35.0), ("2", 5.0), ("999", 60.0), ("abc", 15)])
def test_analysis_timeout_setting(monkeypatch, raw, expected):
    monkeypatch.setenv("NIDAA_ANALYSIS_TIMEOUT_SECONDS", raw)
    assert analysis.timeout_seconds() == expected
