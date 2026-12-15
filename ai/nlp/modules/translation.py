"""Deterministic checks on the model's Arabic translation.

These do not replace human review; they catch the most harmful automatic
errors: non-Arabic output, dropped numbers, and dropped negation.
"""
from __future__ import annotations

import re

from .language_detection import arabic_script_ratio

_AR_INDIC = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")
_NUM_RE = re.compile(r"\d+")

SOURCE_NEGATION = {
    "en": re.compile(r"\b(not|no|don'?t|doesn'?t|didn'?t|isn'?t|aren'?t|won'?t|never|without|can'?t|cannot)\b", re.I),
    "tr": re.compile(r"\b(değil|yok|hayır)\b|\w+(m[ıiuü]yor|mad[ıi]m|med[ıi]m|maz|mez)\w*", re.I),
    "fr": re.compile(r"\b(ne|n'|pas|jamais|sans|aucun)\b", re.I),
    "id": re.compile(r"\b(tidak|bukan|tanpa|jangan|tak|belum)\b", re.I),
    "ur": re.compile(r"(نہیں|بغیر|مت)"),
}
ARABIC_NEGATION = re.compile(
    r"(^|[\s،,.])(لا|ما|ليس|ليست|لست|لسنا|لم|لن|غير|بدون|دون|مو|مش|ولا|فلا|ألا|الا|لستُ|ليسَ)([\s،,.؟!]|$)|لا ي|لا أ|لا ت|لا ن|لايوجد|ليس"
)


# Letters used in Urdu/Persian script but not in Arabic: an "Arabic" translation full of
# these is really Urdu/Persian (Arabic-script ratio alone cannot tell them apart).
_NON_ARABIC_LETTERS = re.compile(r"[ٹڈڑںےہھکیگپچژۓ]")
_ARABIC_LETTER = re.compile(r"[؀-ۿ]")


def looks_like_arabic(text: str) -> bool:
    if arabic_script_ratio(text) < 0.6:
        return False
    letters = _ARABIC_LETTER.findall(text or "")
    if not letters:
        return False
    return len(_NON_ARABIC_LETTERS.findall(text)) / len(letters) < 0.04


def numbers_in(text: str) -> list[str]:
    return _NUM_RE.findall((text or "").translate(_AR_INDIC))


def check_translation(original: str, arabic: str, language: str) -> list[str]:
    issues: list[str] = []
    if not arabic or not arabic.strip():
        return ["arabic_text_empty"]
    if not looks_like_arabic(arabic):
        issues.append("arabic_text_not_arabic")
    src_nums = numbers_in(original)
    tgt_nums = set(numbers_in(arabic))
    missing = [n for n in src_nums if n not in tgt_nums]
    if missing:
        issues.append(f"numbers_missing:{','.join(missing)}")
    neg = SOURCE_NEGATION.get(language)
    if neg and neg.search(original or "") and not ARABIC_NEGATION.search(arabic):
        issues.append("negation_possibly_lost")
    return issues
