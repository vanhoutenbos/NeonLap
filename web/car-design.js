/*
 * Neon Lap — car-design codec (pure JS: browser + Node, same pattern as ghost-link.js).
 *
 * A design is {id,name,color,glow,shape,by}; shape is [[x,y],...] (x forward,
 * y lateral). Every shape is normalized into the SAME bounding box (max 11.6 x 7.4,
 * centered on (0,0)) so all cars keep identical physics/collisions — cosmetic only.
 *
 * Code format: "car1." + base64url(JSON {v:1,id,name,color,glow,shape,by}), no padding.
 */
(function (global) {
  "use strict";

  var VERSION = 1, MAX_W = 11.6, MAX_H = 7.4, PREFIX = "car1.";

  function round2(v) { var r = Math.round(v * 100) / 100; return r === 0 ? 0 : r; }

  // points -> normalized [[x,y],...] or null. Never mutates the input.
  function normalize(points) {
    if (!Array.isArray(points) || points.length < 3 || points.length > 20) return null;
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, i, x, y;
    for (i = 0; i < points.length; i++) {
      var p = points[i];
      if (!Array.isArray(p) || p.length !== 2) return null;
      x = p[0]; y = p[1];
      if (typeof x !== "number" || typeof y !== "number" || !isFinite(x) || !isFinite(y)) return null;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    var w = maxX - minX, h = maxY - minY;
    if (!isFinite(w) || !isFinite(h) || w < 0.5 || h < 0.5) return null;
    var scale = Math.min(MAX_W / w, MAX_H / h);
    var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, out = new Array(points.length);
    for (i = 0; i < points.length; i++)
      out[i] = [round2((points[i][0] - cx) * scale), round2((points[i][1] - cy) * scale)];
    return out;
  }

  // Sanitizers (shared by encode and decode).
  function sanitizeId(id) {
    if (typeof id === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(id)) return id;
    return "custom-" + Math.random().toString(36).slice(2, 8);
  }
  function sanitizeText(v, max, fallback) {
    var s = (v == null ? "" : String(v)).replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, max);
    return s || fallback;
  }
  function sanitizeColor(v, fallback) {
    return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback;
  }
  function sanitizeDesign(d, shape) {
    return {
      id: sanitizeId(d.id),
      name: sanitizeText(d.name, 16, "Custom"),
      color: sanitizeColor(d.color, "#f5f7ff"),
      glow: sanitizeColor(d.glow, "#00ffcc"),
      shape: shape,
      by: sanitizeText(d.by, 24, "")
    };
  }

  // UTF-8 helpers: TextEncoder/TextDecoder when available, %-encoding fallback.
  function utf8Encode(str) {
    if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(str);
    var bin = encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, function (m, h) {
      return String.fromCharCode(parseInt(h, 16));
    });
    var bytes = new Uint8Array(bin.length), i;
    for (i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  function utf8Decode(bytes) {
    if (typeof TextDecoder !== "undefined") return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    var bin = "", i;
    for (i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return decodeURIComponent(escape(bin)); // fallback only; escape is deprecated
  }

  // base64url (no padding) via btoa/atob if available, else Node Buffer.
  function bytesToBase64Url(bytes) {
    var s, bin, i;
    if (typeof btoa === "function") {
      bin = "";
      for (i = 0; i < bytes.length; i += 8192)
        bin += String.fromCharCode.apply(null, bytes.slice(i, i + 8192));
      s = btoa(bin);
    } else if (typeof Buffer !== "undefined") {
      s = Buffer.from(bytes).toString("base64");
    } else return null;
    return s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function base64UrlToBytes(str) {
    var s = str.replace(/-/g, "+").replace(/_/g, "/"), bin, bytes, i;
    while (s.length % 4) s += "=";
    if (typeof atob === "function") {
      bin = atob(s);
      bytes = new Uint8Array(bin.length);
      for (i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return bytes;
    }
    if (typeof Buffer !== "undefined") return Buffer.from(s, "base64");
    return null;
  }

  // design -> "car1.<code>" or null if the shape fails normalize. Never throws.
  function encode(design) {
    try {
      if (!design || typeof design !== "object") return null;
      var shape = normalize(design.shape);
      if (!shape) return null;
      var c = sanitizeDesign(design, shape);
      var payload = { v: 1, id: c.id, name: c.name, color: c.color, glow: c.glow, shape: c.shape, by: c.by };
      var code = bytesToBase64Url(utf8Encode(JSON.stringify(payload)));
      return code ? PREFIX + code : null;
    } catch (e) { return null; }
  }

  // code -> sanitized design {id,name,color,glow,shape,by} or null. Never throws.
  function decode(code) {
    try {
      if (typeof code !== "string") return null;
      var s = code.trim();
      if (s.slice(0, PREFIX.length) === PREFIX) s = s.slice(PREFIX.length);
      s = s.replace(/=+$/, ""); // tolerate padding; encode strips it
      if (!s || s.length % 4 === 1 || !/^[A-Za-z0-9_-]+$/.test(s)) return null;
      var bytes = base64UrlToBytes(s);
      if (!bytes) return null;
      var o = JSON.parse(utf8Decode(bytes));
      if (!o || typeof o !== "object" || Array.isArray(o) || o.v !== 1) return null;
      var shape = normalize(o.shape);
      if (!shape) return null;
      return sanitizeDesign(o, shape);
    } catch (e) { return null; }
  }

  var api = { VERSION: VERSION, encode: encode, decode: decode, normalize: normalize };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.NeonCarDesign = api;
})(typeof window !== "undefined" ? window : globalThis);
