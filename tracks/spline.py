"""Spline utilities — Catmull-Rom through control points, sample a smooth centerline."""
from __future__ import annotations
from typing import List, Tuple, Sequence
import math

Point = Tuple[float, float]


def catmull_rom(p0: Point, p1: Point, p2: Point, p3: Point, t: float) -> Point:
    """Catmull-Rom interpolation between p1 and p2 at parameter t (0..1)."""
    t2 = t * t
    t3 = t2 * t
    x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
               (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
               (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
    y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
               (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
               (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
    return (x, y)


def sample_catmull_rom(points: Sequence[Point], samples_per_segment: int = 20) -> List[Point]:
    """Sample a Catmull-Rom spline through *points*. Returns list of (x, y)."""
    if len(points) < 2:
        return list(points)
    if len(points) == 2:
        # Linear fallback for degenerate
        return [list(points[0]), list(points[1])]
    result = []
    n = len(points)
    for i in range(n - 1):
        p0 = points[max(0, i - 1)]
        p1 = points[i]
        p2 = points[min(n - 1, i + 1)]
        p3 = points[min(n - 1, i + 2)]
        seg_samples = samples_per_segment
        for s in range(seg_samples):
            t = s / seg_samples
            result.append(catmull_rom(p0, p1, p2, p3, t))
    # trailing segment back to last point
    result.append([list(points[-1])])
    return result


def arc_point(center: Point, radius: float, start_angle: float,
              sweep_angle_deg: float, t: float) -> Point:
    """Compute a point on an arc given center, radius, start angle, sweep angle (degrees)."""
    rad = math.radians(start_angle + sweep_angle_deg * t)
    return (center[0] + radius * math.cos(rad),
            center[1] + radius * math.sin(rad))


def normalize(p: Point) -> Point:
    return (p[0], p[1])
