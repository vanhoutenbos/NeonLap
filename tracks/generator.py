"""Main track generator — produces JSON per track with seed + version + geometry + abuse result + golden replay."""
from __future__ import annotations
import json, os
from typing import List, Dict, Any
from track_geometry import TrackGeometry
from feels import get_feel_for_day
from colors import get_color_for_day
from weekly_rhythm import weekly_accent_check  # optional import; defined below if needed
from similarity import is_too_similar
from abuse_bot import run_abuse_check
from golden_replay import generate_golden_replay


def generate_track(day_str: str = "2026-11-01", seed: int = 12345,
                    generator_version: str = "0.2.0",
                    feel_target: str = None,
                    corner_sequence_override=None) -> Dict[str, Any]:
    geo = TrackGeometry(seed, generator_version)
    geo.day = day_str
    # Pick feel from weekly rhythm if not provided
    # For batch, caller passes feel_target based on rhythm
    geo.feel_label = feel_target or "sprint"
    geo.accent_color = get_color_for_day(int(day_str[-2:]) % 10)
    if corner_sequence_override:
        geo.corner_sequence = list(corner_sequence_override)
    else:
        geo.build_corner_sequence(n_corners=7, feel_target=geo.feel_label)
    geo.build_geometry()
    # Abuse bot
    abuse_result = run_abuse_check({
        "spline": geo.spline,
        "corners": geo.corners,
    })
    # Golden replay
    replay = generate_golden_replay({
        "spline": geo.spline,
        "corners": geo.corners,
    })
    output = {
        "day": geo.day,
        "seed": geo.seed,
        "generator_version": geo.generator_version,
        "feel_label": geo.feel_label,
        "accent_color": geo.accent_color,
        "spline": geo.spline,
        "corners": geo.corners,
        "checkpoints": geo.checkpoints,
        "gravel_strips": geo.gravel_strips,
        "boost_pads": geo.boost_pads,
        "golden_replay": replay,
        "abuse_check": abuse_result,
    }
    return output


def write_track_json(track: Dict[str, Any], out_dir: str = "tracks_output") -> str:
    os.makedirs(out_dir, exist_ok=True)
    fname = f"track_{track['day']}_seed{track['seed']}.json"
    path = os.path.join(out_dir, fname)
    with open(path, "w") as f:
        json.dump(track, f, indent=2)
    return path
