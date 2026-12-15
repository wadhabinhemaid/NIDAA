import io
import json
from pathlib import Path
from uuid import uuid4

import pytest
import yaml
from fastapi.testclient import TestClient
from PIL import Image

from backend.main import app
from backend.models import Report

base = "/api/v1"
staff = {"Authorization": "Bearer staff-test"}
data = {"language": "tr", "text": "Kayboldum"}


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("DB_PATH", str(tmp_path / "test.db"))
    monkeypatch.setenv("USE_FIXTURES", "true")
    monkeypatch.setenv("STAFF_TOKEN", "staff-test")
    with TestClient(app, base_url="http://testserver/api/v1/") as c:
        yield c


def test_flow(client):
    assert client.get("health").json()["data"]["language"] == "fixture"
    response = client.post("reports", data=data)
    assert response.status_code == 201
    report = response.json()["data"]
    assert report["location"]["source"] == "none"
    url = "reports/" + report["id"]
    key = report.pop("tracking_token")
    visitor = {"Authorization": "Bearer " + key}
    assert client.get(url).status_code == 401
    assert client.get("reports", headers=visitor).status_code == 403
    assert client.get("reports", headers=staff).json()["data"] == [report]
    other = client.post("reports", data=data).json()["data"]
    assert client.get("reports/" + other["id"], headers=visitor).status_code == 403
    assert client.get("reports/" + str(uuid4()), headers=staff).status_code == 404
    change = url + "/status"
    assert client.patch(change, headers=visitor, json={"status":"assigned"}).status_code == 403
    assert client.patch(change, headers=staff, json={"status":"invalid"}).status_code == 422
    for status in ("assigned", "in_progress", "resolved"):
        assert client.patch(change, headers=staff, json={"status":status}).status_code == 200
        assert client.get(url, headers=visitor).json()["data"]["status"] == status


@pytest.mark.parametrize("fields", [{}, {"lat":1}, {"lat":91,"lng":2}, {"lat":1,"lng":181}])
def test_bad_gps(client, fields):
    result = client.post("location/analyze", data=fields)
    assert result.status_code == 422 and result.json()["error"]["code"] == "INVALID_INPUT"


def test_analysis(client):
    assert client.post("assistance/analyze", data=data).json()["data"]["needs_review"]
    assert client.post("reports", data=dict(data,text=" ")).status_code == 422
    assert client.post("location/analyze", data={"lat":0,"lng":0}).json()["data"]["source"] == "gps"
    for field, mime in [("image","image/png"), ("audio","audio/wav")]:
        assert client.post("reports", data={"language":"ar","text":"x" if field=="image" else ""},
                           files={field:("x",b"fake",mime)}).status_code == 422
    buf = io.BytesIO()
    Image.new("RGB",(2,2)).save(buf,"PNG")
    r = client.post("location/analyze", files={"image":("x.png",buf.getvalue(),"image/png")})
    assert r.json()["data"]["status"] == "unknown"


def test_unavailable(client, monkeypatch):
    monkeypatch.setenv("USE_FIXTURES","false")
    monkeypatch.setattr("backend.analysis.engine", lambda kind: None)
    assert client.post("reports", data=data).status_code == 503
    assert client.get("reports", headers=staff).json()["data"] == []


def test_contract():
    spec = yaml.safe_load(Path("contracts/openapi.yaml").read_text())
    assert spec == app.openapi()
    assert sum(len(x) for x in spec["paths"].values()) == 7
    Report.model_validate(json.loads(Path("contracts/fixtures/report.fixture.json").read_text(encoding="utf8"))["data"])
