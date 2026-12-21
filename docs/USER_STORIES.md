# Neon Lap — Agile MVP Backlog & User Stories

*Document status:* Working backlog  
*Last updated:* 21 December 2026 
*Method:* Agile user stories with acceptance criteria and priority guidance.

> **Canonical backlog:** This is the current MVP backlog and replaces the earlier social-layer story list (`US-01`–`US-12`), which is archived at [`archive/USER_STORIES_SOCIAL.md`](archive/USER_STORIES_SOCIAL.md). Product direction lives in [`PRODUCT_VISION.md`](PRODUCT_VISION.md).

---

## 1. Product goal

Deliver a polished PWA time-trial game where players can:
- Start racing without an account.
- Learn and enjoy the one-button driving mechanic.
- Retry to improve a personal best.
- Race against ghosts.
- Participate in a shared daily challenge and leaderboard when registered.
- Return for new challenges and eventually challenge friends asynchronously.

The MVP should validate repeat use before expanding monetisation or content systems.

## 2. Priority definitions

- *P0 — Must have:* Required to test the core product safely.
- *P1 — Should have:* High value for the first meaningful public MVP.
- *P2 — Later:* Valuable but not required to validate the core loop.
- *P3 — Defer:* Explicitly out of scope until there is evidence and capacity.

## 3. MVP epics

1. Driving and race experience
2. Track and daily challenge
3. Personal bests and ghosts
4. Accounts and progression
5. Leaderboards and result integrity
6. Sharing and social challenges
7. Analytics and product learning
8. Currency and cosmetics
9. Monetisation
10. Notifications
11. Practice and seasonal content
12. Creator tools and community moderation
13. Legal, privacy & consent readiness
14. Brand and launch presence

---

# Epic 1 — Driving and race experience

## US-DRV-001 — Understand the controls

*Priority:* P0

As a new player, I want to understand the one-button control quickly, so that I can start racing without reading a long tutorial.

Acceptance criteria:
- The control is explained in a short, skippable prompt.
- The player can start a race immediately.
- The control behaviour is consistent across supported screen sizes and input types.
- The game provides clear visual feedback for acceleration/braking state.
- The prompt does not repeatedly interrupt experienced players.

## US-DRV-002 — Get readable race feedback

*Priority:* P0

As a player, I want to understand my speed, progress and time difference at a glance, so that I can focus on driving.

Acceptance criteria:
- The HUD shows only information needed during the race.
- Delta and timer remain legible on phone, tablet and desktop.
- Important track information is not obscured by HUD elements.
- Decorative information is removed or moved to post-race screens.
- The HUD remains usable at small viewport sizes.

## US-DRV-003 — Retry quickly

*Priority:* P0

As a player, I want to restart quickly after a run, so that I can chase a better time without unnecessary friction.

Acceptance criteria:
- A retry action is available from the result state.
- Restart does not require returning to a main menu.
- Race reset is deterministic.
- No ad is shown on every retry.
- The player can leave the race flow without losing a saved personal best.

## US-DRV-004 — Receive clear race-end feedback

*Priority:* P0

As a player, I want to see my result and improvement after a run, so that I understand whether I did better.

Acceptance criteria:
- Show completed time.
- Show personal-best status and delta from the previous best where available.
- Show a clear retry action.
- Do not overload the result screen with unrelated stats.
- If the run is invalid or incomplete, explain this clearly.

## US-DRV-005 — Play on multiple screen sizes

*Priority:* P0

As a player, I want the game to work on phone, tablet and PC, so that I can play on my preferred device.

Acceptance criteria:
- Layout adapts to portrait and landscape where supported.
- Touch and keyboard/mouse input are handled appropriately.
- No essential control is hidden behind browser UI or unsafe-area insets.
- Performance is measured on representative lower-end mobile devices.
- The game handles tab switching and visibility changes safely.

---

# Epic 2 — Tracks and daily challenge

## US-TRK-001 — Play the daily challenge

*Priority:* P0

As a player, I want one shared daily track, so that everyone has the same challenge.

Acceptance criteria:
- A daily track is selected and published for the challenge window.
- The track has a stable ID and version.
- All participants use the same ruleset and physics version.
- The daily reset time is clearly communicated.
- The track remains available for the full challenge window.
- Players can retry without a limit.

## US-TRK-002 — See the daily challenge status

*Priority:* P0

As a player, I want to see which daily challenge is active and how much time remains, so that I understand the event.

Acceptance criteria:
- Display challenge name or day identifier.
- Display reset/expiry time in a clear timezone-aware way.
- Avoid ambiguous local-time displays.
- If the daily service is unavailable, show a useful fallback state.

## US-TRK-003 — Play repeatable practice tracks

*Priority:* P1

As a player, I want a catalogue of tracks I can replay whenever I want, so that I can improve without waiting for a new daily challenge.

Acceptance criteria:
- Practice tracks remain available outside the daily challenge window.
- Each track has a stable ID, version, difficulty label and personal best.
- Retries are unlimited.
- Practice results are clearly separated from daily leaderboard results.
- Optional ghosts can be enabled or disabled.

## US-TRK-004 — Browse themed event tracks

*Priority:* P2

As a player, I want seasonal and event-themed tracks, so that the game feels fresh and gives friends something new to talk about.

Acceptance criteria:
- Event dates and availability are communicated clearly.
- Track rules and physics are fixed for the event leaderboard.
- Rewards are cosmetic or currency only.
- Returning event tracks are possible.
- Themes use original or properly licensed assets.

## US-TRK-005 — Understand track difficulty

*Priority:* P2

As a player, I want a simple indication of track difficulty, so that I can choose a suitable practice challenge.

Acceptance criteria:
- Difficulty labels have consistent criteria.
- Labels are not presented as precise skill ratings unless measured.
- Track preview and difficulty are readable on mobile.

---

# Epic 3 — Personal bests and ghosts

## US-GHO-001 — Save a personal best locally

*Priority:* P0

As an anonymous player, I want my personal best saved on my device, so that I can improve without creating an account.

Acceptance criteria:
- Personal best is saved locally after a valid completed run.
- A slower run does not overwrite a faster personal best.
- Records are associated with track ID and version.
- The UI explains that anonymous progress is device-local.
- Clearing browser data or changing devices may remove local progress; communicate this accurately.

## US-GHO-002 — Race against my personal-best ghost

*Priority:* P0

As a player, I want to race against my best recorded run, so that I can see where I gain or lose time.

Acceptance criteria:
- Ghost playback uses the same track and ruleset version.
- Ghost is visually distinguishable from the player.
- Ghost opacity and trail do not obscure the track.
- Ghost can be toggled off.
- Missing or incompatible ghost data fails gracefully.

## US-GHO-003 — See my delta during the race

*Priority:* P0

As a player, I want a clear time delta against my reference run, so that I know whether I am ahead or behind.

Acceptance criteria:
- Delta is calculated against a clearly identified reference.
- Sign and colour semantics are consistent.
- Delta does not flicker due to avoidable rounding or timing errors.
- The player can identify whether the reference is personal best or another ghost.

## US-GHO-004 — Race against a friend's ghost

*Priority:* P2

As a registered player, I want to race against a friend's recorded ghost, so that I can compare my driving with someone I know.

Acceptance criteria:
- Ghost data belongs to a specific track and ruleset version.
- Ghost is visually distinguishable and can be disabled.
- Ghost playback cannot affect player physics or input.
- Invalid or unavailable ghost data fails gracefully.

---

# Epic 4 — Anonymous play and accounts

## USR-001 — Start without registration

*Priority:* P0

As a new player, I want to start playing without creating an account, so that I can try the game immediately.

Acceptance criteria:
- No account wall appears before the first race.
- Anonymous play supports the core race loop.
- Local personal bests can be saved.
- The game clearly explains which features require an account.
- Registration prompts are contextual and dismissible.

## USR-002 — Understand the value of an account

*Priority:* P1

As an anonymous player, I want to understand what an account adds, so that I can decide whether to register.

Acceptance criteria:
- Explain cloud saves, online leaderboard participation and friend challenges.
- Do not imply registration is mandatory for ordinary play.
- Registration prompt can be dismissed.
- The prompt appears at a relevant moment, not repeatedly during racing.

## USR-003 — Create an account

*Priority:* P0 for online leaderboards

As a player, I want to create an account, so that I can save progress online and compete with others.

Acceptance criteria:
- Account creation works on supported PWA browsers.
- Errors are understandable.
- Authentication is secure and does not expose secrets.
- The user can sign out.
- Account recovery is considered before public launch.

## USR-004 — Link anonymous progress

*Priority:* P0 for account conversion

As an anonymous player, I want to link my local progress when I register, so that I do not lose my records and earned cosmetics.

Acceptance criteria:
- Local progress is detected during registration.
- The player is shown what will be transferred.
- Conflict handling is explicit if the account already has progress.
- The transfer is safe against duplicate currency grants.
- The player receives confirmation of the resulting cloud state.

## USR-005 — Sync progress across devices

*Priority:* P1

As a registered player, I want my progress saved to my account, so that I can continue on another device.

Acceptance criteria:
- Cloud records are associated with the authenticated player.
- Currency and owned cosmetics are stored server-side.
- Conflicts are handled deterministically.
- Client-side values cannot directly grant paid or earned entitlements.
## USR-006 — See my daily play streak

*Priority:* P2

As a returning player, I want to see my play streak (how many consecutive days I completed a lap), so that I feel motivated to come back daily.

Acceptance criteria:
- A ""streak"" counts consecutive daily challenge days where the player completed at least one valid run (finish counts; a started/abandoned run does not).
- The streak uses the same daily reset boundary as the daily challenge (10:00 UTC) to avoid timezone confusion.
- The current streak is visible in the profile and/or track menu (e.g. ""🔥 4-day streak"").
- The UI clearly shows when the streak is at risk / resets (e.g. ""play today to keep your streak"") without being shaming.
- Streak progress is stored locally for anonymous players and can be synced/merged when an account is linked (conflict handling defined).
- Missing a day resets the streak to 0; the next completed daily lap starts a new streak at 1.
- The streak is informational/retention-only (no pay-to-win advantage, no purchasable streak saves in MVP).

---

# Epic 5 — Leaderboards and result integrity

## US-LEAD-001 — View the daily leaderboard

*Priority:* P0 for competitive MVP

As a registered player, I want to see the daily leaderboard, so that I can compare my time with other players.

Acceptance criteria:
- Leaderboard is scoped to the exact daily track and ruleset version.
- Results are sorted by validated completion time.
- Player identity is displayed according to privacy settings.
- Loading, empty and error states are handled.
- Anonymous players can play but cannot submit a shared score.

## US-LEAD-002 — Submit a validated result

*Priority:* P0 for online competition

As a registered player, I want my completed run submitted, so that my result can appear on the leaderboard.

Acceptance criteria:
- Server validates track ID/version and ruleset.
- Server checks timing plausibility and required run data.
- Duplicate or malformed submissions are rejected.
- Client cannot simply choose an arbitrary score.
- Rejection is communicated without losing a legitimate local personal best.

## US-LEAD-003 — Separate local and verified records

*Priority:* P0

As a player, I want to know whether a record is local or verified online, so that I understand where it is visible.

Acceptance criteria:
- Local anonymous personal best is labelled as local.
- Shared leaderboard result is labelled as submitted/verified according to actual validation.
- The UI does not imply a local record is globally ranked.
- Registration does not silently publish private data without explanation.

## US-LEAD-004 — Handle track updates safely

*Priority:* P1

As a player, I want leaderboard records to refer to the exact track version I raced, so that comparisons remain fair.

Acceptance criteria:
- Track definitions are versioned.
- Ruleset/physics version is stored with a result.
- Changed tracks do not silently mix incompatible records.
- Retired or invalidated leaderboards have an explanatory state.

---

# Epic 6 — Sharing and social competition

## US-SOC-001 — Share a result

*Priority:* P1

As a player, I want to share my result, so that friends can see my time and try the game.

Acceptance criteria:
- Share card includes track/day and time.
- Share link opens the correct track or a useful landing page.
- The card does not reveal private account information.
- Sharing works through supported device share APIs and a copy-link fallback.

## US-SOC-002 — Challenge a friend to beat my time

*Priority:* P1

As a registered player, I want to share a track and my time with a friend, so that we can compete asynchronously.

Acceptance criteria:
- Challenge link identifies exact track and ruleset version.
- Sender's time is presented as a target, not falsely as a verified global rank.
- Recipient can understand the challenge before registering.
- Recipient can start the same track with minimal friction.
- Link does not expose private account information.

## US-SOC-003 — Race against a friend's ghost

*Priority:* P2

As a player, I want to race against a friend's recorded ghost, so that I can see where I gain or lose time.

Acceptance criteria:
- Ghost belongs to exact track and ruleset version.
- Ghost playback cannot affect physics or input.
- Player can disable the ghost.
- Unavailable or incompatible data fails gracefully.

## US-SOC-004 — View a small friend challenge leaderboard

*Priority:* P2

As a player, I want to compare results with a small invited group, so that competition feels personal and approachable.

Acceptance criteria:
- Group membership and visibility are controlled by players.
- Board uses the same validated track and timing rules.
- Players can leave or mute a group.
- No paid item changes rankings.

---

# Epic 7 — Analytics and product learning

## US-ANA-001 — Measure the core race loop

*Priority:* P0

As the developer, I want to measure core gameplay events, so that I can determine whether players enjoy and understand the game.

Acceptance criteria:
- Track first game start.
- Track race start and completion.
- Track retry.
- Track personal-best improvement.
- Track daily challenge participation.
- Track crashes/errors and basic performance.
- Avoid collecting unnecessary personal data.

## US-ANA-002 — Measure retention

*Priority:* P0

As the developer, I want to measure D1, D7 and D30 retention, so that I can tell whether players return.

Acceptance criteria:
- Define an active player consistently.
- Distinguish anonymous device activity from registered account activity.
- Report cohorts by first-play date.
- Do not treat downloads as active users.
- Document analytics limitations and consent requirements.

## US-ANA-003 — Measure social sharing

*Priority:* P1

As the developer, I want to measure challenge links created and opened, so that I can test whether social sharing helps acquisition.

Acceptance criteria:
- Count share-link creation.
- Count landing-page opens.
- Count resulting first races where measurable.
- Do not expose private identities in analytics.
- Separate organic shares from internal testing where possible.

## US-ANA-004 — Measure monetisation impact

*Priority:* P2

As the developer, I want to compare revenue and retention, so that monetisation does not damage the player experience.

Acceptance criteria:
- Measure purchase conversion and net revenue.
- Measure ad impressions per active player.
- Compare retention across relevant cohorts.
- Include refunds and platform/payment fees in financial reporting.
- Avoid drawing conclusions from tiny samples.

---

# Epic 8 — Flux and cosmetics

## US-ECO-001 — View Flux balance

*Priority:* P1

As a player, I want to see my Flux balance, so that I understand what I can afford in the store.

Acceptance criteria:
- Currency is named Flux consistently.
- Balance is visible in the garage/store.
- Balance is authoritative and protected against client manipulation for registered accounts.
- Anonymous balance is clearly local-only.

## US-ECO-002 — Earn Flux through play

*Priority:* P1

As a player, I want to earn Flux through normal play, so that I can unlock cosmetics without spending money.

Acceptance criteria:
- Reward rules are visible.
- Rewards are modest and predictable.
- First daily completion may provide a reward.
- Repeated retries do not create an exploitative or meaningless grind.
- No purchase is required to access core tracks.

## US-ECO-003 — Browse cosmetic items

*Priority:* P1

As a player, I want to browse cosmetics with clear previews and prices, so that I can decide what to unlock.

Acceptance criteria:
- Item preview matches in-game appearance.
- Flux price is visible before purchase.
- Owned and unowned states are clear.
- Cosmetic has no performance impact.
- Effects do not obscure gameplay information.

## US-ECO-004 — Unlock a cosmetic with Flux

*Priority:* P1

As a player, I want to unlock a cosmetic with earned Flux, so that I can personalise my car.

Acceptance criteria:
- Balance is checked authoritatively.
- Currency deduction and item entitlement are atomic.
- Repeated requests cannot charge twice.
- Purchase result is clearly confirmed.
- Owned item remains available across registered devices.

## US-ECO-005 — Use a cosmetic in a race

*Priority:* P1

As a player, I want to equip an owned cosmetic, so that my car reflects my style.

Acceptance criteria:
- Equipped item is owned or free.
- Cosmetic does not change hitbox, physics or timing.
- Cosmetic remains readable against track and ghosts.
- Default appearance is always available.

## US-ECO-006 — Understand custom design unlocks

*Priority:* P2

As a player, I want to know the difference between free design/testing and paid official use before I start creating, so that the unlock rule never feels like a surprise.

Acceptance criteria:
- Rule and price are visible before design work begins.
- Drafting and private test drives remain free.
- Design is previewed at normal gameplay scale.
- Player confirms exact unlock before purchase.
- A free set of official-race cosmetics remains available.

## US-ECO-007 — Unlock game sound/music cosmetics

*Priority:* P2 — later, once the store exists

As a player, I want to unlock alternate game sounds or music as cosmetic items, so that I can personalise the atmosphere of the game without changing how my car looks or performs.

Acceptance criteria:
- Audio cosmetics are game-level sounds (for example music tracks, UI sounds or ambient sound sets), not vehicle visuals, vehicle-bound engine sounds or vehicle performance upgrades.
- Cosmetics never affect physics, timing, hitboxes, leaderboard results or other gameplay behaviour.
- Unowned items show their Flux price and owned/unowned state clearly, matching the existing cosmetic purchase flow (atomic and idempotent, with server-authoritative ownership and balance for registered accounts).
- Owned audio cosmetics can be equipped and remain available across registered devices; a default sound set is always available.
- Audio cosmetics use original or properly licensed audio with commercial-use rights verified before sale.
- Audio playback respects the player's existing volume/mute settings and never autoplays unexpectedly.

## US-ECO-008 — Preview a music/sound sample before buying

*Priority:* P2 — later, once the store exists

As a player, I want to listen to a short sample of an audio cosmetic before buying it, so that I know what it sounds like and can decide confidently.

Acceptance criteria:
- A preview control is available on each audio cosmetic's store card/detail view before purchase.
- Playback starts only after an explicit tap/click, can be stopped, and never autoplays.
- The preview is a short excerpt of the actual in-game track/sound, not a placeholder or unrelated demo.
- Only one preview plays at a time; starting another preview or leaving the store stops the previous one.
- Preview respects device volume/mute and the game's audio settings, and never plays over an active race, result or ghost flow.
- Previewing never grants ownership or charges Flux; buying still requires an explicit confirmation.
- If a preview fails to load, the store shows a clear error/fallback without blocking browsing or purchase.

## US-ECO-009 - More missions with visible rewards

*Priority:* P2 - after the core loop and economy are stable

As a player, I want a varied set of missions that shows me what I can earn, so that I have short-term goals and understand why playing is rewarding.

Acceptance criteria:
- A mission set rotates (e.g. a few daily and weekly missions) from a larger pool, with examples such as: finish N races, set a personal best, do a clean run with no wall hits, improve a sector time, race a ghost, share a result, or play on consecutive days.
- Each mission shows its title, description, progress (e.g. "3 / 5"), reward (Flux amount and/or cosmetic) and state (in progress / claimable / claimed).
- Rewards are visible before playing, and a completed mission clearly highlights the claim action; claiming shows a confirmation with the amount granted.
- Missions are granted exactly once per rotation: claiming is idempotent, survives reload, and never double-pays.
- Progress only counts legitimate play on the daily track (practice does not count), and missions never affect leaderboard position or grant gameplay advantages.
- No mission requires watching an ad, spending money, or losing a race; ad-free players see the same missions.
- Missions reset on the UTC day/week boundary with a visible countdown or reset notice.
- Completing a mission can show a small in-game toast/badge, and the menu shows the number of claimable rewards.
- Missions are available in EN/NL/DE, readable on a small phone screen, and progress is announced for screen readers.
- If a mission fails to load, the rest of the game still works and the missions card shows a retry state.

## US-ECO-010 - Unlock achievements and profile badges

*Priority:* P2 - after the core loop and economy are stable

As a player, I want achievements that unlock cosmetic profile logos and badges, so that I have long-term goals and a way to show what I have done.

Acceptance criteria:
- A data-driven achievement catalog exists (id, title, description, icon, hidden/visible, progress target, reward) and is easy to extend without touching game logic.
- Example achievements: first finish, 10 and 100 finishes, first clean run, 10 clean runs, 7 and 30-day streak, beat your PB 5 times, improve every sector, try all tracks, share a result.
- Achievements show progress and locked/unlocked state on the profile screen; hidden achievements stay secret until unlocked.
- Unlocking shows a toast/badge on the results screen, is granted exactly once (idempotent), persists across reloads, and never double-pays.
- Rewards can be Flux and/or cosmetic profile logos, badges or avatar frames; unlocked items are browsable and equippable from the profile.
- The equipped logo/badge appears on the profile chip and leaderboard row where supported.
- All rewards are cosmetic only: no effect on speed, handling, hitbox, timing or leaderboard position.
- Signed-in accounts sync unlocks server-side (authoritative) with a local fallback; guests keep local unlocks and can merge them on sign-in.
- Available in EN/NL/DE, accessible (progress announced, never color-only), and usable on small screens.
- Achievement processing never blocks the race loop; on failure gameplay continues and unlocks retry later.

---

# Epic 9 — Monetisation

## US-MON-001 — Purchase permanent Ad-Free

*Priority:* P2 — only after retention validation

As a player, I want to remove forced advertisements with one affordable payment, so that I can support the game and play without forced ads.

Acceptance criteria:
- One-time lifetime purchase.
- Proposed initial test price: €2.99.
- No subscription.
- Entitlement is restored where supported.
- Product description clearly states which ad formats are removed.
- Purchase failure does not grant entitlement.
- Forced ads are never shown to Ad-Free owners.

## US-MON-002 — Purchase Founder's Edition

*Priority:* P2

As an early supporter, I want to buy a transparent founder bundle, so that I can support development and receive a commemorative cosmetic.

Acceptance criteria:
- Proposed price range: €4.99–€5.99.
- Bundle contents are explicitly listed.
- Suggested contents: founder car appearance, matching trail/effect, modest Flux bonus and thank-you.
- No gameplay advantage.
- No fake scarcity.
- Purchase and restoration behaviour is reliable.

## US-MON-003 — View seasonal cosmetics

*Priority:* P2

As a player, I want to see seasonal cosmetics and their availability dates, so that I can decide whether I want them.

Acceptance criteria:
- Fixed visible price.
- Accurate availability window.
- No paid random outcomes.
- No misleading countdown.
- Cosmetic only.
- Original or properly licensed artwork.

## US-MON-004 — Purchase Flux with real money

*Priority:* P3 — defer

As a player, I may want to buy Flux to speed up cosmetic collection, so that I can unlock optional appearances sooner.

Acceptance criteria:
- Do not implement until earning rates and store prices are understood.
- Pack contents and prices are transparent.
- No random paid outcomes.
- Currency cannot buy competitive advantage.
- Purchase/refund and entitlement handling is robust.

## US-MON-005 — See the Fair Play Promise

*Priority:* P0 before real-money purchases

As a player, I want a clear promise that purchases never improve race performance, so that I can trust the competition.

Acceptance criteria:
- Promise visible from store and accessible from settings.
- All vehicles use identical performance parameters and gameplay hitboxes.
- Paid items do not change ranked access, attempts or result calculation.
- New monetised features are checked against the promise.
- Cosmetics that reduce readability are rejected.

Suggested public wording:

> *No pay to win. Ever.* Every car competes with the same performance and the same rules. Purchases can change how your car looks, but never how fast it goes, how it handles, or how your time is ranked. Daily challenges, practice tracks and fair competition remain open to everyone.

---

# Epic 10 — Advertising

## US-ADS-001 — Apply conservative interstitial frequency

*Priority:* P2 — only after core retention is measured

As a free player, I want advertisements to be limited and predictable, so that they do not interrupt the racing experience excessively.

Initial experiment settings:
- First three completed races are ad-free for new players.
- Then consider one interstitial every five completed races.
- Minimum five-minute gap.
- Maximum two forced interstitials per session initially.
- Never during a race, countdown, restart, result review, ghost comparison or challenge flow.
- No ad simply because a player lost or retried.
- If an ad fails to load, continue immediately.

Acceptance criteria:
- Ad-Free owners never see forced interstitials.
- Frequency caps are enforced.
- Ad failure does not block play.
- Ad impressions and retention impact are measured.
- Frequency is reduced if returning-player behaviour worsens.

## US-ADS-002 — Defer rewarded ads

*Priority:* P3

As a player, I may choose to watch an optional ad for a modest cosmetic currency reward, so that I can decide whether the reward is worth my time.

Acceptance criteria:
- Not required for MVP.
- Entirely optional.
- No track, retry or competitive access is gated behind it.
- Reward is clearly stated before viewing.

---

# Epic 11 — Notifications

## US-NOT-001 — Choose notification preferences

*Priority:* P2

As a player, I want to choose which notifications I receive, so that reminders remain useful.

Acceptance criteria:
- Separate toggles for daily tracks, friend challenges and events.
- Quiet hours.
- Easy opt-out.
- No notification permission prompt on first launch.
- Preferences are respected across supported clients where account-linked.

## US-NOT-002 — Receive daily track notification

*Priority:* P2

As a player who opted in, I want to know when a new daily track is available, so that I can choose to play.

Acceptance criteria:
- Notification is sent only to opted-in players.
- Link opens the correct daily challenge.
- No repeated reminders that create pressure.
- Respect quiet hours and frequency limits.
- Browser and native support limitations are handled honestly.

## US-NOT-003 — Receive friend challenge notification

*Priority:* P2

As a player, I want to know when a friend challenges me, so that I can respond when convenient.

Acceptance criteria:
- Only valid challenges trigger notifications.
- Notification deep-links to the challenge.
- User can disable this category.
- No sensitive information is exposed on lock screens beyond the player's chosen settings.

---

# Epic 12 — Creator tools and community tracks

## US-CRT-001 — Build and privately test a track

*Priority:* P3

As a player, I want to build a track from approved pieces and test it privately, so that I can create a fun route before sharing it.

Acceptance criteria:
- Constrained editor with supported pieces.
- Save drafts and test privately.
- Validate basic geometry and route completion.
- Track definitions are versioned.
- Preview before submission.

## US-CRT-002 — Submit a track for review

*Priority:* P3

As a creator, I want to submit a finished track for review, so that it can be considered for the community catalogue.

Acceptance criteria:
- Submissions enter a review queue.
- Track validation runs before publication.
- Moderators can approve, reject, request changes or unpublish.
- Creator attribution and community rules are displayed.
- Reports and moderation actions are auditable.

## US-CRT-003 — Report a community track

*Priority:* P3

As a player, I want to report an inappropriate or broken community track, so that the catalogue remains safe and playable.

Acceptance criteria:
- Report reason can be selected.
- Reports enter a review queue.
- Repeat abuse can be handled.
- Moderators can unpublish content.
- Reporting does not automatically imply guilt or automatic deletion.

---

# 4. Suggested MVP release gates

Do not release the MVP simply because every ticket is marked complete. Use observable quality gates.

## Gate A — Core game
- A new player can understand the control and complete a race.
- Retry is quick and reliable.
- HUD is readable on target screen sizes.
- No major race-state or save bugs.
- Performance is acceptable on representative mobile devices.

## Gate B — Competitive loop
- Daily challenge identity and rules are consistent.
- Personal best and ghost work.
- Online leaderboard results are validated.
- Anonymous/local and registered/online records are clearly distinguished.

## Gate C — Learning
- Analytics can measure first play, races, retries, personal bests and returns.
- External testers can be recruited and observed.
- The team can distinguish same-session retries from next-day retention.

## Gate D — Public launch readiness
- Privacy and data handling are documented.
- Account and recovery flows are tested.
- Basic abuse and leaderboard protections exist.
- Operational cost and limits are monitored.
- Support/contact route exists.

---

# 5. Initial validation plan

## Test 1 — Core mechanic
Recruit 10–20 people who are not involved in development. Give minimal instructions and observe:
- Do they understand the control?
- Do they complete a race?
- Do they retry without prompting?
- What frustrates them?
- Can they explain why they would play again?

## Test 2 — Daily return
Give testers access over a week.
- Do they return without a personal reminder?
- Do they play the new daily track?
- Do they improve their time?
- Do they compare ghosts?
- What reason do they give for returning or not returning?

## Test 3 — Social sharing
Offer a simple result/challenge link.
- Do players share it?
- Do recipients open it?
- Do recipients start a race?
- Does the sender return to see whether a friend beat the time?

## Test 4 — Economy
Start with earnable Flux and a small cosmetic selection.
- Do players understand how Flux is earned?
- Do rewards feel meaningful?
- Do players care about the cosmetics?
- Is progression too slow, too fast or irrelevant?

Do not introduce paid Flux packs until the free earning rate and cosmetic demand are understood.

---

# 6. Explicitly out of scope for the first MVP

- Real-time multiplayer.
- Chat and full social network.
- Community track editor.
- Complex creator marketplace.
- Battle pass.
- Subscriptions.
- Multiple currencies.
- Paid performance upgrades.
- Paid extra attempts or leaderboard boosts.
- Large cosmetic catalogue.
- Titles, badges and profile frames.
- Native app distribution before PWA validation.
- Aggressive ad frequency.
- Paid Flux packs before economy validation.

---

# 7. Board-level recommendation

Prioritise a focused validation MVP:
1. Polish one-button driving and reduce HUD clutter.
2. Daily challenge, quick retry, personal best and ghost.
3. Basic daily leaderboard with server-side validation.
4. Anonymous play plus optional account linking.
5. Lightweight result sharing.
6. Basic analytics for retention and repeat behaviour.

Keep the smallest possible social experiment in scope. Do not build friend lists, chat or a full social platform.

Defer real-money monetisation until the game demonstrates repeat use. The €2.99 lifetime Ad-Free offer and €4.99–€5.99 Founder's Edition remain hypotheses to test later.

## The next scope decision

Should online ghost competition and a global daily leaderboard be part of the first MVP, or should the first release validate the single-player experience alone?

Recommended position: include the simplest credible version of both. The ghost bridges satisfying single-player racing and the social competition that could distinguish Neon Lap.

---

# 8. Product success measures

The initial long-term milestone is approximately 100 daily active users who genuinely return. Treat this as an internal milestone, not a market benchmark.

Track:
- DAU and 7-day active users.
- D1, D7 and D30 retention.
- First-race completion.
- Races per active player.
- Retry rate.
- Daily challenge participation.
- Personal-best improvements.
- Ghost races.
- Challenge links created/opened.
- Friend rematches.
- Purchase conversion and net revenue when monetisation is introduced.
- Ad impressions per DAU and ad-related churn.
- Net revenue minus operating costs.

A small group of players who return and enjoy the game is more valuable at this stage than a large number of one-time downloads.

---

# Epic 13 — Legal, privacy & consent readiness

## US-LEGAL-001 — Clear legal documents (P0, MVP)

*Priority:* P0 before public promotion/store launch

As a player, I want clear privacy, cookie and terms information, so that I understand how Neon Lap works and what data is used.

Acceptance criteria:
- Privacy Policy, Cookie Policy and Terms of Use are published and linked from landing, play menu and settings.
- Documents are available in the languages offered by the game (EN/NL/DE).
- Privacy Policy names the controller/contact (van Houten Solutions, email), explains guest vs signed-in data, server-side data, legal bases (GDPR/AVG), retention, rights, deletion path, 13+ notice, and third-party processors/providers (Cloudflare, Google sign-in, Discord sign-in/community).
- Cookie Policy lists actual cookies/local/session/cache storage used by the current MVP and states no ads/analytics/tracking cookies are used.
- Terms include fair play, virtual items/no-real-money-value, availability/MVP status, liability limits, Dutch law, and contact.

## US-LEGAL-002 — Consent/CMP before ads or analytics (P1)

*Priority:* P1 before ads/analytics go live

As a player in the EEA/UK (and other regions where required), I want to control non-essential cookies/trackers before they are used, so that my privacy choices are respected.

Acceptance criteria:
- No non-essential cookies/scripts/SDKs load before consent where required.
- Cookie banner/CMP shows equally prominent Accept and Reject actions, plus granular choices.
- Cookie Policy and Privacy Policy are linked from the banner.
- A "Cookie preferences" entry point lets users change/withdraw consent later.
- Consent choices are logged (timestamp, choices, policy/version) for evidence.
- Vendor list is limited to vendors actually used.
- Web ads use a Google-certified CMP when required (AdSense/Ad Manager/EEA-UK). AdMob/store uses Google UMP where required.
- Dev/test mode may disable ads but does not bypass production consent rules.

## US-LEGAL-003 — Store/paid-feature legal readiness (P2)

*Priority:* P2 before store launch or paid features

As a player, I want clear purchase, refund and privacy information before buying or using store-distributed versions, so that I can make an informed decision.

Acceptance criteria:
- Terms cover pricing, refunds/cancellation, EU right of withdrawal/digital-content rules, subscriptions/IAP terms as applicable.
- Privacy/Cookie policies are updated for ad vendors, identifiers, analytics/crash vendors and purchase processing before those features go live.
- US state-specific disclosures are added only when selling to US consumers / where required.
- Store builds provide an in-app account deletion path where required (Apple).
- Store metadata includes privacy/support/terms links.
- No "Do Not Sell/Share" dark patterns; user choices are respected.


---

# Epic 14 - Brand and launch presence

## US-BRAND-001 - One logo, everywhere

*Priority:* P1 - before public promotion/store launch

As a player or visitor, I want to recognise Neon Lap instantly wherever I find it, so that I trust it is the same game and community.

Acceptance criteria:
- One master logo is created (SVG source plus PNG exports) with light/dark and monochrome variants; source files are kept in the repo (e.g. `web/brand/`) and documented.
- Web/PWA uses it consistently: header brand mark, favicon, `icon-192.png`, `icon-512.png`, maskable icon, Apple touch icon, `manifest.webmanifest` icons and theme colors.
- Social preview uses the logo: Open Graph/Twitter card image with logo and tagline.
- Discord uses it: server icon, invite embed/banner where used, and the community CTA stays consistent.
- Google surfaces use it: OAuth consent screen branding (name + logo) and the AdSense site icon/favicon match.
- GitHub/other profiles use the same avatar and social preview.
- Store listings (later, ties into H2) reuse the same assets: Play Store/App Store icon, feature graphic and screenshots.
- No outdated logo remains in deployed pages, manifest, shared images or profile avatars.
- Assets are original/licensed, optimized (SVG where possible) and have an obvious file naming scheme.


---

# Epic 15 - Retention and daily return

## US-RET-001 - A clear reason to come back tomorrow

*Priority:* P1 - before public promotion

As a returning player, I want a visible next goal and a reason to play again tomorrow, so that Neon Lap becomes part of my daily routine instead of a one-off try.

Acceptance criteria:
- The play menu shows today's track, the UTC reset countdown, my current day streak and the next streak milestone.
- The results screen teases what is next ("new track tomorrow", "streak continues tomorrow", next mission/achievement progress) without blocking the result or share flow.
- A missed day is handled kindly: the streak can freeze/repair once (clearly explained) or restarts with a clear message; no dark-pattern guilt screens.
- Daily missions (US-ECO-009) and achievements (US-ECO-010) provide short- and long-term goals, and the menu shows how many rewards are claimable.
- Optional daily reminder notification is offered only after real engagement, can be turned off in one tap, and respects the OS permission choice (US-NOT-001/US-NOT-002).
- A weekly recap (best time, races, streak, achievements) is available from the profile.
- Comeback after a break shows a friendly "what changed" summary (new tracks, cosmetics) instead of a penalty.
- Retention events are measured (day 1/7/30 return, streak length) without creepy tracking and respect consent rules (US-ANA-002, US-LEGAL-002).
- Everything works offline-first for guests; signing in is optional and never required to keep playing daily.
