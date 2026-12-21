/*
 * Neon Lap — in-game leaderboard overlay (vanilla JS, no build step).
 *
 * Public API: window.NeonLeaderboard = { open, close, refresh, isOpen }
 *   open(day?, opts?)   day: "YYYY-MM-DD" (default: today UTC); opts: { onSignIn }
 *   close()             hide overlay, restore focus, clean up global listeners
 *   refresh()           re-fetch board + session while open (returns a Promise)
 *   isOpen()            boolean
 *
 * Needs web/leaderboard.css (all selectors prefixed .lb- / #lb-). The overlay
 * DOM is built lazily and mounted on document.body, so the only integration
 * points are the CSS/JS includes plus button(s) calling NeonLeaderboard.open().
 *
 * All leaderboard text is written with textContent (never innerHTML).
 */
(function (global) {
  "use strict";

  var doc = global.document;
  var OVERLAY_ID = "lb-overlay";
  var DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

  var state = {
    open: false,
    day: null,
    opts: {},
    viewer: { signedIn: false, id: null, name: null, profileUnavailable: false },
    status: "idle", // idle | loading | ready | error
    results: [],
    sectorBests: [],
    track: null,
    error: null,
    seq: 0,
    lastFocus: null
  };

  var ui = null;
  var activeListeners = [];

  // ---------- small helpers ----------

  function pad2(n) {
    return (n < 10 ? "0" : "") + n;
  }

  function makeEl(tag, className, text) {
    var node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clearNode(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  // Optional i18n lookup with an English fallback. Only accepts a translation
  // when NeonI18n actually has the key (otherwise NeonI18n.t echoes the key).
  function t(key, fallback, params) {
    var out = null;
    try {
      var i18n = global.NeonI18n;
      if (i18n && typeof i18n.t === "function") {
        var got = i18n.t(key);
        if (typeof got === "string" && got && got !== key) out = got;
      }
    } catch (e) {}
    if (out === null) out = (typeof fallback === "string" && fallback) ? fallback : key;
    if (params) {
      Object.keys(params).forEach(function (k) {
        out = out.split("{" + k + "}").join(String(params[k]));
      });
    }
    return out;
  }

  function todayUtc() {
    try {
      return new Date().toISOString().slice(0, 10);
    } catch (e) {
      return "1970-01-01";
    }
  }

  function isValidDay(s) {
    if (typeof s !== "string" || !DAY_RE.test(s)) return false;
    var d = new Date(s + "T00:00:00Z");
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }

  function normalizeDay(day) {
    var today = todayUtc();
    if (typeof day === "string") {
      var s = day.trim();
      if (isValidDay(s)) return s > today ? today : s;
    }
    return today;
  }

  function shiftDay(day, delta) {
    var cal = global.NeonTrackCalendar;
    if (cal && typeof cal.shiftDateStr === "function") {
      try { return cal.shiftDateStr(day, delta); } catch (e) {}
    }
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day || "");
    if (!m) return day;
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) + delta * 86400000)
      .toISOString().slice(0, 10);
  }

  function normalizeTrack(raw) {
    if (!raw || typeof raw !== "object") return null;
    var id = raw.track_id !== undefined && raw.track_id !== null ? String(raw.track_id).trim() : "";
    if (!id) return null;
    return {
      track_id: id,
      feel_label: raw.feel_label !== undefined && raw.feel_label !== null ? String(raw.feel_label).trim() : "",
      variant: raw.variant !== undefined && raw.variant !== null ? String(raw.variant).trim() : ""
    };
  }

  // milliseconds -> m:ss.cc (floor to centiseconds so we never round down a
  // driver's displayed time). Anything unusable renders as an em dash.
  function formatTime(ms) {
    if (ms === null || ms === undefined || ms === "") return "—";
    var n = typeof ms === "number" ? ms : Number(ms);
    if (!isFinite(n) || n < 0) return "—";
    var totalCentis = Math.floor(n / 10);
    var cs = totalCentis % 100;
    var totalSec = Math.floor(totalCentis / 100);
    var sec = totalSec % 60;
    var min = Math.floor(totalSec / 60);
    return min + ":" + pad2(sec) + "." + pad2(cs);
  }

  function toFiniteNumber(v) {
    if (v === null || v === undefined || v === "" || typeof v === "boolean") return null;
    var n = typeof v === "number" ? v : Number(v);
    return isFinite(n) ? n : null;
  }

  function normalizeResults(raw) {
    var out = [];
    var anon = t("lbAnonymous", "Unknown driver");
    for (var i = 0; i < raw.length; i++) {
      var r = raw[i];
      if (!r || typeof r !== "object") continue;
      var rank = toFiniteNumber(r.rank);
      var name = r.display_name !== null && r.display_name !== undefined
        ? String(r.display_name).trim()
        : "";
      if (!name) name = anon;
      out.push({
        user_id: r.user_id !== null && r.user_id !== undefined ? r.user_id : null,
        display_name: name,
        time_ms: toFiniteNumber(r.time_ms),
        rank: rank !== null ? Math.floor(rank) : i + 1
      });
    }
    return out;
  }

  function normalizeSectorBests(raw) {
    var out = [];
    if (!Array.isArray(raw)) return out;
    var anon = t("lbAnonymous", "Unknown driver");
    var seen = {};
    for (var i = 0; i < raw.length; i++) {
      var r = raw[i];
      if (!r || typeof r !== "object") continue;
      var sector = toFiniteNumber(r.sector);
      var time = toFiniteNumber(r.time_ms);
      if (sector === null || time === null || time <= 0) continue;
      var s = Math.floor(sector);
      if (s < 1 || s > 4 || seen[s]) continue;
      seen[s] = true;
      var name = r.display_name !== null && r.display_name !== undefined
        ? String(r.display_name).trim()
        : "";
      if (!name) name = anon;
      out.push({
        sector: s,
        user_id: r.user_id !== null && r.user_id !== undefined ? r.user_id : null,
        display_name: name,
        time_ms: time
      });
    }
    out.sort(function (a, b) { return a.sector - b.sector; });
    return out;
  }

  function boardError(message, detail) {
    var err = new Error(message);
    err.lbMessage = message;
    err.lbDetail = detail || "";
    return err;
  }

  function describeError(err) {
    if (err && err.lbMessage) {
      return { message: String(err.lbMessage), detail: String(err.lbDetail || "") };
    }
    var message = t("lbError", "Could not load the leaderboard. Please try again.");
    var detail = "";
    if (err) {
      if (typeof err === "string") detail = err;
      else if (err.message) detail = String(err.message);
      detail = detail.replace(/\s+/g, " ").trim();
      if (detail.length > 140) detail = detail.slice(0, 137) + "…";
      if (detail === message) detail = "";
    }
    return { message: message, detail: detail };
  }

  // ---------- API / session ----------

  function getApi() {
    var api = global.NeonApi;
    return (api && typeof api.getLeaderboard === "function") ? api : null;
  }

  function readSession(api) {
    if (!api || typeof api.getSession !== "function") return null;
    try {
      return api.getSession() || null;
    } catch (e) {
      return null;
    }
  }

  function guestViewer() {
    return { signedIn: false, id: null, name: null, profileUnavailable: false };
  }

  function loadViewer(api) {
    if (!api) return Promise.resolve(guestViewer());
    var token = readSession(api);
    if (!token) return Promise.resolve(guestViewer());
    if (typeof api.me !== "function") {
      return Promise.resolve({ signedIn: true, id: null, name: null, profileUnavailable: true });
    }
    return Promise.resolve().then(function () {
      return api.me();
    }).then(function (user) {
      if (!readSession(api)) return guestViewer();
      if (!user || typeof user !== "object") {
        return { signedIn: true, id: null, name: null, profileUnavailable: true };
      }
      var id = null;
      if (user.id !== undefined && user.id !== null) id = user.id;
      else if (user.user_id !== undefined && user.user_id !== null) id = user.user_id;
      var name = null;
      if (user.display_name !== undefined && user.display_name !== null) name = String(user.display_name);
      else if (user.name !== undefined && user.name !== null) name = String(user.name);
      return { signedIn: true, id: id, name: name, profileUnavailable: false };
    }, function () {
      // api.js clears the stored token on 401; if it is gone, we are a guest.
      if (!readSession(api)) return guestViewer();
      return { signedIn: true, id: null, name: null, profileUnavailable: true };
    });
  }

  // ---------- data loading ----------

  // Track context is a nice-to-have: it never blocks or fails the board.
  function loadTrack(seq, day, api) {
    if (!api || typeof api.getTodayTrack !== "function") return;
    Promise.resolve().then(function () {
      return api.getTodayTrack(day);
    }).then(function (track) {
      if (seq !== state.seq || !state.open) return;
      state.track = normalizeTrack(track);
      renderTrack();
    }, function () {
      if (seq !== state.seq || !state.open) return;
      state.track = null;
      renderTrack();
    });
  }

  function load() {
    if (!state.open) return Promise.resolve(false);
    var seq = ++state.seq;
    state.status = "loading";
    state.error = null;
    state.viewer = guestViewer();
    state.results = [];
    state.sectorBests = [];
    state.track = null;
    render();
    ensureFocusInDialog();

    var api = getApi();
    var day = state.day;

    loadTrack(seq, day, api);

    var viewerPromise = loadViewer(api).then(null, function () { return guestViewer(); });

    var boardPromise;
    if (!api) {
      boardPromise = Promise.reject(boardError(
        t("lbNoApi", "Leaderboard service is unavailable right now. Please try again.")
      ));
    } else {
      boardPromise = Promise.resolve().then(function () {
        return api.getLeaderboard(day, "global");
      }).then(function (data) {
        if (!data || !Array.isArray(data.results)) {
          throw boardError(t("lbBadData", "Unexpected leaderboard response. Please try again."));
        }
        return {
          results: normalizeResults(data.results),
          sectorBests: normalizeSectorBests(data.sector_bests)
        };
      });
    }

    var settledBoard = boardPromise.then(function (board) {
      return { ok: true, results: board.results, sectorBests: board.sectorBests };
    }, function (err) {
      return { ok: false, error: describeError(err) };
    });

    return Promise.all([viewerPromise, settledBoard]).then(function (parts) {
      // Ignore stale responses (a newer refresh started) and late responses
      // after the overlay was closed or reopened.
      if (seq !== state.seq || !state.open) return false;
      state.viewer = parts[0];
      var board = parts[1];
      if (board.ok) {
        state.results = board.results;
        state.sectorBests = board.sectorBests;
        state.error = null;
        state.status = "ready";
      } else {
        state.results = [];
        state.sectorBests = [];
        state.error = board.error;
        state.status = "error";
      }
      render();
      return true;
    }, function () {
      return false;
    });
  }

  function refresh() {
    if (!state.open) return Promise.resolve(false);
    return load();
  }

  // ---------- viewer matching ----------

  function isViewerEntry(entry) {
    var viewer = state.viewer;
    if (!viewer || !viewer.signedIn) return false;
    if (viewer.id === null || viewer.id === undefined) return false;
    if (!entry || entry.user_id === null || entry.user_id === undefined) return false;
    return String(entry.user_id) === String(viewer.id);
  }

  function findViewerEntry() {
    for (var i = 0; i < state.results.length; i++) {
      if (isViewerEntry(state.results[i])) return state.results[i];
    }
    return null;
  }

  // ---------- rendering ----------

  function render() {
    if (!ui) return;
    var day = state.day || todayUtc();
    var isToday = day === todayUtc();
    ui.dayEl.textContent = (isToday ? t("lbToday", "Today") + " · " : "") + day;
    renderTrack();
    renderDayNav();

    var loading = state.status === "loading";
    ui.body.setAttribute("aria-busy", loading ? "true" : "false");
    ui.overlay.setAttribute("aria-busy", loading ? "true" : "false");
    ui.refreshBtn.textContent = loading ? t("lbRefreshing", "Refreshing…") : t("lbRefresh", "Refresh");

    renderBanner();
    renderBody();
  }

  function renderTrack() {
    if (!ui || !ui.trackEl) return;
    var track = state.track;
    if (!track) {
      ui.trackEl.textContent = "";
      ui.trackEl.hidden = true;
      return;
    }
    var text = t("lbTrack", "Track") + " " + track.track_id;
    if (track.feel_label) text += " · " + track.feel_label;
    if (track.variant) text += " · " + track.variant;
    ui.trackEl.textContent = text;
    ui.trackEl.hidden = false;
  }

  function renderDayNav() {
    if (!ui || !ui.dateInput) return;
    var today = todayUtc();
    var day = state.day || today;
    if (ui.dateInput.value !== day) ui.dateInput.value = day;
    ui.dateInput.max = today;
    var atToday = day >= today;
    ui.nextBtn.disabled = atToday;
    ui.todayBtn.disabled = atToday;
  }

  // ---------- day navigation ----------

  function goToDay(day) {
    if (!isValidDay(day)) {
      renderDayNav();
      return;
    }
    var today = todayUtc();
    if (day > today) day = today;
    if (day === state.day) {
      renderDayNav();
      return;
    }
    state.day = day;
    if (state.open) load();
    else render();
  }

  function onDayInputChange() {
    if (!ui || !ui.dateInput) return;
    goToDay(ui.dateInput.value);
  }

  function onPrevDay() {
    goToDay(shiftDay(state.day || todayUtc(), -1));
  }

  function onNextDay() {
    goToDay(shiftDay(state.day || todayUtc(), 1));
  }

  function onTodayDay() {
    goToDay(todayUtc());
  }

  function renderBanner() {
    var banner = ui.banner;
    clearNode(banner);
    banner.hidden = true;
    banner.className = "lb-banner";

    if (state.status === "loading") return;

    var viewer = state.viewer || guestViewer();

    if (!viewer.signedIn) {
      banner.hidden = false;
      banner.className = "lb-banner lb-banner-guest";
      banner.appendChild(makeEl("span", "lb-banner-msg", t("lbSignInPrompt", "Sign in to submit verified times")));
      var signInBtn = makeEl("button", "lb-btn lb-btn-signin", t("signIn", "Sign in"));
      signInBtn.type = "button";
      signInBtn.id = "lb-signin";
      signInBtn.addEventListener("click", onSignInClick);
      banner.appendChild(signInBtn);
      return;
    }

    if (state.status !== "ready") return;

    banner.hidden = false;
    banner.className = "lb-banner lb-banner-me";

    if (viewer.id === null || viewer.id === undefined) {
      banner.className = "lb-banner lb-banner-me lb-banner-muted";
      banner.appendChild(makeEl("span", "lb-banner-msg", t(
        "lbSignedInNoProfile", "Signed in — refresh to check your rank."
      )));
      return;
    }

    var mine = findViewerEntry();
    if (mine) {
      banner.appendChild(makeEl("span", "lb-banner-msg", t(
        "lbYourRank", "Your rank: #{rank}", { rank: mine.rank }
      )));
      var badge = makeEl("span", "lb-you-badge", t("lbYou", "You"));
      badge.setAttribute("aria-hidden", "true");
      banner.appendChild(badge);
    } else if (state.day === todayUtc()) {
      banner.appendChild(makeEl("span", "lb-banner-msg", t(
        "lbNotRanked", "Not on today's board yet — finish a verified run"
      )));
    } else {
      banner.appendChild(makeEl("span", "lb-banner-msg", t(
        "lbNotRankedDay", "Not on this day's board yet — finish a verified run"
      )));
    }
  }

  function renderBody() {
    var body = ui.body;
    clearNode(body);

    if (state.status === "loading") {
      var loadingBox = makeEl("div", "lb-state lb-loading");
      loadingBox.setAttribute("role", "status");
      var spinner = makeEl("span", "lb-spinner");
      spinner.setAttribute("aria-hidden", "true");
      loadingBox.appendChild(spinner);
      loadingBox.appendChild(makeEl("p", "lb-state-msg", t("lbLoading", "Loading leaderboard…")));
      body.appendChild(loadingBox);
      return;
    }

    if (state.status === "error") {
      var errorBox = makeEl("div", "lb-state lb-error");
      errorBox.setAttribute("role", "alert");
      var info = state.error || describeError(null);
      errorBox.appendChild(makeEl("p", "lb-state-msg", info.message));
      if (info.detail) errorBox.appendChild(makeEl("p", "lb-state-detail", info.detail));
      var retryBtn = makeEl("button", "lb-btn lb-btn-retry", t("lbRetry", "Retry"));
      retryBtn.type = "button";
      retryBtn.id = "lb-retry";
      retryBtn.addEventListener("click", function (ev) {
        if (ev) {
          if (ev.cancelable) ev.preventDefault();
          ev.stopPropagation();
        }
        refresh();
      });
      errorBox.appendChild(retryBtn);
      body.appendChild(errorBox);
      return;
    }

    if (state.status !== "ready") return;

    if (!state.results.length) {
      var emptyBox = makeEl("div", "lb-state lb-empty");
      var icon = makeEl("span", "lb-empty-icon", "◇");
      icon.setAttribute("aria-hidden", "true");
      emptyBox.appendChild(icon);
      var emptyText = state.day === todayUtc()
        ? t("lbEmpty", "No verified runs yet today — be the first!")
        : t("lbEmptyDay", "No verified runs for this day yet — be the first!");
      emptyBox.appendChild(makeEl("p", "lb-state-msg lb-empty-msg", emptyText));
      body.appendChild(emptyBox);
      return;
    }

    var winner = buildWinner();
    if (winner) body.appendChild(winner);
    body.appendChild(buildSectorBests());
    body.appendChild(buildTable());
  }

  function buildWinner() {
    var winner = null;
    for (var i = 0; i < state.results.length; i++) {
      var r = state.results[i];
      if (r && r.rank === 1) { winner = r; break; }
    }
    if (!winner) winner = state.results[0];
    if (!winner) return null;

    var me = isViewerEntry(winner);
    var card = makeEl("div", "lb-winner" + (me ? " lb-winner-me" : ""));
    var icon = makeEl("span", "lb-winner-icon", "★");
    icon.setAttribute("aria-hidden", "true");
    card.appendChild(icon);

    var info = makeEl("div", "lb-winner-info");
    info.appendChild(makeEl("span", "lb-winner-kicker", t("lbWinner", "Winner")));
    var name = makeEl("span", "lb-winner-name", winner.display_name);
    if (me) name.appendChild(makeEl("span", "lb-you-badge", t("lbYou", "You")));
    info.appendChild(name);
    card.appendChild(info);

    card.appendChild(makeEl("span", "lb-winner-time", formatTime(winner.time_ms)));
    return card;
  }

  function findSectorBest(sector) {
    for (var i = 0; i < state.sectorBests.length; i++) {
      if (state.sectorBests[i].sector === sector) return state.sectorBests[i];
    }
    return null;
  }

  function buildSectorBests() {
    var wrap = makeEl("div", "lb-sectors");
    wrap.appendChild(makeEl("div", "lb-sectors-title", t(
      "lbSectorsTitle", "Best sector times"
    )));
    var grid = makeEl("div", "lb-sector-grid");
    for (var sector = 1; sector <= 4; sector++) {
      var best = findSectorBest(sector);
      var me = !!(best && isViewerEntry(best));
      var card = makeEl("div", "lb-sector" + (me ? " lb-sector-me" : ""));
      card.appendChild(makeEl("span", "lb-sector-k", "S" + sector));
      card.appendChild(makeEl("span", "lb-sector-time", best ? formatTime(best.time_ms) : "—"));
      var driver = makeEl("span", "lb-sector-driver");
      if (best) {
        driver.appendChild(makeEl("span", "lb-sector-name", best.display_name));
        if (me) driver.appendChild(makeEl("span", "lb-you-badge", t("lbYou", "You")));
      } else {
        driver.textContent = "—";
      }
      card.appendChild(driver);
      grid.appendChild(card);
    }
    wrap.appendChild(grid);
    return wrap;
  }

  function buildTable() {
    var wrap = makeEl("div", "lb-tablewrap");
    var table = makeEl("table", "lb-table");
    table.appendChild(makeEl("caption", "lb-sr", t("lbCaption", "Global leaderboard — verified runs")));

    var thead = doc.createElement("thead");
    var headRow = doc.createElement("tr");
    var thRank = makeEl("th", "lb-col-rank", t("lbColRank", "Rank"));
    thRank.scope = "col";
    var thDriver = makeEl("th", "lb-col-driver", t("lbColDriver", "Driver"));
    thDriver.scope = "col";
    var thTime = makeEl("th", "lb-col-time", t("lbColTime", "Time"));
    thTime.scope = "col";
    headRow.appendChild(thRank);
    headRow.appendChild(thDriver);
    headRow.appendChild(thTime);
    thead.appendChild(headRow);
    table.appendChild(thead);

    var tbody = doc.createElement("tbody");
    for (var i = 0; i < state.results.length; i++) {
      var entry = state.results[i];
      var me = isViewerEntry(entry);
      var rank = entry.rank;
      var tr = makeEl("tr", "lb-row" + (me ? " lb-row-me" : ""));

      var rankClass = "lb-cell lb-cell-rank";
      if (rank >= 1 && rank <= 3) rankClass += " lb-rank-" + rank;
      var tdRank = makeEl("td", rankClass);
      tdRank.appendChild(makeEl("span", "lb-rank-num", "#" + rank));

      var tdName = makeEl("td", "lb-cell lb-cell-name" + (me ? " lb-cell-me" : ""));
      tdName.appendChild(makeEl("span", "lb-name", entry.display_name));
      if (me) tdName.appendChild(makeEl("span", "lb-you-badge", t("lbYou", "You")));

      var tdTime = makeEl("td", "lb-cell lb-cell-time", formatTime(entry.time_ms));

      tr.appendChild(tdRank);
      tr.appendChild(tdName);
      tr.appendChild(tdTime);
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    return wrap;
  }

  // ---------- focus management ----------

  function focusEl(node) {
    if (!node) return;
    try {
      node.focus({ preventScroll: true });
    } catch (e) {
      try { node.focus(); } catch (e2) {}
    }
  }

  function focusPanel() {
    if (ui && ui.panel) focusEl(ui.panel);
  }

  function ensureFocusInDialog() {
    if (!state.open || !ui) return;
    var active = doc.activeElement;
    if (active && ui.overlay.contains(active)) return;
    focusPanel();
  }

  function getFocusable() {
    if (!ui) return [];
    var nodes = ui.overlay.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), ' +
      'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    var out = [];
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (node.hidden) continue;
      if (node.closest && node.closest("[hidden]")) continue;
      out.push(node);
    }
    return out;
  }

  function handleTabKey(ev) {
    var items = getFocusable();
    if (!items.length) {
      if (ev.cancelable) ev.preventDefault();
      focusPanel();
      return;
    }
    var first = items[0];
    var last = items[items.length - 1];
    var active = doc.activeElement;
    var inside = !!(ui && ui.overlay.contains(active));
    if (ev.shiftKey) {
      if (!inside || active === first || active === ui.panel) {
        if (ev.cancelable) ev.preventDefault();
        focusEl(last);
      }
    } else if (!inside || active === last || active === ui.panel) {
      if (ev.cancelable) ev.preventDefault();
      focusEl(first);
    }
  }

  // ---------- sign-in handoff ----------

  function dispatchSignInEvent() {
    try {
      var evt = null;
      if (typeof global.CustomEvent === "function") {
        evt = new global.CustomEvent("neonlap:signin");
      } else if (doc.createEvent) {
        evt = doc.createEvent("CustomEvent");
        evt.initCustomEvent("neonlap:signin", false, false, null);
      }
      if (evt) global.dispatchEvent(evt);
    } catch (e) {}
  }

  function onSignInClick(ev) {
    if (ev) {
      if (ev.cancelable) ev.preventDefault();
      ev.stopPropagation();
    }
    var opts = state.opts || {};
    close();
    if (typeof opts.onSignIn === "function") {
      try { opts.onSignIn(); } catch (e) {}
    } else {
      dispatchSignInEvent();
    }
  }

  // ---------- active (open-only) event listeners ----------

  function addActive(target, type, fn, opts) {
    if (!target) return;
    target.addEventListener(type, fn, opts);
    activeListeners.push({ target: target, type: type, fn: fn, opts: opts });
  }

  function removeActiveListeners() {
    for (var i = 0; i < activeListeners.length; i++) {
      var l = activeListeners[i];
      try { l.target.removeEventListener(l.type, l.fn, l.opts); } catch (e) {}
    }
    activeListeners = [];
  }

  // Keep pointer/touch/mouse/click events inside the modal from reaching the
  // game's window-level input handlers (which would otherwise start a race).
  function onOverlayBlock(ev) {
    if (ui && ui.embedded) return;
    ev.stopPropagation();
  }

  function onOverlayContextMenu(ev) {
    ev.stopPropagation();
    if (ev.cancelable) ev.preventDefault();
  }

  function onOverlayKeyDown(ev) {
    if (ui && ui.embedded) return;
    var key = ev.key;
    if (key === "Escape" || key === "Esc" || ev.keyCode === 27) {
      if (ev.cancelable) ev.preventDefault();
      ev.stopPropagation();
      close();
      return;
    }
    if (key === "Tab" || ev.keyCode === 9) {
      handleTabKey(ev);
      ev.stopPropagation();
      return;
    }
    // Block game hotkeys (Space / ArrowDown / R ...) without breaking native
    // button activation with Enter/Space.
    ev.stopPropagation();
  }

  function onOverlayKeyUp(ev) {
    ev.stopPropagation();
  }

  // Fallbacks for the case where focus is outside the dialog while it is open.
  function onDocKeyDownCapture(ev) {
    if (ui && ui.embedded) return;
    if (ui && ui.overlay.contains(ev.target)) return; // overlay handler takes over
    var key = ev.key;
    if (key === "Escape" || key === "Esc" || ev.keyCode === 27) {
      if (ev.cancelable) ev.preventDefault();
      ev.stopPropagation();
      if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
      close();
      return;
    }
    if (key === "Tab" || ev.keyCode === 9) {
      handleTabKey(ev);
      ev.stopPropagation();
      if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
      return;
    }
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (/^F\d{1,2}$/.test(key || "")) return;
    if (ev.cancelable) ev.preventDefault();
    ev.stopPropagation();
    if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
  }

  function onDocKeyUpCapture(ev) {
    if (ui && ui.embedded) return;
    if (ui && ui.overlay.contains(ev.target)) return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    ev.stopPropagation();
  }

  function onDocPointerDownCapture(ev) {
    if (ui && ui.embedded) return;
    if (ui && ui.overlay.contains(ev.target)) return;
    ev.stopPropagation();
    if (ev.cancelable) ev.preventDefault();
  }

  function bindActiveListeners() {
    if (activeListeners.length || !ui) return;
    var overlay = ui.overlay;
    var blockTypes = [
      "pointerdown", "pointerup", "pointercancel", "pointermove",
      "mousedown", "mouseup", "click", "dblclick",
      "touchstart", "touchend", "touchmove", "touchcancel"
    ];
    for (var i = 0; i < blockTypes.length; i++) {
      addActive(overlay, blockTypes[i], onOverlayBlock, { passive: false });
    }
    addActive(overlay, "contextmenu", onOverlayContextMenu, { passive: false });
    addActive(overlay, "keydown", onOverlayKeyDown, false);
    addActive(overlay, "keyup", onOverlayKeyUp, false);

    addActive(doc, "keydown", onDocKeyDownCapture, true);
    addActive(doc, "keyup", onDocKeyUpCapture, true);
    addActive(doc, "pointerdown", onDocPointerDownCapture, { capture: true, passive: false });
  }

  // ---------- DOM construction (lazy, once) ----------

  function build() {
    var mount = doc.getElementById("leaderboardMount");
    var embedded = !!mount;
    var host = mount || doc.body || doc.documentElement;

    // Never leave a duplicate overlay behind (e.g. if a previous instance or
    // test injected #lb-overlay without our cached refs).
    var existing = doc.getElementById(OVERLAY_ID);
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

    var overlay = makeEl("div", embedded ? "lb-overlay lb-embedded" : "lb-overlay");
    overlay.id = OVERLAY_ID;
    if (!embedded) {
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.setAttribute("aria-labelledby", "lb-title");
      overlay.setAttribute("aria-describedby", "lb-note");
    } else {
      overlay.setAttribute("role", "region");
      overlay.setAttribute("aria-label", t("leaderboard", "Leaderboard"));
    }
    overlay.hidden = true;

    var panel = makeEl("div", "lb-panel");
    panel.id = "lb-panel";
    panel.setAttribute("tabindex", "-1");

    var head = makeEl("div", "lb-head");
    var heading = makeEl("div", "lb-heading");
    heading.appendChild(makeEl("div", "lb-kicker", "NEON LAP"));
    var title = makeEl("h2", "lb-title", t("leaderboard", "Leaderboard"));
    title.id = "lb-title";
    heading.appendChild(title);
    var dayEl = makeEl("div", "lb-day");
    dayEl.id = "lb-day";
    heading.appendChild(dayEl);
    var trackEl = makeEl("div", "lb-track");
    trackEl.id = "lb-track";
    trackEl.hidden = true;
    heading.appendChild(trackEl);

    var closeBtn = makeEl("button", "lb-iconbtn lb-close", "×");
    closeBtn.type = "button";
    closeBtn.id = "lb-close";
    closeBtn.setAttribute("aria-label", t("lbClose", "Close leaderboard"));
    closeBtn.title = t("lbClose", "Close leaderboard");
    if (embedded) { closeBtn.hidden = true; closeBtn.setAttribute("aria-hidden", "true"); closeBtn.tabIndex = -1; }
    closeBtn.addEventListener("click", function (ev) {
      if (ev) {
        if (ev.cancelable) ev.preventDefault();
        ev.stopPropagation();
      }
      close();
    });
    head.appendChild(heading);
    head.appendChild(closeBtn);

    var dayNav = makeEl("div", "lb-daynav");
    dayNav.setAttribute("role", "group");
    dayNav.setAttribute("aria-label", t("lbPickDay", "Choose day"));

    var prevBtn = makeEl("button", "lb-iconbtn lb-daystep lb-day-prev", "‹");
    prevBtn.type = "button";
    prevBtn.id = "lb-prev-day";
    prevBtn.setAttribute("aria-label", t("lbPrevDay", "Previous day"));
    prevBtn.title = t("lbPrevDay", "Previous day");
    prevBtn.addEventListener("click", function (ev) {
      if (ev) {
        if (ev.cancelable) ev.preventDefault();
        ev.stopPropagation();
      }
      onPrevDay();
    });

    var dayPick = makeEl("div", "lb-daypick");
    var dateInput = doc.createElement("input");
    dateInput.type = "date";
    dateInput.className = "lb-date";
    dateInput.id = "lb-date";
    dateInput.setAttribute("aria-label", t("lbPickDay", "Choose day"));
    dateInput.addEventListener("change", onDayInputChange);

    var todayBtn = makeEl("button", "lb-btn lb-today", t("lbTodayBtn", "Today"));
    todayBtn.type = "button";
    todayBtn.id = "lb-today";
    todayBtn.addEventListener("click", function (ev) {
      if (ev) {
        if (ev.cancelable) ev.preventDefault();
        ev.stopPropagation();
      }
      onTodayDay();
    });

    dayPick.appendChild(dateInput);
    dayPick.appendChild(todayBtn);

    var nextBtn = makeEl("button", "lb-iconbtn lb-daystep lb-day-next", "›");
    nextBtn.type = "button";
    nextBtn.id = "lb-next-day";
    nextBtn.setAttribute("aria-label", t("lbNextDay", "Next day"));
    nextBtn.title = t("lbNextDay", "Next day");
    nextBtn.addEventListener("click", function (ev) {
      if (ev) {
        if (ev.cancelable) ev.preventDefault();
        ev.stopPropagation();
      }
      onNextDay();
    });

    dayNav.appendChild(prevBtn);
    dayNav.appendChild(dayPick);
    dayNav.appendChild(nextBtn);

    var note = makeEl("p", "lb-note", t("lbNote", "Verified runs only · UTC day"));
    note.id = "lb-note";

    var banner = makeEl("div", "lb-banner");
    banner.id = "lb-banner";
    banner.hidden = true;

    var body = makeEl("div", "lb-body");
    body.id = "lb-body";
    body.setAttribute("aria-live", "polite");

    var foot = makeEl("div", "lb-foot");
    var footNote = makeEl("span", "lb-foot-note", t("lbFootNote", "Global board · top 100"));
    footNote.id = "lb-foot-note";
    var refreshBtn = makeEl("button", "lb-btn lb-refresh", t("lbRefresh", "Refresh"));
    refreshBtn.type = "button";
    refreshBtn.id = "lb-refresh";
    refreshBtn.setAttribute("aria-label", t("lbRefreshAria", "Refresh leaderboard"));
    refreshBtn.addEventListener("click", function (ev) {
      if (ev) {
        if (ev.cancelable) ev.preventDefault();
        ev.stopPropagation();
      }
      refresh();
    });
    foot.appendChild(footNote);
    foot.appendChild(refreshBtn);

    panel.appendChild(head);
    panel.appendChild(dayNav);
    panel.appendChild(note);
    panel.appendChild(banner);
    panel.appendChild(body);
    panel.appendChild(foot);
    overlay.appendChild(panel);

    if (!embedded) {
      overlay.addEventListener("click", function (ev) {
        if (ev.target === overlay) close();
      });
    }

    host.appendChild(overlay);

    ui = {
      overlay: overlay,
      panel: panel,
      dayEl: dayEl,
      trackEl: trackEl,
      dateInput: dateInput,
      prevBtn: prevBtn,
      nextBtn: nextBtn,
      todayBtn: todayBtn,
      banner: banner,
      body: body,
      footNote: footNote,
      refreshBtn: refreshBtn,
      closeBtn: closeBtn,
      embedded: embedded
    };
    return ui;
  }

  function ensureBuild() {
    var mount = doc.getElementById("leaderboardMount");
    var host = mount || doc.body || doc.documentElement;
    if (ui && ui.overlay && ui.overlay.parentNode === host) {
      ui.embedded = !!mount;
      return ui;
    }
    if (ui) {
      removeActiveListeners();
      state.open = false;
    }
    build();
    return ui;
  }

  // ---------- public API ----------

  function open(day, opts) {
    if (!doc) return Promise.resolve(false);
    ensureBuild();
    var wasOpen = state.open;

    if (!wasOpen) {
      var active = doc.activeElement;
      state.lastFocus = active && active !== doc.body ? active : null;
    }

    state.day = normalizeDay(day);
    state.opts = (opts && typeof opts === "object") ? opts : {};
    state.open = true;
    state.viewer = guestViewer();
    state.results = [];
    state.error = null;
    state.status = "loading";

    var mount = doc.getElementById("leaderboardMount");
    var host = mount || doc.body || doc.documentElement;
    if (ui.overlay.parentNode !== host) host.appendChild(ui.overlay);
    ui.overlay.hidden = false;
    if (ui.body) ui.body.scrollTop = 0;

    if (!wasOpen && !ui.embedded) bindActiveListeners();
    var request = load();
    if (!wasOpen && !ui.embedded) focusPanel();
    else if (!ui.embedded) ensureFocusInDialog();
    return request;
  }

  function close(opts) {
    var silent = !!(opts && opts.silent);
    var wasOpen = state.open;
    state.seq += 1; // invalidate in-flight responses
    state.open = false;
    state.status = "idle";
    state.error = null;
    state.results = [];
    state.sectorBests = [];
    removeActiveListeners();

    if (ui && ui.overlay) {
      if (!ui.embedded && doc.activeElement && ui.overlay.contains(doc.activeElement)) {
        try { doc.activeElement.blur(); } catch (e) {}
      }
      ui.overlay.hidden = true;
    }

    if (!wasOpen) {
      state.lastFocus = null;
      return;
    }

    var target = state.lastFocus;
    state.lastFocus = null;
    if (!silent && !ui.embedded && target && target !== doc.body && typeof target.focus === "function" && !target.disabled &&
        doc.documentElement && doc.documentElement.contains(target)) {
      focusEl(target);
    }
    if (!silent) {
      try { global.dispatchEvent(new CustomEvent("neonlap:leaderboard-closed")); } catch (e) {}
    }
  }

  function isOpen() {
    return !!state.open;
  }

  global.NeonLeaderboard = {
    open: open,
    close: close,
    refresh: refresh,
    isOpen: isOpen
  };
})(typeof window !== "undefined" ? window : this);
