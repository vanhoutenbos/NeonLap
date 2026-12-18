> **Archived:** This earlier social-layer backlog (US-01–US-12) is kept for reference. The canonical product direction is [../PRODUCT_VISION.md](../PRODUCT_VISION.md) and the current backlog is [../USER_STORIES.md](../USER_STORIES.md).

# Neon Lap — User Stories

> Status: backlog voor de sociale / competitieve laag bovenop de huidige webbuild.
> Bronnen: `../backend/API_CONTRACT.md` (MVP/Phase 1), `../web/README.md`
> (o.a. "Niet gebouwd", "Garage", "Volgende features") en `ghost-lap-plan.md`.
> Dit document bevat **12 user stories (US-01 t/m US-12)**. De vereiste
> fundering hieronder is bewust géén story, zodat het aantal klopt.

## Introductie: wat is al gebouwd, wat beschrijven deze stories?

### Al gebouwd (client-only, geen backend nodig)

Neon Lap is een one-button HTML/PWA-racer: vasthouden = gas, loslaten = remmen.
De deterministische fixed-timestep sim (60 Hz) in `web/sim.js` draait in
browser én Node, en een run is een input-only replay: `[{t: ms, a: 0|1}]`
(0 = indrukken, 1 = loslaten). PB's + inputs staan in `localStorage`. Daarop
zijn al gebouwd:

- **Instant restart:** `R` op pc, dubbele tik op de ↺-knop op telefoon,
  en na de finish direct opnieuw racen zonder tussen-scherm.
- **Live delta** vs eigen PB (groen/rood), **sector splits** bij 25/50/75%,
  voortgangsbalk met speler- en ghostmarker, REM-waarschuwing.
- **Eigen PB-ghost + Last-run-ghost** met toggle op het startscherm;
  ghost rijdt in de wagen uit de PB (`carId`).
- **Rematch via ghost-links:** de Share-knop deelt `?ghost=<code>` (delta-
  varints + base64url, ~500 tekens). Wie de link opent, racet tegen de
  afzender — volledig zonder backend of account. De code wordt bij laden
  hersimuleerd; alleen een run die op díé track finisht, wordt geaccepteerd.
  Plus een PNG share-card (1080×1350) met tijd, medaille, streak en
  sector-kleurvakjes.
- **Dev-haakje:** `?dev=1` geeft `window.__neonlap` (startRace, stepOnce,
  state) om de loop deterministisch te stappen / dev-ghost-scenario's te
  testen zonder op `requestAnimationFrame` te wachten.
- **Streak & dagmissies:** 🔥-streak op de PB-pill (alleen op de echte
  UTC-dag), dagmissies, medailles (goud = PB verbroken, zilver ≤0,50 s,
  brons ≤2,00 s, ✨ schoon bij 0 muurhits), "SO CLOSE"-feedback.
- **Garage met cosmetische wagens:** Arrow en Comet gratis, Viper (5 schone
  finishes), Falcon (15 finishes), Phantom (150 coins), Aurum (400 coins).
  Alle wagens hebben bewust identieke physics, zodat PB's, ghost-links en
  server-verificatie eerlijk blijven. Coins (`neonlap_wallet`, 10 per finish
  +5 schoon +10 nieuwe PB) zijn client-side gescheiden van de scores.

### Nog niet gebouwd (zie README "Niet gebouwd")

- **Backend-koppeling:** `POST /run-start` en `/run-upload`, Google-login en
  leaderboards bestaan alleen als contract (`../backend/API_CONTRACT.md`).
  Het input-formaat en `sim.js` liggen klaar voor server-hersimulatie.
- **Server-side verificatie:** in het contract is volledige simulatie
  uitgesteld ("v2.0", daar nog Godot genoemd; de actuele sim is `sim.js`).
- **Dagelijkse track uit de backend** i.p.v. de statische `web/tracks/`-kopie.
- **Echt geld / shop:** de wallet is client-side; aankopen vereisen later de
  backend + store-wrapper (TWA/Capacitor, zie US-11).
- **Bekende blocker — eerlijkheid:** `node web/test-sim.js` vergelijkt een
  rem-curve-AI met altijd-vasthouden. **8/14 tracks zijn eerlijk, 6/14 niet**
  (vooral "brutal" tracks met haarspelden); daar wint altijd-vasthouden het
  van remmen. Vóór leaderboards dit een harde gate maken, niet een warning.

### Wat deze stories toevoegen

De 11 stories hieronder hangen allemaal aan dezelfde fundering: ingelogde
spelers, server-geverifieerde runs (alleen inputs uploaden, nooit een tijd)
en leaderboards op basis van die runs. Ze verschillen in sociale vorm
(vrienden, rivaal, divisies), in beloning (cosmetics, badges) of in content
(track-editor, risicolijn) en uiteindelijk in geld (US-11).

Niet-onderhandelbaar uit plan + README, voor álle stories:

1. **De client stuurt nooit een tijd**, alleen inputs `[{t,a}]`. De server
   berekent de tijd (contract §4/§8); `claimed_time_ms` is onbetrouwbaar.
2. **Alleen `verified` runs op borden.** Eigen run mag als `pending` direct
   zichtbaar zijn, daarna pas definitief na verificatie.
3. **Cosmetisch ≠ sneller.** Eén physics/hitbox voor alle wagens, zeker
   geen verkopen van physics-voordeel, extra ranked pogingen of boosts.
4. **Nul nieuwe inputs tijdens een run** — tenzij US-08 dat expliciet
   herziet. Alle prikkels zitten in ready/finish.
5. **Daggrens is UTC, server-side.** Nooit de klok van de telefoon geloven.
6. **Offline = oefenen.** Gerangschikte runs vereisen een server-token;
   offline telt niets mee voor borden of beloningen.

### Vereiste fundering (geen story — blocker voor US-01 t/m US-07 en US-10)

Vóór de meeste stories:

1. **Fairness-gate hard maken:** de 6 oneerlijke tracks fixen (generator/
   tuning in `sim.js` `CONFIG`) tot de rem-AI structureel wint van
   altijd-vasthouden in `test-sim.js`. Geen leaderboard lanceren op tracks
   waar niet-remmen de beste strategie is.
2. **Web ↔ backend koppelen volgens het contract:** `POST /auth/google`
   (+callback, sessie-cookie), `GET /me`, `GET /tracks/today`, en de run-loop
   `POST /run-start` → uploaden via `POST /run-upload` met de honeypot.
   Rate limits uit het contract: max 1 run-start per 30 s, max 20/dag.
3. **Server re-simulatatie met `web/sim.js`** in de Worker (i.p.v. de in
   het contract genoemde Godot in Cloudflare Containers): inputs naspelen,
   `verified_time_ms` opslaan, `status` pending → verified/rejected.
   Plausibility-checks uit het contract §4 blijven de eerste filter
   (strikt oplopende `t`, ≥50 ms interval, 2–5000 inputs, span 15–120 s).
4. **Leaderboard-basis:** `GET /leaderboard?type=global|region|friends`
   uit het contract §5, alleen verified runs, cache 30–60 s, plus de
   schema-tabellen `users`, `tracks`, `runs`, `friends` (contract §9).

Elke story vermeldt daarna alleen zijn **eigen** aanvullingen bovenop deze
fundering.

---

## US-01 — Vrienden-mini-league (privé leaderboard)

**Als** speler, **wil ik** met een paar vrienden in een besloten mini-league
racen tegen elkaars ghosts en op een privé-bord staan, **zodat** onze dagelijkse
jacht op elkaars tijden — nu alleen via losse `?ghost=`-links — een blijvende,
terugkerende competitie wordt zonder dat ik tegen het hele internet rij.

**MoSCoW:** Must Have (eerste publieke release).
**Afhankelijkheden:** fundering (auth + `/run-start` + `/run-upload` +
`/leaderboard`); schema-tabellen `friends`/`leagues`/`league_members` uit
contract §9. Niets uit US-02..US-11 is nodig.

**Acceptatiecriteria:**

- [ ] Ik kan een league aanmaken (naam, automatisch gegenereerd) en een
  uitnodiglink/-code delen; geen contacten-import nodig.
- [ ] Een vriend met de link/code wordt na login lid; zonder login kan hij
  wel oefenen, maar komt niet op het bord (offline/gast = practice only).
- [ ] Het bord toont per dag de beste verified tijd per lid, met mijn rij
  uitgelicht, en telt alleen leden van déze league — nooit globale spelers.
- [ ] Ik kan tegen de ghost van elk lid racen (ghost-keuze op het
  startscherm krijgt er "vrienden" bij, naast PB/Last/uit).
- [ ] Een lid kan de league verlaten; de eigenaar kan leden verwijderen en
  de league opheffen. Wie geblokkeerd/verwijderd is, ziet het bord niet meer.
- [ ] Runs zonder geldig run-token, als `pending`/`rejected`, of op een
  andere dag/track tellen niet mee; misbruik (spam) valt onder de
  contract-rate-limits (max 20 ranked runs/dag).
- [ ] Een league heeft een bovengrens (voorstel: 50 leden) zodat borden
  leesbaar blijven; daarboven verwijs ik door naar een nieuwe league.

**Benodigde backend/API-wijzigingen:**

- Contract §5 uitbreiden: `GET /leaderboard?type=league&id=<league_id>&day=...`
  (naast `type=friends`, dat de hele vriendenlijst zonder league dekt).
  Response per rij: `user_id`, `display_name`, `time_ms`, `rank`, plus nieuw
  `run_id` en `ghost_available` (zie US-02), alleen voor verified runs.
- Nieuw: `POST /leagues` (aanmaken, response bevat eenmalig de invite-code),
  `POST /leagues/join {code}`, `GET /leagues/mine`, `DELETE /leagues/:id/members/:user_id`,
  `POST /leagues/:id/leave`. Invite-codes gehashed opslaan; code is deelbaar
  als link (`?league=<code>`) analoog aan `?ghost=`.
- `/run-start` + `/run-upload` ongewijzigd: het scoring-context (welke
  league(s) de run meetelt) bepaalt de server uit het lidmaatschap, nooit
  uit een door de client gestuurde `league_id` — die mag hooguit een hint zijn.
- Schema (§9): `leagues` aanvullen met `owner_id`, `invite_code_hash`,
  `visibility='private'`, `max_members`; `league_members` blijft.

## US-02 — Dagwinnaar-ghost (beste run van de dag bekijken/racen)

**Als** speler, **wil ik** de ghost van de snelste run van vandaag (de
dagwinnaar) kunnen bekijken én racen, **zodat** ik van de beste lijn kan
leren en een concreet doel heb dat verder gaat dan mijn eigen PB.

**MoSCoW:** Must Have (direct na de leaderboard-basis; het is de goedkoopste
nieuwe ghost omdat replays al server-side liggen).
**Afhankelijkheden:** fundering (vooral opgeslagen `runs.inputs` + verified
status); serialisatie/hergebruik van de ghost-link-techniek (`ghost-link.js`).
Hergebruikt door US-03 (rivaal) voor het ophalen van andermans inputs.

**Acceptatiecriteria:**

- [ ] Op het startscherm staat een ghost-keuze "Dagwinnaar / naam", net
  als PB/Last; de ghost zelf draagt een label met naam van de winnaar.
- [ ] "Kijk de ghost" (°README "Volgende features" #2) werkt voor de
  dagwinnaar: ik kijk toe hoe hij rijdt, elke tik stopt de replay — dit
  is oefenen, nooit een gerangschikte poging en nooit opslag van een PB.
- [ ] Tijdens de dag is dit de ghost van de **huidige** #1 (provisional,
  label "nu #1"); na de UTC-dagrol is het de definitieve dagwinnaar,
  inclusief uit het archief van vroegere dagen (`?day=`).
- [ ] Staat er nog geen verified run op #1, dan toont de keuze "nog geen
  leider" i.p.v. een lege/gecrashte ghost.
- [ ] Was de #1-run achteraf `rejected` (server re-sim spreekt hem tegen),
  dan schuift de #2 door; een reeds geladen ghost blijft racen maar krijgt
  geen bord-status.
- [ ] Het ghost-endpoint geeft alléén inputs + track/day + wagen-`carId`
  van de winnaar, geen andere persoonsgegevens. De winnaar kan zich
  afmelden voor openbare ghosts (opt-out) zodra instellingen bestaan.
- [ ] Ik kan de dagwinnaar uitdagen via dezelfde share-flow als een
  vriend-ghost (share-card + `?ghost=`), zonder hem te hoeven kennen.

**Benodigde backend/API-wijzigingen:**

- Nieuw: `GET /leaderboard?type=global&day=...` uit contract §5 blijft de
  bron voor "wie is #1"; uitbreiden met `run_id` per rij zodat de client de
  replay kan opvragen.
- Nieuw: `GET /runs/:run_id/replay` (auth vereist) → `{run_id, user_id,
  display_name, car_id, day, seed, generator_version,
  inputs:[{t,a}], verified_time_ms}`. Alleen voor runs met
  `status='verified'`; cachebaar (replay verandert nooit). Een replay is
  per definitie openbaar speelgoed — er zit geen tijd-veld in dat de
  server gelooft; de client hersimuleert zelf met `sim.js`, net als bij
  ghost-links.
- `/run-start`/`/run-upload` ongewijzigd, behalve dat ze de definitieve
  `run_id` teruggeven die later in dit endpoint landt.
- Privacy: opt-out-vlag op `users` (`ghost_public`, default aan conform
  plan §6 "friends/region/global boards"); uitgezonderde winnaar → bord
  toont zijn tijd wél (anoniem als "?" alleen als hij zich hiervoor heeft
  afgemeld), maar geeft geen replay. Bewaartermijn van oude inputs volgt
  de retentie uit het privacybeleid (plan §10).

## US-03 — Persoonlijke rivaal (speler met vergelijkbaar tempo)

**Als** speler, **wil ik** automatisch gekoppeld worden aan één rivaal met
ongeveer mijn tempo en tegen diens ghost racen, **zodat** elke run een
haalbaar-duel is ("nog 0,12 s achter NovaFox7") in plaats van een abstract
bord met honderden namen.

**MoSCoW:** Should Have (na US-01/US-02; hoge motivatiewaarde, maar de
matching heeft voldoende verified runs en spelersvolume nodig).
**Afhankelijkheden:** fundering; US-02 (andermans replay ophalen) en
`GET /runs/:run_id/replay`; minimaal US-01's vriend-identiteit is niet
vereist, rivaal mag een vreemde zijn.

**Acceptatiecriteria:**

- [ ] Na mijn eerste verified finishes stelt het systeem een rivaal voor
  met vergelijkbare snelheid (voorspelvaardig: mediaan van de dag-%
  t.o.v. de dagwinnaar, of mediaan van absolute tijden op dezelfde tracks),
  die ook daadwerkelijk actief is (min. X verified runs in laatste 14 dgn).
- [ ] Ik kan de rivaal accepteren, weigeren ("volgende") of loskoppelen;
  de andere speler krijgt géén spam-meldingen bij weigeren.
- [ ] Rivaal-ghost verschijnt als ghost-keuze naast PB/Last/dagwinnaar en
  in de live delta/callouts ("AHEAD!/BEHIND" bestaat al).
- [ ] Wordt mijn tempo structureel sneller/tragger, dan schuift de rivaal
  hoogstens wekelijks mee (geen flip-flop per run); verandering wordt
  aangekondigd ("nieuwe rivaal: …").
- [ ] Een geblokkeerde of gedeactiveerde speler wordt nooit meer als
  rivaal voorgesteld; een rivaal die zich afmeldt voor openbare ghosts
  (US-02 opt-out) verdwijnt uit de pool.
- [ ] Zonder voldoende kandidaten toont het spel eerlijk "nog even te
  weinig spelers" i.p.v. een nep-rivaal of bot (geen fake leaderboard,
  conform README-discipline).

**Benodigde backend/API-wijzigingen:**

- Nieuw: `GET /me/rival` → `{rival:{user_id, display_name, car_id,
  gap_ms_provisional}, suggested:bool}`; `POST /me/rival {user_id}`
  (accepteren/koppelen, server valideert dat de kandidaat door het systeem
  is voorgesteld of een vriend is), `DELETE /me/rival`,
  `POST /me/rival/skip` (volgende kandidaat).
- `GET /leaderboard?type=rival&day=...`: mini-bord van 2 rijen (ik + rivaal),
  hergebruik van contract §5-response met toegevoegd `run_id`/
  `ghost_available` (US-02).
- Nieuwe tabel `rivals(user_id, rival_user_id, status, created_at,
  updated_at)`; matchings-job (cron, wekelijks) die kandidaten berekent uit
  `runs` (alleen verified). Matching-algoritme server-side, niet in de
  client — client stuurt geen tijden.
- `/run-start`/`/run-upload` ongewijzigd; de rivaal-context volgt uit de
  server-tabel, niet uit client-input.

## US-04 — Percentiel ("top 8% vandaag")

**Als** speler, **wil ik** na de finish zien in welke percentielgroep mijn
tijd valt ("top 8% vandaag"), **zodat** een run die geen podium haalt toch
een betekenisvolle prestatie toont en ik morgen net iets beter kan mikken.

**MoSCoW:** Must Have (v1: goedkoopste motivatie-extra — server heeft rang
+ totaal aantal al, zodra de leaderboard-basis draait).
**Afhankelijkheden:** fundering; `/leaderboard` met telling van verified
finishers. Geen andere story nodig.

**Acceptatiecriteria:**

- [ ] Op het finishscherm én in de gedeelde tekst/share-card staat de
  percentiel, bv. "TOP 8% VANDAAG" naast tijd en medaille.
- [ ] Percentiel = `ceil(rank / totaal_verified_finishers_vandaag * 100)`,
  waarbij rang/totaal alleen verified runs tellen en per speler de beste
  run van de dag de eenheid is (niet per poging — spam mag niet verdunnen).
- [ ] Bij kleine aantallen (< 50 finishers) toon ik "nr. 3 van 12" i.p.v.
  een percentiel, zodat "top 8%" niet misleidt bij 12 spelers.
- [ ] Zolang mijn run `pending` is, label ik het percentiel "voorlopig";
  na verificatie wordt het definitief (of verdwijnt het als rejected,
  met vriendelijke uitleg, nooit stilletjes).
- [ ] Offline/oefenruns en runs op andere dagen tonen geen today's
  percentiel; oude dagen tonen hun eigen, definitieve waarde uit archief.
- [ ] Het percentiel verandert nooit mijn PB, ghost of medaille — het is
  uitsluitend presentatie van de bordstand.

**Benodigde backend/API-wijzigingen:**

- Contract §5 uitbreiden: `GET /leaderboard` response krijgt
  `total_finishers` (distinct users met verified run die dag) en per rij
  `percentile`. Dit is een pure afgeleide; geen nieuwe query nodig,
  één indexed query op `(day, region, time)` volstaat (plan §6).
- `POST /run-upload` response (contract §4) aanvullen zodra verified:
  `{run_id, status:'verified', verified_time_ms, rank_provisional,
  percentile_provisional, total_finishers}` — provisionally bij `pending`,
  definitief pas na `verified` via polling/`GET /runs/:id` of de volgende
  `/leaderboard`-fetch. Client rekent percentiel nooit zelf uit een tijd.
- `/run-start` ongewijzigd. Belgische/regionale variant later optioneel via
  bestaande `type=region` zonder nieuwe endpoints.

## US-05 — Wekelijkse divisies (~30 spelers, promotie top 5)

**Als** competitieve speler, **wil ik** wekelijks in een divisie van
ongeveer 30 spelers van vergelijkbaar niveau rijden, met promotie voor de
top 5, **zodat** het bord haalbaar blijft, consistentie over de week beloond
wordt (niet één gelukkige run) en er elke week iets op het spel staat.

**MoSCoW:** Should Have (na US-01/US-04; vereist voldoende spelersvolume
en de all-round puntenlogica uit plan §6).
**Afhankelijkheden:** fundering; `points`-concept (contract §9);
US-04-telwijze (best-per-dag) hergebruiken. Voedt US-06 (seizoenen).

**Acceptatiecriteria:**

- [ ] Elke UTC-week (ma 00:00 UTC – zo 23:59 UTC) rijdt een ingelogde
  speler in precies één divisie met ~30 actieve spelers van vergelijkbaar
  niveau; indeling gebeurt server-side op basis van de week ervoor.
- [ ] Mijn dagelijkse beste verified tijd levert all-round punten op
  (plan §6: bv. 1e = 100, 2e = 90, … aflopend per dag-rank binnen de
  divisie); het weekbord sorteert op totaalscore, tiebreak = som van
  dag-tijden, daarna vroegste finish.
- [ ] De **top 5 promoveert** naar de divisie erboven voor volgende week;
  dit wordt maandagochtend in de UI getoond met pijl/positie-verandering.
  (Of er ook degradatie van de onderste 5 is, is een apart productbesluit
  — zie "Open beslissing" hieronder; niet stiekem meebouwen.)
- [ ] Nieuwe spelers stromen in op basis van hun eerste dagen (plaatsing),
  niet automatisch in de onderste of bovenste divisie; bij te weinig
  spelers zijn divisies kleiner i.p.v. aangevuld met bots.
- [ ] Mijn positie is tijdens de week live zichtbaar, maar promotie wordt
  pas definitief na de weekafsluiting + verificatie van de laatste runs.
- [ ] Wie een dag mist, verliest geen lidmaatschap; wie de hele week niets
  rijdt, zakt in activiteit en kan uit de eerstvolgende indeling vallen
  (met melding, geen stille verwijdering).

**Benodigde backend/API-wijzigingen:**

- Nieuw: `GET /me/division` → `{division_id, naam/niveau, week_start,
  position, points, gap_to_promotion}`; `GET /leaderboard?type=division&division_id=...&week=...`
  (uitbreiding contract §5 met `points`, `promoted:bool`).
- Nieuwe tabellen: `divisions(id, level, week_start, week_end)`,
  `division_members(division_id, user_id, points, promoted)`; bestaande
  `points(user_id, period, period_start, score)` uit contract §9 wordt de
  bron voor de all-round score, aangevuld met `division_id`.
- Cron/afsluit-job (server-side, UTC maandag 00:00): punten per dag
  optellen uit verified runs, top 5 per divisie markeren, nieuwe
  `division_members` aanmaken, oude week als archief bewaren.
- `/run-start`/`/run-upload` ongewijzigd qua payload; de server leidt de
  divisie-context af uit `division_members` van de ingelogde gebruiker en
  de UTC-datum van het run-token. Client stuurt nooit `division_id`/punten.
- Volume-bewaking: job weigert divisies < drempel (bv. <10) te "vullen"
  met nep-namen; ze blijven openlijk kleiner.

**Open beslissing:** degradatie (onderste 5 naar beneden). Aanbeveling:
wel doen, symmetrisch met promotie, maar pas communiceren vanaf week 2
zodat plaatsing eerst eerlijk kan landen.

## US-06 — Seizoenen (periodieke reset, badges/thema's)

**Als** speler, **wil ik** dat het spel in seizoenen van een paar weken
loopt met een reset van competitiepunten, eigen badges en een seizoens-
thema, **zodat** een nieuw seizoen iedereen een eerlijke nieuwe start
geeft, oude successen bewaard blijven als trots en er weer iets nieuws
te jagen is (cosmetisch, nooit sneller).

**MoSCoW:** Should Have (basis-reset vanaf seizoen 2; badges/thema's mogen
in v1 van deze story klein blijven — één badge + één thema volstaat).
**Afhankelijkheden:** US-05 (divisies/weekpunten) als competitiebasis;
server-side cosmetics/`entitlements` (plan §7/§8) voor badges en thema's —
los te koppelen van echt-geld-IAP (US-11), want badges worden gratis verdiend.

**Acceptatiecriteria:**

- [ ] Een seizoen duurt bv. 6 weken (UTC); op de seizoenswissel worden
  week-/seizoenspunten en divisie-indeling gereset, maar PB's, run-
  geschiedenis, vrienden/leagues en reeds verdiende badges blijven.
- [ ] De eindstand van het vorige seizoen blijft als archief raadpleegbaar
  ("Seizoen 3 — nr. 2, divisie goud") en deeltbaar via de share-card.
- [ ] Elke speler die de seizoensdrempel haalt (bv. in een divisie spelen,
  X verified finishes, of top-5-behaald) ontvangt automatisch een seizoens-
  badge in de Garage/profiel; missen van het seizoen geeft geen straf buiten
  het ontbreken van die badge.
- [ ] Het seizoen heeft één visueel thema (accentkleur + één cosmetisch
  item: trail/naamtag-frame/wagenkleur-variant) dat via verdienste of
  deelname verkrijgbaar is voor iedereen die meedoet — geen betaalde
  competitievoordeel-items.
- [ ] Een speler die halverwege instroomt, krijgt een eerlijke plaatsing
  (US-05-logica) en kan badges voor resterende mijlpalen nog halen;
  terugwerkende badges voor gemiste weken worden niet automatisch gegeven.
- [ ] De seizoensdatum/-afteller staat in de UI in lokale tijd getoond,
  maar de grens zelf is server-UTC (nooit toestelklok).

**Benodigde backend/API-wijzigingen:**

- Nieuw: `seasons(id, name, starts_at, ends_at, theme, accent_color)`,
  `user_badges(user_id, badge_id, season_id, awarded_at)`,
  `entitlements(user_id, item_id, source, granted_at)` (plan §8) —
  badges en thema-cosmetics zijn entitlements met `source='season'`/
  `'achievement'`, server-side verleend door de afsluit-job.
- Nieuw: `GET /seasons/current`, `GET /seasons/:id/standings`,
  `GET /me/badges`, `GET /me/entitlements` (client-garage wordt hiermee
  server-authoritatief; de huidige `neonlap_wallet` blijft alleen cache).
- `/leaderboard` uitbreiden met `season_id` naast `day`/`week`:
  `GET /leaderboard?type=division&season_id=...` voor archiefstanden;
  definitieve seizoensstand pas na verificatie van de laatste runs.
- `/run-start`/`/run-upload` ongewijzigd; season/division-context server-side
  afgeleid uit token-datum + lidmaatschapstabellen.
- Afsluit-job: seizoenspunten snapshotten naar `points(period='season')`,
  badges toekennen, divisies resetten, thema-item activeren in de catalogus.

## US-07 — Community-doelen (samen naar een doel, iedereen cosmetic)

**Als** speler, **wil ik** samen met alle andere spelers naar een gezamenlijk
doel werken (bv. "1 miljoen schone sectoren deze week") waarbij iedereen
die heeft bijgedragen een cosmetic-item krijgt, **zodat** ook tragere dagen
en spelers die geen podium halen voelen: mijn runs tellen mee voor iets
groters dan mijn eigen PB.

**MoSCoW:** Could Have (v1 van de sociale roadmap; hoog engagement, maar
niet nodig voor de kern-loop en pas zinvol bij voldoende spelersvolume).
**Afhankelijkheden:** fundering (verified runs tellen mee); server-side
`entitlements` uit US-06 (of een lichte variant daarvan) om achteraf aan
iedereen het item te kunnen geven; US-11 níét nodig (beloning is gratis).

**Acceptatiecriteria:**

- [ ] Er is maximaal één actief community-doel tegelijk, met een concreet,
  telbaar doel, een einddatum (UTC) en een live voortgangsbalk ("743.210 /
  1.000.000 schone sectoren — 74%") op start- en finishscherm.
- [ ] Alleen verified runs tellen mee, en per speler per dag wordt de
  bijdrage geplafonneerd (bv. beste/schoonste run van de dag), zodat spam
  of één grindende speler het doel niet alleen kan dragen of forceren.
- [ ] Iedereen die in de doelperiode ≥1 telling-run heeft, krijgt bij
  behalen automatisch hetzelfde cosmetic-item in zijn bezit (Garage toont
  "Behaald via community-doel"); wie niets heeft gereden, krijgt het niet
  — maar ziet achteraf vriendelijk dat het doel is gehaald.
- [ ] Wordt het doel niet gehaald, dan is er geen penalty en geen
  schuldgevoel-tekst; er volgt een nieuw doel met een gematigdere drempel.
- [ ] Voortgang wordt minstens elk uur ververst (server-job), nooit elk
  frame; offline spelers zien de laatst bekende stand met tijdstip.
- [ ] De beloning is cosmetisch met dezelfde physics als alle wagens, en
  blijft na afloop van het doel in de Garage staan.

**Benodigde backend/API-wijzigingen:**

- Nieuw: `community_goals(id, title, metric, target, starts_at, ends_at,
  reward_item_id, status)`, `community_progress(goal_id, count, updated_at)`
  (of uit `runs` geaggregeerd door een cron-job).
- Nieuw: `GET /community-goals/current` → `{goal, progress, percent,
  my_contribution, eligible, ends_at}`; response gecachet 30–60 s zoals
  `/leaderboard` (contract §5).
- Afsluit-job: bij `count >= target` entitlements verlenen aan alle
  bijdragers (`source='community'`, plan §8 `entitlements`-tabel) en het
  item in de garage-catalogus activeren; de client leest dit via
  `GET /me/entitlements` (US-06).
- `/run-start`/`/run-upload` ongewijzigd; de teller leest uitsluitend
  `verified` runs server-side. Anti-farm: de bestaande contract-limiet
  (max 20 ranked runs/dag) + per-dag-plafond hierboven.

## US-08 — Risicolijn / rails-keuze (track-model v2: vertakkende route)

**Als** speler, **wil ik** op sommige tracks kunnen kiezen tussen een
veilige, lange lijn en een korte risicolijn (binnendoor, strak langs de
muur/grind), **zodat** hard rijden echte afwegingen vraagt — meer dan
alleen "rem ik op tijd?" — net als de risicoplek waar de één zweert bij
vasthouden en de ander bij remmen.

**MoSCoW:** Could Have als experiment; **Won't Have** in de v1-tracks.
Dit is de enige story die de sim en het track-model zelf wijzigt en is
daarmee het grootste technische risico van de backlog.
**Afhankelijkheden:** fundering + fairness-gate (v1-modell); daarna:
sim-versiebeheer + golden replays (§8 plan) en replay-versiebeheer in
ghost-links. Blokkeert deels US-09 (editor hoort v2-tracks te kunnen
tekenen) — of US-09 start expliciet op model v1.

**Kernvraag vooraf (besluit vereist vóór bouw):** hoe kiest de speler een
tak met één knop en nul nieuwe inputs? Twee kandidaten, één kiezen:

1. **Snelheid kiest de tak:** wie de splitsing in-/uitgeremd binnenrijdt,
   komt automatisch op de bijbehorende lijn terecht (vasthouden =
   risicolijn, loslaten = veilig). Inputs blijven `[{t,a}]`, replay blijft
   compatibel in vorm.
2. **Keuze vóór de start:** toggle op het startscherm (safe/risky), vastgelegd
   in de replay-metadata. Simpeler, maar de keuze gebeurt niet onder het
   rijden en kan als "instelling" voelen.

Aanbeveling: variante 1 testen in een spike; variante 2 alleen als
toegankelijkheids-optie. Zonder dit besluit geen acceptatiecriteria hieronder.

**Acceptatiecriteria:**

- [ ] Een track-model-v2-track heeft één splitsing met twee takken die
  later weer samenkomen; beide takken zijn finishbaar en fysiek berijdbaar
  met de bestaande één-knops-besturing (heading-model, geen nieuwe input).
- [ ] De gekozen tak volgt deterministisch uit de input-replay (v1:
  binnenrijden-snelheid; v2: startwissel + versieveld) — dezelfde inputs
  leveren altijd dezelfde tak, dezelfde tijd en dezelfde `route_id` op,
  in browser, Node en Worker-her-simulatie.
- [ ] De fairness-gate geldt per tak: op de risicolijn wint de rem-curve-AI
  van altijd-vasthouden, én de snelste veilige lijn is nooit strikt slechter
  dan een foutloze risicolijn met onmogelijke precisie (geen verplichte
  pixel-perfect route); `test-sim.js` draait beide checks per tak.
- [ ] Elke v2-run slaat `sim_version`, `track_version` en `route_id` op;
  borden (globaal/vrienden/divisie) scheiden v1- en v2-runs expliciet —
  nooit gemengd ranken. Ghost-links dragen `?v=<simversie>` en oudere
  versies blijven racen tegen hun eigen sim (golden replays, plan §8).
- [ ] De HUD toont bij de splitsing een "RISICO → / VEILIG" hint en na de
  finish welke lijn ("risicolijn gereden, +0,31 t.o.v. je beste veilig")
  — feedback voegt geen physics-bonus toe (determinisme).
- [ ] PB-ghost, Last-run en dagwinnaar-ghost van vóór de v2-migratie
  blijven geldig en speelbaar; een v1-PB wordt nooit stilzwijgend met een
  v2-tijd vergeleken.
- [ ] V2-tracks komen pas in de dagelijkse rotatie na de `status='approved'`
  curatie uit het contract (`tracks.status`) en na het slagen van de
  abuse-/fairness-bot per tak.

**Benodigde backend/API-wijzigingen:**

- Contract: `tracks` krijgt `track_version` (nu alleen
  `generator_version='v1'`) en een route-graaf i.p.v. één spline
  (`routes:[{id, points, kind:'safe'|'risky'}]`, splitsingspunt op index).
  `GET /tracks/today` en `GET /tracks?day=` geven beide versies terug;
  oude dagen blijven v1.
- `runs` krijgt `sim_version`, `route_id` (afgeleid server-side uit de
  hersimulatie, nooit client-aangeleverd). `POST /run-upload` accepteert
  inputs ongewijzigd; de server simuleert met de bij de track passende
  sim-versie (`sim.js` met versie-parameter of aparte build) en zet
  `verified_time_ms` + `route_id` pas na succes.
- `POST /run-start` response voegt `sim_version` + `track_version` toe
  zodat de client exact de juiste sim laadt en het juiste token aanmaakt.
- `GET /leaderboard` uitbreiden met filter `route=any|safe|risky` en
  default `route=any` gescheiden per `sim_version`; response-velden
  `route_id`, `sim_version`.
- `GET /runs/:run_id/replay` (US-02) geeft `sim_version`/`route_id` mee;
  ghost-link-codec (`ghost-link.js`) krijgt een versie-prefix zodat v1- en
  v2-links naast elkaar bestaan (oude links blijven ~500 tekens werken).
- `claimed_time_ms` blijft onbetrouwbaar; plausibility-checks ongewijzigd,
  behalve dat de span/range per trackversie uit de track zelf komt
  (contract §4: 15–120 s) i.p.v. hard gecodeerd.

## US-09 — Track-editor met community-tracks

**Als** creatieve speler, **wil ik** zelf tracks bouwen, ze laten testen
en delen met de community (met eigen bord), **zodat** er verse content
is naast de dagelijkse generator en spelers elkaars vondsten kunnen racen.

**MoSCoW:** Could Have (na US-08-besluit of expliciet op model v1);
**Won't Have** voor de dagelijkse rotatie in v1.
**Afhankelijkheden:** fundering; de abuse-/fairness-bot uit plan §3/§5
(rem-AI vs altijd-vasthouden) als poortwachter; track-schema uit het
contract (`tracks`: seed, generator_version, feel_label, status,
accent_color). US-08 bepaalt of de editor takken (v2) ook kan tekenen.

**Acceptatiecriteria:**

- [ ] Ik kan in een editor een track tekenen/bouwen (spline-punten,
  breedte/grind, checkpoints, feel-label, accentkleur), direct proefrijden
  met de bestaande sim, en hem opslaan als draft (alleen voor mij).
- [ ] Opslaan valideert server-side: geldig schema, begrensde grootte/
  punt-aantal, gesloten finishbare lus, run-duur binnen 15–120 s, en de
  fairness-bot keurt hem af als altijd-vasthouden de rem-curve-AI verslaat
  (zelfde gate als de 14 officiële tracks, nu als harde afwijzing).
- [ ] Pas na "publiceren" (status `draft → pending_review → approved` of
  `community`, zie API hieronder) is een track vindbaar/racebaar voor
  anderen; drafts zijn nooit openbaar.
- [ ] Elke gepubliceerde track heeft een eigen bord (beste verified tijd
  per speler) en een deelbare link (`?track=<id>&ghost=<code>` gecombineerd,
  of `?day=`-achtige parameter), en kan niet in de dagelijkse rotatie
  uithalen tenzij een curator hem als `approved` bestempelt (contract-schema).
- [ ] Ik kan mijn track bewerken/terugtrekken; bewerken na publicatie
  maakt een nieuwe versie en reset dat bord eerlijk (oude tijden blijven
  als archief onder de oude versie zichtbaar, niet gemengd).
- [ ] Meldingen/rapportage: spelers kunnen een track rapporteren
  (onbespeelbaar/foei/lelijk als troll) en de maker blokkeren; gerapporteerde
  tracks verdwijnen uit de feed tot beoordeling.
- [ ] Runs op community-tracks gebruiken dezelfde `/run-start` →
  `/run-upload`-flow en teller-regels, maar tellen niet mee voor
  dagborden, divisies of seizoenen (expliciet in de UI gelabeld).

**Benodigde backend/API-wijzigingen:**

- Nieuw: `POST /tracks/drafts` (body: track-JSON volgens schema),
  `PUT /tracks/drafts/:id`, `POST /tracks/drafts/:id/submit`
  (activeert validatie + fairness-bot → response `{status, reasons[]}`),
  `GET /tracks?status=community|approved&author=...`,
  `GET /tracks/:id`, `POST /tracks/:id/report`.
- Nieuwe tabel `community_tracks(id, author_id, version, track_json,
  feel_label, accent_color, status, fairness_result, created_at)` naast de
  bestaande `tracks`-tabel (contract §9); `runs.track_id` generaliseren
  zodat een run óf op een dag-track (`day`) óf op een community-track
  (`track_id`) kan staan.
- Validatie/fairness-job server-side: simuleert de track met `sim.js`
  (rem-AI + altijd-vasthouden + abuse-bot, plan §3) vóór `approved`;
  rejection-redenen worden naar de maker teruggespeeld (UI-tekst, geen
  stacktraces).
- `/run-start` accepteert optioneel `track_id` (community) naast het
  dag-token; response bevat naast `seed`/`generator_version` voortaan ook
  de volledige track-JSON + `track_version` (US-08), omdat community-
  tracks geen seed-only reproducing hebben.
- `GET /leaderboard?type=track&track_id=...` (uitbreiding contract §5);
  dag-/divisie-borden filteren community-runs er expliciet uit.
- Rate limits: extra limiet op draft-aanmaak/publish per dag tegen spam;
  bestaande run-limieten (20/dag) gelden ook hier.

## US-10 — Async toernooien (paar dagen)

**Als** competitieve speler, **wil ik** meedoen aan een toernooi dat een
paar dagen duurt — elke dag een andere track, async, zonder tegelijk
online te hoeven zijn — **zodat** er een evenementgevoel is dat groter is
dan één dag maar kleiner en overzichtelijker dan een heel seizoen.

**MoSCoW:** Could Have voor v1; Should Have zodra US-01 + US-05 bewezen zijn.
**Afhankelijkheden:** US-01 (inschrijven/borden) en de puntenlogica uit
US-05; US-02 (ghost van tegenstanders per ronde); server-verificatie van de
fundering (bij toernooien strikter: zie hieronder).

**Acceptatiecriteria:**

- [ ] Een toernooi heeft een inschrijvingsvenster, een vast schema van
  bv. 3 dagen met elk één (dag-)track, en een einddatum (UTC); inschrijven
  kan tot de start, daarna niet meer.
- [ ] Per toernooidag telt mijn beste verified run; het klassement is de
  som van dag-rangen/punten (zelfde all-round logica als US-05), met
  tiebreak op totale tijd en daarna vroegste finish.
- [ ] Ik kan tegen de ghost van medespelers uit hetzelfde toernooi racen
  (US-02/US-03-techniek), maar er is géén live matchmaking of gelijktijdige
  aanwezigheid vereist — "async" is de kern.
- [ ] De top van het toernooi wordt extra geverifieerd (server re-sim van
  álle podium-runs + steekproeven, plan §9 fase 2) vóór de eindstand
  definitief wordt; verdachte runs worden `pending` tot die controle klaar is.
- [ ] Prijzen zijn cosmetisch (badge/item uit US-06-entitlements) en worden
  automatisch toegekend aan de winnaars; deelname is gratis en er worden
  nooit extra ranked pogingen of sneller-materiaal verkocht als "voordeel".
- [ ] Wie zich inschrijft maar niet rijdt, staat onderaan zonder straf;
  wie zich terugtrekt, verdwijnt van het live bord maar blijft in het archief.

**Benodigde backend/API-wijzigingen:**

- Nieuw: `tournaments(id, name, starts_at, ends_at, status, track_days[])`,
  `tournament_entries(tournament_id, user_id, registered_at, withdrawn_at)`.
- Nieuw: `POST /tournaments/:id/join`, `DELETE /tournaments/:id/join`,
  `GET /tournaments/current`, `GET /tournaments/:id/standings`.
- `GET /leaderboard?type=tournament&tournament_id=...` (uitbreiding
  contract §5) met per rij `points`, `total_time_ms`, `day_ranks`.
- `/run-start` accepteert een server-gevalideerde toernooi-context: het
  token koppelt de run aan tournament + dag; `/run-upload` rekent punten
  server-side uit (nooit client-gestuurd). Zonder geldig token of buiten
  het toernooi-venster telt de run niet mee voor het toernooi.
- Extra verificatie-job: bij de afsluiting alle podium-runs hersimuleren
  met `sim.js` en pas daarna `final_standings` vastleggen + entitlements
  verlenen. Rate limits ongewijzigd (20 ranked runs/dag overdag, gedeeld
  met dagborden — communiceren in de UI).

## US-11 — Aankopen met echt geld (store IAP via TWA/Capacitor)

**Als** betalende speler, **wil ik** met echt geld cosmetische items
kunnen kopen in de winkel (en mijn aankopen kunnen herstellen), **zodat**
ik de makers steun en direct toegang heb tot skins/trails/thema's —
zonder ooit sneller, eerlijker of hoger gerangschikt te worden dan
spelers die niets kopen.

**MoSCoW:** **Won't Have** in de browser-MVP (validatie via URL/PWA);
**Must Have** vóór een Google Play-/App Store-release met monetisatie.
**Afhankelijkheden:** US-06-entitlements (server-authoritatief bezit) —
browser-webbilling is **niet** de store-route: de README-route is
Google Play via **TWA (Bubblewrap)** en iOS later via **Capacitor**, en
daarbij horen store-IAP (Play Billing / StoreKit) i.p.v. web-betaallinks.
Contract-plan §8 noemt RevenueCat als brug naar `entitlements` (webhook);
die keuze hier overnemen, niet opnieuw uitvinden.

**Huidige stand (audit):** de wallet (`neonlap_wallet`, coins per finish +
schoon/PB-bonus) en de Garage-catalogus (Arrow/Comet gratis,
Viper/Falcon op mijlpalen, Phantom 150c, Aurum 400c) zijn volledig
client-side en cosmetisch. Dat is bewust zo gebouwd — scores zijn ervan
losgekoppeld — maar een client-side wallet is per definitie onbetrouwbaar
als er echt geld aan hangt. US-11 migreert bezit + saldo daarom naar de server
en maakt van de client alleen een cache.

**Acceptatiecriteria:**

- [ ] In de wrapper-app (TWA op Android, Capacitor op iOS) toont de winkel
  echte prijzen in de lokale valuta van de store-account-catalogus;
  in de kale browser-PWA is de winkel "binnenkort" (geen web-IAP omzeilen
  van store-regels, geen grijze betaallinks).
- [ ] Een aankoop verloopt via de store (Play Billing/StoreKit, al dan niet
  via RevenueCat) en wordt pas als bezit gehonoreerd na server-validatie
  van het store-bewijs + webhook naar `entitlements`; de client beslist
  nooit zelf wat ik "heb gekocht".
- [ ] "**Herstel aankopen**" (vereist door de stores) herstelt alle items
  op elk toestel na inloggen (Google-login uit de fundering); items zijn
  account-gebonden, niet toestel-gebonden.
- [ ] Refunds/restituties (webhook) trekken het item weer in — behalve de
  coin-waarde van al uitgegeven saldo (geen negatieve balansen, geen
  speciale straffen).
- [ ] Coins blijven earnable in het spel (bestaande verdienregels) en zijn
  nooit nodig om competitief mee te doen; gekochte items zijn cosmetisch
  met dezelfde physics, en een betaalde wagen geeft géén bord-,
  divisie- of toernooi-voordeel (incl. geen extra ranked pogingen).
- [ ] Prijzen, "te koop tot", zeldzaamheid en wat een item doet staan
  vóór aankoop duidelijk in de UI; geen dark patterns, geen popups
  op het finishscherm (plan §7: geen agressieve result-screen-popups).
- [ ] Bij offline/falen van de store blijft het spel volledig speelbaar;
  aankopen zijn nooit nodig om te finishen, deel te nemen of ghosts op te slaan.
- [ ] De bestaande gratis/mijlpaal-wagens blijven gratis; bestaande
  client-side coin-saldi worden bij de migratie éénmalig server-side
  overgenomen (geen verlies, geen duplicaat bij opnieuw inloggen).

**Benodigde backend/API-wijzigingen:**

- Nieuw: `GET /store/catalog` (producten: `product_id`, type
  `consumable|non_consumable`, prijsinfo lokaal door de client uit de store-SDK
  gehaald — de server slaat alleen de canonieke product-definitie op),
  `POST /purchases/verify {provider:'play'|'appstore'|'revenuecat',
  product_id, receipt/purchase_token}` → valideert bij de provider en
  schrijft `entitlements(user_id, item_id, source='purchase', granted_at)`,
  `POST /store/restore` (her-validatie van alle store-aankopen van deze user).
- Webhook-endpoint voor RevenueCat/Play/StoreKit-notificaties
  (aankoop, refund, verlenging) → zelfde `entitlements`-tabel; de client
  doet nooit aan "lokaal ontgrendelen op vertrouwen" (huidige
  `neonlap_wallet`-logica wordt alleen nog cache van de serverstand).
- `GET /me/entitlements` + `GET /me/wallet` (uit US-06) worden leidend;
  cache-afwijking → server wint. Coins krijgen een server-tabel
  (`wallet_transactions`) met de bestaande verdienregels als enige bron
  van credits (finish/schoon/PB) — de client stuurt nooit saldo.
- Nieuw: `POST /webhooks/store` (handtekeningvalidatie, idempotent),
  migratie om `neonlap_wallet` éénmalig te importeren met een
  `migrated_at`-markering per user (voorkomt dubbeltelling).
- `/run-start`/`/run-upload`/`/leaderboard` blijven **volledig ongewijzigd
  en onafhankelijk** van aankopen — een bewuste architectuur-eis: geen
  enkel commercieel veld in de competitie-API's.

---

## Voorgestelde bouwvolgorde

Volgorde = waarde per risico. Eerst eerlijk + betrouwbaar, dan sociaal
goedkoop, dan competitie-infrastructuur, dan content-experimenten, en
geld pas als de store-wrapper er is. De fundering is geen story maar
wel stap 0 — niets hierboven werkt zonder verified runs.

| Fase | Inhoud | Waarom deze plek |
|---|---|---|
| **0. Fundering** | 6 oneerlijke tracks fixen + fairness-gate hard; backend-koppeling (`/me`, `/tracks/today`, `/run-start`, `/run-upload`); server re-sim met `sim.js`; `/leaderboard` global/region/friends | Blocker uit README: geen bord lanceren waar altijd-vasthouden wint. Alles daarna leest uit dezelfde verified `runs`. |
| **1. Goedkope motivatie** | US-04 percentiel → US-02 dagwinnaar-ghost → US-01 vrienden-mini-league | Percentiel is een afgeleide van rang+totaal (bijna gratis). Dagwinnaar-ghost hergebruikt opgeslagen inputs (US-02 levert ook het replay-endpoint dat US-03 nodig heeft). Vrienden-league is de retention-kern, maar vraagt invite/lidmaatschap-flow — daarom ná de twee goedkopere stappen. |
| **2. Persoonlijk duel** | US-03 persoonlijke rivaal | Hergebruikt US-02's replay-endpoint; zinvol pas met genoeg verified spelers om eerlijk te matchen. |
| **3. Competitie-ritme** | US-05 wekelijkse divisies → US-06 seizoenen | Divisies introduceren weekpunten + promotie-top-5; seizoenen pas na één bewezen divisiecyclus (reset, badges, thema via server-entitlements). |
| **4. Evenementen** | US-10 async toernooien; US-07 community-doelen (parallel kan) | Beide hergebruiken punten-/tellogica uit fase 3. Toernooien zijn een compacte variant op divisies, met extra verificatie van podium-runs; community-doelen kunnen tussendoor als engagement-haakje zodra server-entitlements (US-06) draaien — beloning is gratis. |
| **5. Content-experimenten** | US-08 spike (risicolijn-besluit + sim-versiebeheer) → pas daarna US-09 track-editor | US-08 is het enige sim-breaking item: eerst besluiten hoe één knop een tak kiest, golden replays + versiebeheer bouwen, fairness per tak bewijzen. De editor (US-09) tekent daarna óf v2-takken óf expliciet v1 — niet andersom. Beide zijn bewust buiten de dagelijkse rotatie tot de bots ze goedkeuren. |
| **6. Geld** | US-11 store-IAP (TWA/Capacitor + Play Billing/StoreKit + server-entitlements) | Pas als de wrapper en `GET /me/entitlements` (US-06) er zijn; de client-side wallet wordt dan cache. Bewust losgekoppeld van de competitie-API's — aankopen raken nooit een bord. |

**Samenvattend:** 0 → 4 → 2 → 1 → 3 → 5 → 6 → 10 → 7 → 8 → 9 → 11
(m.a.w. eerst fundering, dan percentiel + dagwinnaar + vrienden,
rivaal, divisies/seizoenen, toernooien/community, daarna pas
risicolijn/editor en als laatste echt geld).


## US-12 — Community-auto's insturen (ontwerpen in de store)

**Als** speler, **wil ik** mijn eigen auto-ontwerp (naam, kleuren, vorm)
insturen en aangeboden krijgen in de garage/store, **zodat** ik met een
eigen gecreëerde wagen kan rijden en anderen met de mijne.

Status nu: client-only delen werkt al. In de garage maak/spaar je een
ontwerp (`web/car-design.js`, code `car1.…`, vorm genormaliseerd op de
vaste 11,6×7,4 bounding box), deel je hem als code of via
`&cardesign=` in een ghost-link, en anderen importeren hem als
community-auto in hun garage. Wat nog ontbreekt: een echte feed.

Acceptatiecriteria:
- [ ] Een speler kan een ontwerp insturen (`POST /car-designs`) met
      optionele screenshot/preview; de server valideert met dezelfde
      regels als `car-design.js` (3–20 punten, finite coördinaten,
      normalisatie naar de vaste bounding box, kleurformaat, naam ≤16).
- [ ] Ingestuurde ontwerpen komen in een moderatie-wachtrij; pas na
      goedkeuring zijn ze openbaar. Afgekeurde ontwerpen krijgen een
      reden terug aan de inzender.
- [ ] Goedgekeurde ontwerpen verschijnen in de garage-store van élke
      speler (sectie "Community"), met auteursnaam; spelers kunnen ze
      selecteren, favorieten geven en een ontwerp rapporteren (takedown).
- [ ] Eerlijkheidsgarantie blijft: de server én client accepteren alleen
      de genormaliseerde vorm; physics/collisions/router in `sim.js`
      kennen geen auto-afhankelijke parameters — een carrosserie kan
      dus nooit sneller/groter/sterker zijn. Dit wordt in de Worker-tests
      vastgelegd (zelfde replay ⇒ zelfde tijd, ongeacht het ontwerp).
- [ ] Auteursrechten: insturen = licentie aan de uitgever om het ontwerp
      in de store te tonen/te verkopen; een verwijderknop voor eigen
      ontwerpen haalt ze ook uit de openbare feed.
- [ ] Uitgelichte ontwerpen kunnen (later) als unlock/cosmetic in
      seizoenen/community-doelen gebruikt worden (zie US-06/US-07).

Prioriteit: Should-have (na de fundering). Afhankelijkheden: backend
fundering (D1 + auth), server-side validatie hergebruikt
`NeonCarDesign.normalize`, asset-moderatie. Echte community-moderatie
vereist rapportage + menselijke/tool-review vóór publicatie.
