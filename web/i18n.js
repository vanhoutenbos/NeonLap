/*
 * Neon Lap — minimal i18n, no build step.
 *
 * Default language is English. Language packs live in langs/<code>.json:
 *   { "code": "xx", "name": "...", "nativeName": "...", "strings": { key: "..." } }
 * Missing keys fall back to English automatically.
 *
 * Add your own language (~2 minutes, no code changes):
 *   1. Copy langs/en.json to langs/<your-code>.json and translate the strings
 *      (keep {placeholders} untouched).
 *   2. Add { "code": "<your-code>", "name": "<Language>" } to langs/index.json.
 *   3. Done — it shows up in the language picker (bottom-left).
 *
 * Picked language: ?lang=xx URL param > localStorage > en (English is the
 * default; the browser language is NOT auto-applied — switching is a choice).
 */
(function () {
  "use strict";
  var DEFAULT_LANG = "en";
  var LS_KEY = "neonlap_lang";
  var state = { lang: DEFAULT_LANG, strings: {}, fallback: {}, available: [] };

  function fetchJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url + " " + r.status);
      return r.json();
    });
  }

  function normalizeAvailable(list) {
    if (!Array.isArray(list)) return [{ code: DEFAULT_LANG, name: "English" }];
    return list.map(function (e) {
      return typeof e === "string" ? { code: e, name: e } : { code: e.code, name: e.name || e.code, nativeName: e.nativeName };
    }).filter(function (e) { return !!e.code; });
  }

  function pickLang(available) {
    var codes = available.map(function (e) { return e.code.toLowerCase(); });
    try {
      var q = new URLSearchParams(location.search).get("lang");
      if (q && codes.indexOf(q.toLowerCase()) >= 0) return q.toLowerCase();
    } catch (e) {}
    try {
      var saved = localStorage.getItem(LS_KEY);
      if (saved && codes.indexOf(saved.toLowerCase()) >= 0) return saved.toLowerCase();
    } catch (e) {}
    return DEFAULT_LANG;
  }

  function loadPack(code) {
    return fetchJson("/langs/" + code + ".json").then(function (pack) {
      return pack.strings || {};
    });
  }

  function applyPack(code, strings) {
    state.lang = code;
    state.strings = strings;
    document.documentElement.lang = code;
    applyStatic();
  }

  window.NeonI18n = {
    load: function () {
      return fetchJson("/langs/index.json")
        .then(normalizeAvailable)
        .catch(function () { return normalizeAvailable(null); })
        .then(function (available) {
          state.available = available;
          var code = pickLang(available);
          return loadPack(DEFAULT_LANG)
            .catch(function () { return {}; })
            .then(function (en) {
              state.fallback = en;
              if (code === DEFAULT_LANG) { applyPack(code, en); return; }
              return loadPack(code)
                .catch(function () { return {}; })
                .then(function (strings) {
                  var merged = {};
                  Object.keys(en).forEach(function (k) { merged[k] = en[k]; });
                  Object.keys(strings).forEach(function (k) { merged[k] = strings[k]; });
                  applyPack(code, merged);
                });
            });
        });
    },
    setLang: function (code) {
      try { localStorage.setItem(LS_KEY, code); } catch (e) {}
      var self = this;
      return loadPack(DEFAULT_LANG).catch(function () { return {}; }).then(function (en) {
        state.fallback = en;
        if (code === DEFAULT_LANG) { applyPack(code, en); return self; }
        return loadPack(code).then(function (strings) {
          var merged = {};
          Object.keys(en).forEach(function (k) { merged[k] = en[k]; });
          Object.keys(strings).forEach(function (k) { merged[k] = strings[k]; });
          applyPack(code, merged);
        });
      });
    },
    t: function (key, params) {
      var s = state.strings[key];
      if (s == null) s = state.fallback[key];
      if (s == null) s = key;
      if (params) {
        Object.keys(params).forEach(function (k) {
          s = s.split("{" + k + "}").join(String(params[k]));
        });
      }
      return s;
    },
    lang: function () { return state.lang; },
    available: function () { return state.available; }
  };

  function applyStatic() {
    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      var key = el.getAttribute("data-i18n");
      var val = window.NeonI18n.t(key);
      // If a translation is missing, keep the existing HTML fallback text.
      if (val === key && (el.textContent || "").trim()) return;
      el.textContent = val;
    });
    document.querySelectorAll("[data-i18n-aria]").forEach(function (el) {
      el.setAttribute("aria-label", window.NeonI18n.t(el.getAttribute("data-i18n-aria")));
    });
    document.querySelectorAll("[data-i18n-title]").forEach(function (el) {
      el.title = window.NeonI18n.t(el.getAttribute("data-i18n-title"));
    });
    document.title = window.NeonI18n.t("title");
  }
  window.NeonI18n.applyStatic = applyStatic;
})();
