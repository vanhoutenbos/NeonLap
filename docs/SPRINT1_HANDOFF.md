# Sprint 1 Handoff — “Real backend, real scores”

**Goal:** a signed-in player can start a run against today's UTC track, upload only inputs, have the Worker re-simulate and verify the time, and see the run stored as verified. A guest can still play offline/local-only with no account wall.

Keep **KISS / DRY / YAGNI**. Do not implement store packaging, ads, IAP, friends lists, custom car drawing, legal pages, or area-based leaderboards in this sprint.

## Agent ownership (avoid edit conflicts)

| Area | Owner | May edit | Must not edit |
|---|---|---|---|
| Backend / Cloudflare | Agent A | `backend/**`, `docs/CLOUDFLARE_SETUP.md` | `web/**` |
| Web client | Agent B | `web/**`, `docs/WEB_INTEGRATION.md` | `backend/**` |
| Board / decisions / shared module | Main agent | `docs/MVP_KANBAN.md`, `docs/MVP_DECISIONS.md`, `share/**` | — |

Both agents may **read** anything. If you need a change outside your area, report it as a blocker/handoff note instead of editing.

## Shared source of truth already created

- `share/track-calendar.js` — pure UMD module with `parseDateStr`, `dateStrOf`, `shiftDateStr`, `isFriday`, `trackIdForDate`, `computeVariant`.
  - Web must load it in `web/index.html` **before** `game.js`, and `game.js` should delegate its existing calendar functions to it (thin wrappers are fine).
  - Backend must import/require the same file for date→track mapping and Friday variants. Do not fork the algorithm.

## Locked decisions (from `docs/MVP_DECISIONS.md`)

- Auth web MVP: **Google + Discord** later; Sprint 1 = Google only. Apple deferred with store build.
- Guest-first: play immediately/offline; login required only to submit a ranked score.
- Backend: Cloudflare Workers + D1, low-cost tier. Server re-simulates inputs with `web/sim.js`.
- Anti-cheat: basic but real — run token, rate limits, honeypot, plausible inputs, server re-sim; not perfect.
- Daily reset: 00:00–23:59 UTC. Show local countdown in client.
- Tracks: all 9 existing (6 normal + 3 wacky) from `web/tracks/library.json`.
- Never pay-to-win; cosmetics are preset and physics-identical.
- Client never sends an authoritative time; only `[{t:ms, a:0|1}]`.

## API contract for Sprint 1

Base: configurable via `window.NEONLAP_API_BASE` / `API_BASE_URL` (default `https://api.neonlap.app` in prod, local `http://127.0.0.1:8787` in dev).

### Auth (Agent A)
- Keep `POST /auth/google` returning `{ auth_url }`.
- Add `return_to` support: `POST /auth/google { return_to?: string }`.
  - Put an allowlisted return URL in the OAuth `state` parameter (base64url JSON is fine).
  - `GET /auth/google/callback?code=...&state=...` exchanges the code, creates the session, then redirects to `return_to` with `?auth_token=<session_token>` appended.
  - If no valid `return_to`, keep the current JSON response (dev compatibility).
  - Validate `return_to` against an allowlist from `ALLOWED_RETURN_ORIGINS` (or default current web origin); no open redirect.
- `GET /me` must accept `Authorization: Bearer <session_token>` (cookie support can remain).
- `POST /logout` invalidates the token.

### Tracks (Agent A)
- `GET /tracks/today` and `GET /tracks?day=YYYY-MM-DD` must return the exact track used for both rendering and re-sim:
```json
{
  "day": "2026-12-16",
  "track_id": "n4",
  "seed": 73137,
  "generator_version": "0.2.0",
  "feel_label": "brutal",
  "status": "approved",
  "accent_color": "#ff00aa",
  "kind": "normal",
  "variant": null,
  "spline": [[x, y], ...],
  "sim_version": "sim.js@2026-12"
}
```
- `spline` comes from the existing `web/tracks/*.json` file selected by `share/track-calendar.js`.
- Provide a seed/import script (e.g. `backend/scripts/seed_tracks.js`) that reads `web/tracks/library.json` + track JSON files and populates D1 for the next 14 days. No secrets in repo.
- If D1 has no row for a day, fall back to bundled track file data in the Worker so local dev works without a DB seed.

### Runs (Agent A)
- `POST /run-start` requires auth.
  - Body: `{ day?: string }` (default today UTC).
  - Create a `run_tokens` row binding `{token, user_id, day, track_id, created_at, expires_at}`.
  - Response: `{ token, track: {day, track_id, seed, generator_version, feel_label, variant, sim_version}, start_time }`.
- `POST /run-upload` requires auth + token from `run-start`.
  - Body: `{ token, inputs: [{t,a}], claimed_time_ms, honeypot: null }`.
  - `claimed_time_ms` is **untrusted reference only**.
  - Validate: 2..5000 inputs, strictly increasing non-negative `t`, `a` in {0,1}, press interval >= 50ms, span 15s..120s, honeypot empty, token belongs to authenticated user and not expired/used.
  - Re-simulate with `new Sim.TrackModel(spline)` + `Sim.simulate(model, inputs, 300)`.
  - Accept only if `finished` and `verified_time_ms` is within tolerance of `claimed_time_ms` (propose <= 250 ms; log mismatch). Store `verified_time_ms` from the sim, set `status='verified'`; otherwise `rejected`.
  - Response: `{ run_id, status, verified_time_ms?, message }`.
- One best verified run per `(user_id, day, track_id)` is enough for leaderboard logic; keep all runs for audit.

## Web client work (Agent B)

- Load `share/track-calendar.js` in `web/index.html` before `game.js`; delegate existing calendar functions in `game.js` to `window.NeonTrackCalendar`.
- Add a tiny `web/api.js` wrapper (or equivalent) for:
  - `getSession()`, `login()`, `logout()`, `me()`
  - `getTodayTrack()`, `startRun(day)`, `uploadRun(token, inputs, claimedMs)`
  - Bearer token in `localStorage` (`neonlap_session_token`), clear on 401.
- Guest-first state:
  - No sign-up wall. Guest sees “Guest — local only / not on leaderboard”.
  - Signed-in sees display name from `/me`.
  - Offline play stays fully local with PB/ghost/stats.
- Wire ranked run flow:
  - On race start, if signed in + online: `startRun(day)`; keep token.
  - On finish: local PB/stats still save first (never lose the run), then `uploadRun(...)` if a token exists.
  - Show states: `not submitted (guest/offline)`, `submitting`, `verified`, `rejected`.
- Daily UTC track:
  - Online path: fetch `/tracks/today` (or `?day=`) and build `Sim.TrackModel(track.spline)` from API data.
  - Offline/dev fallback: existing static `web/tracks/` loading.
  - Show local countdown to next 00:00 UTC.
- Minimal leaderboard panel is **Sprint 2**; do not build it now. Just expose an API helper for it.
- P1: make road markings static in `web/game.js` (remove speed/dash offset animation while preserving readability on n1 + w1).

## Tests / verification both agents must run

- `node web/test-sim.js` — must still pass 9/9.
- Backend: `npx tsc --noEmit` (or `npm run types`) and `wrangler dev` smoke check with mocked D1 if possible.
- Web: serve `web/` over HTTP (`python -m http.server 8777`) and confirm guest run still works with API unreachable.

## Questions / blockers

Do **not** ask the user directly. Report blockers in your final message with:
- exact missing access/secret/config,
- what you completed anyway,
- the smallest next action the main agent or user must take.

Known missing access (expected): real Cloudflare D1 database id, Google OAuth client id/secret, deployed API URL. Agents should build config-driven code + setup docs; do not commit secrets.
