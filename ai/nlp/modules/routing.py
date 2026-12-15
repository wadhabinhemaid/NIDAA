"""Responder-category recommendation (recommendation only; no dispatch)."""
from __future__ import annotations

from ..schemas import CATEGORY_TO_ROUTE


def recommend_route(category: str, model_route: str | None) -> tuple[str, list[str]]:
    expected = CATEGORY_TO_ROUTE[category]
    notes: list[str] = []
    if model_route != expected:
        notes.append(f"route_corrected:{model_route}->{expected}")
    return expected, notes


def is_consistent(category: str, route: str) -> bool:
    return CATEGORY_TO_ROUTE.get(category) == route
