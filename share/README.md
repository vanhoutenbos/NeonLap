# Neon Lap — Share & Links

Deelbare uitnodigingen, share cards en challenge links. Geen paywalling (gold standard: friend codes + private leagues).

## Lijst

```
share/
├── README.md              // deze
├── renderer/card-renderer.js   // pure-JS SVG generator (browser/Node/WASM)
├── links/challenge-link.js     // URL constructie + Play Install Referrer
├── cards/fixture-challenge.json // demo data (SVG render citaat)
├── landing/index.html    // Cloudflare Pages landing page
├── landing/style.css
├── landing/app.js
└── android/AndroidManifest.xml-snippet.txt   // intent-filter
    assetlinks.json        // placeholder; vul met release SHA256 in
    install-referrer.md     // Play Install Referrer briefing
```

## Wat werkt (MVP)

- ✅ **Share card renderer** — `renderer/card-renderer.js` genereert een 1080x1920 SVG met neon-glow-stroken, animatie (`@keyframes drawLine`), dag badge, tijdstempel, headline "Beat X's 0:19.42" en CTA. Veelkritisch: geen AI-images, alleen string-building.
- ✅ **Challenge link** — `links/challenge-link.js` maakt `neonlap.app/challenge/{8chars}` aan en kan parse. 8-char base62 id.
- ✅ **Web landing page** — Cloudflare Pages (`neonlap.app/challenge/{id}`): opschrift, live SVG-preview van de share card, Play Store-knop. App Link vertoont het bij de app; bij offline → web landing.
- ✅ **Install referrer** — Play Install Referrer via query param `?referrer=challenge_id=..&utm_source=share`, zodat de nieuwe install automatisch de challenge meekrijgt (1én druk).
- ✅ **Asset Links** intent-filter klaargezet (placeholder).
- ✅ **Headless** — `card-renderer.js` is lineaire string-builder: Node script (`node share/cards/gen-card.js`) schrijft `share/cards/card-{id}.svg`. `renderFile` gebruiken via `require('./renderer/card-renderer.js')`.

## Webhost config (Cloudflare Pages)

Host: `neonlap.app` (of test domein). In Pages CLI:

```bash
npx @cloudflare/pages-cli deploy ./landing --project-name neonlap-share-landing
```

### Asset Links hostnaam

Blader in DNS op zoek naar `neonlap.app/assetlinks.json` (dev / wiltest mogelijk bestaat al op een andere host). Regel vast als Cloudflare-verwijzing naar **android/.well-known/assetlinks.json**. Gedaan na deployment.

- `_headers`: `alt-protocol=upgrade-insecure-requests` om https links vanuit http te forceren (als je de dev overstelt via http://localhost).
- Niet nodig: `_redirects` (geen static rewrites).

## API contract (Coordinate-needed)

**Backend agent**: stuur `GET /api/challenge/{challenge_id}` returns JSON:

```jsonc
{
  "challenge_id": "a3Xk91mP",
  "challenger_name": "Mia",          // display name (e.g. "SwiftFox12")
  "challenger": "Mia",
  "challenger_time_ms": 19420,       // ghost time
  "player_time_ms": 19240,          // your result (frontend null → synthetic preview fallback)
  "day": 142,
  "track_seed": "seed-day142-v2.1",
  "accent_color": "#00ffaa",
  "created_at": 1758860000,
  "scheme": "https",
  "domain": "neonlap.app"
}
```

- De renderer ontvangt JSON en creëert de card.
- Zodanig: frontend → backend `POST /api/challenge` met `{challenger_id, day, track_seed, challenger_display_name, time_ms}` → backend slaat en stuurt challenge_id → frontend bouwt url + roept renderer → Android share sheet voegt URL toe (+ SVG/PNG attachment als klant klaarstaat).

## Goede werkingstijden

1. Na run-result screen: eventueel toets 'Share' → widget (opties): 'Send link' (Android share sheet) en 'Generate card image'.
2. Stuur (`POST .../challenges`) → `challenge_id` → renderer (instant) → Android `Intent.ACTION_SEND_MULTIPLE` met file`.
3. On the fly: `card-renderer.js` afspelen in landing page zodat iedere een URL kan delen zonder de backend derving (via query params `?name=&time=&day=`).

## Blocker-lijst / gezochte agenten

| Blocker | Wat ik wil | Gezocht |
|---|---|---|
| Share-trigger vanaf het finishscherm | Webclient roept `links/challenge-link.js buildChallengeURL(...)` → renderer → share-intent; zie `../web/game.js`. | — |
| `AGENT` vraag 13 Launch plan "check Google Play testing rules fee" | Eerste store listing setup. | — |
| Devolucie partner: Branch / AppsFlyer / Adjust voor delayed deep linking (iOS) — bij iOS-piloot lager architectonisch dan desktop App Links | MVP kiest App Links + Play Referrer die alleen Android deelname. For iOS later. | — |
| Immense foutmelding: card generator verwijderde `buildGlowFilter`/filter id collision (multiple `glow-0`) | Huidige code genoeg veilig (UUID-ish via id+name). EventueelQA oppreview output. | — |

## Fasede fasen

- **Phase 1 (dit)**: HTML+SVG=blade/inline; PNG video/GIF lat er te hebben.
- **Phase 2 (later)**: cloudflare worker `GET /cards/{id}.png` headless render vanaf challenge JSON, video encoder for GIF attachment, Branch-like delayed for iOS.
