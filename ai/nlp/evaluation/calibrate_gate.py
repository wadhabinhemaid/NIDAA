"""Choose the speech confidence threshold from a DEV audio run (gate off).

    python -m ai.nlp.evaluation.calibrate_gate <results/audio_dev_..._nogate>

Prints every accepted item sorted by mean log-prob, then for candidate
thresholds: how many good transcripts would be rejected (cost) and how many
unsafe ones (WER > 0.5) would still pass (risk). Saves calibration.json.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path


def main() -> None:
    d = Path(sys.argv[1])
    rows = [json.loads(l) for l in (d / "audio_predictions.jsonl").read_text(encoding="utf-8").splitlines() if l.strip()]
    rows = [r for r in rows if "pred" in r and r.get("avg_logprob") is not None]
    rows.sort(key=lambda r: r["avg_logprob"])
    for r in rows:
        print(f"{r['avg_logprob']:8.3f}  {r['condition']:6s} {r['lang']}  wer={r['wer']:.2f}  cat_ok={r['pred']['category'] == r['gold_category']}")
    table = []
    for t in [x / 100 for x in range(-100, 0, 5)]:
        good_rejected = sum(1 for r in rows if r["avg_logprob"] < t and r["wer"] <= 0.5)
        bad_passed = sum(1 for r in rows if r["avg_logprob"] >= t and r["wer"] > 0.5)
        clean_rejected = sum(1 for r in rows if r["avg_logprob"] < t and r["condition"] == "clean")
        table.append({"threshold": t, "good_rejected": good_rejected, "unsafe_passed": bad_passed, "clean_rejected": clean_rejected})
    print("\nthreshold  good_rejected  unsafe_passed  clean_rejected")
    for row in table:
        print(f"{row['threshold']:9.2f}  {row['good_rejected']:13d}  {row['unsafe_passed']:13d}  {row['clean_rejected']:14d}")
    (d / "calibration.json").write_text(json.dumps({"n": len(rows), "table": table}, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
