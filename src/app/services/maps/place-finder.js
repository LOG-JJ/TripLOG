(() => {
  'use strict';
  // Where places are, from their names or a shared map link. Asks the server
  // function first and the open map services directly when it is not there.
  const M = window.TripLog.services.maps.placeMatch;
  const json = response => { if (!response.ok || !/json/i.test(response.headers.get('Content-Type') || '')) throw new Error(`place service ${response.status}`); return response.json(); };
  const post = (path, value, signal, wait) => fetchWithTimeout(path, { method: 'POST', signal, credentials: 'omit', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(value) }, wait).then(json);
  let away = 0; // The server function was missing or busy until then.
  const answers = new Map(), pending = new Map();
  // Only requests with the same cancellation scope can safely share a fetch.
  function elements(names, at, signal) {
    const list = [...new Set(names)].sort(), key = JSON.stringify([list, at]);
    const scope = JSON.stringify(at);
    for (const [id, answer] of answers) {
      if (answer.until <= Date.now()) { answers.delete(id); continue; }
      // Reuse the raw candidates, but always re-evaluate the current itinerary.
      if (answer.scope === scope && list.every(name => answer.names.has(name))) return Promise.resolve(answer.rows);
    }
    const active = pending.get(key);
    if (active && active.signal === signal) return active.promise;
    const promise = fetchElements(list, key, at, signal).finally(() => {
      if (pending.get(key)?.promise === promise) pending.delete(key);
    });
    pending.set(key, { signal, promise });
    return promise;
  }
  async function fetchElements(list, key, at, signal) {
    let rows = null;
    if (Date.now() > away) try { rows = M.elementsOf(await post('/api/places', { names: list, lat: at.near.lat, lon: at.near.lon, country: at.country, city: at.city }, signal, 75000)); } catch (error) { if (signal?.aborted) throw error; away = Date.now() + 5 * 60000; }
    if (!rows) {
      const ask = M.requests(list, at); if (!ask.length) return [];
      rows = await M.first(ask, (item, stop) => fetchWithTimeout(item.url, { method: 'POST', signal: stop, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: item.body }, 65000).then(json).then(M.elementsOf), { signal });
    }
    answers.set(key, { names: new Set(list), scope: JSON.stringify(at), rows, until: Date.now() + (rows.length ? 3600000 : 60000) });
    if (answers.size > 12) answers.delete(answers.keys().next().value);
    return rows;
  }

  /* ---- The city everything is near to ---- */
  const cities = new Map(), valid = at => at && at.lat !== null && at.lon !== null && isValidLatLng(Number(at.lat), Number(at.lon)) && !(Number(at.lat) === 0 && Number(at.lon) === 0);
  async function around() {
    const country = getExpectedTripCountryCode() || (state.travelMode === 'domestic' ? 'KR' : ''), city = String(state.city || '').trim(), key = `${city}|${country}`; let near = cities.get(key) || null;
    if (!near) try { const place = window.TripLog.features.travelCompanion.toolsModel.destination(state) || window.TripLog.data.destinationCoordinates.get(window.TripLog.features.home.tripSummary.scene(state).destinationId); if (valid(place)) near = { lat: Number(place.lat), lon: Number(place.lon) }; } catch (_) { /* Asked by name below. */ }
    if (!near && buildTripDestinationQuery()) { const got = await fetchLatLngFromNominatim(buildTripDestinationQuery()); if (valid(got)) near = { lat: got.lat, lon: got.lon }; }
    if (near) cities.set(key, near);
    return near && { near, country, city };
  }

  /* ---- Shared links ---- */
  const isShort = value => /https?:\/\/(?:maps\.app\.goo\.gl\/|goo\.gl\/maps\/)/i.test(String(value || ''));
  const linkIn = value => String(value || '').match(/https?:\/\/[^\s<>"'\]]+/i)?.[0]?.replace(/[.,;!)]*$/, '') || '';
  const links = new Map(), opening = new Map();

  // Look up just the locality if it isn't in the offline catalog. Never bias
  // the lookup to the current trip or use a geocoder's city centre as the pin.
  const localities = new Map();
  async function localityRows(locality) {
    await waitForNominatimSlot();
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.search = new URLSearchParams({ format: 'jsonv2', q: locality, addressdetails: '1', namedetails: '1', limit: '6', dedupe: '1' });
    const rows = await fetchWithTimeout(url.href, { credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Accept: 'application/json' } }, GEOCODE_TIMEOUT_MS).then(json);
    if (!Array.isArray(rows)) return [];
    const normalize = value => window.TripLog.shared.destinationScenes.normalize(value).replace(/[,，]/g, '');
    const target = normalize(locality);
    return rows.filter(row => {
      if (!valid(row) || !/^(city|town|village|municipality|borough|suburb|quarter|neighbourhood|city_district)$/.test(row.addresstype)) return false;
      // Account for every qualifier, e.g. a state or country. A partial match
      // for a homonymous city in another country must not qualify.
      const names = [row.name, ...Object.values(row.namedetails || {})].map(normalize).filter(Boolean);
      const address = [...Object.values(row.address || {}), ...names].map(normalize).filter(Boolean).sort((a, b) => b.length - a.length);
      let rest = target, matched = false;
      while (rest) {
        const word = address.find(part => rest.startsWith(part));
        if (!word) return false;
        if (names.includes(word)) matched = true;
        rest = rest.slice(word.length);
      }
      return matched;
    }).map(row => ({ lat: Number(row.lat), lon: Number(row.lon) }));
  }
  async function resolveCode(plus, signal) {
    if (plus.point) return plus.point;
    const { code, locality } = plus;
    if (signal?.aborted || ![4, 6].includes(code.indexOf('+')) || !/^[\p{L}\p{M}\d\s.,，'’()-]{2,100}$/u.test(locality)) return null;
    if (!localities.has(locality)) {
      localities.set(locality, localityRows(locality).catch(() => { localities.delete(locality); return []; }));
      if (localities.size > 64) localities.delete(localities.keys().next().value);
    }
    const rows = await localities.get(locality);
    if (signal?.aborted || !rows.length) return null;
    const pins = rows.map(near => window.TripLog.shared.plusCode.decode(code, near));
    return pins.every(pin => pin && pin.lat === pins[0]?.lat && pin.lon === pins[0]?.lon) ? pins[0] : null;
  }

  async function openLink(value, signal) {
    const url = linkIn(value); if (!url) return null;
    let full = url;
    if (isShort(url)) {
      if (!links.has(url)) {
        if (!opening.has(url)) {
          const request = post('/api/map-link', { url }, undefined, 20000).then(got => {
            if (typeof got?.url === 'string') links.set(url, got.url);
            if (links.size > 128) links.delete(links.keys().next().value);
          }).catch(() => {}).finally(() => opening.delete(url));
          opening.set(url, request);
        }
        await opening.get(url);
      }
      full = links.get(url);
      if (signal?.aborted || !full) return null;
    }
    const [read] = window.TripLog.shared.placeText.links(full); if (read?.kind !== 'map') return null;
    if (read.plus) {
      const point = await resolveCode(read.plus, signal);
      return { url: full, name: read.name, address: read.name, plus: read.plus, ...point };
    }
    let name = read.name || ''; const query = (() => { try { const at = new URL(full); return at.searchParams.get('q') || decodeURIComponent((at.pathname.match(/\/maps\/place\/([^/]+)/)?.[1] || '').replace(/\+/g, ' ')); } catch (_) { return ''; } })();
    if (/^[?\d.\-, ]*$/.test(name)) name = '';
    return { url: full, name, address: query.includes(',') ? query.slice(query.indexOf(',') + 1).trim() : '', ...(valid(read) ? { lat: read.lat, lon: read.lon } : {}) };
  }

  /* ---- One place at a time ---- */
  const close = (row, near, km) => valid(row) && M.distance({ lat: Number(row.lat), lon: Number(row.lon) }, near) < km;
  const nearest = (row, spots) => Math.min(...spots.map(spot => M.distance(spot, { lat: Number(row.lat), lon: Number(row.lon) })));
  // Even an exact name can belong to several branches.
  async function named(place, at, signal, day, queries) {
    const want = normalizePlaceAlias(place.name); if (want.length < 2) return null;
    if (!queries.has(want)) queries.set(want, fetchNominatimPlaceSearchResults(place.name, { signal }, at.near));
    const rows = await queries.get(want);
    const hits = rows.filter(row => close(row, at.near, 150) && normalizePlaceAlias(row.place) === want && M.compatibleResult(place.name, row.type))
      .filter(row => M.plausible(place, row, day, row.location) && (!/^(station|halt|stop)$/.test(row.type) || /역$|駅$|station$/i.test(place.name.trim())))
      .map(row => ({ row, score: M.addressScore(place, row.location) - (day.length ? Math.min(25, nearest(row, day) * 8) : 0) }))
      .sort((a, b) => b.score - a.score);
    const best = hits[0];
    if (!best || hits.some(hit => best.score - hit.score < 6 && !close(hit.row, best.row, .025))) return null;
    return best.row;
  }
  // What the big question missed: its address, then what is written about it.
  async function written(place, at, signal) {
    // A generic address or an article about the district doesn't identify a structure.
    if (M.facility(place.name)) return null;
    if (place.location && place.location !== place.name && !/^https?:|^위도/.test(place.location)) {
      const got = await fetchLatLngFromNominatim(place.location, { near: at.near, bounded: true }); if (signal?.aborted) return null;
      if (close(got, at.near, 200)) return { ...got, rough: true };
    }
    const rows = (await fetchWikipediaCoordinateCandidates(place.name, { signal })).filter(row => close(row, at.near, 150)), want = normalizePlaceAlias(place.name);
    const titled = row => normalizePlaceAlias(row.title), same = rows.find(row => titled(row) === want); if (same) return same;
    return null;
  }

  // Resolve each unique URL once, with a bounded number of redirects in flight.
  async function resolveLinks(places, { signal, onLink } = {}) {
    const groups = new Map();
    for (const place of places) {
      const url = linkIn(place.link);
      if (!groups.has(url)) groups.set(url, []);
      groups.get(url).push(place);
    }
    const queue = groups.entries();
    async function worker() {
      for (const [url, rows] of queue) {
        if (signal?.aborted) break;
        const got = await openLink(url, signal);
        if (!signal?.aborted) rows.forEach(row => onLink(row, got));
      }
    }
    await Promise.all([worker(), worker()]);
  }

  // Local evidence stays on the device. A unique explicit pin in the named
  // district can settle a repeated visit even if the public index lacks the shop.
  function linkedPin(place, area, direct) {
    if (!area.terms?.length || place.location && normalizePlaceAlias(place.location) !== normalizePlaceAlias(place.name)) return null;
    const comparable = word => normalizePlaceAlias(word).normalize('NFKC');
    const input = comparable(place.name);
    const pins = [...direct];
    for (const item of state.itineraryItems || []) {
      if (item.coordinateSource !== 'coordinate-text' || item.coordinateSignature && !hasMatchingCoordinateSignature(item)) continue;
      const pin = getItemLatLng(item);
      if (pin) pins.push({ ...pin, label: item.place, name: extractGoogleMapsPlaceName(item.mapQuery || '') });
    }
    const hits = pins.filter(pin => close(pin, area, area.venue ? .35 : 1.5) && [pin.label, pin.name].filter(Boolean).some(label => {
      const title = comparable(label);
      if (title === input) return true;
      const part = comparable(area.terms.join(''));
      if (part === title && part.length >= 3) return true;
      // Require a unique pin, an independent nearby area and the same start,
      // end and ordered letters before accepting a shortened label.
      if (!close(pin, area, .8) || part.length < 3 || part.length * 2 < title.length || !title.startsWith(part[0]) || !title.endsWith(part.at(-1))) return false;
      let i = 0;
      for (const c of title) if (part[i] === c) i++;
      return i === part.length;
    }));
    return hits.length && hits.every(hit => close(hit, hits[0], .025)) ? hits[0] : null;
  }

  async function find(places, { signal, onFound = () => {}, priority = () => '' } = {}) {
    const fixed = new Map(), direct = [], provisional = new Map(), failed = new Set(), deferred = [];
    function publish(place, got, { rough = false, confirmed = false, preview = false } = {}) {
      if (signal?.aborted || !valid(got)) return;
      const value = { lat: Number(got.lat), lon: Number(got.lon), rough, confirmed, preview };
      if (preview) provisional.set(place.key, value);
      else { fixed.set(place.key, value); provisional.delete(place.key); }
      onFound(place.key, value);
    }
    const byLink = [], plain = [], codes = [];
    for (const place of places) {
      if (place.link) { byLink.push(place); continue; }
      const reader = window.TripLog.shared.plusCode;
      const plus = reader.read(place.location) || reader.read(place.name);
      if (!plus) { plain.push(place); continue; }
      codes.push(resolveCode(plus, signal).then(point => {
        if (point) publish(place, point, { confirmed: true });
        else failed.add(place.key);
      }));
    }
    const linksDone = resolveLinks(byLink, { signal, onLink(place, got) {
      if (valid(got)) {
        direct.push({ ...got, label: place.name });
        publish(place, got, { confirmed: true });
      }
      else if (got?.plus || !got && isShort(place.link)) failed.add(place.key);
      else deferred.push(got?.name ? { ...place, name: got.name, location: got.address || place.location } : place);
    } });
    const at = plain.length ? await around() : null;
    const candidates = [];
    async function search(rows, context) {
      if (!rows.length || signal?.aborted) return;
      if (!context) { rows.forEach(row => failed.add(row.key)); return; }
      // Batch names only once, but keep every stop's date and neighbours.
      const groups = new Map(), queue = [];
      for (const row of rows) {
        if (!groups.has(row.name)) groups.set(row.name, []);
        groups.get(row.name).push(row);
      }
      const unique = [...groups.values()];
      for (let i = 0; i < unique.length; i += M.BATCH) queue.push(unique.slice(i, i + M.BATCH).flat());
      const multiple = queue.length > 1;
      async function worker() {
        while (queue.length && !signal?.aborted) {
          const day = priority(), index = day ? queue.findIndex(batch => batch.some(row => row.group === day)) : -1;
          const [batch] = queue.splice(Math.max(0, index), 1);
          try {
            const elements_ = await elements(batch.map(row => row.name), context, signal);
            candidates.push(...elements_);
            // Partial results never become durable until all branches are compared.
            if (multiple || byLink.length) M.choose(batch, elements_, context).forEach((got, i) => {
              if (got?.exact && got.sure && !got.rough) publish(batch[i], got, { preview: true });
            });
          } catch (_) { batch.forEach(row => failed.add(row.key)); }
        }
      }
      await Promise.all([worker(), worker()]);
    }
    const queries = new Map(), descriptions = new Map(), main = search(plain, at);
    // A single rate-limited fallback queue also covers slow or unavailable batch
    // providers. Reuse the raw candidates, never another day's branch choice.
    let waiting = true;
    const assist = async () => {
      const queue = plain.filter(place => {
        const plan = M.read(place.name, at);
        return !plan.areas.length && plan.words.length < 3 && !M.facility(place.name);
      });
      while (waiting && queue.length && !signal?.aborted) {
        const day = priority(), idx = day ? queue.findIndex(row => row.group === day) : -1;
        const [place] = queue.splice(Math.max(0, idx), 1);
        if (provisional.has(place.key) || M.read(place.name, at).words.some(row => row.sign)) continue;
        const name = await named(place, at, signal, place.friends || [], queries).catch(() => null);
        if (waiting && name && !provisional.has(place.key)) publish(place, name, { preview: true });
      }
    };
    const timer = at && setTimeout(() => assist().catch(() => {}), 400);
    const settled = main.finally(() => { waiting = false; clearTimeout(timer); });
    await Promise.all([linksDone, ...codes]);
    if (!plain.length && !deferred.length) return { failed: failed.size > 0 };
    const context = at || (deferred.length ? await around() : null);
    await Promise.all([settled, search(deferred, context)]);
    if (!context || signal?.aborted) return { failed: true };
    const left = [...plain, ...deferred];
    const nearby = place => [...(place.friends || []), ...places.filter(other => other !== place && other.group === place.group)
      .map(other => fixed.get(other.key)).filter(point => point && !point.rough)];
    const matches = M.choose(left.map(place => ({ ...place, friends: nearby(place) })), candidates, context);
    const unresolved = [];
    matches.forEach((got, i) => {
      const place = left[i];
      if (got?.cluster) {
        publish(place, got, { rough: true });
        return;
      }
      if (got?.area) {
        const linked = linkedPin(place, got, direct);
        if (linked) {
          const confirmed = normalizePlaceAlias(linked.label) === normalizePlaceAlias(place.name);
          publish(place, linked, { confirmed, rough: !confirmed });
          return;
        }
      }
      if (got?.sure && !got.rough) {
        publish(place, got, { confirmed: (got.exact || got.structure) && !failed.has(place.key) });
        return;
      }
      if (got?.area || got?.sure && got.rough) {
        publish(place, got, { rough: true });
        if (got.venue) return;
      }
      else if (provisional.delete(place.key)) onFound(place.key, null);
      // Tied branches cannot be resolved by taking another provider's first name match.
      if (got && !got.area && !got.sure) return;
      unresolved.push({ place, got });
    });
    while (unresolved.length && !signal?.aborted) {
      const day = priority(), idx = day ? unresolved.findIndex(row => row.place.group === day) : -1;
      const [{ place, got }] = unresolved.splice(Math.max(0, idx), 1);
      const dayPoints = nearby(place), inArea = row => (!got?.rough || close(row, got, 3)) && M.plausible(place, row, dayPoints, row.location);
      const name = await named(place, context, signal, dayPoints, queries).catch(() => { failed.add(place.key); return null; });
      if (signal?.aborted) break;
      if (name && inArea(name)) {
        const chain = M.read(place.name, context).words.some(row => row.sign);
        publish(place, name, { rough: chain && !got?.area && !dayPoints.length, confirmed: !chain });
        continue;
      }
      const key = JSON.stringify([place.name, place.location || '']);
      if (!descriptions.has(key)) descriptions.set(key, written(place, context, signal).catch(() => null));
      const extra = await descriptions.get(key);
      if (extra && inArea(extra)) publish(place, extra, { rough: true });
    }
    return { failed: [...failed].some(key => !fixed.has(key) || fixed.get(key).rough) };
  }
  /* What one name could be, for choosing by hand. */
  async function list(name, signal) { const at = await around(); if (!at || signal?.aborted) return []; return M.list(name, await elements([name], at, signal), at); }
  window.TripLog.register('services.maps.placeFinder', { find, list, openLink, resolveLinks, resolveCode, isShort, around });
})();
