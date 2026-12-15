"""DEVELOPMENT-ONLY fixture provider (AI_PROVIDER=fixture + DEMO_MODE=true).

Lets Members 03/04 build UI against the real contract without an API key.
It is NOT AI inference: it only answers the exact labelled fixture texts in
``ai/nlp/contracts/fixtures/`` and raises for anything else. Every reply is
prefixed with "[FIXTURE]" so it can never be mistaken for a live result.
"""
from __future__ import annotations

import json
from pathlib import Path

from ..config import NLP_DIR, Settings
from ..errors import ProviderUnavailableError
from ..schemas import ModelAnalysis
from .openai_provider import ProviderResult

FIXTURE_DIR = NLP_DIR / "contracts" / "fixtures"


class FixtureProvider:
    name = "fixture"

    def __init__(self, settings: Settings):
        self.settings = settings
        self._by_text: dict[str, dict] = {}
        for p in sorted(Path(FIXTURE_DIR).glob("assistance_*.json")):
            data = json.loads(p.read_text(encoding="utf-8"))
            self._by_text[data["request"]["text"].strip()] = data["model_analysis"]

    def analyze(self, *, instructions: str, user_input: str, schema):
        start = user_input.find("<visitor_message>\n") + len("<visitor_message>\n")
        end = user_input.find("\n</visitor_message>")
        msg = user_input[start:end].strip()
        if msg not in self._by_text:
            raise ProviderUnavailableError("Fixture mode: no labelled fixture exists for this text (no live AI in fixture mode).")
        data = dict(self._by_text[msg])
        data["reply"] = "[FIXTURE] " + data["reply"]
        return ProviderResult(value=ModelAnalysis.model_validate(data), model="fixture")

    def transcribe(self, *, audio: bytes, filename: str, language_hint=None):
        raise ProviderUnavailableError("Fixture mode does not transcribe audio.")
