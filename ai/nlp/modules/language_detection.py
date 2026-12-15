"""Language identification helpers.

The LLM identifies the language; this module normalises the code and applies a
cheap script-based cross-check so an obviously wrong code cannot leak out.
"""
from __future__ import annotations

import re

ARABIC_SCRIPT_LANGS = {"ar", "ur", "fa", "ps", "ku", "sd", "ug"}
SUPPORTED_REPLY_LANGS = ("ar", "en", "tr", "ur", "id", "fr")
TESTED_PRIMARY_LANGS = ("ar", "en", "tr")

_NAME_TO_CODE = {
    "arabic": "ar", "english": "en", "turkish": "tr", "urdu": "ur", "indonesian": "id",
    "bahasa indonesia": "id", "french": "fr", "persian": "fa", "farsi": "fa", "malay": "ms",
    "bengali": "bn", "hindi": "hi", "russian": "ru", "spanish": "es", "german": "de",
}

_AR_RE = re.compile(r"[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]")
_LETTER_RE = re.compile(r"[^\W\d_]", re.UNICODE)
_TR_CHARS = re.compile(r"[ğĞışŞİ]")
_UR_CHARS = re.compile(r"[ٹڈڑںےہھ]")


def normalize_code(code: str | None) -> str | None:
    if not code:
        return None
    c = code.strip().lower().replace("_", "-")
    if c in _NAME_TO_CODE:
        return _NAME_TO_CODE[c]
    c = c.split("-")[0]
    if len(c) in (2, 3) and c.isalpha():
        return c
    return None


def arabic_script_ratio(text: str) -> float:
    letters = _LETTER_RE.findall(text or "")
    if not letters:
        return 0.0
    return sum(1 for ch in letters if _AR_RE.match(ch)) / len(letters)


def script_hint(text: str) -> str | None:
    """Return a strong hint only when the script makes it unambiguous."""
    ratio = arabic_script_ratio(text)
    if ratio >= 0.6:
        return "ur" if _UR_CHARS.search(text) else "ar"
    if ratio <= 0.05 and _TR_CHARS.search(text or ""):
        return "tr"
    return None


def reconcile(model_code: str | None, text: str) -> tuple[str, list[str]]:
    """Combine the model's language code with the script hint."""
    notes: list[str] = []
    code = normalize_code(model_code)
    hint = script_hint(text)
    if code is None:
        code = hint or "und"
        notes.append("language_code_missing_from_model")
    ratio = arabic_script_ratio(text)
    if ratio >= 0.6 and code not in ARABIC_SCRIPT_LANGS:
        notes.append(f"language_overridden_by_script:{code}->{hint}")
        code = hint or "ar"
    elif ratio <= 0.05 and code in ARABIC_SCRIPT_LANGS and hint == "tr":
        notes.append(f"language_overridden_by_script:{code}->tr")
        code = "tr"
    return code, notes


def choose_reply_language(preferred: str | None, detected: str) -> str:
    pref = normalize_code(preferred)
    if pref:
        return pref
    return detected if detected and detected != "und" else "ar"
