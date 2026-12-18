/**
 * Neon Lap — Share Card SVG Renderer
 * Pure JS, string-based SVG output. Works in browser, Node, Cloudflare Workers.
 * Exports: SVG string; PNG via canvas (optional).
 */

const ACCENT_PALETTE = [
  '#00ffff', // cyan
  '#ff00cc', // magenta
  '#ccff00', // lime
  '#ffaa00', // amber
  '#aa00ff', // violet
  '#ff3333', // neon red
];

function accentForDay(day) {
  return ACCENT_PALETTE[Math.abs(Number(day) || 0) % ACCENT_PALETTE.length];
}

function formatTime(ms) {
  const totalMs = Number(ms) || 0;
  const sec = Math.floor(totalMs / 1000);
  const centi = Math.round((totalMs % 1000) / 10);
  const sStr = String(sec).padStart(2, '0');
  const csStr = String(centi).padStart(2, '0');
  return `0:${sStr}.${csStr}`;
}

function buildGlowFilter(id, color) {
  // Wide glow for neon effect
  return `<filter id="glow-${id}" x="-20%" y="-20%" width="140%" height="140%">
    <feGaussianBlur in="SourceGraphic" stdDeviation="2.5" result="blur"/>
    <feMerge>
      <feMergeNode in="blur"/>
      <feMergeNode in="SourceGraphic"/>
    </feMerge>
  </filter>`;
}

function buildTrackRibbon(worldPoints) {
  // worldPoints: array of {x,y} in arbitrary units (0..1 or pixels)
  // We assume points are in [0,1] normalized; we map to screen inside renderer.
  // For simplicity, this renderer accepts points already in screen coords
  // and builds a thick polyline/path ribbon.
  if (!worldPoints || worldPoints.length < 2) return '';
  const pathD = worldPoints.map((p, i) => (i === 0 ? 'M' : 'L') + ` ${p.x},${p.y}`).join(' ');
  return `<path d="${pathD}" fill="none" stroke="#1a2235" stroke-width="28" stroke-linecap="round" stroke-linejoin="round" stroke-linecap="round" opacity="0.9"/>`;
}

function buildGhostPath(pathObj, index, screenW, screenH) {
  const name = pathObj.name || 'Ghost';
  const color = pathObj.color || ACCENT_PALETTE[index % ACCENT_PALETTE.length];
  const points = pathObj.points || [];
  const pattern = pathObj.pattern || 'solid';
  if (points.length < 2) return '';

  const d = points.map((p, i) => (i === 0 ? 'M' : 'L') + ` ${p.x},${p.y}`).join(' ');

  // Pattern mapping: dashed / dotted / dashdot / solid
  let dashArray = 'none';
  if (pattern === 'dashed') dashArray = '12,6';
  if (pattern === 'dotted') dashArray = '3,4';
  if (pattern === 'dash-dot') dashArray = '14,4,3,4';

  const strokeW = 4 + (pathObj.isPlayer ? 6 : 3);
  const opacity = pathObj.isPlayer ? 1 : 0.45;
  const glowId = `glow-${index}-${name.replace(/\W/g, '')}`;

  // Animated line drawing via stroke-dasharray / stroke-dashoffset (SMIL not needed; we use CSS animation with style tag)
  const lengthEstimate = Math.max(points.length * 40, 800);

  return `
  <g>
    ${buildGlowFilter(glowId, color)}
    <path d="${d}" fill="none" stroke="${color}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round"
      stroke-dasharray="${lengthEstimate}" stroke-dashoffset="${lengthEstimate}" opacity="${opacity}"
      filter="url(#${glowId})" style="animation: drawLine 2.2s ease-out forwards; animation-delay: ${0.15 * index}s;"/>
    <text x="${points[points.length - 1].x}" y="${points[points.length - 1].y - 14}" font-family="system-ui, sans-serif" font-size="13" fill="#ffffff" opacity="0.9" text-anchor="middle" filter="url(#${glowId})">${name}</text>
  </g>`;
}

function renderCardSVG(data) {
  // Data contract:
  // - title / headline: e.g. "Beat Mia's 0:19.42"
  // - playerTimeMs: number
  // - day: number or string (e.g. 142)
  // - trackSeed: optional string
  // - paths: array of {name, color?, pattern?, points:[{x,y}], timeMs?, isPlayer?}
  // - accentColor?: string (optional, else derived from day)
  const W = 1080;
  const H = 1920;

  const title = data.title || `Beat ${data.challengerName || 'Friend'}'s ${formatTime(data.playerTimeMs || data.challengerTimeMs)}`;
  const timeStr = formatTime(data.playerTimeMs || data.challengerTimeMs || 19420);
  const dayStr = String(data.day || 142);
  const accent = data.accentColor || accentForDay(data.day || 0);

  // Build paths sorted by time ascending; player last
  const paths = Array.isArray(data.paths) ? [...data.paths] : [];
  paths.sort((a, b) => (a.timeMs || 0) - (b.timeMs || 0));

  // If no points given with screen coords, generate synthetic curved track for demo
  const hasRealPoints = paths.every(p => Array.isArray(p.points) && p.points.length > 2);
  let pathsSvg = '';

  if (hasRealPoints) {
    paths.forEach((p, i) => {
      pathsSvg += buildGhostPath({ ...p, isPlayer: !!p.isPlayer }, i, W, H);
    });
  } else {
    // Synthetic neon track for preview/demo when no real points available
    // A flowing S-curve across the card
    const syntheticPoints = [
      { x: 120, y: 1050 }, { x: 300, y: 850 }, { x: 500, y: 1100 }, { x: 800, y: 950 }, { x: 960, y: 1200 },
      { x: 880, y: 1500 }, { x: 600, y: 1600 }, { x: 300, y: 1450 }, { x: 140, y: 1300 }, { x: 180, y: 1100 },
    ];
    // Add synthetic ghost paths (slightly offset curves) and player at end
    const colors = [accent, '#ff00cc', '#00ffaa', '#ffaa00', '#aa00ff'];
    paths.forEach((p, i) => {
      const offset = (i - Math.floor(paths.length / 2)) * 30;
      const pts = syntheticPoints.map(pt => ({ x: Math.max(50, Math.min(1030, pt.x + offset)), y: pt.y + (offset * 0.3) }));
      pathsSvg += buildGhostPath({ ...p, points: pts, isPlayer: p.isPlayer }, i, W, H);
    });
    if (paths.length === 0) {
      pathsSvg += buildGhostPath({ name: 'You', points: syntheticPoints, isPlayer: true }, 0, W, H);
    }
  }

  // Build track ribbon (subtle background)
  const ribbonPoints = (data.trackRibbon || []).map(p => ({ x: p.x || (W / 2), y: p.y || (H * 0.65) }));
  const ribbonSvg = ribbonPoints.length > 2 ? buildTrackRibbon(ribbonPoints) : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" height="100%" style="background:#050b1a; display:block;">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#050b1a"/>
      <stop offset="100%" stop-color="#0a1228"/>
    </linearGradient>
    <pattern id="dotGrid" width="40" height="40" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1" fill="#1a2640"/>
    </pattern>
    <style>
      @keyframes drawLine {
        to { stroke-dashoffset: 0; }
      }
      @keyframes fadeUp {
        from { opacity: 0; transform: translateY(20px); }
        to { opacity: 1; transform: translateY(0); }
      }
    </style>
  </defs>

  <!-- Background -->
  <rect x="0" y="0" width="${W}" height="${H}" fill="url(#bgGrad)"/>
  <rect x="0" y="0" width="${W}" height="${H}" fill="url(#dotGrid)" opacity="0.3"/>

  <!-- Subtle vignette -->
  <radialGradient id="vignette" cx="50%" cy="50%" r="75%">
    <stop offset="60%" stop-color="transparent"/>
    <stop offset="100%" stop-color="#000000" stop-opacity="0.4"/>
  </radialGradient>
  <rect x="0" y="0" width="${W}" height="${H}" fill="url(#vignette)" pointer-events="none"/>

  <!-- Track ribbon (behind) -->
  <g opacity="0.7">${ribbonSvg}</g>

  <!-- Ghost paths -->
  <g>${pathsSvg}</g>

  <!-- Top info block -->
  <g font-family="system-ui, -apple-system, Segoe UI, sans-serif" text-anchor="start">
    <text x="60" y="140" font-size="22" fill="#ffffff" opacity="0.9" letter-spacing="0.5">DAY ${dayStr}</text>
    <text x="60" y="170" font-size="16" fill="#8899aa" opacity="0.7">Today’s track</text>

    <!-- Headline -->
    <text x="60" y="260" font-size="42" fill="#ffffff" font-weight="700" letter-spacing="-0.8" opacity="0.95" style="animation: fadeUp 0.6s ease-out forwards;">${title}</text>

    <!-- Time badge -->
    <rect x="60" y="340" width="320" height="110" rx="24" ry="24" fill="#0f1a30" stroke="${accent}" stroke-width="2" opacity="0.95"/>
    <text x="200" y="395" text-anchor="middle" font-size="56" fill="${accent}" font-weight="800" letter-spacing="-2">${timeStr}</text>
    <text x="200" y="430" text-anchor="middle" font-size="18" fill="#8899aa" letter-spacing="1">PLAYER TIME</text>
  </g>

  <!-- Challenge CTA -->
  <g font-family="system-ui, sans-serif" text-anchor="center">
    <rect x="250" y="1560" width="580" height="120" rx="28" ry="28" fill="#111b2e" stroke="${accent}" stroke-width="2" opacity="0.95"/>
    <text x="540" y="1610" font-size="28" fill="#ffffff" font-weight="700">Can you beat it?</text>
    <text x="540" y="1640" font-size="20" fill="#a0b0c8" letter-spacing="0.5">Share this challenge with a friend</text>
  </g>

  <!-- Footer -->
  <text x="540" y="1840" text-anchor="middle" font-size="14" fill="#445577" letter-spacing="1.5">NEON LAP • GHOST REPLAY PREVIEW</text>
  <rect x="490" y="1860" width="100" height="6" rx="3" ry="3" fill="#223355" opacity="0.6"/>

  <!-- Accent glow dots -->
  <circle cx="70" cy="1800" r="6" fill="${accent}" opacity="0.8" filter="url(#glow-0)"/>
  <circle cx="1010" cy="1800" r="6" fill="${accent}" opacity="0.8" filter="url(#glow-0)"/>
</svg>`;
}

// Export helpers for different contexts
function renderHTML(data) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Neon Lap — Share Card</title></head>
<body style="margin:0;background:#050b1a;">${renderCardSVG(data)}</body></html>`;
}

// Node.js / Server export to file (PNG via canvas if available, else SVG)
function renderFile(data, outputPath) {
  // For server-side use; writes SVG. PNG requires canvas dependency installed separately.
  const fs = require('fs');
  const svgContent = renderCardSVG(data);
  fs.writeFileSync(outputPath || 'share-card.svg', svgContent);
  return outputPath || 'share-card.svg';
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { renderCardSVG, renderHTML, renderFile, formatTime, accentForDay };
}
if (typeof window !== 'undefined') {
  window.NeonLapShareCard = { renderCardSVG, renderHTML, formatTime, accentForDay };
}
