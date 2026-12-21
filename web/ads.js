/* Neon Lap - ad provider adapters (interstitial only).
   - h5:    Google H5 Games Ads (AdSense) via adConfig/adBreak
   - admob: AdMob interstitial through the Capacitor plugin (store build)
   - stub:  no network, used in dev/tests
   Every provider resolves (never rejects) with { provider, shown, info }. */
(function (global) {
  "use strict";

  function createStubProvider() {
    return {
      id: "stub",
      ready: function () { return true; },
      show: function (opts) {
        opts = opts || {};
        if (opts.beforeAd) opts.beforeAd();
        if (opts.afterAd) opts.afterAd();
        var info = { breakStatus: "stub" };
        if (opts.adBreakDone) opts.adBreakDone(info);
        return Promise.resolve({ provider: "stub", shown: false, info: info });
      }
    };
  }

  function h5Api() { return global; }

  function ensureH5Script(clientId) {
    if (!clientId) return false;
    var g = h5Api();
    g.adsbygoogle = g.adsbygoogle || [];
    if (typeof g.adConfig !== "function") {
      g.adConfig = function (o) { g.adsbygoogle.push(o); };
    }
    if (typeof g.adBreak !== "function") {
      g.adBreak = function (o) { g.adsbygoogle.push(o); };
    }
    if (g.__neonlapH5Loaded) return true;
    if (typeof document === "undefined") return false;
    // The AdSense tag may already be in index.html (site verification / CMP).
    if (document.querySelector('script[src*="adsbygoogle.js"]')) { g.__neonlapH5Loaded = true; return true; }
    if (!document.querySelector('script[data-neonlap-ads="h5"]')) {
      var s = document.createElement("script");
      s.async = true;
      s.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(clientId);
      s.crossOrigin = "anonymous";
      s.setAttribute("data-neonlap-ads", "h5");
      s.addEventListener("load", function () { g.__neonlapH5Loaded = true; });
      document.head.appendChild(s);
    }
    return false;
  }

  function createH5Provider(clientId, testMode) {
    var configured = false;
    function configure() {
      var g = h5Api();
      if (configured || typeof g.adConfig !== "function") return;
      configured = true;
      try { g.adConfig({ preloadAdBreaks: "on", sound: "on" }); } catch (e) {}
    }
    return {
      id: "h5",
      ready: function () { return !!clientId; },
      show: function (opts) {
        opts = opts || {};
        var g = h5Api();
        ensureH5Script(clientId);
        configure();
        if (testMode) {
          // Test mode: consent message still loads with the tag, but no real
          // interstitial is requested from Google.
          var testInfo = { breakStatus: "testMode" };
          if (opts.adBreakDone) opts.adBreakDone(testInfo);
          return Promise.resolve({ provider: "h5", shown: false, info: testInfo });
        }
        if (!clientId || typeof g.adBreak !== "function") {
          var notReady = { breakStatus: "notReady" };
          if (opts.adBreakDone) opts.adBreakDone(notReady);
          return Promise.resolve({ provider: "h5", shown: false, info: notReady });
        }
        return new Promise(function (resolve) {
          var done = false;
          function finish(info) {
            if (done) return;
            done = true;
            info = info || {};
            if (opts.adBreakDone) opts.adBreakDone(info);
            var st = info.breakStatus;
            resolve({ provider: "h5", shown: st === "dismissed" || st === "viewed", info: info });
          }
          try {
            g.adBreak({
              type: "next",
              name: opts.name || "neo-interstitial",
              beforeAd: function () { if (opts.beforeAd) opts.beforeAd(); },
              afterAd: function () { if (opts.afterAd) opts.afterAd(); },
              adBreakDone: finish
            });
          } catch (e) {
            finish({ breakStatus: "error", error: String(e) });
          }
        });
      }
    };
  }

  function createAdMobProvider(unitId) {
    function plugin() {
      return global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AdMob;
    }
    return {
      id: "admob",
      ready: function () { return !!(unitId && plugin()); },
      show: function (opts) {
        opts = opts || {};
        var p = plugin();
        if (!unitId || !p || typeof p.showInterstitial !== "function") {
          var notReady = { breakStatus: "notReady" };
          if (opts.adBreakDone) opts.adBreakDone(notReady);
          return Promise.resolve({ provider: "admob", shown: false, info: notReady });
        }
        if (opts.beforeAd) opts.beforeAd();
        return p.showInterstitial({ adId: unitId }).then(function () {
          if (opts.afterAd) opts.afterAd();
          var info = { breakStatus: "dismissed" };
          if (opts.adBreakDone) opts.adBreakDone(info);
          return { provider: "admob", shown: true, info: info };
        }, function (err) {
          if (opts.afterAd) opts.afterAd();
          var info = { breakStatus: "error", error: String(err) };
          if (opts.adBreakDone) opts.adBreakDone(info);
          return { provider: "admob", shown: false, info: info };
        });
      }
    };
  }

  function createProvider(cfg) {
    cfg = cfg || {};
    if (!cfg.enabled) return createStubProvider();
    if (cfg.provider === "h5") return createH5Provider(cfg.clientId, cfg.testMode);
    if (cfg.provider === "admob") return createAdMobProvider(cfg.admobInterstitialId);
    return createStubProvider();
  }

  var api = {
    createStubProvider: createStubProvider,
    createH5Provider: createH5Provider,
    createAdMobProvider: createAdMobProvider,
    createProvider: createProvider,
    ensureH5Script: ensureH5Script
  };
  global.NeonAds = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
