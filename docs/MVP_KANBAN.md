# Neon Lap — MVP Kanban / Scrum (lightweight)

> **Canonical product direction (18 Dec 2026):** [`PRODUCT_VISION.md`](PRODUCT_VISION.md) and [`USER_STORIES.md`](USER_STORIES.md) are the current product vision and backlog. This board remains the Sprint 1 implementation tracker; earlier terms/choices here (coins, ad timing, custom-vehicle policy) are superseded where they differ.

This is the working board for getting Neon Lap to a **store-ready MVP**. Keep it simple: **KISS, DRY, YAGNI**. If a task doesn’t help launch, learning, or trust, it goes to Later.

## Product goal (MVP)

Ship a playable Neon Lap MVP that can be deployed to app stores (and web), where players can:
- play instantly (no account wall), including offline practice vs. themselves/local ghost;
- sign in with Google/Apple/Discord to **save and publish verified scores**;
- race the same daily UTC track, see a **worldwide leaderboard**, and **challenge a friend** via link;
- watch **ads** (web + store builds) with no real-money purchases in v1.

## Working method (Scrum-lite)

- **Cadence:** 1-week sprints (or a simple rolling weekly goal). No heavy ceremony.
- **Planning (15–30 min, start of week):** pick the top cards that fit the weekly goal. Move them to `Ready` only when they meet Definition of Ready.
- **Daily (async, 3 lines):** yesterday / today / blocker.
- **Review (end of week):** demo on a real phone + web. Only “Done” counts.
- **Retro (5 min):** one thing to keep, one thing to fix.
- **WIP limit:** max **2 cards in Progress** at a time (1 if solo). Finish before starting.

## Board columns

| Column | Meaning |
|---|---|
| `Backlog` | Known work, not committed. |
| `Refine` | Needs decision/slice/acceptance criteria before build. |
| `Ready` | Clear, small enough, no blocker. Can be started now. |
| `In Progress` | Actively being worked (WIP limit applies). |
| `Review/QA` | Code done; needs phone/web test, sim/contract check. |
| `Done` | Meets Definition of Done and is merged/deployed as agreed. |
| `Later` | Explicitly out of MVP. Do not pull in unless goal changes. |

## Definition of Ready (a card can move to Ready)

- Problem and user outcome are clear.
- Acceptance criteria written (3–6 bullets).
- Dependencies known (account, asset, decision).
- Small enough to finish in <= 2 days (or sliced).

## Definition of Done

- Works on web + mobile browser (and store wrapper when relevant).
- No regression in deterministic sim / replay (`node web/test-sim.js` passes when sim/timing touched).
- Server-trusted path: client never sends authoritative time; only inputs.
- Basic error/offline handling (no silent fail on score submit).
- Copy/UI states handled (loading/empty/error/offline).
- Privacy/legal impact noted (if data/ads/auth changed).

## Locked decisions (from refinement)

- **MVP platforms:** Web/PWA first for fast validation; store builds via **Capacitor wrapper** (Android + iOS) over the same web code. PWA alone is not the store/ad target; wrapper is planned for AdMob/store distribution.
- **Ads (MVP):** show after the **first race of the day** and then every **N races** (pick N, e.g. 3; cap/frequency configurable). Never mid-run; skip on PB/share moments. Web = simple web ads; store builds = AdMob via wrapper.
- **No real money in v1:** no IAP, no coin buying, no paid no-ads purchase yet. Ads only.
- **Auth (MVP):** sign-in to save/submit scores: Google, Apple, Discord (Apple required for iOS if other social logins offered). Guest can play offline and keep local PB/ghost on device.
- **Leaderboard (MVP):** worldwide leaderboard (verified runs only). Friends leaderboard = Later.
- **Challenge a friend (MVP):** keep/share challenge link (`?ghost=`) flow; recipient can race that ghost. Friend-picker ghost from an in-app friends list = Later.
- **Backend:** Cloudflare (Workers + D1; R2 only if needed). Server re-simulates inputs (`sim.js`) for verification. Free/low-cost tier first.
- **Anti-cheat:** basic but real — server re-sim, run token, rate limits, plausibility checks, honeypot, verified-only leaderboard. Not “unhackable”; improve after MVP.
- **Tracks (MVP):** 6 normal + 2–3 wacky tracks in rotation (9 total exists now; confirm final 8–9 set). Daily lap window **00:00:00–23:59:59 UTC**.
- **Offline:** play/practice allowed; local-only data; no ranked submit without login + server verification.
- **Monetization rule:** never pay-to-win, only pay-to-look-cool. Cosmetics never affect physics/hitbox.
- **Stores concept:** (1) in-game currency store (MVP, earn-only). (2) real-money store (Later: coin packs, no-ads, paid cosmetics). Keep code boundaries clear.
- **Custom vehicle:** drawing/custom builder is a **paid/premium feature later**; do not give full free drawing in MVP that copies paid/store cars. MVP uses preset cars/unlocks.

## How to use this board

- Move cards left-to-right. Never skip `Refine` for fuzzy cards.
- Each card has: **ID, outcome, acceptance criteria, notes/deps**.
- Mark MVP cards with `[MVP]`. Mark post-launch with `[LATER]`.

## Sprint 1 assignments (started)

Two agents are working from `docs/SPRINT1_HANDOFF.md`:

- **Agent A — Backend/Cloudflare:** A1, A2, A3, B2 (API side), C1 (API side), C2, C3, C5. Owns `backend/**` + `docs/CLOUDFLARE_SETUP.md`.
- **Agent B — Web client:** B1, B2 (web UI), C1 (web wiring), C5 (client side), P1 (static road lines). Owns `web/**` + `docs/WEB_INTEGRATION.md`.

Shared contract: `docs/SPRINT1_HANDOFF.md`. Shared calendar: `share/track-calendar.js`.

---

## Refine (needs decision / slicing) — do these first

### R1 [MVP] Auth provider scope & Apple requirement
- **Outcome:** confirm exact sign-in providers for MVP.
- **Final:** Web MVP = Google + Discord. iOS/Android store builds add Apple Sign-In.
- **Options:** Google + Discord (fastest) vs Google + Apple + Discord (needed if iOS store build offers third-party login; Apple requires Sign in with Apple when other social logins are present).
- **Acceptance criteria:**
  - [ ] Final provider list chosen for web MVP and for iOS/Android store builds.
  - [ ] Decision recorded; unsupported providers hidden behind “coming soon” not broken buttons.
- **Recommendation:** Web MVP = Google + Discord. Store builds = add Apple (required for iOS). Implement auth abstraction so providers are pluggable.
- **Deps:** Cloudflare OAuth app setup; Apple developer account.

### R2 [MVP] Platform/ad packaging decision
- **Outcome:** pick wrapper that supports the ad plan.
- **Final:** Capacitor for Android+iOS; web/PWA remains the browser build. Web ads use a simple web placement; store builds use AdMob.
- **Acceptance criteria:**
  - [ ] One path chosen for Android+iOS store release.
  - [ ] Ad SDK path confirmed (web ads on browser; AdMob in wrapper).
- **Recommendation:** **Capacitor** wrapper over existing `web/` for Android/iOS (one codebase, AdMob plugins available). Keep PWA/web deploy for browser play. Do not rebuild in native/Godot.
- **Notes:** TWA is Android-only; not enough for iOS. PWA alone is not a store package.

### R3 [MVP] “Friend ghost” meaning for MVP
- **Outcome:** avoid building a full friends system by accident.
- **Final:** Challenge-link ghost via `?ghost=` only, with an optionally saved recent challenge ghost. No in-app friend list/picker.
- **Acceptance criteria:**
  - [ ] MVP behavior defined.
- **Recommendation (KISS):** MVP = challenge link (`?ghost=`) + “race this shared ghost” + optionally “recent challenged ghost” saved locally. **No in-app friends list/picker** (needs accounts/relations/privacy). Friends leaderboard/picker = Later.
- **Deps:** existing ghost-link flow.

### R4 [MVP] Final track set (6 normal + 2-3 wacky)
- **Outcome:** lock the rotation set for launch.
- **Final:** Ship all 9 existing tracks (6 normal + 3 wacky). `node web/test-sim.js` passes 9/9. Phone feel QA remains.
- **Acceptance criteria:**
  - [ ] 6 normal + 2/3 wacky selected from existing 9 (or 1 new wacky added).
  - [ ] Each passes `node web/test-sim.js` (fair/deterministic/finishable).
  - [ ] Manual “feel” check done on phone (no unfair first corner, readable).
- **Notes:** Current library has n1-n6 + w1-w3 (9 total). Decide if we ship all 9 or 8.

### R5 [MVP] Name/domain/legal checklist
- **Outcome:** launch-safe name and domain.
- **Final:** Brand = Neon Lap. Desired domain = `neonlap.app`. Legal owner = van Houten Solutions. Support/privacy email = laprace@vanhoutensolutions.nl.
- **Open:** Verify availability for the domain, Play Store, App Store, and social handles. Verify the desired Apple Developer account setup later.
- **Acceptance criteria:**
  - [ ] Name availability checked (domain, Play Store, App Store, Discord/social handle).
  - [ ] Cheap domain bought.
  - [ ] Privacy policy + terms + contact page drafted/published.
  - [ ] Data deletion/request path defined (required for Google/Apple login + stores).

### R6 [MVP] Ad rules (concrete)
- **Outcome:** exact ad frequency/caps.
- **Final:** After the first completed race of the UTC day, then every 3 completed races. Store format = AdMob interstitial. Never mid-run or on PB/share moments. Use UMP/GDPR consent where required and keep dev placeholders/off-switches.
- **Acceptance criteria:**
  - [ ] Rule chosen: “after first race of the day, then every N completed races” (propose N=3).
  - [ ] No mid-run ads. No ad on PB moment / before share action.
  - [ ] EU consent (UMP/GDPR) flow defined for web + AdMob.
  - [ ] Ad placeholders/off-switch for dev builds.

### R7 [LATER] Custom vehicle / drawing policy
- **Outcome:** protect future paid cosmetics.
- **Acceptance criteria:**
  - [ ] MVP has no free drawing tool that can replicate premium cars.
  - [ ] “Custom builder” parked as post-success feature; if ever added, define moderation + ownership rules.
- **Recommendation:** MVP = preset cars only + preset color/unlock options earned by coins.

---

## Backlog (MVP) — prioritized

### Epic A — Deployable foundation (Cloudflare)
- [ ] **A1 [MVP] Cloudflare project wired to your account**
  - AC: Worker + D1 created in your Cloudflare account; `wrangler.toml` has real IDs; secrets set (`GOOGLE_CLIENT_ID/SECRET`, session secret, later Discord/Apple). Deploy works from repo.
  - Deps: your Cloudflare account access.

- [ ] **A2 [MVP] D1 schema/migrations solid**
  - AC: migration runs clean; tables for users/sessions/runs/tracks/leaderboard-ready queries; indexes for day+status+time. Local dev works with `wrangler dev`.
  - Notes: reuse existing `backend/migrations/0001_initial_schema.sql`; add missing constraints safely.

- [ ] **A3 [MVP] Web + API deployment**
  - AC: web hosted (Cloudflare Pages or static hosting) over HTTPS; API on Worker route; CORS/cookies configured; env-based API URL.
  - Notes: keep browser version playable at public URL.

### Epic B — Auth + identity (save/share scores)
- [ ] **B1 [MVP] Guest-first session model**
  - AC: player can play immediately with no login. Local PB/ghost/stats work offline. UI clearly shows “Guest (local only)” vs “Signed in (scores saved)”.
  - Notes: no sign-up wall.

- [ ] **B2 [MVP] Google sign-in (web)**
  - AC: sign in/out works; session persists; `/me` returns user; display name shown. Only signed-in users can submit ranked runs.

- [ ] **B3 [MVP] Discord sign-in**
  - AC: same as Google; account links to same user model where possible (by explicit link only, no risky auto-merge).

- [ ] **B4 [MVP] Apple sign-in (store/iOS path)**
  - AC: works in iOS store build; meets Apple rule when other social login exists.
  - Deps: R2 decision, Apple dev account.

- [ ] **B5 [MVP] Player name (safe default)**
  - AC: default generated name; can edit later only if validated (length/charset/profanity blocklist). Name shown on leaderboard/share.

### Epic C — Trusted runs + leaderboard (core MVP)
- [ ] **C1 [MVP] Run start/upload wired in web client**
  - AC: signed-in run requests `run-start` token; uploads inputs on finish; handles pending/verified/rejected/offline states; guest runs never uploaded.

- [ ] **C2 [MVP] Server re-sim verification (Worker, using sim.js)**
  - AC: server replays inputs with same sim/version and computes time; stores `verified_time_ms`; `claimed_time_ms` never trusted; mismatched/implausible runs rejected.
  - Notes: reuse `web/sim.js` as shared deterministic core. Pin sim/track version.

- [ ] **C3 [MVP] Anti-abuse basics**
  - AC: run token required; rate limits; honeypot; timestamp/interval/span/input-count validation; one best verified run per user/day/track rule defined; duplicate/replay uploads handled safely.
  - Notes: “basic but real”, not perfect.

- [ ] **C4 [MVP] Worldwide leaderboard UI + API**
  - AC: shows top verified runs for today’s UTC track; shows my best/rank; handles empty/loading/error; updates after verified submission. Cache OK (30-60s).

- [ ] **C5 [MVP] Daily UTC track from server**
  - AC: client loads today’s track by UTC day; same track for everyone; countdown to next UTC reset shown; local fallback only for practice/dev.

- [ ] **C6 [MVP] Offline / no-login behavior**
  - AC: offline play works; run saved locally; UI says “not submitted to leaderboard”; when back online + signed in, user can submit eligible run (or submit-next-run only, KISS).

### Epic D — Share / challenge (MVP social)
- [ ] **D1 [MVP] Challenge-a-friend link (keep + harden)**
  - AC: after finish, player can share link containing ghost; recipient opens same track and races that ghost; works without login.
  - Notes: existing `?ghost=` flow is base; verify UX copy and track/day matching.

- [ ] **D2 [MVP] “Join the community” Discord CTA**
  - AC: visible but non-intrusive link/button (start or finish screen/footer/settings); opens Discord invite.

- [ ] **D3 [LATER] In-app friend picker / friends leaderboard**
  - AC: pick friend as ghost from list; friends-only board. (Requires friend graph, privacy, moderation.)

### Epic E — Gameplay polish (MVP-safe)
- [ ] **E1 [MVP] Make road lines static**
  - AC: center/edge track markings do not “move” with speed; they are fixed on the track. Readability preserved.
  - Notes: small render change in `web/game.js` (chevrons/dash offset).

- [ ] **E2 [MVP] Track audit + rotation lock**
  - AC: 6 normal + 2-3 wacky chosen; all pass sim test; manual phone playtest notes recorded; weekly/wacky rotation rule documented.

- [ ] **E3 [MVP] HUD/UX clarity pass**
  - AC: clear states for guest/offline/pending verification/submitted/rejected; no dead-end errors.

### Epic F — Monetization/ads (no real money in v1)
- [ ] **F1 [MVP] Ad placement rules implemented**
  - AC: ad after first race of the day, then every N races; never mid-run; never block PB/share flow; frequency stored locally.

- [ ] **F2 [MVP] Web ad integration (simple)**
  - AC: web build shows compliant ad slot/placement; dev mode disables ads.

- [ ] **F3 [MVP] Store ad integration (AdMob via Capacitor)**
  - AC: Android/iOS wrapper shows AdMob interstitial/rewarded? (pick one simple format; recommendation: interstitial only for MVP). Test IDs in dev.

- [ ] **F4 [MVP] EU consent / privacy for ads**
  - AC: consent flow shown where required; ad vendors listed in privacy policy; consent choice stored.

- [ ] **P1 [LEGAL/ADS] Consent & CMP groundwork (before ads/analytics go live)**
  - AC: no non-essential cookies/scripts load before consent; cookie banner/CMP with equally prominent Accept and Reject actions; granular categories; link to Cookie Policy + Privacy Policy; "Cookie preferences" entry point to reopen/change choice; consent choice logged (timestamp, choices, policy/version); vendor list kept minimal. Web: Google-certified CMP if using AdSense/Ad Manager in EEA/UK. Store/AdMob: Google UMP consent flow where required. Dev/test mode can disable ads but must not bypass consent rules in production.
  - Notes: current MVP has no ads/analytics and no banner (strictly necessary storage only). This card is required before enabling F1/F2/F3/F4.

- [ ] **F5 [LATER] No-ads purchase / real-money store**
  - AC: store IAP, restore purchase, entitlement respected. (Not in v1.)

- [ ] **P2 [LEGAL/STORE] Paid-features/store legal readiness (before paid features/store launch)**
  - AC: Terms updated with pricing, refunds/cancellation, EU right-of-withdrawal/digital-content rules, and subscription/IAP terms as applicable; privacy/cookie policies updated for ad vendors, identifiers, analytics/crash vendors and purchase processing; US state-specific disclosures added only if selling to US consumers; in-app account deletion path available for store builds where required (Apple); store metadata links (privacy/support/terms) verified. No "Do Not Sell/Share" dark patterns; respect user choice.
  - Notes: only needed when real-money purchases, ads, or store distribution go live. Keep MVP no-paid/no-ads promise until then.

### Epic G — Economy & cosmetics (pay-to-look-cool)
- [ ] **G1 [MVP] In-game coin store boundary**
  - AC: coins earned by play only in v1; store UI clearly “in-game coins” (not real money). No coin packs.
  - Notes: keep economy local/server rules simple.

- [ ] **G2 [MVP] Cosmetic unlocks (preset only)**
  - AC: preset cars/trails/colors unlockable with coins; cosmetics never affect physics/hitbox. No free drawing/custom builder.

- [ ] **G3 [LATER] Premium cosmetics / trail themes**
  - AC: gradients, seasonal effects (Santa hat/snow etc.), paid unlocks. Only after store/IAP/legal ready.

- [ ] **G4 [LATER] Custom vehicle builder (premium, post-success)**
  - AC: paid feature; cannot clone paid store items by default; moderation/abuse rules defined.

### Epic H — Store release & compliance
- [ ] **H1 [MVP] Capacitor wrapper**
  - AC: Android build runs same web app; iOS build compiles; deep links/open URL work for challenge links.

- [ ] **H2 [MVP] Store metadata/assets**
  - AC: app icon/logo, screenshots, description, category, age rating, support/contact URL, privacy policy URL.

- [ ] **H3 [MVP] Legal/compliance minimum**
  - AC: privacy policy, terms, cookie policy, account deletion instructions, 13+ age gate/copy as needed; legal docs available in EN/NL/DE; controller/contact details present; no non-essential cookies/trackers before ads/consent feature is live.

- [ ] **H4 [MVP] Analytics/crash basics (minimal)**
  - AC: enough to see deploy health, login failures, run-submit failures, ad errors. No creepy tracking.

---

## Ready (refined, can start now)

*(empty — next sprint picks from Backlog after Sprint 1 review)*

---

## In Progress

*(empty — Sprint 1 code is complete; waiting on real Cloudflare/OAuth config)*

## Review / QA

- [ ] **A1-A3 / C2-C3 / C5 / P3 [MVP] Backend foundation + server re-sim** — code complete, local smoke tests pass. Phone E2E (18 Dec 2026) confirmed: deployed site opens, Google sign-in returns to app, today's server track loads (`w3` wacky). Still needs Discord secrets + deployed origins; confirm `/run-upload` returns `verified` (not only saved/pending).
- [ ] **B1-B2 / C1 / C5 / P1 [MVP] Guest-first web + Google sign-in + run upload + static road lines** — code complete; phone E2E confirmed guest play, Google sign-in, signed-in run saved, today's track loads, and share-link ghost works. Still needs explicit offline/weak-network phone check + `verified` status confirmation.
- [x] **D1 [MVP] Challenge-a-friend link** - phone-confirmed: share link opens the shared ghost without login. Polish left (later): same-track/day mismatch UX, optional sharer display name above ghost.
- [x] **C4 [MVP] Worldwide leaderboard UI** - in-screen leaderboard route (`/play/leaderboard`) live; verified-only list, my rank/You badge, loading/empty/error/retry/guest states. Global position also shown on tracks/results. Confirmed working by owner; keep an eye on phone QA.
- [x] **B3 [MVP] Discord sign-in** - confirmed working by owner (Worker + web flow). Note: creates a separate provider user (no cross-provider account linking yet).
- [x] **E3 [MVP] HUD/UX clarity pass** - guest/signed-in/offline/submitting/verified/pending/rejected/not-submitted states, auto-retry, aria-live statuses. HUD layout reworked (time/delta center, PB right, sectors stacked left) and mobile sector width widened (v45). Phone confirm after reload.
- [ ] **H3 [MVP] Legal/compliance minimum (MVP pages)** - `web/legal/privacy.html` + `terms.html` + `cookies.html` (+ NL/DE versions) + `legal.css` live/linked from landing, play menu and settings. P0 draft updated 21 Dec 2026: NL-law/GDPR framing, controller/contact email (no postal address published; email used), third-party table (Cloudflare/Google/Discord), server-log/anti-abuse disclosure, full cookie/storage inventory, US/CA “no sale/share” notice, NL/DE translations. Still needs owner/legal-person review before store launch (and ad/consent updates once ads land). Moved to Sprint 3 for review/closure.
- [x] **D2 [MVP] Discord community CTA** - live (v44): landing section + footer link + results callout + settings card, Discord invite `https://discord.gg/39aWUgJNq8`.
- [ ] **F1-F2 [MVP] Ads + placement (web)** - not built yet (needs provider/consent decisions). Moved to Sprint 3.
- [ ] **E2 [MVP] Track audit + rotation lock** - sim passes; still needs manual phone playtest notes and documented rotation rule / final track selection. Moved to Sprint 3.

### Sprint 2 live QA check (18 Dec 2026, headless Edge against production)

- **Verified submit E2E (production Worker + D1):** temp QA user → `POST /run-start` (`w3`, 2026-12-18) → `POST /run-upload` with valid deterministic inputs returned `status: "verified"` with server `verified_time_ms` matching the client replay; replaying the same token was rejected; `/leaderboard` then listed the QA run; QA rows/sessions/tokens cleaned up afterwards (DB back to baseline: 1 user, 4 sessions, 4 runs).
- **Frontend smoke (live):** title/day/track (`W3 · WACKY`, seed 78137, server track), Google + Discord sign-in buttons, Leaderboard button, `window.NeonLeaderboard`/`NeonApi` present, SW controller active, 0 page errors / 0 console errors online.
- **Leaderboard:** opens as `role=dialog` `aria-modal=true`, shows "Today · 2026-12-18", verified-only note, guest sign-in banner, live row `#1 jp google 0:48.23`; refresh re-fetches; Escape closes. Forced offline refresh shows error state + Retry; Retry after reconnecting restores the row.
- **Offline shell:** reload while offline serves the cached app, shows `W3 · WACKY` / server track info, `Offline — racing locally · runs saved on this device`, ready overlay visible, no error overlay.
- **Bug found + fixed:** SW v16 cached Pages' 308-redirected responses for `legal/privacy.html`, `legal/terms.html` and `index.html` under the `.html` keys; offline navigation to those pages failed with a browser network error (redirected response cannot answer a navigation request). **Fix (SW `neonlap-v17`):** `deRedirect()` re-wraps redirected responses before caching/serving. Re-verified live: cache has 26 entries, 0 redirected; online click flow home → Privacy → Terms → Back to game works with SW active; offline navigation to `/`, `/index.html`, `/legal/privacy.html`, `/legal/terms.html` and the offline Privacy → Terms → Back-to-game click flow all load from cache; returns to the game shell with the cached track (`readyInfo` shown).
- **Legal pages:** privacy + terms render with titles/h1s, last-updated date, contact email, reciprocal links; owner review before store launch still open.
- **Still open:** real-phone pass (Discord sign-in round trip, 9-track feel QA, explicit verified run on phone with signed-in account).

## Done

- [x] Existing playable web prototype (local-only): sim, ghosts, ghost links, share card, garage cosmetics, PWA shell.
- [x] Deterministic sim + track test passes (`node web/test-sim.js`, 9/9 fair).
- [x] Backend contract/schema skeleton exists (`backend/`).
- [x] This kanban/refinement board created.
- [x] **P2 [MVP] MVP decision log** — `docs/MVP_DECISIONS.md` filled in by user.
- [x] Sprint 1 handoff + shared UTC track calendar — `docs/SPRINT1_HANDOFF.md`, `share/track-calendar.js`.

---

## Later (explicitly out of MVP)

- Friends leaderboard / in-app friend list / friend ghost picker.
- Real-money store: coin packs, buy no-ads, paid cosmetics, IAP/restore.
- Custom vehicle builder / drawing upload (premium, post-success, moderated).
- Seasonal premium cosmetic themes (gradients, Santa hat, snow trails).
- Area-based/timezone-aware leaderboards.
- Full anti-cheat hardening / replay review tooling / moderation dashboard.
- Track editor / UGC.
- Tournaments, seasons, divisions, community goals.
- Account linking across providers (beyond basic) / profile pages.

---

## Suggested sprint order (KISS)

**Sprint 1 — “Real backend, real scores”**
A1-A3, B1-B2, C1-C3, C5 (minimal) + P1.

**Sprint 2 - "Public MVP loop"** (mostly done)
C4 ✅, D1 ✅, D2 ✅, B3 ✅, E3 ✅ (minor HUD tweak shipped v45; phone confirm). Moved to Sprint 3: E2, F1-F2, H3 legal review.

**Sprint 3 - "Store-ready + carryover"**
Carryover from Sprint 2: E2 track audit/rotation lock + phone playtest notes, F1 ad placement rules, F2 web ad integration, H3 legal owner review.
Original Sprint 3: R2/H1 Capacitor, B4 Apple, F3-F4 store ads/consent, H2-H4 store metadata/compliance/analytics, polish/QA.
P1 (before ads/analytics go live): consent/CMP groundwork (banner, equal accept/reject, preferences, consent log, vendor list, UMP for AdMob).
P2 (before paid features/store launch): refunds/withdrawal/IAP terms, updated privacy for vendors/identifiers/purchases, US disclosures if needed, in-app account deletion for store builds.

Release gate: verified worldwide score submit works E2E on phone; guest offline works; ads compliant; legal pages live.
