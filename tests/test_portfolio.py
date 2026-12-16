from fastapi.testclient import TestClient
from backend.main import app
import secrets


def verify(c,staff):
    def auth(value):
        return {"Authorization":"Bearer "+value}
    def register():
        credentials=dict(username="pilot_"+secrets.token_hex(6),password=secrets.token_urlsafe(20))
        return auth(c.post("account/register",json=credentials).raise_for_status().json()["session"])
    user=register()
    other=register()
    ids=[]
    try:
        for name in ("A","B"):
            data=dict(company="Test",group=name,expected=40,season="Trial",hotel="Test hotel",
                      meeting="Test gate",bus="B1",stop="Test stop",days=1)
            group=c.post("create",headers=auth(staff),json=data).raise_for_status().json()
            ids.append(group["id"])
            link=dict(code=group["leader"])
            assert c.post("account/link",headers=user,json=link).status_code==200
            assert c.post("account/link",headers=other,json=link).status_code==409
        q="?campaign="+str(ids[0])
        def post(path,**body):
            return c.post(path+q,headers=user,json=body).raise_for_status().json()
        assert c.get("roster",headers=auth(group["leader"])).status_code==403
        assert c.get("roster"+q,headers=other).status_code==403
        assert len(post("upgrade",limit=500)["current"])==2
        assert post("upgrade",limit=1000)["group"]["plan"]["en"]=="Elite"
        card=post("enroll",alias="Pilot",consent=True)["members"][0]["card"]
        assert post("profile",card=card,health="Example",hotel="Test",consent=True)["members"][0]["profile"]["health"]=="Example"
        assert not c.get("roster",headers=user).json()["members"]
        post("agenda",text="09:00 gate")
        credentials=dict(username="m"+secrets.token_hex(5),password=secrets.token_urlsafe(18),
                         invitation=post("activation",card=card)["code"])
        assert c.post("participant/register",json=credentials).status_code==201
        assert c.post("participant/register",json=credentials).status_code==403
        credentials.pop("invitation")
        access=auth(c.post("participant/login",json=credentials).raise_for_status().json()["session"])
        assert c.get("roster",headers=access).status_code==403
        assert c.get("plans",headers=access).status_code==403
        trip=c.get("participant/trip",headers=access).json()
        assert trip["profile"]["hotel"]=="Test" and trip["agenda"]=="09:00 gate"
        pos=dict(lat=24.4,lng=39.6)
        assert c.post("participant/position",headers=access,json=dict(pos,consent=False)).status_code==422
        assert c.post("participant/position",headers=access,json=dict(pos,consent=True)).status_code==200
        assert post("attend",card=card)["members"][0]["position"]["lat"]==24.4
        assert c.get("participant/trip",headers=access).json()["present"]
        assert c.post("participant/status",headers=access,json={"status":"hotel"}).json()["status"]=="hotel"
        assert not c.post("participant/stop",headers=access,json={}).json()["shared"]
        assert "position" not in post("forget",card=card)["members"][0]
        assert "profile" not in post("profile",card=card,consent=False)["members"][0]
        result=post("finish")
        assert c.get("participant/trip",headers=access).status_code==403
        assert result["past"][0]["present"]==1 and len(result["current"])==1
        assert c.get("roster"+q,headers=user).status_code==403
    finally:
        for number in ids:
            c.delete("close/"+str(number),headers=auth(staff)).raise_for_status()
        for h in (user,other):
            c.delete("account",headers=h).raise_for_status()


def test_portfolio(tmp_path,monkeypatch):
    monkeypatch.setenv("DB_PATH",str(tmp_path/"test.db"))
    monkeypatch.setenv("STAFF_TOKEN","test-staff")
    monkeypatch.setenv("NIDAA_OWNER_ONLY","true")
    with TestClient(app,base_url="http://testserver/api/campaigns/") as c:
        verify(c,"test-staff")
