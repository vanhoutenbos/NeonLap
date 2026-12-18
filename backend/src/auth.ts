import { allowedOrigins } from "./config";
import { Env } from "./types";

interface OAuthState {
  /** allowlisted URL to return to after login (may be null) */
  r?: string | null;
  /** callback URI used both for the auth request and the code exchange */
  rd?: string | null;
  /** nonce; makes each state unique */
  n?: string;
}

export function buildGoogleAuthUrl(clientId: string, redirectUri: string, state?: string): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    access_type: "offline",
  });
  if (state) params.set("state", state);
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function buildDiscordAuthUrl(clientId: string, redirectUri: string, state?: string): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "identify",
  });
  if (state) params.set("state", state);
  return `https://discord.com/oauth2/authorize?${params.toString()}`;
}

function base64urlEncode(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64urlDecode(value: string): string {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeState(state: OAuthState): string {
  return base64urlEncode(JSON.stringify(state));
}

export function decodeState(value: string | null): OAuthState | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(base64urlDecode(value));
    return parsed && typeof parsed === "object" ? parsed as OAuthState : null;
  } catch (e) {
    return null;
  }
}

/**
 * Validate a post-login return URL against ALLOWED_RETURN_ORIGINS.
 * Relative paths resolve against WEB_APP_ORIGIN (first allowlist entry otherwise).
 * Returns a normalised absolute URL, or null when the value is not allowed.
 */
export function isAllowedReturnUrl(value: unknown, env: Env, requestOrigin: string): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const origins = allowedOrigins(env, requestOrigin);
  let target: URL;
  try {
    if (value.startsWith("/") && !value.startsWith("//")) {
      const base = (env.WEB_APP_ORIGIN || origins[0] || requestOrigin).replace(/\/+$/, "");
      target = new URL(value, base);
    } else {
      target = new URL(value);
    }
  } catch (e) {
    return null;
  }
  if (target.protocol !== "http:" && target.protocol !== "https:") return null;
  if (!origins.includes(target.origin)) return null;
  return target.toString();
}

/**
 * Legacy `redirect_uri` support, restricted to this Worker's callback.
 * `callbackPath` selects the provider-specific callback route; the default
 * preserves the original Google `/auth/google/callback` behaviour.
 */
export function callbackUri(value: unknown, requestUrl: URL, callbackPath = "/auth/google/callback"): string {
  const fallback = `${requestUrl.origin}${callbackPath}`;
  if (typeof value !== "string" || !value) return fallback;
  try {
    const candidate = new URL(value);
    if (candidate.origin === requestUrl.origin && candidate.pathname === callbackPath) {
      return candidate.toString();
    }
  } catch (e) {
    // ignore malformed value
  }
  return fallback;
}

export async function exchangeGoogleCode(
  env: Env,
  code: string,
  redirectUri: string
): Promise<{ sub: string; email?: string; name?: string; picture?: string } | null> {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = env;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
    throw new Error("Google OAuth not configured");
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }).toString(),
  });

  if (!tokenRes.ok) {
    console.error("Google token exchange failed:", await tokenRes.text());
    return null;
  }

  const tokenData = await tokenRes.json() as any;
  if (!tokenData || !tokenData.access_token) return null;

  const userRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!userRes.ok) return null;

  const info = await userRes.json() as any;
  if (!info || !info.sub) return null;
  return { sub: info.sub, email: info.email, name: info.name, picture: info.picture };
}

/**
 * Discord OAuth2: exchange the code at discord.com/api/oauth2/token
 * (x-www-form-urlencoded) and fetch the profile from discord.com/api/users/@me.
 * Returns `null` on any network/protocol failure; throws when not configured.
 */
export async function exchangeDiscordCode(
  env: Env,
  code: string,
  redirectUri: string
): Promise<{ sub: string; name?: string; email?: string } | null> {
  const { DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET } = env;
  if (!DISCORD_CLIENT_ID || !DISCORD_CLIENT_SECRET) {
    throw new Error("Discord OAuth not configured");
  }

  const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: DISCORD_CLIENT_ID,
      client_secret: DISCORD_CLIENT_SECRET,
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      scope: "identify",
    }).toString(),
  });

  if (!tokenRes.ok) {
    console.error("Discord token exchange failed:", await tokenRes.text());
    return null;
  }

  const tokenData = await tokenRes.json() as any;
  if (!tokenData || !tokenData.access_token) return null;

  const userRes = await fetch("https://discord.com/api/users/@me", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!userRes.ok) return null;

  const user = await userRes.json() as any;
  if (!user || !user.id) return null;
  // global_name is the visible "Display Name"; fall back to the unique username.
  return {
    sub: String(user.id),
    name: user.global_name || user.username || undefined,
    email: user.email || undefined,
  };
}
