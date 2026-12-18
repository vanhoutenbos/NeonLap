/*
 * Neon Lap — shared UTC track calendar.
 *
 * Pure JS (browser + Node/Worker). Single source of truth for mapping a UTC
 * date to a track id and for the rare-Friday visual variant. Used by web/game.js
 * and by the Worker so server re-simulation uses the exact same track as the
 * client. No dependencies, no DOM.
 */
(function (global) {
  "use strict";

  function parseDateStr(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
    return m ? { y: +m[1], mo: +m[2], d: +m[3] } : null;
  }

  function dateStrOf(dt) {
    return new Date(dt).toISOString().slice(0, 10);
  }

  function shiftDateStr(s, deltaDays) {
    var p = parseDateStr(s);
    if (!p) return s;
    return dateStrOf(new Date(Date.UTC(p.y, p.mo - 1, p.d) + deltaDays * 86400000));
  }

  function isFriday(s) {
    var p = parseDateStr(s);
    return !!p && new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay() === 5;
  }

  // Vrijdag (UTC) = wacky-track (roteert wekelijks), andere dagen = normale
  // tracks op epoch-dag modulo pool-grootte. PB's hangen aan de track-id.
  function trackIdForDate(s, library) {
    if (!library) return null;
    var p = parseDateStr(s);
    if (!p) return null;
    var ms = Date.UTC(p.y, p.mo - 1, p.d);
    var epochDay = Math.floor(ms / 86400000);

    if (isFriday(s) && library.wacky && library.wacky.length) {
      return library.wacky[Math.floor(epochDay / 7) % library.wacky.length];
    }

    var pool = library.normal || [];
    if (!pool.length) return null;
    return pool[((epochDay % pool.length) + pool.length) % pool.length];
  }

  function computeVariant(s, kind) {
    if (!isFriday(s)) return null;
    var p = parseDateStr(s);
    var ms = Date.UTC(p.y, p.mo - 1, p.d);
    var week = Math.floor(ms / 604800000);
    var v = week % 2 === 0 ? "mirror" : "night";
    if (v === "mirror" && kind === "wacky") v = "night";
    return v;
  }

  var api = {
    parseDateStr: parseDateStr,
    dateStrOf: dateStrOf,
    shiftDateStr: shiftDateStr,
    isFriday: isFriday,
    trackIdForDate: trackIdForDate,
    computeVariant: computeVariant
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.NeonTrackCalendar = api;
})(typeof window !== "undefined" ? window : globalThis);
