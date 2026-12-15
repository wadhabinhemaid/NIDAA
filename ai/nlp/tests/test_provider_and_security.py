"""Provider error mapping/retry tests (MOCK OpenAI client) + secret protection."""
from __future__ import annotations

import json
import logging
import subprocess
from pathlib import Path
from types import SimpleNamespace

import httpx2
import openai
import pytest

from ai.nlp.config import Settings
from ai.nlp.errors import (
    InvalidModelOutputError,
    ProviderAuthError,
    ProviderConfigError,
    ProviderRateLimitError,
    ProviderTimeoutError,
    ProviderUnavailableError,
)
from ai.nlp.logging_utils import get_logger, redact
from ai.nlp.providers.openai_provider import OpenAIProvider
from ai.nlp.schemas import ModelAnalysis
from ai.nlp.tests.conftest import make_analysis

REQ = httpx2.Request("POST", "https://api.openai.com/v1/responses")


def resp(status, headers=None):
    return httpx2.Response(status, request=REQ, headers=headers or {})


class FakeResponses:
    def __init__(self, effects):
        self.effects = list(effects)
        self.calls = 0
        self.kwargs = None

    def parse(self, **kw):
        self.calls += 1
        self.kwargs = kw
        eff = self.effects.pop(0)
        if isinstance(eff, Exception):
            raise eff
        return eff


def provider_with(effects, **s):
    st = Settings(openai_api_key="sk-test-xxxxxxxxxxxx", max_retries=2, backoff_base_seconds=0.0, **s)
    fr = FakeResponses(effects)
    client = SimpleNamespace(responses=fr)
    sleeps = []
    return OpenAIProvider(st, client=client, sleep=sleeps.append), fr, sleeps


def ok():
    return SimpleNamespace(output_parsed=make_analysis(), usage=SimpleNamespace(input_tokens=10, output_tokens=5), model="m")


def call(p):
    return p.analyze(instructions="x", user_input="y", schema=ModelAnalysis)


def test_success_and_structured_output_kwargs():
    p, fr, _ = provider_with([ok()])
    r = call(p)
    assert r.value.category == "lost" and r.input_tokens == 10
    assert fr.kwargs["text_format"] is ModelAnalysis and fr.kwargs["store"] is False


# 17. timeout -> retried then structured error
def test_timeout_retried_then_error():
    p, fr, sleeps = provider_with([openai.APITimeoutError(request=REQ)] * 3)
    with pytest.raises(ProviderTimeoutError):
        call(p)
    assert fr.calls == 3 and len(sleeps) == 2


def test_transient_then_success():
    p, fr, _ = provider_with([openai.APIConnectionError(request=REQ), ok()])
    assert call(p).value.category == "lost" and fr.calls == 2


# 18. auth failure -> NOT retried
def test_auth_not_retried():
    p, fr, sleeps = provider_with([openai.AuthenticationError("bad key", response=resp(401), body=None)])
    with pytest.raises(ProviderAuthError) as ei:
        call(p)
    assert fr.calls == 1 and not sleeps
    assert ei.value.http_status == 503


# 19. rate limit -> retried with Retry-After honoured
def test_rate_limit_backoff_retry_after():
    rl = openai.RateLimitError("slow down", response=resp(429, {"retry-after": "3"}), body=None)
    p, fr, sleeps = provider_with([rl, rl, rl])
    with pytest.raises(ProviderRateLimitError):
        call(p)
    assert fr.calls == 3 and all(s >= 3 for s in sleeps)


def test_server_error_maps_unavailable():
    e = openai.InternalServerError("boom", response=resp(500), body=None)
    p, fr, _ = provider_with([e, e, e])
    with pytest.raises(ProviderUnavailableError):
        call(p)


def test_model_not_found_not_retried():
    p, fr, _ = provider_with([openai.NotFoundError("no model", response=resp(404), body=None)])
    with pytest.raises(ProviderConfigError):
        call(p)
    assert fr.calls == 1


def test_no_parsed_output():
    p, _, _ = provider_with([SimpleNamespace(output_parsed=None, usage=None, model="m")])
    with pytest.raises(InvalidModelOutputError):
        call(p)


def test_missing_key_is_config_error():
    with pytest.raises(ProviderConfigError):
        OpenAIProvider(Settings(openai_api_key=None))


def test_reasoning_vs_temperature_params():
    p, fr, _ = provider_with([ok()], text_model="gpt-5.4-mini")
    call(p)
    assert "reasoning" in fr.kwargs and "temperature" not in fr.kwargs
    p, fr, _ = provider_with([ok()], text_model="gpt-4.1-mini")
    call(p)
    assert fr.kwargs["temperature"] == 0 and "reasoning" not in fr.kwargs


# 25. secret protection
def test_settings_repr_masks_key():
    s = Settings(openai_api_key="sk-live-ABCDEFGHIJKLMNOP")
    assert "ABCDEFGH" not in repr(s) and "ABCDEFGH" not in str(s)


def test_log_redaction(caplog, monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-proj-SUPERSECRET123456")
    log = get_logger("test")
    with caplog.at_level(logging.INFO, logger="nidaa.ai.nlp.test"):
        log.info("key=%s", "sk-proj-SUPERSECRET123456")
    assert "SUPERSECRET" not in caplog.text
    assert "SUPERSECRET" not in redact("x sk-proj-SUPERSECRET123456 y")


def test_error_envelope_has_no_secret():
    err = ProviderAuthError("The AI provider rejected the server credentials.")
    assert "sk-" not in json.dumps(err.to_envelope())


def test_no_key_committed_in_module_files():
    root = Path(__file__).resolve().parents[1]
    import re
    pat = re.compile(r"sk-(proj-|live-)?[A-Za-z0-9]{20,}")
    for p in root.rglob("*"):
        if p.is_file() and p.suffix in {".py", ".md", ".json", ".jsonl", ".csv", ".txt", ".yaml", ".yml"}:
            assert not pat.search(p.read_text(encoding="utf-8", errors="ignore")), p


def test_api_key_from_file(tmp_path, monkeypatch):
    """Docker secret style (compose.openai.yaml): OPENAI_API_KEY_FILE points at a file."""
    f = tmp_path / "openai_key"
    f.write_text("sk-test-FROMFILE123456\n", encoding="utf-8")
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.setenv("OPENAI_API_KEY_FILE", str(f))
    s = Settings.from_env()
    assert s.openai_api_key == "sk-test-FROMFILE123456"
    assert "FROMFILE" not in repr(s)


def test_api_key_and_file_together_are_refused(tmp_path, monkeypatch):
    f = tmp_path / "openai_key"
    f.write_text("sk-test-A", encoding="utf-8")
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-B")
    monkeypatch.setenv("OPENAI_API_KEY_FILE", str(f))
    with pytest.raises(ValueError, match="either"):
        Settings.from_env()


def test_text_limit_matches_backend(monkeypatch):
    """backend/analysis.py accepts text up to 4000 chars; the engine must not reject below that."""
    monkeypatch.delenv("NIDAA_MAX_TEXT_CHARS", raising=False)
    assert Settings.from_env().max_text_chars >= 4000