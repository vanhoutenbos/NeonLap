#!/usr/bin/env node
/*
 * Dependency-light proof that the Worker's verification path replays a known
 * input to the expected time. Uses the exact same web/sim.js + spline and the
 * exact same src/verify-core.js the Worker calls.
 *
 *   node scripts/verify_replay.js
 */
"use strict";

const fs = require("fs");
const path = require("path");
const assert = require("assert");
const Sim = require("../../web/sim.js");
const Verify = require("../src/verify-core.js");

const TRACKS_DIR = path.join(__dirname, "..", "..", "web", "tracks");
const spline = JSON.parse(
  fs.readFileSync(path.join(TRACKS_DIR, "track_n1_seed70000.json"), "utf8")
).spline;
const model = new Sim.TrackModel(spline);
const TOLERANCE_MS = 250;

function check(name, fn) {
  fn();
  console.log(`PASS  ${name}`);
}

check("known plausible input replays to 34967 ms", () => {
  const inputs = [{ t: 0, a: 0 }, { t: 36000, a: 1 }];
  const result = Verify.simulateVerified(Sim, spline, inputs, 34967, TOLERANCE_MS);
  assert.strictEqual(result.status, "verified");
  assert.strictEqual(result.verified_time_ms, 34967);
  const direct = Sim.simulate(model, inputs, 300);
  assert.strictEqual(Math.round(direct.tick * 1000 / 60), 34967);
});

check("server replay derives four sector times that sum to verified time", () => {
  const inputs = [{ t: 0, a: 0 }, { t: 36000, a: 1 }];
  const result = Verify.simulateVerified(Sim, spline, inputs, 34967, TOLERANCE_MS);
  assert.strictEqual(result.status, "verified");
  assert.deepStrictEqual(result.sector_times_ms, [9067, 9233, 7233, 9434]);
  const sum = result.sector_times_ms.reduce((a, b) => a + b, 0);
  assert.strictEqual(sum, result.verified_time_ms);
});

check("untrusted claimed time outside tolerance is rejected", () => {
  const inputs = [{ t: 0, a: 0 }, { t: 36000, a: 1 }];
  const result = Verify.simulateVerified(Sim, spline, inputs, 40000, TOLERANCE_MS);
  assert.strictEqual(result.status, "rejected");
  assert.strictEqual(result.verified_time_ms, 34967);
  assert.match(result.reason, /claimed time/i);
});

check("dev ghost input replays to its stored timeMs", () => {
  const ghost = JSON.parse(
    fs.readFileSync(path.join(TRACKS_DIR, "track_n1_seed70000.dev.json"), "utf8")
  );
  const direct = Sim.simulate(model, ghost.inputs, 300);
  const timeMs = Math.round(direct.tick * 1000 / 60);
  assert.strictEqual(timeMs, ghost.timeMs);

  // Dev ghosts tap at 33ms press-to-press (< 50ms human limit), so the
  // anti-cheat gate would reject them. Replay-only verification still proves
  // the server computes the same time for this known input.
  const result = Verify.simulateVerified(Sim, spline, ghost.inputs, ghost.timeMs, TOLERANCE_MS, {
    enforcePlausibility: false,
  });
  assert.strictEqual(result.status, "verified");
  assert.strictEqual(result.verified_time_ms, ghost.timeMs);
});

check("implausible tap rate is rejected", () => {
  const result = Verify.validateInputs([
    { t: 0, a: 0 }, { t: 20, a: 1 }, { t: 30, a: 0 }, { t: 36000, a: 1 },
  ]);
  assert.strictEqual(result.ok, false);
  assert.match(result.reason, /tap rate/i);
});

console.log("\nOK: server replay verification matches known inputs.");
