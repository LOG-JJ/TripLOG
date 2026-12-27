(() => {
  'use strict';
  // Where places are, from their names or a shared map link. Asks the server
  // function first and the open map services directly when it is not there.
  const M = window.TripLog.services.maps.placeMatch;
  const json = response => { if (!response.ok || !/json/i.test(response.headers.get('Content-Type') || '')) throw new Error(`place service ${response.status}`); return response.json(); };
  const post = (path, value, signal, wait) => fetchWithTimeout(path, { method: 'POST', signal, credentials: 'omit', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(value) }, wait).then(json);
  let away = 0; // The server function was missing or busy until then.
  const answers = new Map();
  async function elements(names, at, signal) {
    const list = [...new Set(names)].sort(), key = JSON.stringify([list, at]); if (answers.has(key)) return answers.get(key);
    let rows = null;
    if (Date.now() > away) try { rows = M.elementsOf(await post('/api/places', { names: list, lat: at.near.lat, lon: at.near.lon, country: at.country, city: at.city }, signal, 75000)); } catch (error) { if (signal?.aborted) throw error; away = Date.now() + 5 * 60000; }
    if (!rows) {
      const ask = M.requests(list, at); if (!ask.length) return [];
      rows = await M.first(ask, (item, stop) => fetchWithTimeout(item.url, { method: 'POST', signal: stop, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: item.body }, 65000).then(json).then(M.elementsOf), { signal });
    }
    answers.set(key, rows); if (answers.size > 12) answers.delete(answers.keys().next().value);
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
  const isShort = value => /https?:\/\/(?:maps\.app\.goo\.gl\/|goo\.gl\/maps\/)/i.test(String(value || '')), linkIn = value => String(value || '').match(/https?:\/\/[^\s<>"']+/i)?.[0] || '';
  const links = new Map();
  async function openLink(value, signal) {
    const url = linkIn(value); if (!url) return null;
    let full = url;
    if (isShort(url)) { if (!links.has(url)) { try { const got = await post('/api/map-link', { url }, signal, 20000); if (typeof got?.url === 'string') links.set(url, got.url); } catch (_) { return null; } } full = links.get(url); if (!full) return null; }
    const [read] = window.TripLog.shared.placeText.links(full); if (read?.kind !== 'map') return null;
    let name = read.name || ''; const query = (() => { try { const at = new URL(full); return at.searchParams.get('q') || decodeURIComponent((at.pathname.match(/\/maps\/place\/([^/]+)/)?.[1] || '').replace(/\+/g, ' ')); } catch (_) { return ''; } })();
    if (/^[?\d.\-, ]*$/.test(name)) name = '';
    return { url: full, name, address: query.includes(',') ? query.slice(query.indexOf(',') + 1).trim() : '', ...(valid(read) ? { lat: read.lat, lon: read.lon } : {}) };
  }

  /* ---- One place at a time ---- */
  const close = (row, near, km) => valid(row) && M.distance({ lat: Number(row.lat), lon: Number(row.lon) }, near) < km;
  // The map knows this very name: certain, and answered within a second.
  async function named(place, at, signal) {
    const want = normalizePlaceAlias(place.name); if (want.length < 2) return null;
    const rows = await fetchNominatimPlaceSearchResults(place.name, { signal });
    return rows.filter(row => close(row, at.near, 150) && normalizePlaceAlias(row.place) === want).sort((a, b) => M.distance(at.near, { lat: Number(a.lat), lon: Number(a.lon) }) - M.distance(at.near, { lat: Number(b.lat), lon: Number(b.lon) }))[0] || null;
  }
  // What the big question missed: its address, then what is written about it.
  async function written(place, at, signal) {
    if (place.location && place.location !== place.name && !/^https?:|^위도/.test(place.location)) {
      const got = await fetchLatLngFromNominatim(place.location, { near: at.near, bounded: true }); if (signal?.aborted) return null;
      if (close(got, at.near, 200)) return { ...got, rough: true };
    }
    const rows = (await fetchWikipediaCoordinateCandidates(place.name, { signal })).filter(row => close(row, at.near, 150)), want = normalizePlaceAlias(place.name);
    return rows.find(row => { const title = normalizePlaceAlias(row.title); return title === want || Math.min(title.length, want.length) > 3 && (title.includes(want) || want.includes(title)); }) || null;
  }

  /* places: [{ key, name, location, link, group }] in the order they matter,
     group = the day. onFound(key, { lat, lon, rough }) runs as answers come. */
  async function find(places, { signal, onFound = () => {} } = {}) {
    const at = await around(), sure = new Set(), some = new Set(), asked = new Set(), left = [];
    const tell = (place, got) => { if (signal?.aborted || sure.has(place.key) || got.rough && some.has(place.key)) return; (got.rough ? some : sure).add(place.key); onFound(place.key, { lat: Number(got.lat), lon: Number(got.lon), rough: Boolean(got.rough) }); };
    for (const place of places) { const got = place.link ? await openLink(place.link, signal) : null; if (valid(got)) tell(place, got); else left.push(got?.name ? { ...place, name: got.name, location: got.address || place.location } : place); }
    if (!at || !left.length) return { failed: !at && left.length > 0 };
    let failed = false, answered = false;
    const big = (async () => {
      for (let i = 0; i < left.length; i += M.LIMIT) {
        const batch = left.slice(i, i + M.LIMIT); let rows; try { rows = await elements(batch.map(place => place.name), at, signal); } catch (_) { failed = true; continue; }
        // Places already certain stay in, since they tell where a day happens.
        M.choose(batch, rows, at).forEach((got, k) => { if (got) tell(batch[k], got); });
      }
      answered = true;
    })();
    for (const place of left) { if (answered || signal?.aborted) break; if (sure.has(place.key)) continue; asked.add(place.key); const got = await named(place, at, signal).catch(() => null); if (got) tell(place, got); }
    await big;
    for (const place of left) { if (signal?.aborted) break; if (sure.has(place.key)) continue; const own = asked.has(place.key) ? null : await named(place, at, signal).catch(() => null); if (own) { tell(place, own); continue; } const got = await written(place, at, signal).catch(() => null); if (got) tell(place, failed ? { ...got, rough: true } : got); }
    return { failed: failed && left.some(place => !sure.has(place.key)) };
  }
  /* What one name could be, for choosing by hand. */
  async function list(name, signal) { const at = await around(); if (!at) return []; return M.list(name, await elements([name], at, signal), at); }
  window.TripLog.register('services.maps.placeFinder', { find, list, openLink, isShort, around });
})();
