"""Contract tests against LABELLED fixtures and the provisional schema."""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from ai.nlp import Assistance, analyze_assistance
from ai.nlp.config import Settings
from ai.nlp.errors import ProviderConfigError, ProviderUnavailableError
from ai.nlp.modules.safety_patterns import find_signals
from ai.nlp.schemas import CATEGORIES, PRIORITIES, ROUTES

FIX = Path(__file__).resolve().parents[1] / "contracts" / "fixtures"


def test_enums_match_playbook_v2():
    assert CATEGORIES == ("lost", "mobility", "medical", "security", "other")
    assert PRIORITIES == ("normal", "high", "urgent")
    assert ROUTES == ("visitor_support", "mobility_support", "medical_support", "security_support", "manual_review")


def test_extra_public_fields_rejected():
    with pytest.raises(Exception):
        Assistance(original_text="x", language="en", arabic_text="س", category="lost", priority="normal",
                   route="visitor_support", reply="r", needs_review=False, confidence=0.9)


@pytest.mark.parametrize("path", sorted(FIX.glob("assistance_*.json")), ids=lambda p: p.stem)
def test_fixtures_valid_and_reproducible(path):
    data = json.loads(path.read_text(encoding="utf-8"))
    assert data["_label"].startswith("FIXTURE")
    Assistance.model_validate(data["expected_assistance"])
    assert data["expected_envelope"]["ok"] is True and data["expected_envelope"]["error"] is None
    s = Settings(ai_provider="fixture", demo_mode=True)
    out = analyze_assistance(text=data["request"]["text"], language=data["request"]["language"], settings=s)
    assert out.model_dump() == data["expected_assistance"]
    assert out.reply.startswith("[FIXTURE]") or "[FIXTURE]" in out.reply


def test_fixture_mode_requires_demo_mode():
    with pytest.raises(ProviderConfigError):
        analyze_assistance(text="Help me please.", settings=Settings(ai_provider="fixture", demo_mode=False))


def test_fixture_mode_refuses_unknown_text():
    with pytest.raises(ProviderUnavailableError):
        analyze_assistance(text="something unlabelled", settings=Settings(ai_provider="fixture", demo_mode=True))


def test_error_fixtures_shape():
    for name in ("error_invalid_input.json", "error_provider_unavailable.json"):
        d = json.loads((FIX / name).read_text(encoding="utf-8"))
        assert d["ok"] is False and d["data"] is None and set(d["error"]) == {"code", "message"}


@pytest.mark.parametrize("text,level,expect", [
    ("My father is unconscious", "urgent", True),
    ("I don't need an ambulance, I'm lost", "urgent", False),
    ("ما أحتاج إسعاف، بس أبغى كرسي متحرك", "urgent", False),
    ("Kanama yok, sadece kayboldum", "urgent", False),
    ("he is not breathing", "urgent", True),
    ("ابني ضايع من ساعة", "urgent", True),
    ("I need a wheelchair for my mother", "urgent", False),
    ("I need a wheelchair for my mother", "high", False),
    ("Someone stole my phone", "high", True),
])
def test_safety_lexicon(text, level, expect):
    assert bool(find_signals(text, level)) is expect
