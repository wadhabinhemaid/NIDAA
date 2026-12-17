"""Private browser sandboxes for the public demo only."""
from datetime import datetime, timezone, timedelta
from hashlib import sha256
import json
import os
import re
import secrets
import time
from typing import Literal
from fastapi import Depends, HTTPException, Request
from .analysis import fixtures


def seed(db, owner, member, now, campaign_model):
    def at(minutes):
        return datetime.fromtimestamp(now+minutes*60,timezone(timedelta(hours=3))).strftime("%Y-%m-%dT%H:%M")

    hotel="فندق دار الإيمان إنتركونتيننتال، المدينة المنورة"
    group=campaign_model(company="رفقة طيبة التجريبية",group="قافلة النور",season="عمرة تجريبية",
        expected=36,hotel=hotel,meeting="باب الملك فهد، المسجد النبوي",bus="B12",stop=hotel,days=7)
    notice=json.dumps(dict(kind="bus",minutes=12,message="يرجى تجهيز بطاقة المعتمر قبل الصعود.",language="ar"))
    n=db.execute("""INSERT INTO campaigns(info,expires,invite,leader,notice,sent)
        VALUES(?,?,?,?,?,?)""",(group.model_dump_json(),now+604800,secrets.token_bytes(32),
        secrets.token_bytes(32),notice,now)).lastrowid
    for name in [owner,member]:
        db.execute("INSERT OR IGNORE INTO owners(name,salt,verifier) VALUES(?,?,?)",
                   (name,secrets.token_bytes(16),secrets.token_bytes(32)))
    db.execute("UPDATE owners SET campaign=? WHERE name=?",(n,owner))
    db.execute("INSERT INTO owned VALUES(?,?)",(n,owner))
    db.execute("INSERT INTO trip_settings VALUES(?,NULL,24.4683,39.6108,800)",(n,))
    db.execute("INSERT INTO agendas VALUES(?,?)",(n,"\n".join(at(t).replace("T"," ")+" · "+v for t,v in
        [(10,"التجمع في بهو الفندق"),(15,"انطلاق الحافلة إلى مسجد قباء"),(90,"العودة إلى الفندق")])))
    db.execute("INSERT INTO vehicles VALUES(?,?,?,?,24.473,39.609,?)",(n,"B12",hotel,at(15),now))
    db.execute("INSERT INTO vehicles VALUES(?,?,?,?,NULL,NULL,NULL)",(n,"B14","متحف دار المدينة، المدينة المنورة",at(45)))
    for i,alias in enumerate(["نورة","سارة","ريم","يوسف","خالد","ليان"]):
        card=secrets.token_hex(5).upper()
        db.execute("INSERT INTO members VALUES(?,?,?,?,?,?,?)",
                   (n,secrets.token_bytes(32),alias,"joined",now,card,now if 1<=i<=4 else None))
        db.execute("INSERT INTO allocation VALUES(?,?,?)",(card,"أمل" if i<3 else "سلطان","B12" if i<3 else "B14"))
        if i:
            continue
        db.execute("INSERT INTO participants VALUES(?,?)",(member,card))
        db.execute("INSERT INTO profiles VALUES(?,?)",(card,json.dumps(dict(card=card,room="304",hotel=hotel,
                   health="مثال تجريبي فقط · حساسية من المكسرات",consent=True))))
        db.execute("INSERT INTO positions VALUES(?,?,24.4392,39.6173,?)",(card,now+3600,now))
        db.execute("INSERT INTO feedback VALUES(?,4,?)",(card,"تجربة جميلة، أتمنى زيادة وقت الجولة."))
        for kind,body in [("chat","وين مكان التجمع؟"),("owner","بهو الفندق بجوار الاستقبال. حافلتك B12."),
                          ("report","بلاغ تجريبي · أحتاج مساعدة في العثور على حقيبتي.")]:
            db.execute("INSERT INTO thread(card,kind,body,sent,stage) VALUES(?,?,?,?,?)",
                       (card,kind,body,now,"new" if kind=="report" else None))


def attach(app,connection,token,campaign_model,throttle):
    @app.post("/demo/{role}")
    def enter(role:Literal["leader","member"], request:Request,key=Depends(token),db=Depends(connection)):
        if os.getenv("NIDAA_MODE")!="demo" or not fixtures():
            raise HTTPException(404)
        throttle(request)
        if not re.fullmatch(b"[0-9a-f]{64}",key):
            raise HTTPException(403)
        owner="#demo-"+sha256(key).hexdigest()
        member="@"+owner
        now=int(time.time())
        session=secrets.token_urlsafe(32)
        with db:
            db.execute("BEGIN IMMEDIATE")
            row=db.execute("SELECT campaign FROM owners WHERE name=?",(owner,)).fetchone()
            if not row or not row[0]:
                seed(db,owner,member,now,campaign_model)
            db.execute("DELETE FROM owner_sessions WHERE expires<=?",(now,))
            db.execute("INSERT INTO owner_sessions VALUES(?,?,?)",
                (sha256(session.encode()).digest(),owner if role=="leader" else member,now+28800))
        return {"session":session}
