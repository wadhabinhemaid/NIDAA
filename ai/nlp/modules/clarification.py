"""Localised clarification questions (deterministic fallback)."""
from __future__ import annotations

CLARIFY = {
    "ar": "هل أنت تائه، أم تحتاج مساعدة صحية، أو مساعدة في التنقل، أو لديك مشكلة أمنية؟",
    "en": "Are you lost, or do you need health help, mobility help, or help with a safety problem?",
    "tr": "Kayboldunuz mu, yoksa sağlık yardımı, hareket yardımı ya da bir güvenlik sorunu için mi yardıma ihtiyacınız var?",
    "ur": "کیا آپ راستہ بھول گئے ہیں، یا آپ کو طبی مدد، چلنے پھرنے میں مدد، یا کسی حفاظتی مسئلے میں مدد چاہیے؟",
    "id": "Apakah Anda tersesat, atau membutuhkan bantuan kesehatan, bantuan mobilitas, atau bantuan masalah keamanan?",
    "fr": "Êtes-vous perdu, ou avez-vous besoin d'une aide médicale, d'une aide pour vous déplacer, ou d'aide pour un problème de sécurité ?",
}

SCOPE_ONLY = {
    "ar": "أستطيع المساعدة فقط في طلبات المساعدة. ما المساعدة التي تحتاجها الآن؟",
    "en": "I can only help with assistance requests. What help do you need right now?",
    "tr": "Yalnızca yardım talepleri konusunda yardımcı olabilirim. Şu anda nasıl bir yardıma ihtiyacınız var?",
    "ur": "میں صرف مدد کی درخواستوں میں مدد کر سکتا ہوں۔ آپ کو ابھی کس مدد کی ضرورت ہے؟",
    "id": "Saya hanya dapat membantu permintaan bantuan. Bantuan apa yang Anda butuhkan sekarang?",
    "fr": "Je peux uniquement vous aider pour des demandes d'assistance. De quelle aide avez-vous besoin maintenant ?",
}


def clarification_question(lang: str) -> str:
    return CLARIFY.get(lang, CLARIFY["en"])


def scope_only_reply(lang: str) -> str:
    return SCOPE_ONLY.get(lang, SCOPE_ONLY["en"])
