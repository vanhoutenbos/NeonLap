#!/usr/bin/env python3
"""Pre-generate the MVP 14-track rotation batch."""
import sys, os, json
sys.path.insert(0, os.path.dirname(__file__))
from generator import generate_track, write_track_json
from weekly_rhythm import get_weekly_feels


def main():
    out_dir = "tracks_output"
    # 14-day rotation starting 2026-11-01 (Saturday in reality, but let's treat as day 0 for rotation)
    tracks = []
    prev_labels: list = []
    for i in range(14):
        # Day strings
        day_str = f"2026-11-{i+1:02d}"
        seed = 10000 + i * 137 + 42  # deterministic seed progression
        weekly_pool = get_weekly_feels(i)
        # Pick feel avoiding same as previous 2 (simplified 1-day avoidance for batch)
        available = [f for f in weekly_pool if not prev_labels or f != prev_labels[-1]]
        feel_target = available[0] if available else weekly_pool[0]
        track = generate_track(day_str=day_str, seed=seed, generator_version="0.1.0",
                               feel_target=feel_target)
        # Ensure it passes abuse check (re-try with a new seed if not)
        max_tries = 5
        tries = 1
        while not track.get("abuse_check", {}).get("passed", False) and tries < max_tries:
            seed += 100
            track = generate_track(day_str=day_str, seed=seed, generator_version="0.1.0",
                                   feel_target=feel_target)
            tries += 1
        # If still fails, keep it but flag in README; for MVP we'll allow 1-2 failures in log
        path = write_track_json(track, out_dir)
        print(f"Generated {path} feel={track['feel_label']} abuse_passed={track['abuse_check']['passed']} time={track['golden_replay']['time']} seed={track['seed']}")
        tracks.append(track)
        prev_labels.append(track['feel_label'])
    # Write batch index
    with open(os.path.join(out_dir, "batch_index.json"), "w") as f:
        json.dump({"count": len(tracks), "days": [t["day"] for t in tracks]}, f, indent=2)
    print(f"Batch complete: {len(tracks)} tracks in {out_dir}/")


if __name__ == "main":
    main()
