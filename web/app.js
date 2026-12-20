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
    "/play/leaderboard": ["#screen-tracks", "#play-shell"],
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

    // Leaderboard is a modal managed by leaderboard.js (creates its own #lb-overlay)
    if (route === "/play/leaderboard") {
      if (window.NeonLeaderboard && typeof window.NeonLeaderboard.open === "function") {
        // Open for today's track context; game.js will refresh with actual day via event if needed.
        window.NeonLeaderboard.open();
      }
    } else {
      if (window.NeonLeaderboard && typeof window.NeonLeaderboard.close === "function" && window.NeonLeaderboard.isOpen && window.NeonLeaderboard.isOpen()) {
        window.NeonLeaderboard.close();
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

  // Listen for race-finished events from game.js to populate the results screen
  window.addEventListener("neonlap:race-finished", function (ev) {
    if (!ev.detail) return;
    var d = ev.detail;
    var rt = $("#resultsTime");
    if (rt) rt.textContent = d.timeText || (d.timeSec !== undefined ? fmtTime(d.timeSec) : "0:00.00");
    var rd = $("#resultsDelta");
    if (rd) {
      if (d.delta == null) {
        rd.textContent = tr("resultsFirstRun");
      } else if (d.delta < -0.005) {
        rd.textContent = tr("newPB", { delta: fmtDelta(d.delta) + "s" });
      } else if (Math.abs(d.delta) < 0.005) {
        rd.textContent = tr("vsPB", { delta: "0.00s" });
      } else {
        rd.textContent = tr("vsPB", { delta: fmtDelta(d.delta) + "s" });
      }
    }
    var rg = $("#resultsGrade");
    if (rg) rg.textContent = d.grade || "";
    var rpb = $("#resultsPb");
    if (rpb) {
      var pb = d.isPB ? d.timeSec : d.bestTimeSec;
      rpb.textContent = pb != null ? fmtTime(pb) : "—";
    }
    var rp = $("#resultsPosition");
    if (rp && !rp.textContent) rp.textContent = "—";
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
          val.textContent = s.delta || "—";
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

  // Closing the leaderboard modal from its own buttons/Escape should leave the
  // /play/leaderboard route so the Tracks hub and bottom nav stay in sync.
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
    var pos = $("#dailyPosition");
    if (pos && pos.textContent === "—") pos.textContent = "—";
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

    // Results screen actions
    var again = $("#resultsAgainBtn");
    if (again) again.addEventListener("click", function () {
      var g = game(); if (g && g.restart) g.restart();
      navigate("/play/race");
    });
    var ghostBtn = $("#resultsGhostBtn");
    if (ghostBtn) ghostBtn.addEventListener("click", function () {
      var g = game();
      if (g && g.setGhostSource) g.setGhostSource("pb");
      if (g && g.restart) g.restart();
      navigate("/play/race");
    });
    var shareBtn = $("#resultsShareBtn");
    if (shareBtn) shareBtn.addEventListener("click", function () {
      var g = game();
      if (g && g.share) g.share();
      else document.dispatchEvent(new CustomEvent("neonlap:share"));
    });
    var menuBtn = $("#resultsMenuBtn");
    if (menuBtn) menuBtn.addEventListener("click", function () { navigate("/play"); });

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
  }

  // Landing page special: the small "Play" button navigates to /play
  function initLanding() {
    var playBtn = document.querySelector('a.btn.primary.small[href="/play"]');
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

  window.NeonNav = {
    navigate: navigate,
    currentRoute: currentRoute
  };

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
})();
