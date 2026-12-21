export interface Env {
  DB: D1Database;
  // Secrets (set via `wrangler secret put`; never in wrangler.toml/vars)
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  DISCORD_CLIENT_ID?: string;
  DISCORD_CLIENT_SECRET?: string;
  // Non-secret config (wrangler.toml [vars])
  ENV?: string;
  API_BASE_URL?: string;
  WEB_APP_ORIGIN?: string;
  ALLOWED_RETURN_ORIGINS?: string;
  SIM_VERSION?: string;
  CLAIM_TOLERANCE_MS?: string;
  RUN_TOKEN_TTL_SECONDS?: string;
  R2?: any; // reserved for v2.0 replay/container output
}

export interface User {
  id: string;
  auth_provider: string;
  auth_subject_id: string;
  display_name: string;
  name_changed_at: string | null;
  region: string | null;
  created_at: string;
}

export interface Session {
  token: string;
  user_id: string;
  expires_at: string;
}

/** One input event: t = ms from race start, a = 0 press / 1 release. */
export interface SimInput {
  t: number;
  a: 0 | 1;
}

/** Full daily track payload used by both the client and the server re-sim. */
export interface Track {
  day: string; // YYYY-MM-DD (UTC)
  track_id: string;
  seed: number;
  generator_version: string;
  feel_label: string;
  status: string;
  accent_color: string | null;
  kind: string;
  variant: string | null;
  spline: number[][]; // effective spline (mirror variant already applied)
  sim_version: string;
  source?: "d1" | "bundled";
}

export interface RunToken {
  token: string;
  user_id: string;
  day: string;
  track_id: string;
  created_at: string;
  expires_at: string;
  used_at: string | null;
}

export interface RunRecord {
  id: string;
  user_id: string;
  day: string;
  track_id: string;
  token: string;
  variant: string | null;
  sim_version: string;
  inputs: SimInput[];
  claimed_time_ms: number | null;
  verified_time_ms: number | null;
  /** Three sector durations in ms (1/3, 2/3, finish), derived from server replay (null for legacy runs). */
  sector_times_ms?: Array<number | null> | null;
  status: "verified" | "rejected";
  honeypot_filled: number;
  inputs_length: number;
  input_span_ms: number;
}
