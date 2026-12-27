(() => {
  'use strict';
  // What a saved trip looks like on a cover, a row, a ticket or a route map.
  // Everything here is read from the trip; nothing is stored.
  const K = () => window.TripLog.ui.kit;
  const model = () => window.TripLog.features.travelCompanion.model;
  const scenes = () => window.TripLog.shared.destinationScenes;
  const library = () => window.TripLog.features.home.tripLibrary;
  const clean = value => String(value || '').trim();
  const dayGap = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);

  // "오사카·교토" has no picture of its own, so its first known city stands in.
  function scene(trip) {
    const own = scenes().resolve(trip);
    if (own.destinationId || !['unknown', 'multiple'].includes(own.match)) return own;
    for (const part of clean(trip.city).split(/[·・,&/;+＆]|\s(?:and|및)\s/i).map(clean).filter(Boolean)) {
      const found = scenes().resolve({ ...trip, city: part });
      if (found.destinationId) return found;
    }
    return own;
  }
  function englishCity(trip) {
    const item = scenes().catalog.find(row => row.id === scene(trip).destinationId);
    const alias = item?.aliases.find(name => /^[A-Za-zÀ-ž]/.test(name));
    return alias ? alias.split(',')[0].trim().toUpperCase() : '';
  }
  const city = trip => clean(trip.city) || clean(trip.country) || '여행';
  const coverCity = trip => englishCity(trip) || city(trip).toUpperCase();
  const name = trip => clean(trip.tripName) || '새로운 여행';
  // The city is already printed large, so "제주 겨울 여행" reads "겨울 여행" there.
  function shortName(trip) {
    const full = name(trip), place = clean(trip.city);
    if (!place || !full.startsWith(place)) return full;
    const rest = full.slice(place.length);
    if (!/^[\s,·:-]/.test(rest)) return full;
    const value = rest.replace(/^[\s,·:-]+/, '');
    return value && value !== '여행' ? value : full;
  }
  const rowName = trip => { const place = clean(trip.city); return !place || name(trip).includes(place) ? name(trip) : `${place} ${name(trip)}`; };

  const dated = trip => library().status(trip) !== 'undated';
  const nights = trip => dated(trip) ? dayGap(trip.startDate, trip.endDate) : 0;
  function day(value, year, long = false) {
    const [y, m, d] = value.split('-');
    return `${year === y ? '' : `${long ? y : y.slice(2)}.`}${Number(m)}.${Number(d)}`;
  }
  // Only this year's coming trips drop the year.
  const baseYear = trip => library().status(trip) === 'past' ? '' : library().today().slice(0, 4);
  const startText = trip => dated(trip) ? day(trip.startDate, baseYear(trip)) : '날짜 미정';
  function periodText(trip, { long = false } = {}) {
    if (!dated(trip)) return '날짜 미정';
    const start = day(trip.startDate, baseYear(trip), long);
    return trip.startDate === trip.endDate ? start : `${start} – ${day(trip.endDate, trip.startDate.slice(0, 4), long)}`;
  }
  function stateText(trip) {
    const group = library().status(trip);
    return group === 'ongoing' ? 'Now' : group === 'upcoming' ? `D-${dayGap(library().today(), trip.startDate)}` : '';
  }

  const collaboration = () => window.TripLog.features.collaboration.tripCollaboration;
  const people = trip => collaboration().getTripMembers(trip);
  function mine(trip) { const id = collaboration().getCurrentAccount()?.id; return Math.max(0, people(trip).findIndex(member => id && member.id === id)); }
  // A trip does not say whether its people are friends or family.
  const party = trip => people(trip).length > 1 ? 'together' : 'alone';

  function clock(zone, now = new Date()) {
    try { return new Intl.DateTimeFormat('en-GB', { timeZone: zone || undefined, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now); }
    catch (_) { return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`; }
  }
  // Where the traveler is in the trip and what comes next, in destination time.
  function progress(trip) {
    const M = model(), zone = M.defaultZone(trip), dates = M.days(trip), today = M.dateInZone(zone || undefined), now = M.minutes(clock(zone));
    const at = dates.indexOf(today), index = at >= 0 ? at : today < dates[0] ? 0 : dates.length - 1, completed = M.flags(trip).completed;
    let next = null;
    for (const date of dates.slice(index)) {
      const item = M.dayItems(trip, date).find(row => { const start = M.minutes(row.time); return !completed.has(row.id) && (date !== today || start === null || start > now); });
      if (item) { next = { item, date, today: date === dates[index] }; break; }
    }
    return { day: index + 1, total: dates.length, next };
  }
  // Long trips keep the days around today and the last one.
  function dayWindow(current, total, limit) {
    if (total <= limit) return Array.from({ length: total }, (_, index) => index + 1);
    const span = limit - 2, start = Math.max(1, current - 1);
    if (start + span >= total - 1) return Array.from({ length: limit }, (_, index) => total - limit + index + 1);
    return [...Array.from({ length: span }, (_, index) => start + index), 0, total];
  }
  function dayTrack(trip, limit, big = false) {
    const { day: current, total } = progress(trip), { ic } = K();
    return `<span class="tl-days${big ? ' is-big' : ''}" role="img" aria-label="${total}일 중 ${current}일째"><b class="tk-num">DAY</b>${dayWindow(current, total, limit).map(number => !number ? '<i class="is-gap"></i>'
      : number === current ? `<i class="is-now tk-num">${number}</i>` : number < current ? `<i class="is-done">${ic('check', big ? 19 : 15)}</i>` : `<i>${number === total ? ic('plane', big ? 20 : 16) : number}</i>`).join('')}</span>`;
  }

  window.TripLog.register('features.home.tripSummary', { scene, city, coverCity, name, shortName, rowName, dated, nights, startText, periodText, stateText, people, mine, party, progress, dayWindow, dayTrack, dayGap });
})();
