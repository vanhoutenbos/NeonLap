-- Neon Lap — D1 migration 0002 (Sprint 1: trusted runs + daily track data)
-- Fresh installs: applied after 0001. Existing databases: run
-- `wrangler d1 migrations apply neon-lap-db --remote` once; this file is
-- applied in full because D1 tracks which migrations already ran.

-- Binds a session user to one daily-track attempt (start → upload).
CREATE TABLE IF NOT EXISTS run_tokens (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  day TEXT NOT NULL,              -- YYYY-MM-DD UTC of the seeded track
  track_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,       -- ISO-8601 UTC; compared against ISO now
  used_at TEXT,                  -- set atomically on the first upload
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_run_tokens_user_day ON run_tokens(user_id, day);
CREATE INDEX IF NOT EXISTS idx_run_tokens_expiry ON run_tokens(expires_at);

-- Authoritative daily track payload. `spline` is the EFFECTIVE spline:
-- already mirrored on mirror Fridays, so client render and server replay match.
CREATE TABLE IF NOT EXISTS track_days (
  day TEXT PRIMARY KEY,
  track_id TEXT NOT NULL,
  seed INTEGER NOT NULL,
  generator_version TEXT NOT NULL,
  feel_label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'approved',
  accent_color TEXT,
  kind TEXT NOT NULL DEFAULT 'normal',
  variant TEXT,
  spline TEXT NOT NULL,          -- JSON [[x,y], ...]
  sim_version TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_track_days_track ON track_days(track_id);

-- Audit columns on runs (all runs kept; only `verified` are leaderboard-eligible).
ALTER TABLE runs ADD COLUMN track_id TEXT;
ALTER TABLE runs ADD COLUMN variant TEXT;
ALTER TABLE runs ADD COLUMN sim_version TEXT;
CREATE INDEX IF NOT EXISTS idx_runs_user_day_track ON runs(user_id, day, track_id, status, verified_time_ms);
