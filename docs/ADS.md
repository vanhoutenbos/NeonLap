# Ads (web + store)

Interstitials only for now. Web uses **Google H5 Games Ads** (AdSense);
the store build will use **AdMob interstitial** later. Both share the same
frequency rules and consent gate.

## Decisions

| Topic | Decision |
| --- | --- |
| Web provider | H5 Games Ads (`adsbygoogle.js` + `adConfig` / `adBreak`) |
| Store provider (later) | AdMob interstitial via Capacitor plugin |
| Consent (web) | Google Privacy & Messaging (Funding Choices), certified CMP |
| Consent (store, later) | Google UMP (User Messaging Platform) |
| Format | Interstitial only (no rewarded) |
| Placement | When leaving the results screen (retry / next / menu) |
| Scope | Daily track only, all players; never practice mode |
| First ad | After **7** completed daily races (lifetime, per device) |
| After first ad | First completed race of each UTC day, otherwise every **5** completed races |
| Counter interaction | A first-of-day ad counts as one of the 5 (counter resets after every shown ad) |
| Minimum gap | 30 s between ads |

Rules never interrupt a run: no ad mid-race, during countdown, or on the
PB/reward moment itself.

## Configuration

`web/ads-config.js` reads `window.NEONLAP_ADS_CONFIG`. Ads are **disabled by
default**; set the object in a small inline script (or a local file that is not
committed) before `app.js` loads:

```html
<script>
  window.NEONLAP_ADS_CONFIG = {
    enabled: true,
    provider: "h5",              // "h5" | "admob" | "stub"
    testMode: true,              // start with true, flip when going live
    clientId: "ca-pub-XXXXXXXXXXXXXXXX", // AdSense publisher id
    admobInterstitialId: "",     // AdMob unit id for the store build (later)
    unlockAfter: 7,
    everyN: 5,
    minGapSeconds: 30
  };
</script>
```

While `enabled` is false (or no client id is set) the stub provider is used and
nothing is requested from Google.

## Web setup (H5 Games Ads / AdSense)

1. Create/use an **AdSense** account and add the site (`neonlap.app` /
   `play.neonlap.app`).
2. Enable **H5 Games Ads** for the site and copy the publisher id
   (`ca-pub-…`).
3. In AdSense, configure **Privacy & Messaging** (consent message for EEA/UK).
   Google requires a certified CMP before serving ads to EEA users.
4. Put the id into `NEONLAP_ADS_CONFIG.clientId`, keep `testMode: true` first.
5. `web/ads.js` injects the ads tag lazily (`ensureH5Script`) only when an ad is
   actually about to be requested, then calls
   `adConfig({ preloadAdBreaks: "on", sound: "on" })`.
6. Test on a phone; then set `testMode: false` and monitor AdSense.

H5 interstitial call used by the adapter:

```js
adBreak({
  type: "next",
  name: "results-exit",
  beforeAd: function () { /* pause audio if needed */ },
  afterAd: function () { /* resume audio */ },
  adBreakDone: function (info) { /* always continue navigation */ }
});
```

`adBreakDone` is the only place navigation continues; a failed or unfilled ad
must never block play.

## Consent flow

- `web/consent.js` wraps `googlefc` (Google Privacy & Messaging).
- It pushes `{ CONSENT_DATA_READY }` into `googlefc.callbackQueue` and reads
  `googlefc.getConsentStatus()`.
- Ads are **fail-closed**: only `CONSENT_STATUS_CONSENTED` or
  `CONSENT_STATUS_NON_EU` allow requests. `UNKNOWN`, `NOT_CONSENTED`, missing
  CMP or a timeout all mean "no ad".
- Settings → **Cookie preferences** calls
  `googlefc.showRevocationMessage()` so users can change/withdraw consent.
- The game itself always works without consent; only ads are gated.

## Repo architecture

| File | Role |
| --- | --- |
| `web/ads-config.js` | Defaults + `window.NEONLAP_ADS_CONFIG` merge |
| `web/ads-rules.js` | Frequency rules + device state (`neonlap_ad_state_v1`) |
| `web/consent.js` | Google Privacy & Messaging wrapper (fail-closed) |
| `web/ads.js` | Provider adapters: `h5`, `admob`, `stub` |
| `web/ads-gate.js` | Glue: config + rules + consent + provider, timeout, `markShown` |
| `web/app.js` | Records completed daily races, shows the ad on results exit, cookie preferences button |
| `web/game.js` | Adds `kind: "daily" | "practice"` to `neonlap:race-finished` |

Script order in `web/index.html`: `ads-config.js`, `ads-rules.js`,
`consent.js`, `ads.js`, `ads-gate.js` before `game.js`/`app.js`.

Device state (`localStorage` key `neonlap_ad_state_v1`):

```json
{ "completed": 0, "shown": 0, "firstShown": false, "lastShownDay": null, "lastShownAt": 0, "sinceShown": 0 }
```

## Store build (AdMob, later)

1. Add the Capacitor AdMob plugin and the AdMob app + interstitial unit ids.
2. Set `provider: "admob"` and `admobInterstitialId` in the config for the
   store build.
3. Use Google's **UMP** consent flow before requesting ads (same fail-closed
   rule).
4. Reuse `ads-rules.js` unchanged.

## Tests

```bash
node web/ads-rules.test.js
node web/consent.test.js
node --check web/ads.js
node --check web/ads-gate.js
```

Release checklist: bump `CACHE_VERSION` in `web/sw.js` and the `?v=` tags in
`web/index.html` whenever these files change.

## QA checklist

- [ ] No ad request before consent (EEA); consent message can be reopened.
- [ ] No ad before 7 completed daily races.
- [ ] First ad at 7; first-of-day afterwards; every 5 otherwise.
- [ ] Practice races never count and never show ads.
- [ ] No ad during a run, countdown, or on the results/PB screen itself.
- [ ] Ad failure/timeout/offline never blocks navigation or gameplay.
- [ ] Counters persist across reloads and reset on a new UTC day (first-of-day).
- [ ] `enabled:false` / `testMode:true` in dev; real ids only in production.
- [ ] Ads do not break local saves or leaderboard submission.

## Legal follow-ups

Before real ads go live, update the privacy and cookie policies (EN/NL/DE) with
the ad vendor(s), the identifiers/cookies used, purposes, legal basis
(consent), retention, and how to withdraw consent. Review the US/CA
disclosures (no sale/share where applicable) and keep the "no ads" wording in
sync with reality.
