# Neon Lap — MVP Decisions / Open Questions

> **Note:** This is the earlier Sprint 1/MVP decision log. Where it conflicts with [`PRODUCT_VISION.md`](PRODUCT_VISION.md) or [`USER_STORIES.md`](USER_STORIES.md) — for example Flux vs “coins”, ad frequency, or custom-vehicle monetisation — the product vision/backlog is canonical; update this log when those items are formally re-decided.

Use this as the one-page decision log. Fill in choices before implementation cards move to `Ready`.

## Decisions to confirm

| # | Decision | Recommendation (KISS) | Status | Final |
|---|---|---|---|---|
| D1 | Auth providers (web MVP) | Google + Discord | DECIDED | Google + Discord. Unsupported providers remain hidden or show “coming soon.” |
| D2 | Auth providers (store/iOS) | Add Apple Sign-In (required when other social logins exist on iOS) | DECIDED / BLOCKED | Add Apple Sign-In for iOS and store builds. Apple Developer account setup is deferred until later. |
| D3 | Store packaging | Capacitor wrapper over existing `web/` (Android+iOS). Keep web/PWA for browser. | DECIDED | Use a Capacitor wrapper for Android+iOS and keep the same web/PWA codebase. |
| D4 | Web ads | Simple web ad placement after first race of day, then every N races (N=3 default) | DECIDED | Show a web ad after the first completed race of the UTC day, then every 3 completed races. |
| D5 | Store ads | AdMob in Capacitor build (interstitial first). No ads mid-run / no ads on PB/share moment. | DECIDED | Use AdMob interstitial ads only. Never show ads mid-run or on PB/share moments. |
| D6 | “Race a friend ghost” MVP meaning | Challenge-link ghost only (`?ghost=`). No in-app friends list/picker yet. | DECIDED | MVP uses challenge links with `?ghost=` and a recent-challenge ghost stored locally. No friend picker or friends leaderboard. |
| D7 | Leaderboard scope MVP | Worldwide verified only. Friends leaderboard later. | DECIDED | MVP has a worldwide verified-runs leaderboard only. |
| D8 | Track set | 6 normal + 3 wacky (use existing 9) OR pick 6+2. Must pass sim + phone feel check. | DECIDED / QA | Ship all existing 9 tracks: 6 normal + 3 wacky. The deterministic sim test passes 9/9; a phone feel check remains required. |
| D9 | Daily reset | 00:00:00–23:59:59 UTC (fixed). Show local countdown. | DECIDED | Daily reset is fixed at 00:00 UTC. The client shows a countdown in the local timezone. |
| D10 | Offline/guest behavior | Play offline/local-only. Login required to submit/save ranked score. | DECIDED | Guests may play offline and keep local PB/ghost data. Login is required to submit ranked verified scores. |
| D11 | Real money in v1 | None. Coins earned only. No coin packs, no no-ads purchase. | DECIDED | No real-money purchases in v1. Coins are earned through play only. |
| D12 | Custom car builder | Not in MVP. Preset cosmetics only. Paid/premium later if game succeeds. | DECIDED | MVP ships preset cars and preset cosmetics only; all physics remain identical. |
| D13 | Domain/name | Pick available name, buy cheap domain, reserve store/social handles. | OPEN / AVAILABILITY CHECK | Brand: Neon Lap. Desired domain: `neonlap.app`. Check domain, Play Store, App Store, and Discord/social handle availability before purchase/reservation. |
| D14 | Legal minimum | Privacy policy, Terms, ad disclosure/consent, account deletion/contact page, age notice (13+). | DECIDED / CONTENT CHECK | Publish before promotion: Privacy Policy, Terms, ad disclosure and consent, account deletion/request instructions, and a 13+ notice. Legal owner: van Houten Solutions. Support/privacy contact: laprace@vanhoutensolutions.nl. |
| D15 | Verification level v1 | Server re-sim inputs in Worker using `web/sim.js` (same deterministic core). | DECIDED | The Worker re-simulates input-only runs with `web/sim.js`, stores `verified_time_ms`, and rejects mismatched or implausible runs. |

## Notes / constraints

- Never pay-to-win. Cosmetics never affect physics/hitbox.
- Client never sends authoritative time; only inputs.
- Free/low-cost infra: Cloudflare Workers + D1 (+ Pages). R2 only if needed.
- Keep KISS/DRY/YAGNI. No big refactors before MVP value is proven.
- Mobile web/PWA is good for validation; store ads/IAP-grade packaging needs wrapper.

## Brain-dump items captured (for traceability)

- Google/Apple/Discord login; login required to save/share/leaderboard, but offline local play allowed. ✅
- Cloudflare free/low-cost backend + D1; account connected. ✅
- Select-a-friend ghost = cool feature (MVP scoped to challenge link; friend picker later). ✅
- Abuse detection basic but real; server re-sim shipped. ✅
- Custom vehicle paid/premium later; no free drawing that copies store cars. ✅
- Unlockable cosmetics later: trail colors/gradients/seasonal themes (Rocket League style). ✅
- Track lines should be static (not moving). ✅
- Coins earned or bought later; no real money in v1. ✅
- Ads after first race of day + every couple races; no-ads purchase later. ✅
- Two store types: in-game currency (MVP) and real-money (later). ✅
- Custom builder later if successful. ✅
- Validate/buy name + cheap domain. ✅
- Add “Join the community” Discord CTA. ✅
- Logo/marketing assets needed. ✅
- Legal covered before promotion. ✅
- Lap window 00:00–23:59 UTC; timezone/area leaderboards later. ✅
- MVP: no real money, only ads. ✅
- MVP: server re-sim, worldwide leaderboard, challenge-a-friend. ✅
- Track check: 6 + 2-3 wacky rotation. ✅
- Packaging chosen for ad desires (Capacitor recommended). ✅
