# Godot, een andere engine, of HTML/PWA? — beslisgids voor Neon Lap

## Kort antwoord voor dit spel

**HTML/PWA is nu de juiste keuze.** Neon Lap is 2D, heeft één knop, korte runs
(20–50s), geen 3D of zware physics, en het verspreidingsmodel is een
challenge-link die iedereen meteen opent. Dat is precies het profiel waarin
HTML wint. Godot (of Unity/Defold) wordt pas beter als je een van de
"wisseltriggers" hieronder bewust nodig hebt — niet eerder.

De sim (`../web/sim.js`) is bewust engine-neutraal: deterministisch, fixed
timestep, input-only replay. Tracks (JSON), backend-contract en share-flow
zijn ook al engine-neutraal. Een latere overstap kost dus vooral de
presentatielaag (rendering/input), niet je hele spel.

## De beslisboom (5 vragen)

1. **Is de kernloop deelbaar als link?** (Wordle-model: vriend opent link,
   speelt binnen 5 seconden.) → **HTML/PWA.** Installatie-frictie kost je
   het merendeel van je doelgroep vóór de eerste run.
2. **Blijft het 2D met simpele physics?** (Canvas haalt 60fps op een halve
   telefoon, jij doet ~3k sim-stappen per run.) → **HTML blijft prima.**
   Pas bij 3D, duizenden particles per frame of complexe physics heb je een
   engine nodig.
3. **Moet het dag 1 in de stores met native diensten?** (store-IAP,
   ads-SDK's met hoge eCPM, push, Game Center/Play Games, achievements.)
   → engine of wrapper (Capacitor/TWA) overwegen. Zonder die eis: URL eerst.
4. **Speelt het team al in een engine/taal?** (GDScript, C#, Lua…)
   → dat wint het altijd van "de beste engine op papier". Snelheid van maken
   > theoretische architectuur.
5. **Zijn er platform-eisen?** (console, Steam-desktop met native features,
   VR, zware offline content) → engine. Een browsergame doet geen console.

Vijf keer "HTML-kant" = HTML. Eén harde engine-eis (3, 5, of echte 3D) =
engine of wrapper.

## Vergelijking op de criteria die ertoe doen

| Criterium | HTML/PWA (nu) | Godot 4 | Andere engines |
|---|---|---|---|
| **Tijd tot eerste speler** | seconden (link openen) | APK/AAB bouwen + installeren | idem, vaak zwaarder |
| **Distributie** | URL, QR, social unfurl, "Add to Home Screen" | Store-upload of sideload | Store-upload |
| **Store-routes** | Play via TWA (Bubblewrap); Apple via Capacitor (review-risico 4.2) | Directe AAB/IPA-export, maar SDK/signing/setup zelf doen | Unity/Unreal: volwassen store-pipeline |
| **Performance** | Canvas 2D: ruim voldoende voor 2D top-down; plafonds bij honderden actieve sprites/particles met schaduwen | Native-feel, GPU-flair, particles/shaders uit de editor | Unity/Unreal het zwaarst; Defold verrassend licht (2D) |
| **Fysica/gameplay-complexiteit** | Eigen sim (jullie situatie: deterministische 1-knop-fysica — perfect) | Ingebouwde physics-scenes, animatie, particles | Idem, Unity-ecosysteem het grootst |
| **Typeveiligheid van de sim** | JS overal (browser/Node/Worker) — server-verificatie gratis | GDScript in de client; server-verificatie = headless Godot (zwaar) | C# (Unity) server-side lastiger |
| **Iteratiesnelheid** | Bestand aanpassen, herladen, link delen. Geen build | Editor + exportstappen | Langste buildketen (Unity) |
| **Toegang op zwakke devices** | Draait op elke browser | APK-grootte/specificaties tellen mee | Idem |
| **Monetisatie (nu)** | Geen ads/IAP nodig voor validatie | Ads/IAP pas relevant na validatie | Zelfde |
| **Monetisatie (later)** | Web-billing i.p.v. store-IAP; store-IAP pas via wrapper | Volledige store-IAP/ads | Idem |
| **Risico's** | iOS-PWA-beperkingen (push beperkt), geen Play Integrity | Toolchain-setup (hier: Godot + Android SDK ontbraken, spel kwam nooit van de grond) | Unity: kosten/licentie-weer; Unreal: overkill |

## Wanneer wisselt het advies?

Wissel (of wrap/or) als een van deze **gemeten** triggers echt aan de orde is:

- **Performance:** `< 55 fps` op je doeltelefoon bij de uiteindelijke
  contentdichtheid, of tap→tick-latency voelt traag (test op echt toestel).
- **Inhoud:** 3D, zware shaders/particles, honderden gelijktijdige objecten,
  of gameplay die een scene-/physicseditor nodig maakt.
- **Platform:** launch moet dag 1 in Play/App Store mét IAP/ads-SDK/push —
  of console/Steam is een harde eis.
- **Team:** iemand in je team is 5× sneller in Godot/Unity dan in JS.

Niet als wisselreden: "het voelt professioneler", "HTML is minder echt", of
omdat een tutorial/engine populair is. Neon Lap heeft bewezen: de HTML-versie
speelt lekker en is in één sessie speelbaar geworden — de Godot-versie is in
weken niet gestart. Snelheid van leveren is een feature.

## Aanbevolen route voor Neon Lap

1. **Nu:** HTML/PWA afmaken en valideren via gedeelde links (dagelijkse
   challenge + PB-ghost-link). Dit is het goedkoopste bewijs dat het concept
   mensen vasthoudt.
2. **Als validatie slaagt:** dezelfde codebase wrappen — TWA voor Google Play,
   Capacitor voor iOS (vroeg testen vanwege Guideline 4.2).
3. **Alleen bij een trigger hierboven:** overstap overwegen. Godot is dan de
   logische kandidaat (2D-sterk, gratis, lichte exports, GDScript leert snel)
   — maar de JS-sim en tracks gaan mee als specificatie/referentie, dus die
   investering is niet weggegooid.
4. **Blijf de sim engine-neutraal houden** (`sim.js` alleen wiskunde, geen
   DOM/canvas). Dat is je verzekering: welke presentatielaag je ook kiest,
   de eerlijke racekern (deterministisch, replaybaar, server-verifieerbaar)
   blijft werken.

## Vuistregel

> Kies de engine op **distributie en inhoudscomplexiteit**, niet op
> graphics-ambitie. Eén knop + 2D + link-verspreiding = HTML wint.
> Native winkeldiensten, 3D of zware physics = engine wint.
