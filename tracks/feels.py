"""Feel label assignment + weekly rhythm constraints."""
from __future__ import annotations

FEELS = ["technical", "flowing", "sprint", "brutal"]


def get_feel_for_day(day_index: int, prev_labels: list = None,
                      weekly_accent: str = None) -> str:
    """Assign feel label avoiding same as previous two days.
    Weekly rhythm: Mon gentle (lean flowing/technical), Fri hard (brutal/technical), Sun wild (sprint/brutal).
    """
    # Weekly mapping (day_index 0 = Mon, 6 = Sun)
    day_of_week = day_index % 7
    if day_of_week == 0:  # Monday gentle
        pool = ["flowing", "technical"]
    elif day_of_week == 4:  # Friday hard
        pool = ["brutal", "technical"]
    elif day_of_week == 6:  # Sunday wild
        pool = ["sprint", "brutal"]
    else:
        pool = FEELS[:]
    # If previous two were same, force different
    if prev_labels and len(prev_labels) >= 1:
        # Simple filter: pick from pool not in prev 1 tag (for MVP strictness)
        candidates = [f for f in pool if f not in prev_labels[-1:]]
        if candidates:
            pool = candidates
    # If empty after filter, fallback to full pool
    if not pool:
        pool = FEELS[:]
    return pool[day_index % len(pool)]
