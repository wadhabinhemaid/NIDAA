import secrets
from fastapi.testclient import TestClient
from backend.main import app


def exercise(c):
    credentials = dict(username="pilot_"+secrets.token_hex(6),password=secrets.token_urlsafe(20))
    assert c.get("plans").status_code == 401
    created = c.post("account/register",json=credentials)
    assert created.status_code == 201
    auth={"Authorization":"Bearer "+created.json()["session"]}
    try:
        assert c.get("plans",headers=auth).status_code == 200
        assert c.get("roster",headers=auth).json()["group"] is None
        assert c.get("list",headers=auth).status_code == 403
        assert c.post("account/register",json=credentials).status_code == 409
        logged = c.post("account/login",json=credentials)
        assert logged.status_code == 200
        new={"Authorization":"Bearer "+logged.json()["session"]}
        assert c.post("account/logout",headers=new,json={}).status_code == 200
        assert c.get("plans",headers=new).status_code == 403
    finally:
        assert c.delete("account",headers=auth).status_code == 200
    assert c.get("plans",headers=auth).status_code==403


def test_account(tmp_path,monkeypatch):
    monkeypatch.setenv("DB_PATH",str(tmp_path/"owner.db"))
    monkeypatch.setenv("STAFF_TOKEN","staff-test")
    with TestClient(app,base_url="http://testserver/api/campaigns/") as c:
        exercise(c)
        info=dict(company="Test",group="A",season="Demo",hotel="My hotel",meeting="Test gate",
                  bus="B7",stop="Test stop",days=2)
        group=c.post("create",json=info,headers={"Authorization":"Bearer staff-test"}).json()
        def auth(key):
            return {"Authorization":"Bearer "+key}
        assert c.get("plans",headers=auth(group["invite"])).status_code==403
        assert "plan" not in c.get("preview",headers=auth(group["invite"])).json()
        assert c.get("plans",headers=auth(group["leader"])).status_code==200
        cred=dict(username="تجربة",password=secrets.token_urlsafe(24))
        user=auth(c.post("account/register",json=cred).json()["session"])
        assert c.post("account/link",headers=user,json={"code":group["invite"]}).status_code==403
        assert c.post("account/link",headers=user,json={"code":group["leader"]}).status_code==200
        again=auth(c.post("account/login",json=cred).json()["session"])
        assert c.get("roster",headers=again).json()["group"]["id"]==group["id"]
        assert c.delete("account",headers=user).status_code==200
        assert c.get("roster",headers=again).status_code==403
