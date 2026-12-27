(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TripLog.register('features.search.model', api);
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  const normalize = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase('ko-KR').replace(/\s+/g, '');
  const list = value => Array.isArray(value) ? value.filter(row => row && typeof row === 'object') : [];
  // Every word must appear somewhere in the row, in any order.
  function matcher(query) {
    const words = String(query || '').trim().split(/\s+/).map(normalize).filter(Boolean);
    return fields => { const haystack = normalize(fields.filter(Boolean).join(' ')); return words.length > 0 && words.every(word => haystack.includes(word)); };
  }
  const byDate = (a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999')) || String(a.time || '99:99').localeCompare(String(b.time || '99:99'));
  function find(trips, query, reservationsOf) {
    const matches = matcher(query), plans = [], bookings = [], expenses = [];
    for (const trip of trips) {
      list(trip.itineraryItems).filter(row => matches([row.place, row.location, row.memo])).sort(byDate).forEach(row => plans.push({ trip, row }));
      reservationsOf(trip).filter(row => matches([row.title, row.reference, row.location, row.from, row.to, row.operator, row.serviceNumber])).forEach(row => bookings.push({ trip, row }));
      list(trip.entries).filter(row => matches([row.description, row.note, row.category, row.bookingCode])).sort(byDate).forEach(row => expenses.push({ trip, row }));
    }
    return { plans, bookings, expenses };
  }
  // Split the original text around the first visible match of the query.
  function mark(value, query) {
    const source = String(value ?? ''), word = String(query || '').trim().split(/\s+/)[0] || '';
    const at = word ? source.toLocaleLowerCase('ko-KR').indexOf(word.toLocaleLowerCase('ko-KR')) : -1;
    return at < 0 ? [source, '', ''] : [source.slice(0, at), source.slice(at, at + word.length), source.slice(at + word.length)];
  }
  return Object.freeze({ find, mark, normalize });
});
