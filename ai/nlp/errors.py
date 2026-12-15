"""Structured exceptions raised by ``analyze_assistance``.

Each exception carries a stable ``code`` and a suggested ``http_status`` that
Member 02 maps onto the shared error envelope::

    {"ok": false, "data": null, "error": {"code": <code>, "message": <message>}}

Status conventions follow Playbook V2: 400/422 input, 503 provider unavailable.
Messages are safe to show: they never contain the API key or visitor text.
"""
from __future__ import annotations


class NidaaAIError(Exception):
    code: str = "AI_ERROR"
    http_status: int = 500
    retryable: bool = False

    def __init__(self, message: str, *, code: str | None = None, http_status: int | None = None):
        super().__init__(message)
        self.message = message
        if code:
            self.code = code
        if http_status:
            self.http_status = http_status

    def to_envelope(self) -> dict:
        return {"ok": False, "data": None, "error": {"code": self.code, "message": self.message}}


class InvalidInputError(NidaaAIError):
    code = "INVALID_INPUT"
    http_status = 400


class UnsupportedAudioError(InvalidInputError):
    code = "INVALID_INPUT"
    http_status = 422


class AudioUnintelligibleError(InvalidInputError):
    """Audio decoded but no reliable speech was found (silence, noise, hallucination)."""

    code = "AUDIO_UNINTELLIGIBLE"
    http_status = 422


class ProviderUnavailableError(NidaaAIError):
    code = "PROVIDER_UNAVAILABLE"
    http_status = 503
    retryable = True


class ProviderTimeoutError(ProviderUnavailableError):
    code = "PROVIDER_TIMEOUT"
    http_status = 503


class ProviderRateLimitError(ProviderUnavailableError):
    code = "PROVIDER_RATE_LIMITED"
    http_status = 503


class ProviderAuthError(NidaaAIError):
    """Server-side credential problem. NOT the visitor's fault => 503, not 401."""

    code = "PROVIDER_AUTH_FAILED"
    http_status = 503


class ProviderConfigError(NidaaAIError):
    code = "PROVIDER_NOT_CONFIGURED"
    http_status = 503


class InvalidModelOutputError(NidaaAIError):
    code = "AI_OUTPUT_INVALID"
    http_status = 503
