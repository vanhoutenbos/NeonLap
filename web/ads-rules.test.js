#!/usr/bin/env node
/* Neon Lap - ads rules tests. Run: node web/ads-rules.test.js */
"use strict";

const assert = require("assert");
const { createAdsRules } = require("./ads-rules.js");

function memoryStorage() {
  const data = {};
  return {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; }
  };
}
function clock(startIso) {
  let ms = new Date(startIso).getTime();
  const now = () => new Date(ms);
  now.advance = (seconds) => { ms += seconds * 1000; };
  return now;
}
function check(name, fn) {
  fn();
  console.log("PASS  " + name);
}

check("no ad before 7 completed daily races", () => {
  const rules = createAdsRules({ storage: memoryStorage(), now: clock("2026-12-21T10:00:00Z") });
  for (let i = 0; i < 6; i++) {
    rules.recordRaceCompleted({ kind: "daily" });
    assert.strictEqual(rules.evaluate({ kind: "daily" }).show, false);
  }
});

check("first ad exactly at 7 completed races", () => {
  const rules = createAdsRules({ storage: memoryStorage(), now: clock("2026-12-21T10:00:00Z") });
  for (let i = 0; i < 7; i++) rules.recordRaceCompleted({ kind: "daily" });
  const d = rules.evaluate({ kind: "daily" });
  assert.strictEqual(d.show, true);
  assert.strictEqual(d.reason, "first");
});

check("practice races never count", () => {
  const rules = createAdsRules({ storage: memoryStorage(), now: clock("2026-12-21T10:00:00Z") });
  for (let i = 0; i < 20; i++) rules.recordRaceCompleted({ kind: "practice" });
  assert.strictEqual(rules.getState().completed, 0);
  assert.strictEqual(rules.evaluate({ kind: "practice" }).show, false);
  assert.strictEqual(rules.evaluate({ kind: "daily" }).show, false);
});

check("cooldown blocks a second ad right away", () => {
  const now = clock("2026-12-21T10:00:00Z");
  const rules = createAdsRules({ storage: memoryStorage(), now: now });
  for (let i = 0; i < 7; i++) rules.recordRaceCompleted({ kind: "daily" });
  rules.markShown();
  rules.recordRaceCompleted({ kind: "daily" });
  assert.strictEqual(rules.evaluate({ kind: "daily" }).reason, "cooldown");
  now.advance(31);
  assert.strictEqual(rules.evaluate({ kind: "daily" }).show, false); // needs 5 more races
});

check("first race of a new UTC day triggers first-of-day", () => {
  const now = clock("2026-12-21T10:00:00Z");
  const rules = createAdsRules({ storage: memoryStorage(), now: now });
  for (let i = 0; i < 7; i++) rules.recordRaceCompleted({ kind: "daily" });
  rules.markShown();
  now.advance(3600);
  rules.recordRaceCompleted({ kind: "daily" });
  assert.strictEqual(rules.evaluate({ kind: "daily" }).show, false);
  now.advance(24 * 3600); // next day
  rules.recordRaceCompleted({ kind: "daily" });
  const d = rules.evaluate({ kind: "daily" });
  assert.strictEqual(d.show, true);
  assert.strictEqual(d.reason, "first-of-day");
});

check("every 5 completed races after the last ad", () => {
  const now = clock("2026-12-21T10:00:00Z");
  const rules = createAdsRules({ storage: memoryStorage(), now: now });
  for (let i = 0; i < 7; i++) rules.recordRaceCompleted({ kind: "daily" });
  rules.markShown();
  now.advance(31); // past the min-gap cooldown
  for (let i = 0; i < 4; i++) {
    rules.recordRaceCompleted({ kind: "daily" });
    assert.strictEqual(rules.evaluate({ kind: "daily" }).show, false);
  }
  rules.recordRaceCompleted({ kind: "daily" });
  const d = rules.evaluate({ kind: "daily" });
  assert.strictEqual(d.show, true);
  assert.strictEqual(d.reason, "every-n");
});

check("first-of-day ad resets the every-5 counter", () => {
  const now = clock("2026-12-21T10:00:00Z");
  const rules = createAdsRules({ storage: memoryStorage(), now: now });
  for (let i = 0; i < 7; i++) rules.recordRaceCompleted({ kind: "daily" });
  rules.markShown();
  for (let i = 0; i < 4; i++) rules.recordRaceCompleted({ kind: "daily" });
  now.advance(24 * 3600);
  rules.recordRaceCompleted({ kind: "daily" });
  assert.strictEqual(rules.evaluate({ kind: "daily" }).reason, "first-of-day");
  rules.markShown();
  assert.strictEqual(rules.getState().sinceShown, 0);
  now.advance(31); // past the min-gap cooldown
  for (let i = 0; i < 4; i++) {
    rules.recordRaceCompleted({ kind: "daily" });
    assert.strictEqual(rules.evaluate({ kind: "daily" }).show, false);
  }
  rules.recordRaceCompleted({ kind: "daily" });
  assert.strictEqual(rules.evaluate({ kind: "daily" }).reason, "every-n");
});

check("corrupt storage falls back to defaults", () => {
  const storage = memoryStorage();
  storage.setItem("neonlap_ad_state_v1", "{not json");
  const rules = createAdsRules({ storage: storage, now: clock("2026-12-21T10:00:00Z") });
  assert.deepStrictEqual(rules.getState(), {
    completed: 0, shown: 0, firstShown: false, lastShownDay: null, lastShownAt: 0, sinceShown: 0
  });
});

check("state persists across instances", () => {
  const storage = memoryStorage();
  const now = clock("2026-12-21T10:00:00Z");
  const a = createAdsRules({ storage: storage, now: now });
  for (let i = 0; i < 7; i++) a.recordRaceCompleted({ kind: "daily" });
  a.markShown();
  const b = createAdsRules({ storage: storage, now: now });
  assert.strictEqual(b.getState().completed, 7);
  assert.strictEqual(b.getState().firstShown, true);
});

console.log("\nOK: ads rules behave as specified.");
