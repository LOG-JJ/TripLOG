(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./distance-model') : root.TripLog.services.maps.distanceModel);
  if (node) module.exports = api;
  root.TripLog?.register('services.maps.distanceRoutes', api);
})(typeof window === 'undefined' ? globalThis : window, function (Model) {
  'use strict';
  // Asks public servers run by volunteers how two places are joined: one
  // request a second for each server, one at a time. docs/security.md records
  // what they are told.
  const ROUTES = 'https://routing.openstreetmap.de', TRANSIT = 'https://api.transitous.org', GAP = 1100, STOPS = 20;
  // About ten metres: enough for a distance, and no closer to a front door.
  const at = point => [point.lat.toFixed(4), point.lon.toFixed(4)];
  const pause = (ms, signal) => new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason); return; }
    const stop = () => { clearTimeout(timer); reject(signal.reason); }, timer = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve(); }, ms);
    signal?.addEventListener('abort', stop, { once: true });
  });

  function router({ fetch = (...args) => globalThis.fetch(...args), base = ROUTES, transit = TRANSIT, headers = {}, now = Date.now(), gap = GAP, shapes = false, signal } = {}) {
    const waits = new Map(), down = new Map();
    async function ask(url, own) {
      signal?.throwIfAborted();
      const host = new URL(url).host; if (down.get(host) >= 2) throw new Error('service down');
      const wait = (waits.get(host) || 0) - Date.now(); if (wait > 0) await pause(wait, signal);
      const limit = new AbortController(), stop = () => limit.abort(signal.reason), timer = setTimeout(() => limit.abort(new Error('timeout')), 20000);
      signal?.addEventListener('abort', stop, { once: true });
      try {
        const response = await fetch(url, { headers: { Accept: 'application/json', ...own }, credentials: 'omit', signal: limit.signal });
        // A route that does not exist is a 400 with an answer; the rest is refusal.
        if (!response.ok && response.status !== 400) throw new Error(`route service ${response.status}`);
        const body = await response.json(); down.delete(host); return body;
      } catch (error) { signal?.throwIfAborted(); down.set(host, (down.get(host) || 0) + 1); throw error; }
      finally { clearTimeout(timer); signal?.removeEventListener('abort', stop); waits.set(host, Date.now() + gap); }
    }
    // The way of legs that follow one another: { km, path }, null where no road
    // joins them, and { failed } when the server did not answer.
    async function roads(legs, profile) {
      const [path, name] = profile === 'foot' ? ['routed-foot', 'foot'] : ['routed-car', 'driving'], stops = [legs[0].a, ...legs.map(leg => leg.b)];
      let answer;
      try { answer = await ask(`${base}/${path}/route/v1/${name}/${stops.map(point => at(point).reverse().join(',')).join(';')}?overview=false${shapes ? '&steps=true&geometries=polyline6' : ''}`); }
      catch (_) { signal?.throwIfAborted(); return legs.map(() => ({ failed: true })); }
      const near = answer?.waypoints?.every(point => !(point.distance > 1000)), got = answer?.code === 'Ok' && near && answer.routes?.[0]?.legs;
      if (Array.isArray(got) && got.length === legs.length) return got.map(leg => Number.isFinite(leg.distance) ? { km: leg.distance / 1000, path: shapes ? shapeOf(leg) : [] } : null);
      if (legs.length === 1) return [null];
      const one = []; for (const leg of legs) one.push(...await roads([leg], profile)); return one;
    }
    const shapeOf = leg => { try { return (leg.steps || []).flatMap(step => step.geometry ? Model.decode(step.geometry, 6) : []); } catch (_) { return []; } };
    async function transitOf(leg) {
      const query = new URLSearchParams({ fromPlace: at(leg.a).join(','), toPlace: at(leg.b).join(','), time: Model.departure(leg, now), numItineraries: '3', maxPreTransitTime: '1800', maxPostTransitTime: '1800' });
      let answer; try { answer = await ask(`${transit}/api/v5/plan?${query}`, headers); } catch (_) { signal?.throwIfAborted(); return { failed: true }; }
      try { return Model.journey(answer); } catch (_) { return null; }
    }
    return { roads, transitOf };
  }

  /* Fills walkKm, rideKm or flightKm and `source` of every leg. Each group is
     a list of legs; those that follow one another are asked for together. The
     timetable and the roads are different servers and may work side by side. */
  async function measure(groups, routes, { onLeg = () => {} } = {}) {
    const same = (a, b) => a === b || a.lat === b.lat && a.lon === b.lon, settle = (leg, values) => { Object.assign(leg, values); onLeg(leg); };
    async function rides() {
      for (const leg of groups.flat()) if (leg.mode === 'transit') { const got = await routes.transitOf(leg); if (got?.failed) leg.failed = true; else if (got) settle(leg, { ...got, source: 'timetable' }); }
    }
    async function ground(last) {
      const profile = leg => leg.source || leg.mode === 'transit' && !last ? '' : leg.mode === 'walk' ? 'foot' : 'car';
      for (const legs of groups) for (let i = 0; i < legs.length;) {
        const kind = profile(legs[i]); if (!kind) { i++; continue; }
        const run = [legs[i]]; while (run.length < STOPS && legs[i + run.length] && same(legs[i + run.length].a, run.at(-1).b) && profile(legs[i + run.length]) === kind) run.push(legs[i + run.length]);
        (await routes.roads(run, kind)).forEach((got, n) => {
          const leg = run[n], known = got && !got.failed;
          // A timetable was wanted: the road between the same places stands in.
          settle(leg, { [kind === 'foot' ? 'walkKm' : 'rideKm']: known ? got.km : leg.direct * 1.3, path: known ? got.path : [], source: !known ? 'straight' : kind === 'foot' ? 'foot' : 'road', ...(!known || leg.mode === 'transit' ? { estimated: true } : {}), ...(got?.failed ? { failed: true } : {}) });
        });
        i += run.length;
      }
    }
    for (const leg of groups.flat()) if (leg.mode === 'flight') settle(leg, { flightKm: leg.direct, source: 'air', estimated: true });
    await Promise.all([rides(), ground(false)]);
    await ground(true);
  }
  return Object.freeze({ ROUTES, TRANSIT, GAP, router, measure });
});
