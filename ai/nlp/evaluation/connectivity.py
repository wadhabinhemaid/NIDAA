"""Minimal LIVE connectivity test (run before any expensive evaluation).

    python -m ai.nlp.evaluation.connectivity

Checks: authentication, model availability, one Structured Outputs inference,
one TTS clip, and one transcription of that clip. Never prints the key.
"""
from __future__ import annotations

import json
import time
from pathlib import Path

from ai.nlp import analyze_assistance, get_settings
from ai.nlp.errors import NidaaAIError
from ai.nlp.providers.openai_provider import OpenAIProvider


def main() -> None:
    s = get_settings()
    report: dict = {"settings": repr(s), "checks": {}}
    try:
        p = OpenAIProvider(s)
    except NidaaAIError as e:
        report["checks"]["auth_config"] = {"ok": False, "code": e.code}
        print(json.dumps(report, indent=1))
        return
    report["checks"]["models"] = p.ping()
    try:
        t = time.perf_counter()
        out, d = analyze_assistance(text="Kayboldum", provider=p, settings=s, return_diagnostics=True)
        report["checks"]["structured_inference"] = {"ok": True, "result": out.model_dump(), "model": d.text_model,
                                                    "latency_ms": round((time.perf_counter() - t) * 1000)}
    except NidaaAIError as e:
        report["checks"]["structured_inference"] = {"ok": False, "code": e.code, "message": e.message}
    try:
        wav = p.speak(text="I lost my group near gate 12.", voice="alloy")
        Path(__file__).with_name("audio").mkdir(exist_ok=True)
        tr = p.transcribe(audio=wav, filename="probe.wav")
        report["checks"]["tts"] = {"ok": True, "bytes": len(wav), "model": s.tts_model}
        report["checks"]["transcription"] = {"ok": True, "text": tr.value, "model": s.transcription_model}
    except NidaaAIError as e:
        report["checks"]["audio"] = {"ok": False, "code": e.code, "message": e.message}
    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
