// Cloudflare Pages Function: POST /api/map-link
// Opens a shared Google Maps short link and returns the address it leads to.
// It follows redirects between Google hosts only and never reads a page.
import { sameSite, body } from './places.js';

const say = (status, value) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const google = host => /^(?:[a-z0-9-]+\.)?google\.(?:com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(host);
const short = url => url.hostname === 'maps.app.goo.gl' || url.hostname === 'goo.gl' && url.pathname.startsWith('/maps/');
const safe = url => url.protocol === 'https:' && !url.port && !url.username && !url.password;
const read = value => { try { return new URL(value); } catch (_) { return null; } };

export async function onRequestPost({ request }) {
  if (!sameSite(request)) return say(403, { error: 'origin' });
  const input = await body(request, 3000); let url = read(input?.url);
  if (!url || !safe(url) || !short(url)) return say(400, { error: 'url' });
  for (let hop = 0; hop < 6; hop++) {
    if (google(url.hostname)) {
      // A consent page carries the real address along.
      const next = url.hostname.startsWith('consent.') ? read(url.searchParams.get('continue')) : null; if (next && safe(next) && google(next.hostname)) url = next;
      if (/^\/maps(\/|$)/.test(url.pathname) || url.hostname.startsWith('maps.')) return say(200, { url: url.href.slice(0, 4000) });
    } else if (!short(url)) return say(422, { error: 'elsewhere' });
    let answer; try { answer = await fetch(url.href, { redirect: 'manual', headers: { 'Accept-Language': 'ko' }, signal: AbortSignal.timeout(8000) }); } catch (_) { return say(502, { error: 'unreachable' }); }
    const to = answer.headers.get('Location'); await answer.body?.cancel();
    let next = null; try { next = to ? new URL(to, url) : null; } catch (_) { /* Not an address. */ }
    if (!next || !safe(next)) return say(422, { error: 'no-address' });
    url = next;
  }
  return say(422, { error: 'too-many' });
}
