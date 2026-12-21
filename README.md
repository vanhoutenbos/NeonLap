# Neon Lap

A one-button daily racing game that runs in the browser (HTML5 canvas PWA).
Every UTC day has the same track for everyone. **Hold = accelerate, release =
brake** — the car steers itself, so the skill is braking before corners.
Your personal best is saved locally and raced back as a ghost; via a share link
you can race a friend's ghost without an account or backend.

There is no build step for the web app. The optional backend is a Cloudflare
Worker (Google sign-in, server-provided tracks and server-verified run times).

## What's where

| Path | What it is |
|---|---|
| `web/` | The playable game: static HTML/CSS/JS + PWA service worker, tracks, languages |
| `backend/` | Cloudflare Worker API, D1 migrations, seed/verify scripts |
| `tracks/` | Python track generator and quality checks |
| `tracks_output/` | Generated track JSON that gets copied into `web/tracks/` |
| `share/` | Challenge-link encoder, share-card renderer, landing page assets |
| `docs/` | Design notes, product vision, MVP backlog/user stories, Cloudflare setup, integration details |

## Run locally

### Just play (web only)

```powershell
cd web
python -m http.server 8787
# open http://localhost:8787/
```

Open with `file://` won't work: tracks are loaded with `fetch` and the service
worker needs http(s). The game works fully offline — local PB, ghosts, wallet
and streak live in `localStorage`. Optional URL flags: `?day=2026-12-17`,
`?track=w2`, `?variant=mirror|night`, `?dev=1` (test hooks).

**Local vs deployed:** on `localhost`/`127.0.0.1` the client talks to
`http://127.0.0.1:8787`, so without a local Worker it runs as a guest with the
bundled practice tracks — sign-in can't start, and runs aren't submitted. The
deployed site talks to the live Worker, which is why it has working sign-in and
server tracks. To make a local page behave like production, open:

```
http://localhost:8787/?api=prod
```

That switches sign-in, daily track and run upload to the deployed Worker. The
`api` flag survives the OAuth redirect. Use `?api=local` (the default) to go
back. Alternatively start a local Worker with `wrangler dev` (see below).

### Sim tests

```powershell
# from the repo root — no dependencies
node web/test-sim.js
```

### Full stack (optional Worker + D1)

Requires Node 18+ and a Cloudflare account (`npx wrangler login`).

```powershell
cd backend
npm install
npm run db:migrate:local
node scripts/seed_tracks.js --apply=local
npm run dev            # API at http://127.0.0.1:8787
```

The web page served from `localhost:8787` automatically points at
`http://127.0.0.1:8787`. If the Worker is down, the client ignores API errors
and falls back to the bundled `web/tracks/` data. For local sign-in, put
`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `backend/.dev.vars` (git-ignored)
and register `http://127.0.0.1:8787/auth/google/callback` as the OAuth redirect.

## Variables you'll likely change

| Setting | File | Notes |
|---|---|---|
| Browser API base | `web/api.js` (`PROD_BASE` / `DEV_BASE`), or set `window.NEONLAP_API_BASE` before `api.js` loads | Defaults: local pages → `127.0.0.1:8787`, otherwise the deployed Worker URL. Add `?api=prod` / `?api=local` to switch per page load, or call `NeonApi.setBase(url)` at runtime. |
| Worker public config | `backend/wrangler.toml` `[vars]` | `API_BASE_URL`, `WEB_APP_ORIGIN`, `ALLOWED_RETURN_ORIGINS`, `SIM_VERSION`, `CLAIM_TOLERANCE_MS`, `RUN_TOKEN_TTL_SECONDS`. Set the origins to your real domains. |
| D1 database id | `backend/wrangler.toml` `database_id` | Value printed by `npx wrangler d1 create neon-lap-db`. |
| OAuth secrets | `npx wrangler secret put GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (or `backend/.dev.vars` locally) | Never commit these. Without them, sign-in is unavailable and play stays guest/local. |
| PWA cache version | `web/sw.js` → `CACHE_VERSION` | Bump on every web release so returning players get the new files. |
| Track calendar | `web/track-calendar.js` and `share/track-calendar.js` | Identical copies; the browser loads the `web/` copy, the seed script and Worker use the `share/` one. Keep them in sync. |
| Languages | `web/langs/index.json` + `web/langs/<code>.json` | Add a language by copying `en.json` and translating values. |

Full configuration reference: [`docs/CLOUDFLARE_SETUP.md`](docs/CLOUDFLARE_SETUP.md)
and [`docs/WEB_INTEGRATION.md`](docs/WEB_INTEGRATION.md).

## Deploy

From `backend/` (after filling in the variables above and logging in):

```powershell
npm test                                   # typecheck + replay verification
npm run db:migrate:remote
node scripts/seed_tracks.js --apply=remote
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npm run deploy                             # Worker API
```

Web app (Cloudflare Pages project `neonlap-frontend`). Run this **inside `web/`**
so `web/functions/_middleware.js` (host-based redirects/SPA routing) is bundled,
and use `--branch=production` so the custom domains (`neonlap.app`,
`play.neonlap.app`) actually update — `--branch=main` only creates a preview:

```powershell
cd web
npx wrangler pages deploy . --project-name=neonlap-frontend --branch=production
```

Automated deploy: [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)
runs the tests on PRs and deploys the Worker + Pages app on pushes to `main` (or
manually via `workflow_dispatch`). One-time token/environment setup and security
notes: [`docs/GITHUB_ACTIONS_DEPLOY.md`](docs/GITHUB_ACTIONS_DEPLOY.md).

Before deploying the web app, bump `CACHE_VERSION` in `web/sw.js` (and the
`?v=` asset tags in `web/index.html`). Point your
Worker route/custom domain and the Pages custom domain at the right DNS names,
and list both origins in `ALLOWED_RETURN_ORIGINS` (and `WEB_APP_ORIGIN`) so the
OAuth `return_to` is accepted. Register the exact
`https://<worker-host>/auth/google/callback` redirect URI with Google.

Smoke check:

```powershell
curl.exe http://127.0.0.1:8787/health
curl.exe http://127.0.0.1:8787/tracks/today
node web/test-sim.js                       # from repo root; 9/9 tracks must pass
```

## More detail

- [`web/README.md`](web/README.md) — gameplay, HUD, ghosts, controls, store route
- [`backend/README.md`](backend/README.md) — endpoints, anti-cheat, scripts
- [`backend/API_CONTRACT.md`](backend/API_CONTRACT.md) — request/response shapes
- [`docs/PRODUCT_VISION.md`](docs/PRODUCT_VISION.md) — product vision, principles, platform strategy, monetisation, rollout priorities
- [`docs/USER_STORIES.md`](docs/USER_STORIES.md) — canonical Agile MVP backlog and user stories
- [`docs/archive/USER_STORIES_SOCIAL.md`](docs/archive/USER_STORIES_SOCIAL.md) — archived earlier social-layer stories (US-01–US-12)
- [`docs/ENGINE_CHOICE.md`](docs/ENGINE_CHOICE.md) — why HTML/PWA instead of Godot/Unity
- [`docs/ghost-lap-plan.md`](docs/ghost-lap-plan.md) — historical design plan (Godot-era)
