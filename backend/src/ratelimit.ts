import { Env } from "./types";

export async function rateLimitCheck(
  env: Env,
  key: string,
  maxPerWindow = 20,
  windowMs = 24 * 60 * 60 * 1000
): Promise<boolean> {
  const now = new Date();
  const nowIso = now.toISOString();
  // The stored `window_start` is the anchor of the current window. It is
  // expired once it is older than `now - windowMs` (ISO strings sort safely).
  const expiryThreshold = new Date(now.getTime() - windowMs).toISOString();

  const existing = await env.DB.prepare(
    "SELECT count, window_start FROM rate_limits WHERE key = ?"
  ).bind(key).first() as any;

  if (!existing) {
    await env.DB.prepare(
      "INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)"
    ).bind(key, nowIso).run();
    return true;
  }

  if (existing.window_start < expiryThreshold) {
    await env.DB.prepare(
      "UPDATE rate_limits SET window_start = ?, count = 1, updated_at = datetime('now') WHERE key = ?"
    ).bind(nowIso, key).run();
    return true;
  }

  if (existing.count >= maxPerWindow) return false;

  await env.DB.prepare(
    "UPDATE rate_limits SET count = count + 1, updated_at = datetime('now') WHERE key = ?"
  ).bind(key).run();
  return true;
}

/**
 * Separate bucket for uploads: starting a run must never block its upload.
 *
 * Limits are per account (and per IP as a backstop). A racing lap takes
 * ~40s, so players legitimately start+upload several runs per minute. The
 * old 1-per-30s limit meant lap 2's `startRun` was rate-limited within 30s
 * of lap 1, leaving `runToken` null and the run unsubmittable. The limits
 * below still stop burst spam while allowing normal back-to-back racing.
 */
export async function rateLimitBucket(env: Env, userId: string | undefined, ip: string | undefined, suffix: string): Promise<boolean> {
  if (userId) {
    if (!await rateLimitCheck(env, `acct:${userId}:${suffix}`, 30, 30 * 1000)) return false;
  }
  if (ip) {
    if (!await rateLimitCheck(env, `ip:${ip}:${suffix}`, 10, 30 * 1000)) return false;
  }
  if (userId) {
    if (!await rateLimitCheck(env, `acct:${userId}:${suffix}-day`, 100, 24 * 60 * 60 * 1000)) return false;
  }
  return true;
}

export function rateLimitRunStart(env: Env, userId?: string, ip?: string): Promise<boolean> {
  return rateLimitBucket(env, userId, ip, "runstart");
}

export function rateLimitRunUpload(env: Env, userId?: string, ip?: string): Promise<boolean> {
  return rateLimitBucket(env, userId, ip, "runupload");
}
