import asyncio
import os
import secrets
import sqlite3
from copy import deepcopy
from contextlib import closing
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from uuid import UUID, uuid4

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.openapi.docs import get_swagger_ui_html
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.security import HTTPBearer
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as HTTPError

from .analysis import assistance, provider_status, fixtures, location, position, request_input, sample_language
from .models import Assistance, Created, Failure, Health, Location, Report, Success, Update

load_dotenv()
app = FastAPI(title="NIDAA", version="1.0.0", docs_url=None)


@app.get("/docs", include_in_schema=False)
def docs():
    return get_swagger_ui_html(openapi_url="/docs/openapi.json", title="NIDAA · API")


@app.get("/docs/openapi.json", include_in_schema=False)
def interactive_schema():
    # Swagger samples optional numeric fields at their minimum. Keep the
    # canonical numeric schema intact and start the interactive forms blank.
    schema = deepcopy(app.openapi())
    for body in schema["components"]["schemas"].values():
        fields = body.get("properties", {})
        if "image" in fields and {"lat", "lng"} <= fields.keys():
            for key in ("lat", "lng"):
                fields[key]["example"] = ""
                fields[key]["description"] = "Optional: send both coordinates only with consent."
    return schema


codes = {400: "INVALID_INPUT", 401: "UNAUTHORIZED", 403: "FORBIDDEN",
         404: "NOT_FOUND", 422: "INVALID_INPUT", 503: "UNAVAILABLE"}
api = APIRouter(prefix="/api/v1", responses={n: {"model": Failure} for n in codes})
bearer = HTTPBearer(auto_error=False)


def public():
    """NIDAA_PUBLIC=true: reachable from the internet with real providers (e.g. a Hugging Face Space)."""
    return os.getenv("NIDAA_PUBLIC", "false").lower() == "true"


# Requests that can spend OpenAI credit. Limited per client and per day when the server is public,
# so a shared link cannot run up the bill. Location analysis runs CLIP locally and is not limited.
PAID = {("POST", "/api/v1/assistance/analyze"), ("POST", "/api/v1/reports")}
_hits = {}          # client -> deque of monotonic timestamps
_day = {"date": None, "count": 0}


def _env_int(name, default):
    try:
        return max(1, int(os.getenv(name, default)))
    except ValueError:
        return default


def client_key(request):
    # Behind the host's proxy the visitor's address is the first X-Forwarded-For entry.
    forwarded = request.headers.get("x-forwarded-for", "")
    return forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")


def rate_limited(request):
    """Returns a message when this request must be refused, else None. Only active when public()."""
    if not public() or (request.method, request.url.path) not in PAID:
        return None
    import time
    from collections import deque
    now = time.monotonic()
    window = _env_int("NIDAA_RATE_WINDOW_SECONDS", 600)
    per_client = _env_int("NIDAA_RATE_PER_CLIENT", 15)
    today = datetime.now(timezone.utc).date()
    if _day["date"] != today:
        _day.update(date=today, count=0)
    if _day["count"] >= _env_int("NIDAA_DAILY_AI_CAP", 300):
        return "Daily limit of the public demo reached"
    q = _hits.setdefault(client_key(request), deque())
    while q and now - q[0] > window:
        q.popleft()
    if len(q) >= per_client:
        return "Too many requests, please wait a few minutes"
    q.append(now)
    _day["count"] += 1
    return None


@app.middleware("http")
async def response_headers(request: Request, call_next):
    hosted = os.getenv("NIDAA_MODE") in {"demo", "production"} or public()
    path = request.url.path
    limited = rate_limited(request)
    if limited:
        response = await failure(request, HTTPException(429, limited))
    elif hosted and path.split("/")[1] in {"docs", "redoc", "openapi.json"}:
        response = await failure(request, HTTPException(404, "Not found"))
    elif hosted and request.method in {"POST", "PATCH"} and path.startswith("/api/"):
        # The two uploads may each be 5 MiB. Reserve 1 MiB for multipart overhead.
        length = request.headers.get("content-length", "")
        if not length.isdecimal() or "transfer-encoding" in request.headers:
            response = await failure(request, HTTPException(400, "Content-Length required"))
        elif len(length) > 9 or int(length) > 11 * 1024 * 1024:
            response = await failure(request, HTTPException(413, "Request too large"))
        else:
            response = await call_next(request)
    else:
        response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["X-Frame-Options"] = "DENY"
    if hosted and request.url.scheme == "https":
        response.headers["Strict-Transport-Security"] = "max-age=31536000"
    if fixtures():
        response.headers["X-NIDAA-Mode"] = "fixture"
    elif sample_language():
        response.headers["X-NIDAA-Mode"] = "language-fixture"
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
        # 429 exists only on a public deployment (rate_limited); it is not part of the shared contract.
        code="INVALID_INPUT" if status == 413 else "RATE_LIMITED" if status == 429 else codes.get(status, "ERROR"),
        message=message)), status_code=status)


def database():
    path = os.getenv("DB_PATH", "nidaa.db")
    if fixtures() or sample_language():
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
async def health(db=Depends(database)):
    async def state(kind):
        try:
            return await asyncio.wait_for(asyncio.to_thread(provider_status, kind), timeout=2)
        except TimeoutError:
            return "unavailable"
    db.execute("SELECT 1")
    language, vision = await asyncio.gather(state("assistance"), state("location"))
    return Success(data=Health(database="ok", language=language,
                               vision=vision, staff_configured=bool(os.getenv("STAFF_TOKEN"))))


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


class VisitorSite(StaticFiles):
    async def get_response(self, path, scope):
        if path.split("/", 1)[0] == "api" or scope["path"].startswith("/api/"):
            raise HTTPError(404, "API route not found")
        try:
            return await super().get_response(path, scope)
        except HTTPError as exc:
            # Only browser navigation should fall back to the React router.
            if (exc.status_code != 404 or Path(path).suffix
                    or "text/html" not in Request(scope).headers.get("accept", "")):
                raise
            return await super().get_response("index.html", scope)


def mount_site(application, directory):
    operations = directory / "operations"
    if (operations / "index.html").is_file():
        @application.get("/operations", include_in_schema=False)
        def operations_redirect():
            return RedirectResponse("/operations/")

        application.mount("/operations", StaticFiles(directory=operations, html=True))
        if not (directory / "index.html").is_file():
            application.add_api_route("/", operations_redirect, include_in_schema=False)
    elif (directory / "index.html").is_file():
        # Building the visitor app (vite, emptyOutDir) deletes dist/operations. Say so instead of
        # silently serving the visitor app at /operations/. `npm run build:all` builds both in order.
        print("NIDAA: frontend/dist/operations is missing - the dashboard is not served. "
              "Run `npm run build:all` in frontend/.", flush=True)
    if (directory / "index.html").is_file():
        application.mount("/", VisitorSite(directory=directory, html=True))


mount_site(app, Path(__file__).resolve().parents[1] / "frontend" / "dist")
