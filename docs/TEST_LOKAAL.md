# Lokale test — "Neon Lap" MVP

## ⭐ 1. Webversie (HTML/PWA) — dit is nu de speelbare versie
```
cd F:\s\LapRace\web
python -m http.server 8777
# open http://localhost:8777/  (of http://<pc-ip>:8777/ op je telefoon)
node test-sim.js   # headless sim-tests (eindigbaar / deterministisch / eerlijk)
```
- Volledige loop: hold = gas, release = rem, PB-ghost na 1e finish, finish-scherm
- Zie `../web/README.md` voor details, store-route (PWA → TWA/Capacitor) en status

## 2. Tracks (14 JSON-bestanden)
```
F:\s\LapRace\tracks_output\
└── library\manifest.json, track_n1_seed70000.json ... track_n6_seed75548.json (+ wacky w1–w3)
```
- Elk JSON heeft `seed`, `generator_version`, `feel_label`, `accent_color`, `spline`, `corners`
- De webclient laadt ze als input; backend slaat op in D1 (nog niet aangemaakt, v2)

## 3. Backend (Cloudflare Workers)
```
cd F:\s\LapRace\backend\
# Nog nodig: wrangler login + D1 aanmaken (niet gedaan in build)
wrangler dev  # start lokale API (auth, leaderboard, run-upload)
```
- Endpoints: `/run-start`, `/run-upload`, `/leaderboard`, `/challenge/{id}`
- D1 + secrets ontbreken → alleen lokale stub werkt

## 4. Share card (SVG)
```
cd F:\s\LapRace\share\
node cards/gen-card.js  # maakt test-output.svg
```
- Open `cards/test-output.svg` in browser → neon share-card met ghost-lijnen
- Challenge URL: `neonlap.app/challenge/{id}` (lokale landing nog niet live)

## 5. Wat je test (1e run)
1. Open `http://localhost:8777/` (webversie, zie §1)
2. 1e run: geen ghosts (tegen niemand), PB-pill toont "—"
3. Na finish: tijd + PB opgeslagen; bij Opnieuw rijdt je PB-ghost mee, delta groen/rood
4. HUD: delta (groot), timer, REM-waarschuwing, dag-pill, PB-pill
5. Progress bar: eigen positie + ghost marker
6. Ad nog niet actief (pas na MVP)

## 6. Telefoon (later)
- Web/PWA: open op telefoon via `http://<pc-ip>:8777/`, of deploy naar Cloudflare Pages
- Store-wrapping (TWA voor Play, Capacitor voor App Store) staat in `../web/README.md`

## Blokkers voor nu
- Backend D1 + secrets (handmatig `wrangler` commando's) — nodig voor leaderboards/login
- Sommige gegenereerde tracks zijn nog oneerlijk te lang (11-06/11-07 ~5300u) of te makkelijk vol-gas (zie `node web/test-sim.js`)
