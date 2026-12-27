(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TripLog?.register('services.weather', api);
})(typeof window === 'undefined' ? globalThis : window, function (root) {
  'use strict';
  // Weather for a trip's city from Open-Meteo: no key, no account. Only a city
  // centre leaves the device, never a trip, a person or a saved place.
  const FORECAST = 'https://api.open-meteo.com/v1/forecast', GEOCODE = 'https://geocoding-api.open-meteo.com/v1/search';
  const FRESH = 30 * 60000, CURRENT = 3 * 3600000, KEEP = 24 * 3600000, RETRY = 10 * 60000, TIMEOUT = 12000;
  const AHEAD = 15, BEHIND = 92, DAY = 86400000, STORAGE_KEY = 'triplog.weather.v1', EVENT = 'triplog:weather';
  const kinds = {
    clear: { icon: 'sun', fill: 'yellow', label: '맑음' }, night: { icon: 'clearnight', fill: 'yellow', label: '맑은 밤' }, cloud: { icon: 'overcast', fill: 'white', label: '구름' },
    fog: { icon: 'fog', fill: 'white', label: '안개' }, rain: { icon: 'rain', fill: 'sky', label: '비' }, snow: { icon: 'snow', fill: 'white', label: '눈' }, storm: { icon: 'storm', fill: 'lilac', label: '천둥 번개' },
  };
  // WMO weather interpretation codes, as documented by Open-Meteo.
  function kind(code, day = true) {
    if (code === null || code === undefined || !Number.isFinite(Number(code))) return '';
    const value = Number(code);
    if (value <= 1) return day ? 'clear' : 'night';
    if (value <= 3) return 'cloud';
    if (value === 45 || value === 48) return 'fog';
    if (value >= 95) return 'storm';
    if (value >= 71 && value <= 77 || value === 85 || value === 86) return 'snow';
    return value >= 51 ? 'rain' : 'cloud';
  }
  const degree = value => typeof value === 'number' && Number.isFinite(value) ? Math.round(value) || 0 : null;
  const iso = time => new Date(time).toISOString().slice(0, 10);
  const valid = date => /^\d{4}-\d{2}-\d{2}$/.test(date || '') && Number.isFinite(Date.parse(date));

  // Which part of a trip the service can describe today, or null for none.
  function range(trip, now = Date.now()) {
    if (!valid(trip?.startDate) || !valid(trip?.endDate) || trip.endDate < trip.startDate) return null;
    const today = iso(now), first = iso(now - BEHIND * DAY), last = iso(now + AHEAD * DAY);
    if (trip.endDate < first || trip.startDate > last) return null;
    const from = trip.startDate < first ? first : trip.startDate;
    return { past: Math.max(0, Math.round((Date.parse(today) - Date.parse(from)) / DAY)) };
  }
  function read(data, now = Date.now()) {
    const daily = data?.daily, days = {};
    (Array.isArray(daily?.time) ? daily.time : []).forEach((date, index) => {
      const max = degree(daily.temperature_2m_max?.[index]), min = degree(daily.temperature_2m_min?.[index]), sky = kind(daily.weather_code?.[index]);
      if (valid(date) && max !== null && min !== null && sky) days[date] = { max, min, kind: sky };
    });
    const temp = degree(data?.current?.temperature_2m), sky = kind(data?.current?.weather_code, data?.current?.is_day !== 0);
    if (temp === null && !Object.keys(days).length) return null;
    return { at: now, current: temp === null || !sky ? null : { temp, kind: sky }, days };
  }

  const entries = new Map(), places = new Map(), pending = new Set(), failed = new Map();
  let loaded = false;
  function restore() {
    if (loaded) return;
    loaded = true;
    try {
      const saved = JSON.parse(root.sessionStorage.getItem(STORAGE_KEY) || '{}');
      (saved.entries || []).forEach(([key, value]) => { if (value?.days && Date.now() - value.at < KEEP) entries.set(key, value); });
      (saved.places || []).forEach(([key, value]) => places.set(key, value));
    } catch (_) { /* Weather is optional; start empty. */ }
  }
  function remember() {
    try { root.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ entries: [...entries].slice(-12), places: [...places].slice(-40) })); }
    catch (_) { /* Kept in memory for this visit. */ }
  }
  async function request(url, query) {
    const abort = new AbortController(), timer = setTimeout(() => abort.abort(), TIMEOUT);
    try {
      const response = await fetch(`${url}?${new URLSearchParams(query)}`, { signal: abort.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!response.ok) throw new Error(`WEATHER_${response.status}`);
      return await response.json();
    } finally { clearTimeout(timer); }
  }
  // One request at a time per subject, and a pause after a failure.
  function once(key, task) {
    if (pending.has(key) || Date.now() - (failed.get(key) ?? -RETRY) < RETRY || root.navigator?.onLine === false) return;
    pending.add(key);
    task().then(() => { failed.delete(key); remember(); root.dispatchEvent(new CustomEvent(EVENT)); }, () => failed.set(key, Date.now())).finally(() => pending.delete(key));
  }
  // Catalog cities have a built-in centre. Only a city written in by hand is
  // looked up, by its name and country.
  function place(trip) {
    const known = root.TripLog.data.destinationCoordinates.get(root.TripLog.features.home.tripSummary.scene(trip).destinationId);
    if (known) return known;
    const city = String(trip.city || '').trim(), country = /^[A-Z]{2}$/.test(trip.countryCode || '') ? trip.countryCode : '';
    if (city.length < 2 || !country) return null;
    const key = `${country}:${city}`;
    if (places.has(key)) return places.get(key);
    once(`place:${key}`, async () => {
      const data = await request(GEOCODE, { name: city, count: 5, language: /[가-힣]/.test(city) ? 'ko' : 'en', countryCode: country });
      const row = (data?.results || []).find(item => item.country_code === country && Number.isFinite(item.latitude) && Number.isFinite(item.longitude));
      places.set(key, row ? { lat: Number(row.latitude.toFixed(2)), lon: Number(row.longitude.toFixed(2)) } : null);
    });
    return null;
  }
  // What is known now. Missing or old values are fetched in the background and
  // announced with a `triplog:weather` event.
  function entry(trip) {
    restore();
    const need = range(trip), at = need && place(trip);
    if (!at) return null;
    const key = `${at.lat},${at.lon}`, saved = entries.get(key), usable = saved && Date.now() - saved.at < KEEP ? saved : null;
    if (!usable || usable.past < need.past || Date.now() - usable.at > FRESH) once(key, async () => {
      const value = read(await request(FORECAST, { latitude: at.lat, longitude: at.lon, current: 'temperature_2m,weather_code,is_day', daily: 'weather_code,temperature_2m_max,temperature_2m_min', timezone: 'auto', forecast_days: AHEAD + 1, past_days: need.past }));
      if (!value) throw new Error('WEATHER_EMPTY');
      entries.set(key, { ...value, past: need.past });
    });
    return usable;
  }
  const show = row => row && { ...row, ...kinds[row.kind] };
  // { temp, icon, fill, label } for this moment in the trip's city, or null.
  function now(trip) { const saved = entry(trip); return saved?.current && Date.now() - saved.at < CURRENT ? show(saved.current) : null; }
  // { max, min, icon, fill, label } for one date of the trip, or null.
  function day(trip, date) { return show(entry(trip)?.days[date]) || null; }
  // The credit the data licence asks for travels with the figure itself.
  function chip(trip, size) {
    const row = now(trip);
    return row ? `<a class="tk-weather" href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer" title="Weather data by Open-Meteo.com" aria-label="지금 ${row.temp}도, ${row.label}. 날씨 자료 Open-Meteo, 새 창">${root.TripLog.ui.kit.ic(row.icon, size, row.fill)}${row.temp}°</a>` : '';
  }
  if (root.document) {
    const wake = () => { if (root.document.visibilityState === 'visible') root.dispatchEvent(new CustomEvent(EVENT)); };
    root.document.addEventListener('visibilitychange', wake);
    root.addEventListener('online', () => { failed.clear(); wake(); });
  }
  return { now, day, chip, kind, range, read };
});
