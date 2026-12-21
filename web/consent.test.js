#!/usr/bin/env node
/* Neon Lap - consent wrapper tests. Run: node web/consent.test.js */
"use strict";

const assert = require("assert");
const { createConsent, STATUS } = require("./consent.js");

function fakeWin(status) {
  const queue = [];
  const calls = { revocation: 0 };
  return {
    googlefc: {
      callbackQueue: queue,
      getConsentStatus: () => status.value,
      showRevocationMessage: () => { calls.revocation++; }
    },
    setTimeout: setTimeout,
    queue: queue,
    calls: calls,
    status: status
  };
}
function check(name, fn) {
  return Promise.resolve().then(fn).then(() => console.log("PASS  " + name));
}

(async () => {
  await check("ads not allowed without CMP", async () => {
    const consent = createConsent({ win: {}, timeoutMs: 50 });
    await consent.init();
    assert.strictEqual(consent.adsAllowed(), false);
    assert.strictEqual(consent.status(), null);
  });

  await check("ads allowed when CONSENTED", async () => {
    const w = fakeWin({ value: STATUS.CONSENTED });
    const consent = createConsent({ win: w, timeoutMs: 50 });
    await consent.init();
    assert.strictEqual(consent.adsAllowed(), true);
  });

  await check("ads allowed when NON_EU", async () => {
    const w = fakeWin({ value: STATUS.NON_EU });
    const consent = createConsent({ win: w, timeoutMs: 50 });
    await consent.init();
    assert.strictEqual(consent.adsAllowed(), true);
  });

  await check("ads not allowed when NOT_CONSENTED", async () => {
    const w = fakeWin({ value: STATUS.NOT_CONSENTED });
    const consent = createConsent({ win: w, timeoutMs: 50 });
    await consent.init();
    assert.strictEqual(consent.adsAllowed(), false);
  });

  await check("late googlefc load still resolves", async () => {
    const w = { setTimeout: setTimeout };
    const consent = createConsent({ win: w, timeoutMs: 2000 });
    const ready = consent.init();
    setTimeout(() => { w.googlefc = { callbackQueue: [], getConsentStatus: () => STATUS.CONSENTED }; }, 20);
    const result = await ready;
    assert.strictEqual(result, STATUS.CONSENTED);
    assert.strictEqual(consent.adsAllowed(), true);
  });

  await check("openPreferences calls revocation message", async () => {
    const w = fakeWin({ value: STATUS.CONSENTED });
    const consent = createConsent({ win: w, timeoutMs: 50 });
    await consent.init();
    assert.strictEqual(consent.openPreferences(), true);
    assert.strictEqual(w.calls.revocation, 1);
  });

  await check("onChange fires and unsubscribe works", async () => {
    const w = fakeWin({ value: STATUS.UNKNOWN });
    const consent = createConsent({ win: w, timeoutMs: 50 });
    await consent.init();
    const seen = [];
    const off = consent.onChange((s) => seen.push(s));
    w.status.value = STATUS.CONSENTED;
    w.queue.forEach((entry) => entry.CONSENT_DATA_READY && entry.CONSENT_DATA_READY());
    assert.deepStrictEqual(seen, [STATUS.CONSENTED]);
    off();
    w.status.value = STATUS.NOT_CONSENTED;
    w.queue.forEach((entry) => entry.CONSENT_DATA_READY && entry.CONSENT_DATA_READY());
    assert.deepStrictEqual(seen, [STATUS.CONSENTED]);
  });

  await check("timeout resolves without throwing", async () => {
    const w = { setTimeout: setTimeout };
    const consent = createConsent({ win: w, timeoutMs: 50 });
    const result = await consent.init();
    assert.strictEqual(result, null);
    assert.strictEqual(consent.adsAllowed(), false);
  });

  console.log("\nOK: consent wrapper behaves as specified.");
})().catch((err) => { console.error(err); process.exit(1); });
