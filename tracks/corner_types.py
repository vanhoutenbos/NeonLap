"""Corner type definitions for Neon Lap track generator.

6 corner types per plan §5: hairpin, chicane, long_sweeper,
S-curve, double_apex, boost_pad_risk.
"""
from __future__ import annotations
from dataclasses import dataclass, field
from typing import Dict, List, Tuple
import math


@dataclass
class CornerSpec:
    """Specification for a corner type."""
    name: str
    min_angle_deg: float
    max_angle_deg: float
    min_radius: float
    max_radius: float
    min_arc_length: float
    max_arc_length: float
    banking_min: float  # degrees
    banking_max: float
    feel_weights: Dict[str, float] = field(default_factory=dict)
    difficulty: float = 0.5  # 0=easy, 1=extreme
    is_compound: bool = False
    sub_corners: int = 1

    def random_params(self, rng, feel_target=None) -> Dict:
        """Generate a concrete instance of this corner."""
        angle = rng.uniform(self.min_angle_deg, self.max_angle_deg)
        if self.is_compound:
            # Each sub-corner gets a fraction; total approximated by sub_corners * avg
            sub_angle = angle / max(1, self.sub_corners)
        else:
            sub_angle = angle
        radius = rng.uniform(self.min_radius, self.max_radius)
        length = max(self.min_arc_length, min(self.max_arc_length,
                                              radius * math.radians(sub_angle) * 1.2))
        banking = rng.uniform(self.banking_min, self.banking_max)
        direction = 1 if rng.random() > 0.5 else -1  # left / right
        return {
            "name": self.name,
            "angle_deg": angle,
            "sub_angle_deg": sub_angle,
            "radius": radius,
            "arc_length": length,
            "banking": banking,
            "direction": direction,
            "sub_corners": self.sub_corners,
        }


CORNER_SPECS = {
    "hairpin": CornerSpec(
        name="hairpin",
        min_angle_deg=130, max_angle_deg=180,
        min_radius=25, max_radius=45,
        min_arc_length=70, max_arc_length=130,
        banking_min=0, banking_max=20,
        feel_weights={"technical": 0.92, "brutal": 0.60, "flowing": 0.10, "sprint": 0.10},
        difficulty=0.92,
    ),
    "chicane": CornerSpec(
        name="chicane",
        min_angle_deg=30, max_angle_deg=55,
        min_radius=30, max_radius=55,
        min_arc_length=55, max_arc_length=100,
        banking_min=0, banking_max=15,
        feel_weights={"technical": 0.95, "brutal": 0.35, "flowing": 0.15, "sprint": 0.10},
        difficulty=0.85,
        is_compound=True, sub_corners=3,
    ),
    "long_sweeper": CornerSpec(
        name="long_sweeper",
        min_angle_deg=55, max_angle_deg=100,
        min_radius=120, max_radius=210,
        min_arc_length=180, max_arc_length=350,
        banking_min=10, banking_max=35,
        feel_weights={"flowing": 0.90, "sprint": 0.65, "technical": 0.20, "brutal": 0.30},
        difficulty=0.35,
    ),
    "s_curve": CornerSpec(
        name="s_curve",
        min_angle_deg=40, max_angle_deg=75,
        min_radius=55, max_radius=105,
        min_arc_length=120, max_arc_length=240,
        banking_min=5, banking_max=20,
        feel_weights={"flowing": 0.85, "technical": 0.55, "sprint": 0.40, "brutal": 0.20},
        difficulty=0.50,
        is_compound=True, sub_corners=2,
    ),
    "double_apex": CornerSpec(
        name="double_apex",
        min_angle_deg=80, max_angle_deg=130,
        min_radius=60, max_radius=110,
        min_arc_length=140, max_arc_length=240,
        banking_min=8, banking_max=25,
        feel_weights={"technical": 0.70, "flowing": 0.60, "brutal": 0.45, "sprint": 0.55},
        difficulty=0.70,
    ),
    "boost_pad_risk": CornerSpec(
        name="boost_pad_risk",
        # Echte zachte bocht (was radius 9999 bij ~0 graden: een pseudorecht
        # stuk van honderden units dat de spline liet zwabberen)
        min_angle_deg=8, max_angle_deg=18,
        min_radius=350, max_radius=650,
        min_arc_length=120, max_arc_length=280,
        banking_min=0, banking_max=8,
        feel_weights={"sprint": 0.92, "brutal": 0.70, "flowing": 0.30, "technical": 0.10},
        difficulty=0.55,
    ),
}


def list_corner_types() -> List[str]:
    return list(CORNER_SPECS.keys())
