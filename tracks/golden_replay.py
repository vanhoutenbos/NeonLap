"""Generate golden replay reference runs for each track."""
from __future__ import annotations
from sim_core import simulate_path, build_racing_line_path
from typing import List, Dict, Any


def generate_golden_replay(track_data: Dict[str, Any], target_time_hint: float = 25.0) -> Dict[str, Any]:
    """Generate a reference replay with ideal inputs and resulting time."""
    spline = track_data.get("spline", [])
    corners = track_data.get("corners", [])
    racing_path = build_racing_line_path(spline, corners)
    # Build a deterministic ideal input sequence
    # Press at start, brief release before each corner, press on exit
    inputs = [{"t": 0.0, "action": "press"}]
    # Add brake/release points roughly 1/3 and 2/3 through estimated run
    # More releases for more corners (technical tracks)
    n_corners = len(corners)
    for i in range(n_corners):
        t_brake = 1.5 + i * max(3.0, 20 / max(n_corners, 1))
        inputs.append({"t": round(t_brake, 1), "action": "release"})
        inputs.append({"t": round(t_brake + 0.6, 1), "action": "press"})
    # Ensure sorted by time
    inputs.sort(key=lambda x: x["t"])
    # Simulate
    t = simulate_path(racing_path, inputs)
    # If time seems too short/long, adjust inputs slightly (sim noise tolerance)
    # For MVP we accept the simulated time directly as golden reference
    return {
        "inputs": inputs,
        "time": round(t, 2),
        "reference_line": "racing",
    }
