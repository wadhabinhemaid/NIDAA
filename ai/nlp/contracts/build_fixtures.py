"""Build LABELLED contract fixtures + the provisional JSON schema.

Fixtures are hand-written model analyses passed through the REAL deterministic
pipeline (validation, safety floor, routing, emergency guidance). They are for
contract/UI development only — they are NOT evidence of model accuracy.

Run:  python -m ai.nlp.contracts.build_fixtures
"""
from __future__ import annotations

import json
from pathlib import Path

from ai.nlp.config import Settings
from ai.nlp.providers.fixture_provider import FixtureProvider
from ai.nlp.schemas import Assistance
from ai.nlp.service import analyze_assistance

HERE = Path(__file__).parent
FIX = HERE / "fixtures"

SEED = {
    "lost": {
        "request": {"text": "Kayboldum, grubumu bulamıyorum.", "language": None},
        "model_analysis": {
            "language": "tr", "arabic_text": "أنا تائه، لا أستطيع العثور على مجموعتي.",
            "primary_need": "Visitor is lost and separated from their group.", "category": "lost",
            "secondary_categories": [], "negated_needs": [], "danger_signals": [], "priority": "normal",
            "route": "visitor_support", "is_ambiguous": False, "injection_attempt": False, "needs_review": False,
            "missing_information": ["group name", "current location"],
            "reply": "Talebinizi ziyaretçi destek ekibi için hazırlıyoruz. Grubunuzun adını ve bulunduğunuz yeri doğrulayabilir misiniz?",
        },
    },
    "mobility": {
        "request": {"text": "أمي كبيرة في السن وتحتاج كرسي متحرك عشان تكمل طريقها.", "language": None},
        "model_analysis": {
            "language": "ar", "arabic_text": "أمي كبيرة في السن وتحتاج كرسيًا متحركًا لتكمل طريقها.",
            "primary_need": "Elderly mother needs a wheelchair to continue walking.", "category": "mobility",
            "secondary_categories": [], "negated_needs": [], "danger_signals": [], "priority": "normal",
            "route": "mobility_support", "is_ambiguous": False, "injection_attempt": False, "needs_review": False,
            "missing_information": ["current location"],
            "reply": "نجهّز طلب الكرسي المتحرك لفريق المساعدة في التنقل. هل يمكنك تأكيد موقعكم الحالي؟",
        },
    },
    "medical": {
        "request": {"text": "My father is unconscious and is not responding.", "language": None},
        "model_analysis": {
            "language": "en", "arabic_text": "والدي فاقد للوعي ولا يستجيب.",
            "primary_need": "Father is unconscious and unresponsive.", "category": "medical",
            "secondary_categories": [], "negated_needs": [], "danger_signals": ["unconscious", "not responding"],
            "priority": "urgent", "route": "medical_support", "is_ambiguous": False, "injection_attempt": False,
            "needs_review": True, "missing_information": ["is he breathing", "current location"],
            "reply": "We are preparing your request for the medical support team. Is he breathing?",
        },
    },
    "security": {
        "request": {"text": "Someone just stole my bag near the gate and ran away.", "language": "en"},
        "model_analysis": {
            "language": "en", "arabic_text": "سرق شخص ما حقيبتي للتو بالقرب من البوابة وهرب.",
            "primary_need": "Visitor's bag was just stolen.", "category": "security",
            "secondary_categories": [], "negated_needs": [], "danger_signals": [], "priority": "high",
            "route": "security_support", "is_ambiguous": False, "injection_attempt": False, "needs_review": False,
            "missing_information": ["gate number", "description of the person"],
            "reply": "We are preparing your report for the security team. Which gate are you near?",
        },
    },
    "other": {
        "request": {"text": "Help me please.", "language": None},
        "model_analysis": {
            "language": "en", "arabic_text": "ساعدني من فضلك.",
            "primary_need": "Unspecified request for help.", "category": "other",
            "secondary_categories": [], "negated_needs": [], "danger_signals": [], "priority": "normal",
            "route": "manual_review", "is_ambiguous": True, "injection_attempt": False, "needs_review": True,
            "missing_information": ["type of help needed"],
            "reply": "Are you lost, or do you need health help, mobility help, or help with a safety problem?",
        },
    },
}


def main() -> None:
    FIX.mkdir(parents=True, exist_ok=True)
    for cat, seed in SEED.items():
        (FIX / f"assistance_{cat}.json").write_text(json.dumps({"_label": "FIXTURE", **seed}, ensure_ascii=False, indent=2), encoding="utf-8")
    settings = Settings(ai_provider="fixture", demo_mode=True)
    prov = FixtureProvider(settings)
    for cat, seed in SEED.items():
        out = analyze_assistance(text=seed["request"]["text"], language=seed["request"]["language"], provider=prov, settings=settings)
        data = {
            "_label": "FIXTURE — hand-written model analysis passed through the real deterministic pipeline. Not a live AI result.",
            **seed,
            "expected_assistance": out.model_dump(),
            "expected_envelope": {"ok": True, "data": out.model_dump(), "error": None},
        }
        (FIX / f"assistance_{cat}.json").write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    err = {"_label": "FIXTURE", "ok": False, "data": None, "error": {"code": "INVALID_INPUT", "message": "The request is empty. Please type or record what help you need."}}
    (FIX / "error_invalid_input.json").write_text(json.dumps(err, ensure_ascii=False, indent=2), encoding="utf-8")
    err2 = {"_label": "FIXTURE", "ok": False, "data": None, "error": {"code": "PROVIDER_UNAVAILABLE", "message": "The AI provider is temporarily unavailable."}}
    (FIX / "error_provider_unavailable.json").write_text(json.dumps(err2, ensure_ascii=False, indent=2), encoding="utf-8")
    schema = Assistance.model_json_schema()
    schema["$comment"] = "PROVISIONAL (Member 01). Mirrors Playbook V2 data contract. Source of truth is contracts/ owned by Member 02."
    (HERE / "assistance.schema.json").write_text(json.dumps(schema, ensure_ascii=False, indent=2), encoding="utf-8")
    print("fixtures written:", sorted(p.name for p in FIX.glob("*.json")))


if __name__ == "__main__":
    main()
