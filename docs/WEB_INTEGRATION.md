# Sprint 1 — Web integration notes (Agent B)

Scope: this document only covers `web/**`. Shared calendar (`share/track-calendar.js`) and
backend files are read-only from the web agent's perspective; blockers for them are listed
at the end.

## 1. Configuration the deployer / main agent must set

| Setting | Where | Value |
|---|---|---|
| API base URL | `window.NEONLAP_API_BASE` in `web/index.html` (or before `api.js`) | Prod: `https://api.neonlap.app`. Local dev (default on `localhost`/`127.0.0.1`): `http://127.0.0.1:8787`. |
| OAuth return allowlist | Worker `[vars] ALLOWED_RETURN_ORIGINS` and `WEB_APP_ORIGIN` in `backend/wrangler.toml` | Must contain the exact web origin, e.g. `https://neonlap.app` and `http://127.0.0.1:8777`. `POST /auth/google { return_to }` is rejected otherwise. |
| Google OAuth secrets | `wrangler secret put GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Without these, `/auth/google` answers 503 and sign-in cannot start. Web degrades to guest play. |
| D1 database id | `backend/wrangler.toml` `database_id` | Still `REPLACE_WITH_D1_DATABASE_ID`. Until set, Worker DB calls fail; the web client ignores API track failures and uses `web/tracks/`. |

`api.js` also exposes `NeonApi.setBase(url)` for tests/dev overrides. There is no build step.
For local pages, `?api=prod` (or `?api=remote|live`) switches the client to
`PROD_BASE` so sign-in, server tracks and run upload behave like the deployed
site; `?api=local` (or `?api=dev`) forces `DEV_BASE`. This is the quickest way
to reproduce production behaviour without running a local Worker. Only the two
fixed endpoints are accepted from the URL; custom URLs must be set via
`window.NEONLAP_API_BASE` or `NeonApi.setBase(url)` so a crafted link cannot
send the session token to an arbitrary host. The flag is preserved by the
OAuth redirect because `consumeAuthTokenFromUrl()` only strips the token
parameters.

## 2. Script order (`web/index.html`)

```
sim.js → i18n.js → api.js → ../share/track-calendar.js → ghost-link.js → share-card.js → car-design.js → game.js
```

`share/track-calendar.js` is loaded **before** `game.js` and must be served with the web
app (`share/` is one directory above `web/`). `game.js` fails with an explicit translated
error (`errorCalendar`) if `window.NeonTrackCalendar` is missing, instead of silently
forking the date rules.

`game.js` delegates `parseDateStr`, `dateStrOf`, `shiftDateStr`, `trackIdForDate` and
`computeVariant` to `window.NeonTrackCalendar` via thin wrappers. The only local override
kept is the `?variant=mirror|night` dev query parameter.

`web/sw.js` was bumped to `neonlap-v13`, caches `api.js` and `../share/track-calendar.js`,
and installs cache entries individually so a missing optional resource cannot break the
whole service-worker install (web-only deploys).

## 3. `web/api.js` surface (`window.NeonApi`)

- `getBase()` / `setBase(base)` — configured, dev or prod API base.
- Session: `getSession()`, `setSession(t)`, `clearSession()`, `getCachedName()`,
  `setCachedName(name)`. Token key: `neonlap_session_token`; cached display name:
  `neonlap_display_name`. Every request sends `Authorization: Bearer <token>`; a `401`
  clears the session automatically.
- `consumeAuthTokenFromUrl()` — reads `?auth_token=` (or `?session_token=`) after the
  OAuth callback redirect, stores it and removes it (plus `?welcome=`) from the address
  bar. `consumeWelcome()` reports the one-time sign-up flag so the app can prompt for a
  username.
- `login()` — `POST /auth/google { return_to: current page URL }`, then navigates to the
  returned `auth_url`.
- `logout()`, `me()`, `updateName(name)` (`PATCH /me { display_name }`; the name shown on
  the leaderboard, never the Google/Discord profile name).
- `getTodayTrack(day?)` — `/tracks/today` or `/tracks?day=YYYY-MM-DD`; 3 s timeout.
- `startRun(day?)`, `uploadRun(token, inputs, claimedMs)`.
- `getLeaderboard(day?, type?)` — helper only; **no leaderboard UI in Sprint 1**.
- `ApiError` with `status`, `message`, `data`. Requests time out after 5 s by default.
  Network failures reject; callers decide the fallback, so no failure blocks gameplay.

## 4. Guest-first UX and ranked flow

- No sign-up wall. Without a token the account bar shows
  *“Guest — local only · not on leaderboard”*; `Sign in` is still available.
- With a token, the display name comes from `GET /me`. A cached name is used while `/me`
  is pending or offline; a 401 clears the token and returns to guest. An unreachable
  Worker keeps the token (it may still be valid) and shows *“Signed in — offline profile”*.
- On race start, if signed in + online + today's UTC track + not the test panel, the client
  calls `startRun(day)` **fire-and-forget** and keeps the token. Guests, archive days,
  `?track=` overrides and offline players never make this call.
- On finish, local PB, stats, wallet, streak and last-run ghost are saved **first**; then
  `uploadRun()` is attempted if a token exists. A very fast finish whose token arrives
  afterwards is uploaded from the late-token handler.
- Submit states shown in `#submitStatus` (also refreshed on language change):
  `not submitted (guest/offline/error)` · `submitting` · `verified` · `pending` ·
  `rejected` · generic submitted. A `pending` response is treated as “run received,
  verification pending”, not as a dead end. A 401 from upload clears the session.
- New keys added to `web/langs/en.json`, `nl.json` and `de.json`; minimal CSS for
  `.accountbar`, `.reset-countdown`, `.submit-status*` in `web/style.css`.

## 5. Daily UTC track and offline fallback

- `loadTrackIndex()` fetches `tracks/library.json` and, in parallel, the API track for
  `?day=` (default today UTC). The API is optional: a dead endpoint, 404 or malformed
  response falls back to the bundled `web/tracks/` file selected by the shared calendar.
- When the API returns a spline, `Sim.TrackModel(track.spline)` is built from it **verbatim**
  (`applyTrackData(..., remote=true)`). The local mirror-Friday transform is skipped in
  that case because the Worker applies the same calendar variant server-side; doing both
  would mirror twice and break re-simulation. `trackSource` distinguishes
  `server track` / `local practice track` in the HUD.
- Countdown elements `[data-reset-countdown]` (ready + finish panels) show the time to the
  next 00:00 UTC in the player's local clock, updated every second.

## 6. P1 — static road markings

Replaced the camera-dependent dash phase in `web/game.js`:

- Centerline: one closed path starting at sample 0 with `setLineDash([3, 5])`, instead of
  starting the dash at the first *visible* sample. Dash phase is now anchored to track
  geometry, so it no longer appears to slide with camera movement.
- Chevrons: spaced by arc length (`dist += 120`, `model.at(dist)`) instead of by raw sample
  index (`j += 60`), giving identical spacing on n1, w1 and other tracks.
- Readability preserved: same colours, widths and alpha; no `lineDashOffset` was introduced.

## 7. Verification performed

- `node web/test-sim.js`: **9/9 OK** (all tracks finishable and deterministic).
- `node --check web/api.js`, `node --check web/game.js`: clean.
- All four language JSON files parse cleanly.
- Served `F:\s\LapRace` with `python -m http.server 8777 --bind 127.0.0.1`; confirmed
  HTTP 200 for `web/`, `share/track-calendar.js`, `web/api.js`, `web/game.js`,
  `web/tracks/library.json`, `web/langs/en.json`.
- Headless Edge smoke test with API base pointing at the **dead** `127.0.0.1:8787`:
  guest state rendered, calendar loaded, track fell back to
  `N2 · seed 71822 · 2,165m · local practice track`, countdown rendered, deterministic
  dev run finished (`0:42.43`, PB saved locally), submit status
  `Not submitted · guest (local only)`, finish overlay visible, **zero console errors or
  page exceptions**.

## 8. Handoff notes / blockers for the main agent (no web-side fix)

These are outside Agent B's ownership and were **not** edited:

1. **Google OAuth secrets** (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) are not set in the
   Worker; `/auth/google` returns 503, so the ranked flow cannot be exercised end to end
   until they are provisioned. Smallest next action: `wrangler secret put ...`.
2. **D1 database id** is still `REPLACE_WITH_D1_DATABASE_ID` in `backend/wrangler.toml`.
   `getTrackForDay()` queries D1 before falling back to bundled JSON, so an unbound/invalid
   DB makes `/tracks` fail rather than serve bundled data. Web play is unaffected because
   of the static fallback, but API track serving needs `wrangler d1 create` + migrations.
3. **`ALLOWED_RETURN_ORIGINS` / `WEB_APP_ORIGIN`** must match the real web origin or the
   Worker will reject `return_to`: the callback then answers JSON on the API origin and no
   `auth_token` reaches the web page. This is config, not code.
4. **Base URL conflict in docs**: `backend/API_CONTRACT.md` says `https://api.neonlap.com`,
   while `docs/SPRINT1_HANDOFF.md`, `docs/CLOUDFLARE_SETUP.md` and `web/api.js` use
   `https://api.neonlap.app`. The web client follows the handoff (`.app`); align the
   contract doc or set `window.NEONLAP_API_BASE` explicitly on deploy.
5. **`backend/PROGRESS.log` is stale**: it still claims run-upload is plausibility-only
   (`pending`) and server re-simulation is deferred, but `backend/src/index.ts` now calls
   `VerifyCore.simulateVerified` and returns `verified`/`rejected` with
   `verified_time_ms`. The web client handles both `verified`/`rejected` and `pending`, so
   it works either way; the log should be updated by its owner.
6. **Friday mirror consistency**: the Worker mirrors the spline server-side for the
   `mirror` variant. If D1 later stores an already-mirrored spline *and* sets
   `variant: "mirror"`, the Worker would mirror twice. Web intentionally trusts the API
   spline verbatim; keep D1 seeding consistent with `bundledTrackForDay`.
