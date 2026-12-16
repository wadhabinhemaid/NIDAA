import asyncio
import logging
import hashlib
import os
import time
import wave
from collections import OrderedDict
from importlib import import_module
from io import BytesIO

from fastapi import File, Form, HTTPException, UploadFile
from PIL import Image

from .models import Assistance, Location

TIMEOUT_SECONDS = 15


def timeout_seconds():
    """Per-request limit for an engine call. Default 15 s (the team contract). OpenAI speech-to-text
    latency is uneven (measured 2026-12-16: 5.5 s to 29 s for the same 5 s clip), so a deployment may
    raise it with NIDAA_ANALYSIS_TIMEOUT_SECONDS (5-60). Beyond the limit the visitor gets a 503 -
    never an invented result."""
    raw = os.getenv("NIDAA_ANALYSIS_TIMEOUT_SECONDS", "").strip()
    try:
        return min(max(float(raw), 5.0), 60.0) if raw else TIMEOUT_SECONDS
    except ValueError:
        return TIMEOUT_SECONDS
# uvicorn's logger is configured by the server, so these lines reach the console/log file.
log = logging.getLogger("uvicorn.error")

# The visitor app analyses a request (review screen), then sends the same fields to /reports.
# Without this, every report cost a second OpenAI call and could be classified differently from
# what the visitor reviewed. The server keeps ITS OWN result for byte-identical inputs only: the
# client never supplies a classification. Keys are SHA-256 digests; raw audio/images are not kept.
CACHE_MAX = 256
_cache: OrderedDict = OrderedDict()


def cache_seconds():
    try:
        return max(0.0, float(os.getenv("NIDAA_ANALYSIS_CACHE_SECONDS", "900")))
    except ValueError:
        return 900.0


def cache_key(kind, fn, inputs):
    digest = hashlib.sha256(f"{kind}|{getattr(fn, '__module__', '')}|{id(fn)}".encode())
    for name in sorted(inputs):
        value = inputs[name]
        digest.update(name.encode() + b"=")
        digest.update(value if isinstance(value, bytes) else repr(value).encode())
        digest.update(b"\0")
    return digest.digest()


def cached(key):
    hit = _cache.get(key)
    if hit is None:
        return None
    expires, output = hit
    if expires < time.monotonic():
        _cache.pop(key, None)
        return None
    return output.model_copy(deep=True)


def remember(key, output):
    ttl = cache_seconds()
    if ttl <= 0:
        return
    _cache[key] = (time.monotonic() + ttl, output.model_copy(deep=True))
    _cache.move_to_end(key)
    while len(_cache) > CACHE_MAX:
        _cache.popitem(last=False)


def fixtures():
    return os.getenv("USE_FIXTURES", "").lower() == "true"


def sample_language():
    return os.getenv("AI_PROVIDER", "").strip().lower() == "fixture"


def provider_status(kind):
    fn = engine(kind)
    if not callable(fn):
        return fn or "unavailable"
    if kind == "assistance" and fn.__module__.startswith("ai.nlp"):
        from ai.nlp import get_settings
        settings = get_settings()
        if settings.ai_provider == "fixture":
            return "fixture" if settings.demo_mode else "unavailable"
        if not settings.has_api_key:
            return "unavailable"
    if kind == "location" and fn.__module__.startswith("ai.vision"):
        from ai.vision import engine as vision
        if vision._engine is None:
            return "not_ready"
    return "loaded"


def engine(kind):
    if fixtures():
        return "fixture"
    try:
        module = import_module("ai.nlp" if kind == "assistance" else "ai.vision")
        fn = getattr(module, "analyze_" + kind)
        return fn if callable(fn) else None
    except Exception:
        # Optional providers may fail initialization (weights, dependencies, keys).
        return None


async def invoke(kind, model, **inputs):
    try:
        limit = timeout_seconds()
        async with asyncio.timeout(limit):
            fn = await asyncio.to_thread(engine, kind)
            if not callable(fn):
                raise RuntimeError("Provider unavailable")
            key = cache_key(kind, fn, inputs) if cache_seconds() > 0 else None
            if key is not None and (hit := cached(key)) is not None:
                return hit
            if asyncio.iscoroutinefunction(fn):
                result = await fn(**inputs)
            else:
                result = await asyncio.to_thread(fn, **inputs)
            output = model.model_validate(result, strict=True)
            output.model_dump_json()
            if key is not None:
                remember(key, output)
            return output
    except TimeoutError:
        log.warning("NIDAA %s: timed out after %d s", kind, limit)
        raise HTTPException(503, "Provider timed out") from None
    except Exception as exc:
        # Metadata only: the error type and its code - never the visitor's text, audio, image or a key.
        log.warning("NIDAA %s failed: %s %s", kind, type(exc).__name__, getattr(exc, "code", ""))
        if visitor_error(exc):
            # M01 (language) messages are written for the visitor, in their language, with the
            # emergency numbers (e.g. unclear audio), so they are passed on. Other engines' input
            # errors may carry internal details, so the visitor only sees a generic 422.
            message = exc.message if kind == "assistance" else "Invalid input for " + kind
            raise HTTPException(422, message) from None
        raise HTTPException(503, "Provider failed or timed out") from None


def visitor_error(exc):
    """True only for engine errors that declare a 4xx status, a code and a visitor-facing message
    (ai.nlp's InvalidInputError family). Any other exception stays a generic 503 and never leaks."""
    status, code, message = (getattr(exc, k, None) for k in ("http_status", "code", "message"))
    return (isinstance(status, int) and 400 <= status < 500 and isinstance(code, str)
            and isinstance(message, str) and 0 < len(message) <= 1000)


def validate_upload(file, photo=False):
    if file is None:
        return None
    raw = file.file.read(5_242_881)
    if not 0 < len(raw) <= 5_242_880:
        raise HTTPException(422, "Upload must be between 1 byte and 5 MiB")
    try:
        if photo:
            with Image.open(BytesIO(raw), formats=["JPEG", "PNG"]) as im:
                if im.width * im.height > 12000000 or im.get_format_mimetype() != file.content_type:
                    raise ValueError
                im.load()
        else:
            if file.content_type not in ("audio/wav", "audio/x-wav"):
                raise ValueError
            with wave.open(BytesIO(raw)) as wav:
                n = wav.getnframes()
                if not 0 < n <= wav.getframerate() * 60:
                    raise ValueError
                if len(wav.readframes(n)) != n * wav.getnchannels() * wav.getsampwidth():
                    raise ValueError
    except Exception:
        raise HTTPException(422, "Expected JPEG, PNG or PCM WAV up to 60 seconds") from None
    return raw


def request_input(language: str = Form(min_length=2, max_length=16, pattern=r"^[a-zA-Z-]+$"),
                  text: str | None = Form(None, max_length=4000),
                  audio: UploadFile | None = File(None)):
    text = text.strip() if text else None
    if bool(text) == bool(audio):
        raise HTTPException(422, "Send either text or audio")
    return dict(language=language, text=text, audio=validate_upload(audio))


def position(image: UploadFile | None = File(None),
             lat: float | None = Form(None, ge=-90, le=90),
             lng: float | None = Form(None, ge=-180, le=180)):
    if (lat is None) != (lng is None):
        raise HTTPException(422, "Send both lat and lng")
    return dict(image=validate_upload(image, True), lat=lat, lng=lng)


async def assistance(inputs):
    if fixtures():
        return Assistance(original_text=inputs["text"] or "[fixture audio]",
                          language=inputs["language"], arabic_text="[تجربة] أنا تائه",
                          category="lost", priority="normal", route="visitor_support",
                          reply="[FIXTURE] Test only", needs_review=True)
    return await invoke("assistance", Assistance, **inputs)


async def location(inputs):
    if not fixtures() and (inputs["image"] is not None or inputs["lat"] is not None):
        result = await invoke("location", Location, **inputs)
        if result.source in ("gps", "fused") and inputs["lat"] is None:
            raise HTTPException(503, "Unexpected GPS result")
        if result.source == "gps" and (result.lat, result.lng) != (inputs["lat"], inputs["lng"]):
            raise HTTPException(503, "GPS mismatch")
        return result
    return Location(status="unknown", landmark_id=None, landmark_name=None,
                    lat=inputs["lat"], lng=inputs["lng"], similarity=None,
                    source="gps" if inputs["lat"] is not None else "none", candidates=[])
