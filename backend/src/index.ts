import {
  buildDiscordAuthUrl,
  buildGoogleAuthUrl,
  callbackUri,
  decodeState,
  encodeState,
  exchangeDiscordCode,
  exchangeGoogleCode,
  isAllowedReturnUrl,
} from "./auth";
import { Calendar } from "./calendar";
import { allowedOrigins, claimToleranceMs, runTokenTtlSeconds, SESSION_TTL_SECONDS, simVersion } from "./config";
import {
  claimRunToken,
  createRunToken,
  createSession,
  deleteSession,
  getBestSectors,
  getLeaderboard,
  getRunToken,
  getSession,
  randomId,
  storeRun,
  updateDisplayName,
  upsertUser,
} from "./db";
import { rateLimitRunStart, rateLimitRunUpload } from "./ratelimit";
import { Sim } from "./sim";
import { getTodayTrack, getTrackForDay, todayUtc, trackMeta, trackResponse } from "./tracks";
import { Env, SimInput } from "./types";
import VerifyCore, { VerificationResult } from "./verify-core.js";

function sessionCookie(token: string, maxAge = SESSION_TTL_SECONDS): string {
  return `session_token=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

function clearSessionCookie(): string {
  return "session_token=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0";
}

/**
 * Shared post-login response for OAuth callbacks: redirect to the (already
 * allowlist-revalidated) return URL with `auth_token`, or return JSON with the
 * session cookie for direct/dev callback use.
 */
function loginResponse(
  sessionToken: string,
  userBody: { id: string; display_name: string; region: string | null; created_at: string },
  returnTo: string | null,
  corsHeaders: Record<string, string>,
  welcome = false
): Response {
  if (returnTo) {
    const target = new URL(returnTo);
    target.searchParams.set("auth_token", sessionToken);
    // New accounts are sent back with a flag so the web app can ask for a
    // username right after sign-up (the provider name is never used).
    if (welcome) target.searchParams.set("welcome", "1");
    return new Response(null, {
      status: 302,
      headers: {
        Location: target.toString(),
        "Set-Cookie": sessionCookie(sessionToken),
        "Cache-Control": "no-store",
        ...corsHeaders,
      },
    });
  }

  // Dev / direct-callback compatibility: keep the JSON response.
  return jsonLogin(sessionToken, userBody, corsHeaders, welcome);
}

function jsonLogin(
  sessionToken: string,
  userBody: { id: string; display_name: string; region: string | null; created_at: string },
  corsHeaders: Record<string, string>,
  welcome = false
): Response {
  return new Response(JSON.stringify({ user: userBody, session_token: sessionToken, ...(welcome ? { welcome: true } : {}) }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders,
      "Set-Cookie": sessionCookie(sessionToken),
      "Cache-Control": "no-store",
    },
  });
}

async function readJsonObject(request: Request): Promise<Record<string, any>> {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? body as Record<string, any> : {};
  } catch (e) {
    return {};
  }
}

function inputSpanMs(inputs: unknown): number {
  if (!Array.isArray(inputs) || !inputs.length) return 0;
  const times = inputs
    .map((i: any) => (Array.isArray(i) ? i[0] : i && i.t))
    .filter((t: any) => typeof t === "number" && isFinite(t)) as number[];
  return times.length ? Math.max(...times) - Math.min(...times) : 0;
}

/**
 * Normalise a player-chosen username: 3-20 characters, letters/numbers plus
 * spaces and `_ - . '`, starting with a letter or number. Returns null when the
 * value is not acceptable.
 */
function normalizeDisplayName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.normalize("NFKC").replace(/\s+/g, " ").trim();
  if (name.length < 3 || name.length > 20) return null;
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _.'-]*$/u.test(name)) return null;
  return name;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    const requestOrigin = request.headers.get("Origin") || "";
    const allowed = allowedOrigins(env, url.origin).map((o) => o.replace(/\/+$/, ""));
    const corsHeaders: Record<string, string> = requestOrigin && allowed.includes(requestOrigin.replace(/\/+$/, ""))
      ? {
          "Access-Control-Allow-Origin": requestOrigin,
          "Access-Control-Allow-Credentials": "true",
          Vary: "Origin",
        }
      : { "Access-Control-Allow-Origin": "*" };
    corsHeaders["Access-Control-Allow-Methods"] = "GET, POST, PATCH, OPTIONS";
    corsHeaders["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
    corsHeaders["Access-Control-Max-Age"] = "86400";

    if (method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });

    const json = (data: any, status = 200, extraHeaders?: Record<string, string>): Response =>
      new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json", ...corsHeaders, ...extraHeaders },
      });

    const getSessionToken = (): string | null => {
      const authHeader = request.headers.get("Authorization");
      if (authHeader && authHeader.startsWith("Bearer ")) return authHeader.slice(7).trim();
      const cookieHeader = request.headers.get("Cookie");
      const match = cookieHeader && cookieHeader.match(/session_token=([^;]+)/);
      return match ? match[1] : null;
    };

    const getClientIP = (): string => request.headers.get("CF-Connecting-IP") || "unknown";

    const requireUser = async (): Promise<{ token: string; userId: string } | Response> => {
      const token = getSessionToken();
      if (!token) return json({ error: "Not authenticated" }, 401);
      const session = await getSession(env, token);
      if (!session) return json({ error: "Invalid session" }, 401);
      return { token, userId: session.user_id };
    };

    try {
      // ---------- auth ----------
      if (path === "/auth/google" && method === "POST") {
        if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
          return json({ error: "Google OAuth is not configured on this Worker" }, 503);
        }
        const body = await readJsonObject(request);
        const returnTo = isAllowedReturnUrl(body.return_to, env, url.origin);
        const redirectUri = callbackUri(body.redirect_uri, url);
        const state = encodeState({ r: returnTo, rd: redirectUri, n: randomId(16) });
        return json({ auth_url: buildGoogleAuthUrl(env.GOOGLE_CLIENT_ID, redirectUri, state) });
      }

      if (path === "/auth/google/callback" && method === "GET") {
        const oauthError = url.searchParams.get("error");
        if (oauthError) return json({ error: "Google authorization failed", detail: oauthError }, 401);

        const code = url.searchParams.get("code");
        if (!code) return json({ error: "Missing authorization code" }, 400);

        const state = decodeState(url.searchParams.get("state"));
        // Re-validate: state is untrusted input, never an open redirect.
        const returnTo = isAllowedReturnUrl(state?.r, env, url.origin);
        const redirectUri = callbackUri(state?.rd, url);

        const info = await exchangeGoogleCode(env, code, redirectUri);
        if (!info) return json({ error: "Failed to exchange token" }, 401);

        const { user, created } = await upsertUser(env, "google", info.sub, null);
        const sessionToken = await createSession(env, user.id);
        const userBody = {
          id: user.id,
          display_name: user.display_name,
          region: user.region,
          created_at: user.created_at,
        };

        return loginResponse(sessionToken, userBody, returnTo, corsHeaders, created);
      }

      if (path === "/auth/discord" && method === "POST") {
        if (!env.DISCORD_CLIENT_ID || !env.DISCORD_CLIENT_SECRET) {
          return json({ error: "Discord OAuth is not configured on this Worker" }, 503);
        }
        const body = await readJsonObject(request);
        const returnTo = isAllowedReturnUrl(body.return_to, env, url.origin);
        const redirectUri = callbackUri(body.redirect_uri, url, "/auth/discord/callback");
        const state = encodeState({ r: returnTo, rd: redirectUri, n: randomId(16) });
        return json({ auth_url: buildDiscordAuthUrl(env.DISCORD_CLIENT_ID, redirectUri, state) });
      }

      if (path === "/auth/discord/callback" && method === "GET") {
        const oauthError = url.searchParams.get("error");
        if (oauthError) return json({ error: "Discord authorization failed", detail: oauthError }, 401);

        const code = url.searchParams.get("code");
        if (!code) return json({ error: "Missing authorization code" }, 400);

        const state = decodeState(url.searchParams.get("state"));
        // Re-validate: state is untrusted input, never an open redirect.
        const returnTo = isAllowedReturnUrl(state?.r, env, url.origin);
        const redirectUri = callbackUri(state?.rd, url, "/auth/discord/callback");

        const info = await exchangeDiscordCode(env, code, redirectUri);
        if (!info) return json({ error: "Failed to exchange token" }, 401);

        const { user, created } = await upsertUser(env, "discord", info.sub, null);
        const sessionToken = await createSession(env, user.id);
        const userBody = {
          id: user.id,
          display_name: user.display_name,
          region: user.region,
          created_at: user.created_at,
        };

        return loginResponse(sessionToken, userBody, returnTo, corsHeaders, created);
      }

      if (path === "/me" && method === "GET") {
        const auth = await requireUser();
        if (auth instanceof Response) return auth;
        const user = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(auth.userId).first() as any;
        if (!user) return json({ error: "User not found" }, 404);
        return json({
          id: user.id,
          display_name: user.display_name,
          name_changed_at: user.name_changed_at,
          region: user.region,
          created_at: user.created_at,
        }, 200, { "Cache-Control": "no-store" });
      }

      if (path === "/me" && method === "PATCH") {
        const auth = await requireUser();
        if (auth instanceof Response) return auth;
        const body = await readJsonObject(request);
        const name = normalizeDisplayName(body.display_name);
        if (!name) {
          return json({ error: "Username must be 3-20 characters: letters, numbers, spaces, _ - . '" }, 400);
        }
        const user = await updateDisplayName(env, auth.userId, name);
        if (!user) return json({ error: "User not found" }, 404);
        return json({
          id: user.id,
          display_name: user.display_name,
          name_changed_at: user.name_changed_at,
          region: user.region,
          created_at: user.created_at,
        }, 200, { "Cache-Control": "no-store" });
      }

      if (path === "/logout" && method === "POST") {
        const token = getSessionToken();
        if (token) await deleteSession(env, token);
        return json({ message: "Logged out" }, 200, { "Set-Cookie": clearSessionCookie() });
      }

      // ---------- tracks ----------
      if ((path === "/tracks/today" || path === "/tracks") && method === "GET") {
        const day = path === "/tracks/today"
          ? todayUtc()
          : (url.searchParams.get("day") || todayUtc());
        if (!Calendar.parseDateStr(day)) return json({ error: "Invalid day (expected YYYY-MM-DD)" }, 400);
        const track = await getTrackForDay(env, day);
        if (!track) return json({ error: "Track not found for this day" }, 404);
        return json(trackResponse(track), 200, { "Cache-Control": "public, max-age=60" });
      }

      // ---------- runs ----------
      if (path === "/run-start" && method === "POST") {
        const auth = await requireUser();
        if (auth instanceof Response) return auth;
        if (!await rateLimitRunStart(env, auth.userId, getClientIP())) {
          return json({ error: "Rate limit exceeded. Try again later." }, 429);
        }

        const body = await readJsonObject(request);
        const day = typeof body.day === "string" && body.day ? body.day : todayUtc();
        if (!Calendar.parseDateStr(day)) return json({ error: "Invalid day (expected YYYY-MM-DD)" }, 400);

        const track = await getTrackForDay(env, day);
        if (!track) return json({ error: "Track not found for this day" }, 404);

        const runToken = await createRunToken(
          env, auth.userId, day, track.track_id, runTokenTtlSeconds(env)
        );
        return json({
          token: runToken,
          track: trackMeta(track),
          start_time: Date.now(),
        }, 200, { "Cache-Control": "no-store" });
      }

      if (path === "/run-upload" && method === "POST") {
        const auth = await requireUser();
        if (auth instanceof Response) return auth;
        if (!await rateLimitRunUpload(env, auth.userId, getClientIP())) {
          return json({ error: "Rate limit exceeded" }, 429);
        }

        let parsed: any;
        try {
          parsed = await request.json();
        } catch (e) {
          return json({ error: "Invalid JSON body" }, 400);
        }
        if (!parsed || typeof parsed !== "object") return json({ error: "Invalid JSON body" }, 400);

        const token = parsed.token;
        if (typeof token !== "string" || !token) return json({ error: "Missing run token" }, 400);

        const runToken = await getRunToken(env, token);
        if (!runToken || runToken.user_id !== auth.userId) {
          return json({ error: "Run token not found for this user" }, 400);
        }
        if (!await claimRunToken(env, token)) {
          return json({ error: "Run token expired or already used" }, 400);
        }

        const track = await getTrackForDay(env, runToken.day);
        if (!track || track.track_id !== runToken.track_id) {
          return json({ error: "Track for run token not found" }, 404);
        }

        const honeypotFilled = parsed.honeypot === undefined || parsed.honeypot === null || parsed.honeypot === ""
          ? 0
          : 1;
        const claimedTimeMs = typeof parsed.claimed_time_ms === "number" && isFinite(parsed.claimed_time_ms)
          ? parsed.claimed_time_ms
          : null;
        const inputs = parsed.inputs as SimInput[];

        let result: VerificationResult;
        if (honeypotFilled) {
          result = { ok: false, status: "rejected", reason: "honeypot filled" };
        } else {
          result = VerifyCore.simulateVerified(
            Sim, track.spline, inputs, claimedTimeMs, claimToleranceMs(env)
          );
        }

        const status = result.status;
        // Always the server-replayed time; the client's claim is audit-only.
        const verifiedTime = typeof result.verified_time_ms === "number" ? result.verified_time_ms : null;

        const runId = await storeRun(env, {
          user_id: auth.userId,
          day: runToken.day,
          track_id: runToken.track_id,
          token,
          variant: track.variant,
          sim_version: simVersion(env),
          inputs: Array.isArray(inputs) ? inputs : [],
          claimed_time_ms: claimedTimeMs,
          verified_time_ms: verifiedTime,
          sector_times_ms: result.sector_times_ms || null,
          status,
          honeypot_filled: honeypotFilled,
          inputs_length: Array.isArray(inputs) ? inputs.length : 0,
          input_span_ms: result.span_ms || inputSpanMs(inputs),
        });

        return json({
          run_id: runId,
          status,
          ...(verifiedTime !== null ? { verified_time_ms: verifiedTime } : {}),
          message: status === "verified"
            ? "Run verified by server replay"
            : (result.reason || "Run rejected"),
        }, 200, { "Cache-Control": "no-store" });
      }

      // ---------- leaderboard (Sprint 2 UI; API already available) ----------
      if (path === "/leaderboard" && method === "GET") {
        const type = url.searchParams.get("type") || "global";
        if (!["global", "region", "friends"].includes(type)) {
          return json({ error: "Invalid leaderboard type" }, 400);
        }
        const token = getSessionToken();
        const session = token ? await getSession(env, token) : null;
        let region: string | undefined;
        if (session) {
          const user = await env.DB.prepare("SELECT region FROM users WHERE id = ?")
            .bind(session.user_id).first() as any;
          region = user?.region || undefined;
        }
        const day = url.searchParams.get("day") || undefined;
        const options = {
          type: type as "global" | "region" | "friends",
          userId: session?.user_id,
          region,
          day,
        };
        const [results, sectorBests] = await Promise.all([
          getLeaderboard(env, options),
          getBestSectors(env, options),
        ]);
        return json({
          type,
          day: day || todayUtc(),
          results,
          sector_bests: sectorBests,
        }, 200, { "Cache-Control": "public, max-age=30" });
      }

      if (path === "/health" && method === "GET") {
        return json({
          ok: true,
          api_base_url: env.API_BASE_URL || url.origin,
          sim_version: simVersion(env),
          env: env.ENV || "development",
        }, 200, { "Cache-Control": "no-store" });
      }

      return json({
        error: "Not found",
        available: [
          "/auth/google", "/auth/google/callback",
          "/auth/discord", "/auth/discord/callback",
          "/me", "/logout",
          "/tracks/today", "/tracks", "/run-start", "/run-upload",
          "/leaderboard", "/health",
        ],
      }, 404);
    } catch (e: any) {
      console.error("Worker error:", e);
      return json({ error: e && e.message ? e.message : "Internal server error" }, 500);
    }
  },
};
