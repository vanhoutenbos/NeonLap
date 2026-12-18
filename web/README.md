# Neon Lap — webversie (HTML5 Canvas + PWA)

Speelbare versie van het spel, gebouwd op de bestaande tracks (`tracks/tracks_output/`)
en het bestaande backend-contract (`../backend/API_CONTRACT.md`).
De oude Godot-prototype is verwijderd; de engine-keuze en wisseltriggers staan
in [`../docs/ENGINE_CHOICE.md`](../docs/ENGINE_CHOICE.md).

## Spelen

```powershell
cd F:\s\LapRace\web
python -m http.server 8777
# open http://localhost:8777/
```

Niet via `file://` openen — de tracks worden via `fetch` geladen en de
service worker heeft http(s) nodig. Op je telefoon in het netwerk:
`python -m http.server 8777` bindt op alle interfaces; open
`http://<ip-van-je-pc>:8777/` in de telefoonbrowser.

Lokale pagina's praten standaard tegen `http://127.0.0.1:8787`. Zonder een
lokale Worker betekent dat: gastmodus, lokale oefentracks en geen run-upload —
vandaar dat sign-in lokaal niet werkt terwijl de gedeployte site dat wel doet.
Open `http://localhost:8777/?api=prod` om dezelfde backend als de deploy te
gebruiken (sign-in, servertrack en ranked runs); `?api=local` gaat terug.
Als de knop écht ontbreekt (niet alleen niet werkt), haal dan de service worker
weg (DevTools → Application → Unregister) of open een incognito-tab: de
game-shell wordt cache-first geladen, dus een oude build kan blijven hangen.

Besturing: **vasthouden = gas, loslaten = remmen** (muis, touch of spatiebalk).
Rem vóór scherpe bochten (het spel waarschuwt met "REM!"), want de auto stuurt
zelf maar heeft een begrensde zijdelingse grip: te snel een haarspeld in =
wijd door het grind tegen de muur.

Dag kiezen: `?day=2026-11-02` in de URL (de kalender koppelt de datum aan een
track-id), of de Yesterday/Today-knoppen in het startpaneel. Een specifieke
track openen kan met `?track=w2`.
Tracks staan in `web/tracks/` als **library**: 6 gewone tracks (`n1`–`n6`) die
om de beurt op een dag komen, en 3 **wacky tracks** (`w1`–`w3`) voor
Wacky Friday. `tracks/library.json` is de index (tracks + normal/wacky pools);
de kalender mapt datum → track-id, dus PB's/statistieken hangen aan de
track-id en blijven geldig als een track terugkomt. Nieuwe tracks bouwen met
`python tracks/build_library.py` (kwaliteitsgate: lengte, langste vlakke stuk,
geen vouw/kruising) en daarna `node web/tools/gen-dev-ghosts.js`.
Testen: knop **🧪 Test tracks** op het startscherm opent een paneel met alle
tracks + meetwaarden (lengte, langste voluite stuk, scherpste vouw, dev-tijd);
tik = direct rijden.

## Wat werkt

- Complete run-loop: startscherm → racen → finishscherm met tijd, muurhits,
  Opnieuw / Volgende dag / Deel knoppen.
- De timer (en de ghost) lopen pas vanaf de **eerste gas-input**: na een
  herstart staat de auto met 0:00.00 te wachten tot je vasthoudt. De eerste
  input staat daardoor op `t=0`, dus replay- en golden-replay-verificatie
  blijven exact.
- Deterministische fixed-timestep sim (60 Hz) in `sim.js` — pure JS, draait
  in browser, Node én (later) de Cloudflare Worker voor server-verificatie.
- Heading-model: echte 2D-positie + rijrichting, pure-pursuit besturing met
  max zijdelingse acceleratie, grind (snelheidsplafond + losse besturing) en
  muurhits met snelheidverlies. Auto stuurt zelf; de speler kiest alleen snelheid.
- HUD: live delta vs eigen PB (groen/rood), timer, REM-waarschuwing,
  voortgangsbalk met speler- en ghostmarker, dag-pill met feel-label, PB-pill.
- Eigen PB-ghost: na je eerste finish racet je beste run als translucent
  "PB"-ghost met trail mee. PB + inputs in `localStorage`
  (`neonlap_best_<day>_<seed>`), inputs in het backend-formaat
  `[{t: ms, a: 0|1}]` (0 = press, 1 = release) — klaar om te uploaden.
- **Ghost-keuze** op het startscherm: PB-ghost, "Last run"-ghost of geen
  ghost (toggle wordt bewaard; label op de ghost zelf: `PB`, `LAST` of de
  naam uit een ghost-link). Sector-delta's (`S1 -0.58` bij 25/50/75%) vs de
  PB splits, live én op het finishscherm.
- **Dag-navigatie begrensd:** via de dagknoppen kun je alleen vandaag en
  gisteren rijden (vóóruit naar toekomstige dagen is vergrendeld en de
  knoppen gaan grijs). Oudere dagen blijven bereikbaar via een expliciete
  `?day=`-link (bijv. ghost-links).
- **Missies ook op het finishscherm:** na de finish toont het paneel de
  dagmissies met getelde voortgang (en een garageknop met je coin-saldo).
- **Ghost-links (geen backend nodig):** de finishknop "Share" deelt een URL
  met `?ghost=<code>` — de volledige run geëncodeerd als delta-varints +
  base64url (`ghost-link.js`, ~500 tekens). Wie de link opent, racet tegen
  jouw ghost ("You're racing {name}'s ghost"). De code wordt bij laden
  hersimuleerd; alleen een run die op díé track finisht, wordt geaccepteerd.
- **Dev-ghost als eerste tegenstander:** zonder PB race je tegen een
  meegeleverde "DEV"-ghost (`tracks/*.dev.json`, gegenereerd door
  `tools/gen-dev-ghosts.js` — rem-curve-bot op schaal 0,82, dus ~13–17%
  langzamer dan de test-AI; 2026-11-14 heeft een haarspeld-override op
  schaal 0,88). De replay finisht identiek op de gespiegelde variant.
- **Chase-ghost (+0,3s):** vierde toggle-optie — je PB (of de dev-ghost)
  start 18 ticks vóór je, zodat je hem "kunt inhalen".
- **Stijlbeloning:** vlak langs de muur scheuren (in de zóne naast de
  grindband, v > 45) telt stijlpunten (callout "STYLE x3", vonken, piep) en
  levert +1 coin per punt op (max +5/finish). Bewust géén physics-boost:
  dat zou de golden-replay-verificatie breken.
- **Sum-of-best sectoren:** de finish toont `SoB` — de som van je snelste
  vier sectoren ooit op deze track (in stat `bestSegs` bewaard).
- **Streak-freeze:** 🔥-teller op het startscherm; elke 7 gespeelde dagen
  +1 ❄-freeze (max 3). Een gemiste dag vreet er een op i.p.v. de reeks te
  breken ("streak saved!" op het finishscherm).
- **Rare Friday-varianten:** op vrijdag (UTC) wisselt de dagtrack wekelijks
  tussen **Mirror** (spline gespiegeld; PB's apart onder `_mirror`-keys) en
  **Night** (donkere vignette — puur cosmetisch). `?variant=mirror|night`
  forceert een variant. Op wacky-tracks wordt mirror altijd night (de
  dev-ghost-replay rijdt niet gespiegeld). Tracks van andere dagen krijgen
  het label "Archive — practice".
- **Run-clip:** uitgeschakeld/verborgen — de recorder werkte niet betrouwbaar
  genoeg (`clip.js` blijft in de repo, knop verborgen, er wordt niets meer
  opgenomen). Opnieuw inschakelen = knop zichtbaar maken + `clip.js` weer
  laden in `index.html` + `Clip.start/stop` terugzetten in `game.js`.
- **Muziek:** zelfgemaakt WebAudio-deuntje (geen audiobestand, dus
  copyrightvrij): warme C-Am-F-G-loop op 92 BPM met pad/bas/pluk-melodie,
  start bij de eerste tik/toets, duikt tijdens de race onder het motorgeluid
  weg en volgt de mute-knop. Het motorgeluid heeft versnellingen (toerental
  zakt bij elke shift), een sub-oscillator en gas/rem-filter.
- **Adaptief motorgeluid:** een zaagtand-motoroscillator volgt je snelheid
  (toonhoogte + laagdoorlaatfilter) en schuift licht mee met je
  voorsprong/achterstand op de ghost.
- **Share-card PNG:** dezelfde knop rendert waar mogelijk een 1080×1350
  kaart (`share-card.js` — tracklint, eigen lijn, tijd, medaille, streak,
  sector-kleurvakjes 🟩🟨🟥 in de tekst) en deelt hem via `navigator.share`
  met bestanden; anders tekst + link naar het klembord.
- **Juice zonder nieuwe inputs:** overtake-callouts (AHEAD!/BEHIND met
  hysteresis), snelheidslijnen bij topsnelheid, vonken bij de muur náást
  grind/muurhits, launch-snap (vonken + tik + piep), finish-"slam" van het
  paneel, ghost licht op als je ernaast rijdt, gouden delta in de laatste
  30% als je binnen 0,5s van je PB zit, synthesizer-geluid (WebAudio,
  mute-knop linksonder) en haptics.
- Neon-rendering op Canvas 2D: track-lint met grindband, gloeiende randen,
  chevrons, start/finish-lint, trails, vonken bij grind/muur, camera die
  uitzoomt met snelheid (north-up).
- PWA: `manifest.webmanifest` (installeerbaar, standalone, portrait),
  `sw.js` (cache-first shell, runtime-cache voor tracks), iconen 192/512.
  Bump `CACHE_VERSION` in `sw.js` bij elke release.

## Tests

```powershell
node web/test-sim.js   # alle 9 library-tracks: eindigbaar? deterministisch? eerlijk?
```

De eerlijkheidscheck vergelijkt een rem-curve-AI met altijd-vasthouden.
Resultaat: **9/9 eerlijk** (remmen wint overal), allemaal eindigbaar en
deterministisch. De sim-parameters staan bovenaan in `sim.js` (`CONFIG`).

Dev-haakje voor geautomatiseerd testen in de browser: open met `?dev=1`,
dan is er `window.__neonlap` (startRace, stepOnce, state, …) om de game-loop
deterministisch te stappen zonder op rAF te wachten.

## Niet gebouwd (bewust, later)

- Backend-koppeling: run-upload naar de Cloudflare Worker (`POST /run-start`,
  `/run-upload`), Google-login, leaderboards. Het input-formaat en de
  sim (voor server-hersimulatie in de Worker) liggen klaar.
- Instellingen, shop/ads. (Geluid/haptics en friend-ghosts via links zijn
  inmiddels wél gebouwd — zie "Wat werkt".)
- Dagelijkse track automatisch uit backend i.p.v. statische `tracks/`-kopie.
- De sociale laag (vrienden-league, dagwinnaar-ghost, persoonlijke rivaal,
  percentiel, wekelijkse divisies, seizoenen, community-doelen,
  risicolijn, track-editor, async toernooien, echt-geld-IAP) heeft een
  backend nodig en staat als user stories met acceptatiecriteria in
  `../docs/USER_STORIES.md`.

## Naar de stores: hoe dan?

Een PWA upload je niet direct naar een store; de route is:

1. **Nu (validatie):** deel de URL. Challenge-links openen het spel direct in
   de browser — dezelfde virale loop als Wordle, zonder installatie-frictie.
   Installeerbaar via "Add to Home Screen" (Android Chrome, iOS Safari).
2. **Google Play:** via **TWA (Trusted Web Activity)** met Bubblewrap de PWA
   wrappen in een AAB. Vereist een gedeelde Digital Asset Links-verificatie
   op je domein. Wordt door Google geaccepteerd als Play-app.
3. **App Store (later):** Apple accepteert geen kale PWA; dezelfde HTML in een
   **Capacitor**-wrapper werkt, maar review krijgt dan met Guideline 4.2
   ("minimum functionality") te maken — een echte game (geen webview-shim)
   heeft daar doorgaans geen probleem mee, maar het is een risico om vroeg te testen.

Bekende PWA-beperkingen om rekening mee te houden: geen Play Integrity,
ads/IAP-SDK's zijn in de browser beperkt (web-billing i.p.v. store-IAP),
push-notificaties op iOS zijn beperkt. Voor een gratis te valideren MVP weegt
dat niet op tegen de snelheid van publiceren; wraps naar TWA/Capacitor kunnen
later over dezelfde codebase.

## Talen (i18n) — Engels standaard, eigen taal toevoegen

De UI is standaard **Engels**. Meegeleverd: `nl` (Nederlands) en `de`
(Duits) als kant-en-klare voorbeelden. Kiezen kan via de taalkeuze
linksonder of met `?lang=de` in de URL; de keuze wordt bewaard
(localStorage). Ontbrekende sleutels vallen automatisch terug op Engels.

**Eigen taal toevoegen (~2 minuten, geen code aanpassen):**

1. Kopieer `langs/en.json` naar `langs/<code>.json` (bijv. `langs/es.json`)
   en vertaal de waardes. Laat `{placeholders}` intact.
2. Voeg `{ "code": "es", "name": "Español" }` toe aan `langs/index.json`.
3. Klaar — de taal verschijnt in de keuzelijst.

Alle zichtbare teksten staan in de pakken (HUD, start/finish, missies,
foutmeldingen, feel-labels). Tijden blijven `m:ss.cc` in elke taal
(motorsport-conventie); tracklengte gebruikt `Intl.NumberFormat`.

## Besturing: herstarten

- **PC:** `R` = direct opnieuw (tijdens en na een run), spatiebalk =
  vasthouden/loslaten zoals muis/touch.
- **Telefoon:** de ↺-knop rechtsboven (verschijnt 2s in een run).
  Eén tik scherpt hem alleen aan (rood, "?"); tik nog een keer binnen
  2,5s voor de herstart — zo doodt een uitgegleden vinger nooit per
  ongeluk een run. `R` op pc is wél één-druk, bewust.
- **Na de finish:** het finishscherm (tijd, missies, garageknop) blijft
  staan tot je bewust op **Retry** tikt of op pc `R` drukt — per ongeluk
  ergens tikken wist je resultaat niet meer uit.
- **Dagnavigatie:** de dag-pill is weg uit de HUD; in het startpaneel
  staan nu knoppen voor gisteren/vandaag (begrensd, zie hierboven).
- **Instellingen:** op pc opent `Esc` een paneel met taalkeuze + geluid
  (die knoppen verdwijnen van het scherm; de hint "Esc — settings" staat
  onder HOLD TO START). Op mobiel blijven taalkeuze en de 1-tap
  mute-knop gewoon linksonder staan.

## Verslavend zonder complexer te worden

De 1-knop-loop blijft onaangeroerd; alle prikkels zitten in ready/finish:

- **Dagmissies** (startscherm): 3 runs finishen, een schone run
  (0 muurhits), een nieuwe PB — plus "voor je ghost op de helft" zodra je
  een PB hebt. Voortgang wordt lokaal bijgehouden per track.
- **Medailles:** 🥇 GOUD (PB verbroken), 🥈 ZILVER ≤0,50s erachter,
  🥉 BRONS ≤2,00s, ✨ SCHOON bij 0 muurhits.
- **Zo dichtbij-feedback:** binnen een halve seconde van je PB toont het
  finishscherm "SO CLOSE! … one more?" in plaats van alleen rood.
- **Teller:** run-nummer op start- en finishscherm; 🔥-streak op de
  PB-pill (alleen op de echte dag van vandaag, UTC).
- **PB-verificatie:** elke nieuwe PB wordt vóór opslaan opnieuw
  gesimuleerd uit de opgenomen inputs; klopt de replay niet
  (tick-afwijking > 2), dan wordt de oude PB niet overschreven.
- **Ghost jagen:** kies per run PB / Last run / uit; wie een ghost-link
  opent, racet meteen tegen de afzender — uitdagen zonder account of backend.
- **Deel-moment:** sector-kleurvakjes + medaille in de gedeelde tekst en een
  PNG-kaart van je lijn (Wordle-achtig: stoer zonder de run weg te geven).

## Garage / store (wagens wisselen)

Via de **🚗 Garage**-knop op het startscherm wissel je van wagen. Alle
wagens zijn cosmetisch (zelfde physics) zodat PB's, ghost-links en
server-verificatie eerlijk blijven; de ghost rijdt in de wagen uit de PB
(`carId` in de PB/last-run, `&car=` in ghost-links).

| Wagen | Hoe te krijgen | Uiterlijk |
|---|---|---|
| Arrow | gratis | witte klassieker |
| Comet | gratis | roze, met staartvinnen |
| Viper | 5 schone finishes (0 muurhits) | groen, lang en smal |
| Falcon | 15 finishes totaal | oranje, brede achtervleugel |
| Phantom | 150 coins | paarse "geest"-traan |
| Aurum | 400 coins | goud |

Coins (`neonlap_wallet` in localStorage) verdien je met finishen:
10 per finish, +5 bij een schone run, +10 bij een nieuwe PB — zichtbaar
als `🪙 +25 coins` op het finishscherm en op de garage-knop. Milestone-
wagens worden automatisch ontgrendeld zodra je de drempel haalt. Echt geld
("kopen") vereist later de backend/store-wrapper; de wallet zit bewust
al client-side gescheiden van de scores.

## Community-auto's (eigen ontwerpen)

In de garage maak je met **＋ Design your own** een eigen auto: naam,
carrosserie-/gloedkleur, een sjabloon of een zelf getekende vorm op het
canvas. **Copy share code** geeft een `car1.…`-code (`car-design.js`;
elke vorm wordt genormaliseerd op dezelfde 11,6×7,4 bounding box als de
ingebouwde wagens). Wie de code plakt bij **Import** krijgt jouw auto
in zijn/haar garage als community-auto. Bij een ghost-link met een
custom auto gaat `&cardesign=` mee, zodat de ontvanger de carrosserie
van de ghost meteen meekrijgt.

**Eerlijkheidsgarantie:** ontwerpen zijn puur cosmetisch. De sim kent
geen auto-maat/gewicht/vermogen — botsingen lopen via de baanbreedte
(`lat`), altijd identiek. Een andere carrosserie is dus nooit sneller,
groter of sterker. Een echte community-feed (insturen, moderatie,
uitgelicht in de store) heeft de backend nodig → zie US-12 in
`../docs/USER_STORIES.md`.

## Volgende features (uit agent-research, nog te bouwen)

Van vergelijkbare games "gejat" en geprioriteerd; alles client-only tenzij
anders vermeld, en nul nieuwe inputs tijdens een run:

1. **Author-ghost + absolute medailles** (Trackmania/Mario Kart): deels
   gebouwd — de dev-ghost (zie "Wat werkt") is de offline richt-run, maar
   medailles op absolute tijd i.p.v. alleen vs eigen PB ontbreken nog.
2. **"Kijk de ghost"-replay** (Mario Kart "View Ghost"): knop op het
   startscherm; je kijkt toe hoe de PB/author-ghost rijdt, elke tik stopt.
3. **Perfecte momenten / FEVER** (Tiny Wings): deels gebouwd als
   stijlbeloning (zie "Wat werkt"); schone-sector-callouts en FEVER-trail
   ontbreken nog. Alleen feedback, géén physics-bonus (determinisme!).
4. **Zichtbare streak + freeze** (Duolingo/Wordle): gebouwd (zie "Wat
   werkt"); alleen de afteller naar UTC-midnight ontbreekt nog.
5. **Beloning over dagen heen** (Trackmania trofeeën): 🏆-teller op het
   startscherm (author-medailles/gouds verzameld), weekregel op finish.
6. **Photo-finish slow-mo**: bij ≤0,5s achter je PB de finish in slow-mo
   terugkijken (beide rijders samen over de streep) — de deterministische
   sim maakt dit goedkoop; eerste tik slaat over naar het finishscherm.
7. **Zen-lap** (Alto's): zelfde rijden, geen timers/delta/PB, niets wordt
   opgeslagen — puur flow.
8. **Sector-restart oefenen** (later, backend-achtig risico): vanaf een
   checkpoint opnieuw — handig voor haarspelden, nooit PB-geldig.

Bewust níét: aftel-lampjes bij de start (vertragen de 1-knop-flow en
vervuilen tick-exacte tijden), snelheidsmeter (HUD-ruimte is er al voor de
delta), camera-roll (rem-signalen werken juist vaste-up), en features met
physics-bonus (breekt de golden-replay-verificatie).

## ECC-mapping (wat de agents ervan vonden)

ECC (affaan-m/ECC) is een agent-harness (skills voor TDD, e2e, review,
security, verificatie), geen game-engine en geen kant-en-klare
game-features. De overdraagbare waarde is procesdiscipline:

| ECC-skill/concept | Neon Lap-toepassing | Status |
|---|---|---|
| `verification-loop` / golden replays | PB alleen opslaan als `Sim.simulate(inputs)` de live tick reproduceert | ✅ gebouwd |
| `tdd-workflow` + fairness-gate | `node web/test-sim.js`: eindigbaar + deterministisch + rem-AI vs altijd-vasthouden; 6/14 tracks zijn nog oneerlijk — vóór leaderboards een harde gate maken | ⚠️ warning nu |
| `e2e-testing` op `?dev=1`-hook | Browser-suite: finish → PB → ghost in run 2 → offline SW-reload | ✅ handmatig end-to-end getest via CDP (incl. ghost-link, share-card, toggles) |
| `contract-first` + server re-sim | Worker verifieert uploads met `sim.js` i.p.v. client-tijd vertrouwen (`verified_time_ms`) | ⏳ met backend-koppeling |
| `security-review` | Run-tokens single-use/expiry, body-cap, rate limits vóór public launch | ⏳ met backend |
| `content-engine`-principe | PNG share-card (`share-card.js`) bij de finish + ghost-links (`?ghost=` inputs, `ghost-link.js`) | ✅ gebouwd en getest |
| Store-wrapper (geen ECC-skill) | TWA voor Play, Capacitor voor iOS | ⏳ na validatie |

Bewust níét doen: React/Unity-migratie "omdat ECC dat heeft", ML-botdetectie,
leagues of een fake leaderboard vóór server-verificatie.

## Waarom geen Godot (meer)?

Het Godot-prototype is nooit werkend geworden (geen tooling, stub-sim die de
echte track-JSON niet laadde) en daarom verwijderd. Voor de algemene beslisgids
(HTML vs Godot vs andere engines) en de wisseltriggers:
[`../docs/ENGINE_CHOICE.md`](../docs/ENGINE_CHOICE.md).

Wat waardevol was, is engine-neutraal gebleven: de Python track-generator +
tracks, het Worker-backend + API-contract, en de share-landing. De sim-core
uit het Godot-plan leeft verder als `web/sim.js` — engine-onafhankelijk,
fixed timestep, input-only replay.
