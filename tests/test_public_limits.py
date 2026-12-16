"""Public deployment (NIDAA_PUBLIC=true): per-client and daily limits on the requests that spend OpenAI credit."""
import pytest
from fastapi.testclient import TestClient

from backend import main
from backend.main import app


@pytest.fixture
def public_app(monkeypatch, tmp_path):
    monkeypatch.setenv("NIDAA_PUBLIC", "true")
    monkeypatch.setenv("USE_FIXTURES", "true")          # engine doubles: these tests never call OpenAI
    monkeypatch.setenv("DB_PATH", str(tmp_path / "public.db"))
    monkeypatch.setenv("NIDAA_RATE_PER_CLIENT", "3")
    monkeypatch.setenv("NIDAA_DAILY_AI_CAP", "5")
    main._hits.clear()
    main._day.update(date=None, count=0)
    yield
    main._hits.clear()
    main._day.update(date=None, count=0)


def analyze(client, ip):
    return client.post("/api/v1/assistance/analyze", data={"language": "en", "text": "I lost my group"},
                       headers={"X-Forwarded-For": ip})


def test_per_client_limit_then_other_clients_still_served(public_app):
    with TestClient(app) as client:
        assert [analyze(client, "203.0.113.1").status_code for _ in range(3)] == [200, 200, 200]
        refused = analyze(client, "203.0.113.1")
        assert refused.status_code == 429
        assert refused.json() == {"ok": False, "data": None,
                                  "error": {"code": "RATE_LIMITED", "message": "Too many requests, please wait a few minutes"}}
        assert analyze(client, "198.51.100.7").status_code == 200


def test_daily_cap_covers_all_clients(public_app):
    with TestClient(app) as client:
        codes = [analyze(client, f"192.0.2.{i}").status_code for i in range(6)]
        assert codes == [200] * 5 + [429]


def test_free_requests_are_not_limited_and_docs_hidden(public_app):
    with TestClient(app) as client:
        for _ in range(10):
            assert client.get("/api/v1/health").status_code == 200
        assert client.get("/docs").status_code == 404


def test_local_mode_has_no_limit(monkeypatch, tmp_path):
    monkeypatch.delenv("NIDAA_PUBLIC", raising=False)
    monkeypatch.setenv("USE_FIXTURES", "true")
    monkeypatch.setenv("DB_PATH", str(tmp_path / "local.db"))
    monkeypatch.setenv("NIDAA_RATE_PER_CLIENT", "1")
    main._hits.clear()
    with TestClient(app) as client:
        assert [analyze(client, "203.0.113.9").status_code for _ in range(3)] == [200, 200, 200]
