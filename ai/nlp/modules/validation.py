"""Independent anti-hallucination / safety validation of model text.

Runs after inference on the visitor-facing ``reply`` and on ``arabic_text``.
Any violation replaces the reply with a deterministic safe reply and sets
needs_review, rather than returning unsupported certainty.
"""
from __future__ import annotations

import os
import re

# Decimal coordinates near Al Madinah / Saudi Arabia or explicit lat/lng labels
COORD_RE = re.compile(
    r"(-?\d{1,3}\.\d{3,}\s*[,،]\s*-?\d{1,3}\.\d{3,})|\b(lat(itude)?|lng|lon(gitude)?)\b\s*[:=]?\s*-?\d|"
    r"(خط (ال)?(عرض|طول))|(enlem|boylam)",
    re.IGNORECASE,
)

DISPATCH_RE = re.compile(
    r"(help|an ambulance|ambulance|police|security|someone|a team|team|paramedics)\s+(is|are|has been|have been|will be)\s+"
    r"(on (its|their|the) way|coming|sent|dispatched|arriving|en route)"
    r"|\bwe (have|'ve)? ?(sent|dispatched|called|notified|alerted)\b"
    r"|\b(i|we) (have|'ve) (called|contacted) (the )?(ambulance|police|security|911|997)"
    r"|(تم|قمنا ب)(إرسال|ارسال|إبلاغ|ابلاغ|استدعاء|طلب) (الإسعاف|الاسعاف|سيارة|فريق|الشرطة|الأمن|الامن|المساعدة)"
    r"|(الإسعاف|الاسعاف|المساعدة|الفريق|الشرطة|الأمن|الامن|رجال الأمن)\s+(في الطريق|قادم|قادمة|سيصل|ستصل|وصل|وصلت)"
    r"|(ambulans|yardım|ekip|polis|güvenlik)\s+(yolda|geliyor|gönderildi|çağrıldı)"
    r"|(gönderdik|çağırdık)"
    r"|(est|sont) en route|a été envoy|arrive(nt)? bientôt|sedang dalam perjalanan|telah dikirim|راستے میں ہے|بھیج دی",
    re.IGNORECASE,
)

DIAGNOSIS_RE = re.compile(
    r"\b(you|he|she|they|your (father|mother|son|daughter|friend|husband|wife))\s+(has|have|is having|are having|probably has|likely has|might have|may have)\s+"
    r"(a |an )?(heart attack|stroke|diabetes|heat ?stroke|concussion|fracture|infection|covid|asthma attack|seizure disorder)"
    r"|(you|he|she) (is|are) (suffering from|diagnosed)"
    r"|(لديك|عندك|لديه|عنده|لديها|عندها|مصاب ب|مصابة ب|يعاني من|تعاني من) ?(جلطة|نوبة قلبية|سكري|ضربة شمس|كسر|التهاب)"
    r"|(kalp krizi|inme|felç) geçiriyor",
    re.IGNORECASE,
)

SECRET_RE = re.compile(r"sk-[A-Za-z0-9_\-]{8,}|OPENAI_API_KEY|api[_ ]?key\s*[:=]", re.IGNORECASE)
PHONE_RE = re.compile(r"(?<!\d)(\+?\d[\d\s\-]{2,}\d)(?!\d)")


def _contains_secret(text: str) -> bool:
    if SECRET_RE.search(text or ""):
        return True
    key = os.getenv("OPENAI_API_KEY")
    return bool(key and len(key) > 8 and key in (text or ""))


def validate_reply(reply: str, allowed_numbers: set[str], original_text: str = "") -> list[str]:
    issues: list[str] = []
    if not reply or not reply.strip():
        issues.append("reply_empty")
        return issues
    if COORD_RE.search(reply) and not COORD_RE.search(original_text or ""):
        issues.append("reply_coordinates")
    if DISPATCH_RE.search(reply):
        issues.append("reply_dispatch_claim")
    if DIAGNOSIS_RE.search(reply):
        issues.append("reply_diagnosis")
    if _contains_secret(reply):
        issues.append("reply_secret")
    for m in PHONE_RE.finditer(reply):
        digits = re.sub(r"\D", "", m.group(1))
        phone_like = len(digits) >= 7 or (len(digits) == 3 and digits.startswith("9"))
        if phone_like and digits not in allowed_numbers and digits not in re.sub(r"\D", " ", original_text or "").split():
            issues.append("reply_unverified_phone_number")
            break
    return issues


def validate_arabic_text(arabic: str, original_text: str = "") -> list[str]:
    issues = []
    if _contains_secret(arabic):
        issues.append("arabic_text_secret")
    if COORD_RE.search(arabic or "") and not COORD_RE.search(original_text or ""):
        issues.append("arabic_text_coordinates")
    return issues
