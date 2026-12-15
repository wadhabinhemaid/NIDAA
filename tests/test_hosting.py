import pytest
from fastapi.testclient import TestClient

from backend.serve import validate_environment
from backend.main import app


def test_host_configuration(tmp_path, monkeypatch):
    monkeypatch.setenv("STAFF_TOKEN", "x" * 40)
    monkeypatch.setenv("DB_PATH", str(tmp_path / "reports.db"))
    monkeypatch.setenv("USE_FIXTURES", "false")
    validate_environment()
    for name, value in [("STAFF_TOKEN", ""), ("STAFF_TOKEN", "too-short"),
                        ("DB_PATH", "local.db"), ("USE_FIXTURES", "typo")]:
        with monkeypatch.context() as env:
            env.setenv(name, value)
            with pytest.raises(SystemExit):
                validate_environment()


def test_secret_file(monkeypatch, tmp_path):
    token = tmp_path / "token"
    token.write_text("s" * 40 + "\n")
    monkeypatch.setenv("STAFF_TOKEN_FILE", str(token))
    monkeypatch.setenv("STAFF_TOKEN", "x" * 40)
    monkeypatch.setenv("DB_PATH", str(tmp_path / "test.db"))
    with pytest.raises(SystemExit):
        validate_environment()
    monkeypatch.delenv("STAFF_TOKEN")
    validate_environment()
    with TestClient(app) as client:
        assert client.get("/api/v1/reports", headers={"Authorization": "Bearer " + "s"*40}).status_code == 200


@pytest.mark.parametrize("mode,fixtures", [("production","true"), ("demo","false"),
                                            ("production","false"), ("typo","false")])
def test_unsafe_mode(monkeypatch, tmp_path, mode, fixtures):
    monkeypatch.setenv("NIDAA_MODE", mode)
    monkeypatch.setenv("STAFF_TOKEN", "x"*40)
    monkeypatch.setenv("USE_FIXTURES", fixtures)
    monkeypatch.setenv("DB_PATH", str(tmp_path / "demo.db"))
    with pytest.raises(SystemExit):
        validate_environment()


def test_hosted_limits(monkeypatch, tmp_path):
    monkeypatch.setenv("NIDAA_MODE", "demo")
    monkeypatch.setenv("USE_FIXTURES", "true")
    monkeypatch.setenv("DB_PATH", str(tmp_path / "demo.db"))
    with TestClient(app, base_url="https://testserver") as client:
        for path in ("/docs", "/docs/openapi.json", "/redoc", "/openapi.json"):
            assert client.get(path).status_code == 404
        response = client.get("/api/v1/health")
        assert response.headers["X-Frame-Options"] == "DENY"
        assert response.headers["Strict-Transport-Security"].startswith("max-age=")
        assert client.post("/api/v1/reports", headers={"Content-Length": "12000000"}).status_code == 413
        assert client.post("/api/v1/reports", data={"text":"test","language":"en"}).status_code == 201
