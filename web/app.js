/*
 * Neon Lap — routed app (web/app.js)
 * Handles navigation between all routes and bridges to game.js state.
 *
 * Routes (bottom nav + in-page links carry data-route attributes):
 *   /              — landing page
 *   /play          — track menu / daily challenge
 *   /play/race     — full-screen race view (canvas + HUD)
 *   /play/results  — results screen (PB comparison, sector splits, Flux)
 *   /play/leaderboard — global leaderboard modal (rendered by leaderboard.js)
 *   /play/garage   — car design / Flux balance
 *   /play/profile  — profile with stats
 *   /play/settings — language, sound, legal
 *   /play/practice — practice tracks
 */

(function () {
  "use strict";

  // Route → list of DOM selectors to show for that route.
  // Every known container is hidden first; only the active route's containers show.
  var PLAY_HOST = (location.hostname || "").toLowerCase() === "play.neonlap.app";

  function normalizePath(path) {
    if (!path) return "/";
    if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
    if (PLAY_HOST) {
      if (path === "/" || path === "/play") return "/play";
      if (path.indexOf("/play/") === 0) return path; // legacy /play/race
      // clean paths on play host: /race -> /play/race
      return "/play" + path;
    }
    return path;
  }

  function displayPath(route) {
    if (!PLAY_HOST) return route;
    if (route === "/play") return "/";
    if (route.indexOf("/play/") === 0) return route.slice("/play".length); // /play/race -> /race
    return route;
  }

  var ROUTE_SCREENS = {
    "/": ["#view-landing"],
    "/play": ["#screen-tracks", "#play-shell"],
    "/play/race": ["#race-view"],
    "/play/results": ["#screen-results", "#play-shell"],
    "/play/leaderboard": ["#screen-leaderboard", "#play-shell"],
    "/play/garage": ["#screen-garage", "#play-shell"],
    "/play/profile": ["#screen-profile", "#play-shell"],
    "/play/settings": ["#screen-settings", "#play-shell"],
    "/play/practice": ["#screen-practice", "#play-shell"]
  };

  // Collect all selectors that have a route
  var ALL_SELECTORS = [];
  var seen = {};
  for (var k in ROUTE_SCREENS) {
    ROUTE_SCREENS[k].forEach(function (sel) {
      if (!seen[sel]) { seen[sel] = true; ALL_SELECTORS.push(sel); }
    });
  }

  function $(sel) { return document.querySelector(sel); }

  function tr(key, params) {
    if (window.NeonI18n && typeof window.NeonI18n.t === "function") return window.NeonI18n.t(key, params);
    return key;
  }

  function show(sel) {
    var el = $(sel);
    if (el) el.hidden = false;
  }

  function hide(sel) {
    var el = $(sel);
    if (el) el.hidden = true;
  }

  // Determine the current route from the URL (exact or prefix match).
  function currentRoute() {
    var path = normalizePath(location.pathname || "/");
    var best = "/";
    var keys = Object.keys(ROUTE_SCREENS);
    for (var i = 0; i < keys.length; i++) {
      var route = keys[i];
      if (path === route || path.indexOf(route + "/") === 0) {
        if (route.length > best.length) best = route;
      }
    }
    return best;
  }

  function routeChanged() {
    var route = currentRoute();
    // Hide all routed containers
    ALL_SELECTORS.forEach(function (sel) { hide(sel); });
    // Show the active ones
    (ROUTE_SCREENS[route] || []).forEach(function (sel) { show(sel); });
    try { window.dispatchEvent(new CustomEvent("neonlap:route", { detail: { route: route } })); } catch (e) {}
    // Verified global rank for the daily track / results screen.
    if (route === "/play") refreshDailyPosition();
    if (route === "/play/results") refreshResultsPosition(positionState.lastFinishDay || todayUtcStr());

    // Leaderboard is an in-screen view.
    if (route === "/play/leaderboard") {
      if (window.NeonLeaderboard && typeof window.NeonLeaderboard.open === "function") {
        window.NeonLeaderboard.open();
      }
    } else {
      if (window.NeonLeaderboard && typeof window.NeonLeaderboard.close === "function" && window.NeonLeaderboard.isOpen && window.NeonLeaderboard.isOpen()) {
        window.NeonLeaderboard.close({ silent: true });
      }
    }

    // Entering race route: ensure a run is ready.
    if (route === "/play/race") {
      var g = window.NeonGame || window.__neonlap;
      if (g && g.state) {
        var s = g.state();
        if (s && s.mode !== "racing" && !s.paused) {
          if (g.restart) g.restart();
        }
      }
    }

    // Update nav active state
    var navItems = document.querySelectorAll("#playNav .nav-item");
    for (var i = 0; i < navItems.length; i++) {
      var navRoute = navItems[i].getAttribute("data-route");
      var isActive = (navRoute === route);
      // Tracks tab is also active for practice (sub-view of tracks)
      if (!isActive && navRoute === "/play" && route === "/play/practice") isActive = true;
      navItems[i].classList.toggle("active", isActive);
    }
  }

  function navigate(to) {
    var route = normalizePath(to);
    // On the marketing host, play routes live on play.neonlap.app — use a real
    // navigation so we don't end up stuck on neonlap.app/play when redirects fail.
    var host = (location.hostname || "").toLowerCase();
    if ((host === "neonlap.app" || host === "www.neonlap.app") && route.indexOf("/play") === 0) {
      location.href = "https://play.neonlap.app" + displayPath(route) + (location.search || "");
      return;
    }
    // Preserve local dev overrides such as ?api=prod / ?dev=1 across SPA navigation.
    var url = displayPath(route) + (location.search || "");
    if (history.pushState) {
      history.pushState(null, null, url);
    } else {
      location.hash = url;
    }
    routeChanged();
  }

  // ── event handling from game.js ────────────────────────────────────────

  // ---------- global position (verified leaderboard rank) ----------
  function todayUtcStr() {
    try { return new Date().toISOString().slice(0, 10); } catch (e) { return ""; }
  }

  var positionState = { dailySeq: 0, resultsSeq: 0, meToken: null, meId: null, mePromise: null, lastFinishDay: null };

  function getViewerId(api) {
    var token = null;
    try { token = api.getSession ? api.getSession() : null; } catch (e) { token = null; }
    if (!token) {
      positionState.meToken = null;
      positionState.meId = null;
      positionState.mePromise = null;
      return Promise.resolve(null);
    }
    if (positionState.meToken === token) {
      if (positionState.meId != null) return Promise.resolve(positionState.meId);
      if (positionState.mePromise) return positionState.mePromise;
    } else {
      positionState.meToken = token;
      positionState.meId = null;
      positionState.mePromise = null;
    }
    if (typeof api.me !== "function") return Promise.resolve(null);
    var pending = Promise.resolve().then(function () { return api.me(); }).then(function (user) {
      var id = null;
      if (user && user.id != null) id = user.id;
      else if (user && user.user_id != null) id = user.user_id;
      if (positionState.meToken === token) {
        positionState.meId = id;
        positionState.mePromise = null;
      }
      return id;
    }, function () {
      if (positionState.meToken === token) {
        positionState.meId = null;
        positionState.mePromise = null;
      }
      return null;
    });
    positionState.mePromise = pending;
    return pending;
  }

  function fetchViewerRank(day) {
    var api = window.NeonApi;
    var token = null;
    try { token = api && api.getSession ? api.getSession() : null; } catch (e) { token = null; }
    if (!api || !token || typeof api.getLeaderboard !== "function") return Promise.resolve(null);
    if (typeof api.me !== "function") return Promise.resolve(null);
    return getViewerId(api).then(function (userId) {
      if (userId == null) return null;
      return Promise.resolve(api.getLeaderboard(day, "global")).then(function (data) {
        var list = data && Array.isArray(data.results) ? data.results : [];
        for (var i = 0; i < list.length; i++) {
          var r = list[i];
          if (r && r.user_id != null && String(r.user_id) === String(userId)) {
            var rk = Number(r.rank != null ? r.rank : i + 1);
            return (isFinite(rk) && rk > 0) ? Math.floor(rk) : null;
          }
        }
        return null;
      });
    }).catch(function () { return null; });
  }

  function applyRank(el, rank) {
    if (el) el.textContent = rank != null ? "#" + rank : "\u2014";
  }

  function refreshDailyPosition() {
    var el = $("#dailyPosition");
    if (!el) return;
    var seq = ++positionState.dailySeq;
    fetchViewerRank(todayUtcStr()).then(function (rank) {
      if (seq !== positionState.dailySeq) return;
      applyRank(el, rank);
    });
  }

  function refreshResultsPosition(day) {
    var el = $("#resultsPosition");
    if (!el) return;
    var seq = ++positionState.resultsSeq;
    fetchViewerRank(day || todayUtcStr()).then(function (rank) {
      if (seq !== positionState.resultsSeq) return;
      applyRank(el, rank);
    });
  }

  // Ads: config + rules + consent + provider are wired in ads-gate.js.
  var adsGate = (window.NeonAdsGate && window.NeonAdsConfig)
    ? window.NeonAdsGate.createGate()
    : null;
  var lastAdRunSeq = null;

  // Leaving the results screen is the only ad moment. Never during a run,
  // countdown, or on the PB/reward screen itself.
  function leaveResults(action) {
    if (!adsGate || typeof action !== "function") { if (action) action(); return; }
    var ran = false;
    function run() { if (ran) return; ran = true; action(); }
    adsGate.maybeShowInterstitial({
      name: "results-exit",
      kind: "daily",
      onDone: run
    }).then(run, run);
  }

  // Listen for race-finished events from game.js to populate the results screen
  window.addEventListener("neonlap:race-finished", function (ev) {
    if (!ev.detail) return;
    var d = ev.detail;
    // Count each run once: renderFinishText can re-dispatch (e.g. language switch).
    if (adsGate && d.kind === "daily" && d.runSeq !== lastAdRunSeq) {
      lastAdRunSeq = d.runSeq;
      adsGate.recordRaceCompleted({ kind: "daily" });
    }
    var rt = $("#resultsTime");
    if (rt) rt.textContent = d.timeText || (d.timeSec !== undefined ? fmtTime(d.timeSec) : "0:00.00");
    var rd = $("#resultsDelta");
    if (rd) {
      var dCls = "result-delta";
      if (d.delta == null) {
        rd.textContent = tr("resultsFirstRun");
      } else if (d.delta < -0.005) {
        dCls += " good";
        rd.textContent = tr("newPB", { delta: fmtDelta(d.delta) + "s" });
      } else if (Math.abs(d.delta) < 0.005) {
        dCls += " onpace";
        rd.textContent = tr("vsPB", { delta: "0.00s" });
      } else {
        dCls += " bad";
        rd.textContent = tr("vsPB", { delta: fmtDelta(d.delta) + "s" });
      }
      rd.className = dCls;
    }
    var rg = $("#resultsGrade");
    if (rg) rg.textContent = d.grade || "";
    var rpb = $("#resultsPb");
    if (rpb) {
      var pb = d.isPB ? d.timeSec : d.bestTimeSec;
      rpb.textContent = pb != null ? fmtTime(pb) : "—";
    }
    var rp = $("#resultsPosition");
    if (rp) rp.textContent = "—";
    positionState.lastFinishDay = d.day || todayUtcStr();
    refreshResultsPosition(positionState.lastFinishDay);
    var rs = $("#resultsSectors");
    if (rs) {
      rs.innerHTML = "";
      var sectors = d.sectorParts || [];
      if (!sectors.length && Array.isArray(d.sectors)) {
        sectors = d.sectors.map(function (s, i) {
          return s == null ? null : { sector: i + 1, delta: fmtDelta(s) };
        }).filter(Boolean);
      }
      if (sectors.length) {
        sectors.forEach(function (s) {
          var row = document.createElement("div");
          row.className = "sector-row";
          var label = document.createElement("span");
          label.className = "sector-name";
          label.textContent = "S" + s.sector;
          var val = document.createElement("span");
          val.className = "sector-val num " + (s.delta && String(s.delta).indexOf("-") === 0 ? "faster" : (s.delta && String(s.delta).indexOf("+") === 0 ? "slower" : ""));
          val.textContent = s.delta || s.timeText || "—";
          row.appendChild(label);
          row.appendChild(val);
          rs.appendChild(row);
        });
      } else {
        rs.textContent = "—";
      }
    }
    var rfx = $("#resultsFlux");
    if (rfx) rfx.textContent = "+" + (d.fluxEarned || 0);
    var rfb = $("#resultsFluxBreakdown");
    if (rfb) rfb.textContent = d.statsText || "";
    var rsst = $("#resultsStatus");
    if (rsst) rsst.textContent = d.submitStatus || "";
    var trackEl = $("#resultsTrack");
    if (trackEl) trackEl.textContent = d.trackId ? String(d.trackId).toUpperCase() : "—";
  });

  // Refresh verified rank after a run upload resolves or the session changes.
  window.addEventListener("neonlap:submit", function (ev) {
    var d = ev && ev.detail ? ev.detail : {};
    var day = d.day || positionState.lastFinishDay || todayUtcStr();
    refreshResultsPosition(day);
    refreshDailyPosition();
  });
  window.addEventListener("neonlap:session-changed", function () {
    refreshDailyPosition();
    if (currentRoute() === "/play/results") {
      refreshResultsPosition(positionState.lastFinishDay || todayUtcStr());
    }
  });
  window.addEventListener("online", function () {
    refreshDailyPosition();
    if (currentRoute() === "/play/results") {
      refreshResultsPosition(positionState.lastFinishDay || todayUtcStr());
    }
  });

  // Closing the leaderboard screen from its own close/Escape should return to tracks.
  window.addEventListener("neonlap:leaderboard-closed", function () {
    if (currentRoute() === "/play/leaderboard") navigate("/play");
  });

  // Listen for neonlap:leaderboard event from game.js / other modules
  window.addEventListener("neonlap:leaderboard", function (ev) {
    var d = ev && ev.detail ? ev.detail : {};
    var action = d.action || (d.day ? "open" : "toggle");
    if (!window.NeonLeaderboard) return;
    if (action === "close") {
      if (window.NeonLeaderboard.isOpen && window.NeonLeaderboard.isOpen()) window.NeonLeaderboard.close();
      return;
    }
    if (action === "toggle") {
      if (window.NeonLeaderboard.isOpen && window.NeonLeaderboard.isOpen()) { window.NeonLeaderboard.close(); return; }
    }
    window.NeonLeaderboard.open(d.day || undefined, d.opts || undefined);
  });

  // Track state -> daily card / HUD labels
  window.addEventListener("neonlap:trackstate", function (ev) {
    var d = ev && ev.detail ? ev.detail : null;
    if (!d) return;
    var title = $("#dailyTrackTitle");
    if (title) title.textContent = d.trackId ? String(d.trackId).toUpperCase() : "—";
    var theme = $("#dailyTheme");
    if (theme) theme.textContent = d.feel ? String(d.feel) : "—";
    var dist = $("#dailyDistance");
    if (dist) dist.textContent = d.lengthKm ? d.lengthKm.toFixed(1) + " km" : "—";
    var pb = $("#dailyPb");
    if (pb) pb.textContent = d.bestMs ? fmtTime(d.bestMs / 1000) : "—";
    refreshDailyPosition();
    var raceLabel = $("#raceTrackLabel #dayLabel");
    if (raceLabel && d.trackId) raceLabel.textContent = String(d.trackId).toUpperCase();
  });

  // ── wire anchors with data-route to use the router ─────────────────────

  function init() {
    // Play-shell logo: always go to the marketing landing page.
    // On play.neonlap.app that is the apex host; locally it is the "/" route.
    var playBrand = $("#playBrand");
    if (playBrand) {
      if (PLAY_HOST) {
        playBrand.setAttribute("href", "https://neonlap.app/");
      } else {
        playBrand.setAttribute("href", "/");
        playBrand.addEventListener("click", function (ev) {
          ev.preventDefault();
          navigate("/");
        });
      }
    }

    var backBtns = document.querySelectorAll("[data-back]");
    for (var b = 0; b < backBtns.length; b++) {
      backBtns[b].addEventListener("click", function (ev) {
        ev.preventDefault();
        navigate("/play");
      });
    }

    var links = document.querySelectorAll("[data-route]");
    for (var i = 0; i < links.length; i++) {
      (function (a) {
        a.addEventListener("click", function (ev) {
          var route = a.getAttribute("data-route");
          if (!route) return;
          ev.preventDefault();
          navigate(route);
        });
      })(links[i]);
    }

    var game = function () { return window.NeonGame || window.__neonlap || null; };

    // Ghost selector (track screen segmented control): pb / last / off
    var ghostOpts = document.querySelectorAll(".ghost-opt");
    ghostOpts.forEach(function (b) {
      b.addEventListener("click", function () {
        var src = b.getAttribute("data-source");
        var g = game();
        if (!g || !src) return;
        g.setGhostSource(src);
        // Just select the ghost type; the user presses GO TO TRACK to start.
      });
    });

    // Results screen actions
    var again = $("#resultsAgainBtn");
    if (again) again.addEventListener("click", function () {
      leaveResults(function () {
        var g = game(); if (g && g.restart) g.restart();
        navigate("/play/race");
      });
    });
    var ghostBtn = $("#resultsGhostBtn");
    if (ghostBtn) ghostBtn.addEventListener("click", function () {
      leaveResults(function () {
        var g = game();
        if (g && g.setGhostSource) g.setGhostSource("pb");
        if (g && g.restart) g.restart();
        navigate("/play/race");
      });
    });
    var shareBtn = $("#resultsShareBtn");
    if (shareBtn) shareBtn.addEventListener("click", function () {
      var g = game();
      if (g && g.share) g.share();
      else document.dispatchEvent(new CustomEvent("neonlap:share"));
    });
    var menuBtn = $("#resultsMenuBtn");
    if (menuBtn) menuBtn.addEventListener("click", function () {
      leaveResults(function () { navigate("/play"); });
    });

    var goToTrack = $("#goToTrackBtn");
    if (goToTrack) goToTrack.addEventListener("click", function () {
      navigate("/play/race");
      var g = game();
      if (g && g.restart) g.restart();
    });

    // Pause overlay actions (bridge to game.js)
    var pauseResume = $("#pauseResumeBtn");
    if (pauseResume) pauseResume.addEventListener("click", function () {
      var g = game(); if (g && g.resume) g.resume();
    });
    var pauseRestart = $("#pauseRestartBtn");
    if (pauseRestart) pauseRestart.addEventListener("click", function () {
      var g = game();
      if (g && g.restart) g.restart();
      navigate("/play/race");
    });
    var pauseExit = $("#pauseExitBtn");
    if (pauseExit) pauseExit.addEventListener("click", function () {
      var g = game(); if (g && g.resume) g.resume();
      navigate("/play");
    });
    var pauseSettings = $("#pauseSettingsBtn");
    if (pauseSettings) pauseSettings.addEventListener("click", function () {
      var panel = $("#pauseSettingsPanel");
      var other = $("#raceDetailsPanel");
      if (panel) panel.classList.toggle("hidden");
      if (other) other.classList.add("hidden");
    });
    var pauseDetails = $("#pauseDetailsBtn");
    if (pauseDetails) pauseDetails.addEventListener("click", function () {
      var panel = $("#raceDetailsPanel");
      var other = $("#pauseSettingsPanel");
      if (panel) panel.classList.toggle("hidden");
      if (other) other.classList.add("hidden");
    });

    var cookiePrefs = $("#cookiePrefsBtn");
    if (cookiePrefs) cookiePrefs.addEventListener("click", function () {
      if (adsGate) adsGate.openPreferences();
    });
  }

  // Landing page special: the small "Play" button navigates to /play
  function initLanding() {
    var playBtn = document.querySelector('a.btn.primary.small[data-route="/play"]');
    if (playBtn) {
      playBtn.addEventListener("click", function (ev) {
        ev.preventDefault();
        navigate("/play");
      });
    }
  }

  // Format helpers (mirrored from game.js)
  function fmtTime(sec) {
    if (sec == null || !isFinite(sec)) return "--:--.--";
    var m = Math.floor(sec / 60), s = Math.floor(sec % 60), cs = Math.floor((sec - Math.floor(sec)) * 100);
    return m + ":" + (s < 10 ? "0" : "") + s + "." + (cs < 10 ? "0" : "") + cs;
  }
  function fmtDelta(sec) {
    if (Math.abs(sec) < 0.005) return "0.00";
    var sign = sec < 0 ? "-" : "+";
    return sign + Math.abs(sec).toFixed(2);
  }

  window.addEventListener("popstate", routeChanged);
  window.addEventListener("hashchange", routeChanged);

  // Map unicode small-caps (ᴅᴀ... style names) to plain ASCII so
  // "ᴅᴀᴋᴘᴀᴧ" matches "dakpan".
  var OWNER_NAME_CHARS = {
    "\u1D00": "a", "\u0299": "b", "\u1D04": "c", "\u1D05": "d", "\u1D07": "e",
    "\uA730": "f", "\u0262": "g", "\u029C": "h", "\u026A": "i", "\u1D0A": "j",
    "\u1D0B": "k", "\u029F": "l", "\u1D0D": "m", "\u0274": "n", "\u1D0F": "o",
    "\u1D18": "p", "\u0280": "r", "\uA731": "s", "\u1D1B": "t", "\u1D1C": "u",
    "\u1D20": "v", "\u1D21": "w", "\u028F": "y", "\u1D22": "z"
  };
  function normalizeOwnerName(name) {
    if (!name) return "";
    var s = String(name).toLowerCase(), out = "";
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      out += OWNER_NAME_CHARS[ch] || ch;
    }
    return out.replace(/[^a-z0-9 ]/g, "").trim();
  }
  function devDriveStylesAllowedByName(name) {
    var n = normalizeOwnerName(name);
    if (!n) return false;
    // Owner convenience allowlist; can be expanded with account IDs later.
    return n === "jvh" || n === "jean-paul" || n === "jean paul" || n === "vanhoutenbos" || n === "dakpan";
  }
  function devDriveStylesEnabled() {
    try {
      if (localStorage.getItem("neonlap_dev_drive_styles") === "1") return true;
      var p = new URLSearchParams(window.location.search || "");
      if (p.get("devstyles") === "1" || p.get("dev") === "1") return true;
    } catch (e) {}
    try {
      var api = window.NeonApi;
      if (api && api.getCachedName && devDriveStylesAllowedByName(api.getCachedName())) return true;
    } catch (e) {}
    return false;
  }
  function syncDevDriveStylesUi() {
    var row = document.getElementById("devDriveStyleRow");
    var enabled = devDriveStylesEnabled();
    if (row) row.hidden = !enabled;
    var sel = document.getElementById("driveStyleSelect");
    if (sel) {
      var g = window.NeonGame;
      if (g && g.getDriveStyle) sel.value = g.getDriveStyle();
      if (!sel._boundDriveStyle) {
        sel._boundDriveStyle = true;
        sel.addEventListener("change", function () {
          var gg = window.NeonGame;
          if (gg && gg.setDriveStyle) gg.setDriveStyle(sel.value);
          var note = document.getElementById("driveStyleNote");
          if (note && gg && gg.isExperimentalDriveStyle) note.hidden = !gg.isExperimentalDriveStyle();
        });
      }
    }
    var note = document.getElementById("driveStyleNote");
    var g2 = window.NeonGame;
    if (note && g2 && g2.isExperimentalDriveStyle) note.hidden = !(enabled && g2.isExperimentalDriveStyle());
  }
  window.addEventListener("neonlap:session-changed", syncDevDriveStylesUi);

  window.NeonNav = {
    navigate: navigate,
    currentRoute: currentRoute
  };
  window.NeonApp = window.NeonApp || {};
  window.NeonApp.devDriveStylesEnabled = devDriveStylesEnabled;
  window.NeonApp.syncDevDriveStylesUi = syncDevDriveStylesUi;

  routeChanged();
  // Clean up stale service-worker registrations and PWA cache entries so that a
  // cache-busting ?cb= request re-serves the fresh web assets.
  (function cleanupStalePwaCache() {
    try {
      var params = new URLSearchParams(location.search || "");
      if (!params.has("cb") && !params.has("dev")) return;
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.getRegistrations().then(function (regs) {
          regs.forEach(function (r) { r.unregister(); });
        }).catch(function () {});
      }
      if (window.caches && caches.keys) {
        caches.keys().then(function (keys) {
          return Promise.all(keys.map(function (k) { return caches.delete(k); }));
        }).catch(function () {});
      }
    } catch (e) {}
  })();
  init();
  initLanding();
  syncDevDriveStylesUi();
})();
