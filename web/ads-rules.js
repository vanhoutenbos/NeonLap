/* Neon Lap - ad frequency rules (pure logic, no DOM/network).
   Policy:
   - only daily-track completed races count (practice never does)
   - no ad until `unlockAfter` (7) completed races lifetime
   - first ad at that point
   - after the first ad: first completed race of each UTC day, otherwise
     every `everyN` (5) completed races. A first-of-day ad counts as one of
     the 5 (the counter resets after any shown ad).
   - at least `minGapSeconds` between two ads
   State is device-local in localStorage under `neonlap_ad_state_v1`. */
(function (global) {
  "use strict";

  var DEFAULTS = {
    unlockAfter: 7,
    everyN: 5,
    minGapSeconds: 30,
    storageKey: "neonlap_ad_state_v1"
  };

  function defaultState() {
    return { completed: 0, shown: 0, firstShown: false, lastShownDay: null, lastShownAt: 0, sinceShown: 0 };
  }
  function toCount(v) {
    v = Number(v);
    return isFinite(v) && v > 0 ? Math.floor(v) : 0;
  }
  function todayUTC(date) {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
      .toISOString().slice(0, 10);
  }

  function createAdsRules(options) {
    options = options || {};
    var storage = options.storage || null;
    if (!storage) {
      try { if (global.localStorage) storage = global.localStorage; } catch (e) { storage = null; }
    }
    var now = typeof options.now === "function" ? options.now : function () { return new Date(); };
    var config = {};
    Object.keys(DEFAULTS).forEach(function (k) { config[k] = DEFAULTS[k]; });
    var over = options.config || {};
    Object.keys(over).forEach(function (k) { if (over[k] !== undefined) config[k] = over[k]; });

    function load() {
      var st = defaultState();
      if (!storage) return st;
      try {
        var raw = storage.getItem(config.storageKey);
        if (!raw) return st;
        var parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") return st;
        st.completed = toCount(parsed.completed);
        st.shown = toCount(parsed.shown);
        st.firstShown = !!parsed.firstShown;
        st.lastShownDay = typeof parsed.lastShownDay === "string" ? parsed.lastShownDay : null;
        st.lastShownAt = toCount(parsed.lastShownAt);
        st.sinceShown = toCount(parsed.sinceShown);
      } catch (e) { /* corrupt storage: keep defaults */ }
      return st;
    }
    function save(st) {
      if (!storage) return;
      try { storage.setItem(config.storageKey, JSON.stringify(st)); } catch (e) {}
    }
    var state = load();

    function getState() {
      var copy = {};
      Object.keys(state).forEach(function (k) { copy[k] = state[k]; });
      return copy;
    }
    function recordRaceCompleted(context) {
      if (context && context.kind === "daily") {
        state.completed += 1;
        state.sinceShown += 1;
        save(state);
      }
      return getState();
    }
    function evaluate(context) {
      if (!context || context.kind !== "daily") return { show: false, reason: "not-daily" };
      if (state.completed < config.unlockAfter) return { show: false, reason: "locked" };
      var date = now();
      var nowMs = date.getTime();
      if (state.lastShownAt && nowMs - state.lastShownAt < config.minGapSeconds * 1000) {
        return { show: false, reason: "cooldown" };
      }
      if (!state.firstShown) return { show: true, reason: "first" };
      if (state.lastShownDay !== todayUTC(date)) return { show: true, reason: "first-of-day" };
      if (state.sinceShown >= config.everyN) return { show: true, reason: "every-n" };
      return { show: false, reason: "not-yet" };
    }
    function markShown() {
      state.shown += 1;
      state.firstShown = true;
      state.lastShownDay = todayUTC(now());
      state.lastShownAt = now().getTime();
      state.sinceShown = 0;
      save(state);
      return getState();
    }
    function reset() {
      state = defaultState();
      if (storage) { try { storage.removeItem(config.storageKey); } catch (e) {} }
      return getState();
    }

    return {
      recordRaceCompleted: recordRaceCompleted,
      evaluate: evaluate,
      markShown: markShown,
      getState: getState,
      reset: reset,
      config: function () { return config; }
    };
  }

  var api = { createAdsRules: createAdsRules, defaults: DEFAULTS };
  global.NeonAdsRules = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
