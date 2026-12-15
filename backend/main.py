import os
import secrets
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from hashlib import sha256
from uuid import UUID, uuid4

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.security import HTTPBearer
from starlette.exceptions import HTTPException as HTTPError

from .analysis import assistance, engine, fixtures, location, position, request_input
from .models import Assistance, Created, Failure, Health, Location, Report, Success, Update

load_dotenv()
app = FastAPI(title="NIDAA", version="1.0.0")
codes = {400: "INVALID_INPUT", 401: "UNAUTHORIZED", 403: "FORBIDDEN",
         404: "NOT_FOUND", 422: "INVALID_INPUT", 503: "UNAVAILABLE"}
api = APIRouter(prefix="/api/v1", responses={n: {"model": Failure} for n in codes})
bearer = HTTPBearer(auto_error=False)


@app.middleware("http")
async def response_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    if fixtures():
        response.headers["X-NIDAA-Mode"] = "fixture"
    return response


@app.exception_handler(HTTPError)
@app.exception_handler(RequestValidationError)
@app.exception_handler(sqlite3.Error)
@app.exception_handler(Exception)
async def failure(request, exc):
    if isinstance(exc, RequestValidationError):
        status, message = 422, "Invalid request fields"
    elif isinstance(exc, HTTPError):
        status, message = exc.status_code, exc.detail
    elif isinstance(exc, sqlite3.Error):
        status, message = 503, "Database unavailable"
    else:
        status, message = 500, "Internal error"
    return JSONResponse(dict(ok=False, data=None, error=dict(
        code=codes.get(status, "ERROR"), message=message)), status_code=status)


def database():
    path = os.getenv("DB_PATH", "nidaa.db")
    if fixtures():
        path += ".fixture.db"
    with closing(sqlite3.connect(path, check_same_thread=False)) as db:
        db.execute("""CREATE TABLE IF NOT EXISTS reports (
            id TEXT PRIMARY KEY, body TEXT NOT NULL, digest BLOB NOT NULL)""")
        yield db


def token(auth=Depends(bearer)):
    if not auth:
        raise HTTPException(401, "Bearer token required")
    return auth.credentials.encode()


def is_staff(value):
    key = os.getenv("STAFF_TOKEN", "").encode()
    return bool(key) and secrets.compare_digest(key, value)


def staff(value=Depends(token)):
    if not is_staff(value):
        raise HTTPException(403, "Staff only")


@api.get("/health", response_model=Success[Health])
def health(db=Depends(database)):
    def state(kind):
        fn = engine(kind)
        return "loaded" if callable(fn) else fn or "unavailable"
    db.execute("SELECT 1")
    return Success(data=Health(database="ok", language=state("assistance"),
                               vision=state("location"), staff_configured=bool(os.getenv("STAFF_TOKEN"))))


@api.post("/assistance/analyze", response_model=Success[Assistance])
async def analyze_request(inputs=Depends(request_input)):
    return Success(data=await assistance(inputs))


@api.post("/location/analyze", response_model=Success[Location])
async def analyze_location(inputs=Depends(position)):
    if inputs["image"] is None and inputs["lat"] is None:
        raise HTTPException(422, "Image or coordinates required")
    return Success(data=await location(inputs))


@api.post("/reports", status_code=201, response_model=Success[Created])
async def create(inputs=Depends(request_input), coords=Depends(position), db=Depends(database)):
    report = Report(id=uuid4(), status="new", created_at=datetime.now(timezone.utc),
                    assistance=await assistance(inputs), location=await location(coords))
    key = secrets.token_urlsafe(32)
    with db:
        db.execute("INSERT INTO reports VALUES (?, ?, ?)",
                   (str(report.id), report.model_dump_json(), sha256(key.encode()).digest()))
    return Success(data=Created(**report.model_dump(), tracking_token=key))


@api.get("/reports", dependencies=[Depends(staff)], response_model=Success[list[Report]])
def reports(db=Depends(database)):
    return Success(data=[Report.model_validate_json(row[0]) for row in
                         db.execute("SELECT body FROM reports ORDER BY rowid DESC")])


@api.get("/reports/{id}", response_model=Success[Report])
def read(id: UUID, value=Depends(token), db=Depends(database)):
    row = db.execute("SELECT body, digest FROM reports WHERE id=?", (str(id),)).fetchone()
    if not row:
        raise HTTPException(404, "Report not found")
    if not is_staff(value) and not secrets.compare_digest(row[1], sha256(value).digest()):
        raise HTTPException(403, "Invalid tracking token")
    return Success(data=Report.model_validate_json(row[0]))


@api.patch("/reports/{id}/status", dependencies=[Depends(staff)], response_model=Success[Report])
def change(id: UUID, update: Update, db=Depends(database)):
    with db:
        row = db.execute("""UPDATE reports SET body=json_set(body,'$.status',?)
                            WHERE id=? RETURNING body""", (update.status, str(id))).fetchone()
        if not row:
            raise HTTPException(404, "Report not found")
    return Success(data=Report.model_validate_json(row[0]))


app.include_router(api)
