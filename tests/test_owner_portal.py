from fastapi.testclient import TestClient
from backend.main import app


def verify(c, staff):
    headers={"Authorization":"Bearer "+staff}
    assert c.post("join",json={}).status_code==404
    assert c.get("me").status_code==404
    assert c.get("plans").status_code==401
    assert c.post(c.base_url.join("/api/v1/reports"),json={}).status_code==404
    group=c.post("create",headers=headers,json=dict(company="Demo",group="Owner test",season="Test",hotel="Test hotel",
        meeting="Test gate",bus="1",stop="Test stop",days=1)).json()
    try:
        leader={"Authorization":"Bearer "+group["leader"]}
        assert c.get("plans",headers=leader).status_code==200
        row=c.post("enroll",headers=leader,json={"alias":"Demo A","consent":True}).json()["members"][0]
        scan={"card":row["card"]}
        assert c.post("card",headers=leader,json=scan).json()["qr"]
        assert c.post("attend",headers=leader,json=scan).json()["members"][0]["present"]
    finally:
        assert c.delete("close/"+str(group["id"]),headers=headers).status_code==200


def test_portal(tmp_path,monkeypatch):
    monkeypatch.setenv("NIDAA_OWNER_ONLY","true")
    monkeypatch.setenv("DB_PATH",str(tmp_path/"portal.db"))
    monkeypatch.setenv("STAFF_TOKEN","test-staff")
    with TestClient(app,base_url="http://testserver/api/campaigns/") as c:
        verify(c,"test-staff")
