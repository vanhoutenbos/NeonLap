/*
 * Neon Lap — browser-runtime (HTML5 Canvas + PWA).
 * Sim in sim.js (deterministisch, fixed timestep); dit bestand doet alleen
 * rendering, input en HUD. Input wordt opgenomen als [{t:ms, a:0|1}] —
 * exact het backend-contract, dus runs uploaden kan later 1-op-1.
 */
(function () {
  "use strict";
  var Sim = window.NeonSim;
  var GhostLink = window.NeonGhostLink || null;
  var ShareCard = window.NeonShareCard || null;
  var Clip = window.NeonClip || null;
  var Api = window.NeonApi || null;
  var Cal = window.NeonTrackCalendar || null;
  var canvas = document.getElementById("cv");
  var ctx = canvas.getContext("2d");

  var el = {
    dayLabel: document.getElementById("dayLabel"),
    raceVariantLabel: document.getElementById("raceVariantLabel"),
    pbPill: document.getElementById("pbpill"),
    delta: document.getElementById("deltaLabel"),
    timer: document.getElementById("timerLabel"),
    brakeWarn: document.getElementById("brakeWarn"),
    hint: document.getElementById("hint"),
    progPlayer: document.getElementById("progressPlayer"),
    progGhost: document.getElementById("progressGhost"),
    missions: document.getElementById("missions"),
    langSelect: document.getElementById("langSelect"),
    pauseLangSelect: document.getElementById("pauseLangSelect"),
    soundBtn: document.getElementById("soundBtn"),
    pauseSoundBtn: document.getElementById("pauseSoundBtn"),
    soundVolume: document.getElementById("soundVolume"),
    pauseSoundVolume: document.getElementById("pauseSoundVolume"),
    sectorLabel: document.getElementById("sectorLabel"),
    sectorCells: Array.prototype.slice.call(document.querySelectorAll("#sectorStrip .sector-cell")),
    sectorTimes: [document.getElementById("sectorTime0"), document.getElementById("sectorTime1"), document.getElementById("sectorTime2")],
    sectorDeltas: [document.getElementById("sectorDelta0"), document.getElementById("sectorDelta1"), document.getElementById("sectorDelta2")],
    pauseBtn: document.getElementById("pauseBtn"),
    pauseTime: document.getElementById("pauseTime"),
    pauseTrack: document.getElementById("pauseTrack"),
    error: document.getElementById("errorOverlay"),
    errorText: document.getElementById("errorText"),
    accountState: document.getElementById("accountState"),
    signInBtn: document.getElementById("signInBtn"),
    discordSignInBtn: document.getElementById("discordSignInBtn"),
    signOutBtn: document.getElementById("signOutBtn"),
    finishSignInBtn: document.getElementById("finishSignInBtn"),
    finishDiscordSignInBtn: document.getElementById("finishDiscordSignInBtn"),
    garageCarName: document.getElementById("garageCarName"),
    coinBalance: document.getElementById("coinBalance"),
    storeCoins: document.getElementById("storeCoins"),
    carGrid: document.getElementById("carGrid"),
    testList: document.getElementById("testList"),
    usernameInput: document.getElementById("usernameInput"),
    usernameSaveBtn: document.getElementById("usernameSaveBtn"),
    usernameStatus: document.getElementById("usernameStatus"),
    usernamePrompt: document.getElementById("usernamePrompt"),
    usernamePromptInput: document.getElementById("usernamePromptInput"),
    usernamePromptSaveBtn: document.getElementById("usernamePromptSaveBtn"),
    usernamePromptSkipBtn: document.getElementById("usernamePromptSkipBtn"),
    usernamePromptStatus: document.getElementById("usernamePromptStatus")
  };

  var I18n = window.NeonI18n || null;
  function t(key, params) { return I18n ? I18n.t(key, params) : key; }

  // ---------- staat ----------
  var trackIndex = null;      // track-id -> {file, seed, feel_label, accent_color, kind}
  var library = null;         // {tracks, normal:[ids], wacky:[ids]}
  var days = [];              // nav-datums: [gisteren, vandaag]
  var dayIdx = 0;
  var todayIdx = 1;    // index van "vandaag" in days[]
  var minNavIdx = 0;   // navigeren mag alleen tussen gisteren en vandaag
  var currentTrackId = null; // id van de geladen track (n1..n6 / w1..w3)
  var currentDateStr = null; // datum die de geladen track vertegenwoordigt
  var trackData = null, model = null, accent = "#00ffcc";
  var player = null, ghost = null, ghostAt = null, best = null;
  var mode = "idle";          // idle | loading | ready | racing | finished
  var raceActive = false;      // race route visible: inputs only count then
  var paused = false;          // pause overlay open: sim frozen
  var pressed = false, lastRecordedPressed = false;
  var launched = false;         // timer/sim lopen pas vanaf de eerste gas-input (eerste beweging)
  var activePointerId = null;   // alleen de eerste vinger dicteert gas/rem
  var restartArmed = false, restartArmTimer = null;
  var inputs = [];
  var trail = [], ghostTrail = [], particles = [];
  var camX = 0, camY = 0, camScale = 5;
  var W = 0, H = 0, DPR = 1;
  var lastTs = 0, accumulator = 0;
  var hintTimer = 0;
  var stats = null;             // {attempts, finishes, pbSet, clean, aheadHalf} per track
  var halfChecked = false, wasAheadHalf = false;
  var lastFinish = null;        // {tSec, prevBestSec, isPB} voor re-render na taalwissel
  var lastRun = null;           // vorige finish (voor "Last run"-ghost)
  var ghostLinkRun = null;      // ghost uit een ?ghost=-link (geverifieerd via simulate)
  var ghostLinkName = "GHOST";
  var prevDeltaSign = 0, lastOvertakeTick = -9999;
  var ghostSource = "pb";       // pb | last | off
  try { var gs = localStorage.getItem("neonlap_ghost_source"); if (gs === "last" || gs === "off" || gs === "chase") ghostSource = gs; } catch (e) {}
  var ghostLabelText = "PB";
  var variant = null;           // rare-friday variant: "mirror" | "night" | null
  var trackSource = "local";    // local (offline/dev) | server (API-spline)
  var sessionUser = null;       // {display_name} via /me of cache
  var offlineProfile = false;   // token aanwezig maar /me onbereikbaar
  var runToken = null, runDay = null, runSeq = 0;
  var submitState = null;       // {key, detail?, message?}
  var devGhostRun = null;       // meegeleverde dev-ghost (eerste tegenstander)
  var styleCount = 0, lastStyleTick = -99999;
  var clipBlob = null;          // opgenomen run-clip (WebM) van de laatste finish
  var ghostCarId = "arrow";     // wagen waarmee de ghost rijdt (uit PB/last/link)
  var ghostLinkCarId = null;    // wagen uit een ?ghost=-link (&car=)
  var storeOpen = false;        // garage view visible
  var testOpen = false;
  var practiceTrackActive = false;
  // 3 sectors (F1-style): S1 at 1/3, S2 at 2/3, S3 at finish.
  var SECTOR_FRACS = [1 / 3, 2 / 3, 1];
  var sectorGhostTimes = null, sectorPlayerTimes = [null, null, null], sectorHideTimer = null;
  var audioCtx = null;
  var soundOn = true;
  try { soundOn = localStorage.getItem("neonlap_sound") !== "off"; } catch (e) {}
  var soundVolume = 100;
  try { soundVolume = Math.max(0, Math.min(100, Number(localStorage.getItem("neonlap_sound_volume") || 100))); } catch (e) {}

  // ---------- Drive style (hidden experimental) ----------
  var DRIVE_STYLE_KEY = "neonlap_drive_style";
  var DEV_DRIVE_STYLE_IDS = ["brake", "coast", "soft_brake"];
  function normalizeDriveStyle(id) { return DEV_DRIVE_STYLE_IDS.indexOf(id) >= 0 ? id : "brake"; }
  function getDriveStyle() { try { return normalizeDriveStyle(localStorage.getItem(DRIVE_STYLE_KEY) || "brake"); } catch (e) { return "brake"; } }
  function hasDevDriveStylesFlag() {
    try {
      if (localStorage.getItem("neonlap_dev_drive_styles") === "1") return true;
      var p = new URLSearchParams(window.location.search);
      if (p.get("devstyles") === "1" || p.get("dev") === "1") return true;
    } catch (e) {}
    return false;
  }
  function isDevDriveStylesEnabled() { return hasDevDriveStylesFlag(); }
  function canUseDriveStyle(styleId) {
    styleId = normalizeDriveStyle(styleId);
    if (styleId === "brake") return true;
    return !!(window.NeonApp && window.NeonApp.devDriveStylesEnabled && window.NeonApp.devDriveStylesEnabled());
  }
  function effectiveDriveStyle() { var wanted = getDriveStyle(); return canUseDriveStyle(wanted) ? wanted : "brake"; }
  function setDriveStyle(id) { var next = normalizeDriveStyle(id); if (!canUseDriveStyle(next)) next = "brake"; try { localStorage.setItem(DRIVE_STYLE_KEY, next); } catch (e) {} return next; }
  function currentSimConfig() { return (Sim.makeConfig ? Sim.makeConfig(effectiveDriveStyle()) : Sim.CONFIG); }
  function isExperimentalDriveStyle() { return effectiveDriveStyle() !== "brake"; }

  function fmtTime(sec) {
    if (sec == null || !isFinite(sec)) return "--:--.--";
    var m = Math.floor(sec / 60), s = Math.floor(sec % 60), cs = Math.floor((sec - Math.floor(sec)) * 100);
    return m + ":" + (s < 10 ? "0" : "") + s + "." + (cs < 10 ? "0" : "") + cs;
  }
  function fmtDelta(sec) {
    if (Math.abs(sec) < 0.005) return "0.00";
    var sign = sec < 0 ? "-" : "+";
    return sign + Math.abs(sec).toFixed(2);
  }
  function driveStyleKeyPart() { var ds = effectiveDriveStyle(); return ds === "brake" ? "" : ("_" + ds); }
  function bestKey() { return "neonlap_best_" + currentTrackId + variantKey() + driveStyleKeyPart(); }
  function loadBest() {
    try {
      var raw = localStorage.getItem(bestKey());
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      // Nieuwe indeling: { d: <data>, s: <signature> }. De handtekening wordt
      // bij opslaan gezet (zie saveBest); bij laden vertrouwen we op de data
      // omdat de server bij het leaderboard sowieso opnieuw verifieert.
      if (parsed && parsed.d != null && parsed.s != null) return parsed.d;
      return parsed; // legacy ongesigneerde PB
    } catch (e) { return null; }
  }
  function saveBest() {
    try {
      var payload = best;
      if (signingKey) {
        initLocalSigningKey().then(function () {
          signLocal(payload).then(function (signed) {
            try { localStorage.setItem(bestKey(), JSON.stringify(signed)); } catch (e) {}
          });
        });
      } else {
        localStorage.setItem(bestKey(), JSON.stringify(payload));
      }
    } catch (e) {}
  }

  // ---------- statistieken + dagmissies (lokaal, per track) ----------
  function statsKey() { return trackData ? "neonlap_stats_" + currentTrackId + variantKey() + driveStyleKeyPart() : null; }
  function loadStats() {
    var def = { attempts: 0, finishes: 0, pbSet: 0, clean: 0, aheadHalf: 0, bestSegs: [null, null, null] };
    try {
      var raw = trackData && localStorage.getItem(statsKey());
      if (!raw) return def;
      var s = JSON.parse(raw);
      Object.keys(def).forEach(function (k) { if (typeof s[k] !== "number" && k !== "bestSegs") s[k] = def[k]; });
      if (!Array.isArray(s.bestSegs)) s.bestSegs = [null, null, null];
      if (s.bestSegs.length !== 3) {
        var b = [null, null, null];
        for (var i = 0; i < 3 && i < s.bestSegs.length; i++) if (typeof s.bestSegs[i] === "number") b[i] = s.bestSegs[i];
        s.bestSegs = b;
      }
      return s;
    } catch (e) { return def; }
  }
  function saveStats() { try { if (stats && statsKey()) localStorage.setItem(statsKey(), JSON.stringify(stats)); } catch (e) {} }

  function lastKey() { return trackData ? "neonlap_last_" + currentTrackId + variantKey() + driveStyleKeyPart() : null; }
  function loadLast() {
    try {
      var raw = trackData && localStorage.getItem(lastKey());
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function saveLast(run) {
    lastRun = run;
    try { if (lastKey()) localStorage.setItem(lastKey(), JSON.stringify(run)); } catch (e) {}
  }

  // ---------- wagens + garage/store (cosmetisch: physics blijft gelijk) ----------
  var CARS = [
    { id: "arrow",   name: "Arrow",   color: "#f5f7ff", glow: "#00ffcc", kind: "free" },
    { id: "comet",   name: "Comet",   color: "#ff5da2", glow: "#ff2e88", kind: "free" },
    { id: "viper",   name: "Viper",   color: "#3ae88a", glow: "#0aff7a", kind: "clean", need: 5 },
    { id: "falcon",  name: "Falcon",  color: "#ff9f43", glow: "#ffb347", kind: "finishes", need: 15 },
    { id: "phantom", name: "Phantom", color: "#8b7bff", glow: "#c4b5fd", kind: "coins", price: 150 },
    { id: "aurum",   name: "Aurum",   color: "#ffd23e", glow: "#ffe27a", kind: "coins", price: 400 }
  ];
  function carById(id) { for (var i = 0; i < CARS.length; i++) if (CARS[i].id === id) return CARS[i]; return null; }
  // Community-cars: eigen ontwerpen (cosmetisch; vorm altijd genormaliseerd op dezelfde bounding box)
  var CarDesign = window.NeonCarDesign || null;
  var customCars = [];
  try {
    var ccRaw = localStorage.getItem("neonlap_custom_cars");
    if (ccRaw) { var ccArr = JSON.parse(ccRaw); if (Array.isArray(ccArr)) ccArr.forEach(function (d) { if (d && d.id && Array.isArray(d.shape)) customCars.push(d); }); }
  } catch (e) {}
  function saveCustomCars() { try { localStorage.setItem("neonlap_custom_cars", JSON.stringify(customCars)); } catch (e) {} }
  function customCarById(id) { for (var i = 0; i < customCars.length; i++) if (customCars[i].id === id) return customCars[i]; return null; }
  function getCarDef(id) { return carById(id) || customCarById(id); }
  function addCustomCar(design, community) {
    if (!design || !design.id || !Array.isArray(design.shape)) return null;
    var existing = customCarById(design.id);
    if (existing) { existing.community = !!community; return existing; }
    if (customCars.length >= 24) customCars.shift();
    var d = { id: design.id, name: design.name || "Custom", color: design.color || "#f5f7ff", glow: design.glow || "#00ffcc", shape: design.shape, by: design.by || "", community: !!community };
    customCars.push(d); saveCustomCars();
    return d;
  }
  function importCarFromParam() {
    try {
      if (!CarDesign || typeof params === "undefined" || !params || !params.get("cardesign")) return null;
      var d = CarDesign.decode(params.get("cardesign"));
      return d ? addCustomCar(d, true) : null;
    } catch (e) { return null; }
  }
  var wallet = { coins: 0, finishes: 0, clean: 0, owned: ["arrow", "comet"], car: "arrow" };
  try {
    var wRaw = localStorage.getItem("neonlap_wallet");
    if (wRaw) {
      var w = JSON.parse(wRaw);
      ["coins", "finishes", "clean"].forEach(function (k) { if (typeof w[k] === "number" && w[k] >= 0) wallet[k] = w[k]; });
      if (Array.isArray(w.owned)) w.owned.forEach(function (id) { if (carById(id) && wallet.owned.indexOf(id) < 0) wallet.owned.push(id); });
      if (getCarDef(w.car)) wallet.car = w.car;
    }
  } catch (e) {}
  function saveWallet() { try { localStorage.setItem("neonlap_wallet", JSON.stringify(wallet)); } catch (e) {} }
  function ownsCar(id) { return wallet.owned.indexOf(id) >= 0 || !!customCarById(id); }
  function currentCarId() { return getCarDef(wallet.car) ? wallet.car : "arrow"; }
  function currentCar() { return getCarDef(currentCarId()); }
  function grantMilestones() {
    var changed = false;
    CARS.forEach(function (car) {
      if (ownsCar(car.id)) return;
      if (car.kind === "clean" && wallet.clean >= car.need) { wallet.owned.push(car.id); changed = true; }
      if (car.kind === "finishes" && wallet.finishes >= car.need) { wallet.owned.push(car.id); changed = true; }
    });
    if (changed) saveWallet();
    return changed;
  }
  grantMilestones();

  // Sectortijden van een run (ghost/PB) bepalen door hem headless te rijden.
  // skipTicks: aantal ticks voorsprong (chase-ghost start 18 ticks voor).
  function computeSectorTimes(run, skipTicks) {
    if (!run || !run.inputs || !model) return null;
    try {
      var st = Sim.createState(model), at = Sim.makeInputPlayer(run.inputs);
      var skip = skipTicks || 0, times = [null, null, null];
      var maxTick = Math.ceil(((run.timeMs || 300000) / 1000) * 60) + 120;
      while (!st.finished && st.tick < skip) Sim.step(st, at(st.tick * 1000 / 60), model);
      while (!st.finished && st.tick < maxTick) {
        Sim.step(st, at(st.tick * 1000 / 60), model);
        for (var i = 0; i < 2; i++) {
          if (times[i] == null && st.progress >= model.length * SECTOR_FRACS[i]) times[i] = st.tick - skip;
        }
        if (times[0] != null && times[1] != null) break;
      }
      if (st.finished) times[2] = st.tick - skip;
      return times;
    } catch (e) { return null; }
  }

  function fmtSectorTime(sec) {
    if (sec == null || !isFinite(sec)) return "—";
    if (sec >= 60) return fmtTime(sec);
    return sec.toFixed(2);
  }
  function resetSectorHud() {
    for (var i = 0; i < 3; i++) {
      if (el.sectorTimes[i]) el.sectorTimes[i].textContent = "—";
      if (el.sectorDeltas[i]) el.sectorDeltas[i].textContent = "";
      if (el.sectorCells[i]) el.sectorCells[i].classList.remove("faster", "slower");
    }
    if (sectorHideTimer) { clearTimeout(sectorHideTimer); sectorHideTimer = null; }
    if (el.sectorLabel) el.sectorLabel.className = "";
  }
  function setSectorHud(i, segSec, deltaSec) {
    if (el.sectorTimes[i]) el.sectorTimes[i].textContent = fmtSectorTime(segSec);
    if (el.sectorDeltas[i]) el.sectorDeltas[i].textContent = deltaSec == null ? "" : fmtDelta(deltaSec);
    if (el.sectorCells[i]) {
      el.sectorCells[i].classList.remove("faster", "slower");
      if (deltaSec != null) el.sectorCells[i].classList.add(deltaSec <= 0 ? "faster" : "slower");
    }
  }

  function showCallout(text, good) {
    if (!el.sectorLabel) return;
    el.sectorLabel.textContent = text;
    el.sectorLabel.className = "show " + (good ? "good" : "bad");
    if (sectorHideTimer) clearTimeout(sectorHideTimer);
    sectorHideTimer = setTimeout(function () { el.sectorLabel.className = ""; }, 2200);
  }
  function showSector(i, tick) {
    if (!sectorGhostTimes || sectorGhostTimes[i] == null) return;
    var d = (tick - sectorGhostTimes[i]) / 60;
    showCallout(t("sector", { n: i + 1, delta: fmtDelta(d) }), d <= 0);
    beep(d <= 0 ? 880 : 330, 0.07, "sine", 0, 0.06);
  }
  function checkSectors() {
    if (mode !== "racing" || !model) return;
    for (var i = 0; i < 2; i++) {
      if (sectorPlayerTimes[i] == null && player.progress >= model.length * SECTOR_FRACS[i]) {
        sectorPlayerTimes[i] = player.tick;
        var prev = i > 0 ? sectorPlayerTimes[i - 1] : 0;
        var segSec = (player.tick - prev) / 60;
        var deltaSec = (sectorGhostTimes && sectorGhostTimes[i] != null)
          ? (player.tick - sectorGhostTimes[i]) / 60 : null;
        setSectorHud(i, segSec, deltaSec);
        if (deltaSec != null) showSector(i, player.tick);
      }
    }
  }

  // ---------- geluids-juice (WebAudio, geen bestanden) ----------
  function ensureAudio() {
    if (!soundOn) return null;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      if (!masterGain) {
        masterGain = audioCtx.createGain();
        masterGain.connect(audioCtx.destination);
      }
      masterGain.gain.value = soundVolume / 100;
      return audioCtx;
    } catch (e) { return null; }
  }
  function beep(freq, dur, type, delay, vol) {
    var ac = ensureAudio();
    if (!ac) return;
    try {
      var t0 = ac.currentTime + (delay || 0);
      var osc = ac.createOscillator(), g = ac.createGain();
      osc.type = type || "sine"; osc.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.1, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(g); g.connect(masterGain);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    } catch (e) {}
  }
  // ---------- adaptief motorgeluid: gelaagd, met versnellingen ----------
  // Eén kale zaagtand klonk eentonig en irriteerde op langere runs. Nu een
  // kleine motor-opbouw: twee zachte zaagtanden (fundamental + harmonische),
  // een driehoek-sub voor body, een rustige ruislaag voor snelheid/wind en
  // twee langzame LFO's voor beweging. Bij elke versnelling zakt het toerental
  // even in en dempt het volume kort, zodat het patroon niet statisch voelt.
  var engineOsc = null, engineOsc2 = null, engineOsc3 = null, engineGain = null,
      engineFilter = null, engineLfo = null, engineLfoGain = null, masterGain = null,
      engineOscGain = null, engineSubGain = null, engineHarmGain = null,
      engineTrem = null, engineSweep = null, engineSweepGain = null,
      engineNoiseSrc = null, engineNoiseFilter = null, engineNoiseGain = null,
      enginePanner = null, engineNoiseBuf = null,
      engineLastGear = -1, engineShiftAt = 0, engineLastSf = 0, engineAccel = 0;

  function engineNoiseBuffer(ac) {
    if (engineNoiseBuf) return engineNoiseBuf;
    try {
      var seconds = 2;
      var len = Math.floor(ac.sampleRate * seconds);
      var buf = ac.createBuffer(1, len, ac.sampleRate);
      var data = buf.getChannelData(0);
      var last = 0;
      for (var i = 0; i < len; i++) {
        // Bruine ruis: minder sissend/hard dan witte ruis.
        last = last * 0.985 + (Math.random() * 2 - 1) * 0.015;
        data[i] = last * 6;
      }
      // Crossfade de staart naar het begin zodat de loop geen tik geeft.
      var fade = Math.floor(len * 0.06);
      for (var j = 0; j < fade; j++) {
        var mix = j / fade;
        data[len - fade + j] = data[len - fade + j] * (1 - mix) + data[j] * mix;
      }
      engineNoiseBuf = buf;
      return buf;
    } catch (e) { return null; }
  }

  function startEngineAudio() {
    var ac = ensureAudio();
    if (!ac || engineOsc) return;
    try {
      engineOsc = ac.createOscillator();
      engineOsc2 = ac.createOscillator();
      engineOsc3 = ac.createOscillator();
      engineOscGain = ac.createGain();
      engineSubGain = ac.createGain();
      engineHarmGain = ac.createGain();
      engineFilter = ac.createBiquadFilter();
      engineTrem = ac.createGain();
      engineGain = ac.createGain();
      engineLfo = ac.createOscillator();
      engineLfoGain = ac.createGain();
      engineSweep = ac.createOscillator();
      engineSweepGain = ac.createGain();
      engineNoiseSrc = ac.createBufferSource();
      engineNoiseFilter = ac.createBiquadFilter();
      engineNoiseGain = ac.createGain();

      engineOsc.type = "sawtooth";
      engineOsc.frequency.value = 68;
      engineOsc2.type = "triangle";
      engineOsc2.frequency.value = 34;
      engineOsc3.type = "sawtooth";
      engineOsc3.frequency.value = 136;
      engineOscGain.gain.value = 0.5;
      engineSubGain.gain.value = 0.85;
      engineHarmGain.gain.value = 0.1;

      engineFilter.type = "lowpass";
      engineFilter.frequency.value = 520;
      engineFilter.Q.value = 0.8; // geen schelle resonantiepiek

      engineTrem.gain.value = 0.92;
      engineGain.gain.value = 0;

      engineLfo.type = "sine";
      engineLfo.frequency.value = 4.2; // rustige motor-chug, snelheid varieert dit
      engineLfoGain.gain.value = 0.08;
      engineLfo.connect(engineLfoGain);
      engineLfoGain.connect(engineTrem.gain);

      engineSweep.type = "sine";
      engineSweep.frequency.value = 0.23; // langzame toonbeweging tegen eentonigheid
      engineSweepGain.gain.value = 75;
      engineSweep.connect(engineSweepGain);
      engineSweepGain.connect(engineFilter.frequency);

      var noise = engineNoiseBuffer(ac);
      if (noise) {
        engineNoiseSrc.buffer = noise;
        engineNoiseSrc.loop = true;
        engineNoiseFilter.type = "bandpass";
        engineNoiseFilter.frequency.value = 900;
        engineNoiseFilter.Q.value = 0.7;
        engineNoiseGain.gain.value = 0;
        engineNoiseSrc.connect(engineNoiseFilter);
        engineNoiseFilter.connect(engineNoiseGain);
        engineNoiseGain.connect(engineTrem);
      }

      engineOsc.connect(engineOscGain); engineOscGain.connect(engineFilter);
      engineOsc2.connect(engineSubGain); engineSubGain.connect(engineFilter);
      engineOsc3.connect(engineHarmGain); engineHarmGain.connect(engineFilter);
      engineFilter.connect(engineTrem);
      engineTrem.connect(engineGain);

      if (typeof ac.createStereoPanner === "function") {
        enginePanner = ac.createStereoPanner();
        enginePanner.pan.value = 0;
        engineGain.connect(enginePanner);
        enginePanner.connect(masterGain);
      } else {
        enginePanner = null;
        engineGain.connect(masterGain);
      }

      engineOsc.start(); engineOsc2.start(); engineOsc3.start();
      engineLfo.start(); engineSweep.start();
      if (noise) engineNoiseSrc.start();

      engineLastGear = -1;
      engineShiftAt = ac.currentTime;
      engineLastSf = 0;
      engineAccel = 0;
    } catch (e) {
      stopEngineAudio();
    }
  }

  function stopEngineAudio() {
    if (!engineOsc) return;
    try { engineOsc.stop(); engineOsc.disconnect(); } catch (e) {}
    try { if (engineOsc2) { engineOsc2.stop(); engineOsc2.disconnect(); } } catch (e) {}
    try { if (engineOsc3) { engineOsc3.stop(); engineOsc3.disconnect(); } } catch (e) {}
    try { if (engineNoiseSrc) { engineNoiseSrc.stop(); engineNoiseSrc.disconnect(); } } catch (e) {}
    try { if (engineLfo) { engineLfo.stop(); engineLfo.disconnect(); } } catch (e) {}
    try { if (engineSweep) { engineSweep.stop(); engineSweep.disconnect(); } } catch (e) {}
    try { if (enginePanner) enginePanner.disconnect(); } catch (e) {}
    [engineOscGain, engineSubGain, engineHarmGain, engineFilter, engineTrem,
      engineGain, engineLfoGain, engineSweepGain, engineNoiseFilter, engineNoiseGain]
      .forEach(function (node) { try { if (node) node.disconnect(); } catch (e) {} });
    engineOsc = null; engineOsc2 = null; engineOsc3 = null;
    engineOscGain = null; engineSubGain = null; engineHarmGain = null;
    engineGain = null; engineFilter = null; engineLfo = null; engineLfoGain = null;
    engineTrem = null; engineSweep = null; engineSweepGain = null;
    engineNoiseSrc = null; engineNoiseFilter = null; engineNoiseGain = null;
    enginePanner = null;
  }

  function updateEngineAudio() {
    if (!engineOsc || !engineGain || !audioCtx || !player) return;
    try {
      var sf = model ? Math.min(1, player.v / model.cfg.MAX_SPEED) : 0;
      var gearFloat = sf * 5, gear = Math.min(4, Math.floor(gearFloat));
      var rpm = sf >= 1 ? 1 : 0.3 + 0.7 * (gearFloat - gear); // zakt in bij elke shift
      var lead = ghost ? (player.progress - ghost.progress) / 60 : 0;
      lead = Math.max(-1, Math.min(1, lead));

      var delta = sf - engineLastSf;
      engineLastSf = sf;
      engineAccel = engineAccel * 0.86 + Math.max(-1, Math.min(1, delta * 90)) * 0.14;

      var tNow = audioCtx.currentTime;
      if (gear !== engineLastGear) {
        engineLastGear = gear;
        engineShiftAt = tNow;
      }
      // Korte dip na een schakelmoment: het toerental valt terug en pakt weer op.
      var shiftAge = tNow - engineShiftAt;
      var shiftDip = shiftAge < 0.22 ? 0.5 + 0.5 * (shiftAge / 0.22) : 1;

      var freq = 52 + rpm * 138 + gear * 7 + (pressed ? 8 : -6) + lead * 9 + engineAccel * 10;
      engineOsc.frequency.setTargetAtTime(freq, tNow, 0.055);
      if (engineOsc2) engineOsc2.frequency.setTargetAtTime(freq / 2, tNow, 0.055);
      if (engineOsc3) engineOsc3.frequency.setTargetAtTime(freq * 2.006, tNow, 0.055);

      var filterFreq = 360 + rpm * 520 + (pressed ? 260 : 0) + sf * 180 + engineAccel * 120;
      engineFilter.frequency.setTargetAtTime(filterFreq, tNow, 0.08);
      if (engineLfo) engineLfo.frequency.setTargetAtTime(3.6 + rpm * 2.2, tNow, 0.2);
      if (engineNoiseFilter) engineNoiseFilter.frequency.setTargetAtTime(700 + sf * 1100 + (pressed ? 250 : 0), tNow, 0.1);
      if (engineNoiseGain) {
        var gravel = player.surface === "gravel" ? 0.02 : 0;
        engineNoiseGain.gain.setTargetAtTime(0.006 + sf * 0.014 + gravel, tNow, 0.12);
      }

      var vol = 0.018 + rpm * 0.014 + sf * 0.010;
      var active = soundOn && mode === "racing";
      engineGain.gain.setTargetAtTime(active ? vol * shiftDip : 0, tNow, 0.08);

      if (enginePanner && model) {
        var pan = Math.max(-1, Math.min(1, player.lat / model.cfg.TRACK_HALF)) * 0.22;
        enginePanner.pan.setTargetAtTime(pan, tNow, 0.12);
      }
    } catch (e) {}
  }

  // ---------- zelfgemaakt deuntje (WebAudio, geen bestand = copyrightvrij) ----------
  // Warme loop in C: C-Am-F-G op 92 BPM. Pad + bas + zachte pluk-melodie
  // (C-pentatonisch, varieert elke 8 maten) + heel zachte kick/shaker.
  // Tijdens de race duikt de muziek iets weg onder het motorgeluid.
  // Start bij de eerste tik/toets (browsers verbieden autoplay-geluid) en
  // volgt de bestaande mute-knop hierboven.
  var musicGain = null, musicTimer = null, musicNextTime = 0, musicStep = 0, musicNoiseBuf = null;
  var MUSIC_SP16 = 60 / 92 / 4; // duur van één 16e noot bij 92 BPM
  var MUSIC_CHORDS = [[261.63, 329.63, 392.00], [220.00, 261.63, 329.63], [174.61, 220.00, 261.63], [196.00, 246.94, 293.66]]; // C Am F G
  var MUSIC_ROOTS = [130.81, 110.00, 87.31, 98.00];
  var MUSIC_SCALE = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25]; // C4 D4 E4 G4 A4 C5 D5 E5
  // Melodie als [16e-stap in 8 maten, schaalindex, lengte in stappen]. 0 = rust.
  var MUSIC_MELODY = [
    [0, 2, 4], [4, 3, 4], [8, 4, 4], [12, 3, 2], [14, 2, 2],
    [16, 4, 4], [20, 3, 4], [24, 2, 6],
    [32, 5, 4], [36, 4, 4], [40, 3, 8],
    [48, 3, 4], [52, 2, 4], [56, 1, 4], [60, 2, 4],
    [64, 4, 8], [72, 3, 4], [76, 2, 4],
    [80, 5, 8], [88, 4, 4], [92, 3, 4],
    [96, 2, 4], [100, 3, 4], [104, 4, 4], [108, 5, 8], [116, 3, 4], [120, 2, 4], [124, 1, 4]
  ];
  var musicMelodyAt = {};
  MUSIC_MELODY.forEach(function (n) { musicMelodyAt[n[0]] = n; });
  function musicNote(freq, t0, dur, type, vol, attack) {
    var ac = audioCtx; if (!ac || !musicGain) return;
    try {
      var osc = ac.createOscillator(), g = ac.createGain();
      osc.type = type; osc.frequency.value = freq;
      var a = attack || 0.015;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(musicGain);
      osc.start(t0); osc.stop(t0 + dur + 0.05);
    } catch (e) {}
  }
  function musicKick(t0) {
    var ac = audioCtx; if (!ac || !musicGain) return;
    try {
      var osc = ac.createOscillator(), g = ac.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(115, t0);
      osc.frequency.exponentialRampToValueAtTime(48, t0 + 0.12);
      g.gain.setValueAtTime(0.16, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
      osc.connect(g); g.connect(musicGain);
      osc.start(t0); osc.stop(t0 + 0.2);
    } catch (e) {}
  }
  function musicShaker(t0, vol) {
    var ac = audioCtx; if (!ac || !musicGain || !musicNoiseBuf) return;
    try {
      var src = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
      src.buffer = musicNoiseBuf;
      f.type = "highpass"; f.frequency.value = 6000;
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.06);
      src.connect(f); f.connect(g); g.connect(musicGain);
      src.start(t0); src.stop(t0 + 0.08);
    } catch (e) {}
  }
  function scheduleMusicStep(step, t0) {
    var bar = Math.floor(step / 16), inBar = step % 16, chord = bar % 4;
    var barDur = MUSIC_SP16 * 16;
    if (inBar === 0) {
      MUSIC_CHORDS[chord].forEach(function (fq) { musicNote(fq, t0, barDur, "triangle", 0.045, 0.4); });
      musicKick(t0);
    }
    if (inBar === 0) musicNote(MUSIC_ROOTS[chord], t0, MUSIC_SP16 * 7, "sine", 0.14, 0.02);
    if (inBar === 8) { musicNote(MUSIC_ROOTS[chord], t0, MUSIC_SP16 * 5, "sine", 0.11, 0.02); musicKick(t0); }
    if (inBar === 4 || inBar === 12) musicShaker(t0, 0.035);
    var mel = musicMelodyAt[step % 128];
    if (mel) musicNote(MUSIC_SCALE[mel[1]], t0, MUSIC_SP16 * mel[2] * 0.95, "triangle", 0.11, 0.01);
  }
  function scheduleMusic() {
    var ac = audioCtx; if (!ac || !musicGain) return;
    try {
      var target = soundOn && !document.hidden ? (mode === "racing" ? 0.42 : 0.8) : 0;
      musicGain.gain.setTargetAtTime(target, ac.currentTime, 0.25);
      if (!soundOn || document.hidden) { musicNextTime = ac.currentTime + 0.1; return; }
      if (musicNextTime < ac.currentTime - 0.2) musicNextTime = ac.currentTime + 0.06; // na mute/pauze opnieuw aankoppelen
      while (musicNextTime < ac.currentTime + 0.25) {
        scheduleMusicStep(musicStep, musicNextTime);
        musicNextTime += MUSIC_SP16;
        musicStep++;
      }
    } catch (e) {}
  }
  function startMusic() {
    var ac = ensureAudio();
    if (!ac) return;
    try {
      if (!musicGain) {
        musicGain = ac.createGain();
        musicGain.gain.value = 0;
        musicGain.connect(masterGain);
        var len = Math.floor(ac.sampleRate * 0.08), buf = ac.createBuffer(1, len, ac.sampleRate), ch = buf.getChannelData(0);
        for (var i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
        musicNoiseBuf = buf;
      }
      if (!musicTimer) {
        musicNextTime = ac.currentTime + 0.08;
        musicStep = 0;
        musicTimer = setInterval(scheduleMusic, 80);
      }
    } catch (e) {}
  }
  function updateSoundBtn() {
    var label = t(soundOn ? "soundOn" : "soundOff");
    [el.soundBtn, el.pauseSoundBtn].forEach(function (btn) {
      if (!btn) return;
      btn.textContent = soundOn ? "🔊" : "🔇";
      btn.title = label;
      btn.setAttribute("aria-label", label);
    });
    [el.soundVolume, el.pauseSoundVolume].forEach(function (s) {
      if (s) { s.disabled = !soundOn; if (soundOn) s.value = soundVolume; }
    });
  }

  var MISSIONS = [
    { id: "finish3", done: function (s) { return s.finishes >= 3; }, prog: function (s) { return Math.min(3, s.finishes) + "/3"; } },
    { id: "clean", done: function (s) { return s.clean > 0; }, prog: function (s) { return s.clean > 0 ? "✓" : ""; } },
    { id: "pb", done: function (s) { return s.pbSet > 0; }, prog: function (s) { return s.pbSet > 0 ? "✓" : ""; } },
    { id: "aheadHalf", onlyWithBest: true, done: function (s) { return s.aheadHalf > 0; }, prog: function (s) { return s.aheadHalf > 0 ? "✓" : ""; } }
  ];
  function renderMissionsInto(elm) {
    if (!elm || !stats) return;
    var html = '<div class="missionsTitle">' + t("missionsTitle") + "</div>";
    MISSIONS.forEach(function (m) {
      if (m.onlyWithBest && !best) return;
      var done = m.done(stats);
      var prog = m.prog(stats);
      html += '<div class="mission' + (done ? " done" : "") + '"><span class="mState">' + (done ? "✓" : "○") +
              '</span><span class="mText">' + t("mission." + m.id) + "</span>" +
              (prog ? ' <span class="mProg">' + prog + "</span>" : "") + "</div>";
    });
    elm.innerHTML = html;
  }
  function renderMissions() {
    renderMissionsInto(el.missions);
  }

  function pbInfoText() {
    var base;
    var refRun = best || devGhostRun;
    if (ghostLinkRun) base = t("raceLinkGhost", { name: ghostLinkName });
    else if (ghostSource === "last" && lastRun) base = t("raceLastGhost", { time: fmtTime(lastRun.timeMs / 1000) });
    else if (ghostSource === "off" && best) base = t("raceNoGhost", { time: fmtTime(best.timeMs / 1000) });
    else if (ghostSource === "chase" && refRun) base = t("raceChase", { time: fmtTime(refRun.timeMs / 1000) });
    else if (best) base = t("raceGhost", { time: fmtTime(best.timeMs / 1000) });
    else if (devGhostRun) base = t("raceDevGhost", { time: fmtTime(devGhostRun.timeMs / 1000) });
    else base = t("firstRun");
    var sk = readStreak();
    var todayStr = new Date().toISOString().slice(0, 10);
    if (sk && sk.lastDay === todayStr && sk.count > 0) {
      base += " · 🔥" + sk.count + (sk.freeze > 0 ? " ❄" + sk.freeze : "");
    }
    if (stats && stats.attempts > 0) base += " · " + t("runNumber", { n: stats.attempts + 1 });
    return base;
  }
  function renderGhostToggle() {
    document.querySelectorAll(".ghost-opt, .ghostbtn").forEach(function (b) {
      var src = b.getAttribute("data-source") || b.getAttribute("data-ghost");
      var on = src === ghostSource || (ghostSource === "chase" && src === "pb");
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  function drawTrackPreview(canvas, model, color) {
    if (!canvas || !model || !model.samples || !model.samples.length) return;
    var dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    var rect = canvas.getBoundingClientRect();
    var cssW = rect.width || canvas.clientWidth || 0;
    var cssH = rect.height || canvas.clientHeight || 0;
    if (cssW < 40 || cssH < 40) return; // not laid out / hidden
    var w = Math.floor(cssW * dpr);
    var h = Math.floor(cssH * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);

    var pts = model.samples;
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (var i = 0; i < pts.length; i++) {
      var px = pts[i][0], py = pts[i][1];
      if (px < minX) minX = px; if (px > maxX) maxX = px;
      if (py < minY) minY = py; if (py > maxY) maxY = py;
    }
    var pad = 28 * dpr;
    var spanX = Math.max(1, maxX - minX);
    var spanY = Math.max(1, maxY - minY);
    var scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);
    var ox = (w - spanX * scale) / 2 - minX * scale;
    var oy = (h - spanY * scale) / 2 - minY * scale;

    function X(x) { return ox + x * scale; }
    function Y(y) { return oy + y * scale; }

    // subtle grid
    ctx.save();
    ctx.strokeStyle = "rgba(120,160,255,0.06)";
    ctx.lineWidth = 1;
    var grid = 48 * dpr;
    for (var gx = 0; gx < w; gx += grid) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }
    for (var gy = 0; gy < h; gy += grid) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }
    ctx.restore();

    // outer glow
    ctx.save();
    ctx.beginPath();
    for (var j = 0; j < pts.length; j++) {
      var x = X(pts[j][0]), y = Y(pts[j][1]);
      if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = color || "#00ffd0";
    ctx.globalAlpha = 0.18;
    ctx.lineWidth = 10 * dpr;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();
    // main line
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 2.5 * dpr;
    ctx.shadowColor = color || "#00ffd0";
    ctx.shadowBlur = 14 * dpr;
    ctx.stroke();
    ctx.restore();

    // start/finish marker
    var s0 = pts[0], s1 = pts[Math.min(6, pts.length - 1)] || pts[0];
    var sx0 = X(s0[0]), sy0 = Y(s0[1]);
    var dx = X(s1[0]) - sx0, dy = Y(s1[1]) - sy0;
    var dl = Math.hypot(dx, dy) || 1;
    dx /= dl; dy /= dl;
    var nx = -dy, ny = dx;
    ctx.save();
    ctx.strokeStyle = "#ffffff";
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    ctx.moveTo(sx0 - nx * 10 * dpr, sy0 - ny * 10 * dpr);
    ctx.lineTo(sx0 + nx * 10 * dpr, sy0 + ny * 10 * dpr);
    ctx.stroke();
    ctx.fillStyle = color || "#00ffd0";
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(sx0, sy0, 3.5 * dpr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function refreshLandingPreview() {
    if (!model) return;
    drawTrackPreview(document.getElementById("landingTrackCanvas"), model, accent);
    drawTrackPreview(document.getElementById("trackPreview"), model, accent);
    var lt = document.getElementById("landingTodayText");
    if (lt && trackData) {
      var name = (currentTrackId || "").toUpperCase();
      var feel = trackData.feel_label || "";
      var km = model && model.length ? (model.length / 1000).toFixed(1) + " km" : "";
      lt.textContent = [name, feel, km].filter(Boolean).join(" · ");
      var ltWrap = document.getElementById("landingToday");
      if (ltWrap) ltWrap.hidden = false;
    }
  }

  function refreshRunHeader() {
    if (el.pbPill) el.pbPill.textContent = best ? t("pbTime", { time: fmtTime(best.timeMs / 1000) }) : t("pbNone");
    renderMissions();
    var ts = trackState();
    dispatch("neonlap:trackstate", ts);
    // Keep daily card in sync (routed UI)
    if (ts) {
      var dTitle = document.getElementById("dailyTrackTitle");
      var dTheme = document.getElementById("dailyTheme");
      var dDist = document.getElementById("dailyDistance");
      var dPb = document.getElementById("dailyPb");
      if (dTitle) dTitle.textContent = ts.trackId ? String(ts.trackId).toUpperCase() : "—";
      if (dTheme) dTheme.textContent = ts.feel ? String(ts.feel) : "—";
      if (dDist) dDist.textContent = ts.lengthKm ? ts.lengthKm.toFixed(1) + " km" : "—";
      if (dPb) dPb.textContent = ts.bestMs ? fmtTime(ts.bestMs / 1000) : "—";
    }
    refreshLandingPreview();
  }
  function dispatch(name, detail) {
    try { window.dispatchEvent(new CustomEvent(name, { detail: detail || null })); } catch (e) {}
  }
  function trackState() {
    if (!trackData) return null;
    return {
      trackId: currentTrackId, day: currentDateStr, variant: variant, seed: trackData.seed,
      feel: trackData.feel_label, accent: accent, lengthM: model ? Math.round(model.length) : 0,
      lengthKm: model ? model.length / 1000 : 0, bestMs: best ? best.timeMs : null,
      lastMs: lastRun ? lastRun.timeMs : null, today: isTodaysRace(), source: trackSource,
      attempts: stats ? stats.attempts : 0, finishes: stats ? stats.finishes : 0,
      ghostSource: ghostSource, isPractice: !isTodaysRace()
    };
  }

  // ---------- sessie / account: guest-first, geen sign-up wall ----------
  function isSignedIn() { return !!(Api && Api.getSession()); }
  function isOnline() { return navigator.onLine !== false; }
  function setProviderBtn(btn) {
    if (!btn) return;
    var signedIn = isSignedIn();
    btn.style.display = signedIn ? "none" : "";
    btn.disabled = !Api;
  }
  function renderAccount() {
    var signedIn = isSignedIn();
    var hasApi = !!Api;
    if (el.accountState) {
      if (signedIn) {
        var name = sessionUser && (sessionUser.display_name || sessionUser.name);
        if (name) el.accountState.textContent = t("signedInAs", { name: name });
        else el.accountState.textContent = t("signedInOffline");
      } else {
        el.accountState.textContent = t("guestState");
      }
    }
    // Both providers shown/hidden based on API availability.
    setProviderBtn(el.signInBtn);
    setProviderBtn(el.discordSignInBtn);
    // Finish-scherm: zelfde sign-in, maar dan voor de run die net klaar is.
    setProviderBtn(el.finishSignInBtn);
    setProviderBtn(el.finishDiscordSignInBtn);
    // Header: als gast is de profielchip een zichtbare "Sign in"-knop.
    var chip = document.getElementById("profileChip");
    if (chip) {
      chip.classList.toggle("guest", !signedIn);
      chip.setAttribute("data-i18n-aria", signedIn ? "profileAria" : "signIn");
      chip.setAttribute("aria-label", t(signedIn ? "profileAria" : "signIn"));
    }
    if (signedIn) hideLoginPrompt();
    if (el.signOutBtn) el.signOutBtn.style.display = signedIn ? "" : "none";
    renderProfile();
    syncUsernameUi();
    renderLeaderboardAvailability();
  }
  function renderProfile() {
    var signedIn = isSignedIn();
    var name = signedIn && sessionUser && (sessionUser.display_name || sessionUser.name);
    var profileNameEl = document.getElementById("profileName");
    if (profileNameEl) profileNameEl.textContent = name || (signedIn ? t("signedInOffline") : t("guestName"));
    var owned = wallet.owned.slice();
    customCars.forEach(function (d) { if (owned.indexOf(d.id) < 0) owned.push(d.id); });
    var pbs = 0;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf("neonlap_best_") === 0) {
          var raw = localStorage.getItem(k);
          if (raw) { try { if (JSON.parse(raw)) pbs++; } catch (e) {} }
        }
      }
    } catch (e) {}
    var sk = readStreak();
    var set = function (id, val) { var node = document.getElementById(id); if (node) node.textContent = String(val); };
    set("profileFlux", wallet.coins);
    set("profileFinishes", wallet.finishes);
    set("profileClean", wallet.clean);
    set("profilePbs", pbs);
    set("profileStreak", sk && sk.count ? sk.count : 0);
    set("profileCars", owned.length);
  }
  function restoreSession() {
    if (!Api) { renderAccount(); return Promise.resolve(); }
    Api.consumeAuthTokenFromUrl();
    if (!Api.getSession()) { renderAccount(); return Promise.resolve(); }
    var cached = Api.getCachedName();
    if (cached) { sessionUser = { display_name: cached }; renderAccount(); }
    return Api.me().then(function (user) {
      sessionUser = user || null; offlineProfile = false; renderAccount();
      dispatch("neonlap:session-changed");
      maybeShowUsernamePrompt();
      // Probeer runs die lokaal in de queue staan (bijv. van een eerdere
      // offline sessie) opnieuw in te dienen nu de sessie actief is.
      submitQueuedRuns();
    }).catch(function (err) {
      if (err && err.status === 401) {
        sessionUser = null; offlineProfile = false; Api.clearSession();
      } else {
        sessionUser = cached ? { display_name: cached } : null;
        offlineProfile = true; // token may still be valid; keep ranked flow enabled
      }
      renderAccount();
      dispatch("neonlap:session-changed");
    });
  }

  // ---------- username: picked by the player, never the provider name ----------
  function sessionName() {
    return sessionUser ? (sessionUser.display_name || sessionUser.name || "") : "";
  }
  function setUsernameStatus(node, text, isError) {
    if (!node) return;
    node.textContent = text || "";
    node.style.color = isError ? "#ff8fa3" : "";
  }
  function syncUsernameUi() {
    var signedIn = isSignedIn();
    if (el.usernameInput) {
      el.usernameInput.value = signedIn ? sessionName() : "";
      el.usernameInput.disabled = !signedIn;
      el.usernameInput.placeholder = signedIn ? "" : t("usernameSignInFirst");
    }
    if (el.usernameSaveBtn) el.usernameSaveBtn.disabled = !signedIn;
  }
  function applyUpdatedUser(user) {
    if (user && user.display_name) {
      sessionUser = user;
      if (Api && Api.setCachedName) Api.setCachedName(user.display_name);
    }
    renderAccount();
    syncUsernameUi();
    dispatch("neonlap:session-changed");
  }
  function saveUsername(rawName, statusEl, onDone) {
    if (!Api || typeof Api.updateName !== "function") {
      setUsernameStatus(statusEl, t("usernameError"), true);
      return;
    }
    setUsernameStatus(statusEl, t("usernameSaving"));
    Api.updateName(String(rawName || "").trim()).then(function (user) {
      applyUpdatedUser(user);
      setUsernameStatus(statusEl, t("usernameSaved"));
      if (onDone) onDone(true);
    }).catch(function (err) {
      if (err && err.status === 401) {
        sessionUser = null; offlineProfile = false; renderAccount();
      }
      setUsernameStatus(statusEl, err && err.status === 400 ? t("usernameInvalid") : t("usernameError"), true);
      if (onDone) onDone(false);
    });
  }
  function openUsernamePrompt() {
    if (!el.usernamePrompt || !isSignedIn()) return;
    el.usernamePrompt.hidden = false;
    el.usernamePrompt.classList.remove("hidden");
    if (el.usernamePromptInput) {
      el.usernamePromptInput.value = sessionName();
      setTimeout(function () {
        try { el.usernamePromptInput.focus(); el.usernamePromptInput.select(); } catch (e) {}
      }, 30);
    }
    setUsernameStatus(el.usernamePromptStatus, "");
  }
  function closeUsernamePrompt() {
    if (!el.usernamePrompt) return;
    el.usernamePrompt.classList.add("hidden");
    el.usernamePrompt.hidden = true;
  }
  // The Worker adds ?welcome=1 only when the account was just created.
  function maybeShowUsernamePrompt() {
    if (!Api || typeof Api.consumeWelcome !== "function" || !Api.consumeWelcome()) return;
    if (!isSignedIn()) return;
    openUsernamePrompt();
  }
  if (el.usernameSaveBtn) el.usernameSaveBtn.addEventListener("click", function (ev) {
    ev.currentTarget.blur();
    saveUsername(el.usernameInput ? el.usernameInput.value : "", el.usernameStatus);
  });
  if (el.usernamePromptSaveBtn) el.usernamePromptSaveBtn.addEventListener("click", function (ev) {
    ev.currentTarget.blur();
    saveUsername(el.usernamePromptInput ? el.usernamePromptInput.value : "", el.usernamePromptStatus, function (ok) {
      if (ok) closeUsernamePrompt();
    });
  });
  if (el.usernamePromptSkipBtn) el.usernamePromptSkipBtn.addEventListener("click", function (ev) {
    ev.currentTarget.blur();
    closeUsernamePrompt();
  });
  [el.usernamePromptInput, el.usernameInput].forEach(function (inp) {
    if (!inp) return;
    inp.addEventListener("keydown", function (ev) {
      if (ev.key !== "Enter") return;
      ev.preventDefault();
      var btn = inp === el.usernamePromptInput ? el.usernamePromptSaveBtn : el.usernameSaveBtn;
      if (btn && !btn.disabled) btn.click();
    });
  });
  // Een gast-run kan pas na de OAuth-redirect worden ingestuurd. Bewaar hem
  // kort in sessionStorage; consumePendingRun() pikt hem na de terugkeer op.
  var PENDING_KEY = "neonlap_pending_run";
  var PENDING_TTL_MS = 15 * 60 * 1000;
  function clearPendingRun() {
    try { sessionStorage.removeItem(PENDING_KEY); } catch (e) {}
  }
  function stashPendingRun() {
    if (!lastFinish || !Api || isSignedIn()) return;
    if (!isTodaysRace() || testOpen) return;
    try {
      sessionStorage.setItem(PENDING_KEY, JSON.stringify({
        day: currentDateStr, trackId: currentTrackId,
        inputs: inputs.slice(), claimedMs: Math.round(lastFinish.tSec * 1000),
        savedAt: Date.now()
      }));
    } catch (e) {}
  }
  // Eenmalige, vriendelijke login-nudge na de eerste finish. Alleen voor
  // gasten, alleen op de daily track, en maar één keer per apparaat.
  var LOGIN_PROMPT_KEY = "neonlap_login_prompt_seen";
  function loginPromptSeen() {
    try { return localStorage.getItem(LOGIN_PROMPT_KEY) === "1"; } catch (e) { return true; }
  }
  function markLoginPromptSeen() {
    try { localStorage.setItem(LOGIN_PROMPT_KEY, "1"); } catch (e) {}
  }
  function hideLoginPrompt() {
    var box = document.getElementById("loginPrompt");
    if (!box) return;
    box.classList.add("hidden");
    box.hidden = true;
  }
  function showLoginPrompt() {
    var box = document.getElementById("loginPrompt");
    if (!box) return;
    box.hidden = false;
    box.classList.remove("hidden");
    var first = box.querySelector("button");
    if (first && first.focus) { try { first.focus(); } catch (e) {} }
  }
  function maybeShowLoginPrompt() {
    if (!Api || isSignedIn() || loginPromptSeen()) return;
    if (!lastFinish || testOpen || !isTodaysRace()) return;
    // Alleen na de allereerste gefinishte lap op dit apparaat (?dev=1 slaat dit
    // over zodat de prompt lokaal te testen is).
    var dev = false;
    try { dev = typeof params !== "undefined" && !!params && params.get("dev") === "1"; } catch (e) {}
    if (!dev && (!wallet || wallet.finishes !== 1)) return;
    markLoginPromptSeen(); // 1 malig, ook als de prompt meteen weggeklikt wordt
    showLoginPrompt();
  }
  var signInInFlight = false; // dubbele klikken / leaderboard-event niet twee keer
  function startSignIn(fromFinish, provider) {
    if (!Api || signInInFlight) return;
    signInInFlight = true;
    // De provider bepaalt welk OAuth-pad geopend wordt; de pending-run-flow is
    // voor Google én Discord hetzelfde (sessionStorage overleeft de redirect).
    if (fromFinish) stashPendingRun();
    if (el.accountState) el.accountState.textContent = t("signingIn");
    Api.login(provider || "google").catch(function () {
      signInInFlight = false;
      if (fromFinish) clearPendingRun();
      if (el.accountState) el.accountState.textContent = t("signInFailed");
      setTimeout(renderAccount, 2500);
    });
  }
  function wireSignIn(btn, fromFinish, provider) {
    if (!btn) return;
    btn.addEventListener("click", function (ev) {
      ev.currentTarget.blur();
      startSignIn(fromFinish, provider);
    });
  }
  wireSignIn(el.signInBtn, false, "google");
  wireSignIn(el.discordSignInBtn, false, "discord");
  wireSignIn(el.finishSignInBtn, true, "google");
  wireSignIn(el.finishDiscordSignInBtn, true, "discord");
  // Eenmalige login-prompt na de eerste finish: dezelfde flow, en de run wordt
  // (net als op het finishscherm) bewaard voor na de OAuth-redirect.
  var loginPromptGoogleBtn = document.getElementById("loginPromptGoogleBtn");
  var loginPromptDiscordBtn = document.getElementById("loginPromptDiscordBtn");
  var loginPromptLaterBtn = document.getElementById("loginPromptLaterBtn");
  if (loginPromptGoogleBtn) loginPromptGoogleBtn.addEventListener("click", function (ev) {
    ev.currentTarget.blur();
    hideLoginPrompt();
    startSignIn(true, "google");
  });
  if (loginPromptDiscordBtn) loginPromptDiscordBtn.addEventListener("click", function (ev) {
    ev.currentTarget.blur();
    hideLoginPrompt();
    startSignIn(true, "discord");
  });
  if (loginPromptLaterBtn) loginPromptLaterBtn.addEventListener("click", function (ev) {
    ev.currentTarget.blur();
    hideLoginPrompt();
  });
  if (el.signOutBtn) el.signOutBtn.addEventListener("click", function (ev) {
    ev.currentTarget.blur();
    if (!Api) return;
    var pending = Api.logout(); // reads the token synchronously before we clear it
    Api.clearSession();
    sessionUser = null; offlineProfile = false;
    renderAccount();
    dispatch("neonlap:session-changed");
    pending.catch(function () {});
  });

  // ---------- online/offline: account- en submitstatus bijwerken ----------
  // Bij terugkomen online: profiel opnieuw ophalen en een mislukte
  // netwerk-submit opnieuw proberen (bestaande runToken-flow, geen sim-wijziging).
  window.addEventListener("online", function () {
    renderAccount();
    restoreSession();
    submitQueuedRuns();
    if (submitState && submitState.key === "not-submitted" && submitState.detail === "network" &&
        Api && runToken && mode === "finished" && lastRun && lastFinish && runDay === currentDateStr) {
      submitRun(lastRun.inputs.slice(), Math.round(lastFinish.tSec * 1000));
      return;
    }
    renderSubmitStatus();
  });
  window.addEventListener("offline", function () {
    renderAccount();
    renderSubmitStatus();
  });

  // Het scorebord (web/leaderboard.js, andere module) roept aan om in te loggen:
  // via een custom event of via de onSignIn-optie. Standaard Google — Discord
  // blijft beschikbaar op de accountbalk hierboven.
  window.addEventListener("neonlap:signin", function (ev) {
    var provider = "google";
    try {
      var d = ev && ev.detail;
      if (d && typeof d.provider === "string" &&
          (d.provider === "google" || d.provider === "discord")) provider = d.provider;
    } catch (e) {}
    startSignIn(false, provider);
  });

  // ---------- scorebord-overlay (web/leaderboard.js, aparte module) ----------
  // Functies zijn bewust defensief: zonder leaderboard.js blijft de game
  // volledig werken en worden de knoppen uitgeschakeld.
  function leaderboardModule() {
    var lb = window.NeonLeaderboard;
    return (lb && typeof lb.open === "function") ? lb : null;
  }
  function leaderboardIsOpen() {
    var lb = window.NeonLeaderboard;
    return !!(lb && typeof lb.isOpen === "function" && lb.isOpen());
  }
  function openLeaderboard() {
    var lb = leaderboardModule();
    if (!lb) return false;
    try {
      lb.open(currentDateStr || undefined, {
        onSignIn: function () { startSignIn(false, "google"); }
      });
    } catch (e) { return false; }
    return true;
  }
  function closeLeaderboard() {
    var lb = window.NeonLeaderboard;
    if (lb && typeof lb.close === "function") { try { lb.close(); } catch (e) {} }
  }
  function renderLeaderboardAvailability() {
    // Leaderboard is now a routed screen (app.js); no in-game buttons.
  }
  // Nog een keer na load: de scorebord-module kan later (of later in de
  // laadvolgorde) beschikbaar zijn dan game.js.
  window.addEventListener("load", renderLeaderboardAvailability);

  // ---------- UTC-reset countdown (lokale tijdweergave) ----------
  function fmtCountdown(ms) {
    var total = Math.max(0, Math.floor(ms / 1000));
    var h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
    return (h > 0 ? h + ":" : "") + (h > 0 && m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }
  function updateCountdowns() {
    var els = document.querySelectorAll("[data-reset-countdown]");
    if (!els.length) return;
    var now = new Date();
    var next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0);
    var text = t("resetCountdown", { time: fmtCountdown(next - now.getTime()) });
    for (var i = 0; i < els.length; i++) els[i].textContent = text;
  }
  updateCountdowns();
  setInterval(updateCountdowns, 1000);

  // ---------- run-submit status ----------
  // Elke state heeft een duidelijke betekenis: verified / pending / rejected /
  // not-submitted (guest | offline | network | error). Bij een netwerkfout
  // staat expliciet dat de run lokaal bewaard is — de lokale PB blijft altijd
  // opgeslagen en er wordt nooit iets overschreven.
  function submitStatusText() {
    if (!submitState) return "";
    if (submitState.key === "submitting") return t("submitting");
    if (submitState.key === "verified") return t("submitVerified");
    if (submitState.key === "pending") return t("submitPending");
    if (submitState.key === "rejected") return t("submitRejected", { message: submitState.message || "-" });
    if (submitState.key === "not-submitted") {
      if (submitState.detail === "guest") return t("submitNotSubmittedGuest") + " · " + t("signInToSubmit");
      if (submitState.detail === "network") return t("submitNotSubmittedNetwork") + " · " + t("submitRetryOnline");
      if (submitState.detail === "error") return t("submitNotSubmittedError", { error: submitState.message || "offline" });
      if (submitState.detail === "experimental-style") return submitState.message || "Experimental drive style (local test only, not submitted)";
      return t("submitNotSubmittedOffline");
    }
    return t("submitUnknown");
  }
  function renderSubmitStatus() {
    var text = submitStatusText();
    var elStatus = document.getElementById("resultsStatus");
    if (elStatus) {
      elStatus.textContent = text;
      elStatus.className = "submit-status" + (submitState ? " " + submitState.key + (submitState.detail ? " " + submitState.detail : "") : "");
    }
    // Keep legacy in-game status in sync if present.
    var legacy = document.getElementById("submitStatus");
    if (legacy) legacy.textContent = text;
    var box = document.getElementById("resultsSignInBox");
    if (box) {
      box.hidden = !(submitState && submitState.key === "not-submitted" && submitState.detail === "guest" &&
        !isSignedIn() && lastFinish && isTodaysRace());
    }
  }
  function dayLabelText(feel) {
    var f = t("feel." + feel);
    if (f === "feel." + feel) f = feel;
    return String(currentTrackId || "").toUpperCase() + " · " + String(f).toLocaleUpperCase(I18n ? I18n.lang() : "en");
  }
  function trackInfoText() {
    var s = t("trackInfo", {
      day: String(currentTrackId || "").toUpperCase(), seed: trackData.seed,
      len: new Intl.NumberFormat(I18n ? I18n.lang() : "en").format(Math.round(model.length))
    });
    if (variant === "mirror") s += " · " + t("variantMirror");
    else if (variant === "night") s += " · " + t("variantNight");
    if (!isTodaysRace()) s += " · " + t("archive");
    s += " · " + t(trackSource === "server" ? "trackFromServer" : "trackLocalFallback");
    return s;
  }
  function variantKey() { return variant === "mirror" ? "_mirror" : ""; }
  function computeVariant() {
    // Dev override stays local; the calendar rule itself lives in share/.
    try {
      if (typeof params !== "undefined" && params) {
        var f = params.get("variant");
        if (f === "mirror" || f === "night") return f;
      }
    } catch (e) {}
    var kind = trackIndex && currentTrackId && trackIndex[currentTrackId] ? trackIndex[currentTrackId].kind : null;
    return Cal ? Cal.computeVariant(currentDateStr, kind) : null;
  }

  // ---------- kalender: datum -> track-id ----------
  // Thin wrappers: share/track-calendar.js is the single source of truth for
  // the browser and the Worker (Friday wacky rotation + epoch-day modulo).
  function parseDateStr(s) { return Cal.parseDateStr(s); }
  function dateStrOf(dt) { return Cal.dateStrOf(dt); }
  function shiftDateStr(s, delta) { return Cal.shiftDateStr(s, delta); }
  function trackIdForDate(s) { return Cal.trackIdForDate(s, library); }
  function isTodaysRace() {
    var today = dateStrOf(new Date());
    return !!currentTrackId && trackIdForDate(today) === currentTrackId && currentDateStr === today;
  }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  }
  window.addEventListener("resize", function () { resize(); refreshLandingPreview(); });
  window.addEventListener("popstate", function () { setTimeout(refreshLandingPreview, 60); });
  window.addEventListener("neonlap:route", function (ev) {
    setTimeout(refreshLandingPreview, 60);
    var r = ev && ev.detail && ev.detail.route;
    if (r !== "/play/results") hideLoginPrompt();
    if (r === "/play/garage") { try { renderStore(); } catch (e) {} }
    else if (designerOpen) { closeDesigner(); }
    if (r === "/play/profile") { renderAccount(); }
    if (r === "/play/settings") { syncUsernameUi(); }
    if (r === "/play/practice") {
      setTimeout(function () { try { buildTestList(); } catch (e) {} }, 0);
    } else if (testOpen) {
      closeTest();
    }
    if (r === "/play" && practiceTrackActive) {
      practiceTrackActive = false;
      loadTrackByDate(dateStrOf(new Date()));
    }
  });
  resize();

  // ---------- track laden ----------
  function showError(msg) {
    if (el.errorText) el.errorText.textContent = msg || t("errorTrack", { error: "unknown" });
    if (el.error) el.error.classList.remove("hidden");
    mode = "error";
  }

  function hasSpline(track) {
    return !!(track && Array.isArray(track.spline) && track.spline.length >= 3);
  }
  function normalizeRemoteTrack(remote, meta, dateStr) {
    return {
      day: remote.day || dateStr,
      track_id: remote.track_id || null,
      seed: remote.seed != null ? remote.seed : (meta ? meta.seed : 0),
      feel_label: remote.feel_label || (meta ? meta.feel_label : "flowing"),
      accent_color: remote.accent_color || (meta ? meta.accent_color : "#00ffcc"),
      spline: remote.spline
    };
  }
  function applyTrackData(data, dev, remote) {
    if (el.error) el.error.classList.add("hidden");
    devGhostRun = dev;
    trackData = data;
    trackSource = remote ? "server" : "local";
    variant = computeVariant();
    // Online: use the server spline verbatim so client render and Worker
    // re-simulation use exactly the same geometry. Local fallback keeps the
    // old mirror-Friday behaviour for practice.
    var spline = (!remote && variant === "mirror")
      ? data.spline.map(function (p) { return [-p[0], p[1]]; }) : data.spline;
    model = new Sim.TrackModel(spline, currentSimConfig());
    accent = data.accent_color || "#00ffcc";
    document.documentElement.style.setProperty("--accent", accent);
    // Ghost-link (?ghost=) alleen accepteren als hij op déze track finisht.
    ghostLinkRun = null;
    ghostLinkCarId = null;
    importCarFromParam(); // gedeeld eigen ontwerp (&cardesign=) direct importeren
    var wantTrack = null;
    try {
      wantTrack = params.get("track") || (params.get("day") ? trackIdForDate(params.get("day")) : null);
    } catch (e) { wantTrack = null; }
    if (GhostLink && typeof params !== "undefined" && params.get("ghost") &&
        (!wantTrack || wantTrack === currentTrackId)) {
      try {
        var cand = GhostLink.decode(params.get("ghost"));
        if (cand && cand.length) {
          var vst = Sim.simulate(model, cand, 300);
          if (vst.finished) ghostLinkRun = { inputs: cand, timeMs: Math.round(vst.tick * 1000 / 60) };
        }
        ghostLinkName = (params.get("from") || "").replace(/[^A-Za-z0-9 _-]/g, "").trim().slice(0, 12) || "GHOST";
        var linkCar = params.get("car");
        ghostLinkCarId = getCarDef(linkCar) ? linkCar : null;
      } catch (e) { ghostLinkRun = null; }
    }
    resetRun();
    if (el.dayLabel) el.dayLabel.textContent = dayLabelText(data.feel_label);
    var nextBtnEl = document.getElementById("nextBtn");
    if (nextBtnEl) nextBtnEl.style.display = dayIdx >= todayIdx ? "none" : "";
    if (el.readyInfo) el.readyInfo.textContent = trackInfoText();
    refreshRunHeader();
    updateCountdowns();
    if (el.ready) el.ready.classList.remove("hidden");
    if (el.finish) el.finish.classList.add("hidden");
    mode = "ready";
  }
  function loadTrackById(trackId, dateStr, remoteTrack) {
    var meta = trackIndex && trackIndex[trackId];
    var remote = hasSpline(remoteTrack);
    if (!meta && !remote) { showError(t("errorTrack", { error: "unknown track " + trackId })); return Promise.resolve(false); }
    currentTrackId = trackId || (remoteTrack && remoteTrack.track_id) || "daily";
    currentDateStr = dateStr || dateStrOf(new Date());
    var di = days.indexOf(currentDateStr);
    dayIdx = di >= 0 ? di : todayIdx;
    mode = "loading";
    if (remote) {
      applyTrackData(normalizeRemoteTrack(remoteTrack, meta, currentDateStr), null, true);
      return Promise.resolve(true);
    }
    var devReady = fetch("/tracks/" + meta.file.replace(/\.json$/, ".dev.json"))
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
    return fetch("/tracks/" + meta.file)
      .then(function (r) { if (!r.ok) throw new Error("track " + r.status); return r.json(); })
      .then(function (data) { return devReady.then(function (dev) { applyTrackData(data, dev, false); return true; }); })
      .catch(function (err) { showError(t("errorTrack", { error: err.message })); return false; });
  }
  function loadTrackByDate(dateStr) {
    var id = trackIdForDate(dateStr);
    if (!id) { showError(t("errorTrack", { error: "bad date " + dateStr })); return; }
    loadTrackById(id, dateStr);
  }
  // Nav-shim: idx in days[] ([gisteren, vandaag]) -> datum -> track-id.
  function loadTrack(idx, opts) {
    var dateStr = days[Math.max(0, Math.min(days.length - 1, idx))];
    loadTrackByDate(dateStr);
  }

  function resetRun() {
    player = Sim.createState(model);
    inputs = []; lastRecordedPressed = false; pressed = false;
    launched = false; accumulator = 0; // klok wacht op de eerste beweging
    trail = []; ghostTrail = []; particles = [];
    best = loadBest();
    stats = loadStats();
    halfChecked = false; wasAheadHalf = false; lastFinish = null;
    activePointerId = null; disarmRestart();
    // restartBtn display removed — app.js handles UI state.
    setDayNavLocked(false);
    lastRun = loadLast();
    ghost = null; ghostAt = null; ghostLabelText = "PB";
    var ghostRun = ghostLinkRun || (ghostSource === "last" ? lastRun : ghostSource === "off" ? null : best);
    if (!ghostLinkRun && ghostSource === "last" && !ghostRun) ghostRun = best;
    if (ghostSource === "chase" && !ghostLinkRun) ghostRun = best || devGhostRun;
    if (!ghostRun && ghostSource !== "off") ghostRun = devGhostRun;
    prevDeltaSign = 0; lastOvertakeTick = -9999;
    styleCount = 0; lastStyleTick = -99999;
    if (ghostRun && ghostRun.inputs && ghostRun.inputs.length) {
      ghost = Sim.createState(model);
      ghostAt = Sim.makeInputPlayer(ghostRun.inputs);
      if (!ghostLinkRun && ghostSource === "chase") {
        // haalbare ghost: PB/dev-ghost start 0,3s vóór je
        for (var ci = 0; ci < 18 && !ghost.finished; ci++) Sim.step(ghost, ghostAt(ghost.tick * 1000 / 60), model);
      }
      ghostLabelText = ghostLinkRun ? ghostLinkName.toUpperCase().slice(0, 10)
        : ghostSource === "last" && ghostRun === lastRun ? "LAST"
        : ghostRun === devGhostRun && ghostRun !== best ? "DEV"
        : "PB";
      if (!ghostLinkRun && ghostSource === "chase") ghostLabelText += "+0.3";
    }
    ghostCarId = getCarDef((ghostRun && ghostRun.carId) || ghostLinkCarId) ? ((ghostRun && ghostRun.carId) || ghostLinkCarId) : "arrow";
    // Sectorreferentie = de actieve ghost (zelfde als de live-delta), anders PB.
    var sectorRefRun = null, sectorRefSkip = 0;
    if (ghostRun && ghostRun.inputs && ghostRun.inputs.length) {
      sectorRefRun = ghostRun;
      if (!ghostLinkRun && ghostSource === "chase") sectorRefSkip = 18;
    } else if (best) {
      sectorRefRun = best;
    }
    sectorGhostTimes = computeSectorTimes(sectorRefRun, sectorRefSkip);
    sectorPlayerTimes = [null, null, null];
    resetSectorHud();
    renderGhostToggle();
    var p = Sim.worldPos(player);
    camX = p.x; camY = p.y;
    el.delta.textContent = "--.--"; el.delta.className = "delta none";
    el.timer.textContent = fmtTime(0);
    el.brakeWarn.style.display = "none";
    el.progGhost.style.display = ghost ? "block" : "none";
    hintTimer = 0; el.hint.classList.remove("faded");
    stopEngineAudio();
  }

  // ---------- input ----------
  function isControlTarget(ev) {
    // Ook <a> (privacy/terms-links): klikken mag geen run starten.
    return !!(ev.target && ev.target.closest && ev.target.closest("button, select, a"));
  }
  function isRaceRoute() {
    var p = location.pathname || "/";
    if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
    return p === "/play/race" || p === "/race";
  }
  function setPressed(v) { pressed = v; }
  function setDayNavLocked(locked) {
    var prevB = document.getElementById("prevDay"), nextB = document.getElementById("nextDay");
    var offSchedule = currentTrackId !== trackIdForDate(days[dayIdx]); // testpaneel-track: geen dag-nav
    if (prevB) prevB.disabled = locked || offSchedule || dayIdx <= minNavIdx;
    if (nextB) nextB.disabled = locked || offSchedule || dayIdx >= todayIdx;
  }
  function disarmRestart() {
    restartArmed = false;
    if (restartArmTimer) { clearTimeout(restartArmTimer); restartArmTimer = null; }
    if (el.restartBtn) { el.restartBtn.classList.remove("armed"); el.restartBtn.textContent = "↺"; }
  }
  window.addEventListener("pointerdown", function (ev) {
    if (isControlTarget(ev)) return;
    if (!isRaceRoute()) return; // only race on race route
    if (paused || storeOpen || settingsOpen || designerOpen || testOpen || leaderboardIsOpen()) return; // garage/instellingen/ontwerper/testpaneel/scorebord/paused: tikken mag geen run starten
    if (activePointerId !== null && ev.pointerId !== activePointerId) return; // 2e vinger negeren
    ev.preventDefault();
    ensureAudio(); startMusic();
    activePointerId = ev.pointerId;
    if (mode === "ready") startRace();
    else if (mode === "finished") return; // finishscherm blijft staan tot Retry/R: per ongeluk tikken wist je resultaat niet uit
    setPressed(true);
  }, { passive: false });
  ["pointerup", "pointercancel"].forEach(function (type) {
    window.addEventListener(type, function (ev) {
      if (activePointerId !== null && ev.pointerId !== activePointerId) return;
      activePointerId = null;
      setPressed(false);
    });
  });
  window.addEventListener("pointerleave", function (ev) {
    if (activePointerId === null || ev.pointerId === activePointerId) { activePointerId = null; setPressed(false); }
  });
  window.addEventListener("keydown", function (ev) {
    if (ev.target && /SELECT|INPUT|TEXTAREA/.test(ev.target.tagName || "")) return;
    ensureAudio(); startMusic();
    if (ev.code === "Escape") {
      // Scorebord eerst sluiten: het ligt boven de andere overlays.
      if (leaderboardIsOpen()) { closeLeaderboard(); return; }
      if (designerOpen) closeDesigner();
      else if (testOpen) closeTest();
      else if (storeOpen) closeStore();
      else if (settingsOpen) settingsOpen = false;
      else if (paused) { resumeRace(); return; }
      else if (mode === "racing" && isRaceRoute()) { pauseRace(); return; }
      else if ((mode === "ready" || mode === "finished") && isRaceRoute() && window.NeonNav) window.NeonNav.navigate("/play/settings");
      return;
    }
    if (!paused && isRaceRoute() && !storeOpen && !settingsOpen && !designerOpen && !testOpen && !leaderboardIsOpen() && (ev.code === "Space" || ev.code === "ArrowDown")) {
      ev.preventDefault();
      if (!ev.repeat && mode === "ready") startRace();
      if (!ev.repeat) pressed = true;
    }
    if (isRaceRoute() && ev.code === "KeyR" && (mode === "racing" || mode === "finished")) instantRetry();
  });
  window.addEventListener("keyup", function (ev) {
    if (ev.code === "Space" || ev.code === "ArrowDown") pressed = false;
  });
  window.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
  document.addEventListener("visibilitychange", function () { accumulator = 0; lastTs = 0; activePointerId = null; pressed = false; });

  function startRace() {
    if (mode === "racing") return;
    mode = "racing";
    runSeq++;
    runToken = null; runDay = null; submitState = null;
    clearPendingRun(); // een nieuwe run vervangt een eventuele gast-run na sign-in
    renderSubmitStatus();
    // De auto staat nog stil: tick, timer en ghost lopen pas vanaf de eerste
    // gas-input (launchRace). Zo telt een retry niet de seconden dat de speler
    // niets doet, en blijft de input-replay tick-exact (eerste input op t=0).
    if (el.ready) el.ready.classList.add("hidden");
    if (stats) { stats.attempts++; saveStats(); }
    setDayNavLocked(true);
  }

  // Eerste beweging: vanaf hier lopen tick, timer, ghost en ranked-token.
  function launchRace() {
    if (launched || mode !== "racing") return;
    launched = true;
    accumulator = 0;
    // Ranked token request is fire-and-forget: the local race never waits on
    // the network. Guests, archive/test tracks and offline players just race.
    if (Api && isSignedIn() && navigator.onLine !== false && isTodaysRace() && !testOpen) {
      var seq = runSeq, day = currentDateStr;
      runDay = day;
      Api.startRun(day).then(function (res) {
        if (seq !== runSeq || !res || !res.token) return;
        runToken = res.token;
        // Very fast finish: token arrived after the run ended.
        if (mode === "finished" && lastRun && lastFinish) {
          submitRun(lastRun.inputs.slice(), Math.round(lastFinish.tSec * 1000));
        }
      }).catch(function () { runToken = null; });
    }
    beep(660, 0.09, "sine", 0, 0.1);
    if (player && model) spawnSparks(player.x, player.y, 10);
    if (navigator.vibrate) navigator.vibrate(15);
    startEngineAudio();
    startMusic();
    clipBlob = null; // Clip-recorder voorlopig uit: werkte niet betrouwbaar, knop verborgen
  }
  // Direct opnieuw: reset + meteen racen (geen tussen-scherm, minimale frictie).
  function instantRetry() {
    if (paused) { paused = false; showPauseOverlay(false); }
    resetRun();
    if (el.finish) el.finish.classList.add("hidden");
    if (el.ready) el.ready.classList.add("hidden");
    startRace();
  }
  function restart() { instantRetry(); }

  // Day navigation removed — handled by app.js track menu routing.
  // prevDay/nextDay/againBtn/nextBtn listeners removed; game.js no longer
  // registers UI-specific click handlers for the new routed app.
  // restartBtn HUD listener removed — app.js handles restart via pause/results UI.
  function sectorSquares() {
    if (!lastFinish || !lastFinish.sectors) return "";
    return lastFinish.sectors.map(function (d) {
      return d == null ? "⬛" : d <= 0 ? "🟩" : d <= 0.5 ? "🟨" : "🟥";
    }).join("");
  }
  function shareRun() {
    var code = "";
    try { if (GhostLink) code = GhostLink.encode(inputs); } catch (e) { code = ""; }
    var carParam = "";
    try {
      var curDef = currentCar();
      if (curDef && curDef.shape && CarDesign) {
        var designCode = CarDesign.encode({ id: curDef.id, name: curDef.name, color: curDef.color, glow: curDef.glow, shape: curDef.shape, by: curDef.by || "" });
        if (designCode && designCode.length < 900) carParam = "&cardesign=" + designCode;
      }
    } catch (e) { carParam = ""; }
    var url = location.origin + location.pathname + "?track=" + currentTrackId + "&car=" + currentCarId() +
              (code && code.length < 1800 ? "&ghost=" + code : "") + carParam;
    var sq = sectorSquares();
    var text = t("shareText", { day: String(currentTrackId || "").toUpperCase(), time: lastFinish ? fmtTime(lastFinish.tSec) : "--:--.--" }) +
               (sq ? " " + sq : "") +
               (lastFinish && lastFinish.grade ? " " + lastFinish.grade : "");
    function shareDone(msg) {
      var toast = document.getElementById("toast");
      if (!toast) return;
      toast.textContent = msg;
      toast.hidden = false;
      toast.classList.add("show");
      clearTimeout(shareDone._timer);
      shareDone._timer = setTimeout(function () {
        toast.classList.remove("show");
        toast.hidden = true;
      }, 2400);
    }
    function copyFallback() {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text + " " + url).then(function () {
          shareDone(t("shareCopied"));
        }, function () {
          shareDone(t("shareFailed"));
        });
      } else {
        shareDone(t("shareFailed"));
      }
    }
    function textFallback() {
      if (navigator.share) {
        navigator.share({ title: "Neon Lap", text: text, url: url }).then(function () {}, copyFallback);
      } else {
        copyFallback();
      }
    }
    if (!ShareCard || !model) { textFallback(); return; }
    // Eigen lijn één keer hersimuleren voor de witte path op de kaart.
    var playerSamples = [];
    try {
      var st = Sim.createState(model), at = Sim.makeInputPlayer(inputs);
      var guard = 0;
      while (!st.finished && guard++ < 60 * 300) {
        Sim.step(st, at(st.tick * 1000 / 60), model);
        if (st.tick % 5 === 0) playerSamples.push([st.x, st.y]);
      }
      playerSamples.push([st.x, st.y]);
    } catch (e) { playerSamples = []; }
    var gap = lastFinish && lastFinish.prevBestSec != null ? lastFinish.tSec - lastFinish.prevBestSec : null;
    var shareDayLabel = dayLabelText(trackData ? trackData.feel_label : "") + " · " + (days[dayIdx] || currentDateStr || "");
    var shareTimeText = lastFinish ? fmtTime(lastFinish.tSec) : "--:--.--";
    ShareCard.render({
      samples: model.samples,
      playerSamples: playerSamples,
      accent: accent,
      dayLabel: shareDayLabel,
      timeText: shareTimeText,
      deltaText: gap != null ? t("vsPB", { delta: fmtDelta(gap) }) : "",
      medalText: lastFinish ? (lastFinish.grade || "") : "",
      streakText: lastFinish && lastFinish.streak && lastFinish.streak.count > 0 ? "🔥" + lastFinish.streak.count : "",
      footerText: t("shareFooter")
    }).then(function (blob) {
      var file = null;
      try { file = new File([blob], "neon-lap.png", { type: "image/png" }); } catch (e) { file = null; }
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        return navigator.share({ files: [file], title: "Neon Lap", text: text, url: url }).then(function () {}, copyFallback);
      }
      textFallback();
    }).catch(textFallback);
  }
  // clipBtn removed — screen recorder deferred.
  // shareBtn HUD listener removed — app.js handles sharing via dedicated button.

  // ghostbtn HUD listener removed — app.js handles ghost selection via segmented control.
  // ---------- garage/store ----------
  function updateGarageBtn() {
    if (el.garageCarName) el.garageCarName.textContent = currentCar().name;
    if (el.coinBalance) el.coinBalance.textContent = wallet.coins;
    if (el.storeCoins) el.storeCoins.textContent = wallet.coins;
  }
  function carReqText(car) {
    if (car.kind === "free") return t("carFree");
    if (car.kind === "clean") return t("carReqClean", { n: car.need, have: Math.min(wallet.clean, car.need) });
    if (car.kind === "finishes") return t("carReqFinishes", { n: car.need, have: Math.min(wallet.finishes, car.need) });
    return "🪙 " + car.price;
  }
  function renderStore() {
    grantMilestones();
    updateGarageBtn();
    if (!el.carGrid) return;
    el.carGrid.innerHTML = "";
    CARS.forEach(function (car) {
      var owned = ownsCar(car.id), selected = currentCarId() === car.id;
      var card = document.createElement("div");
      card.className = "carcard" + (selected ? " selected" : "");
      var cv = document.createElement("canvas");
      cv.width = 280; cv.height = 150;
      drawCarShape(cv.getContext("2d"), 140, 78, 0, owned ? car.color : "#46587a", 1, 7.5, false, false, car.id, owned ? car.glow : "#5b739e");
      var nm = document.createElement("div"); nm.className = "carname"; nm.textContent = car.name;
      var rq = document.createElement("div"); rq.className = "carreq"; rq.textContent = carReqText(car);
      var btn = document.createElement("button"); btn.className = "carbtn";
      if (selected) {
        btn.textContent = "✓ " + t("carSelected"); btn.disabled = true;
      } else if (owned) {
        btn.textContent = t("carSelect");
        btn.addEventListener("click", function () {
          btn.blur(); wallet.car = car.id; saveWallet(); updateGarageBtn(); renderStore();
          beep(660, 0.09, "sine", 0, 0.1);
        });
      } else if (car.kind === "coins") {
        btn.textContent = "🪙 " + t("carBuy", { price: car.price });
        if (wallet.coins < car.price) btn.disabled = true; else btn.classList.add("buyable");
        btn.addEventListener("click", function () {
          btn.blur();
          if (wallet.coins < car.price || ownsCar(car.id)) return;
          wallet.coins -= car.price; wallet.owned.push(car.id); wallet.car = car.id;
          saveWallet(); updateGarageBtn(); renderStore();
          beep(523, 0.12, "sine", 0, 0.12); beep(784, 0.16, "sine", 0.1, 0.12);
        });
      } else {
        btn.textContent = "🔒 " + t("locked"); btn.disabled = true;
      }
      card.appendChild(cv); card.appendChild(nm); card.appendChild(rq); card.appendChild(btn);
      el.carGrid.appendChild(card);
    });
    // Custom car designer entry point intentionally hidden until purchase flow is ready.
  }
  function openStore() {
    storeOpen = true;
    if (el.ready) el.ready.classList.add("hidden");
    if (el.finish) el.finish.classList.add("hidden"); // finishpaneel ligt in de DOM ná de store: eerst verbergen
    if (el.store) el.store.classList.remove("hidden");
    renderStore();
  }
  function closeStore() {
    storeOpen = false;
    if (el.store) el.store.classList.add("hidden");
    if (mode === "finished") if (el.finish) el.finish.classList.remove("hidden");
    else if (mode === "ready" && trackData && el.ready) el.ready.classList.remove("hidden");
  }
  // garageBtn/finishGarageBtn HUD listeners removed — app.js handles garage via bottom nav.

  // ---------- auto-ontwerper (eigen/community-auto's; puur cosmetisch) ----------
  var designerOpen = false;
  var designTemplateId = "arrow";
  var designPoints = [];
  function designCurrentPoints() {
    if (designPoints.length >= 3 && CarDesign) {
      var n = CarDesign.normalize(designPoints);
      if (n) return n;
    }
    return CAR_SHAPES[designTemplateId] || CAR_SHAPES.arrow;
  }
  function drawDesignPreview() {
    var cv = document.getElementById("designPreview"); if (!cv) return;
    var pctx = cv.getContext("2d"); pctx.clearRect(0, 0, cv.width, cv.height);
    var colEl = document.getElementById("designColor"), gloEl = document.getElementById("designGlow");
    drawCarShape(cv.getContext("2d"), 140, 75, 0, colEl ? colEl.value : "#f5f7ff", 1, 13, false, false, designTemplateId, gloEl ? gloEl.value : "#00ffcc", designCurrentPoints());
  }
  function drawDesignCanvas() {
    var cv = document.getElementById("designCanvas"); if (!cv) return;
    var c = cv.getContext("2d");
    c.clearRect(0, 0, cv.width, cv.height);
    c.strokeStyle = "rgba(140,220,255,.25)"; c.lineWidth = 1;
    c.beginPath(); c.moveTo(cv.width / 2, 0); c.lineTo(cv.width / 2, cv.height); c.moveTo(0, cv.height / 2); c.lineTo(cv.width, cv.height / 2); c.stroke();
    if (designPoints.length) {
      c.strokeStyle = "#ffd23e"; c.lineWidth = 2; c.beginPath();
      designPoints.forEach(function (p, i) {
        var x = (p[0] + 5.8) / 11.6 * cv.width, y = (p[1] + 3.7) / 7.4 * cv.height;
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      });
      c.stroke();
      c.fillStyle = "#fff";
      designPoints.forEach(function (p) { var x = (p[0] + 5.8) / 11.6 * cv.width, y = (p[1] + 3.7) / 7.4 * cv.height; c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill(); });
    }
  }
  function refreshDesigner() { drawDesignCanvas(); drawDesignPreview(); }
  function buildDesignTemplates() {
    var row = document.getElementById("designTemplates"); if (!row) return;
    row.innerHTML = "";
    CARS.forEach(function (car) {
      var b = document.createElement("button");
      b.className = (car.id === designTemplateId ? "active" : "");
      var cv = document.createElement("canvas"); cv.width = 84; cv.height = 48;
      drawCarShape(cv.getContext("2d"), 42, 24, 0, car.color, 1, 4.2, false, false, car.id, car.glow);
      b.appendChild(cv);
      b.addEventListener("click", function () { designTemplateId = car.id; designPoints = []; buildDesignTemplates(); refreshDesigner(); });
      row.appendChild(b);
    });
  }
  function openDesigner() {
    designerOpen = true;
    var overlay = document.getElementById("designOverlay");
    if (overlay) overlay.classList.remove("hidden");
    buildDesignTemplates(); refreshDesigner();
  }
  function closeDesigner() {
    designerOpen = false;
    var overlay = document.getElementById("designOverlay");
    if (overlay) overlay.classList.add("hidden");
    try { renderStore(); } catch (e) {}
  }
  function designMsg(txt) { var m = document.getElementById("designMsg"); if (m) m.textContent = txt; }
  function currentDesignObject() {
    var pts = designPoints.length >= 3 && CarDesign ? CarDesign.normalize(designPoints) : null;
    if (!pts) pts = (CAR_SHAPES[designTemplateId] || CAR_SHAPES.arrow).map(function (p) { return [p[0], p[1]]; });
    if (CarDesign) { var n2 = CarDesign.normalize(pts); if (n2) pts = n2; }
    var nmEl = document.getElementById("designName");
    var colEl = document.getElementById("designColor"), gloEl = document.getElementById("designGlow");
    return { id: "custom-" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36),
             name: ((nmEl ? nmEl.value : "") || "").trim().slice(0, 16) || "Custom",
             color: colEl ? colEl.value : "#f5f7ff", glow: gloEl ? gloEl.value : "#00ffcc", shape: pts, by: "" };
  }
  var designCanvasEl = document.getElementById("designCanvas");
  if (designCanvasEl) designCanvasEl.addEventListener("click", function (ev) {
    var r = designCanvasEl.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var x = (ev.clientX - r.left) / r.width * 11.6 - 5.8;
    var y = (ev.clientY - r.top) / r.height * 7.4 - 3.7;
    if (designPoints.length >= 20) designPoints.shift();
    designPoints.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
    refreshDesigner();
  });
  ["designColor", "designGlow"].forEach(function (id) {
    var inp = document.getElementById(id);
    if (inp) inp.addEventListener("input", drawDesignPreview);
  });
  var dUndo = document.getElementById("designUndo"), dClear = document.getElementById("designClear");
  if (dUndo) dUndo.addEventListener("click", function (ev) { ev.currentTarget.blur(); designPoints.pop(); refreshDesigner(); });
  if (dClear) dClear.addEventListener("click", function (ev) { ev.currentTarget.blur(); designPoints = []; refreshDesigner(); });
  var dSave = document.getElementById("designSave");
  if (dSave) dSave.addEventListener("click", function (ev) {
    ev.currentTarget.blur();
    var d = currentDesignObject();
    if (addCustomCar(d, false)) { designMsg(t("designSaved")); beep(523, 0.12, "sine", 0, 0.12); beep(784, 0.16, "sine", 0.1, 0.12); }
    else designMsg(t("designInvalid"));
  });
  var dCopy = document.getElementById("designCopy");
  if (dCopy) dCopy.addEventListener("click", function (ev) {
    ev.currentTarget.blur();
    var code = CarDesign ? CarDesign.encode(currentDesignObject()) : null;
    if (!code) { designMsg(t("designInvalid")); return; }
    function fallbackCopy() { var ta = document.getElementById("designImportText"); if (ta) { ta.value = code; ta.select(); } designMsg(t("designCopied")); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(function () { designMsg(t("designCopied")); }, fallbackCopy);
    else fallbackCopy();
  });
  var dImportBtn = document.getElementById("designImportBtn");
  if (dImportBtn) dImportBtn.addEventListener("click", function (ev) {
    ev.currentTarget.blur();
    var ta = document.getElementById("designImportText");
    var d = CarDesign ? CarDesign.decode(ta ? ta.value : "") : null;
    if (d && addCustomCar(d, true)) { designMsg(t("designImported")); beep(660, 0.09, "sine", 0, 0.1); }
    else { designMsg(t("designInvalid")); beep(180, 0.12, "square", 0, 0.1); }
  });
  var dClose = document.getElementById("designClose");
  if (dClose) dClose.addEventListener("click", function (ev) { ev.currentTarget.blur(); closeDesigner(); });
  var designOverlayEl = document.getElementById("designOverlay");
  if (designOverlayEl) designOverlayEl.addEventListener("click", function (ev) { if (ev.target === designOverlayEl) closeDesigner(); });

  // ---------- instellingen: taal + geluid staan op de settings-route en in het pauzemenu ----------
  var coarsePointer = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  var settingsOpen = false;

  function toggleSound() {
    soundOn = !soundOn;
    try { localStorage.setItem("neonlap_sound", soundOn ? "on" : "off"); } catch (e) {}
    updateSoundBtn();
    if (soundOn) {
      ensureAudio();
      beep(660, 0.09, "sine", 0, 0.1);
      startMusic();
      if (mode === "racing") startEngineAudio();
    } else if (engineGain && audioCtx) {
      try { engineGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.05); } catch (e) {}
    }
  }
  [el.soundBtn, el.pauseSoundBtn].forEach(function (btn) {
    if (!btn) return;
    btn.addEventListener("click", function (ev) {
      ev.currentTarget.blur();
      toggleSound();
    });
  });
  [el.soundVolume, el.pauseSoundVolume].forEach(function (s) {
    if (!s) return;
    s.value = soundVolume;
    s.addEventListener("input", function () {
      soundVolume = Math.max(0, Math.min(100, Number(s.value)));
      try { localStorage.setItem("neonlap_sound_volume", String(soundVolume)); } catch (e) {}
      if (masterGain) masterGain.gain.value = soundVolume / 100;
      [el.soundVolume, el.pauseSoundVolume].forEach(function (o) {
        if (o && o !== s) o.value = soundVolume;
      });
    });
  });

  // ---------- track-testpaneel: elke library-track direct proberen ----------
  function segIntersectPt(a, b, c, d) {
    var r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]];
    var den = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(den) < 1e-12) return false;
    var t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
    var u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
    return t > 0.001 && t < 0.999 && u > 0.001 && u < 0.999;
  }
  function trackMetrics(data) {
    var m = new Sim.TrackModel(data.spline, currentSimConfig());
    var bestRun = 0, run = 0, i;
    for (i = 0; i < m.samples.length; i++) {
      if (m.limitAt(m.cum[i]) >= 66) {
        run += (i + 1 < m.cum.length ? m.cum[i + 1] - m.cum[i] : 2);
        if (run > bestRun) bestRun = run;
      } else run = 0;
    }
    var maxTurn = 0;
    for (i = 1; i < m.angles.length; i++) {
      var d = Math.abs(m.angles[i] - m.angles[i - 1]);
      d = Math.min(d, Math.PI * 2 - d);
      if (d > maxTurn) maxTurn = d;
    }
    var crosses = 0, pts = data.spline, n = pts.length;
    for (i = 0; i < n - 1; i += 3) {
      for (var j = i + 9; j < n - 1; j += 3) {
        if (segIntersectPt(pts[i], pts[i + 1], pts[j], pts[j + 1])) crosses++;
      }
    }
    return { len: Math.round(m.length), flatS: bestRun / 66, maxTurn: Math.round(maxTurn * 180 / Math.PI), crosses: crosses };
  }
  function buildTestList() {
    if (!el.testList || !library || !trackIndex) return;
    el.testList.innerHTML = "";
    var ids = (library.normal || []).concat(library.wacky || []);
    ids.forEach(function (id) {
      var meta = trackIndex[id];
      if (!meta) return;
      var feelTxt = t("feel." + meta.feel_label);
      if (feelTxt === "feel." + meta.feel_label) feelTxt = meta.feel_label;
      var row = document.createElement("button");
      row.type = "button";
      row.className = "testrow";
      var label = document.createElement("span");
      label.className = "testlabel";
      label.textContent = id.toUpperCase() + " · " + feelTxt + " · …";
      var badge = document.createElement("span");
      badge.className = "testbadge";
      badge.textContent = "…";
      row.appendChild(label); row.appendChild(badge);
      row.addEventListener("click", function (ev) {
        ev.currentTarget.blur();
        closeTest();
        practiceTrackActive = true;
        beep(660, 0.09, "sine", 0, 0.1);
        loadTrackById(id, dateStrOf(new Date())).then(function (ok) {
          if (ok !== false && window.NeonNav && typeof window.NeonNav.navigate === "function") {
            window.NeonNav.navigate("/play/race");
          }
        });
      });
      el.testList.appendChild(row);
      var devPromise = fetch("/tracks/" + meta.file.replace(/\.json$/, ".dev.json"))
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; });
      fetch("/tracks/" + meta.file)
        .then(function (r) { return r.json(); })
        .then(function (data) {
          var m = trackMetrics(data);
          return devPromise.then(function (dev) {
            label.textContent = id.toUpperCase() + " · " + feelTxt + " · " + (m.len / 1000).toFixed(1) + " km";
            var pbMs = null;
            try {
              var rawPb = localStorage.getItem("neonlap_best_" + id);
              if (rawPb) { var pbObj = JSON.parse(rawPb); if (pbObj && pbObj.timeMs) pbMs = pbObj.timeMs; }
            } catch (e) {}
            badge.className = "testbadge ok";
            if (pbMs) badge.textContent = "PB " + fmtTime(pbMs / 1000);
            else if (dev && dev.timeMs) badge.textContent = t("practiceTarget", { time: fmtTime(dev.timeMs / 1000) });
            else badge.textContent = t("practiceMode");
          });
        })
        .catch(function () { badge.textContent = "—"; });
    });
  }
  function openTest() {
    if (!el.testOverlay) return;
    testOpen = true;
    el.testOverlay.classList.remove("hidden");
    buildTestList();
  }
  function closeTest() {
    testOpen = false;
    if (el.testOverlay) el.testOverlay.classList.add("hidden");
  }
// testBtn/testClose/testOverlay listeners removed — app.js handles practice tracks via /play/practice route.

  // ---------- sim-stepping ----------
  function stepOnce() {
    // Ook bij direct stappen (dev-hook) geldt: geen tick vóór de eerste beweging.
    if (mode === "racing" && !launched && pressed) launchRace();
    // input vastleggen op de tick waarop hij effect heeft (voor replay/backend)
    if (pressed !== lastRecordedPressed) {
      inputs.push({ t: Math.round(player.tick * 1000 / 60), a: pressed ? 0 : 1 });
      lastRecordedPressed = pressed;
    }
    var prevHits = player.wallHits;
    Sim.step(player, pressed, model);
    if (ghost && !ghost.finished) Sim.step(ghost, ghostAt(ghost.tick * 1000 / 60), model);
    checkSectors();
    if (player.wallHits > prevHits) { spawnSparks(player.x, player.y, 14); beep(130, 0.08, "square", 0, 0.12); }
    if (player.surface === "gravel") spawnSparks(player.x, player.y, 1);
    else if (Math.abs(player.lat) >= model.cfg.TRACK_HALF - 2 && Math.abs(player.lat) < model.cfg.TRACK_HALF && player.v > 25 && player.tick % 6 === 0) spawnSparks(player.x, player.y, 1);
    // stijlbeloning: vlak langs de muur scheuren (feedback + coins, geen physics-boost)
    var alat = Math.abs(player.lat);
    if (player.v > 45 && alat >= model.cfg.TRACK_HALF - 3 && alat < model.cfg.TRACK_HALF - 0.4 && player.tick - lastStyleTick > 120) {
      lastStyleTick = player.tick;
      styleCount++;
      spawnSparks(player.x, player.y, 6);
      if (styleCount % 3 === 0) showCallout(t("style") + " x" + styleCount, true);
      beep(1175, 0.06, "sine", 0, 0.05);
    }
    updateEngineAudio();
    if (player.finished) finishRun();
  }

  // Golden-replay-check (ECC verification-loop): een PB wordt alleen opgeslagen
  // als de opgenomen inputs de run exact reproduceren. Voorkomt stille corruptie.
  function verifyRun(runInputs, expectedTick) {
    try {
      var st = Sim.simulate(model, runInputs, expectedTick / 60 + 5);
      return st.finished && Math.abs(st.tick - expectedTick) <= 2;
    } catch (e) { return false; }
  }

  // Dagelijkse streak (lokale data, alleen tellen op de echte dag van vandaag).
  // Freeze: elke 7 gespeelde dagen +1 freeze (max 3); een gemiste dag vreet
  // er een op i.p.v. de reeks te breken.
  function readStreak() {
    try {
      var raw = localStorage.getItem("neonlap_streak");
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function bumpStreak() {
    var today = new Date().toISOString().slice(0, 10);
    if (!trackData || !isTodaysRace()) return null;
    var streak = readStreak() || { lastDay: null, count: 0, longest: 0, freeze: 0, totalDays: 0 };
    if (typeof streak.freeze !== "number") streak.freeze = 0;
    if (typeof streak.totalDays !== "number") streak.totalDays = 0;
    streak.frozen = false;
    if (streak.lastDay === today) return streak;
    var gap = streak.lastDay ? Math.round((Date.parse(today) - Date.parse(streak.lastDay)) / 86400000) : null;
    if (gap === 1) {
      streak.count = (streak.count || 0) + 1;
    } else if (gap === 2 && streak.freeze > 0) {
      streak.freeze--; streak.count = (streak.count || 0) + 1; streak.frozen = true;
    } else {
      streak.count = 1;
    }
    streak.lastDay = today;
    streak.totalDays++;
    if (streak.totalDays % 7 === 0 && streak.freeze < 3) streak.freeze++;
    streak.longest = Math.max(streak.longest || 0, streak.count);
    try { localStorage.setItem("neonlap_streak", JSON.stringify(streak)); } catch (e) {}
    return streak;
  }

  // Build a plain data object describing the last finish — app.js renders the
  // results screen from it. No DOM here.
  function finishData() {
    if (!lastFinish) return null;
    var tSec = lastFinish.tSec, prevBestSec = lastFinish.prevBestSec, isPB = lastFinish.isPB;
    var gap = prevBestSec != null ? tSec - prevBestSec : null;
    var grade;
    if (!prevBestSec) grade = t("grade.first");
    else if (isPB) grade = t("grade.gold");
    else if (gap > 0 && gap <= 0.5) grade = t("grade.silver");
    else if (gap <= 2) grade = t("grade.bronze");
    else grade = t("grade.finisher");
    if (player.wallHits === 0) grade += " " + t("cleanBadge");
    lastFinish.grade = grade;
    var statsText = t("finishStats", { hits: player.wallHits, inputs: inputs.length, day: days[dayIdx] });
    if (wasAheadHalf) statsText += t("aheadHalfNote");
    if (stats) statsText += " · " + t("runNumber", { n: stats.attempts });
    if (lastFinish.streak && lastFinish.streak.count > 0) statsText += " · 🔥" + lastFinish.streak.count;
    if (lastFinish.streak && lastFinish.streak.frozen) statsText += " ❄ " + t("streakSaved");
    if (lastFinish.earned) statsText += " · 🪙 " + t("earnedCoins", { n: lastFinish.earned });
    if (lastFinish.sectors || lastFinish.sectorTimes) {
      var secParts = [0, 1, 2].map(function (i) {
        var d = lastFinish.sectors ? lastFinish.sectors[i] : null;
        var tSec = lastFinish.sectorTimes ? lastFinish.sectorTimes[i] : null;
        if (d == null && tSec == null) return null;
        return {
          sector: i + 1,
          timeMs: tSec != null ? Math.round(tSec * 1000) : null,
          timeText: tSec != null ? fmtSectorTime(tSec) : null,
          delta: d != null ? fmtDelta(d) : null
        };
      }).filter(Boolean);
      if (secParts.length) lastFinish.sectorParts = secParts;
    }
    return {
      timeSec: tSec, timeText: fmtTime(tSec),
      prevBestSec: prevBestSec, isPB: isPB, gap: gap,
      grade: grade, statsText: statsText,
      wallHits: player.wallHits, inputs: inputs.length,
      streak: lastFinish.streak, earned: lastFinish.earned,
      sectors: lastFinish.sectors, sobSec: lastFinish.sobSec, style: lastFinish.style,
      fluxEarned: lastFinish.earned || 0,
      submitStatus: submitStatusText()
    };
  }

  function renderFinishText() {
    var data = finishData();
    if (!data) return;
    // Dispatch event for app.js / routed UI
    dispatch("neonlap:race-finished", {
      timeSec: data.timeSec,
      timeText: data.timeText,
      delta: data.gap,
      isPB: data.isPB,
      grade: data.grade,
      bestTimeSec: data.prevBestSec,
      sectors: data.sectors,
      sectorParts: lastFinish ? lastFinish.sectorParts : null,
      fluxEarned: data.fluxEarned,
      fluxBreakdown: "",
      submitStatus: data.submitStatus,
      statsText: data.statsText,
      trackId: currentTrackId,
      day: currentDateStr,
      runSeq: runSeq,
      // Ads only count daily-track races; practice/test/archive never do.
      kind: (practiceTrackActive || testOpen || !isTodaysRace()) ? "practice" : "daily"
    });
    // Navigate to results screen when race finishes (routed UI)
    if (window.NeonNav && typeof window.NeonNav.navigate === "function") {
      window.NeonNav.navigate("/play/results");
    }
  }

  function applySubmitResult(res) {
    var status = res && res.status;
    if (status === "verified") submitState = { key: "verified", time: res.verified_time_ms };
    else if (status === "rejected") submitState = { key: "rejected", message: res && res.message };
    else if (status === "pending") submitState = { key: "pending", message: res && res.message };
    else submitState = { key: "unknown", message: res && res.message };
    renderSubmitStatus();
    dispatch("neonlap:submit", { status: submitState ? submitState.key : "unknown", day: runDay });
  }
  function applySubmitError(err) {
    if (err && err.status === 401) {
      Api.clearSession(); sessionUser = null; offlineProfile = false; renderAccount();
    }
    // Geen HTTP-status = netwerkfout/timeout: de run is niet verstuurd maar
    // wel lokaal bewaard (lokaal + finish-state); toon dat expliciet.
    var isNetwork = !err || !err.status;
    submitState = { key: "not-submitted", detail: isNetwork ? "network" : "error", message: err && err.message };
    renderSubmitStatus();
    dispatch("neonlap:submit", { status: submitState.key, detail: submitState.detail, day: runDay });
  }

  // Reference-only time upload; the Worker re-simulates the inputs. Local PB
  // and stats are already saved before this is ever called.
  //
  // The ranked token is acquired lazily: if `runToken` is still null (startRun
  // hasn't resolved, was rate-limited, or the network failed), we fetch one
  // right before uploading instead of silently dropping the run. A failed
  // upload is queued locally (queueRun) so nothing is lost when offline,
  // not logged in, or on an error — it is retried when the session returns.
  function submitRun(runInputs, claimedMs) {
    if (!Api) return;
    if (isExperimentalDriveStyle()) {
      submitState = { key: "not-submitted", detail: "experimental-style", message: "Experimental drive style (local test only, not submitted)" };
      renderSubmitStatus();
      return;
    }
    var seq = runSeq;
    submitState = { key: "submitting" };
    renderSubmitStatus();
    function doUpload(token) {
      Api.uploadRun(token, runInputs, claimedMs).then(function (res) {
        if (seq !== runSeq) return;
        applySubmitResult(res);
        if (res.status === "verified" || res.status === "rejected") clearQueuedRun(currentDateStr, currentTrackId);
      }).catch(function (err) {
        if (seq !== runSeq) return;
        if (err && err.status === 401) { Api.clearSession(); sessionUser = null; offlineProfile = false; renderAccount(); }
        applySubmitError(err);
        queueRun(runInputs, claimedMs, currentDateStr, currentTrackId);
      });
    }
    if (runToken) {
      doUpload(runToken);
      return;
    }
    // No token yet: get one now (also covers rate-limit / network failures
    // from launchRace's fire-and-forget startRun).
    if (isSignedIn() && isTodaysRace() && !testOpen) {
      Api.startRun(currentDateStr).then(function (res) {
        if (seq !== runSeq) return;
        if (!res || !res.token) { applySubmitError(new Error("no run token")); queueRun(runInputs, claimedMs, currentDateStr, currentTrackId); return; }
        runToken = res.token;
        doUpload(res.token);
      }).catch(function (err) {
        if (seq !== runSeq) return;
        applySubmitError(err);
        queueRun(runInputs, claimedMs, currentDateStr, currentTrackId);
      });
      return;
    }
    submitState = { key: "not-submitted", detail: isSignedIn() ? "offline" : "guest" };
    renderSubmitStatus();
    // Ook als gast of offline: bewaar lokaal zodat de run niet verloren gaat
    // wanneer er later wordt ingelogd of de verbinding terugkeert.
    queueRun(runInputs, claimedMs, currentDateStr, currentTrackId);
  }

  // ---------- veilige lokale opslag van niet-verzonden runs en PB's ----------
  // Runs die niet meteen naar de server konden (offline, geen token, fout)
  // worden lokaal bewaard met een handtekening. Ze worden later opnieuw
  // aangeboden zodra de sessie weer actief is. De handtekening voorkomt dat
  // tijden via localStorage zomaar kunnen worden aangepast.
  var LS_QUEUE_KEY = "neonlap_queue";
  var LS_BEST_PREFIX = "neonlap_best_";
  var LOCAL_KEY_ID = "neonlap_local_key";
  var signingKey = null; // CryptoKey, geluid via initLocalSigningKey()

  function initLocalSigningKey() {
    if (!crypto || !crypto.subtle) return Promise.resolve();
    if (signingKey) return Promise.resolve(signingKey);
    var raw = null;
    try { raw = localStorage.getItem(LOCAL_KEY_ID); } catch (e) {}
    var keyData;
    if (raw) {
      try { keyData = Uint8Array.from(atob(raw), function (c) { return c.charCodeAt(0); }); } catch (e) { keyData = null; }
    }
    if (!keyData) {
      keyData = new Uint8Array(32);
      crypto.getRandomValues(keyData);
      try { localStorage.setItem(LOCAL_KEY_ID, btoa(String.fromCharCode.apply(null, keyData))); } catch (e) {}
    }
    return crypto.subtle.importKey("raw", keyData, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]).then(function (k) {
      signingKey = k;
      return k;
    });
  }
  function signLocal(payload) {
    if (!signingKey) return Promise.resolve(payload); // geen crypto: nog steeds opslaan, maar zonder sig
    var text = JSON.stringify(payload);
    return crypto.subtle.sign({ name: "HMAC" }, signingKey, new TextEncoder().encode(text)).then(function (sig) {
      return { d: payload, s: btoa(String.fromCharCode.apply(null, new Uint8Array(sig))) };
    });
  }
  function verifyLocal(signed) {
    if (!signingKey || !signed || !signed.d || !signed.s) return null;
    try {
      var text = JSON.stringify(signed.d);
      var sig = Uint8Array.from(atob(signed.s), function (c) { return c.charCodeAt(0); });
      return crypto.subtle.verify({ name: "HMAC" }, signingKey, sig, new TextEncoder().encode(text)).then(function (ok) {
        return ok ? signed.d : null;
      });
    } catch (e) { return Promise.resolve(null); }
  }

  var QUEUE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // runs worden 7 dagen bewaard
  function queueKey() { return LS_QUEUE_KEY; }
  function readQueue() {
    try {
      var raw = localStorage.getItem(LS_QUEUE_KEY);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function writeQueue(arr) {
    try { localStorage.setItem(LS_QUEUE_KEY, JSON.stringify(arr)); } catch (e) {}
  }
  function queueRun(inputs, claimedMs, day, trackId) {
    if (!inputs || !Array.isArray(inputs) || !day || !trackId) return;
    var entry = { id: "q-" + Date.now().toString(36) + "-" + Math.floor(Math.random() * 10000).toString(36), inputs: inputs, claimedMs: claimedMs, day: day, trackId: trackId, savedAt: Date.now() };
    initLocalSigningKey().then(function () {
      signLocal(entry).then(function (signed) {
        var q = readQueue();
        // vervang bestaande entry voor dezelfde dag/track (enige actieve queued run)
        q = q.filter(function (e) { return !(e.trackId === trackId && e.day === day); });
        q.push(signed);
        // TTL opruimen
        var now = Date.now();
        q = q.filter(function (e) { return e.savedAt && now - e.savedAt < QUEUE_TTL_MS; });
        writeQueue(q);
        renderSubmitStatus();
      });
    });
  }
  function clearQueuedRun(day, trackId) {
    var q = readQueue().filter(function (e) { return !(e.trackId === trackId && e.day === day); });
    writeQueue(q);
  }
  function submitQueuedRuns() {
    if (!Api || !isSignedIn()) return;
    initLocalSigningKey().then(function () {
      var q = readQueue();
      if (!q.length) return;
      var pending = q;
      q.forEach(function (signed) {
        verifyLocal(signed).then(function (entry) {
          if (!entry) { // ongeldige handtekening: verwijder
            var q2 = readQueue().filter(function (e) { return e.id !== signed.id; });
            writeQueue(q2);
            return;
          }
          if (entry.day !== dateStrOf(new Date())) { // alleen de dag van vandaag nog proberen
            var q3 = readQueue().filter(function (e) { return e.id !== signed.id; });
            writeQueue(q3);
            return;
          }
          submitState = { key: "submitting" };
          renderSubmitStatus();
          Api.startRun(entry.day).then(function (start) {
            var token = start && start.token;
            if (!token) throw new Error("no run token");
            return Api.uploadRun(token, entry.inputs, entry.claimedMs);
          }).then(function (res) {
            applySubmitResult(res);
            if (res.status === "verified" || res.status === "rejected") {
              clearQueuedRun(entry.day, entry.trackId);
            }
          }).catch(function (err) {
            applySubmitError(err);
            // blijft in de queue voor een volgende poging
          });
        });
      });
    });
  }

  // Teruggekeerd van Google OAuth: dien de run in die als gast op het
  // finishscherm op "Sign in" is geklikt. sessionStorage overleeft de redirect.
  function consumePendingRun() {
    var raw = null;
    try { raw = sessionStorage.getItem(PENDING_KEY); } catch (e) { return; }
    if (!raw || !Api || !isSignedIn()) return;
    clearPendingRun();
    var pending = null;
    try { pending = JSON.parse(raw); } catch (e) { return; }
    if (!pending || !Array.isArray(pending.inputs) || !pending.day) return;
    if (Date.now() - (pending.savedAt || 0) > PENDING_TTL_MS) return;
    if (pending.day !== dateStrOf(new Date())) return; // alleen de dag van vandaag
    submitState = { key: "submitting" };
    renderSubmitStatus();
    Api.startRun(pending.day).then(function (start) {
      var token = start && start.token;
      if (!token) throw new Error("no run token");
      return Api.uploadRun(token, pending.inputs, pending.claimedMs);
    }).then(applySubmitResult).catch(applySubmitError);
  }

  function finishRun() {
    mode = "finished";
    setDayNavLocked(false);
    // restartBtn display removed — app.js handles UI state.
    disarmRestart();
    stopEngineAudio();
    var tSec = player.tick / 60;
    var prevBestSec = best ? best.timeMs / 1000 : null;
    var isPB = !best || tSec < prevBestSec;
    if (isPB && verifyRun(inputs, player.tick)) {
      best = { timeMs: Math.round(tSec * 1000), inputs: inputs.slice(), seed: trackData.seed, carId: currentCarId() };
      saveBest();
      if (stats) stats.pbSet++;
    } else if (isPB) {
      isPB = false; // replay klopt niet: PB niet overschrijven (toont als vs-PB naast oude PB)
      if (prevBestSec != null) prevBestSec = prevBestSec; // ongewijzigd
    }
    var prevSoB = null;
    // S3 is the final segment (2/3 -> finish).
    sectorPlayerTimes[2] = player.tick;
    if (sectorGhostTimes && sectorGhostTimes[2] != null) {
      var s3Prev = sectorPlayerTimes[1] != null ? sectorPlayerTimes[1] : 0;
      setSectorHud(2, (player.tick - s3Prev) / 60, (player.tick - sectorGhostTimes[2]) / 60);
    } else {
      var s3PrevOnly = sectorPlayerTimes[1] != null ? sectorPlayerTimes[1] : 0;
      setSectorHud(2, (player.tick - s3PrevOnly) / 60, null);
    }
    if (stats) {
      if (Array.isArray(stats.bestSegs) && stats.bestSegs.length === 3 && stats.bestSegs.every(function (v) { return typeof v === "number"; })) {
        prevSoB = stats.bestSegs[0] + stats.bestSegs[1] + stats.bestSegs[2];
      }
      stats.finishes++;
      if (player.wallHits === 0) stats.clean++;
      var segs = [
        sectorPlayerTimes[0],
        sectorPlayerTimes[1] != null && sectorPlayerTimes[0] != null ? sectorPlayerTimes[1] - sectorPlayerTimes[0] : null,
        sectorPlayerTimes[2] != null && sectorPlayerTimes[1] != null ? sectorPlayerTimes[2] - sectorPlayerTimes[1] : null
      ];
      if (!Array.isArray(stats.bestSegs) || stats.bestSegs.length !== 3) stats.bestSegs = [null, null, null];
      segs.forEach(function (v, i) { if (typeof v === "number" && v > 0 && isFinite(v) && (stats.bestSegs[i] == null || v < stats.bestSegs[i])) stats.bestSegs[i] = v; });
      saveStats();
    }
    var earned = 10 + (player.wallHits === 0 ? 5 : 0) + (isPB ? 10 : 0) + Math.min(5, styleCount);
    wallet.coins += earned; wallet.finishes++;
    if (player.wallHits === 0) wallet.clean++;
    grantMilestones(); saveWallet(); updateGarageBtn();
    saveLast({ timeMs: Math.round(tSec * 1000), inputs: inputs.slice(), seed: trackData.seed, carId: currentCarId() });
    var sectorDeltas = sectorGhostTimes ? sectorPlayerTimes.map(function (pt, i) {
      return (pt != null && sectorGhostTimes[i] != null) ? (pt - sectorGhostTimes[i]) / 60 : null;
    }) : null;
    var sectorTimes = sectorPlayerTimes.map(function (pt, i) {
      var prev = i > 0 ? sectorPlayerTimes[i - 1] : 0;
      return (pt != null && prev != null) ? (pt - prev) / 60 : null;
    });
    lastFinish = { tSec: tSec, prevBestSec: prevBestSec, isPB: isPB, streak: bumpStreak(), sectors: sectorDeltas, sectorTimes: sectorTimes, earned: earned, sobSec: prevSoB != null ? prevSoB / 60 : null, style: styleCount };
    if (isPB) { beep(523, 0.12, "sine", 0, 0.12); beep(659, 0.12, "sine", 0.09, 0.12); beep(784, 0.18, "sine", 0.18, 0.12); }
    else beep(440, 0.14, "sine", 0, 0.1);
    refreshRunHeader();
    el.timer.textContent = fmtTime(tSec); lastTimerStr = el.timer.textContent;
    el.progPlayer.style.left = "100%";
    if (isPB) spawnSparks(player.x, player.y, 36);
    if (el.finish) {
      var fPanel = el.finish.querySelector(".panel");
      if (fPanel) { fPanel.classList.remove("pop"); void fPanel.offsetWidth; fPanel.classList.add("pop"); }
      el.finish.classList.remove("hidden");
    }
    if (navigator.vibrate) navigator.vibrate(isPB ? [30, 40, 30] : 30);
    // Local save is done above. Network is optional and never blocks the game:
    // submitRun haalt zelf een token op (indien nodig) en zet de run in de
    // lokale queue bij offline/fout, zodat niets verloren gaat.
    submitRun(inputs.slice(), Math.round(tSec * 1000));
    renderFinishText();
    // Eerste finish als gast: één keer een duwtje richting inloggen.
    maybeShowLoginPrompt();
  }

  function spawnSparks(x, y, n) {
    for (var i = 0; i < n && particles.length < 240; i++) {
      var a = Math.random() * Math.PI * 2, sp = 6 + Math.random() * 22;
      particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.35 + Math.random() * 0.3, t: 0 });
    }
  }

  // ---------- rendering ----------
  function visibleSamples() {
    // world-rect dat in beeld is (ruim genomen voor de zoom-uit)
    var hw = W / camScale, hh = H / camScale;
    return { x0: camX - hw, x1: camX + hw, y0: camY - hh, y1: camY + hh };
  }

  function strokeTrackBand(halfWidth, style, alpha) {
    var cfg = model.cfg, view = visibleSamples(), s = model.samples, n = s.length;
    ctx.strokeStyle = style; ctx.globalAlpha = alpha;
    ctx.lineWidth = halfWidth * 2; ctx.lineJoin = "round"; ctx.lineCap = "round";
    ctx.beginPath();
    var pen = false;
    for (var i = 0; i < n; i++) {
      var p = s[i];
      var inView = p[0] > view.x0 && p[0] < view.x1 && p[1] > view.y0 && p[1] < view.y1;
      if (inView) {
        if (!pen) { ctx.moveTo(p[0], p[1]); pen = true; }
        else ctx.lineTo(p[0], p[1]);
      } else pen = false;
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function strokeOffsetEdges() {
    var cfg = model.cfg, view = visibleSamples(), s = model.samples, n = s.length;
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    [-1, 1].forEach(function (side) {
      // glow-lagen
      [[cfg.TRACK_HALF + 2.2, 0.16], [cfg.TRACK_HALF + 1.0, 0.35]].forEach(function (layer) {
        ctx.strokeStyle = accent; ctx.globalAlpha = layer[1]; ctx.lineWidth = 1.6;
        ctx.beginPath();
        var pen = false;
        for (var i = 0; i < n; i++) {
          var a = model.at(model.cum[i]);
          var x = a.x + a.nx * side * layer[0], y = a.y + a.ny * side * layer[0];
          var inView = x > view.x0 && x < view.x1 && y > view.y0 && y < view.y1;
          if (inView) { if (!pen) { ctx.moveTo(x, y); pen = true; } else ctx.lineTo(x, y); }
          else pen = false;
        }
        ctx.stroke();
      });
    });
    ctx.globalAlpha = 1;
  }

  function drawTrack() {
    var cfg = model.cfg;
    strokeTrackBand(cfg.GRAVEL_HALF, "#241d33", 1);            // grindband
    strokeTrackBand(cfg.TRACK_HALF, "#101830", 1);             // asfalt
    strokeOffsetEdges();                                        // neon randen
    // Markeringen zitten op de track, niet op de camera. Het dash-patroon
    // begint daarom bij sample 0 (vaste fase) in plaats van bij de eerste
    // zichtbare sample — anders lijken de strepen met de snelheid mee te glijden.
    var view = visibleSamples(), s = model.samples, n = s.length;
    ctx.save();
    ctx.strokeStyle = "rgba(200,230,255,0.20)"; ctx.lineWidth = 0.7;
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.moveTo(s[0][0], s[0][1]);
    for (var i = 1; i < n; i++) ctx.lineTo(s[i][0], s[i][1]);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
    // chevrons: vaste booglengte-stap (~120 units), onafhankelijk van
    // sample-index en camera. Zelfde spacing op normale en wacky tracks.
    ctx.strokeStyle = accent; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.1; ctx.lineCap = "round";
    for (var dist = 0; dist < model.length; dist += 120) {
      var a = model.at(dist);
      if (a.x < view.x0 || a.x > view.x1 || a.y < view.y0 || a.y > view.y1) continue;
      var tipx = a.x + a.tx * 3.4, tipy = a.y + a.ty * 3.4;
      var lx = tipx - (a.tx * 2.6 + a.nx * 2.2), ly = tipy - (a.ty * 2.6 + a.ny * 2.2);
      var rx = tipx - (a.tx * 2.6 - a.nx * 2.2), ry = tipy - (a.ty * 2.6 - a.ny * 2.2);
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(tipx, tipy); ctx.lineTo(rx, ry); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // start/finish lijn: geblokt lint dwars over het asfalt
    var st0 = model.at(0);
    ctx.save();
    ctx.translate(st0.x, st0.y); ctx.rotate(Math.atan2(st0.ty, st0.tx));
    var sq = 2.2, rows = Math.round((cfg.TRACK_HALF * 2) / sq);
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < 2; c++) {
        ctx.fillStyle = (r + c) % 2 ? "rgba(255,255,255,0.85)" : "rgba(10,14,26,0.9)";
        ctx.fillRect(-sq + c * sq, -cfg.TRACK_HALF + r * sq, sq, sq);
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawTrail(points, color, widthU) {
    if (points.length < 2) return;
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (var i = 1; i < points.length; i++) {
      var f = i / points.length;
      ctx.strokeStyle = color;
      ctx.globalAlpha = f * 0.55;
      ctx.lineWidth = widthU * (0.3 + 0.7 * f);
      ctx.beginPath();
      ctx.moveTo(points[i - 1].x, points[i - 1].y);
      ctx.lineTo(points[i].x, points[i].y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  var CAR_SHAPES = {
    arrow:   [[4.4, 0], [1.6, -2.0], [-3.4, -1.7], [-4.0, 0], [-3.4, 1.7], [1.6, 2.0]],
    comet:   [[4.4, 0], [1.2, -2.1], [-2.0, -3.5], [-4.4, -2.7], [-3.2, 0], [-4.4, 2.7], [-2.0, 3.5], [1.2, 2.1]],
    viper:   [[5.8, 0], [2.0, -1.4], [-3.8, -1.5], [-4.6, 0], [-3.8, 1.5], [2.0, 1.4]],
    falcon:  [[4.2, 0], [1.4, -2.2], [-1.6, -3.7], [-4.6, -3.3], [-4.6, 3.3], [-1.6, 3.7], [1.4, 2.2]],
    phantom: [[4.8, 0], [2.0, -2.4], [-2.0, -2.6], [-4.8, -1.2], [-5.4, 0], [-4.8, 1.2], [-2.0, 2.6], [2.0, 2.4]],
    aurum:   [[4.4, 0], [1.8, -2.2], [-3.0, -2.4], [-4.2, -1.2], [-4.2, 1.2], [-3.0, 2.4], [1.8, 2.2]]
  };
  function drawCarShape(c, x, y, angle, color, alpha, scaleMul, isPlayer, braking, carId, glow, shapePts) {
    var cdef = customCarById(carId);
    var pts = shapePts || (cdef && cdef.shape) || CAR_SHAPES[carId] || CAR_SHAPES.arrow;
    c.save();
    c.translate(x, y); c.rotate(angle); c.scale(scaleMul, scaleMul);
    c.globalAlpha = alpha;
    c.shadowColor = glow || color; c.shadowBlur = isPlayer ? 16 : 10;
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath(); c.fill();
    c.shadowBlur = 0;
    if (carId === "falcon") { // achtervleugel
      c.fillStyle = glow || color;
      c.fillRect(-5.2, -3.4, 1.1, 6.8);
    }
    if (carId === "phantom") {
      c.fillStyle = glow || color;
      c.beginPath(); c.ellipse(0.4, 0, 1.9, 1.1, 0, 0, Math.PI * 2); c.fill();
    } else {
      c.fillStyle = "rgba(4,10,18,0.85)";
      c.beginPath(); c.ellipse(0.2, 0, 1.7, 1.05, 0, 0, Math.PI * 2); c.fill();
    }
    // neus-streep
    c.fillStyle = glow || "rgba(255,255,255,0.75)";
    c.globalAlpha = alpha * 0.85;
    c.fillRect(carId === "viper" ? 3.0 : 2.2, -0.35, 1.8, 0.7);
    c.globalAlpha = alpha;
    // remlichten
    if (isPlayer && braking) {
      c.fillStyle = "#ff3b47";
      c.shadowColor = "#ff3b47"; c.shadowBlur = 10;
      c.fillRect(-4.1, -1.5, 0.9, 0.8); c.fillRect(-4.1, 0.7, 0.9, 0.8);
      c.shadowBlur = 0;
    }
    c.restore();
    c.globalAlpha = 1;
  }

  function drawParticles(dt) {
    ctx.fillStyle = "#ffb03a";
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.t += dt;
      if (p.t >= p.life) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.92; p.vy *= 0.92;
      ctx.globalAlpha = 1 - p.t / p.life;
      ctx.beginPath(); ctx.arc(p.x, p.y, 0.55, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function render(dt) {
    if (!model) return;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = "#050816";
    ctx.fillRect(0, 0, W, H);

    // camera: gecentreerd op auto + kijk vooruit in rijrichting, zoomt uit met snelheid
    var p = Sim.worldPos(player);
    var speedFrac = Math.min(1, player.v / model.cfg.MAX_SPEED);
    var targetScale = (H / 175) / (1 + speedFrac * 0.32);
    camScale += (targetScale - camScale) * Math.min(1, dt * 4);
    var lookX = p.x + Math.cos(player.phi) * player.v * 0.22;
    var lookY = p.y + Math.sin(player.phi) * player.v * 0.22;
    if (mode === "ready") { lookX = p.x - 24; lookY = p.y - 52; } // auto onder het paneel in beeld
    camX += (lookX - camX) * Math.min(1, dt * 8);
    camY += (lookY - camY) * Math.min(1, dt * 8);

    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(camScale, camScale);
    ctx.translate(-camX, -camY);

    drawDotGridInWorld();
    drawTrack();
    drawTrail(ghostTrail, "#ffffff", 1.6);
    if (ghost && !ghost.finished && mode === "racing") {
      var g = Sim.worldPos(ghost);
      ctx.save(); ctx.setLineDash([4, 3]);
      var gAlpha = Math.abs(ghost.progress - player.progress) < 25 ? 0.85 : 0.42;
      drawCarShape(ctx, g.x, g.y, g.angle, "#ffb3d9", gAlpha, 1.0, false, false, ghostCarId, "#ffb3d9");
      ctx.restore();
      ctx.save();
      ctx.font = "4.5px sans-serif"; ctx.fillStyle = "rgba(255,255,255,0.8)";
      ctx.textAlign = "center";
      ctx.fillText(ghostLabelText, g.x, g.y - 5);
      ctx.restore();
    }
    drawTrail(trail, accent, 2.2);
    var pc = currentCar();
    drawCarShape(ctx, p.x, p.y, p.angle, isSurfaceBad() ? "#ffd9c2" : pc.color, 1, 1.18, true, !pressed && player.v > 2, pc.id, pc.glow);
    drawParticles(dt);
    ctx.restore();

    // Nachtvariant (Rare Friday): donkere vignette, licht rond de wagen
    if (variant === "night") {
      var grd = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.18, W / 2, H / 2, Math.max(W, H) * 0.75);
      grd.addColorStop(0, "rgba(2,4,14,0)");
      grd.addColorStop(1, "rgba(2,4,14,0.78)");
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, W, H);
    }

    // Snelheidslijnen bij topsnelheid (schermruimte, vaste seeded patronen).
    if (mode === "racing" && speedFrac > 0.8) {
      ctx.save();
      ctx.strokeStyle = "rgba(180,230,255," + (0.3 * ((speedFrac - 0.8) / 0.2)).toFixed(3) + ")";
      ctx.lineWidth = 1.5; ctx.lineCap = "round";
      var cx = W / 2, cy = H / 2, R0 = Math.max(W, H) * 0.36;
      for (var li = 0; li < 14; li++) {
        var seed = Math.sin(li * 127.1 + Math.floor(player.tick / 3) * 311.7) * 43758.5453;
        var fr = seed - Math.floor(seed);
        var ang = fr * Math.PI * 2;
        var len = 26 + fr * 44;
        var r0 = R0 + ((li * 37) % 60);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
        ctx.lineTo(cx + Math.cos(ang) * (r0 + len), cy + Math.sin(ang) * (r0 + len));
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function isSurfaceBad() { return player.surface !== "track"; }

  function drawDotGridInWorld() {
    var view = visibleSamples();
    ctx.fillStyle = "rgba(120,180,255,0.09)";
    var sp = 10;
    var x0 = Math.floor(view.x0 / sp) * sp, y0 = Math.floor(view.y0 / sp) * sp;
    for (var x = x0; x < view.x1; x += sp) {
      for (var y = y0; y < view.y1; y += sp) {
        ctx.fillRect(x, y, 0.5, 0.5);
      }
    }
  }

  // ---------- HUD ----------
  var lastTimerStr = "", lastDeltaStr = "";
  function updateHUD() {
    var tStr = fmtTime(player.tick / 60);
    if (tStr !== lastTimerStr) { el.timer.textContent = tStr; lastTimerStr = tStr; }

    // Zolang de auto stilstaat: "HOLD TO START" i.p.v. de gewone hint, zodat
    // zichtbaar is dat de timer nog niet loopt.
    var wantHint = (mode === "racing" && !launched) ? t("holdToStart") : t("hint");
    if (el.hint && el.hint.textContent !== wantHint) el.hint.textContent = wantHint;

    if (ghost && mode === "racing" && launched && !ghost.finished) {
      var refSpeed = Math.max(20, player.v, ghost.v * 0.6);
      var dSec = (ghost.progress - player.progress) / refSpeed;
      var dStr = fmtDelta(dSec);
      if (dStr !== lastDeltaStr) {
        el.delta.textContent = dStr;
        var dCls = "delta" + (dSec > 0 ? " slow" : "");
        if (dSec <= 0 && player.progress > model.length * 0.7 && Math.abs(dSec) <= 0.5) dCls += " onpace";
        el.delta.className = dCls;
        lastDeltaStr = dStr;
      }
      var sign = dSec < -0.04 ? -1 : dSec > 0.04 ? 1 : prevDeltaSign;
      if (sign !== 0 && prevDeltaSign !== 0 && sign !== prevDeltaSign && player.tick - lastOvertakeTick > 150) {
        lastOvertakeTick = player.tick;
        showCallout(t(sign < 0 ? "ahead" : "behind"), sign < 0);
        if (navigator.vibrate) navigator.vibrate(18);
        beep(sign < 0 ? 990 : 330, 0.08, "sine", 0, 0.07);
      }
      if (sign !== 0) prevDeltaSign = sign;
      el.progGhost.style.left = (Math.min(1, ghost.progress / model.length) * 100) + "%";
    } else if (mode === "racing") {
      if (lastDeltaStr !== "none") { el.delta.textContent = "--.--"; el.delta.className = "delta none"; lastDeltaStr = "none"; }
    }

    el.progPlayer.style.left = (Math.min(1, Math.max(0, player.progress / model.length)) * 100) + "%";

    // remwaarschuwing: bochtlimiet vooruit ligt ruim onder huidige snelheid
    if (mode === "racing" && player.v > 18) {
      var lim = model.minLimitAhead(player.s, player.v * 0.85);
      el.brakeWarn.style.display = player.v > lim + 5 ? "block" : "none";
    } else el.brakeWarn.style.display = "none";

    if (mode === "racing" && launched) {
      hintTimer += 1;
      if (hintTimer > 60 * 6) el.hint.classList.add("faded");
      if (!halfChecked && ghost && player.progress >= model.length * 0.5) {
        halfChecked = true;
        wasAheadHalf = player.progress > ghost.progress;
        if (wasAheadHalf && stats) { stats.aheadHalf++; saveStats(); }
      }
      // restartBtn display removed — app.js handles UI state.
    }
  }

  // ---------- hoofdloop (fixed timestep) ----------
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!lastTs) { lastTs = ts; return; }
    var dt = Math.min(0.25, (ts - lastTs) / 1000);
    lastTs = ts;
    if (!model) return;
    var raceView = document.getElementById("race-view");
    var raceVisible = isRaceRoute() && !(raceView && raceView.hidden);
    if (paused) { if (raceVisible) render(dt); return; }
    if (!raceVisible && mode !== "racing") { accumulator = 0; return; }

    if (mode === "racing") {
      // Klok gaat pas lopen bij de eerste gas-input: de auto moet eerst bewegen.
      if (!launched && pressed) launchRace();
      if (launched) {
        accumulator += dt;
        var stepDt = Sim.CONFIG.DT, guard = 0;
        while (accumulator >= stepDt && guard < 12) {
          stepOnce();
          accumulator -= stepDt;
          guard++;
          if (mode !== "racing") break;
        }
        if (guard >= 12) accumulator = 0;

        var p = Sim.worldPos(player);
        trail.push({ x: p.x, y: p.y });
        if (trail.length > 80) trail.shift();
        if (ghost && !ghost.finished) {
          var g = Sim.worldPos(ghost);
          ghostTrail.push({ x: g.x, y: g.y });
          if (ghostTrail.length > 80) ghostTrail.shift();
        }
      }
    }
    render(dt);
    if (mode === "racing" || mode === "ready" || mode === "finished") updateHUD();
  }
  requestAnimationFrame(frame);

  // ---------- pauze ----------
  function showPauseOverlay(show) {
    var overlay = document.getElementById("pauseOverlay");
    if (overlay) { overlay.classList.toggle("hidden", !show); overlay.hidden = !show; }
    if (show) {
      if (el.pauseTime && player) el.pauseTime.textContent = fmtTime(player.tick / 60);
      if (el.pauseTrack) el.pauseTrack.textContent = trackData ? dayLabelText(trackData.feel_label) : "—";
      var settingsPanel = document.getElementById("pauseSettingsPanel");
      var detailsPanel = document.getElementById("raceDetailsPanel");
      if (settingsPanel) settingsPanel.classList.add("hidden");
      if (detailsPanel) {
        if (trackData && model) {
          detailsPanel.innerHTML = "";
          var line1 = document.createElement("div");
          line1.className = "sub";
          line1.textContent = trackInfoText();
          var line2 = document.createElement("div");
          line2.className = "sub";
          line2.textContent = pbInfoText();
          detailsPanel.appendChild(line1);
          detailsPanel.appendChild(line2);
        }
        detailsPanel.classList.add("hidden");
      }
    }
  }
  function pauseRace() {
    if (mode !== "racing" || paused) return;
    paused = true;
    pressed = false;
    activePointerId = null;
    stopEngineAudio();
    showPauseOverlay(true);
  }
  function resumeRace() {
    if (!paused) return;
    paused = false;
    showPauseOverlay(false);
    accumulator = 0;
    lastTs = 0;
  }
  function togglePause() {
    if (paused) resumeRace(); else pauseRace();
  }
  if (el.pauseBtn) el.pauseBtn.addEventListener("click", function (ev) { ev.preventDefault(); ev.stopPropagation(); togglePause(); });

  // ---------- taalkeuze ----------
  function refreshDynamic() {
    if (I18n) I18n.applyStatic();
    updateSoundBtn();
    updateGarageBtn();
    renderAccount();
    renderSubmitStatus();
    updateCountdowns();
    if (storeOpen || /\/garage\/?$/.test(location.pathname || "")) renderStore();
    if (testOpen || /\/practice\/?$/.test(location.pathname || "")) buildTestList();
    if (trackData && model) {
      if (el.dayLabel) el.dayLabel.textContent = dayLabelText(trackData.feel_label);
      if (el.readyInfo) el.readyInfo.textContent = trackInfoText();
    }
    refreshRunHeader();
    if (mode === "finished") renderFinishText();
  }
  function buildLangPicker() {
    if (!I18n) return;
    [el.langSelect, el.pauseLangSelect].forEach(function (sel) {
      if (!sel) return;
      sel.innerHTML = "";
      I18n.available().forEach(function (e) {
        var opt = document.createElement("option");
        opt.value = e.code;
        opt.textContent = e.nativeName || e.name || e.code;
        if (e.code === I18n.lang()) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.value = I18n.lang();
    });
  }
  [el.langSelect, el.pauseLangSelect].forEach(function (sel) {
    if (!sel) return;
    sel.addEventListener("change", function () {
      if (!I18n) return;
      I18n.setLang(sel.value).then(function () { buildLangPicker(); refreshDynamic(); });
    });
  });

  // ---------- opstarten ----------
  var params = new URLSearchParams(location.search);
  function loadTrackIndex() {
    if (!Cal) { showError(t("errorCalendar")); return Promise.resolve(); }
    var libPromise = fetch("/tracks/library.json").then(function (r) {
      if (!r.ok) throw new Error("library " + r.status);
      return r.json();
    });
    var todayStr = dateStrOf(new Date());
    var wantDay = params.get("day");
    var day = parseDateStr(wantDay) ? wantDay : todayStr;
    var wantTrack = params.get("track");
    // Server track is preferred but optional: a dead/unseeded API simply
    // falls back to the bundled tracks/ files (offline practice).
    var remotePromise = Api && !wantTrack
      ? Api.getTodayTrack(day).catch(function () { return null; })
      : Promise.resolve(null);
    return Promise.all([libPromise, remotePromise]).then(function (res) {
      library = res[0];
      trackIndex = library.tracks || {};
      if (/\/practice\/?$/.test(location.pathname || "")) buildTestList();
      // Nav mag alleen tussen gisteren en vandaag (UTC); de kalender
      // koppelt elke datum aan een track-id uit de library.
      days = [shiftDateStr(todayStr, -1), todayStr];
      todayIdx = 1;
      minNavIdx = 0;
      if (wantTrack && trackIndex[wantTrack]) { loadTrackById(wantTrack, todayStr); return; }
      var remote = res[1];
      var remoteId = remote && remote.track_id;
      var id = (remoteId && (trackIndex[remoteId] || hasSpline(remote))) ? remoteId : trackIdForDate(day);
      if (!id) { showError(t("errorTrack", { error: "bad date " + day })); return; }
      loadTrackById(id, day, hasSpline(remote) ? remote : null);
    }).catch(function () { showError(t("errorIndex")); });
  }
  // Eerst taal laden (Engels = fallback), dan pas de track — eerste paint is meteen gelokaliseerd.
  (I18n ? I18n.load() : Promise.resolve()).then(function () {
    buildLangPicker();
    refreshDynamic();
    return restoreSession();
  }).then(function () {
    return loadTrackIndex();
  }).then(function () {
    consumePendingRun();
  }).catch(function (err) {
    console.error("NeonLap boot error", err);
    if (mode !== "ready" && mode !== "racing" && mode !== "finished") {
      try { loadTrackIndex(); } catch (e) { showError(t("errorIndex")); }
    }
  });

  function applyDriveStyle(id) {
    var next = setDriveStyle(id);
    if (trackData && trackData.spline) {
      var spline = (!(trackSource === 'server') && variant === 'mirror')
        ? trackData.spline.map(function (p) { return [-p[0], p[1]]; }) : trackData.spline;
      model = new Sim.TrackModel(spline, currentSimConfig());
      best = loadBest();
      lastRun = loadLast();
      stats = loadStats();
      resetRun();
    }
    syncDriveStyleUi();
    return next;
  }
  function syncDriveStyleUi() {
    var sel = document.getElementById('driveStyleSelect');
    if (sel) sel.value = effectiveDriveStyle();
    var note = document.getElementById('driveStyleNote');
    if (note) note.hidden = !isExperimentalDriveStyle();
  }

  // Public bridge (used by app.js and tests)
  var publicApi = {
    startRace: startRace,
    restart: restart,
    pause: pauseRace,
    resume: resumeRace,
    togglePause: togglePause,
    share: function () { shareRun(); },
    setGhostSource: function (src) {
      ghostSource = src === "last" || src === "off" || src === "pb" || src === "chase" ? src : "pb";
      try { localStorage.setItem("neonlap_ghost_source", ghostSource); } catch (e) {}
      renderGhostToggle();
    },
    setSoundVolume: function (vol) {
      soundVolume = Math.max(0, Math.min(100, Number(vol)));
      try { localStorage.setItem("neonlap_sound_volume", String(soundVolume)); } catch (e) {}
      if (masterGain) masterGain.gain.value = soundVolume / 100;
      [el.soundVolume, el.pauseSoundVolume].forEach(function (s) { if (s) s.value = soundVolume; });
    },
    getSoundVolume: function () { return soundVolume; },
    getDriveStyle: function () { return effectiveDriveStyle(); },
    setDriveStyle: function (id) { return applyDriveStyle(id); },
    isExperimentalDriveStyle: function () { return isExperimentalDriveStyle(); },
    driveStyles: function () { return (Sim.DRIVE_STYLES ? Object.keys(Sim.DRIVE_STYLES) : ["brake"]); },
    getFinishData: finishData,
    dispatchFinish: function () { renderFinishText(); },
    state: function () {
      return {
        mode: mode, launched: launched, paused: paused, tick: player ? player.tick : -1, v: player ? player.v : 0,
        progress: player ? player.progress : 0, s: player ? player.s : 0,
        lat: player ? player.lat : 0, finished: player ? player.finished : false,
        hits: player ? player.wallHits : 0,
        ghostTick: ghost ? ghost.tick : -1,
        best: best ? best.timeMs : null,
        lang: I18n ? I18n.lang() : null,
        attempts: stats ? stats.attempts : 0,
        finishes: stats ? stats.finishes : 0,
        ghostSource: ghostSource,
        ghostLink: !!ghostLinkRun,
        ghostLabel: ghostLabelText,
        sectorGhost: sectorGhostTimes,
        sectorPlayer: sectorPlayerTimes,
        soundOn: soundOn,
        car: currentCarId(),
        coins: wallet.coins,
        owned: wallet.owned.slice(),
        walletFinishes: wallet.finishes,
        walletClean: wallet.clean,
        storeOpen: storeOpen,
        variant: variant,
        dayIdx: dayIdx, todayIdx: todayIdx, minNavIdx: minNavIdx,
        designerOpen: designerOpen, customCars: customCars.map(function (d) { return d.id; }),
        trackId: currentTrackId, testOpen: testOpen, dateStr: currentDateStr,
        settingsOpen: settingsOpen, coarsePointer: coarsePointer,
        styleCount: styleCount,
        engine: !!engineOsc,
        music: !!musicTimer, musicStep: musicStep,
        clip: !!clipBlob,
        devGhost: !!devGhostRun
      };
    }
  };
  window.NeonGame = publicApi;

  // ---------- dev-haakje (?dev=1): deterministisch stappen voor tests ----------
  if (params.get("dev")) {
    window.__neonlap = Object.assign({
      setPressed: function (v) { pressed = v; },
      stepOnce: stepOnce,
      loadTrackByDay: function (d) { loadTrackByDate(d); },
      loadTrackById: function (id) { loadTrackById(id, dateStrOf(new Date())); },
      schedule: function (d) { return trackIdForDate(d); },
      player: function () { return player; },
      model: function () { return model; }
    }, publicApi);
  }

  // ---------- PWA registratie ----------
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      var hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.register("/sw.js").catch(function () {});
      navigator.serviceWorker.addEventListener("controllerchange", function () {
        // Reload once when a new service worker takes control so mobile users
        // pick up a freshly deployed version instead of staying on stale cache.
        if (!hadController) return;
        try {
          if (sessionStorage.getItem("neonlap_sw_reloaded") === "1") return;
          sessionStorage.setItem("neonlap_sw_reloaded", "1");
        } catch (e) {}
        window.location.reload();
      });
    });
  }
})();
