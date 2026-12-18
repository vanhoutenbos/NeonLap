"""Abuse bot: try best off-track line; reject if cheating beats proper line."""
from __future__ import annotations
from sim_core import simulate_path, build_racing_line_path, build_abuse_line_path
from typing import List, Dict, Any


def run_abuse_check(track_data: Dict[str, Any]) -> Dict[str, Any]:
    """Run abuse bot. Return report with pass/fail and time comparison."""
    spline = track_data.get("spline", [])
    corners = track_data.get("corners", [])
    # Build proper racing line path
    racing_path = build_racing_line_path(spline, corners)
    # Build cheating paths with different strategies
    strategies = ["cut_inside", "gravel_brake", "edge_hug"]
    results = {}
    # Use a simple ideal input for both: press through straights, release near tight points
    inputs = [{"t": 0.0, "action": "press"},
              {"t": 2.0, "action": "release"},
              {"t": 3.0, "action": "press"},
              {"t": 5.0, "action": "release"},
              {"t": 6.0, "action": "press"}]
    racing_time = simulate_path(racing_path, inputs)
    best_cheat_time = racing_time
    best_strategy = "none"
    for s in strategies:
        abuse_path = build_abuse_line_path(spline, corners, strategy=s)
        cheat_time = simulate_path(abuse_path, inputs)
        results[s] = round(cheat_time, 2)
        if cheat_time < best_cheat_time:
            best_cheat_time = cheat_time
            best_strategy = s
    passed = best_cheat_time >= racing_time * 0.98  # allow 2% tolerance for sim error
    return {
        "passed": passed,
        "racing_time": round(racing_time, 2),
        "best_cheat_time": round(best_cheat_time, 2),
        "best_cheat_strategy": best_strategy,
        "strategies": results,
    }
