import asyncio
import os
import wave
from importlib import import_module
from io import BytesIO

from fastapi import File, Form, HTTPException, UploadFile
from PIL import Image

from .models import Assistance, Location

TIMEOUT_SECONDS = 15


def fixtures():
    return os.getenv("USE_FIXTURES", "").lower() == "true"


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
        async with asyncio.timeout(TIMEOUT_SECONDS):
            fn = await asyncio.to_thread(engine, kind)
            if not callable(fn):
                raise RuntimeError("Provider unavailable")
            if asyncio.iscoroutinefunction(fn):
                result = await fn(**inputs)
            else:
                result = await asyncio.to_thread(fn, **inputs)
            output = model.model_validate(result, strict=True)
            output.model_dump_json()
            return output
    except TimeoutError:
        raise HTTPException(503, "Provider timed out") from None
    except Exception as exc:
        if visitor_error(exc):
            # The engine rejected the visitor's input (e.g. unclear audio). Its message is written for
            # the visitor, in their language, with emergency numbers, so pass it on as 422.
            raise HTTPException(422, exc.message) from None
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
    if inputs["image"] is not None and not fixtures():
        result = await invoke("location", Location, **inputs)
        if result.source in ("gps", "fused") and inputs["lat"] is None:
            raise HTTPException(503, "Unexpected GPS result")
        if result.source == "gps" and (result.lat, result.lng) != (inputs["lat"], inputs["lng"]):
            raise HTTPException(503, "GPS mismatch")
        return result
    return Location(status="unknown", landmark_id=None, landmark_name=None,
                    lat=inputs["lat"], lng=inputs["lng"], similarity=None,
                    source="gps" if inputs["lat"] is not None else "none", candidates=[])
