# Play Install Referrer — hoe het werkt op Android (MVP)

Doel: gebruiker klikt Play Store link → installeert Neon Lap → eerste opening opent direct `challenge` zonder twee tikken.

## Flow

1. **Share card / link** → URL: `https://neonlap.app/challenge/{id}`.
2. **Landing page** toont Play Store-knop met `referrer` parameter:
   `https://play.google.com/store/apps/details?id=com.neonlap.game&referrer=challenge_id%3D{id}%26utm_source%3Dshare`
3. **Play Store** geeft de `referrer` mee aan installer als `Broadcast` op `INSTALL_REFERRER` (Android API).
4. **App** ontvangt `INSTALL_REFERRER` via een native plugin of `BroadcastReceiver`.
5. **App** leest `challenge_id` en navigeert naar het challenge-scherm / de challenge-URL.

## Waarom geen Firebase Dynamic Links meer?

- FDL is afgesloten op 25 augustus 2025 (Google FAQ). Er is geen gratis alternatief in Firebase.
- De twee klusjes die FDL deed worden los opgelost:
  - **App → web**: Android App Links (`intent-filter` + `assetlinks.json`) doen dat zonder derde partij.
  - **Install-referrer**: Play Store geeft context via `referrer` (geen SDK nodig).
- Voor iOS (later): Universal Links + Apple Smart App Banner + (optie) Branch SDK voor deferred deep linking.

## Assetlinks

- Pad op domein: `https://neonlap.app/.well-known/assetlinks.json`
- Zorg ervoor dat DNS voor `.well-known` transparant is (Cloudflare Pages host automatisch statische bestanden).
- In `assetlinks.json`: `sha256_cert_fingerprints` = release- en debug-certificaten.
