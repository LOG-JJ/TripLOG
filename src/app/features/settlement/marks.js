(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TripLog?.register('features.settlement.marks', api);
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  // What a settlement and a budget need besides the expenses themselves: money
  // already sent, account notes, budgets per category. Each is one row of
  // settlement.customShares, so it is synchronized, exported and hidden from
  // members together with the expenses. Rows are emptied, never removed.
  const isAmount = value => Number.isSafeInteger(value) && value > 0;
  const shares = trip => trip?.settlement?.customShares && typeof trip.settlement.customShares === 'object' ? trip.settlement.customShares : {};
  const write = (trip, values) => ({ ...(trip.settlement || {}), customShares: { ...shares(trip), ...values } });
  const pairKey = (from, to) => `transfer:${from}>${to}`;

  function transfers(trip, members) {
    const known = members && new Set(members.map(member => member.key));
    return Object.entries(shares(trip)).flatMap(([key, value]) => {
      const pair = /^transfer:(.+)>(.+)$/.exec(key);
      if (!pair || !isAmount(value?.amount) || known && !(known.has(pair[1]) && known.has(pair[2]))) return [];
      return [{ fromKey: pair[1], toKey: pair[2], amount: value.amount, at: String(value.at || ''), by: String(value.by || '') }];
    }).sort((a, b) => a.at.localeCompare(b.at) || a.fromKey.localeCompare(b.fromKey));
  }
  const sentBetween = (trip, from, to) => { const value = shares(trip)[pairKey(from, to)]; return isAmount(value?.amount) ? value.amount : 0; };
  // Marking adds to what this pair settled before, so a later change of the
  // expenses only asks for the difference.
  const send = (trip, { fromKey, toKey, amount }, { at = '', by = '' } = {}) => write(trip, { [pairKey(fromKey, toKey)]: { amount: sentBetween(trip, fromKey, toKey) + amount, at, by } });
  const clear = (trip, rows) => write(trip, Object.fromEntries(rows.map(row => [pairKey(row.fromKey, row.toKey), { amount: 0, at: '', by: '' }])));
  function balances(summaries, sent) {
    const moved = new Map(summaries.map(member => [member.key, member.balance]));
    for (const row of sent) { moved.set(row.fromKey, moved.get(row.fromKey) + row.amount); moved.set(row.toKey, moved.get(row.toKey) - row.amount); }
    return summaries.map(member => ({ ...member, balance: moved.get(member.key) }));
  }

  const account = (trip, key) => { const value = shares(trip)[`account:${key}`]; return typeof value === 'string' ? value.slice(0, 120) : ''; };
  const setAccount = (trip, key, text) => write(trip, { [`account:${key}`]: String(text || '').trim().slice(0, 120) });

  function budgets(trip) {
    return Object.fromEntries(Object.entries(shares(trip)).flatMap(([key, value]) => key.startsWith('budget:') && isAmount(value) ? [[key.slice(7), value]] : []));
  }
  const alert = trip => shares(trip)['alert:day'] !== 'off';
  const setAlert = (trip, on) => write(trip, { 'alert:day': on ? 'on' : 'off' });
  const setBudgets = (trip, values) => write(trip, Object.fromEntries(Object.entries(values).map(([name, value]) => [`budget:${name}`, Math.max(0, Math.round(Number(value) || 0))])));
  return Object.freeze({ transfers, sentBetween, send, clear, balances, account, setAccount, budgets, setBudgets, alert, setAlert });
});
