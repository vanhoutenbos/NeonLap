import { Env } from "./types";

export const DEFAULT_SIM_VERSION = "sim.js@2026-12";
export const DEFAULT_CLAIM_TOLERANCE_MS = 250;
export const DEFAULT_RUN_TOKEN_TTL_SECONDS = 30 * 60;
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

export function simVersion(env: Env): string {
  return env.SIM_VERSION || DEFAULT_SIM_VERSION;
}

export function claimToleranceMs(env: Env): number {
  const value = Number(env.CLAIM_TOLERANCE_MS);
  return Number.isFinite(value) && value >= 0 ? value : DEFAULT_CLAIM_TOLERANCE_MS;
}

export function runTokenTtlSeconds(env: Env): number {
  const value = Number(env.RUN_TOKEN_TTL_SECONDS);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_RUN_TOKEN_TTL_SECONDS;
}

/** comma-separated allowlist from wrangler.toml [vars] */
export function allowedOrigins(env: Env, requestOrigin: string): string[] {
  const configured = (env.ALLOWED_RETURN_ORIGINS || "")
    .split(",")
    .map((s) => s.trim().replace(/\/$/, ""))
    .filter(Boolean);
  const webOrigin = (env.WEB_APP_ORIGIN || "").trim().replace(/\/$/, "");
  if (webOrigin && !configured.includes(webOrigin)) configured.push(webOrigin);
  if (!configured.length) configured.push(requestOrigin);
  return configured;
}
