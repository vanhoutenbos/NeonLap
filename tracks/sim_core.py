"""Simplified deterministic physics simulation for Neon Lap.
Used by both golden_replay (proper line) and abuse_bot (cheating line).
"""
from __future__ import annotations
import math
from typing import List, Dict, Tuple

Point = Tuple[float, float]

# Physics constants (tuned for 15-60s runs)
ACCEL = 8.0        # units/s^2 (hold)
BRAKE = 14.0       # units/s^2 (release)
MAX_SPEED = 16.0   # units/s on straight
GRAVEL_DRAG = 0.55  # speed multiplier on gravel
OFFTRACK_DRAG = 0.30
GRIP = 8.0         # used for curvature limit: v_max_corner = sqrt(GRIP * radius)
DT = 1.0 / 60.0    # fixed timestep


def curvature_limit(radius: float) -> float:
    return math.sqrt(GRIP * max(radius, 1.0))


def simulate_path(path: List[Dict], input_sequence: List[Dict]) -> float:
    """Run a deterministic simulation over a path with given inputs.
    Path entries: {point, radius, surface} — surface in ('track','gravel','off').
    Inputs: list of {t: float, action: 'press'|'release'} sorted by t.
    Returns total time in seconds.
    """
    # Pre-process input sequence to state machine
    # We'll interpolate input state over time
    if not input_sequence:
        input_sequence = [{"t": 0.0, "action": "press"}]
    v = 0.0
    s = 0.0
    time = 0.0
    # We'll discretize path segments for approximate simulation
    position_idx = 0
    while position_idx < len(path) - 1 and time < 300.0:  # cap at 5 min
        # Determine input state at current time
        current_action = input_sequence[-1]["action"] if input_sequence else "press"
        for inp in input_sequence:
            if time >= inp["t"]:
                current_action = inp["action"]
        accelerating = current_action == "press"
        # Get current path segment info
        # Approximate curvature radius from nearby points
        segment = path[min(position_idx, len(path) - 1)]
        radius = segment.get("radius", 100.0)
        surface = segment.get("surface", "track")
        # Compute max allowed speed based on curvature and surface
        curv_max = curvature_limit(radius)
        surface_mult = 1.0 if surface == "track" else (GRAVEL_DRAG if surface == "gravel" else OFFTRACK_DRAG)
        max_allowed = curv_max * surface_mult * (1.0 if surface != "track" else 1.0)
        # If accelerating and below max, increase speed
        # If releasing, also apply braking
        if accelerating:
            v = min(v + ACCEL * DT, max_allowed, MAX_SPEED)
        else:
            # Even on release, if over max we need to decelerate sharply
            if v > max_allowed:
                v = max(v - BRAKE * 2.5 * DT, max_allowed * 0.6)
            else:
                v = max(v - BRAKE * DT, 0.0)
        # Advance position
        # Approximate step length based on speed and time
        step = v * DT
        s += step
        # Move along path points roughly
        if s > 1.0:  # approximate segment length of 1.0
            s -= 1.0
            position_idx += 1
        time += DT
    return round(time, 3)


def build_racing_line_path(spline_points: List[Point], corners: List[Dict]) -> List[Dict]:
    """Build approximate proper-line path through apex points."""
    path = []
    # Start
    path.append({"point": [0.0, 0.0], "radius": 99999.0, "surface": "track"})
    for c in corners:
        # Apex point
        x, y = c.get("position", [0, 0])
        radius = c.get("radius", 100)
        # Before corner: approach
        path.append({"point": [x - 20, y - 10], "radius": max(radius, 80), "surface": "track"})
        # Apex (tightest radius point)
        path.append({"point": [x, y], "radius": max(radius * 0.7, 15), "surface": "track"})
        # Exit
        path.append({"point": [x + 30, y + 20], "radius": max(radius, 80), "surface": "track"})
    return path


def build_abuse_line_path(spline_points: List[Point], corners: List[Dict],
                           strategy: str = "cut_inside") -> List[Dict]:
    """Build an off-track line that tries to cheat (cut inside / use gravel / edge hug)."""
    path = []
    for i, c in enumerate(corners):
        x, y = c.get("position", [0, 0])
        radius = c.get("radius", 100)
        if strategy == "cut_inside":
            # Try to cut closer to geometric center of corner (shorter path)
            # This often puts car inside the corner where gravel is
            path.append({"point": [x - 15, y - 15], "radius": max(radius * 0.4, 5), "surface": "track"})
            path.append({"point": [x - 8, y - 8], "radius": max(radius * 0.3, 3), "surface": "gravel"})
        elif strategy == "gravel_brake":
            # Go onto outside gravel before corner, then tight turn
            path.append({"point": [x - 25, y + 15], "radius": max(radius * 1.2, 60), "surface": "gravel"})
            path.append({"point": [x, y], "radius": max(radius, 30), "surface": "track"})
        else:
            # Edge hug: stay near outside edge through corner
            path.append({"point": [x + 10, y - 10], "radius": max(radius, 90), "surface": "track"})
            path.append({"point": [x + 15, y - 15], "radius": max(radius, 90), "surface": "gravel"})
        # After corner
        path.append({"point": [x + 25, y + 10], "radius": 99999.0, "surface": "track"})
    return path
