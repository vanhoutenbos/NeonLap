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
    var state = sim.simulate(model, inputs, MAX_SIM_SECONDS);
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
        verified_time_ms: timeMs
      };
    }

    return {
      ok: true,
      status: "verified",
      verified_time_ms: timeMs,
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
    DEFAULT_TOLERANCE_MS: DEFAULT_TOLERANCE_MS
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.NeonReplay = api;
})(typeof window !== "undefined" ? window : globalThis);
