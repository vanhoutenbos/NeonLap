-- Neon Lap — D1 migration 0001 (initial schema)
-- EU-region, GDPR-aware, minimal anti-cheat (Phase 1 / MVP)

-- Users (generated names, Google OAuth)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  auth_provider TEXT NOT NULL DEFAULT 'google',
  auth_subject_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  name_changed_at TEXT,
  region TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(auth_provider, auth_subject_id)
);
CREATE INDEX IF NOT EXISTS idx_users_auth ON users(auth_provider, auth_subject_id);
CREATE INDEX IF NOT EXISTS idx_users_region ON users(region);

-- Tracks (legacy daily table; Sprint 1 uses `track_days` from migration 0002)
CREATE TABLE IF NOT EXISTS tracks (
  day TEXT PRIMARY KEY,           -- YYYY-MM-DD UTC
  seed INTEGER NOT NULL,
  generator_version TEXT NOT NULL DEFAULT 'v1',
  feel_label TEXT NOT NULL CHECK(feel_label IN ('sprint','technical','flowing','brutal','classic','wacky')),
  status TEXT NOT NULL DEFAULT 'approved' CHECK(status IN ('proposed','approved','rejected')),
  accent_color TEXT DEFAULT 'cyan',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tracks_day ON tracks(day);

-- Runs (inputs only; server calculates time in v2.0 container sim)
CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  day TEXT NOT NULL,              -- YYYY-MM-DD UTC of the track
  token TEXT NOT NULL UNIQUE,
  inputs TEXT NOT NULL,           -- JSON array: [{"t":ms,"a":0|1}, ...] press=0/release=1
  claimed_time_ms INTEGER,        -- untrusted client value (reference only)
  verified_time_ms INTEGER,       -- server-computed (v2.0) or plausibility-derived (MVP)
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','verified','rejected')),
  honeypot_filled INTEGER DEFAULT 0, -- 1 = bot filled hidden field → reject
  inputs_length INTEGER DEFAULT 0,
  input_span_ms INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_runs_user_day ON runs(user_id, day);
CREATE INDEX IF NOT EXISTS idx_runs_day_status_time ON runs(day, status, verified_time_ms);
CREATE INDEX IF NOT EXISTS idx_runs_token ON runs(token);

-- Sessions (D1-based cookie/session; encrypted with SESSION_SECRET via Workers)
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token);

-- Friends
CREATE TABLE IF NOT EXISTS friends (
  user_id TEXT NOT NULL,
  friend_user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, friend_user_id),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (friend_user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_friends_friend ON friends(friend_user_id);

-- Leagues (weekly/monthly all-round)
CREATE TABLE IF NOT EXISTS leagues (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('weekly','monthly')),
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_leagues_type_period ON leagues(type, period_start);

-- League members
CREATE TABLE IF NOT EXISTS league_members (
  league_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (league_id, user_id),
  FOREIGN KEY (league_id) REFERENCES leagues(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_lm_user ON league_members(user_id);

-- Points (weekly/monthly all-round scores)
CREATE TABLE IF NOT EXISTS points (
  user_id TEXT NOT NULL,
  period TEXT NOT NULL CHECK(period IN ('weekly','monthly')),
  period_start TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, period, period_start),
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_points_score ON points(score DESC);

-- Rate limits (per-account + per-IP tracking)
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,           -- e.g. "acct:<user_id>:runstart"
  window_start TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_rl_window ON rate_limits(window_start);
