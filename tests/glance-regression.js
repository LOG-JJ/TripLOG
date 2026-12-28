// The summary's plan: what the timetable knows, and what moving a stop takes along.
const assert = require('node:assert/strict');
const G = require('../src/app/features/glance/model');
const V = require('../src/app/features/glance/moves');
const R = require('../src/app/features/glance/route-model');
const day = n => `2026-11-0${n}`;
const stop = (id, date, time, endTime, extra = {}) => ({ id, date, time, endTime, place: id, theme: 'sightseeing', ...extra });
const trip = (items, extra = {}) => ({ id: 't', startDate: day(1), endDate: day(4), city: '도쿄', entries: [], itineraryItems: items, travelCompanion: { reservations: [] }, ...extra });
const view = (source, options = {}) => G.describe(source, { today: day(2), time: '15:00', ...options });

// Overlaps get lanes, missing times stay out of the grid, and the night belongs to its evening.
{
  const days = view(trip([stop('a', day(2), '10:00', '12:00'), stop('b', day(2), '11:00', '13:00'), stop('c', day(2), '13:00', '14:00'), stop('film', day(2), '23:30', '02:10'), stop('someday', day(2), '', ''), stop('lost', '', '09:00', '')])).days, rows = days[1].blocks;
  const lane = id => rows.find(row => row.id === id);
  assert.equal(lane('a').lanes, 2); assert.notEqual(lane('a').lane, lane('b').lane); assert.equal(lane('c').lanes, 1);
  assert(lane('film').stop > G.DAY, 'A late film runs past midnight on its own day');
  assert.deepEqual(days[1].untimed.map(row => row.id), ['someday']);
}
for (const count of [1, 5, 24, 60]) {
  const end = new Date(Date.UTC(2026, 10, count)).toISOString().slice(0, 10), result = view(trip([], { endDate: end }));
  assert.equal(result.days.length, count);
}

// A stop takes its ticket and transit expense; the night and the paid flight stay.
const booked = trip([
  stop('tower', day(2), '16:10', '17:40', { linkedReservationId: 'manual:ticket' }),
  stop('bus', day(2), '22:00', '06:00', { theme: 'transport', expenseId: 'fare', transportReservation: { arrivalDate: day(3) }, itineraryOrder: { date: day(2), rank: 1 } }),
  stop('hotel', day(2), '18:00', '', { theme: 'lodging', linkedReservationId: 'manual:room' }),
  stop('flight', day(2), '09:00', '', { theme: 'transport', linkedReservationId: 'entry:air:out' }),
  stop('park', day(3), '10:00', '11:00'),
], {
  entries: [{ id: 'fare', date: day(2), amount: 100 }, { id: 'lunch', date: day(2), amount: 50 }, { id: 'air', date: '__pretrip__', category: '교통', pretripType: 'flight', flightDepartDate: day(2), flightDepartTime: '09:00', flightFrom: 'ICN', flightTo: 'NRT', amount: 1 }],
  travelCompanion: { reservations: [{ id: 'ticket', type: 'activity', date: day(2), time: '16:10', endTime: '17:40' }, { id: 'room', type: 'stay', date: day(2), endDate: day(4) }] },
});
const frozen = JSON.stringify(booked), byId = (rows, id) => rows.find(row => row.id === id);
{
  const next = V.moveItem(booked, 'tower', { date: day(3), time: '15:00' });
  assert.deepEqual([next.item.date, next.item.time, next.item.endTime], [day(3), '15:00', '16:30'], 'The length of a stop is kept');
  assert.deepEqual(byId(next.travelCompanion.reservations, 'ticket'), { id: 'ticket', type: 'activity', date: day(3), time: '15:00', endTime: '16:30' });
  assert.deepEqual(byId(next.travelCompanion.reservations, 'room'), booked.travelCompanion.reservations[1]);
  const late = V.moveItem(booked, 'tower', { time: '23:50' });
  assert.deepEqual([late.item.time, late.item.endTime], ['22:29', '23:59'], 'A stop that fits in its day still does');
}
{
  const next = V.moveItem(booked, 'bus', { date: day(3) });
  assert.equal(next.item.transportReservation.arrivalDate, day(4)); assert.equal(next.item.itineraryOrder, undefined);
  assert.equal(byId(next.entries, 'fare').date, day(3)); assert.equal(byId(next.entries, 'lunch').date, day(2));
}
assert.equal(V.moveItem(booked, 'hotel', { date: day(3) }).reason, 'stay');
assert.equal(V.moveItem(booked, 'park', { date: '2026-12-25' }).reason, 'outside');
assert.equal(V.moveItem(booked, 'park', { date: day(3), time: '10:00' }).reason, 'same');
assert.equal(V.moveItem(booked, 'gone', { date: day(3) }).reason, 'missing');

// Two days trade places; undo puts back only rows nobody has touched since.
{
  const next = V.swapDays(booked, day(2), day(3)), after = { ...booked, ...next }, moved = Object.fromEntries(next.itineraryItems.map(row => [row.id, row.date]));
  assert.deepEqual([moved.tower, moved.bus, moved.park, moved.hotel], [day(3), day(3), day(2), day(2)]);
  assert.equal(byId(next.itineraryItems, 'bus').itineraryOrder.date, day(3)); assert.equal(next.bookings, 1);
  assert(next.kept.some(row => row.id === 'hotel'));
  const back = V.undo(after, next.undo);
  assert.deepEqual([back.itineraryItems, back.entries, back.travelCompanion], [booked.itineraryItems, booked.entries, booked.travelCompanion]);
  const later = { ...after, itineraryItems: after.itineraryItems.map(row => row.id === 'lunch' || row.id === 'tower' ? { ...row, memo: '새 메모' } : row) };
  assert.equal(V.undo(later, next.undo), null, 'A later edit is never overwritten');
  assert.equal(V.swapDays(booked, day(2), day(2)).changed, false);
}
assert.equal(JSON.stringify(booked), frozen, 'Nothing here writes to the trip itself');

// Routes: a stop at the bed is the bed, unknown places are listed, not guessed.
{
  const at = { hotel: { lat: 35.74, lon: 139.72 }, tower: { lat: 35.65, lon: 139.7 } };
  const source = view(trip([stop('tower', day(2), '10:00', ''), stop('hotel', day(2), '20:00', '', { theme: 'lodging' }), stop('nowhere', day(2), '12:00', '')], { travelCompanion: { reservations: [{ id: 'room', type: 'stay', title: '호텔', date: day(1), endDate: day(4) }] } }));
  const route = R.build(source, { point: item => at[item.id] || null, home: () => at.hotel, colors: ['#111'] });
  assert.deepEqual(route.days[1].stops.map(row => [row.name, Boolean(row.bed)]), [['호텔', true], ['tower', false], ['hotel', true]]);
  assert(route.missing.some(row => row.name === 'nowhere')); assert(!R.valid({ lat: 0, lon: 0 }) && !R.valid({ lat: 91, lon: 1 }));
}
{
  const items = ['bakery','coffee','again','unknown','gallery'].map((name, i) => stop(name, day(2), (10+i) + ':00', ''));
  const positions = { bakery: 35.68, coffee: 35.6804, again: 35.68, gallery: 35.69 };
  const route = R.build(view(trip(items)), { point: item => ({ lat: positions[item.id], lon: 139.76 }), home: () => null, colors: ['#111'] });
  assert.deepEqual(route.days[1].stops.map(p => p.mark.no), [1, 2, 3, 5], 'neighbour and revisit both keep their own visit number');
  assert.equal(route.days[1].legs.length, 2, 'do not draw a direct path over a missing stop');
}
console.log('PASS glance: lanes, midnight, long trips, moves, day swaps, linked bookings and expenses, undo and routes.');
