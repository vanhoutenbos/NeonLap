/*
 * Neon Lap — ghost-link codec (pure JS: browser + Node, same pattern as sim.js).
 *
 * Encodes a recorded run, inputs = [{t: ms, a: 0=press|1=release}] (sorted),
 * into a compact URL-safe string for ?ghost=<code> links (no backend).
 *
 * Format (PROTOCOL_VERSION 1):
 *   tick  = round(t * 60 / 1000)          (60 ticks/s, matching NeonSim)
 *   delta = tick - previous tick          (first delta = first tick, >= 0)
 *   value = delta * 2 + a                 (i.e. delta << 1 | a, overflow-safe)
 *   bytes = value as unsigned LEB128 varint, concatenated per event
 *   code  = base64url(bytes), no padding  ("" encodes an empty run)
 */
(function (global) {
  "use strict";

  var PROTOCOL_VERSION = 1;
  var MAX_CHARS = 20000;        // decode: reject longer codes
  var MAX_EVENTS = 5000;        // decode: reject more events than this
  var MAX_VARINT_BYTES = 5;     // decode: reject longer (overflowing) varints
  var MAX_PACKED = 34359738367; // 2^35 - 1, largest 5-byte unsigned LEB128

  // btoa/atob if available, else Node Buffer (per spec order).
  function encodeBytes(bytes) {
    var s, i, bin;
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

  function decodeBytes(str) {
    var s = str.replace(/-/g, "+").replace(/_/g, "/"), i, bin, bytes;
    while (s.length % 4) s += "=";
    if (typeof atob === "function") {
      bin = atob(s);
      bytes = new Array(bin.length);
      for (i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return bytes;
    }
    if (typeof Buffer !== "undefined")
      return Array.prototype.slice.call(Buffer.from(s, "base64"));
    return null;
  }

  // inputs -> code. Throws TypeError on malformed/unsorted inputs.
  function encode(inputs) {
    if (!Array.isArray(inputs)) throw new TypeError("inputs must be an array");
    var bytes = [], prevTick = 0, i, ev, tick, value, byte;
    for (i = 0; i < inputs.length; i++) {
      ev = inputs[i];
      if (!ev || typeof ev.t !== "number" || !isFinite(ev.t) || ev.t < 0 ||
          (ev.a !== 0 && ev.a !== 1))
        throw new TypeError("invalid input event at index " + i);
      tick = Math.round(ev.t * 60 / 1000);
      if (tick < prevTick) throw new TypeError("inputs must be sorted by t");
      value = (tick - prevTick) * 2 + ev.a;
      prevTick = tick;
      do { // unsigned LEB128, little-endian 7-bit groups
        byte = value % 128;
        value = Math.floor(value / 128);
        bytes.push(value > 0 ? byte + 128 : byte);
      } while (value > 0);
    }
    var code = encodeBytes(bytes);
    if (code === null) throw new Error("no base64 implementation available");
    return code;
  }

  // code -> inputs [{t, a}] or null on ANY malformed input. Never throws.
  function decode(str) {
    try {
      if (typeof str !== "string" || str.length > MAX_CHARS) return null;
      if (str.length % 4 === 1) return null; // impossible base64 length
      if (!/^[A-Za-z0-9_-]*$/.test(str)) return null; // base64url, no padding
      var bytes = decodeBytes(str);
      // Canonical-form check: rejects padding and non-zero unused pad bits.
      if (!bytes || encodeBytes(bytes) !== str) return null;

      var out = [], tick = 0, i = 0;
      while (i < bytes.length) {
        if (out.length >= MAX_EVENTS) return null;
        var value = 0, shift = 1, count = 0, byte;
        do {
          if (i >= bytes.length) return null; // truncated varint
          byte = bytes[i++];
          if (++count > MAX_VARINT_BYTES) return null;
          value += (byte & 127) * shift;
          shift *= 128;
          if (value > MAX_PACKED) return null;
        } while (byte & 128);
        if (count > 1 && byte === 0) return null; // overlong varint

        var a = value % 2;                 // 0|1 by construction
        var delta = (value - a) / 2;       // >= 0 by construction
        if ((a !== 0 && a !== 1) || delta < 0) return null;
        tick += delta;                     // ticks stay non-decreasing
        if (tick > Number.MAX_SAFE_INTEGER) return null;
        out.push({ t: Math.round(tick * 1000 / 60), a: a });
      }
      return out.length <= MAX_EVENTS ? out : null;
    } catch (e) {
      return null;
    }
  }

  var api = { encode: encode, decode: decode, PROTOCOL_VERSION: PROTOCOL_VERSION };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.NeonGhostLink = api;
})(typeof window !== "undefined" ? window : globalThis);
