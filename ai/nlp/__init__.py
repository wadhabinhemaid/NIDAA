"""NIDAA Member 01 — AI & Language Intelligence Engine.

    from ai.nlp import analyze_assistance
    result = analyze_assistance(text="Kayboldum")
    result.model_dump()   # -> public assistance object (8 fields)
"""
from .config import PROMPT_VERSION, Settings, get_settings
from .errors import (
    AudioUnintelligibleError,
    InvalidInputError,
    InvalidModelOutputError,
    NidaaAIError,
    ProviderAuthError,
    ProviderConfigError,
    ProviderRateLimitError,
    ProviderTimeoutError,
    ProviderUnavailableError,
    UnsupportedAudioError,
)
from .schemas import Assistance, ContextTurn, Diagnostics, LocationContext
from .service import analyze_assistance, analyze_assistance_async

__all__ = [
    "analyze_assistance", "analyze_assistance_async", "Assistance", "LocationContext", "ContextTurn",
    "Diagnostics", "Settings", "get_settings", "PROMPT_VERSION", "NidaaAIError", "InvalidInputError",
    "UnsupportedAudioError", "AudioUnintelligibleError", "ProviderUnavailableError", "ProviderTimeoutError",
    "ProviderRateLimitError", "ProviderAuthError", "ProviderConfigError", "InvalidModelOutputError",
]
__version__ = "1.0.0"
