/* Neon Lap - consent wrapper around Google Privacy & Messaging (Funding
   Choices), the certified CMP required for AdSense/H5 Games Ads in the EEA.

   googlefc exposes `callbackQueue` (push {CONSENT_DATA_READY: fn}) and
   `getConsentStatus()` -> CONSENT_STATUS_UNKNOWN | CONSENT_STATUS_NON_EU |
   CONSENT_STATUS_CONSENTED | CONSENT_STATUS_NOT_CONSENTED.
   Ads are fail-closed: only CONSENTED or NON_EU allow ad requests. */
(function (global) {
  "use strict";

  var STATUS = {
    UNKNOWN: "CONSENT_STATUS_UNKNOWN",
    NON_EU: "CONSENT_STATUS_NON_EU",
    CONSENTED: "CONSENT_STATUS_CONSENTED",
    NOT_CONSENTED: "CONSENT_STATUS_NOT_CONSENTED"
  };

  function createConsent(options) {
    options = options || {};
    var win = options.win || (typeof window !== "undefined" ? window : undefined);
    var timeoutMs = typeof options.timeoutMs === "number" ? options.timeoutMs : 3000;
    var status = null;
    var listeners = [];
    var waiters = [];
    var readyPromise = null;
    var subscribed = false;

    function cmp() { return win && win.googlefc; }

    function readStatus() {
      var g = cmp();
      if (!g || typeof g.getConsentStatus !== "function") return null;
      try { return g.getConsentStatus() || null; } catch (e) { return null; }
    }

    function notify() {
      listeners.slice().forEach(function (cb) { try { cb(status); } catch (e) {} });
      var pending = waiters.slice();
      waiters.length = 0;
      pending.forEach(function (fn) { try { fn(status); } catch (e) {} });
    }

    function refresh() {
      var next = readStatus();
      if (next && next !== status) { status = next; notify(); }
      return status;
    }

    function trySubscribe() {
      var g = cmp();
      if (!g || subscribed) return !!g;
      subscribed = true;
      g.callbackQueue = g.callbackQueue || [];
      if (typeof g.callbackQueue.push === "function") {
        g.callbackQueue.push({ CONSENT_DATA_READY: function () { refresh(); } });
      }
      return true;
    }

    function init() {
      if (readyPromise) return readyPromise;
      readyPromise = new Promise(function (resolve) {
        var settled = false;
        function settle() {
          if (settled) return;
          settled = true;
          refresh();
          resolve(status);
        }
        waiters.push(settle);
        trySubscribe();
        if (refresh()) { settle(); return; }
        var elapsed = 0;
        var step = 100;
        function tick() {
          if (settled) return;
          if (refresh()) { settle(); return; }
          trySubscribe();
          if (elapsed >= timeoutMs) { settle(); return; }
          elapsed += step;
          if (win && typeof win.setTimeout === "function") win.setTimeout(tick, step);
          else settle();
        }
        if (win && typeof win.setTimeout === "function") win.setTimeout(tick, step);
        else settle();
      });
      return readyPromise;
    }

    function adsAllowed() {
      return status === STATUS.CONSENTED || status === STATUS.NON_EU;
    }

    function openPreferences() {
      var g = cmp();
      if (!g || typeof g.showRevocationMessage !== "function") return false;
      try { g.showRevocationMessage(); return true; } catch (e) { return false; }
    }

    function onChange(cb) {
      if (typeof cb !== "function") return function () {};
      listeners.push(cb);
      return function () {
        var i = listeners.indexOf(cb);
        if (i >= 0) listeners.splice(i, 1);
      };
    }

    return {
      init: init,
      adsAllowed: adsAllowed,
      status: function () { return status; },
      openPreferences: openPreferences,
      onChange: onChange,
      refresh: refresh
    };
  }

  var api = { createConsent: createConsent, STATUS: STATUS };
  global.NeonConsent = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
