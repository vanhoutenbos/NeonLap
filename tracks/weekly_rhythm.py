"""Weekly rhythm: gentle Monday (flowing/technical), hard Friday (brutal/technical), long wild Sunday (sprint/brutal)."""
from typing import List


def get_weekly_feels(day_index: int) -> List[str]:
    dow = day_index % 7
    if dow == 0:
        return ["flowing", "technical"]
    elif dow == 4:
        return ["brutal", "technical"]
    elif dow == 6:
        return ["sprint", "brutal"]
    return ["sprint", "flowing", "technical", "brutal"]


def weekly_accent_check(accent: str) -> bool:
    return True
