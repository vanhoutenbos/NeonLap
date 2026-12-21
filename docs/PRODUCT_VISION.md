# Neon Lap — Product Vision

*Document status:* Product direction and operating principles  
*Last updated:* 18 December 2026

---

## 1. Product vision

Neon Lap is a casual, one-button, neon arcade racing game built around short time trials, personal improvement and friendly asynchronous competition.

The ambition is to create a game people casually open every day, play for a few minutes, chase a better time, challenge a friend and return because the racing is fun.

Inspirations include:
- *Trackmania:* time-trial mastery, repeat attempts, ghosts and daily competition.
- *Pico and LapChase:* useful references for approachable, focused arcade racing experiences.

These are inspirations, not evidence that Neon Lap will achieve comparable retention or scale.

### Product north star

> Neon Lap is a small, fair, daily arcade racing game where anyone can jump in, chase a better time, challenge a friend and come back tomorrow because the game is fun — not because it pressures them to.

## 2. Current state

### Known facts
- A playable browser proof of concept exists.
- The core driving mechanic has been playtested by a small number of people.
- Some testers repeatedly retried races, which is an encouraging qualitative signal.
- The interface currently contains too much information.
- There is not yet a strong reason or trigger to return on another day.
- Cosmetics can be bought with earned in-game currency, but a real-money currency store is not implemented.
- The developer is working solo, using AI tools alongside their technical knowledge, with roughly a couple of hours available most days.
- The developer is willing to tolerate approximately €10–€50 monthly operating loss while validating the product.
- The preferred initial hosting approach is a Cloudflare free-tier setup where practical; a domain is expected to cost around €1/month.

### Not yet proven
- Whether players return the next day or week.
- Whether players invite friends.
- Whether global leaderboards create meaningful motivation.
- Whether players will pay for cosmetics or ad-free play.
- Whether the free infrastructure tier will remain sufficient as usage grows.

Do not confuse repeated retries in one session with retention across multiple days.

## 3. Product principles

1. *Fun before monetisation.* The driving experience must be satisfying before ads or purchases are introduced.
2. *Play without an account. Connect to compete.* Anonymous play is supported; shared online competition requires an account.
3. *No pay to win. Ever.* Purchases never improve speed, handling, braking, grip, attempts, leaderboard position or competitive access.
4. *Short sessions, meaningful mastery.* A player should be able to enjoy a few races without a long commitment.
5. *Friendly competition, not pressure.* Avoid streak loss, energy systems, punitive timers and manipulative notifications.
6. *One game, multiple access routes.* Build a PWA-first product that can later be packaged or adapted for native Android and iOS distribution.
7. *Build only what the current audience needs.* Avoid infrastructure and feature complexity designed for hypothetical scale.

## 4. Platform strategy

### Browser-first PWA

The game should be playable in a browser on:
- Mobile phones
- Tablets
- Desktop computers

Players should be able to try the game without installing an app. The PWA should support installation to the home screen where the platform allows it.

### Native distribution later

If the PWA demonstrates retention and demand, consider Android and iOS distribution using the same core game code and shared backend.

“One codebase” does not remove all platform-specific work. Store payments, push notifications, platform policies, permissions and device integration may still require separate implementation and testing.

### Architecture principles
- Keep game rules, physics, track definitions and scoring independent of browser-only APIs.
- Use one authoritative backend for accounts, cloud progression, tracks and leaderboards.
- Version track definitions and rulesets.
- Treat browser and native clients as clients of the same product, not separate games.
- Do not build native apps before the PWA has demonstrated meaningful repeat use.

## 5. Game modes

### 5.1 Daily Challenge

The daily challenge is the shared event and conversation starter.

Proposed behaviour:
- One common track and fixed rules for the day.
- Unlimited attempts.
- A daily leaderboard for registered players.
- Personal best and ghost comparison.
- A modest first-completion reward, rather than rewards for grinding attempts.
- Clear display of the challenge identity and reset time.
- The challenge remains available throughout its full daily window.

The daily challenge should create a shared moment without making players feel punished for missing a day.

### 5.2 Practice / Time Attack

A later but important mode: a catalogue of permanent or rotating tracks that players can replay whenever they want.

Potential features:
- Personal-best records.
- Optional ghost comparisons.
- Difficulty labels.
- Optional time targets and clean-run goals.
- No energy, ticket or retry limits.
- Records separated from daily challenge rankings where appropriate.

Start with a small curated catalogue. Do not fragment a small player base across too many modes and leaderboards.

### 5.3 Seasonal and event tracks

Potential themes include:
- Winter and Santa-sleigh-inspired tracks.
- Halloween night courses.
- Summer or festival tracks.

Use original or properly licensed artwork, music, names and assets. Event tracks should have clear availability dates. Consider bringing popular tracks back in later years so that missing an event does not permanently remove access to core gameplay.

## 6. Social competition and retention

The desired social loop is asynchronous. Friends do not need to be online simultaneously.

### Core loop

1. Open today's track.
2. Race and retry.
3. Compare personal best, delta and ghosts.
4. Earn modest progress toward a cosmetic.
5. Share a result or challenge a friend.
6. Return when a new track or friend result gives a reason to play.

### High-value social features
- *Challenge a friend:* share a link to the same track with a target time.
- *Friend ghost:* race against a friend's recorded run.
- *Daily result card:* compact shareable result with track/day and time.
- *Rematch:* an optional invitation when a friend beats a time.
- *Small group challenge:* later, let a group compare results on a track over a weekend.

Do not begin with chat, real-time multiplayer, elaborate groups or a full social network.

### Notifications

Notifications should be opt-in and useful, not a daily nagging mechanism.

Potential categories:
- Daily track is live.
- Friend challenge received.
- Seasonal event begins.
- Optional personal-best notification.

Requirements:
- Separate preferences for daily tracks, friend challenges and events.
- Quiet hours and frequency limits.
- Easy opt-out.
- Deep links to the relevant track or challenge.
- No permission prompt on first launch. Ask after the player has experienced the game.
- Avoid duplicate notifications when a player uses multiple clients.

Browser push support varies by platform. On iOS/iPadOS, web push has specific Home Screen web-app requirements. Native push is a separate integration. Do not promise push notifications in every browser context.

## 7. Player identity and accounts

### Principle

*Play without an account. Connect to compete.*

Anonymous play should be fully supported. Anonymous records and progress are local to that device and are not submitted to shared leaderboards.

| Capability | Anonymous | Registered |
|---|---|---|
| Play available tracks | Yes | Yes |
| Personal bests | Local device | Cloud saved |
| Daily and practice races | Yes | Yes |
| Shared leaderboard submissions | No | Yes |
| Friend challenges | No | Yes |
| Cloud-saved currency and cosmetics | No | Yes |
| Cross-device sync | No | Yes |

### Registration moments
- After a few races: explain cloud backup and cross-device progress.
- When opening a leaderboard: explain that an account is needed to submit a score.
- When challenging a friend: offer account creation.
- When changing devices: explain that anonymous progress is local only.

Never block the first race with registration.

### Account linking
When an anonymous player registers, provide a way to transfer or link local progress to the new account. Do not make players lose their progress simply because they choose to register.

### Leaderboard integrity
A local personal best and a verified online result are different things. Online results must be validated server-side. Do not trust a client-submitted time alone.

At minimum, validate:
- Track ID and version.
- Ruleset/physics version.
- Timing plausibility.
- Run data and completion state.
- Duplicate or malformed submissions.

More advanced anti-cheat can be added as the audience and threat level justify it.

## 8. Currency and economy

### Currency name: Flux

Use *Flux* as the preferred name for the single in-game currency. It fits the neon/energy identity and is short enough for HUD and store use.

Example UI:
- +25 FLUX
- Your Flux
- Unlock for 450 Flux

Flux should be one currency that can be earned through play and may later be purchased. Do not introduce multiple currencies without a clear product need.

### Economy principles
- Normal play should make visible progress toward some desirable cosmetics.
- Rewards should encourage play without requiring grinding.
- Paid Flux can speed up cosmetic collection only.
- Flux must never buy race performance, extra ranked attempts, leaderboard boosts or competitive access.
- Avoid paid random loot boxes.

### Earn methods to consider
- First completion of the daily challenge.
- First completion of a practice track or milestone.
- Occasional event participation.
- Carefully tuned mastery milestones.

Avoid rewarding every retry in a way that encourages meaningless grinding or exploits.

## 9. Store and cosmetics

The store should reflect what is visible in the current top-down car art.

### Suitable initial categories
- Car body/silhouette variants, using the same gameplay hitbox.
- Paint, gradients and colour combinations.
- Decals, racing numbers and fictional markings.
- Energy/light trails.
- Subtle particle effects.
- Brake, corner-exit or finish effects, provided they do not obscure gameplay.

### Defer
- Wheels and rims: the current car model does not visibly expose tires/wheels.
- Titles, badges and profile frames: revisit when player profiles and social identity are established.

### Later categories
- Game audio cosmetics (music tracks, UI/ambient sound themes): game-level audio only, not vehicle-bound engine sounds or vehicle visuals/performance. Store items must offer an in-store preview sample before purchase and use original or properly licensed audio (see `US-ECO-007` and `US-ECO-008` in `USER_STORIES.md`).

Cosmetics must not reduce track readability, obscure other racers or create a gameplay advantage.

## 10. Custom vehicle designer

The current direction:
- Designing a custom vehicle appearance is free.
- Private testing is free.
- Using a custom design in official races requires an unlock/purchase.

This has a perception risk: players may feel they are being charged for something they created. Reduce that risk:
- Explain the rule and price before design work begins.
- Allow saving drafts and private test drives.
- Show the exact unlock price up front.
- Preview the design at normal gameplay scale.
- Keep a meaningful free set of official-race cosmetics.

Possible models to test:
1. One-time Creator License for official use of custom designs.
2. Paid unlock per design.
3. One free official custom design, with paid additional slots.

Do not settle this until user testing shows whether the designer is valuable and how much friction the unlock creates.

## 11. Monetisation

Monetisation is intended to help cover hosting, domain and some development time. It should not be the reason the game exists.

### 11.1 Permanent Ad-Free

Suggested initial test price: *€2.99 one-time, lifetime*.

- Non-subscription.
- Removes all forced interstitial ads permanently.
- Purchase entitlement should restore across devices/platforms where technically and commercially supported.
- Explain exactly which ad formats are removed.
- Do not make the free experience unpleasant to push this purchase.

€2.99 is a hypothesis, not a proven optimal price. Net proceeds depend on taxes, payment processing, store commissions, refunds and platform distribution.

### 11.2 Founder's Edition

Suggested initial test range: *€4.99–€5.99 one-time*.

Potential contents:
- One exclusive founder-themed car appearance or paint treatment.
- One matching trail or small visual effect.
- A modest Flux bonus.
- A founder thank-you in the game.

Keep it separate from Ad-Free. A player should not have to buy one to get the other. Avoid promising permanent influence over development or exclusive gameplay access.

If the edition is limited to a launch period, communicate the real end date. Do not use fake scarcity.

### 11.3 Cosmetic purchases and Flux packs

Defer real-money Flux packs until:
- Players return regularly.
- The earning rate and cosmetic prices are understood.
- There is evidence that players want more cosmetics.
- Payment handling, refunds and entitlements can be supported reliably.

A direct cosmetic purchase may be easier to understand than adding a paid currency too early.

### 11.4 Advertising

The earlier idea of an ad after the first race and then every three or four runs may be too aggressive for a quick-retry arcade game.

Conservative starting experiment:
- First three completed races are ad-free for new players.
- Thereafter, consider one interstitial after every five completed races.
- Minimum five-minute gap between forced interstitials.
- Maximum two forced interstitials per session initially.
- Never show ads during a race, countdown, restart, result review, ghost comparison or challenge flow.
- Do not show an ad simply because the player lost or retried.
- Ad-Free owners never see forced interstitials.
- If an ad fails to load, continue immediately.

These are test settings, not established industry-optimal values. Measure D1/D7 retention, session length, races per session, ad revenue per player and Ad-Free conversion together. If revenue rises while returning players fall, reduce ads.

Do not add rewarded ads at launch. If considered later, they must be optional and must not be required for tracks, retries or competition.

## 12. Limited-time cosmetics and events

Seasonal cosmetics can create shared moments and reasons to check the game.

Principles:
- Clear availability window.
- Fixed and visible price.
- No paid random outcomes.
- No fake countdowns or misleading scarcity.
- Consider seasonal returns.
- Cosmetic only.
- Original or properly licensed theme assets.
- Keep production modest enough for a solo developer.

## 13. Community track creation — later phase

Player-created tracks could become a meaningful source of variety, but this is not an MVP feature.

Suggested progression:
1. Internal track authoring tools.
2. Curated official tracks.
3. Constrained in-game editor using approved pieces.
4. Private testing and validation.
5. Moderated submissions.
6. Featured community tracks.
7. Later creator profiles and seasonal creator events.

Validation should check route completion, supported boundaries, impossible geometry and consistency under the official physics. Track definitions and rulesets must be versioned. Records from an old track version must not silently compete with records from a changed version.

Moderation requirements include reporting, review, unpublishing, content rules and safeguards against offensive or copyrighted submissions.

## 14. Success target and metrics

The first stated audience milestone is approximately *100 daily active users* who genuinely return. This is an internal milestone, not a market forecast or proof of profitability.

Measure:
- DAU and 7-day active users.
- D1, D7 and D30 retention.
- First-race completion.
- Races per active player.
- Retry rate.
- Daily challenge participation.
- Personal-best improvements.
- Ghost races.
- Challenge links created and opened.
- Friend rematches.
- Purchase conversion and net revenue.
- Ad impressions per DAU and ad-related churn.
- Net revenue minus monthly costs.

Do not treat downloads, session length or total attempts as success in isolation. A player who enjoys three races and returns tomorrow may be more valuable than someone who plays fifty frustrated attempts once.

## 15. Operating constraints and financial discipline

Current constraints:
- Solo developer.
- Roughly a couple of hours most days.
- AI-assisted development plus existing technical knowledge.
- Acceptable early operating loss: approximately €10–€50/month.
- Preference for Cloudflare free-tier services where practical.
- Domain cost estimated around €1/month.

Do not assume the free tier will cover all future usage. Check actual limits and costs for database operations, storage, bandwidth, analytics, email, push, payment integrations and abuse protection. Keep an eye on costs and set alerts where possible.

Do not build a distributed architecture for 100 users. Start simple and measure actual usage.

## 16. Rollout priorities

### Phase 1 — Prove the core loop
- One-button driving and braking feel.
- Clean, minimal HUD.
- Daily track with unlimited retries.
- Personal best and delta.
- Ghost racing.
- Basic daily leaderboard.
- Anonymous and registered player flows.
- Basic analytics.
- Lightweight result sharing if feasible.

### Phase 2 — Give players reasons to care
- A small permanent practice catalogue.
- Flux earned through play.
- A small cosmetic store.
- Friend challenge links and friend ghosts.
- Public Fair Play Promise.

### Phase 3 — Modest funding
- Conservative interstitial experiment.
- €2.99 lifetime Ad-Free.
- Founder's Edition at €4.99–€5.99.
- Reliable purchase restoration and entitlements.
- One small seasonal cosmetic drop.

### Phase 4 — Expand the world
- More practice tracks and seasonal events.
- Custom vehicle designer with transparent unlock model.
- Constrained track editor, validation and moderation.
- Community submissions and curated featured tracks.
- Titles, badges and profile frames when social profiles justify them.
- Native app distribution once PWA retention justifies it.

No battle pass for now. There is not enough content or a proven live-operations cadence.

---

# Appendix A — Decisions and open questions

## Decisions recorded
- PWA-first, with browser play on phone, tablet and PC.
- Native Android/iOS distribution may follow later, sharing the core game and backend.
- Anonymous play is allowed indefinitely.
- Anonymous records stay local and are not shared on global leaderboards.
- Accounts are encouraged, never forced for ordinary play.
- Accounts enable cloud progress, online leaderboard submissions and friend challenges.
- Daily challenge plus repeatable practice tracks.
- Asynchronous social competition is central to the longer-term vision.
- Flux is the preferred single currency name.
- No pay to win, ever.
- Ad-Free is a one-time lifetime purchase; €2.99 is the current price hypothesis.
- Founder's Edition is a possible first supporter bundle at €4.99–€5.99.
- Seasonal limited-time cosmetics are desired.
- Free custom design/private testing, paid official-race use, subject to model validation.
- No visible wheels means no wheel cosmetics at present.
- Titles, badges and frames are deferred.
- Community track creation is a later, moderated feature.
- No battle pass at this stage.
- Initial active-user milestone: approximately 100 DAU.

## Open questions
1. Should Flux initially be earn-only, with paid Flux packs deferred?
2. Should custom official-race use be unlocked by one Creator License, per design, or a free first design plus paid additional slots?
3. Should daily challenges reset at one global time (e.g. UTC) or use regional reset times?
4. Is the first social MVP a shareable challenge link, or are accounts and friend lists needed immediately?
5. What is the minimum viable server-side validation required to make leaderboard results credible?
6. Which Cloudflare services and limits will the actual architecture use?

## Public Fair Play Promise

> *No pay to win. Ever.* Every car competes with the same performance and the same rules. Purchases can change how your car looks, but never how fast it goes, how it handles, or how your time is ranked. Daily challenges, practice tracks and fair competition remain open to everyone.

This promise is a product constraint. Reject any future monetised feature that creates a competitive advantage.
