/* Neon Lap - ads gate: ties config + frequency rules + consent + provider.
   Callers only do:
     NeonAdsGate.createGate()
     gate.recordRaceCompleted({ kind: "daily" })
     gate.maybeShowInterstitial({ beforeAd, afterAd, onDone })
   maybeShowInterstitial always resolves; it never blocks the game. */
(function (global) {
  "use strict";

  var SHOW_TIMEOUT_MS = 12000;

  function createGate(options) {
    options = options || {};
    var cfg = options.config || (global.NeonAdsConfig ? global.NeonAdsConfig.get() : { enabled: false });
    var rules = options.rules || (global.NeonAdsRules ? global.NeonAdsRules.createAdsRules({ config: cfg }) : null);
    var consent = options.consent || (global.NeonConsent ? global.NeonConsent.createConsent({}) : null);
    var provider = options.provider || (global.NeonAds ? global.NeonAds.createProvider(cfg) : null);
    // Load the AdSense tag early when ads are enabled: it also delivers the
    // Google consent message (googlefc), which must exist before any ad request.
    if (cfg.enabled && cfg.provider === "h5" && global.NeonAds && global.NeonAds.ensureH5Script) {
      try { global.NeonAds.ensureH5Script(cfg.clientId); } catch (e) {}
    }

    function enabled() {
      return !!(cfg.enabled && provider && provider.ready && provider.ready());
    }

    function recordRaceCompleted(context) {
      if (!rules) return null;
      return rules.recordRaceCompleted(context || { kind: "daily" });
    }

    function maybeShowInterstitial(opts) {
      opts = opts || {};
      var settled = false;
      var done = typeof opts.onDone === "function" ? opts.onDone : function () {};
      function finish(result) {
        if (!settled) {
          settled = true;
          done(result);
        }
        return result;
      }
      if (!enabled() || !rules || !consent || !provider) {
        return Promise.resolve(finish({ shown: false, reason: "disabled" }));
      }
      var decision = rules.evaluate({ kind: opts.kind || "daily" });
      if (!decision.show) {
        return Promise.resolve(finish({ shown: false, reason: decision.reason }));
      }
      var timeoutId = null;
      var timeout = new Promise(function (resolve) {
        timeoutId = setTimeout(function () { resolve({ shown: false, reason: "timeout" }); }, SHOW_TIMEOUT_MS);
      });
      var flow = Promise.resolve(consent.init()).then(function () {
        if (!consent.adsAllowed()) return { shown: false, reason: "no-consent" };
        return provider.show({
          name: opts.name || "interstitial",
          beforeAd: opts.beforeAd,
          afterAd: opts.afterAd,
          adBreakDone: function (info) {
            info = info || {};
            var st = info.breakStatus;
            if (st === "dismissed" || st === "viewed") rules.markShown();
            finish({ shown: st === "dismissed" || st === "viewed", info: info });
          }
        });
      }).catch(function (err) {
        return { shown: false, reason: "error", error: String(err) };
      });
      return Promise.race([flow, timeout]).then(function (result) {
        if (timeoutId !== null) { try { clearTimeout(timeoutId); } catch (e) {} }
        return finish({
          shown: !!(result && result.shown),
          reason: result && result.reason,
          info: result && result.info
        });
      });
    }

    function openPreferences() {
      return consent ? consent.openPreferences() : false;
    }

    return {
      enabled: enabled,
      recordRaceCompleted: recordRaceCompleted,
      maybeShowInterstitial: maybeShowInterstitial,
      openPreferences: openPreferences,
      rules: rules,
      consent: consent,
      provider: provider,
      config: cfg
    };
  }

  var api = { createGate: createGate };
  global.NeonAdsGate = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
