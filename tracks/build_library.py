#!/usr/bin/env python3
"""Bouw de track-bibliotheek: 6 gewone tracks (n1..n6) + 3 wacky tracks (w1..w3).

Zoekt per track-id deterministisch naar een seed die door de kwaliteitsgate
komt (lengte, langste vlakke stuk, geen vouw/lus, geen kruisingen) en schrijft
tracks_output/library/track_<id>_seed<seed>.json + manifest.json met metrics.
De web-app koppelt via de kalender een datum aan een track-id (zie library.json).
"""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from generator import generate_track

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tracks_output", "library")
GEN_VERSION = "0.2.0"


def _seg_intersect(a, b, c, d):
    r = (b[0] - a[0], b[1] - a[1]); s = (d[0] - c[0], d[1] - c[1])
    den = r[0] * s[1] - r[1] * s[0]
    if abs(den) < 1e-12:
        return False
    t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den
    u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den
    return 0.001 < t < 0.999 and 0.001 < u < 0.999


def _resample(pts, step=2.0):
    """Hersample polylijn (gesloten: laatste->eerste telt mee, net als JS
    TrackModel) op vaste booglengte-stappen van `step`."""
    cum = [0.0]
    n = len(pts)
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        cum.append(cum[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    total = cum[-1]
    out = []
    i = 1
    d = 0.0
    while d < total:
        while i < n and cum[i] < d:
            i += 1
        seg = cum[i] - cum[i - 1]
        t = 0.0 if seg <= 0 else (d - cum[i - 1]) / seg
        a, b = pts[i - 1], pts[i % n]
        out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
        d += step
    return out, total


def _wrap(a):
    return (a + math.pi) % (2 * math.pi) - math.pi


def quality(spline):
    """Kwaliteitsmeetlat die de JS-sim (TrackModel) spiegelt: samples om de 2u,
    2 smoothing-passes (r=5), tangenten/kappa over +-3 samples, limiet
    sqrt(38/|kappa|). Vlak = limiet>=66u/s. Lengte = gesloten polylijn."""
    pts = [(float(p[0]), float(p[1])) for p in spline]
    if len(pts) > 2 and math.hypot(pts[-1][0] - pts[0][0], pts[-1][1] - pts[0][1]) < 2:
        pts.pop()
    samples, total = _resample(pts, 2.0)
    m = len(samples)
    for _ in range(2):
        src = samples[:]
        samples = []
        for i in range(m):
            sx = sy = 0.0
            for k in range(-5, 6):
                p = src[(i + k) % m]
                sx += p[0]; sy += p[1]
            samples.append((sx / 11.0, sy / 11.0))
    angles = []
    for i in range(m):
        a, b = samples[(i - 3) % m], samples[(i + 3) % m]
        angles.append(math.atan2(b[1] - a[1], b[0] - a[0]))
    flat = 0.0; run = 0.0; max_turn = 0.0
    for i in range(m):
        kappa = abs(_wrap(angles[(i + 3) % m] - angles[(i - 3) % m])) / 12.0
        lim = 72.0 if kappa < 1e-5 else max(8.0, min(72.0, math.sqrt(38.0 / kappa)))
        if lim >= 66.0:
            run += 2.0
            flat = max(flat, run)
        else:
            run = 0.0
        max_turn = max(max_turn, abs(math.degrees(_wrap(angles[i] - angles[i - 1]))))
    crosses = 0
    for i in range(0, m, 6):
        for j in range(i + 18, m, 6):
            if _seg_intersect(samples[i], samples[(i + 1) % m], samples[j], samples[(j + 1) % m]):
                crosses += 1
    # óók op de ruwe spline (gesmoothe versie kan een kruising missen)
    rn = len(pts)
    for i in range(0, rn - 1, 3):
        for j in range(i + 9, rn - 1, 3):
            if _seg_intersect(pts[i], pts[i + 1], pts[j], pts[j + 1]):
                crosses += 1
    return {"length": round(total), "flat": round(flat), "flat_s": round(flat / 66.0, 1),
            "max_turn": round(max_turn), "crossings": crosses}


def accepted(q, wacky=False):
    if wacky:
        return 1700 <= q["length"] <= 3400 and q["flat"] <= 900 and q["max_turn"] <= 80 and q["crossings"] == 0
    return 1700 <= q["length"] <= 3100 and q["flat"] <= 850 and q["max_turn"] <= 60 and q["crossings"] == 0


PLAN = [
    # (id, feel, vaste hoekvolgorde of None, wacky?, startseed of None)
    # n2/n6: startseed gepind op een FAIR kandidaat (altijd-vasthouden verliest)
    ("n1", "sprint", None, False, None),
    ("n2", "flowing", None, False, 71822),
    ("n3", "technical", None, False, None),
    ("n4", "brutal", None, False, None),
    ("n5", "sprint", None, False, None),
    ("n6", "flowing", None, False, 75548),
    ("w1", "wacky", ["hairpin", "chicane", "hairpin", "s_curve", "hairpin", "chicane", "double_apex"], True, None),
    ("w2", "wacky", ["double_apex", "hairpin", "double_apex", "chicane", "double_apex", "hairpin", "s_curve"], True, None),
    ("w3", "wacky", ["long_sweeper", "double_apex", "boost_pad_risk", "long_sweeper", "hairpin", "double_apex", "long_sweeper"], True, None),
]


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    manifest = {}
    for idx, (tid, feel, seq, wacky, seed_start) in enumerate(PLAN):
        seed = seed_start if seed_start else 70000 + idx * 1000
        best = None
        for tries in range(1, 41):
            track = generate_track(day_str="2026-11-01", seed=seed, generator_version=GEN_VERSION,
                                   feel_target=feel, corner_sequence_override=seq)
            q = quality(track["spline"])
            if accepted(q, wacky):
                best = (track, q, tries)
                break
            seed += 137
        if not best:
            print(f"{tid}: GEEN track door gate in 40 pogingen (laatste seed {seed-137})")
            continue
        track, q, tries = best
        track["day"] = tid
        track["track_id"] = tid
        track["kind"] = "wacky" if wacky else "normal"
        fname = f"track_{tid}_seed{track['seed']}.json"
        with open(os.path.join(OUT_DIR, fname), "w") as f:
            json.dump(track, f, indent=2)
        manifest[tid] = {
            "file": fname, "seed": track["seed"], "feel_label": track["feel_label"],
            "accent_color": track["accent_color"], "kind": track["kind"], "metrics": q,
        }
        print(f"{tid} ({feel}): seed={track['seed']} tries={tries} len={q['length']} "
              f"flat={q['flat_s']}s maxTurn={q['max_turn']} crosses={q['crossings']} -> {fname}")
    with open(os.path.join(OUT_DIR, "manifest.json"), "w") as f:
        json.dump(manifest, f, indent=2)
    print(f"\n{len(manifest)}/9 tracks in {OUT_DIR}")


if __name__ == "__main__":
    main()
