# Track Generator — Neon Lap

Generated procedural tracks for the mobile one-button neon racing game. All tracks are deterministic: same `seed` + `generator_version` = identical geometry, replay, and abuse-check result.

## Quick start

```bash
python generate_batch.py
```

This creates 14 pre-generated tracks in `tracks_output/` with JSON files.

## How it works

1. **Corner sequence generation** — picks from 6 corner types (`corner_types.py`) weighted by target feel label.
2. **Spline centerline** — `spline.py` builds a Catmull-Rom curve through arc endpoints.
3. **Feel label** (`feels.py`) — never repeats the previous day's label; weekly rhythm applies (Mon gentle, Fri hard, Sun wild).
4. **Accent color** (`colors.py`) — rotates through a neon palette.
5. **Similarity guard** (`similarity.py`) — compares corner sequence multiset overlap against past 60-day sequences (not yet connected to persistent DB; batch relies on deterministic rotation).
6. **Abuse bot** (`abuse_bot.py`) — simulates three cheating strategies (`cut_inside`, `gravel_brake`, `edge_hug`) against the proper racing line (`sim_core.py`). If any cheat time < racing time × 0.98, the track is rejected.
7. **Golden replay** (`golden_replay.py`) — produces an ideal `inputs` array + `time` reference.

## Adding a new corner type

Edit `corner_types.py` and add a new entry to `CORNER_SPECS`. Provide:
- `min_angle_deg`, `max_angle_deg`
- `min_radius`, `max_radius`
- `feel_weights` for `technical`, `flowing`, `sprint`, `brutal`
- Optional `is_compound` and `sub_corners`

No other file needs changes; the generator picks from the spec automatically.

## Tuning parameters

- `sim_core.py`: `ACCEL`, `BRAKE`, `MAX_SPEED`, `GRAVEL_DRAG`, `OFFTRACK_DRAG`, `GRIP`
- `corner_types.py`: angles, radii, difficulty weights
- `generator.py`: default `n_corners` (5) and `generator_version`

## Pre-generating more tracks

```python
from generator import generate_track, write_track_json
track = generate_track(day_str="2026-11-15", seed=54321, feel_target="brutal")
write_track_json(track, out_dir="tracks_output")
```

## Blockers / dependencies

- The web client consumes JSON; coordinate schema with `../backend/src/types.ts` (`day`, `seed`, `generator_version`, `feel_label`, `accent_color`).
- Abuse-check uses a simplified physics model (`sim_core.py`). For production anti-cheat the client should replay inputs exactly against the server-side physics version (`../web/sim.js`).
- Similarity check needs a persistent archive (D1 table `tracks`) to compare against the last 60 days. Batch mode skips this.
- Golden replay input format (`t`, `action`) must match the `../web/sim.js` input parser.

## What works (MVP)

- Corner library (6 types, 2 compound)
- Spline-based geometry generation
- Feel labels + weekly rhythm
- Daily accent colors
- Abuse bot with 3 cheating strategies
- Golden replay generation
- 14 pre-generated JSON tracks

## What's not fully production-ready

- Similarity check against historical D1 archive (manual for batch)
- Hand-made signature tracks (tutorial, launch day, special days) — planned but not in this batch
- Mirrored versions (planned enhancement)
- Full replay accuracy match to the browser/Node sim (needs cross-testing)
