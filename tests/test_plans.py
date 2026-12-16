from fastapi.testclient import TestClient
from backend.main import app


def test_pricing_and_seat_limits(tmp_path, monkeypatch):
    monkeypatch.setenv("DB_PATH",str(tmp_path/"plans.db"))
    monkeypatch.setenv("STAFF_TOKEN","test-staff")
    with TestClient(app,base_url="http://testserver/api/campaigns/") as c:
        verify_plans(c,"test-staff",True)


def verify_plans(c, staff, fill=False):
    headers={"Authorization":"Bearer "+staff}
    data=dict(company="Test Pilot",group="Sample",season="Trial",hotel="Test hotel",meeting="Test gate",
              bus="T7",stop="Test stop",days=1)
    assert c.get("plans").status_code==401
    catalog=c.get("plans",headers=headers).json()
    for period,totals in [("regular",[250,600,1500,2500]),("ramadan",[300,720,1800,3000]),("hajj",[325,780,1950,3250])]:
        assert [p["total"] for p in catalog[period]["plans"]]==totals
    for bad in [dict(expected=0),dict(expected=1001),dict(period="fake"),dict(expected=1,total=0)]:
        assert c.post("create",headers=headers,json={**data,**bad}).status_code==422
    for n,limit in ([(1,50),(50,50),(51,150),(150,150),(151,500),(500,500),(501,1000),(1000,1000)] if fill else [(151,500)]):
        group=c.post("create",headers=headers,json=dict(data,expected=n,period="ramadan")).json()
        try:
            leader={"Authorization":"Bearer "+group["leader"]}
            active=c.get("roster",headers=leader).json()["group"]
            assert active["plan"]["limit"]==limit
            assert active["plan"]["total"]=={50:300,150:720,500:1800,1000:3000}[limit]
            if fill and n==50:
                invite={"Authorization":"Bearer "+group["invite"]}
                for i in range(51):
                    r=c.post("join",headers=invite,json=dict(alias=str(i),consent=True))
                    assert r.status_code==(201 if i<50 else 409)
                assert r.json()["detail"]=="GROUP_FULL"
                assert len(c.get("roster",headers=leader).json()["members"])==50
        finally:
            assert c.delete("close/"+str(group["id"]),headers=headers).status_code==200
