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
from . import business
from pydantic import BaseModel, ConfigDict, Field


class Input(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


PLANS = [(50, 250, "بداية", "Starter"), (150, 600, "نمو", "Growth"),
         (500, 1500, "احتراف", "Pro"), (1000, 2500, "مؤسسات", "Enterprise")]
PERIODS = {"regular": (0, "الموسم العادي", "Regular"),
           "ramadan": (20, "رمضان", "Ramadan"), "hajj": (30, "الحج", "Hajj")}


def catalog():
    return {key: {"ar": ar, "en": en, "percent": percent,
                  "plans": [dict(limit=limit, base=base, ar=name, en=english,
                                 total=base * (100 + percent) // 100)
                            for limit, base, name, english in PLANS]}
            for key, (percent, ar, en) in PERIODS.items()}


class Campaign(Input):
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
    kind: Literal["bus", "meeting", "hotel"]
    minutes: int = Field(ge=0, le=180)


class Attendance(Input):
    card: str = Field(pattern="^[0-9A-F]{10}$")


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
            db.execute("DELETE FROM campaigns WHERE expires<=?", (int(time.time()),))
        return db

    business.attach(app, connection, token)

    @app.get("/plans")
    def plans(key=Depends(token),db=Depends(connection)):
        if not is_staff(key) and not business.owner(db,key):
            lookup(db,"leader",key)
        return catalog()

    def describe(row):
        info = Campaign.model_validate_json(row[1])
        plan = next(p for p in catalog()[info.period]["plans"] if p["limit"] >= info.expected)
        return dict(id=row[0], **info.model_dump(), plan=plan, expires=row[2],
                    notice=Notice.model_validate_json(row[3]).model_dump() if row[3] else None,
                    sent=row[4], round=row[5])

    def lookup(db, role, key):
        assert role in ("invite", "leader")
        account = business.owner(db,key) if role == "leader" else None
        field, value = ("id",account[1]) if account else (role,digest(key))
        row = db.execute(f"SELECT id,info,expires,notice,sent,round FROM campaigns WHERE {field}=? AND expires>?",
                         (value, int(time.time()))).fetchone()
        if not row:
            raise HTTPException(403)
        return describe(row)

    @app.post("/create", dependencies=[Depends(staff)], status_code=201)
    def create(info: Campaign, db=Depends(connection)):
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

    @app.post("/join", status_code=201)
    def join(data: Join, key=Depends(token), db=Depends(connection)):
        member = secrets.token_urlsafe(24)
        with db:
            db.execute("BEGIN IMMEDIATE")
            group = lookup(db, "invite", key)
            number = group["id"]
            if db.execute("SELECT COUNT(*) FROM members WHERE campaign=?", (number,)).fetchone()[0] >= group["plan"]["limit"]:
                raise HTTPException(409, "GROUP_FULL")
            cur = db.execute("INSERT OR IGNORE INTO members VALUES (?,?,?,?,?,?,NULL)",
                             (number, digest(member.encode()), data.alias, "joined", int(time.time()), secrets.token_hex(5).upper()))
            if not cur.rowcount:
                raise HTTPException(409)
        return {"member": member}

    @app.get("/roster")
    def roster(key=Depends(token), db=Depends(connection)):
        account = business.owner(db,key)
        if account and account[1] is None:
            return dict(username=account[0],group=None,members=[])
        group = lookup(db, "leader", key)
        rows = db.execute("SELECT alias,status,updated,present FROM members WHERE campaign=? ORDER BY updated DESC",
                          (group["id"],))
        return dict(username=account[0] if account else None,group=group, members=[dict(alias=a, status=s, updated=u, present=p) for a, s, u, p in rows])

    @app.post("/announce")
    def announce(data: Notice, key=Depends(token), db=Depends(connection)):
        with db:
            db.execute("BEGIN IMMEDIATE")
            number = lookup(db, "leader", key)["id"]
            db.execute("UPDATE campaigns SET notice=?, sent=? WHERE id=?",
                       (data.model_dump_json(), int(time.time()), number))
        return roster(key, db)

    @app.post("/round")
    def reset(key=Depends(token), db=Depends(connection)):
        with db:
            db.execute("BEGIN IMMEDIATE")
            number = lookup(db, "leader", key)["id"]
            db.execute("UPDATE campaigns SET round=round+1,notice=NULL,sent=NULL WHERE id=?", (number,))
            db.execute("UPDATE members SET present=NULL WHERE campaign=?", (number,))
        return roster(key, db)

    @app.post("/attend")
    def attend(data: Attendance, key=Depends(token), db=Depends(connection)):
        with db:
            db.execute("BEGIN IMMEDIATE")
            number = lookup(db, "leader", key)["id"]
            cur = db.execute("UPDATE members SET present=COALESCE(present,?) WHERE campaign=? AND card=?",
                             (int(time.time()), number, data.card))
            if not cur.rowcount:
                raise HTTPException(404)
        return roster(key, db)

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

    return app
