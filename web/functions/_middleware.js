export async function onRequest(context) {
  const url = new URL(context.request.url);
  const host = (url.hostname || '').toLowerCase().replace(/\.$/, '');

  // play.neonlap.app => game app
  if (host === 'play.neonlap.app') {
    if (url.pathname === '/' || url.pathname === '') {
      url.pathname = '/play';
      return Response.redirect(url.toString(), 302);
    }
    // SPA fallback for play routes
    if (url.pathname === '/play' || url.pathname.startsWith('/play/')) {
      const req = new Request(new URL('/index.html', url.origin), context.request);
      return context.env.ASSETS.fetch(req);
    }
    return context.next();
  }

  // apex/www => landing/marketing site
  if (host === 'neonlap.app' || host === 'www.neonlap.app') {
    if (url.pathname === '/play' || url.pathname.startsWith('/play/')) {
      const target = new URL(url.toString());
      target.hostname = 'play.neonlap.app';
      return Response.redirect(target.toString(), 302);
    }
    return context.next();
  }

  // pages.dev previews / localhost: serve everything normally
  if (url.pathname === '/play' || url.pathname.startsWith('/play/')) {
    const req = new Request(new URL('/index.html', url.origin), context.request);
    return context.env.ASSETS.fetch(req);
  }
  return context.next();
}
