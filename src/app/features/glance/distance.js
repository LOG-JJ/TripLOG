(() => {
  'use strict';
  // How far each day of the plan goes. The way between two places is asked for
  // once, after the traveler agreed for this trip, and kept on this device; a
  // changed plan only asks for its new legs. Nothing here edits the trip.
  const glance = window.TripLog.features.glance, { model: G, routeModel: R } = glance, M = window.TripLog.features.travelCompanion.model;
  const { distanceModel: Model, distanceRoutes: Routes } = window.TripLog.services.maps, Airports = window.TripLog.data.airports;
  const KEPT = 'triplog.legDistances.v1', AGREED = 'triplog.legDistanceTrips.v1', DAY = 86400000, LIMIT = 900;
  const read = key => { try { const value = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(value) ? value : []; } catch (_) { return []; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* Kept for this visit. */ } };
  let ways = null, trips = null, job = null, failed = null, soon = 0;
  const kept = () => ways ||= new Map(read(KEPT).filter(row => Array.isArray(row) && Array.isArray(row[1])));
  const agreed = () => trips ||= new Set(read(AGREED));

  /* ---- One leg: [walkKm, rideKm, source, until, shape] ---- */
  const at = point => `${point.lat.toFixed(4)},${point.lon.toFixed(4)}`;
  const keyOf = (mode, a, b) => `${mode}|${at(a)}|${at(b)}`;
  function known(key) {
    const row = kept().get(key);
    return row && row[3] > Date.now() && Number.isFinite(row[0]) && Number.isFinite(row[1]) ? row : null;
  }
  // What was recorded wins; a ride or a flight planned between two places also
  // tells how they are joined.
  function modeOf(row, from, to, direct) {
    const item = to.mark?.item, got = Model.modeOf(item || {}, direct); if (!got.assumed) return got.mode;
    const list = row.day.items, end = item ? list.indexOf(item) : list.length, start = from.mark?.item ? list.indexOf(from.mark.item) : -1, between = list.slice(start + 1, Math.max(start + 1, end));
    return between.some(G.isFlight) ? 'flight' : between.some(G.isRide) ? 'transit' : got.mode;
  }
  function isPinned(row, from, to) {
    if ([from, to].some(end => end.found || end.preview || end.rough)) return false;
    const list = row.marks, start = from.mark ? list.findIndex(mark => mark.id === from.mark.id) : -1, end = to.mark ? list.findIndex(mark => mark.id === to.mark.id) : list.length;
    return !list.slice(start + 1, Math.max(start + 1, end)).some(mark => !mark.at);
  }
  function legOf(row, from, to) {
    const direct = R.distance(from, to); if (!(direct > Model.SAME_KM)) return null;
    const mode = modeOf(row, from, to, direct), key = keyOf(mode, from, to), got = mode === 'flight' ? null : known(key);
    return { from, to, direct, mode, key, date: row.day.date, time: from.mark?.item?.endTime || from.mark?.item?.time || '', walkKm: got?.[0] || 0, rideKm: got?.[1] || 0, flightKm: mode === 'flight' ? direct : 0, source: mode === 'flight' ? 'air' : got?.[2] || '', shape: got?.[4] || '', pinned: isPinned(row, from, to), pending: mode !== 'flight' && !got };
  }
  const isGuess = leg => leg.source === 'straight' || leg.source === 'road' && leg.mode === 'transit';

  /* ---- The trip in numbers ---- */
  function of(view, route = glance.routes.routesOf(view)) {
    const days = route.days.map(row => {
      const legs = row.stops.slice(1).map((to, i) => legOf(row, row.stops[i], to)).filter(Boolean), sum = key => legs.reduce((total, leg) => total + leg[key], 0);
      const walkMin = row.day.items.reduce((total, item, i) => total + (i ? G.legsTo(item).filter(leg => leg.trans === 'walk').reduce((all, leg) => all + leg.duration, 0) : 0), 0);
      const airMin = row.day.items.reduce((total, item, i) => total + (i ? G.legsTo(item).filter(leg => ['flight', 'etc'].includes(leg.trans)).reduce((all, leg) => all + leg.duration, 0) : 0), 0);
      return { index: row.index, day: row.day, stops: row.stops, legs, walkKm: sum('walkKm'), rideKm: sum('rideKm'), km: sum('walkKm') + sum('rideKm'), guessKm: legs.filter(isGuess).reduce((total, leg) => total + leg.walkKm + leg.rideKm, 0), pending: legs.filter(leg => leg.pending).length, walkMin, rideMin: Math.max(0, row.day.move - walkMin - airMin) };
    });
    const total = key => days.reduce((sum, day) => sum + day[key], 0), legs = days.flatMap(day => day.legs);
    return { days, km: total('km'), walkKm: total('walkKm'), rideKm: total('rideKm'), guessKm: total('guessKm'), walkMin: total('walkMin'), rideMin: total('rideMin'), pending: total('pending'), count: legs.length, missing: route.missing, flights: flightsOf(legs) };
  }
  // The way out and the way back are one line between the same two airports.
  function flightsOf(legs) {
    const port = Airports.find, rows = [], seen = new Set();
    const add = (from, to, km) => { const same = rows.find(row => row.from.name === from.name && row.to.name === to.name || row.from.name === to.name && row.to.name === from.name); if (same) same.km += km; else rows.push({ from, to, km }); };
    const flown = legs.filter(leg => leg.mode === 'flight');
    for (const leg of flown) add(port(leg.from.name) || { code: '', name: leg.from.name }, port(leg.to.name) || { code: '', name: leg.to.name }, leg.direct);
    // Without airports in the plan, the tickets still know where they fly.
    if (!flown.length) for (const row of M.reservationOccurrences(state)) {
      if (row.type !== 'transport' || !(row.transportKind === 'flight' || !row.transportKind && /항공|비행|flight/i.test(row.title || ''))) continue;
      const from = port(row.from), to = port(row.to), once = from && to && `${row.date}|${from.code}|${to.code}`;
      // Two tickets for one flight are still one flight.
      if (once && from.code !== to.code && !seen.has(once)) { seen.add(once); add(from, to, R.distance(from, to)); }
    }
    return rows;
  }
  function status(sum) {
    if (!sum.pending) return glance.routes.looking() && !sum.count ? 'loading' : 'ready';
    if (!agreed().has(state.id)) return 'start';
    if (failed?.trip === state.id) return 'error';
    return navigator.onLine === false && !job ? 'error' : 'loading';
  }
  // A leg on the map as { points, ride }, or null while only a curve is known.
  const drawn = new Map();
  function path(row, leg) {
    const mode = modeOf(row, leg.from, leg.to, R.distance(leg.from, leg.to)); if (mode === 'flight') return null;
    const got = known(keyOf(mode, leg.from, leg.to)), shape = got?.[4]; if (!shape) return null;
    if (!drawn.has(shape)) { let points = []; try { points = Model.decode(shape, 5); } catch (_) { /* An unreadable shape is no shape. */ } drawn.set(shape, points.length > 1 && points.every(R.valid) ? points : null); if (drawn.size > 400) drawn.delete(drawn.keys().next().value); }
    const points = drawn.get(shape); return points && { points: [leg.from, ...points, leg.to], ride: got[1] > 0 };
  }

  /* ---- Asking ---- */
  const redraw = () => { clearTimeout(soon); soon = 0; glance.workspace.render(); window.dispatchEvent(new Event('triplog:places')); };
  const later = () => { soon ||= setTimeout(redraw, 350); };
  function keep() { const now = Date.now(); ways = new Map([...kept()].filter(([, row]) => row[3] > now).slice(-LIMIT)); write(KEPT, [...ways]); }
  function tick(view) {
    if (job && job.trip !== state.id) { job.stop.abort(new Error('trip changed')); job = null; }
    if (job || !agreed().has(state.id) || failed?.trip === state.id || navigator.onLine === false) return;
    glance.routes.seek(view);
    // While places are still being looked up, only ways between pinned ones.
    const sum = of(view), groups = groupsOf(sum, glance.routes.looking()); if (groups.length) queueMicrotask(() => run(groups, sum.days.some(day => day.legs.some(leg => !leg.pending && leg.mode !== 'flight'))));
  }
  function groupsOf(sum, pinned) {
    const seen = new Set();
    return sum.days.map(day => day.legs.filter(leg => leg.pending && (!pinned || leg.pinned) && !seen.has(leg.key) && seen.add(leg.key)).map(leg => ({ key: leg.key, a: { lat: leg.from.lat, lon: leg.from.lon }, b: { lat: leg.to.lat, lon: leg.to.lon }, direct: leg.direct, mode: leg.mode, date: leg.date, time: leg.time }))).filter(legs => legs.length);
  }
  async function run(groups, some) {
    if (job || !agreed().has(state.id)) return;
    const own = job = { trip: state.id, stop: new AbortController() }; let answers = 0;
    try {
      await Routes.measure(groups, Routes.router({ shapes: true, signal: own.stop.signal }), { onLeg(leg) {
        if (own.stop.signal.aborted) return;
        // Nothing answered at all: not a distance worth keeping.
        if (leg.source === 'straight' && leg.failed) return;
        answers++;
        const shape = leg.path?.length > 1 ? Model.encode(Model.simplify(leg.path)) : '', fresh = leg.failed ? DAY / 24 : leg.estimated ? 7 * DAY : 180 * DAY;
        kept().set(leg.key, [+(leg.walkKm || 0).toFixed(3), +(leg.rideKm || 0).toFixed(3), leg.source, Date.now() + fresh, shape]);
        later();
      } });
      const lost = groups.flat().filter(leg => leg.source === 'straight' && leg.failed);
      // One leg without an answer is guessed for an hour; none at all is a failure.
      if (lost.length && (answers || some)) for (const leg of lost) kept().set(leg.key, [+(leg.walkKm || 0).toFixed(3), +(leg.rideKm || 0).toFixed(3), 'straight', Date.now() + DAY / 24, '']);
      else if (lost.length) failed = { trip: own.trip };
    } catch (_) { if (!own.stop.signal.aborted) failed = { trip: own.trip }; }
    if (answers || some) keep();
    if (job === own) { job = null; redraw(); }
  }
  function start(view) {
    agreed().add(state.id); write(AGREED, [...agreed()].slice(-100)); failed = null;
    tick(view); redraw();
  }
  // Stopping also takes the agreement back, so nothing more is sent.
  function stop() { agreed().delete(state.id); write(AGREED, [...agreed()]); job?.stop.abort(new Error('stopped')); job = null; keep(); redraw(); }
  window.addEventListener('online', () => { if (failed) { failed = null; redraw(); } });

  window.TripLog.register('features.glance.distance', { of, status, path, tick, start, stop, isGuess });
})();
