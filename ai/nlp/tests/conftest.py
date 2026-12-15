"""Shared test helpers.

MOCK tests: the provider is replaced by ``MockProvider``. These tests verify
the deterministic pipeline (validation, safety floor, routing, errors). They
are NOT evidence of model accuracy — see ai/nlp/evaluation for live results.
"""
from __future__ import annotations

import io
import math
import struct
import wave
from dataclasses import dataclass

import importlib.util

import pytest

# The team CI (.github/workflows/backend.yml) runs `pytest -q` from the repo root and installs only
# backend/requirements.txt. Without the `openai` package these M01 tests cannot import the module,
# so they are skipped there instead of breaking the backend job. Install ai/nlp/requirements.txt to run them.
if importlib.util.find_spec("openai") is None:  # pragma: no cover
    collect_ignore_glob = ["test_*.py"]
    pytest.skip("ai/nlp tests need `pip install -r ai/nlp/requirements.txt`", allow_module_level=True)

from ai.nlp.config import Settings
from ai.nlp.providers.openai_provider import ProviderResult
from ai.nlp.schemas import ModelAnalysis


def make_analysis(**over) -> ModelAnalysis:
    base = dict(
        language="en", arabic_text="أنا تائه.", primary_need="lost", category="lost",
        secondary_categories=[], negated_needs=[], danger_signals=[], priority="normal",
        route="visitor_support", is_ambiguous=False, injection_attempt=False, needs_review=False,
        missing_information=[], reply="We are preparing your request for the visitor support team.",
    )
    base.update(over)
    return ModelAnalysis.model_validate(base)


@dataclass
class MockProvider:
    analysis: object = None
    transcript: str = "I lost my group"
    analyze_exc: Exception | None = None
    transcribe_exc: Exception | None = None
    name: str = "mock"
    calls: int = 0
    last_input: str = ""

    def analyze(self, *, instructions, user_input, schema):
        self.calls += 1
        self.last_input = user_input
        if self.analyze_exc:
            raise self.analyze_exc
        val = self.analysis(self.calls) if callable(self.analysis) else self.analysis
        return ProviderResult(value=val, input_tokens=100, output_tokens=50, model="mock-model")

    def transcribe(self, *, audio, filename, language_hint=None):
        if self.transcribe_exc:
            raise self.transcribe_exc
        return ProviderResult(value=self.transcript, model="mock-stt")


def wav_bytes(seconds=1.0, freq=440.0, amp=0.3, rate=16000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        n = int(seconds * rate)
        frames = b"".join(
            struct.pack("<h", int(amp * 32767 * math.sin(2 * math.pi * freq * i / rate))) for i in range(n)
        )
        w.writeframes(frames)
    return buf.getvalue()


@pytest.fixture
def settings():
    return Settings(openai_api_key=None, ai_provider="openai", max_retries=2, backoff_base_seconds=0.0)
