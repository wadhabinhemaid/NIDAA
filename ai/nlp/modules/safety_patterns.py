"""Deterministic multilingual safety lexicons (conservative floor only).

These patterns NEVER decide the category on their own; they only stop a
clearly dangerous report from being downgraded below its floor priority.
Negation within a short window before/after a match cancels it, so
"I don't need an ambulance" does not escalate anything.
"""
from __future__ import annotations

import re

URGENT_PATTERNS = [
    # English
    r"unconscious", r"unresponsive", r"passed out", r"collapsed", r"fainted",
    r"not breathing", r"(can'?t|cannot|can not|difficulty|trouble|struggling to) breath", r"chest pain",
    r"heart attack", r"seizure", r"convuls", r"\bstroke\b", r"bleeding (heavily|a lot|badly|profusely)",
    r"heavy bleeding", r"lots of blood", r"\bknife\b", r"\bgun\b", r"weapon", r"stabbed",
    r"(being|been|is) attack", r"attacking", r"hitting me", r"\bfire\b", r"stampede", r"crush",
    r"(lost|can'?t find|cannot find|missing) (my )?(little |young |small )?(child|son|daughter|kid|baby|boy|girl)",
    r"(child|son|daughter|kid|baby) is missing",
    # Arabic (MSA + Gulf/Hijazi)
    r"فاقد(ة)? (ال)?وعي", r"مغمى علي", r"[أا]غمي علي", r"[أا]غمى علي", r"ما (ي|ت)تنفس", r"لا (ي|ت)تنفس",
    r"ما (ي|ت)ستجيب", r"لا (ي|ت)ستجيب", r"ضيق (في )?(ال)?تنفس", r"ما [أا]قدر [أا]تنفس",
    r"صعوبة في (ال)?تنفس", r"[أا]لم (في|ب)(ال)?صدر", r"نوبة قلبية", r"جلطة", r"تشنج", r"نزيف", r"(ي|ت)نزف",
    r"سكين", r"سلاح", r"مسدس", r"(ي|ت)ضربني", r"اعتد(ى|اء)", r"حريق", r"تدافع",
    r"(ضاع|ضايع|ضاعت|ضايعة|مفقود|مفقودة|فقدت) ?(ولدي|ابني|بنتي|طفلي|طفلتي|ولدنا)",
    r"(ولدي|ابني|بنتي|طفلي|طفلتي) (ضاع|ضايع|ضاعت|ضايعة|مفقود|مفقودة)",
    # Turkish
    r"bilinçsiz", r"baygın", r"bayıldı", r"nefes al(amıyor|mıyor|amıyorum)", r"göğüs ağrı", r"kalp kriz",
    r"nöbet geçir", r"kanama", r"kanıyor", r"bıçak", r"silah", r"saldır", r"yangın", r"izdiham",
    r"(çocuğum|oğlum|kızım|bebeğim) kayb", r"(çocuğumu|oğlumu|kızımı) bulamıyorum",
    # French / Indonesian / Urdu (limited, documented)
    r"inconscient", r"ne respire (pas|plus)", r"douleur (à la|dans la) poitrine", r"saigne beaucoup",
    r"pingsan", r"tidak bernapas", r"sesak napas", r"nyeri dada", r"pendarahan",
    r"بے ہوش", r"سانس نہیں", r"سینے میں درد",
]

HIGH_PATTERNS = [
    r"dizz", r"\bfaint\b", r"vomit", r"fever", r"injur", r"sunstroke", r"heat ?stroke",
    r"robbed", r"\bstole", r"stolen", r"harass", r"following me", r"bleeding",
    r"دوخة", r"دايخ", r"(ي|ت)ستفرغ", r"استفراغ", r"حمى", r"إصابة", r"مصاب",
    r"انسرق", r"سرق", r"سرقة", r"تحرش", r"(ي|ت)لاحقني", r"(ي|ت)تبعني",
    r"başım dönüyor", r"kusuyor", r"ateş", r"yaralı", r"çalındı", r"çaldı", r"taciz", r"takip ediyor",
    r"pusing", r"muntah", r"demam", r"dicuri", r"étourdi", r"volé", r"chakkar", r"چکر",
]

NEGATION_BEFORE = re.compile(
    r"(\b(no|not|don'?t|doesn'?t|didn'?t|isn'?t|wasn'?t|never|without|no longer)\b"
    r"|(^|\s)(لا|ما|مو|مب|مش|ليس|ليست|لست|بدون|مافي|ما في|ماهو|ما هو|ماهي)(\s|$)"
    r"|\b(değil|yok|ne pas|pas|tidak|bukan|tanpa|nahi|نہیں)\b)",
    re.IGNORECASE,
)
NEGATION_AFTER = re.compile(r"^\W*(\S+\s+){0,1}(yok|değil|yoktur)\b", re.IGNORECASE)

_URGENT = [re.compile(p, re.IGNORECASE) for p in URGENT_PATTERNS]
_HIGH = [re.compile(p, re.IGNORECASE) for p in HIGH_PATTERNS]

# Patterns whose surface form contains a negation word that is PART of the danger
# ("not breathing", "ما يتنفس"): never cancelled by negation in front of them.
_SELF_NEGATED = re.compile(r"(not |can'?t|cannot|ما |لا |amıyor|mıyor|tidak|ne respire|نہیں)", re.IGNORECASE)


def _negated(text: str, start: int, end: int, match_text: str) -> bool:
    before = text[max(0, start - 28):start]
    # Only look at the last ~4 tokens before the match
    before = " ".join(before.split()[-4:])
    after = text[end:end + 16]
    if NEGATION_AFTER.search(after):
        return True
    if _SELF_NEGATED.search(match_text):
        # e.g. "is not breathing" – negation is the danger itself; but "is no longer not breathing" is too rare to handle
        return False
    return bool(NEGATION_BEFORE.search(before))


def find_signals(text: str, level: str) -> list[str]:
    pats = _URGENT if level == "urgent" else _HIGH
    hits: list[str] = []
    for p in pats:
        for m in p.finditer(text or ""):
            if not _negated(text, m.start(), m.end(), m.group(0)):
                hits.append(m.group(0))
                break
    return hits
