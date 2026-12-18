/*
 * Neon Lap — clip recorder (browser + Node, same pattern as ghost-link.js).
 * Records a canvas (#cv) via captureStream() + MediaRecorder -> WebM/mp4 Blob.
 * API: supported([canvas]) -> bool; start(canvas) -> bool;
 *      stop() -> Promise<Blob|null> (never rejects); discard() -> Promise<null>
 * In Node (no DOM): supported() === false, stop() resolves null.
 */
(function (global) {
  "use strict";
  var MIME_TYPES = ["video/webm;codecs=vp9", "video/webm", "video/mp4", ""];
  var rec = null, stream = null, chunks = [], mimeType = "";
  var stopPromise = null, resolveStop = null, dropping = false;
  function recorderCtor() {
    try { return global.MediaRecorder ||
      (typeof MediaRecorder !== "undefined" ? MediaRecorder : undefined); }
    catch (e) { return undefined; }
  }
  function supported(canvas) {
    try {
      if (typeof recorderCtor() !== "function") return false;
      if (canvas) return typeof canvas.captureStream === "function";
      var probed = false;
      try { if (typeof HTMLCanvasElement !== "undefined" && HTMLCanvasElement) { probed = true; if (HTMLCanvasElement.prototype && typeof HTMLCanvasElement.prototype.captureStream === "function") return true; } } catch (e) {}
      try { if (typeof document !== "undefined" && document && typeof document.createElement === "function") { probed = true; var c = document.createElement("canvas"); if (c && typeof c.captureStream === "function") return true; } } catch (e) {}
      return !probed; // no way to probe a canvas: MediaRecorder decides
    } catch (e) { return false; }
  }
  function stopTracks(s) {
    try {
      if (!s || typeof s.getTracks !== "function") return;
      var tracks = s.getTracks() || [], i;
      for (i = 0; i < tracks.length; i++) if (tracks[i] && typeof tracks[i].stop === "function") tracks[i].stop();
    } catch (e) {}
  }
  function clearState() {
    var s = stream;
    rec = null; stream = null; chunks = []; mimeType = "";
    stopPromise = null; resolveStop = null; dropping = false;
    stopTracks(s);
  }
  function finish(current) {
    var B, blob = null, type = mimeType || "video/webm", wasDropping = dropping;
    var resolve = resolveStop, data = chunks;
    if (rec !== current) return;
    if (!wasDropping) try { B = global.Blob || (typeof Blob !== "undefined" ? Blob : undefined); if (typeof B === "function") blob = new B(data, { type: type }); } catch (e) { blob = null; }
    clearState();
    if (resolve) try { resolve(blob); } catch (e) {}
  }
  function stopPrevious() {
    if (!rec) { chunks = []; dropping = false; return; }
    var old = rec, resolve = resolveStop, names = ["onstop", "ondataavailable", "onerror"], i;
    try { for (i = 0; i < names.length; i++) old[names[i]] = null; } catch (e) {}
    clearState();
    try { if (typeof old.stop === "function" && old.state !== "inactive") old.stop(); } catch (e) {}
    if (resolve) try { resolve(null); } catch (e) {}
  }
  function pickMime(MR) {
    for (var i = 0; i < MIME_TYPES.length; i++) {
      var m = MIME_TYPES[i];
      if (!m) return "";
      try { if (typeof MR.isTypeSupported === "function" && MR.isTypeSupported(m)) return m; } catch (e) {}
    }
    return "";
  }
  function start(canvas) {
    try {
      var MR = recorderCtor();
      if (typeof MR !== "function" || !canvas || typeof canvas.captureStream !== "function") return false;
      stopPrevious();
      var chosen = pickMime(MR);
      stream = canvas.captureStream(30);
      if (!stream) throw new Error("no stream");
      rec = new MR(stream, chosen ? { mimeType: chosen } : {});
      var current = rec;
      mimeType = current.mimeType || chosen || "";
      current.ondataavailable = function (e) { if (rec === current && e && e.data) chunks.push(e.data); };
      current.onstop = function () { finish(current); };
      try { current.onerror = function () { if (rec !== current) return; var r = resolveStop; clearState(); if (r) try { r(null); } catch (e) {} }; } catch (e) {}
      current.start(200);
      if (current.state === "inactive") { if (rec === current) clearState(); return false; }
      return true;
    } catch (e) {
      try { if (rec) stopPrevious(); else clearState(); } catch (err) {}
      return false;
    }
  }
  function stop() {
    var current, promise;
    try {
      if (!rec) return Promise.resolve(null);
      if (stopPromise) return stopPromise;
      current = rec;
      promise = new Promise(function (resolve) { resolveStop = resolve; });
      stopPromise = promise;
      try { if (typeof current.stop !== "function") throw new Error("no stop"); current.stop(); } catch (e) { finish(current); }
      return promise;
    } catch (e) { try { return Promise.resolve(null); } catch (err) { return null; } }
  }
  function discard() {
    try {
      dropping = true;
      if (!rec) { chunks = []; dropping = false; return Promise.resolve(null); }
      return stop(); // resolves null because dropping is set
    } catch (e) { try { return Promise.resolve(null); } catch (err) { return null; } }
  }
  var api = { supported: supported, start: start, stop: stop, discard: discard };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.NeonClip = api;
})(typeof window !== "undefined" ? window : globalThis);
