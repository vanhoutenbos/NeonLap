/*
 * Neon Lap — shared verification core (plain UMD: Worker + Node test).
 *
 * Input-only plausibility checks + deterministic re-simulation. The physics
 * itself is NOT here: `sim` is the exact web/sim.js core passed in by the
 * caller, so server and client always replay the same spline/sim version.
 */
(function (global) {
  "use strict";

  var MIN_INPUTS = 2;
  var MAX_INPUTS = 5000;
  var MIN_PRESS_INTERVAL_MS = 50; // max 20 taps/sec
  var MIN_SPAN_MS = 15000;
  var MAX_SPAN_MS = 120000;
  var DEFAULT_TOLERANCE_MS = 250;
  var MAX_SIM_SECONDS = 300;
  // Same checkpoints as the in-game HUD: 4 sectors split at 25/50/75%.
  var SECTOR_FRACS = [0.25, 0.5, 0.75];

  function readInput(raw) {
    if (Array.isArray(raw)) return { t: raw[0], a: raw[1] };
    return { t: raw && raw.t, a: raw && raw.a };
  }

  function validateInputs(inputs) {
    if (!Array.isArray(inputs)) return { ok: false, reason: "inputs must be an array" };
    if (inputs.length < MIN_INPUTS) return { ok: false, reason: "input count too low" };
    if (inputs.length > MAX_INPUTS) return { ok: false, reason: "input count too high" };

    var prevT = -1;
    var prevPressT = -1;
    var minT = Infinity;
    var maxT = -Infinity;

    for (var i = 0; i < inputs.length; i++) {
      var input = readInput(inputs[i]);
      var t = input.t;
      var a = input.a;
      if (typeof t !== "number" || !isFinite(t)) return { ok: false, reason: "invalid input timestamp" };
      if (a !== 0 && a !== 1) return { ok: false, reason: "invalid input action (expected 0 or 1)" };
      if (t < 0) return { ok: false, reason: "negative timestamp" };
      if (prevT >= 0 && t <= prevT) return { ok: false, reason: "timestamps must be strictly increasing" };
      if (a === 0 && prevPressT >= 0 && t - prevPressT < MIN_PRESS_INTERVAL_MS) {
        return { ok: false, reason: "tap rate implausible (< 50ms between presses)" };
      }
      if (a === 0) prevPressT = t;
      prevT = t;
      if (t < minT) minT = t;
      if (t > maxT) maxT = t;
    }

    var span = maxT - minT;
    if (span < MIN_SPAN_MS) return { ok: false, reason: "run span too short (< 15s)" };
    if (span > MAX_SPAN_MS) return { ok: false, reason: "run span too long (> 120s)" };
    return { ok: true, span_ms: span };
  }

  // Replay the run and capture the four sector durations. When the sim exposes
  // its step API we walk the exact same fixed-timestep loop as Sim.simulate,
  // recording the tick at each sector checkpoint; otherwise fall back to
  // simulate() and omit sector data.
  function replayWithSectors(sim, model, inputs) {
    if (
      typeof sim.createState !== "function" ||
      typeof sim.step !== "function" ||
      typeof sim.makeInputPlayer !== "function"
    ) {
      return {
        state: sim.simulate(model, inputs, MAX_SIM_SECONDS),
        sector_times_ms: null
      };
    }

    var state = sim.createState(model);
    var at = sim.makeInputPlayer(inputs);
    var maxTicks = Math.floor(MAX_SIM_SECONDS * 60);
    var splitTicks = [null, null, null];

    while (!state.finished && state.tick < maxTicks) {
      sim.step(state, at(state.tick * 1000 / 60), model);
      for (var i = 0; i < SECTOR_FRACS.length; i++) {
        if (splitTicks[i] === null && state.progress >= model.length * SECTOR_FRACS[i]) {
          splitTicks[i] = state.tick;
        }
      }
    }

    var sectors = null;
    if (state.finished && splitTicks[0] !== null && splitTicks[1] !== null && splitTicks[2] !== null) {
      var boundaries = [splitTicks[0], splitTicks[1], splitTicks[2], state.tick];
      var prevCum = 0;
      var ok = true;
      var out = [];
      for (var j = 0; j < boundaries.length; j++) {
        var cum = Math.round(boundaries[j] * 1000 / 60);
        var seg = cum - prevCum;
        if (seg <= 0) { ok = false; break; }
        out.push(seg);
        prevCum = cum;
      }
      if (ok) sectors = out;
    }

    return { state: state, sector_times_ms: sectors };
  }

  /**
   * Re-simulate an input-only run. `claimed_time_ms` is only a reference:
   * verification always uses the time computed by the sim.
   */
  function simulateVerified(sim, spline, inputs, claimedMs, toleranceMs, options) {
    var opts = options || {};
    var check = validateInputs(inputs);
    if (opts.enforcePlausibility !== false && !check.ok) {
      return { ok: false, status: "rejected", reason: check.reason };
    }

    var model = new sim.TrackModel(spline);
    var replay = replayWithSectors(sim, model, inputs);
    var state = replay.state;
    if (!state || !state.finished) {
      return { ok: false, status: "rejected", reason: "simulation did not finish" };
    }

    var timeMs = Math.round(state.tick * 1000 / 60);
    var tolerance = typeof toleranceMs === "number" && isFinite(toleranceMs)
      ? toleranceMs
      : DEFAULT_TOLERANCE_MS;
    if (typeof claimedMs === "number" && isFinite(claimedMs) && Math.abs(timeMs - claimedMs) > tolerance) {
      console.warn("Neon Lap: claimed time differs from server replay", {
        claimed_ms: claimedMs,
        server_ms: timeMs,
        tolerance_ms: tolerance,
      });
      return {
        ok: false,
        status: "rejected",
        reason: "claimed time differs from server replay",
        verified_time_ms: timeMs,
        ...(replay.sector_times_ms ? { sector_times_ms: replay.sector_times_ms } : {})
      };
    }

    return {
      ok: true,
      status: "verified",
      verified_time_ms: timeMs,
      ...(replay.sector_times_ms ? { sector_times_ms: replay.sector_times_ms } : {}),
      span_ms: check.span_ms || 0
    };
  }

  var api = {
    validateInputs: validateInputs,
    simulateVerified: simulateVerified,
    MIN_INPUTS: MIN_INPUTS,
    MAX_INPUTS: MAX_INPUTS,
    MIN_PRESS_INTERVAL_MS: MIN_PRESS_INTERVAL_MS,
    MIN_SPAN_MS: MIN_SPAN_MS,
    MAX_SPAN_MS: MAX_SPAN_MS,
    DEFAULT_TOLERANCE_MS: DEFAULT_TOLERANCE_MS,
    SECTOR_FRACS: SECTOR_FRACS
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.NeonReplay = api;
})(typeof window !== "undefined" ? window : globalThis);
