from fastapi.testclient import TestClient
from backend.main import app


def test_preview(tmp_path,monkeypatch):
    monkeypatch.setenv("DB_PATH",str(tmp_path/"demo.db"))
    monkeypatch.setenv("USE_FIXTURES","true")
    monkeypatch.setenv("NIDAA_MODE","production")
    with TestClient(app,base_url="http://testserver/api/campaigns/") as c:
        def auth(key):
            return {"Authorization":"Bearer "+key}
        def enter(role,browser="a"):
            return c.post("demo/"+role,headers=auth(browser*64),json={})
        assert enter("leader").status_code==404
        monkeypatch.setenv("NIDAA_MODE","demo")
        member=auth(enter("member").json()["session"])
        owner=auth(enter("leader").json()["session"])
        other=auth(enter("leader","b").json()["session"])
        trip=c.get("participant/trip",headers=member).json()
        group=c.get("roster",headers=owner).json()
        assert len(group["members"])==6 and trip["group"]["id"]==group["group"]["id"]
        q="?campaign="+str(group["group"]["id"])
        assert c.get("roster"+q,headers=other).status_code==403
        assert c.get("roster",headers=member).status_code==403
        assert c.get("list",headers=owner).status_code==403
        assert c.post("account/link",headers=owner,json={"code":"x"}).status_code==403
        assert c.post("attend"+q,headers=owner,json={"card":trip["card"]}).is_success
        assert c.get("participant/trip",headers=member).json()["present"]
        assert c.post("finish"+q,headers=owner,json={}).is_success
        fresh=auth(enter("leader").json()["session"])
        assert len(c.get("roster",headers=fresh).json()["members"])==6
