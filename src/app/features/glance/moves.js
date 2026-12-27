(function (root, factory) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('../travel-companion/model') : root.TripLog.features.travelCompanion.model, node ? require('./model') : root.TripLog.features.glance.model, node ? require('../../shared/itinerary-order') : root.TripLogItineraryOrder);
  if (node) module.exports = api;
  root.TripLog?.register('features.glance.moves', api);
})(typeof window === 'undefined' ? globalThis : window, function (M, G, Order) {
  'use strict';
  // Moving a stop, or swapping two days, also moves what is tied to it: the
  // transit expense and the ticket saved in the app. A hotel night and a paid
  // flight keep the date of their own booking.
  const list = value => Array.isArray(value) ? value.filter(row => row && typeof row === 'object') : [];
  const shift = (date, count) => new Date(Date.parse(`${date}T12:00:00Z`) + count * 86400000).toISOString().slice(0, 10);
  const clock = value => `${String(Math.floor(value / 60) % 24).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
  const linkedStay = (trip, item) => item.reservationStayDate || M.reservations(trip).some(row => row.type === 'stay' && row.id === item.linkedReservationId);
  function pinned(trip, item) {
    if (!item) return 'missing';
    if (linkedStay(trip, item)) return 'stay';
    if (String(item.linkedReservationId || '').startsWith('entry:') && M.reservations(trip).some(row => row.id === item.linkedReservationId)) return 'booking';
    return '';
  }
  // The start is held back so that a stop that fits in its day still does.
  function times(item, time) {
    const start = M.minutes(time), current = G.span(item);
    if (start === null) return { time: item.time || '', endTime: item.endTime || '', days: null };
    if (!current || current.end === null) return { time, endTime: current?.zone ? item.endTime : '', days: null };
    const length = current.end - current.start, inside = current.end < G.DAY, from = inside ? Math.max(0, Math.min(start, G.DAY - 1 - length)) : start, end = from + length;
    return { time: clock(from), endTime: clock(end % G.DAY), days: Math.floor(end / G.DAY) };
  }
  function relocate(trip, item, date, time) {
    const next = { ...item, date }, moved = time === undefined || time === item.time ? null : times(item, time);
    if (moved) { next.time = moved.time; next.endTime = moved.endTime; }
    const route = item.transportReservation;
    if (route?.arrivalDate && M.validDate(route.arrivalDate)) next.transportReservation = { ...route, arrivalDate: shift(date, moved?.days ?? Math.max(0, G.gap(item.date, route.arrivalDate))) };
    if (item.itineraryOrder?.date === item.date && date !== item.date) delete next.itineraryOrder;
    const reservations = list(trip.travelCompanion?.reservations).filter(row => (item.linkedReservationId === `manual:${row.id}` || row.linkedItineraryId === item.id) && row.type !== 'stay' && row.date === item.date).map(row => ({
      ...row, date, ...(row.time && row.time === item.time ? { time: next.time } : {}), ...(row.endTime && row.endTime === item.endTime ? { endTime: next.endTime } : {}),
      ...(row.arrivalDate && M.validDate(row.arrivalDate) ? { arrivalDate: shift(date, moved?.days ?? Math.max(0, G.gap(row.date, row.arrivalDate))) } : {}),
    }));
    const entries = item.expenseId && date !== item.date ? list(trip.entries).filter(entry => entry.id === item.expenseId && entry.date === item.date).map(entry => ({ ...entry, date })) : [];
    return { item: next, reservations, entries };
  }
  function apply(trip, changes) {
    const items = new Map(changes.map(row => [row.item.id, row.item])), reservations = new Map(changes.flatMap(row => row.reservations.map(value => [value.id, value]))), entries = new Map(changes.flatMap(row => row.entries.map(value => [value.id, value])));
    const swap = (rows, map) => map.size ? list(rows).map(row => map.get(row.id) || row) : rows;
    const pick = (rows, map) => list(rows).filter(row => map.has(row.id));
    return { changed: items.size > 0, itineraryItems: swap(trip.itineraryItems, items), entries: swap(trip.entries, entries),
      travelCompanion: reservations.size ? { ...trip.travelCompanion, reservations: swap(trip.travelCompanion?.reservations, reservations) } : trip.travelCompanion,
      bookings: reservations.size,
      // Enough to undo exactly these rows and leave later edits alone.
      undo: { before: { items: pick(trip.itineraryItems, items), entries: pick(trip.entries, entries), reservations: pick(trip.travelCompanion?.reservations, reservations) }, after: { items: [...items.values()], entries: [...entries.values()], reservations: [...reservations.values()] } } };
  }
  function moveItem(trip, id, { date, time } = {}) {
    const item = list(trip.itineraryItems).find(row => row.id === id), target = date || item?.date, reason = pinned(trip, item);
    if (!item) return { changed: false, reason: 'missing' };
    if (!M.days(trip).includes(target)) return { changed: false, reason: 'outside' };
    if (time !== undefined && M.minutes(time) === null) return { changed: false, reason: 'time' };
    if (target === item.date && (time === undefined || time === (item.time || ''))) return { changed: false, reason: 'same' };
    if (reason === 'booking' || reason === 'stay' && target !== item.date) return { changed: false, reason };
    const change = relocate(trip, item, target, time);
    return { ...apply(trip, [change]), item: change.item };
  }
  function swapDays(trip, first, second) {
    const dates = M.days(trip);
    if (first === second || !dates.includes(first) || !dates.includes(second)) return { changed: false, reason: 'outside', moved: 0, kept: [] };
    const kept = [], changes = [];
    for (const item of list(trip.itineraryItems)) {
      if (item.date !== first && item.date !== second) continue;
      if (pinned(trip, item)) { kept.push(item); continue; }
      const date = item.date === first ? second : first, change = relocate(trip, item, date);
      // Both days trade places whole, so a hand-made order goes along.
      if (item.itineraryOrder?.date === item.date) change.item.itineraryOrder = { ...item.itineraryOrder, date };
      changes.push(change);
    }
    return { ...apply(trip, changes), moved: changes.length, kept };
  }
  // What the swap changes for the traveller, before anything is saved.
  function swapEffect(trip, first, second, { weather = () => null, sun = () => null } = {}) {
    const next = swapDays(trip, first, second), sky = { [first]: weather(first), [second]: weather(second) }, known = Boolean(sky[first] && sky[second]);
    const stops = source => list(source).filter(item => (item.date === first || item.date === second) && item.theme !== 'transport' && item.theme !== 'lodging');
    const wet = source => stops(source).filter(item => G.WET.has(sky[item.date]?.kind) && G.outdoors(item, trip)).length;
    const evening = item => { const time = G.span(item), set = M.minutes(sun(item.date)?.sunset); return time?.end && set !== null && time.start < set && time.end > set && G.outdoors(item, trip); };
    const view = stops(trip.itineraryItems).find(evening), after = view && next.changed ? next.itineraryItems.find(item => item.id === view.id) : null;
    return { next, wet: known ? [wet(trip.itineraryItems), wet(next.changed ? next.itineraryItems : trip.itineraryItems)] : null, sunset: known && view && after ? [sky[view.date], sky[after.date]] : null, bookings: next.bookings || 0 };
  }
  // Restores only rows nobody has touched since; null means there is nothing left to undo.
  function undo(trip, record, equal = (a, b) => JSON.stringify(a) === JSON.stringify(b)) {
    const clean = row => { const { _syncPosition, updatedAt, ...rest } = row; return rest; };
    const restore = (rows, before, after) => { const old = new Map(before.map(row => [row.id, row])), now = new Map(after.map(row => [row.id, row])); let count = 0;
      const result = list(rows).map(row => { if (!old.has(row.id) || !equal(clean(row), clean(now.get(row.id)))) return row; count++; return old.get(row.id); }); return { result, count }; };
    const items = restore(trip.itineraryItems, record.before.items, record.after.items);
    if (items.count !== record.before.items.length) return null;
    const entries = restore(trip.entries, record.before.entries, record.after.entries), reservations = restore(trip.travelCompanion?.reservations, record.before.reservations, record.after.reservations);
    if (entries.count !== record.before.entries.length || reservations.count !== record.before.reservations.length) return null;
    return { itineraryItems: items.result, entries: entries.result, travelCompanion: record.before.reservations.length ? { ...trip.travelCompanion, reservations: reservations.result } : trip.travelCompanion };
  }
  // Puts a stop at a place in a day. Within a day the stops in between slide:
  // each keeps its length and the pauses stay where they were. A booked stop
  // keeps its hour, so then only the order changes.
  function arrange(trip, id, { date, index = null } = {}) {
    const items = list(trip.itineraryItems), item = items.find(row => row.id === id), to = date || item?.date, reason = pinned(trip, item);
    if (!item) return { changed: false, reason: 'missing' };
    if (to !== item.date && !M.days(trip).includes(to)) return { changed: false, reason: 'outside' };
    if (to !== item.date && reason) return { changed: false, reason };
    const old = Order.sort(items.filter(row => row.date === to)), rest = old.filter(row => row.id !== id), own = G.span(item);
    const spot = index === null ? rest.filter(row => { const time = G.span(row); return time && own ? time.start <= own.start : Boolean(time); }).length : Math.max(0, Math.min(rest.length, index)), order = [...rest.slice(0, spot), item, ...rest.slice(spot)], changes = [];
    if (to === item.date) {
      const from = old.indexOf(item); if (from === spot) return { changed: false, reason: 'same' };
      const a = Math.min(from, spot), b = Math.max(from, spot), before = old.slice(a, b + 1).map(row => ({ row, time: G.span(row) }));
      if (before.every(({ row, time }) => time && !pinned(trip, row) && (time.end === null ? !time.zone : time.end < G.DAY))) {
        before.forEach((part, i) => { const next = before[i + 1]; part.length = part.time.end === null ? Math.max(0, Math.min(60, next ? next.time.start - part.time.start : 60)) : part.time.end - part.time.start; part.pause = next ? Math.max(0, next.time.start - part.time.start - part.length) : 0; });
        let at = before[0].time.start;
        order.slice(a, b + 1).forEach((row, i) => { const part = before.find(other => other.row === row); if (at !== part.time.start) changes.push(relocate(trip, row, to, clock(Math.min(G.DAY - 1, at)))); at += part.length + before[i].pause; });
      }
    } else {
      const left = rest[spot - 1] && G.span(rest[spot - 1]), right = rest[spot] && G.span(rest[spot]); let time;
      if (own && (left && left.start > own.start || right && right.start < own.start)) time = clock(left ? Math.min(G.DAY - 1, (left.end ?? left.start + 60) + 20) : Math.max(0, right.start - 20 - (own.end ? own.end - own.start : 60)));
      changes.push(relocate(trip, item, to, time));
    }
    const result = apply(trip, changes), ids = order.map(row => row.id), base = result.itineraryItems || items, day = Order.sort(base.filter(row => row.date === to));
    const itineraryItems = day.every((row, i) => row.id === ids[i]) ? base : base.map(row => row.date === to ? { ...row, itineraryOrder: { date: to, rank: (ids.indexOf(row.id) + 1) * 1024 } } : row);
    return { changed: true, itineraryItems, entries: result.entries, travelCompanion: result.travelCompanion };
  }
  return Object.freeze({ arrange, pinned, times, moveItem, swapDays, swapEffect, undo });
});
