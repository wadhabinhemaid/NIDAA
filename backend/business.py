"""Temporary business identities, separate from member and staff credentials."""
import hashlib
import secrets
import sqlite3
import threading
import time
import unicodedata
from collections import deque

from fastapi import Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, SecretStr


class Credentials(BaseModel):
    model_config = ConfigDict(extra="forbid")
    username: str
    password: SecretStr


class MemberCredentials(Credentials):
    invitation: SecretStr | None = None


class Link(BaseModel):
    code: SecretStr


def init(db):
    db.execute("""CREATE TABLE IF NOT EXISTS owners (
        name TEXT PRIMARY KEY, salt BLOB NOT NULL, verifier BLOB NOT NULL,
        campaign INTEGER REFERENCES campaigns(id) ON DELETE SET NULL)""")
    db.execute("""CREATE TABLE IF NOT EXISTS owner_sessions (
        digest BLOB PRIMARY KEY, name TEXT REFERENCES owners(name) ON DELETE CASCADE,
        expires INTEGER NOT NULL)""")


    db.execute("""CREATE TABLE IF NOT EXISTS owned (
        campaign INTEGER PRIMARY KEY REFERENCES campaigns(id) ON DELETE CASCADE,
        name TEXT REFERENCES owners(name) ON DELETE CASCADE)""")
    db.execute("""CREATE TABLE IF NOT EXISTS activation(
        card TEXT PRIMARY KEY REFERENCES members(card) ON DELETE CASCADE, code BLOB UNIQUE, expires INTEGER)""")
    db.execute("""CREATE TABLE IF NOT EXISTS participants(
        name TEXT PRIMARY KEY REFERENCES owners(name) ON DELETE CASCADE,
        card TEXT UNIQUE REFERENCES members(card) ON DELETE CASCADE)""")
    db.execute("""CREATE TRIGGER IF NOT EXISTS release_member AFTER DELETE ON participants
        BEGIN DELETE FROM owners WHERE name=OLD.name; END""")
    with db:
        db.execute("INSERT OR IGNORE INTO owned SELECT campaign,name FROM owners WHERE campaign IS NOT NULL")


def owner(db, key):
    return db.execute("""SELECT o.name,o.campaign FROM owners o JOIN owner_sessions s ON o.name=s.name
        WHERE o.name NOT LIKE '@%' AND s.digest=? AND s.expires>?""", (hashlib.sha256(key).digest(),int(time.time()))).fetchone()


def participant(db,key):
    row=db.execute("""SELECT m.card,m.campaign FROM owner_sessions s JOIN participants p ON s.name=p.name
        JOIN members m ON m.card=p.card WHERE s.digest=? AND s.expires>?""",
        (hashlib.sha256(key).digest(),int(time.time()))).fetchone()
    if not row:
        raise HTTPException(403)
    return row


def attach(app, connection, token):
    lock = threading.Lock()
    events = deque()
    def throttle(request):
        peer = request.client.host if request.client else 'local'
        now = time.monotonic()
        with lock:
            while events and events[0][0] <= now - 60:
                events.popleft()
            if len(events) >= 120 or sum(p == peer for _,p in events) >= 15:
                raise HTTPException(429)
            events.append((now,peer))

    @app.post("/account/register",status_code=201)
    @app.post("/account/login")
    def authenticate(data: Credentials, request: Request, db=Depends(connection)):
        return issue(data, request, db, False)

    @app.post("/participant/register",status_code=201)
    @app.post("/participant/login")
    def authenticate_member(data: MemberCredentials, request: Request, db=Depends(connection)):
        return issue(data,request,db,True)

    def issue(data,request,db,member):
        throttle(request)
        name = unicodedata.normalize("NFKC",data.username).strip().casefold()
        password = data.password.get_secret_value()
        if not (3 <= len(name) <= 48 and all(c.isalnum() or c in '._-' for c in name)
                and 12 <= len(password) <= 128 and password.strip()):
            raise HTTPException(422)
        if member:
            name="@"+name
        register = request.url.path.endswith('/register')
        row = db.execute("SELECT salt,verifier FROM owners WHERE name=?", (name,)).fetchone()
        salt = secrets.token_bytes(16) if register or not row else row[0]
        verifier = hashlib.pbkdf2_hmac('sha256', password.encode(), salt, 600000)
        if not register and (not row or not secrets.compare_digest(verifier,row[1])):
            raise HTTPException(403)
        session = secrets.token_urlsafe(32)
        now = int(time.time())
        with db:
            if register:
                if member:
                    code=data.invitation.get_secret_value().strip() if data.invitation else ""
                    card=db.execute("DELETE FROM activation WHERE code=? AND expires>? RETURNING card",
                                    (hashlib.sha256(code.encode()).digest(),now)).fetchone()
                    if not card:
                        raise HTTPException(403)
                try:
                    db.execute("INSERT INTO owners(name,salt,verifier) VALUES(?,?,?)",(name,salt,verifier))
                    if member:
                        db.execute("INSERT INTO participants VALUES(?,?)",(name,card[0]))
                except sqlite3.IntegrityError:
                    raise HTTPException(409) from None
            db.execute("DELETE FROM owner_sessions WHERE expires<=?",(now,))
            db.execute("INSERT INTO owner_sessions VALUES(?,?,?)",
                       (hashlib.sha256(session.encode()).digest(),name,now+28800))
        return {"session":session}

    @app.post("/account/link")
    def link(data: Link, key=Depends(token), db=Depends(connection)):
        with db:
            db.execute("BEGIN IMMEDIATE")
            identity = owner(db,key)
            if not identity or identity[0].startswith('#demo-'):
                raise HTTPException(403)
            campaign = db.execute("SELECT id FROM campaigns WHERE leader=? AND expires>?",
                (hashlib.sha256(data.code.get_secret_value().strip().encode()).digest(),int(time.time()))).fetchone()
            if not campaign:
                raise HTTPException(403)
            if not db.execute("INSERT OR IGNORE INTO owned VALUES(?,?)",(campaign[0],identity[0])).rowcount:
                raise HTTPException(409)
            db.execute("UPDATE owners SET campaign=? WHERE name=?", (campaign[0],identity[0]))
        return {"ok":True}

    @app.post("/account/logout")
    def logout(key=Depends(token),db=Depends(connection)):
        with db:
            db.execute("DELETE FROM owner_sessions WHERE digest=?",(hashlib.sha256(key).digest(),))
        return {"ok":True}

    @app.delete("/account")
    def remove(key=Depends(token),db=Depends(connection)):
        with db:
            identity=owner(db,key)
            if not identity or identity[0].startswith('#demo-'):
                raise HTTPException(403)
            db.execute("DELETE FROM owners WHERE name=?",(identity[0],))
        return {"ok":True}

    return throttle
