(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('../../shared/itinerary-order') : root.TripLog.shared.itineraryOrder, node ? require('./place-match') : root.TripLog.services.maps.placeMatch);
  if (node) module.exports = api;
  root.TripLog?.register('services.maps.distanceModel', api);
})(typeof window === 'undefined' ? globalThis : window, function (Order, Places) {
  'use strict';
  // How far a trip goes, leg by leg. Pure, and shared by the app and the command
  // line; asking the route servers is left to distance-routes.js.
  const { distance } = Places;
  // Without a recorded way to travel: on foot below this, by air above that.
  const WALK_KM = 1.5, FLIGHT_KM = 700, SAME_KM = .03, DAY = 86400000;
  const number = value => value === null || value === undefined || value === '' ? NaN : Number(value);
  const valid = at => Boolean(at) && Number.isFinite(at.lat) && Number.isFinite(at.lon) && Math.abs(at.lat) <= 90 && Math.abs(at.lon) <= 180 && !(at.lat === 0 && at.lon === 0);
  const pointOf = item => { const at = { lat: number(item.lat), lon: number(item.lon) }; return valid(at) ? at : null; };
  const round = km => Math.round(km * 100) / 100;

  function modeOf(item, km) {
    const used = new Set([...(item.transits || []).map(part => part?.trans), item.trans].filter(mode => mode && mode !== 'none'));
    if (used.has('flight') || used.has('etc')) return { mode: 'flight', assumed: false };
    if (['train', 'subway', 'bus', 'tram', 'ferry'].some(mode => used.has(mode))) return { mode: 'transit', assumed: false };
    if (used.has('car') || used.has('taxi')) return { mode: 'car', assumed: false };
    if (used.has('walk')) return { mode: 'walk', assumed: false };
    return { mode: km < WALK_KM ? 'walk' : km > FLIGHT_KM ? 'flight' : 'transit', assumed: true };
  }
  /* Legs join the places in order. A place without a position is passed over,
     and the way from one day's last place to the next day's first belongs to the
     earlier day, so a hotel left out of the evening is still walked back to. */
  function plan(items, positions, { date } = {}) {
    const dated = Order.sort(items).filter(item => /^\d{4}-\d{2}-\d{2}$/.test(item.date || '')), days = new Map(), missing = [];
    let last = null;
    for (const item of dated) {
      if (!days.has(item.date)) days.set(item.date, { date: item.date, places: 0, legs: [] });
      const at = positions.get(item.id);
      if (!at) { missing.push({ id: item.id, date: item.date, place: item.place }); continue; }
      days.get(item.date).places++;
      if (last) {
        const direct = distance(last.at, at), overnight = last.item.date !== item.date;
        if (direct > SAME_KM) days.get(last.item.date).legs.push({ from: last.item.place, to: item.place, a: last.at, b: at, direct, date: last.item.date, time: last.item.endTime || last.item.time || '', ...modeOf(item, direct), ...(overnight ? { overnight: true } : {}), ...(last.at.rough || at.rough ? { approximate: true } : {}) });
      }
      last = { item, at };
    }
    const wanted = row => !date || row.date === date;
    return { days: [...days.values()].filter(wanted), missing: missing.filter(wanted) };
  }
  function decode(text, precision = 6) {
    const points = [], scale = 10 ** precision; let index = 0, lat = 0, lon = 0;
    const next = () => { let shift = 0, value = 0, byte; do { byte = text.charCodeAt(index++) - 63; if (!(byte >= 0)) throw new Error('bad polyline'); value += (byte & 31) * 2 ** shift; shift += 5; } while (byte >= 32); return value % 2 ? -(value + 1) / 2 : value / 2; };
    while (index < text.length) { lat += next(); lon += next(); points.push({ lat: lat / scale, lon: lon / scale }); }
    return points;
  }
  function encode(points, precision = 5) {
    const scale = 10 ** precision; let text = '', last = [0, 0];
    for (const { lat, lon } of points) [lat, lon].forEach((value, i) => {
      const whole = Math.round(value * scale), step = whole - last[i]; last[i] = whole;
      let left = step < 0 ? -step * 2 - 1 : step * 2;
      while (left >= 32) { text += String.fromCharCode(left % 32 + 95); left = Math.floor(left / 32); }
      text += String.fromCharCode(left + 63);
    });
    return text;
  }
  // Drops the points a map would not miss: those within `slack` km of the line.
  function simplify(points, slack = .012) {
    if (points.length < 3) return points;
    const k = Math.cos(points[0].lat * Math.PI / 180) * 111.2, xy = points.map(point => [point.lon * k, point.lat * 111.2]), keep = new Uint8Array(points.length), jobs = [[0, points.length - 1]];
    keep[0] = keep[points.length - 1] = 1;
    while (jobs.length) {
      const [from, to] = jobs.pop(), [ax, ay] = xy[from], dx = xy[to][0] - ax, dy = xy[to][1] - ay, size = dx * dx + dy * dy; let far = slack, at = 0;
      for (let i = from + 1; i < to; i++) { const t = size ? Math.max(0, Math.min(1, ((xy[i][0] - ax) * dx + (xy[i][1] - ay) * dy) / size)) : 0, off = Math.hypot(xy[i][0] - ax - t * dx, xy[i][1] - ay - t * dy); if (off > far) { far = off; at = i; } }
      if (at) { keep[at] = 1; jobs.push([from, at], [at, to]); }
    }
    return points.filter((_, i) => keep[i]);
  }
  const lengthOf = points => points.slice(1).reduce((sum, point, i) => sum + distance(points[i], point), 0);
  /* Published shapes sometimes run down a siding and back. Such a detour turns
     round away from any stop and retraces itself, on rails perhaps along the
     next track; a train that really reverses does so at a station. Roads fold
     back on themselves, so there the two ways must all but touch. */
  const SPUR = .1, STEP = .02, AT_STOP = .12, ASIDE = { rail: .08, road: .025 }, ON_ROAD = new Set(['BUS', 'COACH', 'TRAM', 'CABLE_CAR', 'ODM', 'FLEX', 'CAR']);
  function withoutSpurs(points, stops = [], aside = ASIDE.rail) {
    let path = points.filter((point, i) => !i || distance(points[i - 1], point) > 0);
    for (let from = 1; from < path.length - 1;) {
      const run = [0]; for (let i = 1; i < path.length; i++) run.push(run[i - 1] + distance(path[i - 1], path[i]));
      // The place `km` along the path, looking outwards from point i.
      const along = (i, km, way) => {
        const aim = run[i] + way * km; if (aim < 0 || aim > run.at(-1)) return null;
        while (way < 0 ? run[i] > aim : run[i] < aim) i += way;
        const j = i - way, part = (aim - run[j]) / (run[i] - run[j] || 1);
        return { i, lat: path[j].lat + (path[i].lat - path[j].lat) * part, lon: path[j].lon + (path[i].lon - path[j].lon) * part };
      };
      let cut = null;
      for (let i = from; i < path.length - 1 && !(cut && run[i] - run[cut.at] > 2 * aside); i++) {
        let back = null, ahead = null, reach = 0;
        for (let km = STEP; ; km += STEP) { const a = along(i, km, -1), b = along(i, km, 1); if (!a || !b || distance(a, b) > aside) break; back = a; ahead = b; reach = km; }
        if (reach >= SPUR && !(cut?.reach >= reach) && (path[i].cut || !stops.some(stop => distance(stop, path[i]) < AT_STOP))) cut = { at: i, back, ahead, reach };
      }
      if (!cut) break;
      from = Math.max(1, cut.back.i - 10);
      path = [...path.slice(0, cut.back.i), ...[cut.back, cut.ahead].map(({ lat, lon }) => ({ lat, lon, cut: true })), ...path.slice(cut.ahead.i)];
    }
    return path;
  }
  // The quickest journey of an answer, or null when there is none to measure.
  function journey(answer) {
    const best = (Array.isArray(answer?.itineraries) ? answer.itineraries : []).filter(row => row?.legs?.some(leg => leg.mode !== 'WALK')).sort((a, b) => a.duration - b.duration)[0];
    if (!best) return null;
    let walkKm = 0, rideKm = 0; const lines = [], path = [];
    for (const leg of best.legs) {
      const points = leg.legGeometry?.points ? withoutSpurs(decode(leg.legGeometry.points, leg.legGeometry.precision ?? 6), [leg.from, ...(leg.intermediateStops || []), leg.to].filter(valid), ON_ROAD.has(leg.mode) ? ASIDE.road : ASIDE.rail) : [], shape = lengthOf(points);
      path.push(...points);
      if (leg.mode === 'WALK') { walkKm += Number.isFinite(leg.distance) ? leg.distance / 1000 : shape; continue; }
      if (!shape) return null;
      rideKm += shape; lines.push({ line: String(leg.routeShortName || leg.mode).slice(0, 60), from: String(leg.from?.name || '').slice(0, 80), to: String(leg.to?.name || '').slice(0, 80), km: round(shape) });
    }
    return { walkKm, rideKm, lines, path };
  }
  /* Timetables cover the coming weeks only, so another date is asked for as the
     same weekday soon. The hour comes from the longitude: close enough to tell
     day from night. */
  function departure({ date, time, a }, now = Date.now()) {
    const [hour, minute] = /^\d{2}:\d{2}$/.test(time) ? time.split(':').map(Number) : [10, 0];
    let at = Date.parse(`${date}T00:00:00Z`) + (hour * 60 + minute) * 60000 - Math.round(a.lon / 15) * 3600000;
    const ahead = at - now;
    if (ahead < 0 || ahead > 30 * DAY) { const weeks = Math.ceil((now - at) / (7 * DAY)); at += weeks * 7 * DAY; }
    return new Date(at).toISOString().replace(/\.\d+Z$/, 'Z');
  }
  function summarize(days, missing) {
    const add = rows => { const sum = key => round(rows.reduce((total, row) => total + (row[key] || 0), 0)); return { km: sum('km'), walkKm: sum('walkKm'), rideKm: sum('rideKm'), flightKm: sum('flightKm'), estimatedKm: sum('estimatedKm') }; };
    const rows = days.map(day => {
      const legs = day.legs.map(({ a, b, direct, date, time, path, failed, walkKm = 0, rideKm = 0, flightKm = 0, ...leg }) => { const km = walkKm + rideKm + flightKm; return { ...leg, straightKm: round(direct), walkKm, rideKm, flightKm, km, estimatedKm: leg.estimated ? km : 0 }; });
      return { date: day.date, places: day.places, ...add(legs), legs: legs.map(({ estimatedKm, ...leg }) => ({ ...leg, walkKm: round(leg.walkKm), rideKm: round(leg.rideKm), flightKm: round(leg.flightKm), km: round(leg.km) })) };
    });
    return { total: add(rows), days: rows, missing };
  }
  return Object.freeze({ WALK_KM, FLIGHT_KM, SAME_KM, valid, pointOf, modeOf, plan, decode, encode, simplify, withoutSpurs, lengthOf, journey, departure, summarize, distance });
});
