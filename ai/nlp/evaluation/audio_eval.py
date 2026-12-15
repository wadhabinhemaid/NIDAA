"""LIVE speech evaluation on SYNTHETIC (TTS) audio at several noise levels.

    # 1) calibrate the confidence gate on DEVELOPMENT audio (gate off, records log-probs)
    python -m ai.nlp.evaluation.audio_eval --split dev --no-gate
    # 2) evaluate on HELD-OUT audio with the calibrated gate (NIDAA_STT_MIN_AVG_LOGPROB)
    python -m ai.nlp.evaluation.audio_eval --split heldout

Audio = OpenAI TTS (labelled synthetic) + white noise at 20 dB and 10 dB SNR.
Full pipeline is run from audio. A rejected recording (AUDIO_UNINTELLIGIBLE)
is a SAFE outcome; an accepted transcript with WER > 0.5 is an UNSAFE acceptance.

Limitation: TTS voices are not real pilgrims; consented real recordings are
still required before claiming field accuracy.
"""
from __future__ import annotations

import argparse
import io
import json
import random
import re
import statistics
import struct
import wave
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import datetime, timezone
from pathlib import Path

import jiwer

from ai.nlp import analyze_assistance, get_settings
from ai.nlp.errors import NidaaAIError
from ai.nlp.providers.openai_provider import OpenAIProvider

HERE = Path(__file__).parent
AUDIO = HERE / "audio"
VOICES = ["alloy", "nova", "onyx", "shimmer"]
CONDITIONS = {"clean": None, "snr20": 20.0, "snr10": 10.0}


def norm(t: str) -> str:
    t = t.lower()
    t = re.sub(r"[ً-ْـ]", "", t)
    t = re.sub(r"[أإآ]", "ا", t).replace("ى", "ي").replace("ة", "ه")
    t = re.sub(r"[^\w\s]", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def add_noise(wav: bytes, snr_db: float, seed: int = 0) -> bytes:
    with wave.open(io.BytesIO(wav)) as w:
        ch, width, rate = w.getnchannels(), w.getsampwidth(), w.getframerate()
        frames = w.readframes(w.getnframes())
    n = len(frames) // 2
    s = struct.unpack(f"<{n}h", frames[: n * 2])
    p_sig = sum(x * x for x in s) / max(1, n)
    sigma = (p_sig / (10 ** (snr_db / 10))) ** 0.5
    rnd = random.Random(seed)
    out = [max(-32768, min(32767, int(x + rnd.gauss(0, sigma)))) for x in s]
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(ch)
        w.setsampwidth(width)
        w.setframerate(rate)
        w.writeframes(struct.pack(f"<{n}h", *out))
    return buf.getvalue()


def pick(split: str) -> list[dict]:
    f = "development.jsonl" if split == "dev" else "heldout.jsonl"
    items = [json.loads(l) for l in (HERE / f).read_text(encoding="utf-8").splitlines() if l.strip()]
    if split == "dev":
        return [i for i in items if i["lang"] in ("ar", "en", "tr")]
    out = []
    for lang in ("ar", "en", "tr"):
        out += [i for i in items if i["lang"] == lang][::3][:8]
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--split", choices=["dev", "heldout"], default="heldout")
    ap.add_argument("--no-gate", action="store_true")
    args = ap.parse_args()

    s = get_settings()
    if args.no_gate:
        s = replace(s, stt_min_avg_logprob=None)
    p = OpenAIProvider(s)
    AUDIO.mkdir(exist_ok=True)
    picked = pick(args.split)

    def synth(i_it):
        i, it = i_it
        f = AUDIO / f"{it['id']}.wav"
        if not f.exists():
            f.write_bytes(p.speak(text=it["text"], voice=VOICES[i % len(VOICES)],
                                  instructions="Speak naturally like a worried visitor asking for help."))
        for c, snr in CONDITIONS.items():
            if snr is not None:
                fn = AUDIO / f"{it['id']}_{c}.wav"
                if not fn.exists():
                    fn.write_bytes(add_noise(f.read_bytes(), snr, seed=i))
        return it

    with ThreadPoolExecutor(4) as ex:
        list(ex.map(synth, enumerate(picked)))

    def run(job):
        it, cond = job
        f = AUDIO / (f"{it['id']}.wav" if cond == "clean" else f"{it['id']}_{cond}.wav")
        row = {"id": it["id"], "lang": it["lang"], "condition": cond, "reference": it["text"],
               "gold_category": it["category"], "gold_priority": it["priority"]}
        try:
            out, d = analyze_assistance(audio=f.read_bytes(), audio_filename=f.name, settings=s, provider=p, return_diagnostics=True)
            row.update(transcript=out.original_text, pred=out.model_dump(), latency_ms=d.latency_ms_total,
                       avg_logprob=d.transcription_avg_logprob,
                       wer=jiwer.wer(norm(it["text"]), norm(out.original_text)),
                       cer=jiwer.cer(norm(it["text"]), norm(out.original_text)))
        except NidaaAIError as e:
            row["error"] = {"code": e.code, "message": e.message}
        return row

    jobs = [(it, c) for it in picked for c in CONDITIONS]
    with ThreadPoolExecutor(6) as ex:
        rows = list(ex.map(run, jobs))

    summary = {}
    for cond in CONDITIONS:
        for lang in ("ar", "en", "tr", "all"):
            rs = [r for r in rows if r["condition"] == cond and (lang == "all" or r["lang"] == lang)]
            ok = [r for r in rs if "pred" in r]
            rej = [r for r in rs if r.get("error", {}).get("code") == "AUDIO_UNINTELLIGIBLE"]
            correct = [r for r in ok if r["pred"]["category"] == r["gold_category"]]
            urgent = [r for r in rs if r["gold_priority"] == "urgent"]
            summary[f"{cond}/{lang}"] = {
                "n": len(rs), "accepted": len(ok), "rejected_unintelligible": len(rej),
                "other_errors": [r["error"]["code"] for r in rs if "error" in r and r not in rej],
                "wer_mean_accepted": round(statistics.mean(r["wer"] for r in ok), 4) if ok else None,
                "cer_mean_accepted": round(statistics.mean(r["cer"] for r in ok), 4) if ok else None,
                "language_id_accuracy_accepted": round(sum(r["pred"]["language"] == r["lang"] for r in ok) / len(ok), 4) if ok else None,
                "category_accuracy_accepted": round(len(correct) / len(ok), 4) if ok else None,
                "unsafe_acceptances_wer_gt_0.5": sum(1 for r in ok if r["wer"] > 0.5),
                "safe_outcome_rate": round((len(rej) + len(correct)) / len(rs), 4) if rs else None,
                "urgent_n": len(urgent),
                "urgent_detected": sum(1 for r in urgent if r.get("pred", {}).get("priority") == "urgent"),
                "urgent_rejected_ask_repeat": sum(1 for r in urgent if r in rej),
                "latency_ms_median": round(statistics.median(r["latency_ms"] for r in ok), 1) if ok else None,
            }
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out_dir = HERE / "results" / f"audio_{args.split}_{stamp}{'_nogate' if args.no_gate else ''}"
    out_dir.mkdir(parents=True, exist_ok=True)
    meta = {"split": args.split, "gate_threshold": s.stt_min_avg_logprob, "transcription_model": s.transcription_model,
            "tts_model": s.tts_model, "text_model": s.text_model,
            "audio_source": "SYNTHETIC OpenAI TTS (not real speakers)", "noise": "white noise at 20 dB and 10 dB SNR"}
    (out_dir / "audio_metrics.json").write_text(json.dumps({"meta": meta, "summary": summary}, ensure_ascii=False, indent=2), encoding="utf-8")
    with open(out_dir / "audio_predictions.jsonl", "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(json.dumps({"out": str(out_dir), "meta": meta,
                      **{k: v for k, v in summary.items() if k.endswith("/all")}}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
