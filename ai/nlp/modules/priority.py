"""Priority = model judgement + conservative deterministic floor.

The floor can only RAISE priority (never lower it), so a dangerous report can't
be silently downgraded, while the model's semantic judgement (negation,
context) still decides everything above the floor.
"""
from __future__ import annotations

from .safety_patterns import find_signals

_RANK = {"normal": 0, "high": 1, "urgent": 2}


def max_priority(a: str, b: str) -> str:
    return a if _RANK[a] >= _RANK[b] else b


def apply_priority_floor(text: str, model_priority: str, model_danger_signals: list[str]) -> tuple[str, list[str]]:
    notes: list[str] = []
    priority = model_priority
    urgent_hits = find_signals(text, "urgent")
    if urgent_hits and priority != "urgent":
        notes.append(f"priority_floor_urgent:{model_priority}->urgent:{'|'.join(urgent_hits[:3])}")
        priority = "urgent"
    if priority == "normal":
        high_hits = find_signals(text, "high")
        if high_hits:
            notes.append(f"priority_floor_high:normal->high:{'|'.join(high_hits[:3])}")
            priority = "high"
        elif model_danger_signals:
            notes.append("priority_floor_high:model_reported_danger_signals")
            priority = "high"
    return priority, notes
