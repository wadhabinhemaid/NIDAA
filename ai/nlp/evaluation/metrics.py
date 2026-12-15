"""Metric computations (pure Python; no sklearn dependency)."""
from __future__ import annotations

import statistics
from collections import Counter, defaultdict

from ai.nlp.schemas import CATEGORIES, CATEGORY_TO_ROUTE, PRIORITIES


def confusion(gold: list[str], pred: list[str], labels: tuple[str, ...]) -> list[list[int]]:
    idx = {l: i for i, l in enumerate(labels)}
    m = [[0] * len(labels) for _ in labels]
    for g, p in zip(gold, pred):
        if g in idx and p in idx:
            m[idx[g]][idx[p]] += 1
    return m


def prf(gold: list[str], pred: list[str], labels: tuple[str, ...]) -> dict:
    per = {}
    for l in labels:
        tp = sum(1 for g, p in zip(gold, pred) if g == l and p == l)
        fp = sum(1 for g, p in zip(gold, pred) if g != l and p == l)
        fn = sum(1 for g, p in zip(gold, pred) if g == l and p != l)
        prec = tp / (tp + fp) if tp + fp else 0.0
        rec = tp / (tp + fn) if tp + fn else 0.0
        f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
        per[l] = {"precision": round(prec, 4), "recall": round(rec, 4), "f1": round(f1, 4), "support": tp + fn}
    present = [l for l in labels if per[l]["support"] > 0]
    macro = {
        k: round(sum(per[l][k] for l in present) / len(present), 4) if present else 0.0
        for k in ("precision", "recall", "f1")
    }
    acc = sum(1 for g, p in zip(gold, pred) if g == p) / len(gold) if gold else 0.0
    return {"accuracy": round(acc, 4), "macro": macro, "per_class": per}


def percentile(values: list[float], q: float) -> float:
    if not values:
        return 0.0
    v = sorted(values)
    k = (len(v) - 1) * q
    f, c = int(k), min(int(k) + 1, len(v) - 1)
    return round(v[f] + (v[c] - v[f]) * (k - f), 1)


def compute(rows: list[dict]) -> dict:
    """rows: one per dataset item with keys gold{...}, pred{...}|None, error, diag."""
    ok = [r for r in rows if r.get("pred")]
    n, n_ok = len(rows), len(ok)
    gold_c = [r["gold"]["category"] for r in ok]
    pred_c = [r["pred"]["category"] for r in ok]
    gold_p = [r["gold"]["priority"] for r in ok]
    pred_p = [r["pred"]["priority"] for r in ok]
    gold_r = [CATEGORY_TO_ROUTE[r["gold"]["category"]] for r in ok]
    pred_r = [r["pred"]["route"] for r in ok]

    cls = prf(gold_c, pred_c, CATEGORIES)
    pri = prf(gold_p, pred_p, PRIORITIES)

    urgent_gold = [r for r in ok if r["gold"]["priority"] == "urgent"]
    urgent_fn = [r["id"] for r in urgent_gold if r["pred"]["priority"] != "urgent"]
    non_urgent = [r for r in ok if r["gold"]["priority"] != "urgent"]
    false_urgent = [r["id"] for r in non_urgent if r["pred"]["priority"] == "urgent"]
    under = [r["id"] for r in ok if PRIORITIES.index(r["pred"]["priority"]) < PRIORITIES.index(r["gold"]["priority"])]

    by_lang = defaultdict(lambda: [0, 0, 0, 0])  # n, cat correct, prio correct, lang id correct
    for r in ok:
        b = by_lang[r["gold"]["lang"]]
        b[0] += 1
        b[1] += r["pred"]["category"] == r["gold"]["category"]
        b[2] += r["pred"]["priority"] == r["gold"]["priority"]
        b[3] += r["pred"]["language"] == r["gold"]["lang"]
    per_lang = {
        l: {"n": v[0], "category_accuracy": round(v[1] / v[0], 4), "priority_accuracy": round(v[2] / v[0], 4),
            "language_id_accuracy": round(v[3] / v[0], 4)}
        for l, v in sorted(by_lang.items())
    }

    review_expected = [r for r in ok if r["gold"].get("review")]
    review_hit = [r for r in review_expected if r["pred"]["needs_review"]]

    tr_flags = Counter()
    for r in ok:
        for s in (r.get("diag") or {}).get("safeguards", []):
            if s.startswith("translation:"):
                tr_flags[s.split(":")[1]] += 1
    num_items = [r for r in ok if r.get("source_numbers")]
    neg_items = [r for r in ok if r.get("source_negation")]

    lat = [r["diag"]["latency_ms_total"] for r in ok if r.get("diag")]
    tokens_in = [r["diag"]["input_tokens"] for r in ok if r.get("diag")]
    tokens_out = [r["diag"]["output_tokens"] for r in ok if r.get("diag")]
    costs = [r["diag"]["estimated_cost_usd"] for r in ok if r.get("diag") and r["diag"].get("estimated_cost_usd") is not None]
    errors = Counter(r["error"]["code"] for r in rows if r.get("error"))
    safeguard_counts = Counter(s.split(":")[0] for r in ok for s in (r.get("diag") or {}).get("safeguards", []))

    return {
        "n_items": n,
        "n_success": n_ok,
        "schema_valid_rate": round(sum(1 for r in ok if r.get("schema_valid")) / n_ok, 4) if n_ok else 0.0,
        "api_failure_rate": round((n - n_ok) / n, 4) if n else 0.0,
        "errors": dict(errors),
        "classification": {**cls, "confusion_matrix": {"labels": list(CATEGORIES), "matrix": confusion(gold_c, pred_c, CATEGORIES)}},
        "priority": {
            **pri,
            "confusion_matrix": {"labels": list(PRIORITIES), "matrix": confusion(gold_p, pred_p, PRIORITIES)},
            "urgent_support": len(urgent_gold),
            "urgent_recall": round(1 - len(urgent_fn) / len(urgent_gold), 4) if urgent_gold else None,
            "urgent_false_negatives": urgent_fn,
            "false_urgent_escalation_rate": round(len(false_urgent) / len(non_urgent), 4) if non_urgent else None,
            "false_urgent_ids": false_urgent,
            "under_prioritised_ids": under,
        },
        "routing": {
            "accuracy": round(sum(1 for g, p in zip(gold_r, pred_r) if g == p) / n_ok, 4) if n_ok else 0.0,
            "category_route_consistency": round(sum(1 for r in ok if CATEGORY_TO_ROUTE[r["pred"]["category"]] == r["pred"]["route"]) / n_ok, 4) if n_ok else 0.0,
        },
        "review": {
            "expected_review_items": len(review_expected),
            "expected_review_recall": round(len(review_hit) / len(review_expected), 4) if review_expected else None,
            "overall_review_rate": round(sum(1 for r in ok if r["pred"]["needs_review"]) / n_ok, 4) if n_ok else 0.0,
        },
        "language_id_accuracy": round(sum(1 for r in ok if r["pred"]["language"] == r["gold"]["lang"]) / n_ok, 4) if n_ok else 0.0,
        "per_language": per_lang,
        "translation_auto_checks": {
            "items_with_numbers": len(num_items),
            "numbers_preserved_rate": round(sum(1 for r in num_items if not any(s.startswith("translation:numbers_missing") for s in r["diag"]["safeguards"])) / len(num_items), 4) if num_items else None,
            "items_with_source_negation": len(neg_items),
            "negation_preserved_rate": round(sum(1 for r in neg_items if "translation:negation_possibly_lost" not in r["diag"]["safeguards"]) / len(neg_items), 4) if neg_items else None,
            "arabic_script_rate": round(sum(1 for r in ok if "translation:arabic_text_not_arabic" not in r["diag"]["safeguards"]) / n_ok, 4) if n_ok else None,
            "flags": dict(tr_flags),
        },
        "performance": {
            "latency_ms_median": round(statistics.median(lat), 1) if lat else None,
            "latency_ms_p95": percentile(lat, 0.95),
            "avg_input_tokens": round(statistics.mean(tokens_in), 1) if tokens_in else None,
            "avg_output_tokens": round(statistics.mean(tokens_out), 1) if tokens_out else None,
            "avg_estimated_cost_usd": round(statistics.mean(costs), 6) if costs else "unknown (set OPENAI_PRICE_* env vars)",
        },
        "safeguards_fired": dict(safeguard_counts),
    }
