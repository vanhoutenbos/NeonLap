# Neon Lap — API Contract (Sprint 1: real backend, real scores)

Base URL: configurable via `API_BASE_URL` / `window.NEONLAP_API_BASE`.
Default production placeholder: `https://api.neonlap.app`.
Local dev: `http://127.0.0.1:8787`.

This file is the backend implementation reference. The authoritative handoff
contract is [`../docs/SPRINT1_HANDOFF.md`](../docs/SPRINT1_HANDOFF.md).

---

## 1. Auth (Google + Discord)

Both providers follow the same shape: `POST /auth/<provider>` returns an
`auth_url`; `GET /auth/<provider/callback>` completes the login. Google and
Discord accounts are separate `users` rows (`auth_provider` = `google` /
`discord`).

### POST /auth/google
**Body (optional):** `{ "return_to"?: string, "redirect_uri"?: string }`

- `return_to` must resolve to an origin in `ALLOWED_RETURN_ORIGINS`.
- The allowlisted return URL is placed inside the base64url OAuth `state`.
- `redirect_uri` is accepted only for this Worker's `/auth/google/callback`.

**Response:** `{ "auth_url": "https://accounts.google.com/o/oauth2/v2/auth?..." }`

### GET /auth/google/callback?code=...&state=...
Exchanges the code, creates the user/session, then:

- with a valid `return_to`: `302 Location: <return_to>?auth_token=<session_token>`
  (plus an HttpOnly session cookie); a brand-new account also gets
  `&welcome=1` so the web app can ask the player to pick a username;
- without one (dev compatibility):
  `{ "user": {...}, "session_token": "...", "welcome": true }` (the flag only
  for a new account) plus the cookie.

`state` is untrusted input; the return URL is re-validated against the allowlist
before any redirect, so no open redirect is possible.

### POST /auth/discord
Identical contract to `/auth/google`, against Discord's OAuth2:

- **Body (optional):** `{ "return_to"?: string, "redirect_uri"?: string }` —
  same allowlist/validation; `redirect_uri` is accepted only for this Worker's
  `/auth/discord/callback`.
- **Response:** `{ "auth_url": "https://discord.com/oauth2/authorize?..." }`
  (scope `identify`, `response_type=code`).
- **503** `{ "error": "Discord OAuth is not configured on this Worker" }` when
  `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET` secrets are missing.

### GET /auth/discord/callback?code=...&state=...
Same behaviour as the Google callback (302 with `auth_token`, or JSON fallback):

- exchanges the code at `https://discord.com/api/oauth2/token`
  (POST `application/x-www-form-urlencoded`), then fetches
  `https://discord.com/api/users/@me` with the Bearer token;
- user identity is the Discord user id (`sub`), display name is
  `global_name` falling back to `username`;
- `state` return URL is re-validated against `ALLOWED_RETURN_ORIGINS` before any
  redirect — no open redirect.

### GET /me
Requires `Authorization: Bearer <session_token>` (cookie also accepted).
**Response:** `{ "id": "...", "display_name": "...", "name_changed_at": null, "region": null, "created_at": "..." }`

New accounts get a generated display name (`SwiftOtter42`); the Google/Discord
profile name is never stored or shown.

### PATCH /me
Requires auth. **Body:** `{ "display_name": "..." }`

Rules: 3–20 characters after trimming/collapsing spaces, starting with a letter
or number, then letters, numbers, spaces or `_ - . '`. The stable user id never
changes, only the public display name (leaderboard entries update with it).

**Response:** the same shape as `GET /me`, with `name_changed_at` set.
**400** `{ "error": "Username must be 3-20 characters: ..." }` for an invalid name.

### POST /logout
Invalidates the session token and clears the cookie.
**Response:** `{ "message": "Logged out" }`

---

## 2. Tracks

### GET /tracks/today
### GET /tracks?day=YYYY-MM-DD
Returns the exact effective spline used for both rendering and server replay.
On Fridays the shared calendar selects the wacky pool and applies the night
variant; if a mirrored normal Friday is ever configured, the spline is already
mirrored (`[-x, y]`) in the response.

```json
{
  "day": "2026-12-16",
  "track_id": "n2",
  "seed": 71822,
  "generator_version": "0.2.0",
  "feel_label": "flowing",
  "status": "approved",
  "accent_color": "#ff00aa",
  "kind": "normal",
  "variant": null,
  "spline": [[20, 0], [21.54, 0]],
  "sim_version": "sim.js@2026-12"
}
```

D1 `track_days` is authoritative. If no row exists, the Worker falls back to
the JSON bundled at build time from `web/tracks/**`, keeping local dev usable
before seeding. `sim.js` is never forked: both client and Worker use
`web/sim.js`.

---

## 3. Run start / upload

### POST /run-start
Requires auth. Rate limit: 30 per 30s per account **and** IP; 100/day per account.
**Body (optional):** `{ "day": "YYYY-MM-DD" }` (default: today UTC).

Creates a single-use `run_tokens` row binding token → user → day → track.
**Response:**

```json
{
  "token": "32-char run token",
  "track": {
    "day": "2026-12-16",
    "track_id": "n2",
    "seed": 71822,
    "generator_version": "0.2.0",
    "feel_label": "flowing",
    "variant": null,
    "sim_version": "sim.js@2026-12"
  },
  "start_time": 1765880000000
}
```

### POST /run-upload
Requires auth + a token from `/run-start`.
**Body:**

```json
{
  "token": "32-char run token",
  "inputs": [{ "t": 0, "a": 0 }, { "t": 45000, "a": 1 }],
  "claimed_time_ms": 42433,
  "honeypot": null
}
```

`claimed_time_ms` is **untrusted reference only** — the authoritative time is
always the server replay. Validation:

- 2..5000 inputs; strictly increasing non-negative `t`; `a` in `{0,1}`;
- press interval >= 50ms; total span 15s..120s; honeypot empty;
- token belongs to the authenticated user, is unexpired and unused (claimed
  atomically on first upload).

Server replay: `new Sim.TrackModel(track.spline)` then
`Sim.simulate(model, inputs, 300)`. A run is `verified` only when `finished` is
true and the replayed time is within `CLAIM_TOLERANCE_MS` (default 250ms) of the
claim. Mismatches are logged and rejected with the server time included.

**Response:** `{ "run_id": "...", "status": "verified" | "rejected", "verified_time_ms"?: 42433, "message": "..." }`

All runs are stored for audit. Only `verified` runs feed leaderboards; one best
verified run per `(user_id, day, track_id)` is used for ranking.

---

## 4. Leaderboard (API ready; UI is Sprint 2)

### GET /leaderboard?type=global|region|friends&day=YYYY-MM-DD
`friends` requires auth; global/region are optional. Only verified runs.
**Response:** `{ "type": "global", "day": "2026-12-16", "results": [{ "user_id": "...", "display_name": "...", "time_ms": 42433, "rank": 1 }], "sector_bests": [{ "sector": 1, "user_id": "...", "display_name": "...", "time_ms": 10123 }] }`

`results` ranks each driver's best verified lap. `sector_bests` holds the best
single sector per sector (1–3, split at 1/3 and 2/3, F1-style) among verified runs for the
same day/filter; sectors without data (e.g. legacy runs) are omitted.

---

## 5. Config & secrets

`wrangler.toml [vars]` (non-secret): `ENV`, `API_BASE_URL`, `WEB_APP_ORIGIN`,
`ALLOWED_RETURN_ORIGINS`, `SIM_VERSION`, `CLAIM_TOLERANCE_MS`,
`RUN_TOKEN_TTL_SECONDS`.

Wrangler secrets (never committed): `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
`DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`.

See [`CLOUDFLARE_SETUP.md`](../docs/CLOUDFLARE_SETUP.md) for setup commands.

---

## 6. D1 schema

Base tables (`0001_initial_schema.sql`): `users`, `sessions`, `runs`, `friends`,
`leagues`, `league_members`, `points`, `rate_limits`, legacy `tracks`.

Sprint 1 additions (`0002_run_verification.sql`):

- `track_days`: day, track_id, seed, generator_version, feel_label, status,
  accent_color, kind, variant, effective `spline` JSON, sim_version.
- `run_tokens`: token, user_id, day, track_id, created_at, expires_at, used_at.
- `runs` audit columns: `track_id`, `variant`, `sim_version` plus the
  `(user_id, day, track_id, status, verified_time_ms)` index.

Sector times (`0003_run_sectors.sql`):

- `runs` gains `sector1_ms`..`sector3_ms`: the three sector durations (ms)
  computed deterministically by the server replay from the 25/50/75%
  progress checkpoints. Legacy runs keep NULL; only verified runs feed the
  leaderboard's best-sector query. (Migration may not be applied in all envs yet; API falls back gracefully.)

---

## 7. Verification

```powershell
npm run typecheck
npm run verify:replay
```

From the repo root: `node web/test-sim.js` must remain 9/9.
Smoke test with `wrangler dev --local` + mocked D1 as described in the setup doc.
