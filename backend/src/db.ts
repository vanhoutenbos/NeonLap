import { Env, RunRecord, Session, User } from "./types";
import { SESSION_TTL_SECONDS } from "./config";

function nowIso(): string {
  return new Date().toISOString();
}

export function randomId(len: number): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz09";
  let id = "";
  for (let i = 0; i < len; i++) id += chars[Math.floor(Math.random() * chars.length)];
  return id;
}

export function generateName(): string {
  const adjectives = ["Swift", "Clever", "Silent", "Quick", "Bright", "Bold", "Sharp", "Sleek", "Rapid"];
  const animals = ["Otter", "Hare", "Fox", "Wolf", "Eagle", "Shark", "Deer", "Panther", "Owl", "Bear"];
  const adjective = adjectives[Math.floor(Math.random() * adjectives.length)];
  const animal = animals[Math.floor(Math.random() * animals.length)];
  const num = Math.floor(Math.random() * 900) + 10;
  return `${adjective}${animal}${num}`;
}

function mapUser(row: any): User {
  return {
    id: row.id,
    auth_provider: row.auth_provider,
    auth_subject_id: row.auth_subject_id,
    display_name: row.display_name,
    name_changed_at: row.name_changed_at,
    region: row.region,
    created_at: row.created_at,
  };
}

export async function getUserByAuth(env: Env, provider: string, subjectId: string): Promise<User | null> {
  const row = await env.DB.prepare(
    "SELECT * FROM users WHERE auth_provider = ? AND auth_subject_id = ?"
  ).bind(provider, subjectId).first() as any;
  return row ? mapUser(row) : null;
}

/**
 * Find the user for an OAuth identity, creating one when needed.
 * New accounts always get a generated name (never the provider name), and an
 * existing row is never overwritten: the display name belongs to the player.
 */
export async function upsertUser(env: Env, provider: string, subjectId: string, region: string | null): Promise<{ user: User; created: boolean }> {
  const existing = await getUserByAuth(env, provider, subjectId);
  if (existing) return { user: existing, created: false };

  const row = await env.DB.prepare(
    `INSERT INTO users (id, auth_provider, auth_subject_id, display_name, region)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(auth_provider, auth_subject_id) DO NOTHING
     RETURNING *`
  ).bind(randomId(20), provider, subjectId, generateName(), region).first() as any;

  if (row) return { user: mapUser(row), created: true };
  const raced = await getUserByAuth(env, provider, subjectId);
  if (!raced) throw new Error("Failed to upsert user");
  return { user: raced, created: false };
}

/** Rename a player. The user id stays stable; only the public display name changes. */
export async function updateDisplayName(env: Env, userId: string, displayName: string): Promise<User | null> {
  const row = await env.DB.prepare(
    `UPDATE users SET display_name = ?, name_changed_at = ? WHERE id = ? RETURNING *`
  ).bind(displayName, nowIso(), userId).first() as any;
  return row ? mapUser(row) : null;
}

export async function getSession(env: Env, token: string): Promise<Session | null> {
  // ISO strings compare correctly against an ISO `now`; avoid SQLite
  // datetime('now') here (its format sorts differently).
  const row = await env.DB.prepare(
    "SELECT * FROM sessions WHERE token = ? AND expires_at > ?"
  ).bind(token, nowIso()).first() as any;
  if (!row) return null;
  return { token: row.token, user_id: row.user_id, expires_at: row.expires_at };
}

export async function createSession(env: Env, userId: string, ttlSeconds = SESSION_TTL_SECONDS): Promise<string> {
  const token = randomId(32);
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
  await env.DB.prepare(
    "INSERT OR REPLACE INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)"
  ).bind(token, userId, expiresAt).run();
  return token;
}

export async function deleteSession(env: Env, token: string): Promise<void> {
  await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
}

// ---------- run tokens (start → upload binding) ----------

export async function createRunToken(
  env: Env,
  userId: string,
  day: string,
  trackId: string,
  ttlSeconds: number
): Promise<string> {
  const token = randomId(32);
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
  await env.DB.prepare(
    `INSERT INTO run_tokens (token, user_id, day, track_id, expires_at)
     VALUES (?, ?, ?, ?, ?)`
  ).bind(token, userId, day, trackId, expiresAt).run();
  return token;
}

export async function getRunToken(env: Env, token: string): Promise<any | null> {
  return await env.DB.prepare("SELECT * FROM run_tokens WHERE token = ?").bind(token).first() as any || null;
}

/** Atomic single-use claim; rejects expired tokens without trusting client time. */
export async function claimRunToken(env: Env, token: string): Promise<boolean> {
  const row = await env.DB.prepare(
    `UPDATE run_tokens SET used_at = ?
     WHERE token = ? AND used_at IS NULL AND expires_at > ?
     RETURNING token`
  ).bind(nowIso(), token, nowIso()).first() as any;
  return !!row;
}

// ---------- runs ----------

export async function storeRun(env: Env, run: Omit<RunRecord, "id">): Promise<string> {
  const sectors = run.sector_times_ms || [];
  const sectorMs = (i: number): number | null =>
    typeof sectors[i] === "number" && isFinite(sectors[i] as number) ? sectors[i] as number : null;

  const baseArgs = [
    randomId(20),
    run.user_id,
    run.day,
    run.track_id,
    run.token,
    run.variant,
    run.sim_version,
    JSON.stringify(run.inputs),
    run.claimed_time_ms,
    run.verified_time_ms,
    run.status,
    run.honeypot_filled,
    run.inputs_length,
    run.input_span_ms,
  ];

  // 3 sectors (F1-style thirds). Fall back to legacy insert if sector columns
  // are not migrated yet, so run submission still works.
  try {
    const row = await env.DB.prepare(
      `INSERT INTO runs
        (id, user_id, day, track_id, token, variant, sim_version, inputs,
         claimed_time_ms, verified_time_ms, status, honeypot_filled,
         inputs_length, input_span_ms, sector1_ms, sector2_ms, sector3_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id`
    ).bind(...baseArgs, sectorMs(0), sectorMs(1), sectorMs(2)).first() as any;
    if (!row) throw new Error("Failed to store run");
    return row.id as string;
  } catch (e: any) {
    const msg = String(e && e.message || e);
    if (!/no column|no such column|has no column/i.test(msg)) throw e;
    const row = await env.DB.prepare(
      `INSERT INTO runs
        (id, user_id, day, track_id, token, variant, sim_version, inputs,
         claimed_time_ms, verified_time_ms, status, honeypot_filled,
         inputs_length, input_span_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id`
    ).bind(...baseArgs).first() as any;
    if (!row) throw new Error("Failed to store run");
    return row.id as string;
  }
}

function leaderboardFilter(options: {
  day?: string;
  type: "global" | "region" | "friends";
  userId?: string;
  region?: string;
}): { clauses: string[]; binds: any[] } {
  const clauses = ["r.status = 'verified'"];
  const binds: any[] = [];
  if (options.day) { clauses.push("r.day = ?"); binds.push(options.day); }
  if (options.type === "region" && options.region) { clauses.push("u.region = ?"); binds.push(options.region); }
  if (options.type === "friends" && options.userId) {
    clauses.push("r.user_id IN (SELECT friend_user_id FROM friends WHERE user_id = ?)");
    binds.push(options.userId);
  }
  return { clauses, binds };
}

export async function getLeaderboard(env: Env, options: {
  day?: string;
  type: "global" | "region" | "friends";
  userId?: string;
  region?: string;
}): Promise<Array<{ user_id: string; display_name: string; time_ms: number; rank: number }>> {
  const { clauses, binds } = leaderboardFilter(options);

  const rows = await env.DB.prepare(
    `SELECT r.user_id, u.display_name, MIN(r.verified_time_ms) AS time_ms
     FROM runs r JOIN users u ON u.id = r.user_id
     WHERE ${clauses.join(" AND ")}
     GROUP BY r.user_id, u.display_name
     ORDER BY time_ms ASC
     LIMIT 100`
  ).bind(...binds).all() as any;

  return (rows.results || []).map((row: any, index: number) => ({
    user_id: row.user_id,
    display_name: row.display_name,
    time_ms: row.time_ms,
    rank: index + 1,
  }));
}

/** Best single verified sector per sector (1..3) for the same board filter. */
export async function getBestSectors(env: Env, options: {
  day?: string;
  type: "global" | "region" | "friends";
  userId?: string;
  region?: string;
}): Promise<Array<{ sector: number; user_id: string; display_name: string; time_ms: number }>> {
  const { clauses, binds } = leaderboardFilter(options);

  const lookups = [1, 2, 3].map(async (sector) => {
    const col = `r.sector${sector}_ms`;
    try {
      const row = await env.DB.prepare(
        `SELECT r.user_id, u.display_name, ${col} AS time_ms
         FROM runs r JOIN users u ON u.id = r.user_id
         WHERE ${clauses.join(" AND ")} AND ${col} IS NOT NULL
         ORDER BY ${col} ASC, r.verified_time_ms ASC, r.user_id ASC
         LIMIT 1`
      ).bind(...binds).first() as any;
      return row ? {
        sector,
        user_id: row.user_id,
        display_name: row.display_name,
        time_ms: row.time_ms,
      } : null;
    } catch (e: any) {
      // Migration 0003 may not be applied yet; keep leaderboard working.
      const msg = String(e && e.message || e);
      if (/no column|no such column|has no column/i.test(msg)) return null;
      throw e;
    }
  });

  const rows = await Promise.all(lookups);
  return rows.filter((r): r is { sector: number; user_id: string; display_name: string; time_ms: number } => !!r);
}

