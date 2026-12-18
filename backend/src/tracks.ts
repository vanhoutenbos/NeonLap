import { Env, Track } from "./types";
import { Calendar } from "./calendar";
import { simVersion } from "./config";

// Bundled read-only track data for local dev / D1 fallback. These imports are
// resolved at build time; web/tracks is never modified by the Worker.
import libraryJson from "../../web/tracks/library.json";
import n1 from "../../web/tracks/track_n1_seed70000.json";
import n2 from "../../web/tracks/track_n2_seed71822.json";
import n3 from "../../web/tracks/track_n3_seed72000.json";
import n4 from "../../web/tracks/track_n4_seed73137.json";
import n5 from "../../web/tracks/track_n5_seed74685.json";
import n6 from "../../web/tracks/track_n6_seed75548.json";
import w1 from "../../web/tracks/track_w1_seed76000.json";
import w2 from "../../web/tracks/track_w2_seed77548.json";
import w3 from "../../web/tracks/track_w3_seed78137.json";

const LIBRARY: any = libraryJson;
const TRACK_FILES: Record<string, any> = { n1, n2, n3, n4, n5, n6, w1, w2, w3 };

/** Client-facing shape — no internal `source` field. */
export function trackResponse(track: Track) {
  return {
    day: track.day,
    track_id: track.track_id,
    seed: track.seed,
    generator_version: track.generator_version,
    feel_label: track.feel_label,
    status: track.status,
    accent_color: track.accent_color,
    kind: track.kind,
    variant: track.variant,
    spline: track.spline,
    sim_version: track.sim_version,
  };
}

/** Metadata only (used by /run-start; /tracks?day= carries the spline). */
export function trackMeta(track: Track) {
  return {
    day: track.day,
    track_id: track.track_id,
    seed: track.seed,
    generator_version: track.generator_version,
    feel_label: track.feel_label,
    variant: track.variant,
    sim_version: track.sim_version,
  };
}

export function todayUtc(): string {
  return Calendar.dateStrOf(new Date());
}

/** Same calendar + variant algorithm as web, with the mirror spline applied. */
export function bundledTrackForDay(day: string, env: Env): Track | null {
  if (!Calendar.parseDateStr(day)) return null;
  const trackId = Calendar.trackIdForDate(day, LIBRARY);
  if (!trackId || !TRACK_FILES[trackId]) return null;

  const data = TRACK_FILES[trackId];
  const meta = LIBRARY.tracks[trackId] || {};
  const kind = meta.kind || data.kind || "normal";
  const variant = Calendar.computeVariant(day, kind);
  const spline: number[][] = variant === "mirror"
    ? data.spline.map((p: number[]) => [-p[0], p[1]])
    : data.spline;

  return {
    day,
    track_id: trackId,
    seed: data.seed !== undefined ? data.seed : meta.seed,
    generator_version: data.generator_version || "0.2.0",
    feel_label: data.feel_label || meta.feel_label || "sprint",
    status: "approved",
    accent_color: data.accent_color || meta.accent_color || null,
    kind,
    variant,
    spline,
    sim_version: simVersion(env),
    source: "bundled",
  };
}

function rowToTrack(row: any, env: Env): Track | null {
  let spline: number[][];
  try {
    spline = typeof row.spline === "string" ? JSON.parse(row.spline) : row.spline;
  } catch (e) {
    return null; // corrupt D1 row → fall back to bundled data
  }
  if (!Array.isArray(spline)) return null;
  return {
    day: row.day,
    track_id: row.track_id,
    seed: row.seed,
    generator_version: row.generator_version,
    feel_label: row.feel_label,
    status: row.status || "approved",
    accent_color: row.accent_color,
    kind: row.kind || "normal",
    variant: row.variant || null,
    spline,
    sim_version: row.sim_version || simVersion(env),
    source: "d1",
  };
}

/** D1 is authoritative when seeded; bundled JSON keeps local dev working. */
export async function getTrackForDay(env: Env, day: string): Promise<Track | null> {
  if (!Calendar.parseDateStr(day)) return null;

  // D1 may be unbound during local dev / first deploy. Never let a missing DB
  // break track delivery: fall back to the bundled JSON in that case.
  let row: any = null;
  try {
    row = await env.DB.prepare("SELECT * FROM track_days WHERE day = ?").bind(day).first() as any;
  } catch (e) {
    console.warn("Neon Lap: D1 track lookup failed, using bundled track", e);
  }

  return (row && rowToTrack(row, env)) || bundledTrackForDay(day, env);
}

export async function getTodayTrack(env: Env): Promise<Track | null> {
  return getTrackForDay(env, todayUtc());
}
