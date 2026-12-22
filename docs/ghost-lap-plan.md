# Ghost Lap — Concept, Decisions & To-Do

> **Working title.** "Ghost Lap" → "Neon Lap" (phantomlap.com bezet). Naam nog te checken op Play Store, domein en social handles.
> **Status:** historisch plan uit de Godot-fase (nooit gebouwd). De huidige
> implementatie is de web/PWA in `../web/`; waar dit document Godot noemt, is
> dat inmiddels achterhaald. **Last updated:** 28 October 2026
> **Legend:** ✅ decided · ❓ open · ⚠️ verify before relying on it

---

## 1. Decisions at a glance

| Area | Decision |
|---|---|
| Engine | ✅ Godot |
| First platform | ✅ Android only; Apple developer account once there is some revenue |
| Minimum age | ✅ 13+ (see §10 for the GDPR caveat) |
| Day boundary | ✅ Server-side UTC |
| Runs per day | ✅ Unlimited, best time counts · run length 15–60 s per track (feel-label dependent) |
| Run length | ✅ 15–60 s; sprint ~20 s, technical ~35 s, brutal ~50 s · mockup timer 0:47.32 fits brutal |
| Progress bar | ✅ Shows position + distance to finish + ghost positions at that race-point (not live) |
| Delta reference | ✅ Only vs player's own best ghost (personal best) · green = improving, red = slower |
| Names | ✅ Randomly generated at sign-up (provider name never shown); editable in Settings |
| Login | ✅ Needed to save a time; OAuth (Google, Discord…) under consideration |
| Onboarding | ✅ Straight into a run, no sign-up wall |
| Offline | ✅ Practice only, no saving, clearly communicated |
| Reminders | ✅ One daily reminder |
| Art & audio | ✅ Mostly AI-generated |
| Backend | ✅ All-Cloudflare (Workers + D1 + R2 + Containers) |
| Verification hosting | ✅ Free Cloudflare Containers first; full server anti-cheat (Fase 2) in v2.0 if needed |

---

## 2. The concept

**One-button, top-down 2D neon racing game.** Everyone gets the same procedurally generated track each day. A run lasts about 20 seconds. You hold to accelerate and release to brake, and you race the "ghosts" (replays) of your friends.

**The hook:** the track creates the skill, not the button. Improving your own time and being number 1 on the board is what brings people back.

**Why it can spread (Wordle-like):**
- Same track for everyone each day, so there's a shared topic.
- Beating a friend's ghost by 0.12 s is a story worth sharing.
- Share card: a short animated replay of every ghost path as glowing lines, with your time and the day number. It looks like abstract art.
- Challenge links open the game on the same track.
- Streaks and weekly leagues among friends.

---

## 3. Gameplay rules

**Controls:** touch anywhere to accelerate, release to brake. No buttons.

**Corners:** holding too long makes the car understeer and slide wide toward the outer wall. *(Proposed numbers, to be tuned by playtesting.)*

| Situation | Effect |
|---|---|
| Wall hit | Sharp loss of speed (about 30–40%), run continues |
| Gravel strip beside the track | Steady drag (about 40–50% of max speed), looser steering |
| Hard wall beyond the gravel | Prevents wandering across the map |
| Ordered checkpoints | Skipping one invalidates the run or adds a penalty bigger than any gain |

**Fairness rules**
- Going off track must always be slower than the racing line, for every possible route.
- Ghosts are only replays, so there's no car-to-car collision.
- One fixed collision shape, size and physics for every car, forever. Cosmetic "big" cars get their size from glow, wings and trail width, not from the hitbox.
- Cap the visual size of ghosts so an oversized skin never hides a friend.
- Boost pads, if added, are **track features** (same for everyone), never purchases.

**Abuse cases to test:** cutting inside corners, using gravel as a free brake, hugging the edge of the gravel strip. A bot that tries the best off-track line on each generated track can reject tracks where cheating beats the proper line.

**Runs per day:** unlimited. A run is ~20 s, so "one more try" is the core habit. Your personal best becomes your own ghost.

---

## 4. Visuals & art direction

**Style:** minimalist neon-vector, top-down, flat dark background, almost no texture detail. Chosen so that translucent ghosts stay readable, tracks are cheap to generate, and it runs at 60 fps on older phones.

**Camera:** centered on your car, north-up (doesn't rotate), zooms out slightly with speed, looks a little ahead.

**Look**
- One accent color per day (cyan, magenta, lime…) on a near-black navy background.
- Track = thick spline ribbon with glowing edges and chevron arrows.
- Your car: solid, bright, same model as the ghosts but slightly larger.
- Ghosts: about 40% opacity, own color and tiny name tag, max ~5 at once (rest shown as small dots at the edge).
- HUD (minimal, default): big live delta ("-0.12" green / "+0.08" red), small timer, streak flame (top right). Day badge, progress bar and ghost markers behind a settings toggle.
- Effects: bloom (switchable off), sparks when braking.
- ❌ Slow-mo flash when passing a ghost: deferred (later).
- ❌ Slight shake: deferred (later, skip for now).

**Accessibility:** ghosts are identified by trail *pattern* as well as color (dotted, dashed, solid, dash-dot).

**Mockup feedback (two AI-generated images reviewed — for inspiration only):**
- Player car should be the same model as the ghosts.
- Ghosts should be clearly see-through.
- Progress bar and HUD must agree (player marker ahead of the ghosts it's beating).
- Trail patterns should be more clearly different.

**Image-generator prompt (starting point)**
```
Mobile game screenshot, portrait, top-down 2D neon racing game. Near-black navy
background with faint dot grid. A thick winding S-curve track in dark slate with
glowing cyan edge lines and chevron arrows. A small sleek white-cyan wedge car at
the lower center with a long glowing light-ribbon trail and orange brake sparks.
Four translucent ghost cars in magenta, lime, amber and violet around it, each with
a faint trail and a tiny name tag. Minimal HUD: large glowing green "-0.12" at top
center, small white timer below, "DAY 142" pill top left, flame icon "7" top right,
thin progress bar at the bottom with colored markers. Bloom glow, vignette, clean
flat vector style, no 3D, no textures, polished mobile game UI.
```
Refinement additions: player car same model as ghosts but ~30% larger; ghosts 40% opacity; four distinct trail patterns; player marker mid-bar.

---

## 5. Tracks

**Don't design by hand — build a generator and curate its output.**

**At launch**
- ~30 approved tracks (about a month of buffer), selected from several hundred candidates.
- 3–5 hand-made signature tracks (tutorial, launch day, special days).
- After launch, the generator stays ~2 weeks ahead.

**Variety:** build tracks from 6–8 corner types (hairpin, chicane, long sweeper, S-curve, double-apex, boost-pad risk). Thousands of combinations exist; probably only a few hundred feel genuinely different.

**Keeping them distinct**
- "Feel" labels (technical, flowing, sprint, brutal); never the same label two days in a row.
- Reject candidates whose corner sequence is too similar to any track from the last ~60 days.
- Weekly rhythm (gentle Monday, hard Friday, long wild Sunday).
- Daily accent color.

**Reuse:** not within 60–90 days. Weekly "Classic" slot for fan favorites. Archive of past tracks (Ghost+). Mirrored versions as a cheap way to double the pool, kept out of the same month as the original. Reused tracks get a new leaderboard.

**Technical:** store the seed **and generator version** per track so past days always replay correctly. Pre-generate ahead and run the abuse bot on each track before approving it.

---

## 6. Leaderboards

Three boards, verified runs only:
1. **Friends** (main board early on; people on your in-game friend list only — no external contacts).
2. **Region:** country, with a continent fallback until a country has enough players. Use country, not precise location.
3. **Global:** top 100.

**All-round ranking:** points per day by rank (e.g. 100 for 1st, 90 for 2nd…) summed per week or month, so consistency wins over one lucky run. Possible "season" with a cosmetic prize.

**Query design:** one indexed query on `(day, region, time)`; cache leaderboards 30–60 s.

**Day rollover:** UTC for everyone. Show a countdown to the next track in local time. Never trust the phone's clock.

---

## 7. Monetization

**Core rule:** monetize looks and convenience, never speed.

**Streams (by importance)**
1. **Cosmetics:** car skins, trails, ghost effects, finish effects, name-tag frames, share-card themes. Most earnable by streaks, some for sale.
2. **Ghost+ subscription (optional):** ad-free, archive of past tracks, run history and stats, private leagues.
3. **Light ads:** shown on the result screen after a variable number of runs — after ~7–8 laps for ~20 s tracks, earlier for longer tracks (~3–4 laps for 50 s). Skip it on a personal best or when the player is about to share. Never mid-run. Ghost+ never sees ads. Randomized within range so it doesn't feel predictable.
4. **Weekly or bi-weekly free cosmetic** via a rewarded ad: show exactly what it is, limited-time, one ad per drop, rotating item types.
5. **Group and brand deals (later):** custom leagues and sponsored track themes.

**Avoid:** energy/lives timers, selling faster cars or better handling, aggressive popups on the result screen, paywalling the share card or challenge links, selling extra *ranked* attempts.

**Sequencing:** launch with no monetization at first and watch day-1, day-7 and day-30 retention. Expect a low single-digit percentage of players to ever pay. Store cuts are 15–30%.

**Ads and compliance:** ad consent flow in the EU (see §10); extra care for users under the age of consent.

---

## 8. Technology

### Engine: Godot ✅
Chosen for small installs, free (MIT) licence, strong 2D, and export to Android, iOS and web. Known weak spot: web export, so verify its current state before promising a browser version. Ad and purchase SDKs are community plugins.

### Simulation core (important)
- Write the physics yourself: fixed timestep, no built-in engine physics, so a run is reproducible.
- Keep it in an engine-independent library; the engine only does rendering, input and audio.
- Don't rely on bit-identical floats across devices. Accept a re-simulated time within a small tolerance.
- Keep **golden replays**: recorded runs with known results that every version of the sim must reproduce.
- Runs are stored as **input timestamps** (press/release), a few hundred bytes each.

### Input feel
One button means latency is everything. Test touch latency on real devices early; consider haptics. Skill growth should come from the tracks.

### Backend options

| | Supabase | Cloudflare (Workers, D1, Containers) |
|---|---|---|
| Database | Postgres (SQL) | D1 (SQLite) |
| Auth | Built in | You build it |
| Free tier | ⚠️ ~500 MB DB, 50k MAU, 5 GB egress; pauses after a week of inactivity | ⚠️ D1: 5M rows read/day, 100k rows written/day, 5 GB; hard errors past the limits (reset 00:00 UTC) |
| Paid | ⚠️ Pro ≈ $25/month + usage (100k MAU) | ⚠️ Workers Paid ≈ $5/month minimum |
| Verification worker | Needs separate container hosting | Cloudflare Containers (GA since April 2026) |
| Lock-in | Low (standard Postgres) | Medium (Cloudflare-specific code APIs) |
| Effort | Faster to build | More DIY, cheaper at scale |

**Current lean:** start on Supabase (auth, SQL, dashboard) with Cloudflare as a free CDN for the daily track and cached leaderboards. All-Cloudflare is viable if you want one vendor and the lowest scale cost and don't mind building auth. Since the sim core is engine-independent and both use SQL, switching later is possible.

**Notes**
- Supabase's free tier is for development only; launch on a paid plan so the project doesn't pause.
- ⚠️ Headless Godot in a container is untested by us; make it an early test.
- Global distribution helps cached reads. The database sits in one primary location, so uploads and leaderboard writes aren't faster just because the Worker is global.
- Container cost estimate (assumption, measure it): ~1 CPU-second and ~3 GiB-seconds per verification ≈ **$0.00003 per run** ≈ ~$30 per million runs if every run were verified. Verifying only top runs later reduces this a lot.

### Data model (outline)
- `users`: id, auth link, `display_name`, `name_changed_at`, region, created_at
- `tracks`: day (UTC), seed, generator_version, feel label, status
- `runs`: user, day, inputs, claimed/verified time, status (`pending` / `verified` / `rejected`)
- `entitlements`: user, item, source, date (filled from purchase webhooks later)
- `friends` / `leagues`
- `points`: weekly/monthly all-round scores

### Purchases (later)
RevenueCat (or similar) between the stores and your database, with webhooks into `entitlements`. The client never decides what a user owns. A "Restore purchases" button is required.

---

## 9. Anti-cheat plan

**Key rule:** the client **never sends a time**. It sends only inputs, and the server simulates them and calculates the time. Editing a number on the phone achieves nothing.

**Phase 1 (launch)**
- Server re-simulates **every** run (cheap at low volume).
- Run tokens: the client requests a run start; the server records track and start time. A submission is only valid with that token and can't arrive sooner than the run's duration.
- Plausibility limits: increasing timestamps, humanly possible tap rate, sane input count and length.
- Rate limits per account and IP.
- Leaderboards show only verified runs; the player sees their own pending run immediately.

**Phase 2 (growth):** verify top-rank runs plus random samples; flagged accounts get everything verified; shadow ban (cheater sees own score, nobody else does); "report this ghost".

**Phase 3 (harder cheaters):** Play Integrity (Android) to check a genuine app install; duplicate-input detection; statistical "too perfect" checks.

**Residual risk:** a bot generating perfect-looking inputs can't be fully prevented in a deterministic one-button game, only made expensive. Obfuscating the client doesn't help.

**Offline:** practice only. Ranked runs need a server-issued token. State this clearly in the UI.

---

## 10. Accounts, names, age & privacy

### Accounts
- **Flow ✅:** a new player goes straight into a run, sees the result and leaderboard, and signs in to save. Replays without signing in are allowed but nothing is saved.
- ❓ Reconcile with "anonymous accounts" idea: current decision is guest play = nothing stored on the server.
- **Sign-in:** Google sign-in is the natural choice on Android. Discord (and others) can be added later. ⚠️ Check provider support in the backend you pick.
- If you ever launch on iOS and offer third-party sign-in, Apple requires Sign in with Apple too.

### Names ✅
- **For now: generated names** (adjective + animal + number, e.g. "SwiftOtter42"). No profanity, no moderation, no real names.
- **Later: editable usernames** with a profanity filter, rename limit, report and block, and the ability to reset to a generated name. Keep a stable user ID separate from the display name.
- **Using a name from Discord or another platform (❓):** their name rules are looser than a 13+ game needs, and the moderation responsibility becomes yours. If added, make it an opt-in "import my name", run it through your filter, and don't show provider names on public boards by default. Don't import emails or real names.
- Word filters fail across languages and spellings; reports and moderation are still needed for custom names.

### Age: 13+ ✅
- Apple's scale is now 4+, 9+, 13+, 16+, 18+ (relevant later); on Google Play the rating comes from a questionnaire.
- ⚠️ **GDPR caveat:** EU countries set their own age of digital consent (between 13 and 16; the Netherlands is, to my knowledge, 16). A 13+ minimum may therefore need parental consent for consent-based processing in some countries. Not everything depends on consent (the account itself can rest on another legal basis), but ads and analytics may. **Get legal advice before the store launch.**
- Ads for users under the age of consent need special handling in the consent flow.

### GDPR checklist
- Privacy policy and terms.
- In-app account deletion and data export.
- A retention policy (e.g. prune old run inputs).
- EU-region hosting and data processing agreements with every vendor.
- Ad consent (UMP) via the Godot AdMob plugin; handles consent and iOS tracking prompts.
- Analytics: Aptabase has a Godot SDK that collects no personal data, no device identifiers and needs no consent banner. This is a vendor claim; have it reviewed.
- Report and block features and name moderation.
- No plugin makes the app compliant by itself.

---

## 11. Sharing & links

**Requirement:** a link must always work, ideally without pressing twice if the app isn't installed.

- **Installed:** Android App Links open the app directly on the challenge.
- **Not installed:** the link opens a web landing page on your domain ("Beat Mia's 0:19.42") with a Play Store button. Cloudflare Pages could host it free.
- **Android advantage:** the Play Install Referrer can carry the challenge through the install, so no second tap is needed.
- **Later on iOS:** start investigating during Android pilot — check Firebase Dynamic Links (or similar) for deep-link/challenge support, and Apple Sign in with Apple requirements. Do not wait until revenue; start now so the viral loop isn't broken on day 1 of iOS.
- ⚠️ Godot may need a plugin or small native code to receive links; check early.
- Since the daily track is the same for everyone, the link mainly says *who challenged you*, not *which track*.
- Friend codes and private leagues are the base mechanism; never paywall the share card or links.

---

## 12. Notifications & offline

- **Reminder:** one daily reminder, scheduled as a **local notification** on the device. No push token or server needed, which keeps GDPR simpler. Ask for permission after the first result screen, not at app start.
- **Offline:** practice works; ranked runs and saving need a connection.

---

## 13. Launch plan (Android first)

1. **MVP:** installable without a store. Send an APK to friends and testers; no payments.
2. **Closed testing on Google Play:** check install, performance, store listing, screenshots and videos. ⚠️ Google has had testing requirements for new personal developer accounts; check the current rules and fee.
3. **Public Android launch:** with the Phase 1 anti-cheat and the GDPR checklist done.
4. **iOS later:** once there's revenue, get the Apple developer account and use TestFlight. Re-check the Apple-only items (Sign in with Apple, tracking prompt, age rating, account deletion).
5. **Browser version:** maybe later; check Godot's web export state first.

**Analytics and tuning:** track retention (D1/D7/D30), runs per day, share rate and crash reports. Use remote config so difficulty and ad frequency can change without an update.

**Growth:** the share card is built for short videos and posts; creators and clips are the main channel.

---

## 14. Not yet covered

- **Audio and music:** sound is half the feel of a one-button game. Ideas: engine pitch tied to speed, tap tick, whoosh when passing a ghost. ⚠️ Check commercial-use rights of whatever AI audio and art tools are used.
- **Accessibility** beyond color-blind patterns: reduce shake and flashing, one-handed play, menu readability (after the pilot).
- **Performance testing** on low-end devices, battery and heat (later; newer devices are fine for launch).
- **Scope, timeline and budget:** who makes what, with AI-generated art and audio.
- **Track events & themed generator:** start with a small batch of same-difficulty tracks; later add themed generator output (e.g., holiday Santa-circuit shape) and an admin dashboard to hand-pick daily tracks.
- **Business basics:** developer payouts and VAT.

---

## 15. To-do list

### Prepare
- [ ] Check the name "Ghost Lap" (trademark, Play Store, domain, social handles) and replace the placeholder
- [ ] Write a one-page scope: minimum version, timeline, rough costs
- [ ] Decide the backend: Supabase + Cloudflare CDN vs all-Cloudflare
- [ ] Talk to a privacy lawyer about the 13+ minimum, ads and analytics
- [ ] Decide the audio direction and check AI tool licences for commercial use
- [ ] Reconcile guest play with account design (nothing saved without sign-in)

### Prototype (Godot)
- [ ] Spike: car on a spline, hold and release, recorded ghost replay, fixed timestep, engine-independent sim core
- [ ] Test touch input latency on real devices (and haptics)
- [ ] Neon visuals with bloom and a switch to turn bloom off; check 60 fps on a test phone
- [ ] Corner physics, gravel, walls, checkpoints
- [ ] Track generator with feel labels, similarity check and abuse bot
- [ ] Golden replays to lock the sim's behavior
- [ ] Feasibility of rendering the share-card loop to a short video or GIF

### Backend MVP
- [ ] Project in an EU region; schema as migration files in git
- [ ] Sign-in with Google to save progress; generated names
- [ ] Daily track table (seed + generator version), pre-generated ~2 weeks ahead
- [ ] Run-start token, run upload, plausibility checks, rate limits
- [ ] Server re-simulation of every run (test headless Godot in a container)
- [ ] Friend codes, friends board, region board, global top 100 (verified runs only)
- [ ] Cache leaderboards and the daily track at the CDN
- [ ] Local daily reminder
- [ ] Analytics (e.g. Aptabase) and crash reporting
- [ ] Android App Links and a web landing page for challenge links; Play Install Referrer

### Android test
- [ ] APK to friends; collect feedback on feel and tracks
- [ ] Google Play Console account; internal then closed testing
- [ ] Add Play Integrity checks
- [ ] Store listing, screenshots and videos

### Before public launch
- [ ] Privacy policy and terms; in-app account deletion and data export
- [ ] Retention policy and vendor data processing agreements
- [ ] Consent flow for ads (UMP) incl. handling users under the age of consent
- [ ] Age-rating questionnaire (13+)
- [ ] Report and block; name moderation plan
- [ ] "Practice only when offline" messaging
- [ ] Verification mode ready to switch from "all runs" to "top runs + samples"

### Later
- [ ] Ads after every 3rd run (skipped on a personal best or share) → updated: variable after ~7-8 laps for 20s, random range
- [ ] Cosmetics shop and weekly free ad-drops; cosmetics catalog with rarity tiers
- [ ] RevenueCat, entitlements, restore purchases, Ghost+ (later)
- [ ] Username moderation and rename limits (editable usernames already shipped)
- [ ] Discord and other OAuth sign-in (opt-in name import)
- [ ] Accessibility options (after the pilot)
- [ ] Low-end device and battery testing
- [ ] Apple developer account, TestFlight, iOS release (investigate Firebase deep links during Android pilot)
- [ ] Browser version (check Godot web export first)
- [ ] Push notifications beyond the local reminder
- [ ] Group and brand leagues
- [ ] Report and block; private leagues / clans (later)
- [ ] Admin dashboard for hand-picking tracks and themed events (later)
