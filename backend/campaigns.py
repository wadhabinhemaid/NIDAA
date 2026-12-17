"""Seasonal pilot. Only pseudonyms and explicit check-ins, never GPS history."""
from hashlib import sha256
from io import BytesIO
from base64 import b64encode
import qrcode
from typing import Literal
import secrets
import time

from fastapi import Depends, FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from . import business, trip_hub, trip_preview
from pydantic import BaseModel, ConfigDict, Field


class Input(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


PLANS = [(50, 250, "ستاندرد 50", "Standard 50"), (150, 600, "ستاندرد 150", "Standard 150"),
         (500, 1500, "بريميوم", "Premium"), (1000, 2500, "إيليت", "Elite")]
PERIODS = {"regular": (0, "الموسم العادي", "Regular"),
           "ramadan": (20, "رمضان", "Ramadan"), "hajj": (30, "الحج", "Hajj")}


def catalog():
    return {key: {"ar": ar, "en": en, "percent": percent,
                  "plans": [dict(limit=limit, base=base, ar=name, en=english,
                                 total=base * (100 + percent) // 100)
                            for limit, base, name, english in PLANS]}
            for key, (percent, ar, en) in PERIODS.items()}


class Campaign(Input):
    capacity: Literal[0,150,500,1000] = 0
    expected: int = Field(default=500, ge=1, le=1000)
    period: Literal["regular", "ramadan", "hajj"] = "regular"
    company: str = Field(min_length=2, max_length=90)
    group: str = Field(min_length=1, max_length=80)
    season: str = Field(min_length=1, max_length=50)
    hotel: str = Field(min_length=3, max_length=180)
    meeting: str = Field(min_length=3, max_length=180)
    bus: str = Field(min_length=1, max_length=40)
    stop: str = Field(min_length=3, max_length=180)
    days: int = Field(ge=1, le=365)


class Join(Input):
    alias: str = Field(min_length=1, max_length=40)
    consent: Literal[True]


class CheckIn(Input):
    status: Literal["together", "returning", "hotel", "separated"]


class Notice(Input):
    message: str = Field(default="",max_length=400)
    language: str = Field(default="",max_length=16)
    kind: Literal["bus", "meeting", "hotel"]
    minutes: int = Field(ge=0, le=180)


class Attendance(Input):
    card: str = Field(pattern="^[0-9A-F]{10}$")


class Profile(Attendance):
    phone: str = Field(default="", max_length=32)
    room: str = Field(default="", max_length=30)
    health: str = Field(default="", max_length=300)
    hotel: str = Field(default="", max_length=180)
    consent: bool


class Position(Input):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    consent: Literal[True]


class Agenda(Input):
    text: str = Field(max_length=3000)


class Upgrade(Input):
    limit: Literal[150,500,1000]


def archive(db, now):
    db.execute("""INSERT OR IGNORE INTO history
        SELECT o.name,c.id,c.info,c.expires,count(m.card),count(m.present)
        FROM campaigns c JOIN owned o ON c.id=o.campaign LEFT JOIN members m ON m.campaign=c.id
        WHERE c.expires<=? GROUP BY c.id""",(now,))
    db.execute("DELETE FROM campaigns WHERE expires<=?",(now,))
    db.execute("DELETE FROM positions WHERE expires<=?",(now,))


def digest(value):
    return sha256(value).digest()


def service(database, staff, token, is_staff):
    app = FastAPI(title="NIDAA seasonal groups", docs_url=None, redoc_url=None, openapi_url=None)
    @app.exception_handler(RequestValidationError)
    async def invalid(request, exc):
        return JSONResponse({"detail":"Invalid fields"}, status_code=422)

    def connection(db=Depends(database)):
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("""CREATE TABLE IF NOT EXISTS campaigns (
            id INTEGER PRIMARY KEY AUTOINCREMENT, info TEXT, expires INTEGER,
            invite BLOB UNIQUE, leader BLOB UNIQUE, notice TEXT, sent INTEGER, round INTEGER DEFAULT 0)""")
        db.execute("""CREATE TABLE IF NOT EXISTS members (
            campaign INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
            member BLOB PRIMARY KEY, alias TEXT, status TEXT, updated INTEGER,
            card TEXT UNIQUE, present INTEGER, UNIQUE(campaign,alias))""")
        business.init(db)
        with db:
            db.execute("""CREATE TABLE IF NOT EXISTS history(name TEXT REFERENCES owners(name) ON DELETE CASCADE,
                campaign INTEGER PRIMARY KEY,info TEXT,end INTEGER,total INTEGER,present INTEGER)""")
            db.execute("""CREATE TABLE IF NOT EXISTS profiles(card TEXT PRIMARY KEY REFERENCES members(card) ON DELETE CASCADE,info TEXT)""")
            db.execute("""CREATE TABLE IF NOT EXISTS positions(card TEXT PRIMARY KEY REFERENCES members(card) ON DELETE CASCADE,
                expires INTEGER,lat REAL,lng REAL,updated INTEGER)""")
            db.execute("""CREATE TABLE IF NOT EXISTS agendas(
                campaign INTEGER PRIMARY KEY REFERENCES campaigns(id) ON DELETE CASCADE, text TEXT)""")
            trip_hub.init(db)
            archive(db,int(time.time()))
        return db

    throttle=business.attach(app, connection, token)
    trip_preview.attach(app,connection,token,Campaign,throttle)

    @app.get("/plans")
    def plans(key=Depends(token),db=Depends(connection)):
        if not is_staff(key) and not business.owner(db,key):
            lookup(db,"leader",key)
        return catalog()

    def describe(row):
        info = Campaign.model_validate_json(row[1])
        plan = next(p for p in catalog()[info.period]["plans"] if p["limit"] >= max(info.expected,info.capacity))
        return dict(id=row[0], **info.model_dump(), plan=plan, expires=row[2],
                    notice=Notice.model_validate_json(row[3]).model_dump(exclude_defaults=True) if row[3] else None,
                    sent=row[4], round=row[5])

    def lookup(db, role, key, campaign=None):
        assert role in ("invite", "leader")
        account = business.owner(db,key) if role == "leader" else None
        field, value = ("id",account[1]) if account else (role,digest(key))
        if campaign is not None:
            if not account or not db.execute("SELECT 1 FROM owned WHERE name=? AND campaign=?",(account[0],campaign)).fetchone():
                raise HTTPException(403)
            value=campaign
        row = db.execute(f"SELECT id,info,expires,notice,sent,round FROM campaigns WHERE {field}=? AND expires>?",
                         (value, int(time.time()))).fetchone()
        if not row:
            raise HTTPException(403)
        if not account and db.execute("SELECT 1 FROM owned WHERE campaign=?",(row[0],)).fetchone():
            raise HTTPException(403)
        return describe(row)

    @app.post("/create", dependencies=[Depends(staff)], status_code=201)
    def create(info: Campaign, db=Depends(connection)):
        if info.capacity:
            raise HTTPException(422)
        invite, leader = secrets.token_urlsafe(12), secrets.token_urlsafe(20)
        expires = int(time.time()) + info.days * 86400
        with db:
            cur = db.execute("INSERT INTO campaigns(info,expires,invite,leader) VALUES (?,?,?,?)",
                             (info.model_dump_json(), expires, digest(invite.encode()), digest(leader.encode())))
        return dict(id=cur.lastrowid, invite=invite, leader=leader, expires=expires)

    @app.get("/list", dependencies=[Depends(staff)])
    def campaigns(db=Depends(connection)):
        return [describe(row) for row in db.execute("SELECT id,info,expires,notice,sent,round FROM campaigns ORDER BY id DESC")]

    @app.delete("/close/{number}", dependencies=[Depends(staff)])
    def close(number: int, db=Depends(connection)):
        with db:
            db.execute("DELETE FROM campaigns WHERE id=?", (number,))
        return {"ok": True}

    @app.get("/preview")
    def preview(key=Depends(token), db=Depends(connection)):
        group = lookup(db, "invite", key)
        group.pop("plan")
        return group

    def add(data, key, db, role, campaign=None):
        member = secrets.token_urlsafe(24)
        with db:
            db.execute("BEGIN IMMEDIATE")
            group = lookup(db, role, key,campaign)
            number = group["id"]
            if db.execute("SELECT COUNT(*) FROM members WHERE campaign=?", (number,)).fetchone()[0] >= group["plan"]["limit"]:
                raise HTTPException(409, "GROUP_FULL")
            cur = db.execute("INSERT OR IGNORE INTO members VALUES (?,?,?,?,?,?,NULL)",
                             (number, digest(member.encode()), data.alias, "joined", int(time.time()), secrets.token_hex(5).upper()))
            if not cur.rowcount:
                raise HTTPException(409)
        return {"member": member}

    @app.post("/join", status_code=201)
    def join(data: Join, key=Depends(token), db=Depends(connection)):
        return add(data,key,db,"invite")

    @app.post("/enroll", status_code=201)
    def enroll(data: Join, key=Depends(token), db=Depends(connection),campaign:int|None=None):
        add(data,key,db,"leader",campaign)
        return roster(key,db,campaign)

    @app.post("/card")
    def card_image(data: Attendance, key=Depends(token), db=Depends(connection),campaign:int|None=None):
        number=lookup(db,"leader",key,campaign)["id"]
        if not db.execute("SELECT 1 FROM members WHERE campaign=? AND card=?", (number,data.card)).fetchone():
            raise HTTPException(404)
        image=BytesIO()
        qrcode.make(data.card).save(image,format="PNG")
        return {"qr":b64encode(image.getvalue()).decode()}

    @app.get("/roster")
    def roster(key=Depends(token), db=Depends(connection),campaign:int|None=None):
        account = business.owner(db,key)
        result=dict(username=("رفقة طيبة" if account[0].startswith("#demo-") else account[0]) if account else None,group=None,members=[],current=[],past=[])
        if account:
            for row in db.execute("""SELECT id,info,expires,notice,sent,round FROM campaigns
                    JOIN owned ON campaign=id WHERE name=? ORDER BY id DESC""",(account[0],)):
                result["current"].append(describe(row))
            for number,info,end,total,present in db.execute(
                    "SELECT campaign,info,end,total,present FROM history WHERE name=? ORDER BY end DESC",(account[0],)):
                old=describe((number,info,end,None,None,0))
                result["past"].append(dict(old,total=total,present=present))
            if campaign is None and not account[1]:
                if not result["current"]:
                    return result
                campaign=result["current"][0]["id"]
        group=lookup(db,"leader",key,campaign)
        result["group"]=group
        result["upgrades"]=[p for p in catalog()[group["period"]]["plans"] if p["limit"]>group["plan"]["limit"]]
        result["agenda"]= agenda_text(db,group["id"])
        rows=db.execute("""SELECT alias,status,m.updated,present,m.card,p.info,l.lat,l.lng,l.updated,participants.name
            FROM members m LEFT JOIN profiles p ON m.card=p.card LEFT JOIN positions l ON m.card=l.card
            LEFT JOIN participants ON participants.card=m.card WHERE campaign=? ORDER BY alias""",(group["id"],))
        for alias,status,updated,present,card,info,lat,lng,sent,name in rows:
            member=dict(activated=bool(name),alias=alias,status=status,updated=updated,present=present,card=card)
            if account and info:
                member["profile"]=Profile.model_validate_json(info).model_dump()
            if account and sent:
                member["position"]=dict(lat=lat,lng=lng,sent=sent)
            result["members"].append(member)
        if account:
            trip_hub.enrich(db,result)
        return result

    def owned_group(db,key,campaign):
        if not business.owner(db,key):
            raise HTTPException(403)
        return lookup(db,"leader",key,campaign)

    @app.post("/finish")
    def finish(campaign:int,key=Depends(token),db=Depends(connection)):
        with db:
            db.execute("BEGIN IMMEDIATE")
            owned_group(db,key,campaign)
            now=int(time.time())
            db.execute("UPDATE campaigns SET expires=? WHERE id=?",(now,campaign))
            archive(db,now)
        return roster(key,db)

    @app.post("/upgrade")
    def upgrade(data:Upgrade,campaign:int,key=Depends(token),db=Depends(connection)):
        with db:
            db.execute("BEGIN IMMEDIATE")
            group=owned_group(db,key,campaign)
            if data.limit<=group["plan"]["limit"]:
                raise HTTPException(409)
            db.execute("UPDATE campaigns SET info=json_set(info,'$.capacity',?) WHERE id=?",(data.limit,campaign))
        return roster(key,db,campaign)

    def check_card(db,key,campaign,card):
        owned_group(db,key,campaign)
        if not db.execute("SELECT 1 FROM members WHERE campaign=? AND card=?",(campaign,card)).fetchone():
            raise HTTPException(404)

    @app.post("/profile")
    def profile(data:Profile,campaign:int,key=Depends(token),db=Depends(connection)):
        with db:
            db.execute("BEGIN IMMEDIATE")
            check_card(db,key,campaign,data.card)
            db.execute("DELETE FROM profiles WHERE card=?",(data.card,))
            if data.consent:
                db.execute("INSERT INTO profiles VALUES(?,?)",(data.card,data.model_dump_json()))
        return roster(key,db,campaign)

    def agenda_text(db,campaign):
        row=db.execute("SELECT text FROM agendas WHERE campaign=?",(campaign,)).fetchone()
        return row[0] if row else ""

    @app.post("/agenda")
    def agenda(data:Agenda,campaign:int,key=Depends(token),db=Depends(connection)):
        with db:
            db.execute("BEGIN IMMEDIATE")
            owned_group(db,key,campaign)
            db.execute("INSERT OR REPLACE INTO agendas VALUES(?,?)",(campaign,data.text))
        return roster(key,db,campaign)

    @app.post("/activation")
    def activation(data:Attendance,campaign:int,key=Depends(token),db=Depends(connection)):
        code=secrets.token_urlsafe(16)
        with db:
            db.execute("BEGIN IMMEDIATE")
            check_card(db,key,campaign,data.card)
            if db.execute("SELECT 1 FROM participants WHERE card=?",(data.card,)).fetchone():
                raise HTTPException(409)
            db.execute("INSERT OR REPLACE INTO activation VALUES(?,?,?)",
                       (data.card,digest(code.encode()),int(time.time())+86400))
        return {"code":code}

    @app.get("/participant/trip")
    def trip(key=Depends(token),db=Depends(connection)):
        card,number=business.participant(db,key)
        row=db.execute("""SELECT c.id,c.info,c.expires,c.notice,c.sent,c.round,m.alias,m.status,m.present,p.info,l.updated
            FROM campaigns c JOIN members m ON c.id=m.campaign LEFT JOIN profiles p ON p.card=m.card
            LEFT JOIN positions l ON l.card=m.card WHERE m.card=?""",(card,)).fetchone()
        group=describe(row)
        group.pop("plan")
        group.pop("capacity")
        image=BytesIO()
        qrcode.make(card).save(image,format="PNG")
        extra=trip_hub.details(db,card)
        vehicles=[v for v in trip_hub.buses(db,number) if v["bus"]==(extra["bus"] or group["bus"])]
        if vehicles:
            group.update(bus=vehicles[0]["bus"],stop=vehicles[0]["stop"])
        return dict(**extra,**trip_hub.settings(db,number),vehicles=vehicles,group=group,agenda=agenda_text(db,number),alias=row[6],status=row[7],present=row[8],
                    profile=Profile.model_validate_json(row[9]).model_dump() if row[9] else {},
                    shared=row[10],card=card,qr=b64encode(image.getvalue()).decode())

    @app.post("/participant/status")
    def status(data:CheckIn,key=Depends(token),db=Depends(connection)):
        card,_=business.participant(db,key)
        with db:
            db.execute("UPDATE members SET status=?,updated=? WHERE card=?",(data.status,int(time.time()),card))
        return trip(key,db)

    @app.post("/participant/position")
    def position(data:Position,key=Depends(token),db=Depends(connection)):
        now=int(time.time())
        card,_=business.participant(db,key)
        with db:
            db.execute("""INSERT OR REPLACE INTO positions(card,lat,lng,updated,expires) VALUES(?,?,?,?,?)""",
                       (card,data.lat,data.lng,now,now+3600))
        return trip(key,db)

    @app.post("/participant/stop")
    def stop(key=Depends(token),db=Depends(connection)):
        card,_=business.participant(db,key)
        with db:
            db.execute("DELETE FROM positions WHERE card=?",(card,))
        return trip(key,db)

    @app.post("/forget")
    def forget(data:Attendance,campaign:int,key=Depends(token),db=Depends(connection)):
        with db:
            db.execute("BEGIN IMMEDIATE")
            check_card(db,key,campaign,data.card)
            db.execute("DELETE FROM positions WHERE card=?",(data.card,))
        return roster(key,db,campaign)

    @app.post("/announce")
    def announce(data: Notice, key=Depends(token), db=Depends(connection),campaign:int|None=None):
        with db:
            db.execute("BEGIN IMMEDIATE")
            number = lookup(db, "leader", key,campaign)["id"]
            db.execute("UPDATE campaigns SET notice=?, sent=? WHERE id=?",
                       (data.model_dump_json(), int(time.time()), number))
        return roster(key,db,campaign)

    @app.post("/round")
    def reset(key=Depends(token), db=Depends(connection),campaign:int|None=None):
        with db:
            db.execute("BEGIN IMMEDIATE")
            number = lookup(db, "leader", key,campaign)["id"]
            db.execute("UPDATE campaigns SET round=round+1,notice=NULL,sent=NULL WHERE id=?", (number,))
            db.execute("UPDATE members SET present=NULL WHERE campaign=?", (number,))
        return roster(key,db,campaign)

    @app.post("/attend")
    def attend(data: Attendance, key=Depends(token), db=Depends(connection),campaign:int|None=None):
        with db:
            db.execute("BEGIN IMMEDIATE")
            number = lookup(db, "leader", key,campaign)["id"]
            cur = db.execute("UPDATE members SET present=COALESCE(present,?) WHERE campaign=? AND card=?",
                             (int(time.time()), number, data.card))
            if not cur.rowcount:
                raise HTTPException(404)
        return roster(key,db,campaign)

    @app.get("/me")
    def me(key=Depends(token), db=Depends(connection)):
        row = db.execute("""SELECT c.id,c.info,c.expires,c.notice,c.sent,c.round,m.alias,m.status,m.updated,m.card,m.present
            FROM campaigns c JOIN members m ON c.id=m.campaign WHERE m.member=? AND c.expires>?""",
                         (digest(key), int(time.time()))).fetchone()
        if not row:
            raise HTTPException(403)
        image = BytesIO()
        qrcode.make(row[9]).save(image, format="PNG")
        group = describe(row)
        group.pop("plan")
        return dict(group=group, alias=row[6], status=row[7], updated=row[8], card=row[9],
                    qr=b64encode(image.getvalue()).decode(), present=row[10])

    @app.post("/check")
    def check(data: CheckIn, key=Depends(token), db=Depends(connection)):
        with db:
            cur = db.execute("UPDATE members SET status=?,updated=? WHERE member=?",
                             (data.status, int(time.time()), digest(key)))
            if not cur.rowcount:
                raise HTTPException(403)
        return me(key, db)

    @app.delete("/leave")
    def leave(key=Depends(token), db=Depends(connection)):
        with db:
            db.execute("DELETE FROM members WHERE member=?", (digest(key),))
        return {"ok": True}

    trip_hub.attach(app,connection,token,owned_group,check_card)
    return app
