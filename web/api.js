/*
 * Neon Lap — tiny API wrapper (vanilla JS, no build step).
 *
 * Global: window.NeonApi. The game keeps working when this file is missing or
 * the API is unreachable; every call rejects and the caller falls back to the
 * local-only path. The session token lives in localStorage so it survives a
 * reload and is sent as `Authorization: Bearer <token>`.
 */
(function (global) {
  "use strict";

  var TOKEN_KEY = "neonlap_session_token";
  var NAME_KEY = "neonlap_display_name";
  var PROD_BASE = "https://api.neonlap.app";
  var DEV_BASE = "http://127.0.0.1:8787";
  var DEFAULT_TIMEOUT_MS = 5000;
  var forcedBase = null;
  var pendingWelcome = false;

  function ApiError(status, message, data) {
    this.name = "ApiError";
    this.status = status || 0;
    this.message = message || "API error";
    this.data = data || null;
  }
  ApiError.prototype = Object.create(Error.prototype);
  ApiError.prototype.constructor = ApiError;

  function isLocalPage() {
    try {
      var h = global.location.hostname;
      return h === "localhost" || h === "127.0.0.1" || h === "::1";
    } catch (e) { return false; }
  }

  // Dev override: a localhost page can opt into the deployed Worker with
  // ?api=prod so sign-in, server tracks and ranked runs behave like production.
  // Only fixed keywords and explicit localhost URLs are accepted here; arbitrary
  // hosts are not trusted with the session token.
  function queryBase() {
    try {
      var q = new global.URL(global.location.href).searchParams.get("api");
      if (!q) return null;
      if (q === "prod" || q === "remote" || q === "live") return PROD_BASE;
      if (q === "local" || q === "dev") return DEV_BASE;
      // Allow explicit localhost API base for local dev (e.g. ?api=http://127.0.0.1:8788)
      if (/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(q)) return q.replace(/\/+$/, "");
    } catch (e) {}
    return null;
  }

  function getBase() {
    if (forcedBase) return forcedBase;
    var query = queryBase();
    if (query) return query;
    var configured = global.NEONLAP_API_BASE;
    if (configured) return String(configured).replace(/\/+$/, "");
    return isLocalPage() ? DEV_BASE : PROD_BASE;
  }

  function setBase(base) {
    forcedBase = base ? String(base).replace(/\/+$/, "") : null;
  }

  function getSession() {
    try { return global.localStorage.getItem(TOKEN_KEY) || null; } catch (e) { return null; }
  }
  function setSession(token) {
    try { if (token) global.localStorage.setItem(TOKEN_KEY, token); } catch (e) {}
  }
  function clearSession() {
    try { global.localStorage.removeItem(TOKEN_KEY); global.localStorage.removeItem(NAME_KEY); } catch (e) {}
  }
  function getCachedName() {
    try { return global.localStorage.getItem(NAME_KEY) || null; } catch (e) { return null; }
  }
  function setCachedName(name) {
    try { if (name) global.localStorage.setItem(NAME_KEY, name); } catch (e) {}
  }

  // The Worker redirects back to the web page with ?auth_token=... (Sprint 1
  // handoff). Older Workers answer /auth/google/callback with JSON instead;
  // in that case no token reaches the web origin (see WEB_INTEGRATION.md).
  // New accounts also carry ?welcome=1: consumeWelcome() reports it once so the
  // app can ask for a username right after sign-up.
  function consumeAuthTokenFromUrl() {
    try {
      var u = new global.URL(global.location.href);
      var token = u.searchParams.get("auth_token") || u.searchParams.get("session_token");
      if (!token) return null;
      if (u.searchParams.get("welcome")) pendingWelcome = true;
      setSession(token);
      u.searchParams.delete("auth_token");
      u.searchParams.delete("session_token");
      u.searchParams.delete("welcome");
      if (global.history && global.history.replaceState) {
        global.history.replaceState(null, "", u.pathname + u.search + u.hash);
      }
      return token;
    } catch (e) { return null; }
  }

  function consumeWelcome() {
    var welcome = pendingWelcome;
    pendingWelcome = false;
    return welcome;
  }

  function request(path, opts) {
    opts = opts || {};
    var headers = { "Accept": "application/json" };
    if (opts.body !== undefined) headers["Content-Type"] = "application/json";
    var token = getSession();
    if (opts.auth !== false && token) headers["Authorization"] = "Bearer " + token;

    var init = { method: opts.method || "GET", headers: headers };
    if (opts.body !== undefined) init.body = JSON.stringify(opts.body);

    var controller = typeof global.AbortController !== "undefined" ? new global.AbortController() : null;
    var timer = null;
    if (controller) {
      init.signal = controller.signal;
      timer = global.setTimeout(function () { controller.abort(); }, opts.timeout || DEFAULT_TIMEOUT_MS);
    }

    function done() { if (timer) global.clearTimeout(timer); }

    return global.fetch(getBase() + path, init).then(function (res) {
      done();
      if (res.status === 401 && opts.clearOn401 !== false) clearSession();
      if (!res.ok) {
        return res.json().catch(function () { return null; }).then(function (data) {
          throw new ApiError(res.status, (data && (data.error || data.message)) || res.statusText || "API error", data);
        });
      }
      return res.json();
    }, function (err) {
      done();
      throw err; // network error / abort — caller decides what to do
    });
  }

  // Providers the web app is allowed to start an OAuth flow for. Anything
  // else is rejected locally — the path is built from this value, never from
  // raw caller input.
  var AUTH_PROVIDERS = ["google", "discord"];

  // login() keeps its original no-arg behaviour (Google); pass "google" or
  // "discord" explicitly for a specific provider. Both POST /auth/<provider>
  // with the same { return_to } body and redirect to the returned auth_url.
  function login(provider) {
    var p = (provider == null || provider === "") ? "google" : String(provider).toLowerCase();
    if (AUTH_PROVIDERS.indexOf(p) < 0) {
      return Promise.reject(new ApiError(400, "Unsupported sign-in provider: " + provider));
    }
    // `return_to` is allowlisted by the Worker; never send credentials here.
    var returnTo = global.location.href.split("#")[0];
    return request("/auth/" + p, { method: "POST", auth: false, body: { return_to: returnTo } })
      .then(function (data) {
        var authUrl = data && (data.auth_url || data.url);
        if (!authUrl) throw new ApiError(0, "No auth URL returned");
        global.location.href = authUrl;
        return authUrl;
      });
  }

  function logout() {
    var clear = function () { clearSession(); return true; };
    if (!getSession()) return Promise.resolve(true);
    // Clear locally even when the Worker is unreachable.
    return request("/logout", { method: "POST", clearOn401: false }).then(clear, clear);
  }

  function me() {
    if (!getSession()) return Promise.reject(new ApiError(401, "Not authenticated"));
    return request("/me").then(function (user) {
      if (user && user.display_name) setCachedName(user.display_name);
      return user;
    });
  }

  function updateName(name) {
    return request("/me", { method: "PATCH", body: { display_name: name } }).then(function (user) {
      if (user && user.display_name) setCachedName(user.display_name);
      return user;
    });
  }

  function getTodayTrack(day) {
    var path = day ? "/tracks?day=" + encodeURIComponent(day) : "/tracks/today";
    return request(path, { auth: false, timeout: 3000 });
  }

  function startRun(day) {
    var body = day ? { day: day } : {};
    return request("/run-start", { method: "POST", body: body });
  }

  // `claimedMs` is an untrusted reference only — the Worker re-simulates inputs.
  function uploadRun(token, inputs, claimedMs) {
    return request("/run-upload", {
      method: "POST",
      body: { token: token, inputs: inputs, claimed_time_ms: claimedMs, honeypot: null }
    });
  }

  // Exposed now so the Sprint 2 leaderboard panel is a thin UI addition.
  function getLeaderboard(day, type) {
    var q = [];
    if (day) q.push("day=" + encodeURIComponent(day));
    if (type) q.push("type=" + encodeURIComponent(type));
    return request("/leaderboard" + (q.length ? "?" + q.join("&") : ""), { auth: false });
  }

  global.NeonApi = {
    getBase: getBase, setBase: setBase,
    getSession: getSession, setSession: setSession, clearSession: clearSession,
    getCachedName: getCachedName, setCachedName: setCachedName,
    consumeAuthTokenFromUrl: consumeAuthTokenFromUrl,
    consumeWelcome: consumeWelcome,
    authProviders: AUTH_PROVIDERS.slice(),
    login: login, logout: logout, me: me, updateName: updateName,
    getTodayTrack: getTodayTrack, startRun: startRun, uploadRun: uploadRun,
    getLeaderboard: getLeaderboard,
    ApiError: ApiError
  };
})(typeof window !== "undefined" ? window : globalThis);
