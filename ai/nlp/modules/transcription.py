"""Audio validation + speech-to-text.

Validation happens locally BEFORE any API call: size, extension, magic bytes,
WAV duration and silence (RMS). After transcription, empty output and known
speech-model hallucinations on silence/noise are rejected instead of being
passed downstream as if the visitor said them.
"""
from __future__ import annotations

import array
import io
import math
import re
import wave
from dataclasses import dataclass

from ..config import Settings
from ..errors import AudioUnintelligibleError as _AUE, InvalidInputError, UnsupportedAudioError
from .response_generation import emergency_message


def AudioUnintelligibleError(message: str) -> _AUE:  # noqa: N802
    """Unclear-audio errors always carry emergency guidance: an urgent caller may be the one rejected."""
    return _AUE(message + " " + emergency_message("en"))

SUPPORTED_EXTENSIONS = {"wav", "mp3", "mpeg", "mpga", "m4a", "mp4", "ogg", "oga", "webm", "flac"}

# Phrases that speech models are known to emit on silence/noise (not visitor speech).
HALLUCINATION_PATTERNS = [
    r"^\W*(thanks|thank you)( so much)? for watching\W*$",
    r"^\W*(please )?subscribe\W*",
    r"اشتركوا في القناة",
    r"ترجمة نانسي قنقر",
    r"^\W*(شكرا|شكراً) (لكم )?(على|علي) (المشاهدة|المتابعة)\W*$",
    r"^\W*(altyazı|abone ol)",
    r"^\W*(you|bye|\.+|…)\W*$",
    # A lone label such as "context:" or "Transcript:" - the live STT model returned exactly this, with
    # high confidence, for a browser recording of pure noise (E2E S08). Nobody asks for help that way.
    r"^\W*\w+\s*:\W*$",
]
_HALLU = [re.compile(p, re.IGNORECASE) for p in HALLUCINATION_PATTERNS]


@dataclass
class AudioInfo:  # noqa: D101
    fmt: str
    seconds: float | None = None
    rms_dbfs: float | None = None


def _sniff(audio: bytes) -> str | None:
    head = audio[:16]
    if head[:4] == b"RIFF" and audio[8:12] == b"WAVE":
        return "wav"
    if head[:3] == b"ID3" or (len(head) > 1 and head[0] == 0xFF and (head[1] & 0xE0) == 0xE0):
        return "mp3"
    if head[:4] == b"OggS":
        return "ogg"
    if head[:4] == b"\x1aE\xdf\xa3":
        return "webm"
    if head[:4] == b"fLaC":
        return "flac"
    if audio[4:8] == b"ftyp":
        return "m4a"
    return None


def _wav_stats(audio: bytes) -> tuple[float, float]:
    try:
        with wave.open(io.BytesIO(audio)) as w:
            n, rate, width, ch = w.getnframes(), w.getframerate(), w.getsampwidth(), w.getnchannels()
            frames = w.readframes(n)
    except (wave.Error, EOFError) as exc:
        raise UnsupportedAudioError("The WAV audio file is corrupted or unreadable.") from exc
    # Streaming WAVs (e.g. TTS or browser recorders) may carry a placeholder frame count;
    # trust the bytes actually present, not the header.
    if rate <= 0 or width <= 0 or ch <= 0:
        raise UnsupportedAudioError("The WAV audio file is corrupted or unreadable.")
    n = len(frames) // (width * ch)
    if n <= 0:
        raise AudioUnintelligibleError("The audio recording is empty.")
    seconds = n / float(rate)
    if width != 2:
        return seconds, 0.0  # cannot cheaply measure; let transcription decide
    samples = array.array("h")
    samples.frombytes(frames[: len(frames) - (len(frames) % 2)])
    if not samples:
        raise AudioUnintelligibleError("The audio recording is empty.")
    step = max(1, len(samples) // 200_000)
    sub = samples[::step]
    rms = math.sqrt(sum(s * s for s in sub) / len(sub))
    dbfs = 20 * math.log10(rms / 32768.0) if rms > 0 else -120.0
    return seconds, dbfs


def validate_audio(audio: bytes, filename: str | None, settings: Settings) -> AudioInfo:
    if audio is None or len(audio) == 0:
        raise InvalidInputError("The audio file is empty.")
    if len(audio) > settings.max_audio_bytes:
        raise InvalidInputError(f"The audio file is too large (max {settings.max_audio_bytes // (1024 * 1024)} MB).")
    ext = (filename or "").rsplit(".", 1)[-1].lower() if filename and "." in filename else None
    if ext and ext not in SUPPORTED_EXTENSIONS:
        raise UnsupportedAudioError(f"Unsupported audio format '.{ext}'.")
    sniffed = _sniff(audio)
    if sniffed is None:
        raise UnsupportedAudioError("The audio file is corrupted or in an unsupported format.")
    info = AudioInfo(fmt=sniffed)
    if sniffed == "wav":
        seconds, dbfs = _wav_stats(audio)
        info.seconds, info.rms_dbfs = seconds, dbfs
        if seconds < 0.3:
            raise AudioUnintelligibleError("The audio recording is too short to understand.")
        if seconds > settings.max_audio_seconds:
            raise InvalidInputError(f"The audio recording is too long (max {int(settings.max_audio_seconds)} s).")
        if dbfs < -55.0:
            raise AudioUnintelligibleError("No speech was detected in the recording (silence).")
    return info


def safe_filename(filename: str | None, fmt: str) -> str:
    base = "visitor_audio"
    return f"{base}.{fmt if fmt != 'm4a' else 'm4a'}"


def check_transcript(text: str) -> str:
    t = (text or "").strip()
    if not t or len(re.sub(r"\W", "", t)) < 2:
        raise AudioUnintelligibleError("The recording could not be understood. Please speak again or type your request.")
    for p in _HALLU:
        if p.search(t):
            raise AudioUnintelligibleError("The recording could not be understood. Please speak again or type your request.")
    return t


def check_confidence(avg_logprob: float | None, threshold: float | None) -> None:
    """Reject low-confidence transcripts instead of passing possibly invented speech downstream."""
    if threshold is None or avg_logprob is None:
        return
    if avg_logprob < threshold:
        raise AudioUnintelligibleError(
            "The recording was not clear enough to understand reliably. Please speak again closer to the phone, or type your request."
        )
