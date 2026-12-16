"""Campaign-scoped operations and private participant conversations."""
from base64 import b64encode
from io import BytesIO
import math
import time
from typing import Literal
from fastapi import Depends, HTTPException, UploadFile, Response
from PIL import Image, ImageOps
from pydantic import BaseModel, Field, ConfigDict
from . import business
from .analysis import validate_upload


def init(db):
    db.execute("""CREATE TABLE IF NOT EXISTS trip_settings(
        campaign INTEGER PRIMARY KEY REFERENCES campaigns(id) ON DELETE CASCADE,
        logo TEXT, lat REAL, lng REAL, radius INTEGER)""")
    db.execute("""CREATE TABLE IF NOT EXISTS vehicles(
        campaign INTEGER REFERENCES campaigns(id) ON DELETE CASCADE, bus TEXT, stop TEXT,
        departure TEXT, lat REAL, lng REAL, sent INTEGER, PRIMARY KEY(campaign,bus))""")
    db.execute("""CREATE TABLE IF NOT EXISTS allocation(
        card TEXT PRIMARY KEY REFERENCES members(card) ON DELETE CASCADE,
        supervisor TEXT, bus TEXT)""")
    db.execute("""CREATE TABLE IF NOT EXISTS feedback(
        card TEXT PRIMARY KEY REFERENCES members(card) ON DELETE CASCADE,
        stars INTEGER, note TEXT)""")
    db.execute("""CREATE TABLE IF NOT EXISTS thread(
        id INTEGER PRIMARY KEY AUTOINCREMENT, card TEXT REFERENCES members(card) ON DELETE CASCADE,
        kind TEXT, body TEXT, sent INTEGER, stage TEXT)""")
    db.execute("CREATE INDEX IF NOT EXISTS messages ON thread(card,id)")
    db.execute("UPDATE vehicles SET lat=NULL,lng=NULL,sent=NULL WHERE sent<=?",(int(time.time())-300,))


class Fields(BaseModel):
    model_config=ConfigDict(extra="forbid",str_strip_whitespace=True)


class Point(Fields):
    lat: float=Field(ge=-90,le=90)
    lng: float=Field(ge=-180,le=180)


class Zone(Point):
    radius: int=Field(ge=50,le=50000)


class Bus(Fields):
    bus: str=Field(min_length=1,max_length=40)


class Vehicle(Bus):
    stop: str=Field(min_length=3,max_length=180)
    departure: str=Field(pattern=r"^20\d\d-(0[1-9]|1[0-2])-([012]\d|3[01])T([01]\d|2[0-3]):[0-5]\d$")


class Beacon(Bus,Point):
    consent: Literal[True]


class Assignment(Fields):
    card: str
    supervisor: str=Field(max_length=60)
    bus: str=Field(max_length=40)


class Message(Fields):
    body: str=Field(min_length=1,max_length=500)


class Send(Message):
    kind: Literal["chat","report","sos"]


class Reply(Message):
    card: str


class Stage(Fields):
    id: int
    stage: Literal["working","resolved"]


class Rating(Fields):
    stars: int=Field(ge=1,le=5)
    note: str=Field(max_length=300)


def settings(db,n):
    row=db.execute("SELECT logo,lat,lng,radius FROM trip_settings WHERE campaign=?",(n,)).fetchone()
    return dict(logo=row[0] if row else None,zone=dict(lat=row[1],lng=row[2],radius=row[3]) if row and row[3] else None)


def buses(db,n):
    return [dict(bus=b,stop=s,departure=d,position=dict(lat=x,lng=y,sent=t) if t else None)
            for b,s,d,x,y,t in db.execute("SELECT bus,stop,departure,lat,lng,sent FROM vehicles WHERE campaign=? ORDER BY departure",(n,))]


def details(db,card):
    row=db.execute("""SELECT a.supervisor,a.bus,f.stars,f.note FROM members m
        LEFT JOIN allocation a USING(card) LEFT JOIN feedback f USING(card) WHERE m.card=?""",(card,)).fetchone()
    messages=[dict(id=i,kind=k,body=b,sent=t,stage=s) for i,k,b,t,s in db.execute(
        """SELECT id,kind,body,sent,stage FROM thread WHERE card=?
           AND (stage IN ('new','working') OR id IN (SELECT id FROM thread WHERE card=? ORDER BY id DESC LIMIT 60))
           ORDER BY id""",(card,card))]
    return dict(supervisor=row[0],bus=row[1],stars=row[2],note=row[3],messages=messages)


def outside(p,z):
    rad=math.radians
    a=math.sin(rad(p["lat"]-z["lat"])/2)**2+math.cos(rad(p["lat"]))*math.cos(rad(z["lat"]))*math.sin(rad(p["lng"]-z["lng"])/2)**2
    return 12742000*math.asin(min(1,math.sqrt(a)))>z["radius"]


def enrich(db,result):
    n=result["group"]["id"]
    result.update(settings(db,n),vehicles=buses(db,n))
    for m in result["members"]:
        m.update(details(db,m["card"]))
        if m.get("position") and result["zone"]:
            m["outside"]=outside(m["position"],result["zone"])


def attach(app,connection,token,owned,check):
    def owner(campaign:int,key=Depends(token),db=Depends(connection)):
        db.execute("BEGIN IMMEDIATE")
        owned(db,key,campaign)
        return db,key,campaign

    def member(key=Depends(token),db=Depends(connection)):
        card,n=business.participant(db,key)
        return db,card,n

    @app.post("/hub/zone")
    def zone(data:Zone,ctx=Depends(owner)):
        db,_,n=ctx
        with db:
            db.execute("""INSERT INTO trip_settings(campaign,lat,lng,radius) VALUES(?,?,?,?)
                ON CONFLICT(campaign) DO UPDATE SET lat=excluded.lat,lng=excluded.lng,radius=excluded.radius""",
                (n,data.lat,data.lng,data.radius))
        return {"ok":True}

    @app.post("/hub/clear-zone")
    def clear(ctx=Depends(owner)):
        db,_,n=ctx
        with db:
            db.execute("UPDATE trip_settings SET radius=NULL,lat=NULL,lng=NULL WHERE campaign=?",(n,))
        return {"ok":True}

    @app.post("/hub/logo")
    def logo(image:UploadFile,ctx=Depends(owner)):
        db,_,n=ctx
        with Image.open(BytesIO(validate_upload(image,True))) as im:
            im.thumbnail((180,100))
            out=BytesIO()
            im.convert("RGBA").save(out,format="PNG")
        with db:
            db.execute("""INSERT INTO trip_settings(campaign,logo) VALUES(?,?)
                ON CONFLICT(campaign) DO UPDATE SET logo=excluded.logo""",(n,b64encode(out.getvalue()).decode()))
        return {"ok":True}

    @app.post("/hub/vehicle")
    def vehicle(data:Vehicle,ctx=Depends(owner)):
        db,_,n=ctx
        with db:
            db.execute("""INSERT INTO vehicles(campaign,bus,stop,departure) VALUES(?,?,?,?)
                ON CONFLICT(campaign,bus) DO UPDATE SET stop=excluded.stop,departure=excluded.departure""",
                (n,data.bus,data.stop,data.departure))
        return {"ok":True}

    @app.post("/hub/remove")
    def remove(data:Bus,ctx=Depends(owner)):
        db,_,n=ctx
        with db:
            db.execute("UPDATE allocation SET bus=NULL WHERE bus=? AND card IN (SELECT card FROM members WHERE campaign=?)",(data.bus,n))
            db.execute("DELETE FROM vehicles WHERE campaign=? AND bus=?",(n,data.bus))
        return {"ok":True}

    @app.post("/hub/beacon")
    def beacon(data:Beacon,ctx=Depends(owner)):
        db,_,n=ctx
        with db:
            if not db.execute("UPDATE vehicles SET lat=?,lng=?,sent=? WHERE campaign=? AND bus=?",
                              (data.lat,data.lng,int(time.time()),n,data.bus)).rowcount:
                raise HTTPException(404)
        return {"ok":True}

    @app.post("/hub/park")
    def park(data:Bus,ctx=Depends(owner)):
        db,_,n=ctx
        with db:
            db.execute("UPDATE vehicles SET lat=NULL,lng=NULL,sent=NULL WHERE campaign=? AND bus=?",(n,data.bus))
        return {"ok":True}

    @app.post("/hub/assign")
    def assign(data:Assignment,ctx=Depends(owner)):
        db,key,n=ctx
        with db:
            check(db,key,n,data.card)
            if data.bus and not db.execute("SELECT 1 FROM vehicles WHERE campaign=? AND bus=?",(n,data.bus)).fetchone():
                raise HTTPException(404)
            db.execute("INSERT OR REPLACE INTO allocation VALUES(?,?,?)",(data.card,data.supervisor,data.bus))
        return {"ok":True}

    @app.post("/participant/send")
    def send(data:Send,ctx=Depends(member)):
        db,card,_=ctx
        with db:
            db.execute("INSERT INTO thread(card,kind,body,sent,stage) VALUES(?,?,?,?,?)",
                       (card,data.kind,data.body,int(time.time()),None if data.kind=="chat" else "new"))
        return {"ok":True}

    @app.post("/hub/reply")
    def reply(data:Reply,ctx=Depends(owner)):
        db,key,n=ctx
        with db:
            check(db,key,n,data.card)
            db.execute("INSERT INTO thread(card,kind,body,sent) VALUES(?,'owner',?,?)",(data.card,data.body,int(time.time())))
        return {"ok":True}

    @app.post("/hub/stage")
    def stage(data:Stage,ctx=Depends(owner)):
        db,_,n=ctx
        with db:
            if not db.execute("""UPDATE thread SET stage=? WHERE id=? AND kind IN ('sos','report')
                AND card IN (SELECT card FROM members WHERE campaign=?)""",(data.stage,data.id,n)).rowcount:
                raise HTTPException(404)
        return {"ok":True}

    @app.post("/participant/rate")
    def rate(data:Rating,ctx=Depends(member)):
        db,card,_=ctx
        with db:
            db.execute("INSERT OR REPLACE INTO feedback VALUES(?,?,?)",(card,data.stars,data.note))
        return {"ok":True}

    @app.post("/participant/identify")
    def identify(image:UploadFile,ctx=Depends(member)):
        from .landmark_match import recognize
        return recognize(validate_upload(image,True))

    @app.get("/hub/excel")
    def excel(ctx=Depends(owner)):
        from .workbook import workbook
        db,key,n=ctx
        group=owned(db,key,n)
        rows=[["الحملة",group["group"],group["season"]],["العضو","المشرف","الحافلة","الحضور","الحالة","التقييم","بلاغات مفتوحة"]]
        for card,alias,present,status in db.execute("SELECT card,alias,present,status FROM members WHERE campaign=?",(n,)):
            d=details(db,card)
            rows.append([alias,d["supervisor"],d["bus"] or group["bus"],"حاضر" if present else "غائب",status,
                         d["stars"],sum(m["stage"] in ("new","working") for m in d["messages"])])
        return Response(workbook(rows),media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
