"""Public entry point: ``analyze_assistance``.

Pipeline
    1. validate request            (local, deterministic)
    2. transcribe audio if needed  (OpenAI speech-to-text)
    3. structured understanding    (ONE OpenAI Structured Outputs call)
    4. validate language/translation/category/route (deterministic)
    5. priority safety floor       (deterministic, can only raise)
    6. reply safety validation + emergency guidance (deterministic)
    7. return the public ``Assistance`` object (Pydantic-validated)

Member 02 owns the HTTP endpoint ``POST /api/v1/assistance/analyze`` and wraps
the result in the shared envelope. This module never claims dispatch, never
produces coordinates and never returns secrets.
"""
from __future__ import annotations

import asyncio
import time
from typing import Any, Iterable, Mapping, Optional, Union

from pydantic import ValidationError

from .config import PROMPT_VERSION, Settings, get_settings
from .errors import (
    AudioUnintelligibleError,
    InvalidInputError,
    InvalidModelOutputError,
    NidaaAIError,
    ProviderConfigError,
)
from .logging_utils import get_logger
from .modules import classification, clarification, language_detection, priority as priority_mod
from .modules import response_generation, routing, transcription, translation, understanding, validation
from .schemas import Assistance, AssistanceResult, ContextTurn, Diagnostics, LocationContext, ModelAnalysis

log = get_logger("service")

_REPAIR_HINT = (
    "\n\nIMPORTANT: your previous answer failed validation. Return ONLY values from the allowed enums, "
    "a faithful Arabic translation in Arabic script, and a reply in REPLY_LANGUAGE."
)


def _get_provider(settings: Settings, provider: Any | None):
    if provider is not None:
        return provider
    if settings.ai_provider == "fixture":
        if not settings.demo_mode:
            raise ProviderConfigError("AI_PROVIDER=fixture is only allowed when DEMO_MODE=true.")
        from .providers.fixture_provider import FixtureProvider

        return FixtureProvider(settings)
    if settings.ai_provider != "openai":
        raise ProviderConfigError(f"Unknown AI_PROVIDER '{settings.ai_provider}'.")
    from .providers.openai_provider import OpenAIProvider

    return OpenAIProvider(settings)


def warm_up() -> None:
    """Do the first request's one-off work ahead of time: import the OpenAI SDK, read the prompt
    and emergency guidance, build a client. Makes NO API call (no cost, nothing sent).

    Measured 2026-12-16: the first analysis in a fresh process took 8.5 s against 2.2 s warm; in the
    backend, next to CLIP, the first visitor's request hit the 15 s limit and got a 503 (E2E S01).
    """
    from .modules import response_generation, understanding

    understanding.system_prompt()
    response_generation.emergency_config()
    settings = get_settings()
    if settings.ai_provider == "openai" and settings.openai_api_key:
        from .providers.openai_provider import OpenAIProvider

        OpenAIProvider(settings)


def _coerce_context(context: Optional[Iterable[Any]], settings: Settings) -> list[ContextTurn]:
    if not context:
        return []
    turns: list[ContextTurn] = []
    try:
        for t in list(context)[-settings.max_context_turns:]:
            turns.append(t if isinstance(t, ContextTurn) else ContextTurn.model_validate(t))
    except ValidationError as exc:
        raise InvalidInputError("The conversation context is malformed.") from exc
    return turns


def _coerce_location(location: Optional[Union[LocationContext, Mapping[str, Any]]]) -> Optional[LocationContext]:
    if location is None:
        return None
    if isinstance(location, LocationContext):
        return location
    try:
        return LocationContext.model_validate(dict(location))
    except ValidationError as exc:
        raise InvalidInputError("The location object does not match the approved contract.") from exc


def _reply_script_ok(reply: str, lang: str) -> bool:
    ratio = language_detection.arabic_script_ratio(reply)
    if lang in language_detection.ARABIC_SCRIPT_LANGS:
        return ratio >= 0.5
    if lang in ("en", "tr", "id", "fr", "ms", "es", "de"):
        return ratio <= 0.2
    return True


def _estimate_cost(settings: Settings, d: Diagnostics) -> Optional[float]:
    if settings.price_text_input_per_1m is None or settings.price_text_output_per_1m is None:
        return None
    cost = d.input_tokens / 1e6 * settings.price_text_input_per_1m + d.output_tokens / 1e6 * settings.price_text_output_per_1m
    if d.audio_seconds and settings.price_transcription_per_minute is not None:
        cost += d.audio_seconds / 60.0 * settings.price_transcription_per_minute
    return round(cost, 6)


def analyze_assistance(
    text: Optional[str] = None,
    audio: Optional[bytes] = None,
    language: Optional[str] = None,
    *,
    audio_filename: Optional[str] = None,
    context: Optional[Iterable[Any]] = None,
    location: Optional[Union[LocationContext, Mapping[str, Any]]] = None,
    provider: Any = None,
    settings: Optional[Settings] = None,
    return_diagnostics: bool = False,
) -> Union[Assistance, tuple[Assistance, Diagnostics]]:
    """Analyse one visitor assistance request.

    Args:
        text: visitor's typed message. Mutually exclusive with ``audio``.
        audio: raw audio bytes (wav/mp3/m4a/mp4/ogg/webm/flac). Mutually exclusive with ``text``.
        language: optional visitor language preference (ISO 639-1). Used for the reply language
            and as a transcription hint. The returned ``language`` is the DETECTED language.
        audio_filename: original upload filename (extension is validated).
        context: optional earlier turns of the SAME session: ``[{"role": "visitor"|"assistant", "text": "..."}]``.
        location: optional approved location object from Member 05 (context only).
        provider / settings: dependency injection for tests and the backend.
        return_diagnostics: also return private ``Diagnostics`` (evaluation only; never public).

    Returns:
        ``Assistance`` (public contract) or ``(Assistance, Diagnostics)``.

    Raises:
        InvalidInputError, UnsupportedAudioError, AudioUnintelligibleError (4xx);
        ProviderUnavailableError, ProviderTimeoutError, ProviderRateLimitError,
        ProviderAuthError, ProviderConfigError, InvalidModelOutputError (503).
    """
    settings = settings or get_settings()
    t0 = time.perf_counter()
    diag = Diagnostics(prompt_version=PROMPT_VERSION, text_model=settings.text_model)

    # ---------------------------------------------------------- 1. validation
    has_text = text is not None and str(text).strip() != ""
    has_audio = audio is not None and len(audio) > 0
    if has_text and has_audio:
        raise InvalidInputError("Provide either text or audio, not both.")
    if not has_text and not has_audio:
        if audio is not None:
            raise InvalidInputError("The audio file is empty.")
        raise InvalidInputError("The request is empty. Please type or record what help you need.")
    if has_text:
        text = str(text).strip()
        if len(text) > settings.max_text_chars:
            raise InvalidInputError(f"The message is too long (max {settings.max_text_chars} characters).")
    pref = language_detection.normalize_code(language) if language else None
    if language and pref is None:
        raise InvalidInputError("The language preference must be an ISO 639-1 code such as 'ar', 'en' or 'tr'.")
    turns = _coerce_context(context, settings)
    loc = _coerce_location(location)

    prov = _get_provider(settings, provider)
    diag.mode = "fixture" if getattr(prov, "name", "") == "fixture" else ("live" if getattr(prov, "name", "") == "openai" else "mock")

    # ------------------------------------------------------- 2. transcription
    if has_audio:
        try:
            info = transcription.validate_audio(audio, audio_filename, settings)
            diag.input_type = "audio"
            diag.audio_seconds = info.seconds
            diag.transcription_model = settings.transcription_model
            tr = prov.transcribe(audio=audio, filename=transcription.safe_filename(audio_filename, info.fmt), language_hint=pref)
            diag.latency_ms_transcription = tr.latency_ms
            diag.provider_attempts += tr.attempts
            diag.transcription_avg_logprob = getattr(tr, "avg_logprob", None)
            diag.transcript = tr.value
            text = transcription.check_transcript(tr.value)
            transcription.check_confidence(diag.transcription_avg_logprob, settings.stt_min_avg_logprob)
        except AudioUnintelligibleError as exc:
            # The visitor reads this message: give it in their language, with emergency guidance.
            log.info("audio rejected: %s", exc.message.split(".")[0])
            raise AudioUnintelligibleError(response_generation.unclear_audio_message(pref)) from exc
        diag.transcript = text

    original_text: str = text  # preserved verbatim; never taken from the model

    # --------------------------------------------- 3. structured understanding
    user_input = understanding.build_user_input(original_text, pref, turns, loc)
    instructions = understanding.system_prompt()
    analysis: ModelAnalysis | None = None
    last_err: Exception | None = None
    for attempt in range(2):  # 1 call + at most 1 repair call on invalid output
        try:
            res = prov.analyze(
                instructions=instructions + (_REPAIR_HINT if attempt else ""),
                user_input=user_input,
                schema=ModelAnalysis,
            )
        except NidaaAIError as exc:
            if analysis is not None:  # repair call failed: keep the first usable analysis
                diag.safeguards.append(f"repair_call_failed:{exc.code}")
                break
            if isinstance(exc, InvalidModelOutputError):
                last_err = exc
                continue
            raise
        diag.provider_attempts += res.attempts
        diag.latency_ms_analysis += res.latency_ms
        diag.input_tokens += res.input_tokens
        diag.output_tokens += res.output_tokens
        if res.model:
            diag.text_model = res.model
        try:
            candidate = res.value if isinstance(res.value, ModelAnalysis) else ModelAnalysis.model_validate(res.value)
        except ValidationError as exc:
            last_err = exc
            diag.safeguards.append("model_output_schema_invalid")
            continue
        if not candidate.arabic_text.strip() or not candidate.reply.strip():
            last_err = InvalidModelOutputError("empty fields")
            diag.safeguards.append("model_output_empty_fields")
            continue
        if (
            attempt == 0
            and language_detection.normalize_code(candidate.language) != "ar"
            and not translation.looks_like_arabic(candidate.arabic_text)
        ):
            # Partial / untranslated Arabic: one repair call, then accept with a review flag.
            diag.safeguards.append("translation_repair_requested")
            analysis = candidate
            continue
        analysis = candidate
        break
    if analysis is None:
        if isinstance(last_err, NidaaAIError) and not isinstance(last_err, InvalidModelOutputError):
            raise last_err
        raise InvalidModelOutputError("The AI service returned an invalid analysis. Please try again.")
    diag.model_raw = analysis.model_dump()

    safeguards: list[str] = list(diag.safeguards)

    # ------------------------------------------- 4. language / translation
    detected, notes = language_detection.reconcile(analysis.language, original_text)
    safeguards += notes
    reply_lang = language_detection.choose_reply_language(pref, detected)

    arabic_text = analysis.arabic_text.strip()
    tr_issues = translation.check_translation(original_text, arabic_text, detected)
    if detected == "ar" and "arabic_text_not_arabic" in tr_issues:
        arabic_text = original_text
        tr_issues = [i for i in tr_issues if i != "arabic_text_not_arabic"]
        safeguards.append("arabic_text_replaced_by_original_arabic")
    safeguards += [f"translation:{i}" for i in tr_issues]
    at_issues = validation.validate_arabic_text(arabic_text, original_text)
    if at_issues:
        safeguards += at_issues
        arabic_text = "[تمت إزالة محتوى غير آمن من الترجمة — يلزم مراجعة بشرية] " + (
            original_text if detected == "ar" else ""
        )

    # ------------------------------------------------ 5. category/priority/route
    category, notes = classification.finalize_category(analysis)
    safeguards += notes
    floor_text = " ".join([original_text] + [t.text for t in turns if t.role == "visitor"])
    priority, notes = priority_mod.apply_priority_floor(floor_text, analysis.priority, analysis.danger_signals)
    safeguards += notes
    route, notes = routing.recommend_route(category, analysis.route)
    safeguards += notes

    # ----------------------------------------------------------- 6. reply
    reply = analysis.reply.strip()
    reply_issues = validation.validate_reply(
        reply, response_generation.emergency_numbers(), original_text
    )
    if not _reply_script_ok(reply, reply_lang):
        reply_issues.append("reply_wrong_language")
    if reply_issues:
        safeguards += reply_issues
        if analysis.injection_attempt and category == "other":
            reply = clarification.scope_only_reply(reply_lang)
        elif analysis.is_ambiguous and category == "other":
            reply = clarification.clarification_question(reply_lang)
        else:
            reply = response_generation.safe_reply(reply_lang, category)
    if priority == "urgent":
        reply = response_generation.with_emergency_guidance(reply, reply_lang)
        safeguards.append("emergency_guidance_added")

    review_flags = [s for s in safeguards if s.startswith(("reply_", "translation:", "arabic_text_", "category_", "priority_floor_urgent"))]
    needs_review = classification.decide_needs_review(analysis, category, priority, review_flags)

    # ------------------------------------------------------- 7. public object
    result = Assistance(
        original_text=original_text,
        language=detected if len(detected) in (2, 3) else "und",
        arabic_text=arabic_text,
        category=category,
        priority=priority,
        route=route,
        reply=reply,
        needs_review=needs_review,
    )
    assert routing.is_consistent(result.category, result.route)

    diag.safeguards = safeguards
    diag.latency_ms_total = (time.perf_counter() - t0) * 1000
    diag.estimated_cost_usd = _estimate_cost(settings, diag)
    log.info(
        "analyzed input_type=%s lang=%s category=%s priority=%s route=%s review=%s safeguards=%d latency_ms=%.0f",
        diag.input_type, result.language, result.category, result.priority, result.route,
        result.needs_review, len(safeguards), diag.latency_ms_total,
    )
    public = AssistanceResult(result.model_dump())
    return (public, diag) if return_diagnostics else public


async def analyze_assistance_async(*args: Any, **kwargs: Any):
    """Async wrapper for FastAPI. Runs the sync pipeline in a worker thread.

    Cancelling the awaiting task stops waiting immediately; an in-flight HTTP
    call to OpenAI is bounded by OPENAI_TIMEOUT_SECONDS.
    """
    return await asyncio.to_thread(analyze_assistance, *args, **kwargs)
