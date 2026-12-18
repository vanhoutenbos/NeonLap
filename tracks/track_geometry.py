"""Build track geometry from corner sequence.
Produces spline, corner descriptors, checkpoints, gravel strips, boost pads.
"""
from __future__ import annotations
import math, random
from typing import List, Dict, Any, Tuple
from corner_types import CORNER_SPECS
from spline import sample_catmull_rom, arc_point

Point = Tuple[float, float]


class TrackGeometry:
    def __init__(self, seed: int, generator_version: str = "0.1.0"):
        self.rng = random.Random(seed)
        self.seed = seed
        self.generator_version = generator_version
        self.corners: List[Dict[str, Any]] = []
        self.spline: List[Point] = []  # centerline samples
        self.checkpoints: List[Point] = []
        self.gravel_strips: List[Dict] = []
        self.boost_pads: List[Dict] = []
        self.racing_line: List[Point] = []  # approximate apex path
        self.corner_sequence: List[str] = []
        self.accent_color = "#00ffff"
        self.feel_label = "sprint"
        self.day = "2026-11-01"

    def build_corner_sequence(self, n_corners: int = 5,
                               feel_target: str = "sprint") -> List[str]:
        """Generate a corner sequence targeting a feel label."""
        # Simple weighted pick: more corners of types with high feel weight
        types = list(CORNER_SPECS.keys())
        weights = []
        for t in types:
            spec = CORNER_SPECS[t]
            w = spec.feel_weights.get(feel_target, 0.1)
            # Mix with difficulty preference for brutal / technical
            if feel_target == "brutal":
                w += spec.difficulty * 0.5
            if feel_target == "technical":
                w += spec.difficulty * 0.3
            weights.append(w)
        picks = []
        for _ in range(n_corners):
            # Prevent repeats in a row (voorkomt o.a. 4x boost_pad_risk achter elkaar)
            t = self.rng.choices(types, weights=weights, k=1)[0]
            tries = 0
            while picks and t == picks[-1] and tries < 3:
                t = self.rng.choices(types, weights=weights, k=1)[0]
                tries += 1
            picks.append(t)
        self.corner_sequence = picks
        return picks

    def build_geometry(self):
        """Build spline + features from corner_sequence."""
        # Starting orientation: east (positive x)
        cx, cy = 0.0, 0.0
        heading = 0.0  # radians
        points = [(cx, cy)]
        self.corners = []
        for idx, name in enumerate(self.corner_sequence):
            spec = CORNER_SPECS[name]
            p = spec.random_params(self.rng, feel_target=self.feel_label)
            # Place corner: move slightly for straight transition, then arc
            straight_len = 60 + self.rng.randint(30, 80)
            cx += straight_len * math.cos(heading)
            cy += straight_len * math.sin(heading)
            points.append((cx, cy))
            # Arc turn: onderverdeel elke (sub-)bocht in stappen van <=40 graden
            # en wissel bij samengestelde bochten (chicane/S-curve) van richting,
            # zodat de Catmull-Rom vloeiend volgt i.p.v. vouwt (was: alleen
            # apex+exit en het entry-punt dubbel -> lus/overshoot bij haarspelden)
            angle_deg = p["angle_deg"]
            direction = p["direction"]
            radius = p["radius"]
            sub_corners = max(1, p.get("sub_corners", 1))
            sub_angle = angle_deg / sub_corners
            arc_all = []
            for k in range(sub_corners):
                dir_k = direction if k % 2 == 0 else -direction
                sweep = dir_k * math.radians(sub_angle)
                # Arc center is offset by radius from current point,
                # along the normal to heading
                center_x = cx + radius * math.sin(heading) * (-dir_k)
                center_y = cy + radius * -math.cos(heading) * (-dir_k)
                start_deg = math.degrees(heading) + 90 * (-dir_k)
                n_steps = max(1, int(math.ceil(abs(sub_angle) / 40.0)))
                for j in range(1, n_steps + 1):
                    pt = arc_point((center_x, center_y), radius, start_deg,
                                   math.degrees(sweep), j / n_steps)
                    points.append(pt)
                    arc_all.append(pt)
                cx, cy = points[-1][0], points[-1][1]
                heading += sweep
            apex = arc_all[len(arc_all) // 2] if arc_all else (cx, cy)
            # Record corner descriptor
            self.corners.append({
                "type": name,
                "position": [round(apex[0], 1), round(apex[1], 1)],
                "radius": round(radius, 1),
                "angle_deg": round(angle_deg, 1),
                "banking": round(p["banking"], 1),
                "direction": "left" if direction > 0 else "right",
            })
            # Gravel near the outside of this corner (simplified strip)
            # Place a short gravel strip just after the corner exit
            gx, gy = cx + 20 * math.cos(heading - 0.4), cy + 20 * math.sin(heading - 0.4)
            self.gravel_strips.append({
                "start": [round(gx, 1), round(gy, 1)],
                "end": [round(gx + 40 * math.cos(heading), 1), round(gy + 40 * math.sin(heading), 1)],
            })
            # Boost pad chance on straight-ish segments (after chicanes / sweepers, rarely hairpins)
            if name != "hairpin" and self.rng.random() < 0.35:
                bp_x = cx + 30 * math.cos(heading)
                bp_y = cy + 30 * math.sin(heading)
                self.boost_pads.append({"position": [round(bp_x, 1), round(bp_y, 1)]})
        # Final straight to finish
        cx += 120 * math.cos(heading)
        cy += 120 * math.sin(heading)
        points.append((cx, cy))
        # Sample spline. Eerst de control-polygon uniform hersampleren (om de
        # 20u): ongelijke spacing (lang recht -> korte boogstappen) liet de
        # uniforme Catmull-Rom vouwen/overshooten bij bocht-inleidingen.
        uniform = []
        acc = 0.0
        a = points[0]
        for b in points[1:]:
            seg = math.hypot(b[0] - a[0], b[1] - a[1])
            while acc + seg >= 20.0 and seg > 0:
                t = (20.0 - acc) / seg
                p = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
                uniform.append(p)
                a = p
                seg = math.hypot(b[0] - a[0], b[1] - a[1])
                acc = 0.0
            acc += seg
        uniform.append(points[-1])
        self.spline = sample_catmull_rom(uniform, samples_per_segment=8)
        # Approximate racing line through apexes
        self.racing_line = [c["position"] for c in self.corners]
        # Checkpoints: rough placement at corner apexes + start + finish
        self.checkpoints = [points[0]]
        for c in self.corners:
            self.checkpoints.append(c["position"])
        self.checkpoints.append(points[-1])
        # Fix any nested list artifacts from spline sampling
        clean_spline = []
        for p in self.spline:
            if isinstance(p, (list, tuple)) and len(p) == 2:
                if isinstance(p[0], (list, tuple)) and len(p[0]) == 2:
                    # Nested — take first inner
                    clean_spline.append([float(p[0][0]), float(p[0][1])])
                else:
                    clean_spline.append([float(p[0]), float(p[1])])
            else:
                clean_spline.append([0.0, 0.0])
        self.spline = clean_spline
