export async function onRequest(context) {
  const url = new URL(context.request.url);
  const host = url.hostname.toLowerCase();
  const path = url.pathname;

  // play.neonlap.app => game app
  if (host === 'play.neonlap.app') {
    if (path === '/' || path === '') {
      url.hostname = 'play.neonlap.app';
      url.pathname = '/play';
      return Response.redirect(url.toString(), 302);
    }
    // allow /play/* and static assets
    return context.next();
  }

  // apex/www => landing/marketing site
  if (host === 'neonlap.app' || host === 'www.neonlap.app') {
    if (path === '/play' || path.startsWith('/play/')) {
      const target = new URL(url.toString());
      target.hostname = 'play.neonlap.app';
      return Response.redirect(target.toString(), 302);
    }
    return context.next();
  }

  // pages.dev previews / localhost: serve everything normally
  return context.next();
}
