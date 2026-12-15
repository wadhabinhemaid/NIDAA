"""Visitor-facing reply: model reply + deterministic safe fallbacks + emergency guidance."""
from __future__ import annotations

import json
from functools import lru_cache

from ..config import NLP_DIR

SAFE_REPLY = {
    "ar": {
        "lost": "نحن نجهّز طلبك لفريق مساعدة الزوار. ابقَ في مكان آمن، وأكّد موقعك إن استطعت.",
        "mobility": "نحن نجهّز طلب المساعدة في التنقل لفريق الدعم. ابقَ في مكان آمن، وأكّد موقعك إن استطعت.",
        "medical": "نحن نجهّز طلبك لفريق الدعم الصحي. ابقَ مع الشخص إن كان ذلك آمنًا، وأكّد موقعك إن استطعت.",
        "security": "نحن نجهّز بلاغك لفريق الأمن. ابتعد إلى مكان آمن، وأكّد موقعك إن استطعت.",
        "other": "نحن نجهّز طلبك لمراجعة فريق الدعم. أخبرنا بالمساعدة التي تحتاجها.",
    },
    "en": {
        "lost": "We are preparing your request for the visitor support team. Please stay somewhere safe and confirm your location if you can.",
        "mobility": "We are preparing your mobility assistance request for the support team. Please stay somewhere safe and confirm your location if you can.",
        "medical": "We are preparing your request for the medical support team. Stay with the person if it is safe, and confirm your location if you can.",
        "security": "We are preparing your report for the security team. Please move to a safe place and confirm your location if you can.",
        "other": "We are preparing your request for review by the support team. Please tell us what help you need.",
    },
    "tr": {
        "lost": "Talebinizi ziyaretçi destek ekibi için hazırlıyoruz. Lütfen güvenli bir yerde kalın ve mümkünse konumunuzu doğrulayın.",
        "mobility": "Hareket yardımı talebinizi destek ekibi için hazırlıyoruz. Lütfen güvenli bir yerde kalın ve mümkünse konumunuzu doğrulayın.",
        "medical": "Talebinizi sağlık destek ekibi için hazırlıyoruz. Güvenliyse kişinin yanında kalın ve mümkünse konumunuzu doğrulayın.",
        "security": "Bildiriminizi güvenlik ekibi için hazırlıyoruz. Lütfen güvenli bir yere geçin ve mümkünse konumunuzu doğrulayın.",
        "other": "Talebinizi destek ekibinin incelemesi için hazırlıyoruz. Lütfen nasıl bir yardıma ihtiyacınız olduğunu söyleyin.",
    },
    "ur": {
        "lost": "ہم آپ کی درخواست زائرین کی مدد کی ٹیم کے لیے تیار کر رہے ہیں۔ براہ کرم کسی محفوظ جگہ رہیں اور اگر ممکن ہو تو اپنی جگہ کی تصدیق کریں۔",
        "mobility": "ہم آپ کی نقل و حرکت میں مدد کی درخواست تیار کر رہے ہیں۔ براہ کرم کسی محفوظ جگہ رہیں اور اگر ممکن ہو تو اپنی جگہ کی تصدیق کریں۔",
        "medical": "ہم آپ کی درخواست طبی مدد کی ٹیم کے لیے تیار کر رہے ہیں۔ اگر محفوظ ہو تو اس شخص کے ساتھ رہیں اور اپنی جگہ کی تصدیق کریں۔",
        "security": "ہم آپ کی رپورٹ سیکیورٹی ٹیم کے لیے تیار کر رہے ہیں۔ براہ کرم کسی محفوظ جگہ چلے جائیں اور اپنی جگہ کی تصدیق کریں۔",
        "other": "ہم آپ کی درخواست سپورٹ ٹیم کے جائزے کے لیے تیار کر رہے ہیں۔ براہ کرم بتائیں کہ آپ کو کیا مدد چاہیے۔",
    },
    "id": {
        "lost": "Kami sedang menyiapkan permintaan Anda untuk tim dukungan pengunjung. Tetaplah di tempat yang aman dan konfirmasikan lokasi Anda jika bisa.",
        "mobility": "Kami sedang menyiapkan permintaan bantuan mobilitas Anda untuk tim dukungan. Tetaplah di tempat yang aman dan konfirmasikan lokasi Anda jika bisa.",
        "medical": "Kami sedang menyiapkan permintaan Anda untuk tim dukungan medis. Tetaplah bersama orang tersebut jika aman, dan konfirmasikan lokasi Anda jika bisa.",
        "security": "Kami sedang menyiapkan laporan Anda untuk tim keamanan. Pindahlah ke tempat yang aman dan konfirmasikan lokasi Anda jika bisa.",
        "other": "Kami sedang menyiapkan permintaan Anda untuk ditinjau tim dukungan. Beri tahu kami bantuan apa yang Anda butuhkan.",
    },
    "fr": {
        "lost": "Nous préparons votre demande pour l'équipe d'assistance aux visiteurs. Restez dans un endroit sûr et confirmez votre position si possible.",
        "mobility": "Nous préparons votre demande d'aide à la mobilité pour l'équipe d'assistance. Restez dans un endroit sûr et confirmez votre position si possible.",
        "medical": "Nous préparons votre demande pour l'équipe d'assistance médicale. Restez avec la personne si c'est sans danger et confirmez votre position si possible.",
        "security": "Nous préparons votre signalement pour l'équipe de sécurité. Mettez-vous en lieu sûr et confirmez votre position si possible.",
        "other": "Nous préparons votre demande pour examen par l'équipe d'assistance. Dites-nous de quelle aide vous avez besoin.",
    },
}


@lru_cache(maxsize=1)
def emergency_config() -> dict:
    with open(NLP_DIR / "data" / "emergency_guidance.json", encoding="utf-8") as f:
        return json.load(f)


def emergency_numbers() -> set[str]:
    return {n["number"] for n in emergency_config()["numbers"]}


def emergency_message(lang: str) -> str:
    msgs = emergency_config()["messages"]
    if lang in msgs:
        return msgs[lang]
    # Unknown reply language: give English + Arabic so the guidance is not lost.
    return msgs["en"] + " " + msgs["ar"]


def unclear_audio_message(lang: str | None) -> str:
    """Message for a rejected recording, in the visitor's language, always followed by emergency guidance.

    The language of an unclear recording is unknown, so it comes from the visitor's UI preference.
    Without a supported preference both Arabic and English are given.
    """
    msgs = emergency_config()["unclear_audio"]
    if lang in msgs and not lang.startswith("_"):
        return f"{msgs[lang]} {emergency_message(lang)}"
    return f"{msgs['ar']} {emergency_message('ar')} {msgs['en']} {emergency_message('en')}"


def safe_reply(lang: str, category: str) -> str:
    table = SAFE_REPLY.get(lang) or SAFE_REPLY["en"]
    return table.get(category, table["other"])


def with_emergency_guidance(reply: str, lang: str) -> str:
    msg = emergency_message(lang)
    if msg in reply:
        return reply
    # Guidance first: the visitor must see it without reading the whole reply.
    return f"{msg} {reply}".strip()
