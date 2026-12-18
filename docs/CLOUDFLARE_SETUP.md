# Neon Lap — Cloudflare setup (Agent A / Sprint 1)

All commands below run from `F:\s\LapRace\backend` unless stated otherwise.
Nothing in this repo contains secrets. Values in `wrangler.toml [vars]` are
non-secret configuration only.

## 1. One-time account access

```powershell
npm install
npx wrangler login
npx wrangler whoami
```

You must be logged into the Cloudflare account that will own the Worker, D1
database and Pages project.

## 2. Create D1 and wire the binding

```powershell
npx wrangler d1 create neon-lap-db
```

Copy the returned `database_id` into `backend/wrangler.toml`:

```toml
[[d1_databases]]
binding = "DB"
database_name = "neon-lap-db"
database_id = "<paste the real id here>"   # currently REPLACE_WITH_D1_DATABASE_ID
```

## 3. Apply migrations

```powershell
# Local development DB (.wrangler/state)
npm run db:migrate:local

# Real (remote) D1 — after the database_id is set
npm run db:migrate:remote
```

`0001_initial_schema.sql` creates the base tables. `0002_run_verification.sql`
adds `run_tokens`, `track_days`, and the `runs` audit columns
(`track_id`, `variant`, `sim_version`). For a database that already applied
0001, running the migrate command once applies 0002 in full. If someone added
those `runs` columns manually, drop them or use a fresh DB before applying
0002 (SQLite has no `ADD COLUMN IF NOT EXISTS`).

## 4. Seed the next 14 UTC days of track data

The script reads `web/tracks/**` and `share/track-calendar.js` read-only and
stores the effective spline (mirror-Friday applied) in `track_days`.

```powershell
# Generate SQL only, then apply it yourself:
node scripts/seed_tracks.js --day=2026-12-16 --days=14
npx wrangler d1 execute neon-lap-db --local   --file=scripts/.generated/seed_tracks.sql
npx wrangler d1 execute neon-lap-db --remote  --file=scripts/.generated/seed_tracks.sql

# Or apply directly (prints the same plan first):
node scripts/seed_tracks.js --apply=local
node scripts/seed_tracks.js --apply=remote
```

If `track_days` has no row for a requested day, the Worker falls back to the
JSON bundled at build time, so `wrangler dev` works before seeding.

## 5. Secrets (never commit)

### Google

Create an OAuth 2.0 Client ID in Google Cloud Console (type: Web application).
Authorized redirect URI must exactly match the deployed Worker callback:

```
https://<your-worker-host>/auth/google/callback
```

### Discord

Create an application at https://discord.com/developers/applications → **OAuth2**
tab. Copy the **Client ID** and **Client Secret**, and add the deployed Worker
callback under **Redirects** (must match exactly, no trailing slash):

```
https://<your-worker-host>/auth/discord/callback
```

No Discord scopes beyond `identify` are requested; the app does not need to be
verified for the default 100-user cap.

Then set secrets:

```powershell
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put DISCORD_CLIENT_ID
npx wrangler secret put DISCORD_CLIENT_SECRET
```

Discord sign-in is optional: without the two Discord secrets,
`POST /auth/discord` returns `503 {"error": "Discord OAuth is not configured on
this Worker"}` and everything else keeps working.

For local `wrangler dev`, put the same values in `backend/.dev.vars` (already
git-ignored) instead:

```dotenv
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
DISCORD_CLIENT_ID=...
DISCORD_CLIENT_SECRET=...
```

## 6. Non-secret config to review in `wrangler.toml`

Set these to your real deployed URLs before production:

| Var | Purpose | Current placeholder/default |
|---|---|---|
| `API_BASE_URL` | Public API base (exposed by `GET /health`; client uses `window.NEONLAP_API_BASE`) | `https://api.neonlap.app` |
| `WEB_APP_ORIGIN` | Default origin for relative `return_to` values | `https://neonlap.app` |
| `ALLOWED_RETURN_ORIGINS` | Comma-separated post-login redirect allowlist; no open redirects | `https://neonlap.app,http://localhost:8777,http://127.0.0.1:8777` |
| `SIM_VERSION` | Pinned sim version returned by `/tracks` and `run-start` | `sim.js@2026-12` |
| `CLAIM_TOLERANCE_MS` | Max |server replay − claimed time| before rejection | `250` |
| `RUN_TOKEN_TTL_SECONDS` | run-start token lifetime | `1800` (30 min) |

Replace `REPLACE_WITH_D1_DATABASE_ID` (step 2). Do **not** put OAuth secrets in
`[vars]`.

## 7. Deploy Worker + web

```powershell
# Worker API
npm run deploy

# Web app (Agent B owns web/**; deploy the built static site):
npx wrangler pages deploy ../web --project-name=neon-lap

# Optional challenge-link landing page already in backend/pages:
npx wrangler pages deploy ./pages --project-name=neon-lap-landing
```

Point `api.neonlap.app` (or your chosen Worker route/custom domain) at the
Worker. Configure the Pages custom domain as well, then add both origins to
`ALLOWED_RETURN_ORIGINS` if they differ from the placeholders.

## 8. Verify

```powershell
npm run typecheck
npm run verify:replay
node web/test-sim.js                 # from repo root; must stay 9/9

curl.exe http://127.0.0.1:8787/health
curl.exe "http://127.0.0.1:8787/tracks/today"
curl.exe "http://127.0.0.1:8787/tracks?day=2026-12-16"
```

Auth smoke test (browser flow): `POST /auth/google` with
`{"return_to":"https://neonlap.app/"}` → open `auth_url` → after consent you
land on `https://neonlap.app/?auth_token=...`. Send that token as
`Authorization: Bearer <token>` to `/me`, then `POST /logout` to invalidate it.

The same flow works with `POST /auth/discord` → `GET /auth/discord/callback`
once the Discord secrets and redirect URI are configured.

## 9. Values you must supply (blockers until provided)

1. Cloudflare login/account access with permission to create D1, Workers and Pages.
2. Real `database_id` from `wrangler d1 create neon-lap-db`.
3. Google OAuth client id + secret and the exact redirect URI registered.
4. Discord OAuth application id + secret (optional) and
   `https://<your-worker-host>/auth/discord/callback` registered as a redirect.
5. Final deployed Worker URL / custom domain and web (Pages) origin.
6. Confirmation that `api.neonlap.app` / `neonlap.app` are the domains to use
   (otherwise update `API_BASE_URL`, `WEB_APP_ORIGIN`, `ALLOWED_RETURN_ORIGINS`).

Until those are supplied, the code is config-driven and deployable but auth and
remote D1 writes cannot be exercised against the real account.
