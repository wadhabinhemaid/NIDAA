"""Measure accuracy on held-out images (REAL inference, no fixtures).

    python -m ai.vision.evaluate

Expects data/test/<landmark_id>/*.jpg for known places and
data/test/unknown/*.jpg for places NOT in the catalogue.
Reports Top-1, correct rejection, false accepts, latency, and a threshold
sweep to pick NIDAA_VISION_THRESHOLD. Writes reports/eval_<UTC>.md + .json.
"""
from __future__ import annotations

import json
import statistics
import sys
import time
from dataclasses import replace
from datetime import datetime, timezone

from .config import INDEX_PATH, LANDMARKS_PATH, REPORTS_DIR, TEST_DIR, VisionConfig
from .embedder import ClipEmbedder
from .engine import VisionEngine
from .index import ReferenceIndex, list_images, load_landmarks, open_rgb


def compute_metrics(rows: list[dict], threshold: float) -> dict:
    known = [r for r in rows if r["expected"] != "unknown"]
    unknown = [r for r in rows if r["expected"] == "unknown"]

    def pred(r):
        return r["top1"] if r["top1_sim"] is not None and r["top1_sim"] >= threshold else "unknown"

    top1_raw = sum(r["top1"] == r["expected"] for r in known)
    accepted_ok = sum(pred(r) == r["expected"] for r in known)
    wrong_accept = sum(pred(r) not in ("unknown", r["expected"]) for r in known)
    rejected_ok = sum(pred(r) == "unknown" for r in unknown)
    return {
        "threshold": threshold,
        "known_images": len(known),
        "unknown_images": len(unknown),
        "top1_raw": top1_raw / len(known) if known else None,
        "top1_accepted": accepted_ok / len(known) if known else None,
        "known_wrong_accept": wrong_accept,
        "known_false_reject": sum(pred(r) == "unknown" for r in known),
        "correct_rejection": rejected_ok / len(unknown) if unknown else None,
        "unknown_false_accept": len(unknown) - rejected_ok,
    }


def _pct(x):
    return "n/a" if x is None else f"{x * 100:.1f}%"


def gps_eval(engine, landmarks, folders, offset_deg: float = 0.0015) -> dict:
    """Simulate a visitor standing ~150 m north of the true landmark and check
    whether fused results are correct. Known images only (we have no true GPS
    for the unknown-place photos)."""
    total = correct = wrong = 0
    for d in folders:
        if d.name not in landmarks:
            continue
        lm = landmarks[d.name]
        for p in list_images(d):
            out = engine.analyze(p.read_bytes(), lm.lat + offset_deg, lm.lng)
            total += 1
            if out["status"] == "matched":
                correct += out["landmark_id"] == d.name
                wrong += out["landmark_id"] != d.name
    return {"known_images": total, "fused_correct": correct / total if total else None,
            "fused_wrong": wrong, "fallback_to_gps": total - correct - wrong}


def main() -> int:
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--gps", action="store_true",
                    help="also measure image+GPS fusion with simulated visitor GPS")
    args = ap.parse_args()
    cfg = VisionConfig()
    landmarks = load_landmarks(LANDMARKS_PATH)
    engine = VisionEngine(ReferenceIndex.load(INDEX_PATH), landmarks,
                          ClipEmbedder(cfg.model_name), replace(cfg, top_k=len(landmarks)))

    folders = [d for d in sorted(TEST_DIR.glob("*")) if d.is_dir()]
    if not folders:
        print(f"No test images under {TEST_DIR}")
        return 2

    engine.analyze(open_rgb(list_images(folders[0])[0]))  # warm-up (model load)
    rows = []
    for d in folders:
        expected = d.name if d.name in landmarks else "unknown"
        for p in list_images(d):
            raw = p.read_bytes()
            t0 = time.perf_counter()
            out = engine.analyze(raw)
            ms = (time.perf_counter() - t0) * 1000
            c = out["candidates"][0] if out["candidates"] else None
            rows.append({"file": f"{d.name}/{p.name}", "expected": expected,
                         "top1": c["landmark_id"] if c else None,
                         "top1_sim": c["similarity"] if c else None,
                         "status": out["status"], "latency_ms": round(ms, 1)})
            print(f"{rows[-1]['file']:<40} exp={expected:<18} top1={rows[-1]['top1']:<18} "
                  f"sim={rows[-1]['top1_sim']} -> {out['status']} ({ms:.0f} ms)")

    lat = sorted(r["latency_ms"] for r in rows)
    latency = {"mean_ms": round(statistics.mean(lat), 1),
               "p95_ms": lat[min(len(lat) - 1, int(0.95 * len(lat)))]}
    current = compute_metrics(rows, cfg.similarity_threshold)
    sweep = [compute_metrics(rows, t / 100) for t in range(70, 96)]

    fused = gps_eval(engine, landmarks, folders) if args.gps else None

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    (REPORTS_DIR / f"eval_{stamp}.json").write_text(json.dumps(
        {"generated_utc": stamp, "model": cfg.model_name, "current": current,
         "latency": latency, "fused_gps_simulated": fused, "sweep": sweep, "rows": rows}, indent=2, ensure_ascii=False),
        encoding="utf-8")

    lines = [f"# Vision evaluation {stamp} (real CLIP inference)", "",
             f"Model: `{cfg.model_name}` - threshold {cfg.similarity_threshold}", "",
             f"- Known images: {current['known_images']}, unknown images: {current['unknown_images']}",
             f"- Top-1 (raw nearest landmark): {_pct(current['top1_raw'])}",
             f"- Top-1 accepted at threshold: {_pct(current['top1_accepted'])}",
             f"- Known images wrongly accepted as another landmark: {current['known_wrong_accept']}",
             f"- Correct rejection of unknown places: {_pct(current['correct_rejection'])}",
             f"- Latency (warm, CPU/GPU as run): mean {latency['mean_ms']} ms, p95 {latency['p95_ms']} ms",
             *([f"- With simulated visitor GPS (~150 m from landmark): correct {_pct(fused['fused_correct'])}, "
                f"wrong landmark {fused['fused_wrong']}, fell back to GPS-only {fused['fallback_to_gps']}"]
               if fused else []),
             "", "Similarity is cosine similarity, not a calibrated probability.", "",
             "## Threshold sweep", "",
             "| thr | top1 accepted | wrong accept | correct rejection | unknown false accept |",
             "|---|---|---|---|---|"]
    for m in sweep:
        lines.append(f"| {m['threshold']:.2f} | {_pct(m['top1_accepted'])} | "
                     f"{m['known_wrong_accept']} | {_pct(m['correct_rejection'])} | "
                     f"{m['unknown_false_accept']} |")
    md = REPORTS_DIR / f"eval_{stamp}.md"
    md.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines[:11 if fused else 10]))
    print(f"\nReport: {md}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
