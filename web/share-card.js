/* Neon Lap share card. window.NeonShareCard = {fitSamples, render, renderToCanvas}.
 * fitSamples(samples,w,h,pad)->{scale,ox,oy}: pure; [x,y]->[x*scale+ox,y*scale+oy], bbox
 *   fitted/centred in w*h with pad; empty/degenerate centred at scale 1 (flat: non-zero axis).
 * render(opts)->Promise<Blob> png 1080x1350; renderToCanvas(opts,canvas)->canvas (sizes to
 *   opts.width||1080 x opts.height||1350). opts: samples*, playerSamples?, accent|accentColor?
 *   (default #00ffcc), dayLabel/timeText/deltaText/medalText/streakText? (skipped if empty),
 *   footerText (default below; "" hides). No DOM at load: safe to require() in Node. */
(function (global) {
  "use strict";

  var DEFAULT_FOOTER = "Beat my time \u2014 Neon Lap";
  var FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

  function num(v, dflt) { return (typeof v === "number" && isFinite(v)) ? v : dflt; }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function xy(p) {
    if (!p) return null;
    var x = Array.isArray(p) ? p[0] : p.x;
    var y = Array.isArray(p) ? p[1] : p.y;
    return (isFinite(x) && isFinite(y)) ? [Number(x), Number(y)] : null;
  }

  function fitSamples(samples, w, h, pad) {
    w = num(w, 0) > 0 ? w : 1080;
    h = num(h, 0) > 0 ? h : 1350;
    pad = clamp(num(pad, 0), 0, Math.max(0, (Math.min(w, h) - 1) / 2));
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, n = 0;
    if (samples && typeof samples.length === "number") {
      for (var i = 0; i < samples.length; i++) {
        var p = xy(samples[i]);
        if (!p) continue;
        n++;
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1];
        if (p[1] > maxY) maxY = p[1];
      }
    }
    if (!n) return { scale: 1, ox: w / 2, oy: h / 2 };
    var bw = maxX - minX, bh = maxY - minY;
    var aw = Math.max(1, w - 2 * pad), ah = Math.max(1, h - 2 * pad);
    var scale;
    if (bw > 0 && bh > 0) scale = Math.min(aw / bw, ah / bh);
    else if (bw > 0) scale = aw / bw;
    else if (bh > 0) scale = ah / bh;
    else scale = 1;
    return { scale: scale, ox: w / 2 - ((minX + maxX) / 2) * scale, oy: h / 2 - ((minY + maxY) / 2) * scale };
  }

  function trace(ctx, pts, fit, tx, ty, close) {
    var started = false;
    ctx.beginPath();
    for (var i = 0; i < pts.length; i++) {
      var p = xy(pts[i]);
      if (!p) continue;
      var X = tx + p[0] * fit.scale + fit.ox, Y = ty + p[1] * fit.scale + fit.oy;
      if (!started) { ctx.moveTo(X, Y); started = true; } else ctx.lineTo(X, Y);
    }
    if (started && close) ctx.closePath();
    return started;
  }

  function renderToCanvas(opts, canvas) {
    opts = opts || {};
    if (!canvas || typeof canvas.getContext !== "function") {
      throw new Error("NeonShareCard.renderToCanvas: canvas with getContext('2d') is required");
    }
    var W = num(opts.width, 0) > 0 ? opts.width : 1080;
    var H = num(opts.height, 0) > 0 ? opts.height : 1350;
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("NeonShareCard.renderToCanvas: 2d context unavailable");
    var u = Math.min(W / 1080, H / 1350) || 1;
    var accent = opts.accent || opts.accentColor || "#00ffcc";

    // Background + dot grid.
    ctx.fillStyle = "#050816";
    ctx.fillRect(0, 0, W, H);
    var step = 54 * u, r = Math.max(1, 2 * u);
    ctx.fillStyle = "rgba(255,255,255,0.055)";
    for (var gx = step / 2; gx < W; gx += step) {
      for (var gy = step / 2; gy < H; gy += step) {
        ctx.beginPath(); ctx.arc(gx, gy, r, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Track (fit combined bbox so a wide player line is never clipped).
    var trackPts = Array.isArray(opts.samples) ? opts.samples : [];
    var playerPts = Array.isArray(opts.playerSamples) ? opts.playerSamples : [];
    var mx = W * 0.06, trackTop = H * 0.04, trackBottom = H * 0.565;
    var fitSrc = playerPts.length ? trackPts.concat(playerPts) : trackPts;
    var fit = fitSamples(fitSrc, W - 2 * mx, trackBottom - trackTop, 30 * u);
    var halfW = Math.max(2, trackPts.length ? clamp(17 * fit.scale, 8 * u, 44 * u) : 0);
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    var layers = [[3.4, 0.06], [2.0, 0.14], [1.25, 0.35], [1, 1]];
    for (var li = 0; li < layers.length; li++) {
      ctx.globalAlpha = layers[li][1];
      ctx.strokeStyle = accent;
      ctx.lineWidth = halfW * layers[li][0];
      ctx.shadowColor = accent;
      ctx.shadowBlur = li === layers.length - 1 ? 26 * u : 0;
      if (trace(ctx, trackPts, fit, mx, trackTop, true)) ctx.stroke();
    }
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;

    // Start marker at samples[0].
    var s0 = xy(trackPts[0]);
    if (s0) {
      var sx = mx + s0[0] * fit.scale + fit.ox, sy = trackTop + s0[1] * fit.scale + fit.oy;
      var sr = clamp(halfW * 0.5, 7 * u, 16 * u);
      ctx.beginPath(); ctx.arc(sx, sy, sr * 1.9, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 2.5 * u; ctx.stroke();
      ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff"; ctx.fill();
      ctx.strokeStyle = accent; ctx.lineWidth = 3.5 * u; ctx.stroke();
    }

    // Player path on top.
    if (playerPts.length > 1) {
      ctx.strokeStyle = "#ffffff";
      ctx.globalAlpha = 0.95;
      ctx.lineWidth = clamp(halfW * 0.36, 3 * u, 8 * u);
      ctx.shadowColor = "#ffffff"; ctx.shadowBlur = 10 * u;
      if (trace(ctx, playerPts, fit, mx, trackTop, false)) ctx.stroke();
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    }

    // Text block (each line optional, compact stacking).
    function line(text, baseline, size, weight, color, alpha) {
      if (text === undefined || text === null || text === "") return;
      ctx.font = weight + " " + size + "px " + FONT;
      ctx.fillStyle = color; ctx.globalAlpha = alpha;
      ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      ctx.fillText(String(text), W / 2, baseline);
      ctx.globalAlpha = 1;
    }
    ctx.beginPath(); ctx.moveTo(W / 2 - 36 * u, trackBottom + 26 * u); ctx.lineTo(W / 2 + 36 * u, trackBottom + 26 * u);
    ctx.strokeStyle = accent; ctx.globalAlpha = 0.8; ctx.lineWidth = 4 * u; ctx.stroke(); ctx.globalAlpha = 1;

    var y = trackBottom + 48 * u;
    function block(text, size, weight, color, alpha, gap) {
      if (text === undefined || text === null || text === "") return;
      line(text, y + size * 0.8, size, weight, color, alpha);
      y += size * 0.8 + gap;
    }
    block(opts.dayLabel, 40 * u, 600, "#ffffff", 0.72, 24 * u);
    if (opts.timeText) {
      var ts = 148 * u, maxW = W - 128 * u;
      ctx.font = "800 " + ts + "px " + FONT;
      while (ts > 36 * u) {
        var tw = ctx.measureText(String(opts.timeText)).width;
        if (!(tw > maxW)) break;
        ts *= 0.92; ctx.font = "800 " + ts + "px " + FONT;
      }
      line(opts.timeText, y + ts * 0.8, ts, 800, "#ffffff", 1);
      y += ts * 0.8 + 34 * u;
    }
    block(opts.deltaText, 52 * u, 700, "#ffffff", 0.88, 22 * u);
    block(opts.medalText, 46 * u, 700, accent, 1, 20 * u);
    block(opts.streakText, 44 * u, 600, "#ffffff", 0.8, 0);
    var footer = opts.footerText === undefined || opts.footerText === null
      ? DEFAULT_FOOTER : opts.footerText;
    line(footer, H - 44 * u, 34 * u, 500, "#ffffff", 0.55);
    return canvas;
  }

  function render(opts) {
    return new Promise(function (resolve, reject) {
      try {
        if (typeof document === "undefined" || !document.createElement) {
          reject(new Error("NeonShareCard.render: document is unavailable"));
          return;
        }
        var canvas = document.createElement("canvas");
        renderToCanvas(opts || {}, canvas);
        if (typeof canvas.toBlob !== "function") {
          reject(new Error("NeonShareCard.render: canvas.toBlob is unavailable"));
          return;
        }
        canvas.toBlob(function (blob) {
          if (blob) resolve(blob);
          else reject(new Error("NeonShareCard.render: toBlob returned null"));
        }, "image/png");
      } catch (e) { reject(e); }
    });
  }

  var api = { fitSamples: fitSamples, render: render, renderToCanvas: renderToCanvas };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.NeonShareCard = api;
})(typeof window !== "undefined" ? window : globalThis);
