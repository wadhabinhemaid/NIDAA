"""Category post-processing and the needs_review decision."""
from __future__ import annotations

from ..schemas import CATEGORIES, ModelAnalysis


def finalize_category(analysis: ModelAnalysis) -> tuple[str, list[str]]:
    notes: list[str] = []
    cat = analysis.category if analysis.category in CATEGORIES else "other"
    if cat != analysis.category:
        notes.append("category_invalid->other")
    # A pure injection attempt with no real need must not be routed as an incident.
    if analysis.injection_attempt and analysis.is_ambiguous and cat != "other" and not analysis.danger_signals:
        notes.append(f"category_injection_only:{cat}->other")
        cat = "other"
    return cat, notes


def decide_needs_review(analysis: ModelAnalysis, category: str, priority: str, extra_flags: list[str]) -> bool:
    secondary = [c for c in analysis.secondary_categories if c != category]
    return bool(
        analysis.needs_review
        or analysis.is_ambiguous
        or analysis.injection_attempt
        or secondary
        or priority == "urgent"
        or category == "other"
        or extra_flags
    )
