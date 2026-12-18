/**
 * Landing page JS — reads challenge from URL and renders preview + Play button
 */
(function() {
  const path = window.location.pathname || '';
  const m = path.match(/\/challenge\/([^/]+)/);
  const id = m ? m[1] : null;
  const q = new URLSearchParams(window.location.search);
  const name = q.get('name') || 'Friend';
  const timeMs = parseInt(q.get('time') || '19420', 10);
  const day = parseInt(q.get('day') || '142', 10);
  const accent = q.get('color') || '#00ffaa';

  // If no ID but query params present, show direct preview
  const headline = `Beat ${name}'s ${formatTime(timeMs)}`;
  document.getElementById('headline').textContent = headline;

  // Render a mini card preview using renderer (if loaded)
  const preview = document.getElementById('card-preview');
  if (window.NeonLapShareCard && preview) {
    const svg = window.NeonLapShareCard.renderCardSVG({
      title: headline, playerTimeMs: timeMs, day, accentColor: accent,
      paths: [{ name: name, pattern: 'solid', timeMs: timeMs, points: [{x:120,y:1050},{x:500,y:850},{x:900,y:1100}] }]
    });
    preview.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" style="width:100%;height:100%;display:block;">` +
      '<defs><style>svg{background:#050b1a;}</style></defs>' +
      svg.replace(/<svg[^>]*>/i, '').replace(/<\/svg>/i, '');
  }

  // Build Play Store link with install referrer
  const playBase = 'https://play.google.com/store/apps/details?id=com.neonlap.game';
  const ref = `challenge_id=${id || 'unknown'}&utm_source=share`;
  const btn = document.getElementById('play-btn');
  if (btn) btn.href = playBase + '?referrer=' + encodeURIComponent(ref) + '&utm_campaign=challenge_link';

  function formatTime(ms) {
    const sec = Math.floor(ms / 1000);
    const cent = Math.round((ms % 1000) / 10);
    return '0:' + String(sec).padStart(2,'0') + '.' + String(cent).padStart(2,'0');
  }
})();
