"""OpenAI provider: the only place that talks to the OpenAI API.

* Structured understanding  -> ``client.responses.parse(text_format=ModelAnalysis)``
* Speech-to-text            -> ``client.audio.transcriptions.create``
* Optional TTS (eval data)  -> ``client.audio.speech.create``

Retries are handled here (SDK retries disabled) so that behaviour is explicit:
transient errors (timeouts, connection errors, 429, 5xx) are retried with
exponential backoff + jitter, bounded by ``max_retries``; permanent errors
(401/403/400/404/422) are never retried.
"""
from __future__ import annotations

import logging
import random
import time
from dataclasses import dataclass
from typing import Any, Callable, TypeVar

from ..config import Settings
from ..errors import (
    InvalidInputError,
    InvalidModelOutputError,
    NidaaAIError,
    ProviderAuthError,
    ProviderConfigError,
    ProviderRateLimitError,
    ProviderTimeoutError,
    ProviderUnavailableError,
)
from ..logging_utils import get_logger

T = TypeVar("T")
log = get_logger("provider.openai")


@dataclass
class ProviderResult:
    value: Any
    input_tokens: int = 0
    output_tokens: int = 0
    attempts: int = 1
    latency_ms: float = 0.0
    model: str | None = None
    avg_logprob: float | None = None  # transcription only: mean token log-probability


def _is_reasoning_model(model: str) -> bool:
    m = model.lower()
    return m.startswith(("gpt-5", "gpt-6", "o1", "o3", "o4"))


class OpenAIProvider:
    name = "openai"

    def __init__(self, settings: Settings, client: Any | None = None, sleep: Callable[[float], None] = time.sleep):
        self.settings = settings
        self._sleep = sleep
        if client is not None:
            self.client = client
            return
        if not settings.has_api_key:
            raise ProviderConfigError("OpenAI API key is not configured on the server (OPENAI_API_KEY).")
        from openai import OpenAI  # imported lazily so unit tests need no network

        self.client = OpenAI(
            api_key=settings.openai_api_key,
            timeout=settings.timeout_seconds,
            max_retries=0,  # we own the retry policy
        )

    # ------------------------------------------------------------------ retry
    def _map_exception(self, exc: Exception) -> NidaaAIError:
        import openai

        if isinstance(exc, NidaaAIError):
            return exc
        if isinstance(exc, openai.APITimeoutError):
            return ProviderTimeoutError("The AI provider did not respond in time.")
        if isinstance(exc, openai.AuthenticationError):
            return ProviderAuthError("The AI provider rejected the server credentials.")
        if isinstance(exc, openai.PermissionDeniedError):
            return ProviderAuthError("The server credentials are not permitted to use the configured model.")
        if isinstance(exc, openai.RateLimitError):
            return ProviderRateLimitError("The AI provider is rate limiting requests. Please retry shortly.")
        if isinstance(exc, openai.NotFoundError):
            return ProviderConfigError("The configured AI model is not available to this account.")
        if isinstance(exc, (openai.BadRequestError, openai.UnprocessableEntityError)):
            msg = str(getattr(exc, "message", "")) or ""
            low = msg.lower()
            if "audio" in low or "file" in low or "format" in low:
                return InvalidInputError("The audio file could not be processed by the transcription service.")
            return InvalidModelOutputError("The AI provider rejected the request.")
        if isinstance(exc, (openai.LengthFinishReasonError, openai.ContentFilterFinishReasonError)):
            return InvalidModelOutputError("The AI provider returned an incomplete response.")
        if isinstance(exc, openai.APIConnectionError):
            return ProviderUnavailableError("The AI provider could not be reached.")
        if isinstance(exc, openai.InternalServerError):
            return ProviderUnavailableError("The AI provider is temporarily unavailable.")
        if isinstance(exc, openai.APIStatusError):
            status = getattr(exc, "status_code", 0) or 0
            if status >= 500:
                return ProviderUnavailableError("The AI provider is temporarily unavailable.")
            return InvalidModelOutputError("The AI provider rejected the request.")
        return ProviderUnavailableError("Unexpected AI provider failure.")

    def _retry_after(self, exc: Exception) -> float | None:
        resp = getattr(exc, "response", None)
        headers = getattr(resp, "headers", None)
        if not headers:
            return None
        try:
            val = headers.get("retry-after")
            return float(val) if val is not None else None
        except Exception:
            return None

    def _call(self, op: str, fn: Callable[[], T]) -> tuple[T, int, float]:
        attempts = 0
        start = time.perf_counter()
        last: NidaaAIError | None = None
        max_attempts = 1 + max(0, self.settings.max_retries)
        while attempts < max_attempts:
            attempts += 1
            try:
                return fn(), attempts, (time.perf_counter() - start) * 1000
            except Exception as exc:  # noqa: BLE001 - mapped below
                mapped = self._map_exception(exc)
                last = mapped
                log.warning("provider op=%s attempt=%d failed code=%s", op, attempts, mapped.code)
                if not mapped.retryable or attempts >= max_attempts:
                    break
                delay = min(
                    self.settings.backoff_max_seconds,
                    self.settings.backoff_base_seconds * (2 ** (attempts - 1)),
                ) + random.uniform(0, 0.25)
                ra = self._retry_after(exc)
                if ra is not None:
                    delay = min(self.settings.backoff_max_seconds, max(delay, ra))
                self._sleep(delay)
        assert last is not None
        setattr(last, "attempts", attempts)
        raise last

    # ------------------------------------------------------------- operations
    def analyze(self, *, instructions: str, user_input: str, schema: type[T]) -> ProviderResult:
        model = self.settings.text_model
        kwargs: dict[str, Any] = dict(
            model=model,
            instructions=instructions,
            input=user_input,
            text_format=schema,
            store=False,
            max_output_tokens=2500,
        )
        if _is_reasoning_model(model):
            if self.settings.reasoning_effort:
                kwargs["reasoning"] = {"effort": self.settings.reasoning_effort}
        else:
            kwargs["temperature"] = 0

        def run():
            return self.client.responses.parse(**kwargs)

        resp, attempts, latency = self._call("analyze", run)
        parsed = getattr(resp, "output_parsed", None)
        if parsed is None:
            raise InvalidModelOutputError("The AI provider returned no structured result.")
        usage = getattr(resp, "usage", None)
        return ProviderResult(
            value=parsed,
            input_tokens=int(getattr(usage, "input_tokens", 0) or 0),
            output_tokens=int(getattr(usage, "output_tokens", 0) or 0),
            attempts=attempts,
            latency_ms=latency,
            model=getattr(resp, "model", model),
        )

    def transcribe(self, *, audio: bytes, filename: str, language_hint: str | None = None) -> ProviderResult:
        model = self.settings.transcription_model
        kwargs: dict[str, Any] = dict(
            model=model,
            file=(filename, audio),
            response_format="json",
            # Neutral prompt: naming a place/country biased noisy audio toward invented Arabic (v1 finding).
            prompt="Transcribe exactly what is said, in the spoken language. Do not translate. Do not guess unclear words.",
        )
        if model.startswith("gpt-4o") and "diarize" not in model:
            kwargs["include"] = ["logprobs"]
        if language_hint:
            kwargs["language"] = language_hint

        def run():
            return self.client.audio.transcriptions.create(**kwargs)

        resp, attempts, latency = self._call("transcribe", run)
        text = resp if isinstance(resp, str) else getattr(resp, "text", "")
        usage = getattr(resp, "usage", None)
        lps = [float(getattr(x, "logprob", 0.0)) for x in (getattr(resp, "logprobs", None) or []) if getattr(x, "logprob", None) is not None]
        return ProviderResult(
            avg_logprob=(sum(lps) / len(lps)) if lps else None,
            value=(text or "").strip(),
            input_tokens=int(getattr(usage, "input_tokens", 0) or 0) if usage else 0,
            output_tokens=int(getattr(usage, "output_tokens", 0) or 0) if usage else 0,
            attempts=attempts,
            latency_ms=latency,
            model=model,
        )

    def speak(self, *, text: str, voice: str = "alloy", instructions: str | None = None) -> bytes:
        """Optional TTS. Used to synthesise LABELLED evaluation audio."""
        kwargs: dict[str, Any] = dict(model=self.settings.tts_model, voice=voice, input=text, response_format="wav")
        if instructions:
            kwargs["instructions"] = instructions

        def run():
            return self.client.audio.speech.create(**kwargs)

        resp, _, _ = self._call("speak", run)
        return resp.read() if hasattr(resp, "read") else bytes(resp.content)

    def ping(self) -> dict:
        """Minimal connectivity check: lists the configured models."""
        out = {}
        for m in {self.settings.text_model, self.settings.transcription_model}:
            def run(mm=m):
                return self.client.models.retrieve(mm)

            try:
                r, _, lat = self._call("models.retrieve", run)
                out[m] = {"available": True, "id": getattr(r, "id", m), "latency_ms": round(lat, 1)}
            except NidaaAIError as e:
                out[m] = {"available": False, "code": e.code}
        return out
