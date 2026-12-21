/*
 * Neon Lap — deterministische sim-core (pure JS: browser, Node én Worker).
 *
 * Model: 1-knop racer met een echte heading.
 *   - De auto heeft positie (x,y), rijrichting phi en snelheid v.
 *   - Vasthouden = accelereren, loslaten = remmen. Dat is de enige input.
 *   - De besturing volgt automatisch de track-tangente, maar met een max
 *     zijdelingse acceleratie (LAT_GRIP). Wie te hard een haarspeld in gaat,
 *     kan niet scherp genoeg sturen: de auto schiet wijd, verliest progressie
 *     langs de track, rijdt door het grind en knalt tegen de muur.
 *     Remmen vóór de bocht is daardoor altijd sneller dan vol gas blijven
 *     geven (geverifieerd in test-sim.js met een rem-curve-AI vs altijd-gas).
 *   - Fixed timestep 1/60, geen randomness -> een run is exact te herhalen
 *     uit alleen input-tijdstempels [{t: ms, a: 0=press|1=release}]
 *     (zelfde formaat als backend/API_CONTRACT.md).
 */
(function (global) {
  "use strict";

  var CONFIG = {
    DT: 1 / 60,
    MAX_SPEED: 72,        // units/s (track ~2000 units -> ~35-45s run)
    ACCEL: 38,            // units/s^2 bij vasthouden
    BRAKE: 85,            // units/s^2 bij loslaten
    DRAG: 1.2,
    LAT_GRIP: 38,         // max zijdelingse acceleratie = v * draaisnelheid
    TURN_ABS_MAX: 4.0,    // rad/s, absolute cap op draaisnelheid
    STEER_GAIN: 14.0,     // 1/s, hoe agressief phi de tangente volgt
    STEER_AHEAD: 0.12,    // s, pure-pursuit vooruitblik (klein = geen binnendoor snijden)
    GRIP: 38,             // bochtlimiet v = sqrt(GRIP / |kappa|) (voor AI/HUD-hint)
    TRACK_HALF: 9,        // halve breedte asfalt
    GRAVEL_HALF: 15,      // daarna grind tot aan de muur
    WALL: 17,
    GRAVEL_DRAG: 110,     // afremmen richting grind-plafond (nooit vastlopen)
    GRAVEL_CAP_FRAC: 0.45, // max snelheid in grind als fractie van MAX_SPEED
    GRAVEL_GRIP_FRAC: 0.35, // stuur-grip in grind t.o.v. asfalt (losse besturing)
    WALL_FACTOR: 0.62,    // snelheidsfactor per muurhit
    KAPPA_MAX: 1 / 14,    // klem op |kappa| (generator-cusps -> geen radius <14)
    SAMPLE_STEP: 2,       // units tussen spline-samples
    SMOOTH_RADIUS: 5,     // samples (x2 units) wist generator-lusjes (r~4) weg
    CURV_WINDOW: 3        // samples (+-6 units) voor kromming (piek-gevoelig)
  };

  // Experimental drive-style overrides (hidden/testing only). Default = current behavior.
  var DRIVE_STYLES = {
    brake: { id: "brake", label: "Brake (current)", overrides: {} },
    coast: { id: "coast", label: "Coast / lift-off", overrides: { BRAKE: 24, DRAG: 2.8 } },
    soft_brake: { id: "soft_brake", label: "Soft brake", overrides: { BRAKE: 45, DRAG: 1.8 } }
  };

  function makeConfig(styleId) {
    var base = {};
    Object.keys(CONFIG).forEach(function (k) { base[k] = CONFIG[k]; });
    var style = DRIVE_STYLES[styleId] || DRIVE_STYLES.brake;
    var ov = style.overrides || {};
    Object.keys(ov).forEach(function (k) { base[k] = ov[k]; });
    base.DRIVE_STYLE = style.id;
    return base;
  }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // Driewijze: gewone array [[x,y],...] (de echte track-JSON) of [{x,y},...].
  function normalizePoints(raw) {
    var pts = [];
    for (var i = 0; i < raw.length; i++) {
      var p = raw[i], x, y;
      if (Array.isArray(p)) { x = p[0]; y = p[1]; }
      else { x = p.x; y = p.y; }
      if (pts.length === 0) { pts.push([x, y]); continue; }
      var q = pts[pts.length - 1], dx = x - q[0], dy = y - q[1];
      if (dx * dx + dy * dy > 0.25) pts.push([x, y]);
    }
    if (pts.length > 2) {
      var a = pts[0], b = pts[pts.length - 1];
      var dx = b[0] - a[0], dy = b[1] - a[1];
      if (dx * dx + dy * dy < 4) pts.pop();
    }
    return pts;
  }

  function TrackModel(rawPoints, cfg) {
    if (typeof cfg === "string") this.cfg = makeConfig(cfg);
    else this.cfg = cfg || CONFIG;
    var pts = normalizePoints(rawPoints);
    var n = pts.length, i;

    var cum = [0];
    for (i = 0; i < n; i++) {
      var a = pts[i], b = pts[(i + 1) % n];
      cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    var total = cum[n];
    this.rawLength = total;

    var step = this.cfg.SAMPLE_STEP, samples = [];
    for (var s = 0; s < total; s += step) samples.push(this._rawAt(pts, cum, s));

    for (var pass = 0; pass < 2; pass++) {
      var src = samples.slice(), m = src.length, r = this.cfg.SMOOTH_RADIUS;
      for (i = 0; i < m; i++) {
        var sx = 0, sy = 0, cnt = 0;
        for (var k = -r; k <= r; k++) {
          var p = src[(i + k + m) % m];
          sx += p[0]; sy += p[1]; cnt++;
        }
        samples[i] = [sx / cnt, sy / cnt];
      }
    }
    this.samples = samples;

    this.cum = [0];
    var m2 = samples.length;
    for (i = 0; i < m2; i++) {
      var a2 = samples[i], b2 = samples[(i + 1) % m2];
      this.cum.push(this.cum[i] + Math.hypot(b2[0] - a2[0], b2[1] - a2[1]));
    }
    this.length = this.cum[m2];

    this.tangents = [];
    this.angles = [];
    var w = this.cfg.CURV_WINDOW;
    for (i = 0; i < m2; i++) {
      var prev = samples[(i - 3 + m2) % m2], next = samples[(i + 3) % m2];
      var tx = next[0] - prev[0], ty = next[1] - prev[1];
      var len = Math.hypot(tx, ty) || 1;
      this.tangents.push([tx / len, ty / len]);
      this.angles.push(Math.atan2(ty, tx));
    }
    this.kappa = [];
    for (i = 0; i < m2; i++) {
      var aA = this.angles[(i - w + m2) % m2], aB = this.angles[(i + w) % m2];
      var arc = this.cum[(i + w) % m2] - this.cum[(i - w + m2) % m2];
      if (arc <= 0) arc = 2 * w * step;
      this.kappa.push(clamp(wrapAngle(aB - aA) / arc, -this.cfg.KAPPA_MAX, this.cfg.KAPPA_MAX));
    }
  }

  TrackModel.prototype._rawAt = function (pts, cum, s) {
    var n = pts.length, lo = 0, hi = n;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (cum[mid + 1] < s) lo = mid + 1; else hi = mid; }
    var i = lo % n, a = pts[i], b = pts[(i + 1) % n];
    var segLen = cum[i + 1] - cum[i] || 1, t = (s - cum[i]) / segLen;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };

  TrackModel.prototype._locate = function (s) {
    var L = this.length, m = this.samples.length;
    s = ((s % L) + L) % L;
    var lo = 0, hi = m;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (this.cum[mid + 1] < s) lo = mid + 1; else hi = mid; }
    var i = lo % m;
    var segLen = this.cum[i + 1] - this.cum[i] || 1;
    return { i: i, t: clamp((s - this.cum[i]) / segLen, 0, 1), s: s };
  };

  // Positie/tangente/kromming op booglengte s. nx,ny = rechts van rijrichting.
  TrackModel.prototype.at = function (s) {
    var loc = this._locate(s), m = this.samples.length, i = loc.i, j = (i + 1) % m, t = loc.t;
    var p0 = this.samples[i], p1 = this.samples[j];
    var tn0 = this.tangents[i], tn1 = this.tangents[j];
    var tx = tn0[0] + (tn1[0] - tn0[0]) * t, ty = tn0[1] + (tn1[1] - tn0[1]) * t;
    var tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    return {
      x: p0[0] + (p1[0] - p0[0]) * t,
      y: p0[1] + (p1[1] - p0[1]) * t,
      tx: tx, ty: ty,
      nx: -ty, ny: tx,
      kappa: this.kappa[i] + (this.kappa[j] - this.kappa[i]) * t,
      s: loc.s
    };
  };

  TrackModel.prototype.limitAt = function (s) {
    var k = Math.abs(this.at(s).kappa);
    if (k < 1e-5) return this.cfg.MAX_SPEED;
    return clamp(Math.sqrt(this.cfg.GRIP / k), 8, this.cfg.MAX_SPEED);
  };

  TrackModel.prototype.minLimitAhead = function (s, dist) {
    var stepS = Math.max(4, dist / 24), min = this.cfg.MAX_SPEED;
    for (var d = 0; d <= dist; d += stepS) {
      var lim = this.limitAt(s + d);
      if (lim < min) min = lim;
    }
    return min;
  };

  // Dichtstbijzijnde booglengte bij (x,y), lokaal gezocht rond sHint
  // (+-60 units langs de track). Retourneert {s, lat} met lat>0 = rechts.
  TrackModel.prototype.nearestS = function (x, y, sHint) {
    var m = this.samples.length, loc = this._locate(sHint);
    var bestI = loc.i, bestD = Infinity;
    var WIN = 30; // samples (+-60 units)
    for (var k = -WIN; k <= WIN; k++) {
      var i = ((loc.i + k) % m + m) % m;
      var p = this.samples[i], dx = x - p[0], dy = y - p[1], d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; bestI = i; }
    }
    var s = this.cum[bestI];
    // Verfijn met projectie op segment [bestI, bestI+1]
    var j = (bestI + 1) % m, p0 = this.samples[bestI], p1 = this.samples[j];
    var ex = p1[0] - p0[0], ey = p1[1] - p0[1], segLen2 = ex * ex + ey * ey;
    var segLen = this.cum[bestI + 1] - this.cum[bestI];
    if (segLen2 > 1e-9) {
      var t = clamp(((x - p0[0]) * ex + (y - p0[1]) * ey) / segLen2, 0, 1);
      s = this.cum[bestI] + t * segLen;
    }
    var a = this.at(s);
    var lat = (x - a.x) * a.nx + (y - a.y) * a.ny;
    return { s: s, lat: lat, at: a };
  };

  function createState(model) {
    var st = {
      s: 0, _sPrev: 0, progress: 0, x: 0, y: 0, phi: 0, v: 0, lat: 0, tick: 0,
      finished: false, surface: "track", wallCooldown: 0, wallHits: 0
    };
    if (model) {
      var a = model.at(0);
      st.x = a.x; st.y = a.y; st.phi = Math.atan2(a.ty, a.tx);
    }
    return st;
  }

  // Eén vaste stap (1/60s). Muteert state.
  function step(st, pressed, model) {
    var cfg = model.cfg, dt = cfg.DT;
    var near = model.nearestS(st.x, st.y, st.s);
    st.s = near.s; st.lat = near.lat;
    // Ongewikkelde progressie (s wrapt bij de startlijn terug naar 0)
    var ds = near.s - st._sPrev, L = model.length;
    if (ds < -L / 2) ds += L; else if (ds > L / 2) ds -= L;
    st.progress += ds; st._sPrev = near.s;
    var absLat = Math.abs(st.lat);
    st.surface = absLat <= cfg.TRACK_HALF ? "track" : (absLat <= cfg.GRAVEL_HALF ? "gravel" : "wall");

    // Snelheid uit de enige input die de speler heeft
    if (pressed) {
      st.v += cfg.ACCEL * (1 - 0.55 * clamp(st.v / cfg.MAX_SPEED, 0, 1)) * dt;
    } else {
      st.v -= cfg.BRAKE * dt;
    }
    st.v -= cfg.DRAG * dt;
    if (st.surface === "gravel" && st.v > cfg.GRAVEL_CAP_FRAC * cfg.MAX_SPEED) {
      st.v -= cfg.GRAVEL_DRAG * dt;
    }
    st.v = clamp(st.v, 0, cfg.MAX_SPEED);

    // Besturing: pure pursuit — richt de neus op een punt op de middenlijn
    // vooruit. Dat corrigeert tegelijk heading én laterale afwijking.
    // Begrensd door max zijdelingse acceleratie: te snel in een bocht ->
    // richtpunt roteert sneller dan de auto kan draaien -> wijd, grind, muur.
    var ahead = model.at(st.s + Math.max(8, st.v * cfg.STEER_AHEAD));
    var desired = Math.atan2(ahead.y - st.y, ahead.x - st.x);
    var diff = wrapAngle(desired - st.phi);
    var effGrip = cfg.LAT_GRIP * (st.surface === "track" ? 1 : cfg.GRAVEL_GRIP_FRAC);
    var maxTurn = Math.min(cfg.TURN_ABS_MAX, effGrip / Math.max(st.v, 10));
    var turn = clamp(diff * cfg.STEER_GAIN, -maxTurn, maxTurn);
    st.phi = wrapAngle(st.phi + turn * dt);

    // Vooruitbewegen langs heading (echte 2D-positie, geen s-parameterisatie)
    st.x += Math.cos(st.phi) * st.v * dt;
    st.y += Math.sin(st.phi) * st.v * dt;

    // Muur: positie terug-projecteren op de band, snelheid kwijt, heading
    // grotendeels terugdraaien naar de tangente ("afketsing").
    var near2 = model.nearestS(st.x, st.y, st.s);
    st.s = near2.s; st.lat = near2.lat;
    if (st.wallCooldown > 0) st.wallCooldown -= dt;
    if (Math.abs(st.lat) > cfg.WALL) {
      var a = near2.at, sign = Math.sign(st.lat);
      st.x = a.x + a.nx * sign * cfg.WALL;
      st.y = a.y + a.ny * sign * cfg.WALL;
      st.lat = sign * cfg.WALL;
      if (st.wallCooldown <= 0) { st.v *= cfg.WALL_FACTOR; st.wallHits++; st.wallCooldown = 0.3; }
      var theta = Math.atan2(a.ty, a.tx);
      st.phi = theta + wrapAngle(st.phi - theta) * 0.3;
      st.surface = "wall";
    } else {
      st.surface = Math.abs(st.lat) <= cfg.TRACK_HALF ? "track" : "gravel";
    }

    st.tick++;
    if (st.progress >= model.length && st.tick > 30) st.finished = true;
    return st;
  }

  // Wereldpositie + heading voor rendering.
  function worldPos(st) {
    return { x: st.x, y: st.y, angle: st.phi, lat: st.lat };
  }

  // Input-speler voor replay: inputs = [{t: ms, a: 0=press|1=release}]
  function makeInputPlayer(inputs) {
    var idx = 0, pressed = false, sorted = (inputs || []).slice().sort(function (x, y) { return x.t - y.t; });
    return function (tMs) {
      // Halve-tick tolerantie: inputs zijn opgeslagen als hele ms, de sim
      // loopt op ticks van 16.67ms — zo blijft replay tick-exact.
      while (idx < sorted.length && sorted[idx].t < tMs + 8.34) {
        pressed = sorted[idx].a === 0;
        idx++;
      }
      return pressed;
    };
  }

  // Volledige run simuleren uit inputs (tests / server-verificatie).
  function simulate(model, inputs, maxSeconds) {
    var st = createState(model), at = makeInputPlayer(inputs);
    var maxTicks = Math.floor((maxSeconds || 300) * 60);
    while (!st.finished && st.tick < maxTicks) step(st, at(st.tick * 1000 / 60), model);
    return st;
  }

  var api = {
    CONFIG: CONFIG, DRIVE_STYLES: DRIVE_STYLES, makeConfig: makeConfig,
    TrackModel: TrackModel, createState: createState,
    step: step, worldPos: worldPos, makeInputPlayer: makeInputPlayer,
    simulate: simulate, clamp: clamp
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.NeonSim = api;
})(typeof window !== "undefined" ? window : globalThis);
