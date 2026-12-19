export async function onRequest(context) {
  const url = new URL(context.request.url);
  const host = (url.hostname || '').toLowerCase().replace(/\.$/, '');
  const path = url.pathname;

  // play.neonlap.app => game app
  if (host === 'play.neonlap.app') {
    // Canonical clean URLs: /play -> / , /play/race -> /race
    if (path === '/play') {
      url.pathname = '/';
      return Response.redirect(url.toString(), 302);
    }
    if (path.startsWith('/play/')) {
      url.pathname = path.slice('/play'.length) || '/';
      return Response.redirect(url.toString(), 302);
    }
    // SPA fallback for app routes.
    // Fetch "/" (not "/index.html"): Pages canonicalizes "/index.html" with a
    // 308 redirect to "/", which would loop when served on the play subdomain.
    if (path === '/' || path === '/race' || path === '/results' || path === '/leaderboard' || path === '/garage' || path === '/profile' || path === '/settings' || path === '/practice') {
      if (path === '/') return context.next();
      const req = new Request(new URL('/', url.origin), context.request);
      return context.env.ASSETS.fetch(req);
    }
    return context.next();
  }

  // apex/www => landing/marketing site
  if (host === 'neonlap.app' || host === 'www.neonlap.app') {
    if (path === '/play' || path.startsWith('/play/')) {
      const target = new URL(url.toString());
      target.hostname = 'play.neonlap.app';
      // clean path on play host
      target.pathname = path === '/play' ? '/' : path.slice('/play'.length);
      return Response.redirect(target.toString(), 302);
    }
    return context.next();
  }

  // pages.dev previews / localhost: serve everything normally
  if (path === '/play' || path.startsWith('/play/')) {
    const req = new Request(new URL('/', url.origin), context.request);
    return context.env.ASSETS.fetch(req);
  }
  return context.next();
}
