(() => {
  'use strict';
  // Routes over a street map: the drawing on top belongs to this file and uses
  // the same camera as the map, so it also stands alone while there is no map.
  const K = window.TripLog.ui.kit, { C, ic } = K, { text } = window.TripLog.ui.markup;
  const glance = window.TripLog.features.glance, { model: G, routeModel: R, timetable: T, tray, board: { badge, COLORS }, map: Street } = glance;
  // The real way when it is known, else a curve that only joins the places.
  const wayOf = (row, leg, steps) => { const path = glance.distance.path(row, leg); return path ? R.along(path.points, steps) : R.arc(leg.from, leg.to, leg.bend, steps); };
  const n1 = value => Math.round(value * 10) / 10, mix = (color, k = .66) => `#${[1, 3, 5].map(i => Math.round(parseInt(color.slice(i, i + 2), 16) * (1 - k) + parseInt('FBFAF4'.slice(i - 1, i + 1), 16) * k).toString(16).padStart(2, '0')).join('')}`;
  const hm = value => `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;

  /* ---- Coordinates: saved with the stop, or looked up once on this device ---- */
  // Answers of the earlier version could be another place of a like name.
  const FOUND = 'triplog.routePlaces.v6', DAY = 86400000, previews = new Map(), attempted = new Set();
  let found = null, looking = '', job = null, pause = 0, soon = 0, retries = 0, preferred = '';
  function lookups() {
    if (!found) try {
      found = new Map(JSON.parse(localStorage.getItem(FOUND) || '[]'));
      for (const version of [2, 3, 4, 5]) localStorage.removeItem('triplog.routePlaces.v' + version);
    } catch (_) { found = new Map(); }
    return found;
  }
  const keep = () => { try { localStorage.setItem(FOUND, JSON.stringify([...lookups()].slice(-600))); } catch (_) { /* Kept for this visit. */ } };
  const clean = value => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const address = stay => stay.booking.location || stay.booking.address || '';
  // Keep identical names independent and preserve case-sensitive link IDs.
  const placeKey = item => JSON.stringify([state.id, clean(state.city), clean(state.country), state.countryCode, item.id, item.date, item.theme,
    clean(item.place), clean(item.location), item.mapQuery || '', ...[item.place, item.location].filter(v => /https?:\/\//i.test(v))]);
  const stayKey = stay => placeKey({ id: 'stay:' + stay.booking.id, place: stay.title, location: address(stay) });
  function saved(key) {
    const row = lookups().get(key);
    if (!row || typeof row !== 'object' || !R.valid(row) || !(Date.now() < row.until)) return null;
    return { lat: row.lat, lon: row.lon, rough: row.rough, found: true, confirmed: row.confirmed };
  }
  // A second visit may use the first visit's explicit pin only with strong
  // identity evidence. Chain names by themselves are never an identity.
  function repeatedPoint(item) {
    const id = getRouteGooglePlaceId(item), name = clean(item.place), address = clean(item.location);
    const precise = name && address && address !== name && (/\d/.test(address) || /^https?:\/\//.test(address));
    if (!id && !precise) return null;
    let found = null;
    for (const other of state.itineraryItems || []) {
      if (other.id === item.id || isGoogleSearchOnlyItem(other) || other.coordinateSource === 'google-places') continue;
      if (other.coordinateSignature && !hasMatchingCoordinateSignature(other)) continue;
      if (id ? getRouteGooglePlaceId(other) !== id : name !== clean(other.place) || item.location !== other.location) continue;
      const pin = extractLatLngFromItineraryItem(other) || (other.coordinateSource === 'coordinate-text' && getItemLatLng(other));
      if (!R.valid(pin)) continue;
      if (found && R.distance(found, pin) > .025) return null;
      found = pin;
    }
    return found;
  }
  function confirmedPoint(item) {
    const pin = repeatedPoint(item);
    if (pin) return pin;
    const row = saved(placeKey(item));
    return row?.confirmed && !row.rough ? row : null;
  }
  function point(item) {
    const at = getBestRouteCoordinates(item, { requireSignature: Boolean(item.coordinateSignature) });
    if (R.valid(at)) return at;
    const key = placeKey(item);
    return saved(key) || previews.get(key);
  }
  function home(stay) {
    const linked = (state.itineraryItems || []).filter(item => item.linkedReservationId === stay.booking.id || item.theme === 'lodging' && clean(item.place) === clean(stay.title));
    for (const item of linked) { const at = point(item); if (at) return at; }
    return saved(stayKey(stay)) || previews.get(stayKey(stay));
  }
  const routesOf = view => R.build(view, { point, home, colors: COLORS });
  const redraw = () => { clearTimeout(soon); soon = 0; glance.workspace.render(); window.dispatchEvent(new Event('triplog:places')); };
  // What still has no place on the map, the day on screen first.
  function wanted(view, first = null, wishes = []) {
    const route = routesOf(view);
    const entry = (item, group) => {
      const marks = route.days.find(row => row.day.date === group)?.marks || [];
      const index = marks.findIndex(mark => mark.id === item.id);
      const known = mark => mark.at && !mark.at.rough && !mark.at.preview;
      const adjacent = index < 0 ? [] : [marks.slice(0, index).findLast(known), marks.slice(index + 1).find(known)].filter(Boolean);
      // Imported Google search text is often just the name plus the city.
      // Don't pass it off as an independent address or geocode it a second time.
      const queryOnly = isGoogleSearchOnlyItem(item) && item.place && clean(item.location) === clean(item.mapQuery)
        && [state.city, state.country, [state.city, state.country].join(' ')].some(suffix => clean(item.location) === clean([item.place, suffix].join(' ')));
      return { key: placeKey(item), name: item.place, location: queryOnly ? '' : item.location, link: item.mapQuery,
        group, theme: item.theme, order: index, friends: adjacent.map(mark => mark.at) };
    };
    const rows = route.missing.map(row => row.stay
      ? { key: stayKey(row.stay), name: row.stay.title, location: address(row.stay), group: view.dates[Math.max(0, row.stay.from)] || '' }
      : entry(row.item, row.date));
    for (const item of wishes) if (!point(item)) rows.push(entry(item, 'wish'));
    const seen = new Set(), day = first === null ? '' : view.dates[first];
    return rows.filter(row => row.name || row.location).map(row => ({ ...row, name: row.name || row.location, link: [row.link, row.location, row.name].find(value => /https?:\/\//i.test(String(value || ''))) || '' })).filter(row => !seen.has(row.key) && seen.add(row.key)).sort((a, b) => Number(b.group === day) - Number(a.group === day));
  }
  const tried = row => { const at = lookups().get(row.key); return typeof at === 'number' && Date.now() - at < DAY / 96; };
  async function lookUp(rows, quiet = false) {
    if (!rows.length || looking) return;
    const trip = looking = state.id, run = job = new AbortController(), hits = new Set(); redraw();
    let failed = false;
    try {
      const result = await window.TripLog.services.maps.placeFinder.find(rows, { signal: run.signal, priority: () => preferred, onFound: (key, at) => {
        if (state.id !== trip) { run.abort(); return; }
        previews.delete(key);
        if (at?.preview) previews.set(key, at);
        else if (at) {
          lookups().delete(key);
          const ttl = at.rough ? DAY / 24 : at.confirmed ? 30 * DAY : DAY;
          lookups().set(key, { ...at, until: Date.now() + ttl });
          hits.add(key);
        }
        if (!soon) soon = setTimeout(() => { keep(); redraw(); }, 60);
      } });
      failed = result.failed;
    } catch (_) { failed = true; }
    previews.clear(); looking = ''; job = null; if (state.id !== trip) { redraw(); return; }
    // Keep manual correction available even during provider retry backoff.
    attempted.clear();
    for (const row of rows) if (!hits.has(row.key)) attempted.add(row.key);
    if (failed) {
      const wait = 15000 * 2 ** Math.min(retries, 5);
      pause = Date.now() + wait;
      if (retries++ < 5) setTimeout(redraw, wait + 200);
    } else {
      retries = pause = 0;
      for (const key of attempted) lookups().set(key, Date.now());
    }
    keep(); redraw();
    if (!quiet) showToast(failed && !hits.size ? { title: '위치 찾기 실패', note: '연결 확인', icon: 'alert', tone: 'yellow' } : hits.size ? { title: `위치 ${hits.size}곳 찾음`, icon: 'pin', tone: 'pink' } : { title: '찾은 위치 없음', note: '지도 링크로 지정', icon: 'pin', tone: 'pink' });
  }
  // Runs by itself when a map opens, so nobody has to ask for it.
  function seek(view, first = null, wishes = []) {
    preferred = view.dates[first] || '';
    if (looking && looking !== state.id) job?.abort();
    if (looking || !navigator.onLine || Date.now() < pause) return;
    const rows = wanted(view, first, wishes).filter(row => !tried(row)); if (rows.length) queueMicrotask(() => lookUp(rows, true));
  }
  // The button: search once more, or choose the place by hand when that failed.
  function findNow(view, first = null) {
    const rows = wanted(view, first), left = routesOf(view).missing.filter(row => row.item && (first === null || row.date === view.dates[first]));
    const item = left.find(row => {
      const key = placeKey(row.item);
      return attempted.has(key) || tried({ key }) || !navigator.onLine;
    })?.item;
    if (item && canWriteItinerary()) {
      const savedItem = findItineraryItem(item.id);
      if (savedItem) {
        const { form, editor } = window.TripLog.features.itinerary;
        editor.open(form.draftOfItem(savedItem), { find: true });
        return;
      }
    }
    lookUp(rows);
  }

  /* ---- What is drawn on top ---- */
  const at = (w, h, html, z = 2, style = '') => ({ w, h, z, html: `<div class="row ctr" style="width:${w}px;height:${h}px;${style}">${html}</div>` });
  const halo = 'text-shadow:-1.5px 0 #fff,1.5px 0 #fff,0 -1.5px #fff,0 1.5px #fff,1px 1px #fff,-1px -1px #fff,1px -1px #fff,-1px 1px #fff';
  const dot = (color, z, rough = false) => at(z, z, `<span class="w100 bg-white" style="height:100%;border-radius:50%;border:3px ${rough ? 'dashed' : 'solid'} ${color}"></span>`, 2);
  const bed = z => at(z, z, `<span class="row ctr w100 bg-lilac" style="height:100%;border-radius:50%;border:2px solid ${C.ink};box-shadow:0 2.5px 0 ${C.ink}">${ic('bed', Math.round(z * .58), 'white')}</span>`, 5);
  const measure = (value, size) => Math.ceil([...value].reduce((sum, char) => sum + (/[\u1100-\uffdc]/.test(char) ? .9 : .6), 0) * size) + 4;
  const clip = (value, limit) => [...value].length > limit ? `${[...value].slice(0, limit - 1).join('')}…` : value;
  const label = (name, size, color = C.ink, align = 'center') => { const word = clip(name, 12), w = measure(word, size); return { w, h: 17, z: 4, html: `<span class="w8 nw" style="display:block;width:${w}px;text-align:${align};font-size:${size}px;line-height:17px;color:${color};${halo}">${text(word)}</span>` }; };
  const scene = (art, w, opacity = 1) => ({ w, h: Math.round(w * .583), z: 3, html: `<span style="display:block;opacity:${opacity};filter:drop-shadow(1.5px 0 #fff) drop-shadow(-1.5px 0 #fff) drop-shadow(0 1.5px #fff) drop-shadow(0 -1.5px #fff)">${T.picture(art, w)}</span>` });
  const sign = stop => !stop.mark ? { icon: 'bed', tone: 'lilac' } : stop.mark.art === 'airport' ? { icon: 'plane', tone: 'sky' } : stop.mark;
  const arrow = turn => `<svg class="tk-svg" width="13" height="13" viewBox="0 0 13 13" fill="none" aria-hidden="true" style="transform:rotate(${Math.round(turn)}deg)"><path d="M1.5 6.5h9M6.5 2l4.5 4.5-4.5 4.5" stroke="${C.ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  // Rows: { ll, dx, dy, w, h, z, html } around a place, or { edge } at the rim.
  function compose(route, view, { w, h, camera, big, only = null, hot = null, still = false, small = false, block = [], own = null }) {
    const toScreen = R.projector(camera), rows = [], taken = [...block], days = only === null ? route.days : route.days.filter(row => row.index === only);
    const inside = ([x, y], m = 0) => x >= m && y >= m && x <= w - m && y <= h - m, box = (x, y, bw, bh, m = 2) => [x - bw / 2 - m, y - bh / 2 - m, x + bw / 2 + m, y + bh / 2 + m];
    const free = next => next[0] >= 4 && next[1] >= 4 && next[2] <= w - 4 && next[3] <= h - 4 && taken.every(row => next[2] <= row[0] || next[0] >= row[2] || next[3] <= row[1] || next[1] >= row[3]);
    const put = (ll, part, dx = 0, dy = 0, claim = true) => { const [x, y] = toScreen(ll); rows.push({ ll, dx, dy, ...part }); if (claim) taken.push(box(x + dx, y + dy, part.w, part.h)); };
    const tone = row => hot === null || hot === row.index ? row.color : mix(row.color), word = row => hot === null || hot === row.index ? C.ink : '#6B7488';
    const font = small ? 11.5 : big ? 15 : 13, pic = big ? 96 : 66, bedSize = big ? 44 : 34, shownBeds = new Set(days.flatMap(row => row.stops.filter(stop => stop.bed).map(stop => stop.stay)));
    const visible = stop => inside(toScreen(stop), 6);

    const homes = route.beds.filter(row => shownBeds.has(row.stay) && visible(row));
    if (only === null) homes.forEach(row => put(row, bed(bedSize)));
    days.forEach(row => row.stops.forEach(stop => { if (!visible(stop) || stop.bed && !stop.mark) return; if (only === null) { if (!stop.bed) put(stop, dot(tone(row), big ? 14 : 11, stop.rough)); } }));

    /* One day: numbers in order, and a face where the traveler stands. */
    if (only !== null) days.forEach(row => row.stops.forEach(stop => {
      if (!visible(stop)) return;
      if (!stop.mark) { put(stop, bed(bedSize - 2)); return; }
      const z = big ? 34 : 26, gone = row.legs.find(leg => leg.to === stop)?.done || row.stops[0] === stop && (view.phase === 'after' || row.day.past || row.marks.some(mark => mark.here));
      const picked = own?.sel && own.sel === stop.mark.id, press = own?.pick ? (html, size) => `<button type="button" class="btn w100" data-act="pin" data-id="${text(stop.mark.id)}" aria-label="${text(stop.name)}" aria-pressed="${Boolean(picked)}" style="height:${size}px;border-radius:50%">${html}</button>` : html => html;
      if (picked) put(stop, at(z + 14, z + 14, press(`<span class="row ctr w100 disp bg-yellow" style="height:100%;border-radius:50%;border:2.5px solid ${C.ink};box-shadow:0 3px 0 ${C.ink};font-size:${Math.round((z + 14) * .5)}px;line-height:1">${stop.mark.no}</span>`, z + 14), 8));
      else if (stop.mark.here && !still) put(stop, at(z + 14, z + 14, press(K.face(glance.workspace.me(), z + 10, true), z + 14), 6));
      else put(stop, at(z, z, `<span class="row ctr w100 disp" style="height:100%;border-radius:50%;border:3px ${stop.rough ? 'dashed' : 'solid'} ${row.color};background:${gone ? '#F6D3E1' : '#fff'};font-size:${Math.round(z * .54)}px;line-height:1">${stop.mark.no}</span>`.replace(/^[\s\S]*$/, html => press(html, z)) + (own?.booked && stop.mark.booking ? `<span class="abs row ctr bg-white b" style="right:-9px;top:-9px;width:22px;height:22px;border-radius:7px">${ic('ticket', 16, 'mint')}</span>` : ''), 5));
    }));

    (own?.wishes || []).forEach(row => { if (visible(row)) put(row, at(big ? 40 : 34, big ? 40 : 34, `<button type="button" class="btn row ctr w100 bg-pink b" data-act="wish-pin" data-id="${text(row.id)}" aria-label="${text(row.name)}" style="height:100%;border-radius:50%;box-shadow:0 2.5px 0 ${C.ink}">${ic('heart', big ? 22 : 19, 'white')}</button>`), 6); });
    if (own?.here && visible(own.here)) put(own.here, at(26, 26, `<span class="row ctr w100" role="img" aria-label="내 위치" style="height:100%;border-radius:50%;background:#2879EF;border:4px solid #fff;box-shadow:0 0 0 1.5px ${C.ink},0 0 0 9px rgb(40 121 239 / .2)"></span>`, 9));
    if (own?.bare) return rows;

    /* The day of each line sits on its longest visible stretch. */
    if (only === null) days.forEach(row => {
      const z = big ? 34 : 28, options = row.legs.map(leg => wayOf(row, leg, 40).filter(p => inside(toScreen(p), z / 2 + 6))).filter(points => points.length > 2);
      const length = points => { const a = toScreen(points[0]), b = toScreen(points.at(-1)); return Math.hypot(a[0] - b[0], a[1] - b[1]); };
      for (const points of options.sort((a, b) => length(b) - length(a))) {
        const middle = Math.floor(points.length / 2), order = points.map((_, i) => i).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
        const spot = order.find(i => { const [x, y] = toScreen(points[i]); return free(box(x, y, z, z)); });
        if (spot === undefined) continue;
        put(points[spot], at(z, z, badge(row.day, z, big ? 17 : 14, { color: tone(row), ink: word(row) }), hot === row.index ? 6 : 5)); break;
      }
    });

    /* Places beyond the rim: a sign that points there. */
    const signs = [];
    days.forEach(row => row.legs.forEach(leg => {
      const from = visible(leg.from), to = visible(leg.to); if (from === to) return;
      const out = from ? leg.to : leg.from, points = wayOf(row, leg, 160).map(toScreen), run = from ? points : points.reverse(), rim = run.find(p => !inside(p)) || run.at(-1);
      const known = signs.find(sign => R.distance(sign.out, out) < 12);
      if (known) known.rims.push(rim); else signs.push({ out, rims: [rim], day: row.day });
    }));
    signs.slice(0, big ? 6 : 4).forEach(({ out, rims, day }) => {
      const rim = [0, 1].map(i => rims.reduce((sum, p) => sum + p[i], 0) / rims.length), target = toScreen(out), look = sign(out), name = clip(out.name, small ? 6 : 9), sw = measure(name, 13) + 52, sh = 32;
      // The averaged point can fall inside the map; slide along the nearest side.
      const [x0, y0] = [Math.min(w, Math.max(0, rim[0])), Math.min(h, Math.max(0, rim[1]))], side = [[y0, 'y', 0], [h - y0, 'y', h], [x0, 'x', 0], [w - x0, 'x', w]].sort((a, b) => a[0] - b[0])[0], alongX = side[1] === 'y', [mx, my] = alongX ? [x0, side[2]] : [side[2], y0];
      const spots = Array.from({ length: 27 }, (_, i) => Math.ceil(i / 2) * (i % 2 ? 14 : -14)).map(shift => [Math.min(w - sw / 2 - 8, Math.max(sw / 2 + 8, mx + (alongX ? shift : 0))), Math.min(h - sh / 2 - 8, Math.max(sh / 2 + 8, my + (alongX ? 0 : shift)))]);
      const spot = spots.find(([x, y]) => free(box(x, y, sw, sh, 0))); if (!spot) return;
      const turn = Math.atan2(target[1] - spot[1], target[0] - spot[0]) * 180 / Math.PI, body = `${ic(look.icon, 18, look.tone)}<span>${text(name)}</span>${arrow(turn)}`, css = `width:${sw}px;height:${sh}px;border-radius:16px;box-shadow:0 2.5px 0 ${C.ink}`;
      rows.push({ edge: spot, w: sw, h: sh, z: 6, html: still || only !== null ? `<span class="row ctr g6 bg-white b nw f13 w8" style="${css}">${body}</span>` : `<button type="button" class="btn row ctr g6 bg-white b nw f13 w8" data-gl="route" data-date="${day.date}" aria-label="${text(out.name)}, ${day.weekday}요일 동선 보기" style="${css}">${body}</button>` });
      taken.push(box(...spot, sw, sh));
    });

    if (only !== null && !still) days.forEach(row => {
      const next = row.legs.find(leg => !leg.done && leg.to.mark), minutes = next && G.legMinutes(next.to.mark.item), points = next && minutes ? wayOf(row, next, 20) : []; if (!points.length || !row.marks.some(mark => mark.here)) return;
      const legs = G.legsTo(next.to.mark.item), icon = { walk: 'walk', car: 'car', bus: 'bus', flight: 'plane' }[legs.reduce((a, b) => b.duration > a.duration ? b : a).trans] || 'train', cw = 68 + (minutes > 99 ? 8 : 0), [x, y] = toScreen(points[10]);
      for (const [dx, dy] of [[34, 26], [-34, 26], [34, -26], [-34, -26], [48, 0], [-48, 0]]) if (free(box(x + dx, y + dy, cw, 30, 0))) { put(points[10], at(cw, 30, `<span class="row ctr g4 w100 bg-yellow b nw disp" style="height:100%;border-radius:15px;font-size:16px;box-shadow:0 2.5px 0 ${C.ink}">${ic(icon, 18, 'white')}${minutes}분</span>`, 7), dx, dy); break; }
    });

    /* Names, and a picture for the main place of a day, wherever they fit. */
    homes.slice(0, only === null ? 4 : 0).forEach(row => { const part = label(row.name, font), gap = bedSize / 2 + 11, [x, y] = toScreen(row); for (const [dx, dy] of [[0, -gap], [0, gap + 2], [part.w / 2 + gap - 6, 0], [-part.w / 2 - gap + 6, 0]]) if (free(box(x + dx, y + dy, part.w, part.h, 0))) { put(row, part, dx, dy); break; } });
    const entries = days.flatMap(row => { const own = row.stops.filter(stop => stop.mark && visible(stop)), main = own.find(stop => stop.name === row.day.title) || own.find(stop => stop.mark.tone === 'mint') || own.find(stop => !stop.bed); return own.map(stop => ({ stop, row, main: only !== null || stop === main, first: hot === row.index })); })
      .sort((a, b) => b.first - a.first || b.main - a.main);
    let pictures = only !== null ? 9 : small ? 1 : big ? 5 : 3, names = only !== null ? 30 : big ? 16 : 7; const named = new Set();
    for (const { stop, row, main } of entries) {
      if (named.has(stop.name) || stop.bed && only === null) continue;
      const part = label(stop.name, font, word(row)), [x, y] = toScreen(stop), r = only !== null ? (big ? 24 : stop.mark.here ? 24 : 17) : 9, faded = hot !== null && hot !== row.index;
      // Beside the bed there is only room for a name.
      const crowded = only === null && homes.some(bed => { const b = toScreen(bed); return Math.hypot(b[0] - x, b[1] - y) < pic; });
      if (main && pictures > 0 && !crowded) {
        const image = scene(stop.mark.art, only !== null ? (big ? 108 : 74) : pic, faded ? .5 : 1), bw = Math.max(image.w, part.w), bh = image.h + 17;
        const spot = [[bw / 2 + r, 0], [-bw / 2 - r, 0], [0, -bh / 2 - r], [0, bh / 2 + r], [bw / 2 + r, -bh / 2], [-bw / 2 - r, -bh / 2], [bw / 2 + r, bh / 2], [-bw / 2 - r, bh / 2], [bw / 2 + r + 26, 0], [-bw / 2 - r - 26, 0], [bw / 2 + r + 14, -bh], [-bw / 2 - r - 14, -bh], [bw / 2 + r + 14, bh], [-bw / 2 - r - 14, bh]].find(([dx, dy]) => free(box(x + dx, y + dy, bw, bh, 1)));
        if (spot) { put(stop, image, spot[0], spot[1] - 8.5); put(stop, part, spot[0], spot[1] + image.h / 2 + .5); pictures--; named.add(stop.name); continue; }
      }
      if (names-- <= 0) break;
      const spot = [[part.w / 2 + r + 2, 0, 'left'], [0, r + 9, 'center'], [-part.w / 2 - r - 2, 0, 'right'], [0, -r - 9, 'center']].find(([dx, dy]) => free(box(x + dx, y + dy, part.w, part.h, 0)));
      if (spot) { put(stop, label(stop.name, font, word(row), spot[2]), spot[0], spot[1]); named.add(stop.name); }
    }
    return rows;
  }
  const pin = (row, toScreen) => { const [x, y] = row.edge || toScreen(row.ll); return [x + (row.dx || 0) - row.w / 2, y + (row.dy || 0) - row.h / 2]; };
  const pins = (rows, toScreen) => rows.map((row, i) => { const [x, y] = pin(row, toScreen); return `<div class="abs${row.edge ? ' gl-edge' : ''}" data-pin="${i}" style="left:0;top:0;width:${row.w}px;height:${row.h}px;z-index:${row.z};transform:translate(${n1(x)}px,${n1(y)}px)">${row.html}</div>`; }).join('');

  const lineRows = (route, { only = null, hot = null } = {}) => route.days.filter(row => only === null || row.index === only).sort((a, b) => (a.index === hot) - (b.index === hot))
    .flatMap(row => row.legs.map(leg => { const path = glance.distance.path(row, leg); return { color: hot === null || hot === row.index ? row.color : mix(row.color), next: only !== null && !leg.done ? 1 : 0, shift: path?.ride ? 1 : 0, points: path?.points || R.arc(leg.from, leg.to, leg.bend) }; }));
  const features = rows => ({ type: 'FeatureCollection', features: rows.map(row => ({ type: 'Feature', properties: { color: row.color, next: row.next, shift: row.shift }, geometry: { type: 'LineString', coordinates: row.points.map(p => [+p.lon.toFixed(6), +p.lat.toFixed(6)]) } })) });
  // Trains run on their own side, so the way out and the way back both show.
  function beside(points, by) {
    if (!by) return points;
    const list = points.filter((p, i) => !i || Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) > .5);
    return list.length < 2 ? points : list.map(([x, y], i) => { const a = list[Math.max(0, i - 1)], b = list[Math.min(list.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], size = Math.hypot(dx, dy) || 1; return [x - dy / size * by, y + dx / size * by]; });
  }
  const strokes = (rows, toScreen, width) => rows.map(row => { const d = `M${beside(row.points.map(toScreen), row.shift * width * .5).map(p => p.map(n1).join(' ')).join('L')}`, dots = row.next ? ` stroke-dasharray=".1 ${n1(width * 1.9)}"` : ''; return `<path d="${d}" stroke="#fff" stroke-width="${width + 3.5}"/><path d="${d}" stroke="${row.color}" stroke-width="${width}"${dots}/>`; }).join('');
  // The land of a map that is not here: calm paper with a faint grid.
  const paper = (w, h, rows, toScreen, width, land = '#FBFAF4', grid = true) => `<svg class="tk-svg abs t0 l0" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="${w}" height="${h}" fill="${land}"/>${grid ? `<path d="${Array.from({ length: Math.ceil(w / 56) }, (_, i) => `M${28 + i * 56} 0V${h}`).join('')}${Array.from({ length: Math.ceil(h / 56) }, (_, i) => `M0 ${28 + i * 56}H${w}`).join('')}" stroke="#EDEBE0" stroke-width="1.5"/>` : ''}${strokes(rows, toScreen, width)}</svg>`;

  function cameraFor(route, { w, h, only = null, big = false, own = null }) {
    const wishes = own?.wishes || [], focus = own?.focus && only !== null ? route.days[only].stops.findIndex(stop => stop.mark?.id === own.focus) : -1, stops = only === null ? route.points : route.days[only].stops;
    if (focus >= 0) return R.fit(stops.slice(Math.max(0, focus - 1), focus + 1), { w, h, pad: own.pad, maxZoom: 14.6 });
    const points = stops.length ? own?.lines === false && wishes.length ? wishes : stops : wishes; if (!points.length) return null;
    if (own?.pad) return R.fit(R.split(points).near, { w, h, pad: own.pad, maxZoom: 15 });
    const { near } = R.split(points), side = Math.min(big ? 150 : 92, w * .24), pad = only === null ? { top: big ? 110 : 62, right: side, bottom: big ? 130 : 58, left: side } : { top: big ? 130 : 84, right: side + 14, bottom: big ? 120 : 58, left: side + 14 };
    return R.fit(near, { w, h, pad, maxZoom: 15 });
  }
  const HIDE = ['ward', 'prim', 'prim-line', 'motor', 'motor-line', 'river'];
  function overview(route, w) {
    const camera = R.fit(route.points, { w, h: w, pad: w * .15, maxZoom: 11 }), rows = lineRows(route);
    return { camera, rows, look: { width: w > 150 ? 3.2 : 2.6, land: '#DDF3E6', hide: HIDE, lines: features(rows) } };
  }

  /* ---- The live map: one element that survives redraws of the page ---- */
  let host = null, live = null, current = null, status = 'idle', large = null, token = 0;
  function element() {
    if (host) return host;
    host = document.createElement('div'); host.className = 'gl-map-host';
    host.addEventListener('click', event => { const target = event.target.closest('[data-gl]'); if (target && act(target.dataset.gl)) event.stopPropagation(); });
    host.innerHTML = '<div class="gl-map-paper"></div><div class="gl-map-street"></div><div class="gl-map-pins"></div><div class="gl-map-tools"></div>';
    return host;
  }
  const part = name => host.querySelector(`.gl-map-${name}`);
  function cameraNow() { if (!live || status !== 'ready') return current.camera; const center = live.getCenter(), box = live.getContainer(); return { center: { lon: center.lng, lat: center.lat }, zoom: live.getZoom(), w: box.clientWidth, h: box.clientHeight }; }
  function paint() {
    if (!current || !host) return;
    const { route, view, w, h, only, hot, big, own } = current, camera = cameraNow(), toScreen = R.projector(camera), rows = own?.lines === false ? [] : lineRows(route, { only, hot }), width = big ? 5.5 : only === null ? 4.5 : 5, ready = status === 'ready';
    const inset = !own && only === null && !large?.open && R.split(route.points).far.length ? (big ? 196 : w < 350 ? 104 : 128) : 0;
    const block = [[w - 62, 0, w, 64], ...(own?.block || []), ...(route.missing.length ? [[0, 0, 140, 62]] : []), ...(inset ? [[w - inset - 26, h - inset - 28, w, h]] : []), [0, h - 32, 190, h]];
    current.rows = compose(route, view, { w, h, camera, big, only, hot, small: w < 350, block, own });
    part('paper').innerHTML = ready ? '' : paper(w, h, rows, toScreen, width);
    part('pins').innerHTML = pins(current.rows, toScreen);
    const lost = (only === null ? route.missing : route.missing.filter(row => row.stay || row.date === view.days[only]?.date)).length, busy = Boolean(looking);
    part('tools').style.cssText = own?.low ? `position:absolute;inset:0 0 ${own.low}px;pointer-events:none` : 'position:static';
    part('tools').innerHTML = `${large?.open || own ? '' : `<button type="button" class="btn abs row ctr bg-white b" data-gl="map-large" aria-label="지도 크게 보기" style="right:12px;top:12px;width:44px;height:44px;border-radius:13px;box-shadow:0 2.5px 0 ${C.ink}">${ic('map', 22, 'yellow')}</button>`}
      ${lost ? `<button type="button" class="btn abs row ctr g6 bg-white b f13 w8 nw" data-gl="map-find"${busy ? ' disabled' : ''} style="left:12px;top:${own?.top || 12}px;height:44px;padding:0 13px 0 10px;border-radius:13px;box-shadow:0 2.5px 0 ${C.ink};pointer-events:auto">${ic('pin', 18, 'pink')}${busy ? '찾는 중' : `위치 없음 ${lost}`}</button>` : ''}
      ${status === 'failed' ? `<button type="button" class="btn abs row ctr g6 bg-white b f13 w8 nw" data-gl="map-retry" style="left:8px;bottom:8px;height:44px;padding:0 13px 0 10px;border-radius:13px">${ic('refresh', 18, 'sky')}지도 연결 안 됨</button>` : ''}
      ${ready ? credit() : status !== 'failed' && route.points.some(row => row.found) ? credit(true) : ''}${inset ? insetMarkup(route, inset, camera) : ''}`;
    if (ready) live.getSource('trip')?.setData(features(rows));
  }
  const credit = (only = false) => `<span class="abs f12 nw gl-map-credit">${only ? '' : '<a href="https://openfreemap.org/" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> <a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">© OpenMapTiles</a> '}<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a></span>`;
  const insets = new Map();
  function insetMarkup(route, w, main) {
    const { camera, rows, look } = overview(route, w), toScreen = R.projector(camera), key = JSON.stringify([camera, look.lines]), image = insets.get(key), scale = 2 ** (camera.zoom - main.zoom), [cx, cy] = toScreen(main.center), bw = Math.max(16, main.w * scale), bh = Math.max(16, main.h * scale), far = R.split(route.points).far, signs = [];
    for (const stop of far) if (!signs.some(row => R.distance(row, stop) < 25)) signs.push(stop);
    if (!image && status === 'ready' && !insets.has(key)) { insets.set(key, ''); Street.picture(camera, look).then(url => { insets.set(key, url); paint(); }).catch(() => insets.delete(key)); }
    const icons = signs.slice(0, 5).map(stop => { const [x, y] = toScreen(stop), look_ = sign(stop), z = w > 150 ? 26 : 18; return `<span class="abs" style="left:${n1(Math.min(w - z - 14, Math.max(12, x - z / 2 - 12)))}px;top:${n1(Math.min(w - z - 14, Math.max(12, y - z - 4)))}px">${ic(look_.icon, z, look_.tone)}</span>`; }).join('');
    return `<div class="abs hid" role="img" aria-label="먼 곳까지 보이는 여행 전체 지도" style="right:${w > 150 ? 22 : 12}px;bottom:${w > 150 ? 24 : 14}px;width:${w}px;height:${w}px;border-radius:50%;border:2px solid ${C.ink};box-shadow:0 3px 0 ${C.ink};background:#DDF3E6"><div class="abs" style="left:-2px;top:-2px;width:${w}px;height:${w}px">${image ? `<img src="${image}" alt="" width="${w}" height="${w}">` : paper(w, w, rows, toScreen, look.width, '#DDF3E6', false)}${icons}<span class="abs" style="left:${n1(cx - bw / 2)}px;top:${n1(cy - bh / 2)}px;width:${n1(bw)}px;height:${n1(bh)}px;border:2px solid ${C.ink};border-radius:5px;background:rgba(255,226,74,.35)"></span></div></div>`;
  }
  function follow() { const toScreen = R.projector(cameraNow()); host.querySelectorAll('[data-pin]').forEach(node => { const row = current.rows?.[Number(node.dataset.pin)]; if (!row || row.edge) return; const [x, y] = pin(row, toScreen); node.style.transform = `translate(${n1(x)}px,${n1(y)}px)`; }); }
  async function connect() {
    if (status === 'loading' || status === 'ready' || !current) return;
    const mine = ++token, { camera, route, only, hot, big } = current; status = 'loading';
    const box = part('street'); box.replaceChildren();
    try {
      const map = await Street.open(box, camera, { width: big ? 5.5 : only === null ? 4.5 : 5, lines: features(lineRows(route, { only, hot })) }, { touch: true });
      if (mine !== token || !host) { map.remove(); return; }
      live = map; status = 'ready'; host.classList.add('is-ready');
      map.on('movestart', () => host.classList.add('is-moving')); map.on('move', follow);
      map.on('moveend', () => { host.classList.remove('is-moving'); paint(); });
      if (current.camera !== camera) { live.resize(); live.jumpTo({ center: [current.camera.center.lon, current.camera.center.lat], zoom: current.camera.zoom }); }
      paint();
    } catch (_) { if (mine === token) { status = 'failed'; paint(); } }
  }
  function show(slot, view, { only, hot, big, own = null }) {
    const route = routesOf(view), w = slot.clientWidth, h = slot.clientHeight, camera = cameraFor(route, { w, h, only, big, own }); if (!camera || !w || !h) return false;
    if (element().parentNode !== slot) slot.append(host);
    const key = JSON.stringify([view.id, only, w, h, camera.center, n1(camera.zoom)]), same = current?.key === key;
    current = { key, route, view, w, h, only, hot, big, own, camera: same ? current.camera : camera };
    if (status === 'ready') { live.resize(); if (!same) live[still() ? 'jumpTo' : 'easeTo']({ center: [camera.center.lon, camera.center.lat], zoom: camera.zoom, duration: 450 }); }
    paint();
    if (status === 'idle') connect();
    return true;
  }
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function release(root) {
    if (root && host && !root.contains(host) && !large?.contains(host)) return;
    token++; if (large?.open) large.close();
    live?.remove(); live = null; status = 'idle'; current = null; host?.remove(); host = null;
  }
  window.addEventListener('online', () => { if (status === 'failed' && host?.isConnected) { status = 'idle'; connect(); } });
  function enlarge() {
    const { view, only, hot } = current;
    if (window.TripLog.features.itinerary.dayView) { window.TripLog.features.itinerary.dayView.openMap(only === null ? view.days[hot ?? 0]?.date : view.days[only].date); return; }
    if (!large) { large = window.TripLog.ui.dialog.create({ id: 'glMap', className: 'tk-page gl-page gl-map-page', labelledBy: 'glMapTitle', markup: `<div class="gl"><header class="row g4 gl-back"><button type="button" class="btn no" data-gl="map-close" aria-label="뒤로">${ic('left', 22)}</button><h1 class="gl-page-title grow" id="glMapTitle" tabindex="-1">동선 지도</h1></header><div class="gl-map" data-gl-large></div></div>`, onClose: () => glance.workspace.render(true) }); large.addEventListener('click', event => { const target = event.target.closest('[data-gl]'); if (!target) return; if (target.dataset.gl === 'map-close') large.close(); else if (target.dataset.gl === 'route') { const ui = glance.workspace.ui(); ui.route = target.dataset.date; large.close(); } else act(target.dataset.gl); }); }
    window.TripLog.ui.dialog.open(large); large.querySelector('#glMapTitle').textContent = only === null ? '전체 동선' : `${view.days[only].month}.${view.days[only].day} ${view.days[only].weekday}`;
    show(large.querySelector('[data-gl-large]'), view, { only, hot, big: innerWidth >= 800 });
  }

  /* ---- The page around the map ---- */
  function dayCard(row, view, { on = false, route = null } = {}) {
    const { day, marks, color } = row, far = marks.length > 5, here = marks.findIndex(mark => mark.here), gone = (mark, i) => view.phase === 'after' || day.past || here >= 0 && i < here || mark.done && !mark.here, z = 46;
    const chain = marks.map((mark, i) => { const done = gone(mark, i) && view.phase !== 'after', solid = view.phase === 'after' || done || mark.here; return `<span class="col rel ${far ? 'no' : 'grow'}" style="${far ? 'width:64px;' : ''}align-items:center">${i ? `<span class="abs" style="right:50%;top:${z / 2 - 2}px;width:100%;border-top:4px ${solid ? 'solid' : 'dotted'} ${color}"></span>` : ''}<span class="row ctr bg-white rel no" style="z-index:1;width:${z}px;height:${z}px;border-radius:50%;border:${mark.here ? 3 : 1.5}px solid ${mark.here ? color : C.ink}"><span class="row ctr hid w100" style="height:100%;border-radius:50%;${done ? 'opacity:.5' : ''}">${T.picture(mark.art, 42)}</span>${mark.booking && !done ? `<span class="abs row ctr bg-white b" style="right:-7px;top:-6px;width:21px;height:21px;border-radius:7px">${ic('ticket', 15, 'yellow')}</span>` : ''}</span><span class="cut w7 tc ${done ? 'c-sub' : ''}" style="max-width:calc(100% - 2px);font-size:12.5px;line-height:16px;margin-top:5px;letter-spacing:-.3px">${text(G.brief(mark.name))}</span>${mark.here ? '<span class="disp bg-yellow b" style="font-size:12px;line-height:14px;border-radius:8px;padding:0 7px">Now</span>' : `<span class="num c-sub" style="font-size:12.5px;line-height:16px">${G.short(mark.time) || '–'}</span>`}</span>`; }).join('');
    const gone_ = glance.distancePage.day(view, row.index, route);
    return `<article class="b ${on ? 'bg-yellowL' : 'bg-white'} gl-route-card" data-gl="route" data-date="${day.date}" style="border-radius:16px;box-shadow:0 3px 0 ${C.ink};padding:10px 9px 0"><button type="button" class="btn w100 row btw" data-gl="route" data-date="${day.date}" aria-pressed="${on}" aria-label="${day.month}월 ${day.day}일 ${day.weekday}요일 동선, ${marks.length}곳, 이동 ${tray.spoken(day.move)}${gone_ ? `, ${glance.distancePage.digits(gone_.km)}km` : ''}" style="padding:0 4px"><span class="row g8">${badge(day, 32, 16)}<span class="disp" style="font-size:20px;line-height:24px">${day.month}.${day.day}</span></span>${gone_ ? glance.distancePage.mini(gone_.km) : ''}<span class="row g4 disp" style="font-size:18px;line-height:22px">${ic('train', 19, 'sky')}${hm(day.move)}</span></button><div class="row top ${far ? 'gl-swipe-x' : ''}"${far ? ` tabindex="0" role="group" aria-label="${day.weekday}요일 들르는 곳"` : ''} style="margin:0 -2px;padding:9px 2px 10px">${chain || `<span class="c-sub f14 w7 tc w100" style="line-height:80px">${text(day.title)}</span>`}</div></article>`;
  }
  const slot = (h, body = '') => `<div class="gl-map" data-gl-map style="${h ? `height:${h}px` : ''}">${body}</div>`;
  // Nothing to put on a map yet, but the order of places is still useful.
  const none = (route, h) => `<div class="col ctr g10 bg-skyL" style="align-items:center;height:${h}px;padding:16px">${tray.art('sun-land', 150, 62, 'border-radius:12px')}<p class="f16 w8">위치 있는 곳 없음</p>${route.missing.length ? `<button type="button" class="btn gl-main is-yellow" data-gl="map-find"${looking ? ' disabled' : ''}>${ic('pin', 20, 'white')}<span>${looking ? '찾는 중' : `${route.missing.length}곳 위치 찾기`}</span></button>` : ''}</div>`;
  function tabs(view, on, route) {
    const many = view.days.length > 6, tab = (id, label, color, spoken) => `<button type="button" class="btn ${many ? 'no' : 'grow'} f15 w7 nw ${id === on ? 'b bg-yellow' : 'bg-wash'}" role="tab" data-gl="route" data-date="${id}" aria-selected="${id === on}" tabindex="${id === on ? 0 : -1}" aria-label="${spoken}" style="height:44px;border-radius:12px;${many ? 'padding:0 13px' : ''}">${color ? `<span class="no" style="width:9px;height:9px;border-radius:50%;background:${color};margin-right:5px"></span>` : ''}${label}</button>`;
    return `<div class="row g6 px16 ${many ? 'gl-swipe-x' : ''}" role="tablist" aria-label="동선 날짜" style="padding-top:2px;padding-bottom:12px">${tab('', '전체', '', '전체 동선')}${route.days.map(({ day, color }) => tab(day.date, many ? `${day.weekday} ${day.day}` : day.weekday, color, `${day.month}월 ${day.day}일 ${day.weekday}요일`)).join('')}</div>`;
  }
  function daySection(row, view) {
    const { day, marks, color, end } = row, here = marks.findIndex(mark => mark.here), gone = i => view.phase === 'after' || day.past || here >= 0 && i < here || marks[i]?.done && !marks[i].here, soft = mix(color, .78);
    const icons = { walk: 'walk', car: 'car', bus: 'bus', flight: 'plane', etc: 'plane' };
    const legs = (item, done) => { const list = G.legsTo(item); return `<div class="row g12"><span class="no row ctr" style="width:36px;height:34px"><span style="height:34px;border-left:4px ${done ? 'solid' : 'dotted'} ${color}"></span></span><span class="row g8 f14 w7 num hid">${list.map(leg => `<span class="row g4 bg-wash nw" style="height:26px;border-radius:13px;padding:0 10px 0 7px" aria-label="${K.legNames[leg.trans] || '이동'} ${leg.duration}분">${ic(icons[leg.trans] || 'train', 17, leg.trans === 'walk' ? 'mint' : 'orange')}${leg.duration}분</span>`).join('')}</span></div>`; };
    const line = (no, mark, i) => { const now = mark.here, done = gone(i), to = mark.item && G.span(mark.item)?.end ? ` – ${G.short(mark.item.endTime)}` : ''; return `<button type="button" class="btn row g12 w100" data-gl="stop" data-id="${text(mark.id)}" style="text-align:left"><span class="row ctr no" style="width:36px;height:50px">${now ? K.face(glance.workspace.me(), 34, true) : `<span class="row ctr disp" style="width:28px;height:28px;border-radius:50%;border:3px solid ${color};background:${done ? soft : '#fff'};font-size:15px;line-height:1">${no}</span>`}</span><span class="grow"><span class="row g6"><span class="f16 w8 cut">${text(mark.name)}</span>${now ? '<span class="disp bg-yellow b no" style="font-size:12px;line-height:16px;border-radius:9px;padding:0 7px">Now</span>' : ''}</span><span class="f14 c-sub num" style="display:block">${mark.time ? `${G.short(mark.time)}${to}` : '시간 미정'}</span></span><span class="no" style="${done && view.phase !== 'after' ? 'opacity:.6' : ''}">${T.picture(mark.art, 76)}</span></button>`; };
    const body = marks.map((mark, i) => `${i ? legs(mark.item, gone(i) || mark.here) : ''}${line(i + 1, mark, i)}`).join(''), lodge = end && !marks.some(mark => mark.tone === 'lilac') ? `${legs({}, day.past || view.phase === 'after')}<div class="row g12"><span class="row ctr no" style="width:36px;height:50px"><span class="row ctr bg-lilac b" style="width:28px;height:28px;border-radius:50%">${ic('bed', 17, 'white')}</span></span><span class="grow f16 w8 cut">${text(end.name)}</span>${T.picture('hotel', 76)}</div>` : '';
    const next = marks.find((mark, i) => i > here && !gone(i)) || (view.phase === 'after' ? null : marks[0]), link = next?.item && window.TripLog.features.travelCompanion.model.directions(next.item, state);
    return `<div class="row btw"><h2 class="gl-h">${day.month}.${day.day} ${day.weekday}</h2>${tray.hours(day.move, 25)}</div>${body ? `<div class="b bg-white mt8" style="border-radius:16px;box-shadow:0 3px 0 ${C.ink};padding:12px 12px 12px 10px">${body}${lodge}</div>` : `<div class="mt12">${glance.workspace.canEdit() ? `<button type="button" class="btn row ctr g10 w100 bg-white" data-gl="add" data-date="${day.date}" style="height:54px;border:2px dashed ${C.edge};border-radius:15px">${ic('plus', 19)}<span class="w7">일정 추가</span></button>` : '<p class="c-sub">빈 날</p>'}</div>`}${link ? `<div class="mt16">${glance.workspace.button(`${clip(next.name, 12)} 길찾기`, { icon: 'nav', href: link })}</div>` : ''}`;
  }
  function page(view, layout, ui) {
    const route = routesOf(view), only = view.dates.indexOf(ui.route), day = only < 0 ? null : route.days[only], today = view.days.findIndex(row => row.today), drawn = day ? day.stops.length : route.points.length, total = width => glance.distancePage.total(view, width, route);
    if (layout.desk) {
      const h = Math.max(560, innerHeight - 86), cards = day ? `<div class="gl-aside-back"><button type="button" class="btn gl-main is-white" data-gl="route" data-date="">${ic('left', 20)}<span>전체 동선</span></button></div><div class="mt16">${daySection(day, view)}</div>` : ui.dist ? glance.distancePage.aside(view, layout, ui) : `<div class="col" style="gap:16px">${total(layout.usable)}${route.days.map(row => dayCard(row, view, { on: row.index === today, route })).join('')}</div>`;
      return `<div class="gl-split is-route"><section class="no" style="width:${layout.table}px" aria-label="동선 지도">${drawn ? slot(0) : none(route, h)}</section><aside class="gl-aside">${cards}</aside></div>`;
    }
    const at = ui.hot ?? (today < 0 ? 0 : today), h = day ? (layout.tablet ? 520 : 440) : layout.tablet ? 480 : 376;
    const map = `<div class="gl-frame">${drawn ? slot(h) : none(route, 220)}</div>`;
    if (day) return `${tabs(view, day.day.date, route)}${map}<section class="px16 pt16">${daySection(day, view)}</section>`;
    if (layout.tablet) return `${tabs(view, '', route)}${map}<div class="px16 pt16">${total(layout.width - 32)}</div><div class="gl-cols g12 px16 pt16">${route.days.map(row => dayCard(row, view, { on: row.index === today, route })).join('')}</div>`;
    return `${tabs(view, '', route)}${map}<div class="px16 pt16">${total(layout.width - 32)}</div><div class="gl-cards" data-gl-cards data-at="${at}">${route.days.map(row => dayCard(row, view, { route })).join('')}</div>${view.days.length > 1 ? `<div class="row ctr g6 gl-dots" style="height:18px" aria-hidden="true">${route.days.map((row, i) => `<span data-color="${row.color}" style="width:${i === at ? 20 : 7}px;height:7px;border-radius:4px;background:${i === at ? row.color : '#C9D0DC'}"></span>`).join('')}</div>` : ''}`;
  }
  // The middle card and the bright line on the map always show the same day.
  function mountMap(root, view, ui) {
    const box = root.querySelector('[data-gl-map]'), layout = glance.workspace.layout(), only = view.dates.indexOf(ui.route), cards = root.querySelector('[data-gl-cards]'), at = cards ? Number(cards.dataset.at) : null;
    seek(view, only < 0 ? null : only);
    if (box) show(box, view, { only: only < 0 ? null : only, hot: only < 0 && cards ? at : null, big: layout.desk });
    if (!cards) return;
    const list = [...cards.children], center = i => { const card = list[i]; return card ? card.offsetLeft - (cards.clientWidth - card.clientWidth) / 2 : 0; };
    cards.scrollLeft = center(at);
    let timer = 0;
    cards.addEventListener('scroll', () => { clearTimeout(timer); timer = setTimeout(() => {
      const next = list.reduce((best, _, i) => Math.abs(center(i) - cards.scrollLeft) < Math.abs(center(best) - cards.scrollLeft) ? i : best, 0);
      if (next === (ui.hot ?? at) || !cards.isConnected) return;
      ui.hot = next; if (current) { current.hot = next; paint(); }
      root.querySelectorAll('.gl-dots span').forEach((node, i) => { node.style.width = i === next ? '20px' : '7px'; node.style.background = i === next ? node.dataset.color : '#C9D0DC'; });
    }, 90); }, { passive: true });
  }
  function act(gl) {
    if (gl === 'map-find') { const view = current?.view || glance.workspace.describe(); findNow(view, current ? current.only : null); return true; }
    if (gl === 'map-retry') { status = 'idle'; connect(); paint(); return true; }
    if (gl === 'map-large') { enlarge(); return true; }
    return false;
  }

  // A finished map for posters: street picture when there is one, paper if not.
  async function still_(view, { w, h, ratio = 2 }) {
    const route = routesOf(view), camera = cameraFor(route, { w, h }); if (!camera) return null;
    const rows = lineRows(route), toScreen = R.projector(camera), overlay = pins(compose(route, view, { w, h, camera, big: false, still: true, block: [[0, h - 28, 250, h]] }), toScreen);
    let street = ''; try { street = await Street.picture({ ...camera, w, h }, { width: 4.5, lines: features(rows) }, { ratio }); } catch (_) { /* The paper version is complete on its own. */ }
    return { street: Boolean(street), html: `<div class="rel hid" style="width:${w}px;height:${h}px">${street ? `<img src="${street}" alt="" width="${w}" height="${h}">` : paper(w, h, rows, toScreen, 4.5)}${overlay}${street || route.points.some(row => row.found) ? `<span class="abs f12 nw" style="left:8px;bottom:6px;padding:2px 7px;border-radius:8px;background:rgba(255,255,255,.88);color:#4B556B;z-index:6">${street ? 'OpenFreeMap © OpenMapTiles ' : ''}© OpenStreetMap</span>` : ''}</div>` };
  }
  window.TripLog.register('features.glance.routes', { attach: show, confirmedPoint, points: (view, only) => { const route = routesOf(view); return (only === null || only === undefined ? route.points : route.days[only].stops).length; }, wishPoint: point, missing: (view, only = null) => routesOf(view).missing.filter(row => only === null || row.date === view.dates[only]).length, looking: () => Boolean(looking), seek, findNow, page, mountMap, release, act, still: still_, routesOf, badge, status: () => status });
})();
