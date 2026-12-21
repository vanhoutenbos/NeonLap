# GitHub Actions deploy to Cloudflare

`.github/workflows/deploy.yml` tests and deploys both Cloudflare targets:

| Target | Project | Command |
|---|---|---|
| Worker API | `neonlap-backend` | `npx wrangler deploy` from `backend/` |
| Web app (Pages) | `neonlap-frontend` | `wrangler pages deploy . --branch=production` from `web/` |

## When it runs

- **Pull requests to `main`** — runs the `test` job only. No secrets are used.
- **Push to `main`** — runs `test`, then deploys the Worker and the Pages app.
- **Manual (`workflow_dispatch`)** — Actions → **Deploy to Cloudflare** → **Run workflow**.
  Only allowed from `main`. You can pick `target` (`all`, `backend`, `web`) and
  optionally tick `run_migrations` or `seed_tracks`. Both are off by default so a
  normal deploy never changes the production D1 database unexpectedly.

The `test` job runs `node web/test-sim.js`, `npm test` in `backend/` (typecheck +
replay verification) and `wrangler deploy --dry-run`.

## One-time setup (GitHub + Cloudflare)

### 1. Create a scoped Cloudflare API token

Cloudflare dashboard → **My Profile** → **API Tokens** → **Create Token** →
**Create Custom Token**. Scope it to your account (and the `neonlap.app` zone
where relevant), not "all accounts/zones":

| Permission | Needed for |
|---|---|
| Account → Workers Scripts → Edit | Deploying the Worker |
| Account → Cloudflare Pages → Edit | Deploying the web app |
| Account → D1 → Edit | Only for the optional migrations / track seeding |
| Zone (`neonlap.app`) → Workers Routes → Edit | The custom-domain route in `wrangler.toml` (and DNS → Edit if Wrangler has to create the record) |

Do not add OAuth secrets to this token or to GitHub. `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` stay as
Cloudflare Worker secrets (set once with `wrangler secret put`); a Wrangler
deploy does not remove them.

### 2. Add GitHub secrets

In the GitHub repository: **Settings → Secrets and variables → Actions**.

Create two **repository** or **environment** secrets:

- `CLOUDFLARE_API_TOKEN` — the token from step 1
- `CLOUDFLARE_ACCOUNT_ID` — Cloudflare dashboard account ID (also printed by
  `npx wrangler whoami`)

You can find the account ID in the Cloudflare dashboard URL
(`dash.cloudflare.com/<account-id>/...`).

### 3. Protect the `production` environment (recommended)

The deploy job uses the GitHub environment `production`. In **Settings →
Environments → New environment**, create `production` and configure:

- **Deployment branches and tags:** only `main`
- **Required reviewers:** add yourself (optional, but means a manual click before
  each production deploy)

If you add required reviewers, put the two secrets in the `production`
environment rather than at repository level.

Keep `main` protected as well (no direct pushes from untrusted accounts, require
review for PRs that touch `.github/workflows/`).

## Security properties of the workflow

- Triggers on `push` to `main` and `workflow_dispatch` only from
  `refs/heads/main`; it never uses `pull_request_target`.
- Fork PRs run only the `test` job, which has no access to repository or
  environment secrets.
- `permissions: contents: read` at workflow level; checkout uses
  `persist-credentials: false`.
- Third-party actions are pinned to full commit SHAs
  (`actions/checkout` v6.1.0, `actions/setup-node` v6.5.0).
- `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are scoped to the individual
  Wrangler steps, so `npm ci` / test scripts never see them. Do not echo secrets or
  pass them as CLI flags.
- One deployment at a time per ref via `concurrency`; production deploys are not
  cancelled mid-flight.
- Wrangler is the local version locked in `backend/package-lock.json`, not a
  floating `latest`.

Rotate the API token immediately if it ever leaks; a leaked token is limited to
the scoped permissions above.

## Release reminder

Before merging web changes, bump `CACHE_VERSION` in `web/sw.js` and the `?v=`
asset tags in `web/index.html` (see the top-level `README.md`). The workflow does
not do this automatically.
