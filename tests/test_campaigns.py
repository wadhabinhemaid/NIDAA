import base64
from fastapi.testclient import TestClient
from backend.main import app


def exercise(c, staff):
    def auth(key):
        return {"Authorization": "Bearer " + key}

    data = dict(company="NIDAA TEST", group="Test", season="Pilot", days=1, hotel="Test Hotel Madinah",
                meeting="Test gate Madinah", bus="B7", stop="Test stop Madinah")
    assert c.post("create", json=data).status_code == 401
    ids = []
    try:
        for _ in range(2):
            result = c.post("create", json=data, headers=auth(staff))
            assert result.status_code == 201, result.status_code
            group = result.json()
            ids.append(group["id"])
            if len(ids) == 1:
                invite, leader = auth(group["invite"]), auth(group["leader"])
        other = auth(group["leader"])
        assert c.get("preview", headers=invite).json()["bus"] == "B7"
        assert c.get("roster", headers=invite).status_code == 403
        assert c.get("list", headers=leader).status_code == 403
        assert c.post("join", headers=invite, json=dict(alias="A",consent=False)).status_code == 422
        body = dict(alias="PilotA",consent=True)
        m = auth(c.post("join", headers=invite, json=body).json()["member"])
        assert c.post("join", headers=invite, json=body).status_code == 409
        card = c.get("me", headers=m).json()
        assert base64.b64decode(card["qr"]).startswith(b"\x89PNG")
        assert card["group"]["meeting"] == data["meeting"] and card["group"]["hotel"] == data["hotel"]
        scan = dict(card=card["card"])
        for who, code in [(m,403),(other,404),(leader,200),(leader,200)]:
            assert c.post("attend", headers=who, json=scan).status_code == code
        assert c.post("check", headers=m, json=dict(status="hotel")).json()["present"]
        roster = c.get("roster", headers=leader).json()["members"]
        assert len(roster)==1 and roster[0]["status"]=="hotel" and roster[0]["card"]==card["card"]
        assert c.post("card",headers=other,json=scan).status_code==404
        assert c.post("card",headers=leader,json=scan).json()["qr"]==card["qr"]
        notice = dict(kind="bus", minutes=15)
        assert c.post("announce", headers=m,json=notice).status_code == 403
        assert c.post("announce", headers=leader,json=notice).status_code == 200
        assert c.get("me", headers=m).json()["group"]["notice"] == notice
        assert not c.get("roster", headers=other).json()["group"]["notice"]
        assert not c.post("round", headers=leader).json()["members"][0]["present"]
        assert c.delete("leave", headers=m).status_code == 200
        assert c.get("me", headers=m).status_code == 403
        assert not c.get("roster", headers=leader).json()["members"]
        assert c.post("enroll",headers=invite,json=body).status_code==403
        assert c.post("enroll",headers=leader,json=body).json()["members"][0]["alias"]=="PilotA"
    finally:
        for number in ids:
            assert c.delete("close/"+str(number), headers=auth(staff)).status_code == 200
    assert c.get("preview", headers=invite).status_code == 403


def test_groups(tmp_path, monkeypatch):
    monkeypatch.setenv("DB_PATH", str(tmp_path/"pilot.db"))
    monkeypatch.setenv("USE_FIXTURES", "true")
    monkeypatch.setenv("STAFF_TOKEN", "test-staff")
    with TestClient(app,base_url="http://testserver/api/campaigns/") as c:
        exercise(c, "test-staff")
