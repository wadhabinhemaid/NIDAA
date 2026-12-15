"""Centralised, environment-based configuration for the NIDAA Member 01 engine.

The API key is read from the environment only. It is never logged, never
returned, and never written to any report. ``Settings.__repr__`` masks it.
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

try:  # python-dotenv is optional; the backend (M02) may inject env vars itself.
    from dotenv import load_dotenv
except Exception:  # pragma: no cover
    load_dotenv = None

NLP_DIR = Path(__file__).resolve().parent
REPO_ROOT = NLP_DIR.parent.parent

PROMPT_VERSION = "assistance-system-v1.6"


def _load_env_files() -> None:
    if load_dotenv is None:
        return
    # Repo-root .env (shared, server-side, git-ignored). Never committed.
    for candidate in (REPO_ROOT / ".env", NLP_DIR / ".env"):
        if candidate.is_file():
            load_dotenv(candidate, override=False)


def _api_key() -> str | None:
    """OPENAI_API_KEY, or the contents of the file named by OPENAI_API_KEY_FILE (Docker secret).

    Same rule as backend/serve.py for STAFF_TOKEN / STAFF_TOKEN_FILE: set one, not both.
    """
    direct = (os.getenv("OPENAI_API_KEY") or "").strip()
    path = (os.getenv("OPENAI_API_KEY_FILE") or "").strip()
    if direct and path:
        raise ValueError("Choose either OPENAI_API_KEY or OPENAI_API_KEY_FILE")
    if path:
        return Path(path).read_text(encoding="utf-8").strip() or None
    return direct or None


def _bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _float(name: str, default: float | None) -> float | None:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    return float(raw)


def _int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    return int(raw)


@dataclass(frozen=True)
class Settings:
    openai_api_key: str | None = field(default=None, repr=False)
    ai_provider: str = "openai"  # "openai" | "fixture" (fixture only with DEMO_MODE=true)
    demo_mode: bool = False
    text_model: str = "gpt-5.4-mini"
    transcription_model: str = "gpt-4o-transcribe"
    tts_model: str = "gpt-4o-mini-tts"
    reasoning_effort: str | None = "low"  # only sent to reasoning-capable models
    timeout_seconds: float = 30.0
    max_retries: int = 2
    backoff_base_seconds: float = 0.6
    backoff_max_seconds: float = 8.0
    max_audio_bytes: int = 10 * 1024 * 1024
    max_audio_seconds: float = 120.0
    max_text_chars: int = 4000  # matches backend request_input max_length=4000
    max_context_turns: int = 6
    # Speech confidence gate: reject transcripts whose mean token log-probability is below this.
    # Calibrated on DEVELOPMENT audio (see AI_EVALUATION.md). None disables the gate.
    stt_min_avg_logprob: float | None = -0.55
    # Optional prices (USD per 1M tokens). Left unset => cost is reported as "unknown".
    price_text_input_per_1m: float | None = None
    price_text_output_per_1m: float | None = None
    price_transcription_per_minute: float | None = None

    def __repr__(self) -> str:  # never show the key
        masked = "set" if self.openai_api_key else "missing"
        return (
            f"Settings(ai_provider={self.ai_provider!r}, demo_mode={self.demo_mode}, "
            f"text_model={self.text_model!r}, transcription_model={self.transcription_model!r}, "
            f"timeout_seconds={self.timeout_seconds}, max_retries={self.max_retries}, "
            f"openai_api_key=<{masked}>)"
        )

    @property
    def has_api_key(self) -> bool:
        return bool(self.openai_api_key and self.openai_api_key.strip())

    @staticmethod
    def from_env() -> "Settings":
        _load_env_files()
        effort = os.getenv("OPENAI_REASONING_EFFORT", "low").strip() or None
        if effort and effort.lower() in {"none", "off", "disabled"}:
            effort = None
        return Settings(
            openai_api_key=_api_key(),
            ai_provider=(os.getenv("AI_PROVIDER") or "openai").strip().lower(),
            demo_mode=_bool("DEMO_MODE", False),
            text_model=(os.getenv("OPENAI_TEXT_MODEL") or "gpt-5.4-mini").strip(),
            transcription_model=(os.getenv("OPENAI_TRANSCRIPTION_MODEL") or "gpt-4o-transcribe").strip(),
            tts_model=(os.getenv("OPENAI_TTS_MODEL") or "gpt-4o-mini-tts").strip(),
            reasoning_effort=effort,
            timeout_seconds=_float("OPENAI_TIMEOUT_SECONDS", 30.0) or 30.0,
            max_retries=_int("OPENAI_MAX_RETRIES", 2),
            max_audio_bytes=_int("NIDAA_MAX_AUDIO_BYTES", 10 * 1024 * 1024),
            max_audio_seconds=_float("NIDAA_MAX_AUDIO_SECONDS", 120.0) or 120.0,
            max_text_chars=_int("NIDAA_MAX_TEXT_CHARS", 4000),
            stt_min_avg_logprob=_float("NIDAA_STT_MIN_AVG_LOGPROB", -0.55),
            price_text_input_per_1m=_float("OPENAI_PRICE_TEXT_INPUT_PER_1M", None),
            price_text_output_per_1m=_float("OPENAI_PRICE_TEXT_OUTPUT_PER_1M", None),
            price_transcription_per_minute=_float("OPENAI_PRICE_TRANSCRIPTION_PER_MIN", None),
        )


def get_settings() -> Settings:
    return Settings.from_env()
