(function (root, factory) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./model') : root.TripLog.features.glance.model);
  if (node) module.exports = api;
  root.TripLog?.register('features.glance.routeModel', api);
})(typeof window === 'undefined' ? globalThis : window, function (G) {
  'use strict';
  // Where each day goes, as points and curves. Pure: the caller looks up the
  // coordinates. Curves only join places; ways that follow roads and rails come
  // from distance.js.
  const RAD = Math.PI / 180, TILE = 512, clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const valid = point => point && Number.isFinite(point.lat) && Number.isFinite(point.lon) && Math.abs(point.lat) <= 85 && Math.abs(point.lon) <= 180 && !(point.lat === 0 && point.lon === 0);
  function distance(a, b) {
    const dLat = (b.lat - a.lat) * RAD, dLon = (b.lon - a.lon) * RAD, h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
    return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  const world = ({ lon, lat }) => [(lon + 180) / 360, (1 - Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)) / Math.PI) / 2];
  const unworld = ([x, y]) => ({ lon: x * 360 - 180, lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / RAD });

  // The same view a web map would show, so a drawing can stand in for it.
  function fit(points, { w, h, pad = 40, maxZoom = 14.5 } = {}) {
    const p = typeof pad === 'number' ? { top: pad, right: pad, bottom: pad, left: pad } : pad, at = points.map(world), xs = at.map(row => row[0]), ys = at.map(row => row[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), room = [Math.max(20, w - p.left - p.right), Math.max(20, h - p.top - p.bottom)];
    const scale = Math.min(room[0] / Math.max(1e-9, x1 - x0), room[1] / Math.max(1e-9, y1 - y0)), zoom = clamp(Math.log2(scale / TILE), 1, maxZoom), size = TILE * 2 ** zoom;
    const center = [(x0 + x1) / 2 + (p.right - p.left) / 2 / size, (y0 + y1) / 2 + (p.bottom - p.top) / 2 / size];
    return { center: unworld(center), zoom, w, h };
  }
  function projector(camera) {
    const size = TILE * 2 ** camera.zoom, [cx, cy] = world(camera.center);
    return point => { const [x, y] = world(point); return [(x - cx) * size + camera.w / 2, (y - cy) * size + camera.h / 2]; };
  }

  // A gentle bend, so the way out and the way back never hide each other.
  function arc(a, b, bend = .16, steps = 32) {
    const s = Math.cos((a.lat + b.lat) / 2 * RAD) || 1, X = (b.lon - a.lon) * s, Y = b.lat - a.lat, cx = (a.lon + b.lon) / 2 - Y * bend / s, cy = (a.lat + b.lat) / 2 + X * bend;
    return Array.from({ length: steps + 1 }, (_, i) => { const t = i / steps, u = 1 - t; return { lon: u * u * a.lon + 2 * u * t * cx + t * t * b.lon, lat: clamp(u * u * a.lat + 2 * u * t * cy + t * t * b.lat, -85, 85) }; });
  }

  // The same line in equal steps, however unevenly its points were placed.
  function along(points, steps) {
    const run = [0]; for (let i = 1; i < points.length; i++) run.push(run[i - 1] + distance(points[i - 1], points[i]));
    const all = run.at(-1); if (!(all > 0)) return Array.from({ length: steps + 1 }, () => points[0]);
    let i = 1;
    return Array.from({ length: steps + 1 }, (_, n) => { const aim = all * n / steps; while (i < points.length - 1 && run[i] < aim) i++; const a = points[i - 1], b = points[i], t = clamp((aim - run[i - 1]) / (run[i] - run[i - 1] || 1), 0, 1); return { lon: a.lon + (b.lon - a.lon) * t, lat: a.lat + (b.lat - a.lat) * t }; });
  }

  // Points of the main area and the few far ones, such as an airport.
  function split(points) {
    if (points.length < 3) return { near: points, far: [] };
    const middle = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
    let best = null;
    // The point with the closest neighbours is a safer middle than an average.
    for (const point of points) { const spread = middle(points.map(other => distance(point, other))); if (!best || spread < best.spread) best = { point, spread }; }
    const limit = Math.max(4, best.spread * 3.2), near = points.filter(point => distance(best.point, point) <= limit);
    return { near, far: points.filter(point => !near.includes(point)) };
  }

  /* point(item) and home(stay) return { lat, lon } or null. */
  function build(view, { point, home, colors }) {
    const missing = [], beds = view.stays.map(stay => { const at = home(stay); if (!valid(at)) missing.push({ stay, name: stay.title }); return valid(at) ? { ...at, stay, name: stay.title, bed: true } : null; });
    // A nearby shop isn't a hotel. Only fold synthetic overnight endpoints
    // into a matching visit. Two real visits always keep their own numbers.
    const asleep = mark => beds.find(bed => bed && (
      mark.item.linkedReservationId && mark.item.linkedReservationId === bed.stay.booking?.id ||
      mark.item.theme === 'lodging' && distance(bed, mark.at) < .08));
    const bedOn = (index, night) => beds.find((bed, i) => bed && view.stays[i].from <= (night ? index : index - 1) && view.stays[i].last >= (night ? index : index - 1)) || null;
    const here = G.here(view), order = view.days.flatMap(day => G.marks(day).map(row => row.id)), now = order.indexOf(here);
    const days = view.days.map(day => {
      const marks = G.marks(day).map((mark, i) => { const at = mark.item && point(mark.item); if (!valid(at)) missing.push({ item: mark.item, name: mark.name, date: day.date }); return { ...mark, no: i + 1, at: valid(at) ? at : null, here: Boolean(here) && mark.id === here }; });
      const start = marks.length || !day.past ? bedOn(day.index, false) : null, end = bedOn(day.index, true), stops = [];
      for (const mark of marks) if (mark.at) {
        const bed = asleep(mark);
        stops.push({ ...mark.at, mark, name: mark.name, ...(bed ? { bed: true, stay: bed.stay } : {}) });
      }
      if (start && marks.length && stops[0]?.stay !== start.stay) stops.unshift(start);
      if (end && marks.length && stops.at(-1)?.stay !== end.stay) stops.push(end);
      const passed = mark => view.phase === 'after' || day.past || day.today && now >= 0 && order.indexOf(mark.id) <= now;
      const legs = stops.slice(1).map((to, i) => ({ from: stops[i], to, done: to.mark ? passed(to.mark) : day.past || view.phase === 'after', bend: [.15, -.13, .19, .11, -.17][(day.index + i) % 5] * (distance(stops[i], to) > 60 ? .6 : 1) }))
        .filter(({ from, to }) => !from.rough && !to.rough && (to.mark?.no ?? marks.length + 1) === (from.mark?.no ?? 0) + 1 && distance(from, to) > .001);
      return { day, index: day.index, color: colors[day.index % colors.length], marks, stops, legs, end };
    });
    return { days, beds: beds.filter(Boolean), missing, points: days.flatMap(row => row.stops) };
  }
  return Object.freeze({ valid, distance, fit, projector, arc, along, split, build });
});
