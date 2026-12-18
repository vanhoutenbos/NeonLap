/**
 * Challenge Link System — Neon Lap
 * URL format: https://neonlap.app/challenge/{challenge_id}
 * Self-contained token format for serverless fallback (not signed by default):
 *   /challenge/t/{base64url(JSON({day,timeMs,name,seed,color}))}
 *
 * The backend agent stores the opaque id; this module builds/parses.
 */

function toBase62(n) {
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  let s = '';
  do { s = chars[n % chars.length] + s; n = Math.floor(n / chars.length); } while (n > 0);
  return s;
}

function fromBase62(s) {
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  let n = 0;
  for (let i = 0; i < s.length; i++) n = n * chars.length + chars.indexOf(s[i]);
  return n;
}

function generateChallengeId() {
  // 8 chars base62 ≈ 62^8 ≈ 2.18e14 (plenty)
  const id = toBase62(Math.floor(Math.random() * 1e14) + Date.now());
  return id.slice(0, 8);
}

function buildChallengeURL(data, domain = 'neonlap.app') {
  const id = data.challenge_id || generateChallengeId();
  const scheme = data.scheme || 'https';
  return `${scheme}://${domain}/challenge/${id}`;
}

function parseChallengeURL(urlStr) {
  try {
    const url = new URL(urlStr);
    const path = url.pathname || '';
    const m = path.match(/\/challenge\/([^/]+)/);
    if (m) return { challenge_id: m[1], domain: url.hostname, path, url: urlStr, query: Object.fromEntries(url.searchParams) };
  } catch (e) {}
  return null;
}

function buildInstallReferrerUrl(playUrl, data) {
  // Play Store referrer carries challenge through install
  // Format: https://play.google.com/store/apps/details?id=com.neonlap.game&referrer=challenge_id%3D{id}%26utm_source%3Dshare
  const base = playUrl || 'https://play.google.com/store/apps/details?id=com.neonlap.game';
  const params = new URLSearchParams();
  params.set('id', 'com.neonlap.game');
  params.set('referrer', `challenge_id=${data.challenge_id || generateChallengeId()}&utm_source=share`);
  return base + '?' + params.toString();
}

module.exports = { generateChallengeId, buildChallengeURL, parseChallengeURL, buildInstallReferrerUrl, toBase62, fromBase62 };
