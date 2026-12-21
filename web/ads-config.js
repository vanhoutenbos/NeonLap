/* Neon Lap - ads configuration (single source of truth).
   Real IDs are set by the owner via window.NEONLAP_ADS_CONFIG before app.js
   loads (or in a tiny inline script). Ads stay disabled by default. */
(function (global) {
  "use strict";

  var DEFAULTS = {
    enabled: false,          // master kill-switch
    provider: "h5",          // "h5" (AdSense H5 Games Ads) | "admob" | "stub"
    testMode: true,          // use Google test client id / no real requests
    clientId: "ca-pub-3059216769615228", // AdSense publisher id (public, not a secret)
    admobInterstitialId: "", // AdMob interstitial unit id (store build, later)
    unlockAfter: 7,          // completed daily races before the very first ad
    everyN: 5,               // after the first ad: every N completed races
    minGapSeconds: 30        // never two ads closer together than this
  };

  function getConfig() {
    var cfg = {};
    Object.keys(DEFAULTS).forEach(function (k) { cfg[k] = DEFAULTS[k]; });
    var override = global.NEONLAP_ADS_CONFIG;
    if (override && typeof override === "object") {
      Object.keys(override).forEach(function (k) {
        if (override[k] !== undefined) cfg[k] = override[k];
      });
    }
    return cfg;
  }

  var api = { defaults: DEFAULTS, get: getConfig };
  global.NeonAdsConfig = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
