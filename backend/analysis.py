import asyncio
import os
import wave
from importlib import import_module
from io import BytesIO

from fastapi import File, Form, HTTPException, UploadFile
from PIL import Image

from .models import Assistance, Location


def fixtures():
    return os.getenv("USE_FIXTURES", "").lower() == "true"


def engine(kind):
    if fixtures():
        return "fixture"
    try:
        module = import_module("ai.nlp" if kind == "assistance" else "ai.vision")
        return getattr(module, "analyze_" + kind)
    except (ImportError, AttributeError):
        return None


async def invoke(kind, model, **inputs):
    fn = engine(kind)
    if not callable(fn):
        raise HTTPException(503, "Provider unavailable")
    try:
        async with asyncio.timeout(15):
            if asyncio.iscoroutinefunction(fn):
                result = await fn(**inputs)
            else:
                result = await asyncio.to_thread(fn, **inputs)
            return model.model_validate(result)
    except Exception:
        raise HTTPException(503, "Provider failed or timed out") from None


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
        return await invoke("location", Location, **inputs)
    return Location(status="unknown", landmark_id=None, landmark_name=None,
                    lat=inputs["lat"], lng=inputs["lng"], similarity=None,
                    source="gps" if inputs["lat"] is not None else "none", candidates=[])
