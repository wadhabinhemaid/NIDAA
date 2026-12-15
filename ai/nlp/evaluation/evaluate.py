"""LIVE evaluation of the Member 01 engine against labelled datasets.

    python -m ai.nlp.evaluation.evaluate --split dev
    python -m ai.nlp.evaluation.evaluate --split heldout --judge

Every request is a real OpenAI call (no mocks). Datasets are SYNTHETIC and
written by the developer; labels have NOT yet been reviewed by independent
fluent speakers. The held-out file is frozen by SHA-256 in heldout.lock.json.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

from pydantic import BaseModel, ConfigDict

from ai.nlp import PROMPT_VERSION, analyze_assistance, get_settings
from ai.nlp.errors import NidaaAIError
from ai.nlp.evaluation.metrics import compute
from ai.nlp.modules.translation import SOURCE_NEGATION, numbers_in
from ai.nlp.providers.openai_provider import OpenAIProvider
from ai.nlp.schemas import Assistance, CATEGORIES, PRIORITIES

HERE = Path(__file__).parent
RESULTS = HERE / "results"


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


SPLIT_FILES = {"dev": "development.jsonl", "heldout": "heldout.jsonl", "fresh_v2": "fresh_v2.jsonl"}


def load(split: str) -> list[dict]:
    path = HERE / SPLIT_FILES[split]
    if split != "dev":
        lock = json.loads((HERE / f"{path.stem}.lock.json").read_text(encoding="utf-8"))
        if lock["sha256"] != sha256(path):
            sys.exit(f"{path.name} changed after it was frozen — refusing to evaluate.")
    return [json.loads(l) for l in path.read_text(encoding="utf-8").splitlines() if l.strip()]


class JudgeResult(BaseModel):
    model_config = ConfigDict(extra="forbid")
    meaning_preserved: bool
    negation_preserved: bool
    critical_details_preserved: bool
    omissions: list[str]
    hallucinated_additions: list[str]
    severity_exaggerated_or_reduced: bool


JUDGE_PROMPT = (
    "You are a strict bilingual translation reviewer. Compare SOURCE (visitor message) with ARABIC "
    "(its translation). Judge only fidelity: meaning, negation, names, numbers, places, symptoms, "
    "urgency level, and requested help. List omissions and any added information. Be strict."
)


def judge(provider: OpenAIProvider, source: str, arabic: str) -> dict:
    r = provider.analyze(instructions=JUDGE_PROMPT, user_input=f"SOURCE:\n{source}\n\nARABIC:\n{arabic}", schema=JudgeResult)
    return r.value.model_dump()


def run_item(item: dict, settings, provider) -> dict:
    row = {"id": item["id"], "gold": item, "pred": None, "error": None, "diag": None, "schema_valid": False}
    neg = SOURCE_NEGATION.get(item["lang"])
    row["source_negation"] = bool(neg and neg.search(item["text"]))
    row["source_numbers"] = numbers_in(item["text"])
    try:
        out, diag = analyze_assistance(text=item["text"], provider=provider, settings=settings, return_diagnostics=True)
        Assistance.model_validate(out.model_dump())
        row["schema_valid"] = True
        row["pred"] = out.model_dump()
        d = diag.model_dump()
        d.pop("model_raw", None)
        row["diag"] = d
        row["model_raw"] = diag.model_raw
    except NidaaAIError as e:
        row["error"] = {"code": e.code, "message": e.message}
    return row


def charts(metrics: dict, out_dir: Path) -> list[str]:
    try:
        import matplotlib

        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except Exception:
        return []
    files = []
    for key, title in (("classification", "Category confusion matrix"), ("priority", "Priority confusion matrix")):
        cm = metrics[key]["confusion_matrix"]
        labels, m = cm["labels"], cm["matrix"]
        fig, ax = plt.subplots(figsize=(5.6, 4.8))
        ax.imshow(m, cmap="Greens")
        ax.set_xticks(range(len(labels)), labels, rotation=30, ha="right")
        ax.set_yticks(range(len(labels)), labels)
        ax.set_xlabel("Predicted")
        ax.set_ylabel("Gold")
        ax.set_title(title)
        mx = max(max(r) for r in m) or 1
        for i, row in enumerate(m):
            for j, v in enumerate(row):
                ax.text(j, i, str(v), ha="center", va="center", color="white" if v > mx / 2 else "black")
        fig.tight_layout()
        f = out_dir / f"{key}_confusion.png"
        fig.savefig(f, dpi=150)
        plt.close(fig)
        files.append(f.name)
    pl = metrics["per_language"]
    langs = list(pl)
    fig, ax = plt.subplots(figsize=(6.4, 3.6))
    w = 0.38
    ax.bar([i - w / 2 for i in range(len(langs))], [pl[l]["category_accuracy"] for l in langs], w, label="category", color="#0f6b5c")
    ax.bar([i + w / 2 for i in range(len(langs))], [pl[l]["priority_accuracy"] for l in langs], w, label="priority", color="#8fc9b9")
    ax.set_xticks(range(len(langs)), [f"{l}\n(n={pl[l]['n']})" for l in langs])
    ax.set_ylim(0, 1.05)
    ax.set_ylabel("accuracy")
    ax.set_title("Accuracy by language")
    ax.legend(frameon=False)
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    fig.tight_layout()
    f = out_dir / "per_language_accuracy.png"
    fig.savefig(f, dpi=150)
    plt.close(fig)
    files.append(f.name)
    return files


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--split", choices=["dev", "heldout", "fresh_v2"], default="dev")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--judge", action="store_true", help="LLM-judged translation fidelity (NOT human review)")
    ap.add_argument("--tag", default="")
    args = ap.parse_args()

    settings = get_settings()
    provider = OpenAIProvider(settings)
    items = load(args.split)
    if args.limit:
        items = items[: args.limit]

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out_dir = RESULTS / f"{args.split}_{stamp}{('_' + args.tag) if args.tag else ''}"
    out_dir.mkdir(parents=True, exist_ok=True)

    t0 = time.time()
    with ThreadPoolExecutor(max_workers=args.workers) as ex:
        rows = list(ex.map(lambda it: run_item(it, settings, provider), items))
    wall = time.time() - t0

    if args.judge:
        def _j(r):
            if r["pred"]:
                try:
                    r["judge"] = judge(provider, r["gold"]["text"], r["pred"]["arabic_text"])
                except NidaaAIError as e:
                    r["judge"] = {"error": e.code}
            return r
        with ThreadPoolExecutor(max_workers=args.workers) as ex:
            rows = list(ex.map(_j, rows))

    metrics = compute(rows)
    if args.judge:
        js = [r["judge"] for r in rows if isinstance(r.get("judge"), dict) and "error" not in r["judge"]]
        if js:
            metrics["translation_llm_judge"] = {
                "_note": "Judged by the same OpenAI model family with a separate prompt. NOT human review.",
                "n": len(js),
                "meaning_preserved_rate": round(sum(j["meaning_preserved"] for j in js) / len(js), 4),
                "negation_preserved_rate": round(sum(j["negation_preserved"] for j in js) / len(js), 4),
                "critical_details_preserved_rate": round(sum(j["critical_details_preserved"] for j in js) / len(js), 4),
                "items_with_omissions": sum(1 for j in js if j["omissions"]),
                "items_with_hallucinated_additions": sum(1 for j in js if j["hallucinated_additions"]),
                "items_severity_changed": sum(1 for j in js if j["severity_exaggerated_or_reduced"]),
            }
    metrics["run"] = {
        "split": args.split,
        "dataset_sha256": sha256(HERE / SPLIT_FILES[args.split]),
        "timestamp_utc": stamp,
        "text_model_configured": settings.text_model,
        "text_model_reported": sorted({r["diag"]["text_model"] for r in rows if r.get("diag")}),
        "reasoning_effort": settings.reasoning_effort,
        "prompt_version": PROMPT_VERSION,
        "mode": "live OpenAI inference",
        "workers": args.workers,
        "wall_seconds": round(wall, 1),
        "dataset_note": "Synthetic, developer-written; labels not yet independently reviewed by fluent speakers.",
    }
    metrics["charts"] = charts(metrics, out_dir)

    with open(out_dir / "predictions.jsonl", "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    (out_dir / "metrics.json").write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding="utf-8")
    with open(out_dir / "confusion_matrix.csv", "w", encoding="utf-8") as f:
        f.write("gold\\pred," + ",".join(CATEGORIES) + "\n")
        for l, row in zip(CATEGORIES, metrics["classification"]["confusion_matrix"]["matrix"]):
            f.write(l + "," + ",".join(map(str, row)) + "\n")
    with open(out_dir / "errors.md", "w", encoding="utf-8") as f:
        f.write(f"# Failure cases — {args.split} {stamp}\n\n")
        for r in rows:
            g, p = r["gold"], r["pred"]
            if r["error"]:
                f.write(f"- **{r['id']}** ERROR {r['error']['code']}: {g['text']}\n")
            elif p["category"] != g["category"] or p["priority"] != g["priority"]:
                f.write(f"- **{r['id']}** [{g['lang']}] `{g['text']}` gold={g['category']}/{g['priority']} "
                        f"pred={p['category']}/{p['priority']} review={p['needs_review']} "
                        f"safeguards={r['diag']['safeguards']}\n")

    c, pr, ro = metrics["classification"], metrics["priority"], metrics["routing"]
    print(json.dumps({
        "out": str(out_dir), "n": metrics["n_items"], "ok": metrics["n_success"],
        "category_acc": c["accuracy"], "macro_f1": c["macro"]["f1"], "priority_acc": pr["accuracy"],
        "urgent_recall": pr["urgent_recall"], "urgent_FN": pr["urgent_false_negatives"],
        "false_urgent_rate": pr["false_urgent_escalation_rate"], "routing_acc": ro["accuracy"],
        "lang_id": metrics["language_id_accuracy"], "latency_median": metrics["performance"]["latency_ms_median"],
        "p95": metrics["performance"]["latency_ms_p95"], "errors": metrics["errors"],
    }, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
