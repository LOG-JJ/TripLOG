(function (root, factory) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('../travel-companion/model') : root.TripLog.features.travelCompanion.model,
    node ? require('../../shared/itinerary-art') : root.TripLog.shared.itineraryArt);
  if (node) module.exports = api;
  root.TripLog?.register('features.glance.model', api);
})(typeof window === 'undefined' ? globalThis : window, function (M, art) {
  'use strict';
  // The whole trip as one timetable. Pure: the caller passes the clock, the
  // weather and the sun, and nothing here reads the page or stores anything.
  const DAY = 1440, WEEK = ['일', '월', '화', '수', '목', '금', '토'], WET = new Set(['rain', 'storm', 'snow']);
  const themeTiles = { transport: ['train', 'sky'], lodging: ['bed', 'lilac'], food: ['fork', 'orange'], shopping: ['shop', 'pink'], sightseeing: ['camera', 'mint'] };
  const artTiles = {
    airport: ['plane', 'sky'], bus: ['bus', 'sky'], car: ['car', 'sky'], taxi: ['taxi', 'sky'], walk: ['walk', 'sky'], cafe: ['cup', 'orange'], tea: ['cup', 'orange'], bakery: ['cup', 'orange'], dessert: ['cup', 'orange'],
    shrine: ['torii', 'mint'], temple: ['torii', 'mint'], 'temple-sea': ['torii', 'mint'], tower: ['tower', 'mint'], museum: ['flag', 'mint'], gallery: ['photo', 'mint'], hiking: ['walk', 'mint'],
  };
  const openAir = new Set(['beach', 'island', 'mountain', 'forest', 'lake', 'river', 'wetland', 'desert', 'garden', 'park', 'waterfall', 'snow', 'urban', 'oldtown', 'oldtown-eu', 'square', 'bridge', 'palace', 'castle', 'temple', 'temple-sea', 'shrine', 'tower', 'monument', 'theme-park', 'zoo', 'cablecar', 'hiking', 'market', 'camping', 'streetfood']);
  const list = value => Array.isArray(value) ? value.filter(row => row && typeof row === 'object') : [];
  const place = item => String(item.place || item.location || '').replace(/\s+/g, ' ').trim() || '장소 미정';
  const gap = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);
  const weekday = date => WEEK[new Date(`${date}T12:00:00Z`).getUTCDay()];
  const clock = value => `${Math.floor(value / 60) % 24}:${String(value % 60).padStart(2, '0')}`;
  const short = value => { const at = M.minutes(value); return at === null ? '' : clock(at); };

  // Under a small picture the first word says enough.
  const brief = name => name.length > 5 && name.indexOf(' ') > 1 ? name.slice(0, name.indexOf(' ')) : name;
  function look(item, trip) {
    const id = art.resolve(item, trip).id, [icon, tone] = artTiles[id] || themeTiles[item.theme] || ['pin', 'gray'];
    return { art: id, icon, tone };
  }
  const outdoors = (item, trip) => openAir.has(art.resolve(item, trip).id);
  // Ground transport is drawn as a rail. A flight keeps its own block.
  const isFlight = item => item.theme === 'transport' && (item.transportReservation?.kind === 'flight' || !item.transportReservation?.kind && /비행|항공|flight/i.test(place(item)));
  const isRide = item => item.theme === 'transport' && !isFlight(item) && !/공항|airport|터미널|terminal|역$|station$/i.test(place(item));

  function legsTo(item) {
    const segments = list(item.transits), rows = segments.length ? segments : item.trans && item.trans !== 'none' ? [item] : [];
    return rows.map(row => ({ trans: row.trans || 'none', duration: Math.ceil(Number(row.duration) || 0), line: String(row.lineName || '').trim() })).filter(row => row.duration > 0);
  }
  const legMinutes = item => legsTo(item).reduce((sum, leg) => sum + leg.duration, 0);

  // When a stop ends, counted from midnight of the day it starts on. An end
  // before its start means the next day, except a flight that lands "earlier"
  // on the same date after crossing time zones: its length is not knowable.
  function span(item) {
    const start = M.minutes(item.time), end = M.minutes(item.endTime);
    if (start === null) return null;
    if (end === null) return { start, end: null };
    const arrival = item.theme === 'transport' && M.validDate(item.transportReservation?.arrivalDate) ? item.transportReservation.arrivalDate : '';
    if (arrival && M.validDate(item.date)) {
      const days = Math.max(0, gap(item.date, arrival)), total = days * DAY + end;
      return total > start ? { start, end: total } : { start, end: null, zone: true };
    }
    return { start, end: end > start ? end : end === start ? null : end + DAY };
  }

  // Side-by-side lanes for stops that share time.
  function lanes(rows) {
    const sorted = [...rows].sort((a, b) => a.start - b.start || b.end - a.end);
    let cluster = [], until = -1;
    const close = () => { const count = Math.max(0, ...cluster.map(row => row.lane + 1)); cluster.forEach(row => { row.lanes = count; }); cluster = []; until = -1; };
    for (const row of sorted) {
      if (cluster.length && row.start >= until) close();
      const busy = new Set(cluster.filter(other => other.end > row.start).map(other => other.lane));
      row.lane = 0; while (busy.has(row.lane)) row.lane++;
      cluster.push(row); until = Math.max(until, row.end);
    }
    close();
    return sorted;
  }

  // Bookings that never became a stop still belong on their day.
  function bookingBlocks(trip, items) {
    const used = new Set(items.map(item => item.linkedReservationId).filter(Boolean));
    return M.reservationOccurrences(trip).filter(row => row.type === 'transport' && M.validDate(row.date) && M.minutes(row.time) !== null
      && !items.some(item => item.date === row.date && (item.linkedReservationId === row.id || item.time === row.time && item.theme === 'transport'))
      && !(row.source === 'manual' && (row.returnJourney ? items.some(item => item.linkedReservationId === row.id && item.reservationJourney === 'return') : used.has(row.id))));
  }

  function describe(trip, { today = '', time = '', weather = () => null, sun = () => null, editable = true, flightWord = '' } = {}) {
    const dates = M.days(trip), phase = !dates.length ? 'open' : !today ? 'before' : today < dates[0] ? 'before' : today > dates.at(-1) ? 'after' : 'during';
    const now = phase === 'during' ? M.minutes(time) : null, completed = M.flags(trip).completed, items = list(trip.itineraryItems), last = dates.length - 1;
    const stays = lanesOfStays(trip, dates), covered = new Set(stays.flatMap(row => dates.slice(row.from, row.last + 1).map(date => `${row.id}|${date}`)));
    const days = dates.map((date, index) => ({ date, index, weekday: weekday(date), day: Number(date.slice(8)), month: Number(date.slice(5, 7)), weather: weather(date), sun: sun(date), blocks: [], untimed: [], items: [], today: phase === 'during' && date === today, past: phase === 'after' || phase === 'during' && date < today }));
    const at = new Map(days.map(day => [day.date, day]));
    const add = (day, row) => {
      const done = phase === 'during' && (completed.has(row.id) || day.past || day.today && now !== null && row.stop <= now);
      const current = day.today && now !== null && !completed.has(row.id) && row.start <= now && row.stop > now;
      day.blocks.push({ ...row, done, current });
    };
    for (const day of days) {
      day.items = M.dayItems(trip, day.date);
      day.items.forEach((item, index) => {
        const time_ = span(item), booking = M.reservationForItem(trip, item), stay = item.reservationStayDate && covered.has(`${item.linkedReservationId}|${day.date}`);
        const base = { id: item.id, item, booking, name: place(item), ...look(item, trip), kind: isRide(item) ? 'ride' : 'stop', tickets: booking?.type === 'activity' && Number(booking.guests) > 0 ? Number(booking.guests) : 0, stay: Boolean(stay) };
        if (isFlight(item)) Object.assign(base, { icon: 'plane', tone: 'sky' });
        else if (base.art === 'airport') Object.assign(base, { icon: 'flag', tone: 'mint' });
        if (!time_) { if (!stay) day.untimed.push({ ...base, done: phase === 'during' && (completed.has(item.id) || day.past) }); return; }
        const next = day.items.slice(index + 1).map(other => M.minutes(other.time)).find(start => start !== null && start > time_.start);
        const open = time_.end === null, stop = open ? Math.min(time_.start + (item.theme === 'lodging' ? 45 : 60), Math.max(time_.start + 20, next ?? Infinity)) : time_.end;
        const row = { ...base, start: time_.start, stop, open, zone: Boolean(time_.zone), from: item.time, to: item.endTime || '', over: stop > DAY };
        // A short night out stays in one column; an overnight ride continues in the next day.
        if (stop <= DAY + 240) add(day, row);
        else {
          add(day, { ...row, stop: DAY, cutAfter: true });
          let rest = stop - DAY, next_ = at.get(M.validDate(day.date) ? new Date(Date.parse(`${day.date}T12:00:00Z`) + 86400000).toISOString().slice(0, 10) : '');
          while (rest > 0 && next_) { add(next_, { ...row, start: 0, stop: Math.min(DAY, rest), cutBefore: true, cutAfter: rest > DAY }); rest -= DAY; next_ = days[next_.index + 1]; }
        }
      });
    }
    for (const row of bookingBlocks(trip, items)) {
      const day = at.get(row.date);
      if (!day) continue;
      const start = M.minutes(row.time), kind = row.transportKind || (/KTX|SRT|기차|열차|train/i.test(row.title) ? 'train' : /항공|비행|flight/i.test(row.title) ? 'flight' : ''), flight = kind === 'flight';
      const next = day.blocks.map(block => block.start).filter(other => other > start).sort((a, b) => a - b)[0], end = M.minutes(row.endTime);
      const known = end !== null && row.source === 'manual' && (M.validDate(row.arrivalDate) ? gap(row.date, row.arrivalDate) * DAY + end : end) > start;
      const total = known ? (M.validDate(row.arrivalDate) ? gap(row.date, row.arrivalDate) * DAY + end : end) : Math.min(start + (flight ? 120 : 60), next ?? Infinity);
      const icon = { flight: 'plane', bus: 'bus', car: 'car', taxi: 'taxi', train: 'train', subway: 'train' }[kind] || 'train';
      add(day, { id: row.occurrenceId || row.id, item: null, booking: row, name: flight ? flightWord || '비행' : row.title, art: { flight: 'airport', train: 'train', subway: 'subway', bus: 'bus', ferry: 'ferry', car: 'car', taxi: 'taxi' }[kind] || 'transport', icon, tone: 'sky', kind: flight ? 'stop' : 'ride', tickets: 0,
        start, stop: Math.min(Math.max(start + 20, total), DAY + 240), open: !known, zone: false, from: row.time, to: known ? row.endTime : '', over: total > DAY });
    }
    for (const day of days) finish(day, { trip, phase, now, last, editable, days });
    const starts = days.flatMap(day => day.blocks.map(row => row.start)), stops = days.flatMap(day => day.blocks.map(row => row.stop));
    const even = value => value - value % 2;
    const h0 = Math.min(8, even(Math.floor(Math.min(480, ...starts) / 60))), h1 = Math.max(22, Math.ceil(Math.max(1320, ...stops) / 60)), base = h1 % 2 === h0 % 2 ? h1 : h1 + 1;
    return { id: trip.id, editable, phase, today, now, dates, days, stays, h0, h1: base, count: days.reduce((sum, day) => sum + day.blocks.filter(row => row.item).length + day.untimed.length, 0),
      outside: items.filter(item => !at.has(item.date)), move: days.reduce((sum, day) => sum + day.move, 0), places: days.reduce((sum, day) => sum + day.places, 0) };
  }
  function finish(day, { trip, phase, now, last, editable }) {
    day.blocks = lanes(day.blocks.map(row => ({ ...row, end: row.stop })));
    const stops = day.items.filter(item => item.theme !== 'transport' && item.theme !== 'lodging');
    day.places = stops.length;
    day.visit = stops.reduce((sum, item) => { const time = span(item); return sum + (time?.end ? time.end - time.start : 0); }, 0);
    const rides = day.blocks.filter(row => row.kind === 'ride' && !row.open && !row.cutBefore).reduce((sum, row) => sum + row.stop - row.start, 0);
    day.move = rides + day.items.reduce((sum, item, index) => sum + (index ? legMinutes(item) : 0), 0);
    const main = stops.filter(item => item.theme !== 'food').map(item => { const time = span(item); return { item, length: time?.end ? time.end - time.start : 60 }; }).sort((a, b) => b.length - a.length)[0]?.item || stops[0];
    const travel = last > 0 && (day.index === 0 || day.index === last);
    day.title = travel ? day.index ? trip.travelMode === 'domestic' ? '귀가' : '귀국' : '도착' : main ? place(main) : day.blocks.length || day.untimed.length ? '이동' : '빈 날';
    day.wet = WET.has(day.weather?.kind);
    // A long gap or an open evening is worth a slot; a crowded table is not.
    day.free = [];
    if (!editable || day.past || phase === 'after' || !day.items.some(item => !item.reservationStayDate) && !day.blocks.length) return;
    const end = Math.max(...day.blocks.map(row => row.stop), 0), leaving = last > 0 && day.index === last && day.blocks.some(row => row.stop === end && row.item?.theme !== 'food' && (row.tone === 'sky'));
    if (!end || leaving || day.blocks.some(row => row.cutAfter)) return;
    const early = Math.max(600, day.today && now !== null ? Math.ceil((now + 15) / 30) * 30 : 0);
    let until = null;
    for (const row of [...day.blocks].sort((a, b) => a.start - b.start)) {
      if (until !== null && row.start - 20 - Math.max(until + 20, early) >= 140) day.free.push([Math.max(until + 20, early), Math.min(row.start - 20, Math.max(until + 20, early) + 180)]);
      until = Math.max(until ?? 0, row.stop);
    }
    // A free afternoon and the evening after it are two different plans.
    const from = Math.max(end + 30, early), rest = 1290 - from;
    if (rest >= 330) day.free.push([from, from + 150], [Math.max(from + 190, 1090), 1290]);
    else if (rest >= 150) day.free.push([from, 1290]);
  }
  function lanesOfStays(trip, dates) {
    if (!dates.length) return [];
    const rows = M.reservations(trip).filter(row => row.type === 'stay' && M.validDate(row.date) && M.validDate(row.endDate) && row.endDate > row.date && row.date <= dates.at(-1) && row.endDate > dates[0]).map(row => {
      const from = Math.max(0, gap(dates[0], row.date)), to = Math.min(dates.length - 1, gap(dates[0], row.endDate)), entry = list(trip.entries).find(entry_ => row.source === 'entry' ? entry_.id === row.sourceId : entry_.id === row.linkedExpenseId);
      return { id: row.id, booking: row, title: row.title, nights: gap(row.date, row.endDate), from, to, last: Math.min(dates.length - 1, gap(dates[0], row.endDate) - 1), before: row.date < dates[0], after: row.endDate > dates.at(-1), amount: entry ? Number(entry.amount) || 0 : 0, start: from, end: Math.max(from + .5, to) };
    });
    return lanes(rows);
  }

  // Coins: each expense at the time it was written down on its own day. A
  // booking paid in advance sits on the ticket it bought.
  function coins(trip, view) {
    const zone = M.defaultZone(trip), occurrences = M.reservationOccurrences(trip), spread = new Map(), rows = [];
    const clockIn = value => { try { const text = new Intl.DateTimeFormat('en-GB', { timeZone: zone || undefined, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(value)); return M.minutes(text); } catch (_) { return null; } };
    for (const entry of list(trip.entries)) {
      const amount = Number(entry.amount) || 0;
      if (!(amount > 0)) continue;
      let date = entry.date, at = null, pre = false;
      if (date === '__pretrip__') {
        const booking = occurrences.find(row => row.type !== 'stay' && (row.source === 'entry' ? row.sourceId === entry.id : row.linkedExpenseId === entry.id));
        if (!booking || M.minutes(booking.time) === null) continue;
        ({ date } = booking); at = M.minutes(booking.time) + 45; pre = true;
      }
      const day = view.days.find(row => row.date === date);
      if (!day) continue;
      const written = Number(entry.createdAt) > 1e11 ? Number(entry.createdAt) : 0;
      if (at === null && written && M.dateInZone(zone || undefined, new Date(written)) === date) at = clockIn(written);
      if (at === null) { const linked = list(trip.itineraryItems).find(item => item.expenseId === entry.id && M.minutes(item.time) !== null); if (linked) at = M.minutes(linked.time); }
      const row = { id: entry.id, index: day.index, at, amount, pre, name: entry.description || entry.category || '' };
      if (at === null) { if (!spread.has(day.index)) spread.set(day.index, []); spread.get(day.index).push(row); }
      rows.push(row);
    }
    // Entries without a usable time are laid out evenly through the day.
    spread.forEach((group, index) => { const blocks = view.days[index].blocks, from = Math.max(view.h0 * 60 + 60, blocks[0]?.start ?? 600), to = Math.min(view.h1 * 60 - 60, Math.max(from + 60 * group.length, blocks.at(-1)?.stop ?? 1200)); group.forEach((row, i) => { row.at = Math.round(from + (to - from) * (i + .5) / group.length); row.loose = true; }); });
    return rows.sort((a, b) => a.index - b.index || a.at - b.at);
  }

  // The places of a day in order, without rides, flights and nightly stay marks.
  const marks = day => [...day.blocks.filter(row => row.item && !row.cutBefore && row.kind === 'stop' && !row.stay && !isFlight(row.item)), ...day.untimed.filter(row => row.kind === 'stop' && !row.stay && !isFlight(row.item))]
    .map(row => ({ id: row.id, item: row.item, booking: row.booking, tickets: row.tickets, name: row.name, art: row.art, icon: row.icon, tone: row.tone, time: row.from || '', done: row.done, current: Boolean(row.current) }));
  // Where the traveler stands: the stop of this moment, else the last one done.
  function here(view) {
    if (view.phase !== 'during') return '';
    const rows = view.days.filter(day => day.date <= view.today).flatMap(marks);
    return (rows.find(row => row.current) || rows.filter(row => row.done).at(-1))?.id || '';
  }
  // Too many places for the board: later ones fold into "+N". When the current
  // place would disappear, the visited ones fold instead, or both ends do.
  function fold(rows, limit, id = '') {
    if (rows.length <= limit) return rows;
    const n = rows.length, k = rows.findIndex(row => row.id === id);
    if (k < limit - 1) return [...rows.slice(0, limit - 1), { more: n - limit + 1 }];
    if (k >= n - limit + 1) return [{ more: n - limit + 1, past: true }, ...rows.slice(n - limit + 1)];
    const first = k - 1;
    return [{ more: first, past: true }, ...rows.slice(first, first + limit - 2), { more: n - first - limit + 2 }];
  }
  // Five places are 3 + 2 and seven are 4 + 3. An empty day still gets a row.
  function rowsOf(rows, per, limit, id = '') {
    const list_ = fold(rows, per * limit, id), count = Math.max(1, Math.ceil(list_.length / per)); let at = 0;
    return Array.from({ length: count }, (_, row) => { const size = Math.ceil((list_.length - at) / (count - row)); return list_.slice(at, at += size); });
  }

  return Object.freeze({ describe, brief, marks, here, fold, rowsOf, span, lanes, coins, legsTo, legMinutes, look, outdoors, isFlight, isRide, place, clock, short, weekday, gap, WET, DAY });
});
