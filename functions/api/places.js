// Cloudflare Pages Function: POST /api/places
// Asks the open map servers about all places of a trip at once and keeps
// the answer at the edge. Only names and a rounded city centre arrive here; the
// question itself is written by placeMatch, so callers cannot send their own.
import match from '../../src/app/services/maps/place-match.js';

const KEEP = 7 * 24 * 3600, WAIT = 65000, SIZE = 6e6;
const say = (status, error) => new Response(JSON.stringify({ error }), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
export const sameSite = request => { try { return request.headers.get('Origin') === new URL(request.url).origin; } catch (_) { return false; } };
export async function body(request, limit) {
  if (!/^application\/json\b/i.test(request.headers.get('Content-Type') || '') || Number(request.headers.get('Content-Length') || 0) > limit) return null;
  const text = await request.text(); if (text.length > limit) return null;
  try { const value = JSON.parse(text); return value && typeof value === 'object' && !Array.isArray(value) ? value : null; } catch (_) { return null; }
}

export async function onRequestPost({ request, waitUntil }) {
  if (!sameSite(request)) return say(403, 'origin');
  const input = await body(request, 12000), lat = Number(input?.lat), lon = Number(input?.lon);
  if (!input || !Array.isArray(input.names) || !input.names.length || input.names.length > match.LIMIT || input.names.some(name => typeof name !== 'string' || name.length > 200)) return say(400, 'names');
  if (input.lat === null || input.lon === null || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 85 || Math.abs(lon) > 180) return say(400, 'near');
  const country = /^[A-Z]{2}$/.test(input.country) ? input.country : '', city = String(input.city || '').slice(0, 40);
  const requests = match.requests([...new Set(input.names)].sort(), { near: { lat: Math.round(lat * 50) / 50, lon: Math.round(lon * 50) / 50 }, country, city });
  if (!requests.length) return say(400, 'names');
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(requests[0].body)))].map(byte => byte.toString(16).padStart(2, '0')).join('');
  const store = globalThis.caches?.default, key = new Request(`${new URL(request.url).origin}/api/places/${digest}`), kept = await store?.match(key);
  if (kept) return kept;
  let text;
  try {
    text = await match.first(requests, async ({ url, body: question }, signal) => {
      const answer = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': 'trip-planner-place-lookup/1.0' }, body: question, signal: AbortSignal.any([signal, AbortSignal.timeout(WAIT)]) });
      if (!answer.ok || !/json/i.test(answer.headers.get('Content-Type') || '')) { await answer.body?.cancel(); return null; }
      // Read as text only: ranking happens in the app. A remark means the map
      // server ran out of time, so the list may be cut short.
      const value = await answer.text(); return value.length > SIZE || /"remark"\s*:/.test(value.slice(-600)) || match.cut(value.slice(0, 900)) || !/"(elements|result)"\s*:/.test(value.slice(0, 900)) ? null : value;
    });
  } catch (_) { return say(503, 'busy'); }
  const reply = new Response(text, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${KEEP}`, 'X-Content-Type-Options': 'nosniff' } });
  if (store) waitUntil(store.put(key, reply.clone()).catch(() => {}));
  return reply;
}
