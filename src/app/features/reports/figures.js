(() => {
  'use strict';
  // The numbers of the report. Totals, shares and plan times come from the
  // shared calculations; this file only arranges them for the drawings.
  const Costs = window.TripLog.shared.travelCosts, M = window.TripLog.features.travelCompanion.model, G = window.TripLog.features.glance.model, P = window.TripLog.features.expenses.money, Art = window.TripLog.shared.itineraryArt;
  const PRE = '__pretrip__', SCOPES = [['all', '전체'], ['trip', '여행 중'], ['pre', '사전']], KINDS = [['sightseeing', '명소', 'camera', 'mint'], ['food', '맛집', 'fork', 'orange'], ['shopping', '쇼핑', 'shop', 'pink'], ['etc', '기타', 'dots', 'gray']];
  const weekday = date => '일월화수목금토'[new Date(`${date}T12:00:00Z`).getUTCDay()], amountOf = entry => Number(entry.amount) || 0;
  const entriesOf = (scope, trip = state) => (trip.entries || []).filter(entry => entry && typeof entry === 'object' && (scope === 'all' || (scope === 'pre') === (entry.date === PRE)));
  const describe = () => window.TripLog.features.glance.workspace.describe();

  // Every day of the trip has a column; money dated outside it gets its own.
  function columns(entries, { dates, today, dateOf = entry => entry.date }) {
    const known = [...new Set([...dates, ...entries.map(dateOf).filter(date => date !== PRE)])].sort((a, b) => (M.validDate(a) ? a : '~').localeCompare(M.validDate(b) ? b : '~'));
    return known.map(date => {
      const own = entries.filter(entry => dateOf(entry) === date), kinds = P.CATS.map(name => [name, own.reduce((sum, entry) => sum + (P.catName(entry.category) === name ? Math.max(0, amountOf(entry)) : 0), 0)]).filter(row => row[1] > 0).sort((a, b) => b[1] - a[1]);
      const real = M.validDate(date);
      return { date, real, kinds, amount: own.reduce((sum, entry) => sum + amountOf(entry), 0), today: date === today, ahead: real && date > today && !own.length, weekday: real ? weekday(date) : '?', day: real ? Number(date.slice(8)) : 0, month: real ? Number(date.slice(5, 7)) : 0, inside: dates.includes(date) };
    });
  }
  function costs(scope = 'all', trip = state) {
    const view = window.TripLog.features.expenses.budget.read(), entries = entriesOf(scope, trip), sum = Costs.summarize({ ...trip, entries }), all = Costs.summarize(trip), named = entries.map(entry => ({ ...entry, category: P.catName(entry.category) }));
    const shares = Costs.categoryShares(named), gone = view.days.filter(day => day.date <= view.today), average = gone.length ? gone.reduce((total, day) => total + day.amount, 0) / gone.length : null;
    const days = scope === 'pre' ? columns(entries, { dates: [], today: view.today, dateOf: entry => Costs.paymentDate(entry) || '' }) : columns(entriesOf('trip', trip), { dates: view.dates, today: view.today });
    const paid = new Map(P.members().map(member => [member.key, 0])), rows = entries.map(P.rowOf);
    for (const row of rows) paid.set(row.payer, (paid.get(row.payer) || 0) + row.won);
    return { scope, entries, rows, total: sum.total, refunds: sum.refunds, count: sum.count, people: all.members, each: Math.round(sum.total / all.members), pretrip: all.pretrip, during: all.during, all: all.total, average, days, perDay: scope === 'pre' ? 0 : Math.max(0, view.perDay),
      kinds: shares.map(row => ({ name: row.name, amount: row.amount, share: Costs.formatShare(row.ratio * 100), count: named.filter(entry => entry.category === row.name && amountOf(entry) > 0).length })), back: named.filter(entry => amountOf(entry) < 0).length,
      paid: [...paid].map(([key, amount]) => ({ key, amount })).sort((a, b) => b.amount - a.amount), top: rows.slice().sort((a, b) => b.won - a.won).filter(row => row.won > 0) };
  }

  /* ---- Plan ---- */
  function plan(date = 'all', sort = 'schedule') {
    const view = describe(), data = M.analysis(state, date, sort), day = view.days.find(row => row.date === date) || null;
    const kinds = KINDS.map(([id, label, icon, tone]) => ({ id, label, icon, tone, minutes: data.stays.reduce((sum, item) => sum + ((KINDS.some(row => row[0] === item.theme) ? item.theme : 'etc') === id ? item.minutes || 0 : 0), 0) })).filter(row => row.minutes).sort((a, b) => b.minutes - a.minutes);
    const arts = [...new Set(M.analysis(state, date).stays.filter(item => item.minutes !== 0).map(item => G.look(item, state).art))];
    const ways = data.missing.filter(row => row.kind === 'transit'), stays = data.missing.filter(row => row.kind === 'stay');
    return { ...data, view, day, date, kinds, arts, ways, open: stays, longest: Math.max(1, ...M.analysis(state).stays.map(item => item.minutes || 0)) };
  }

  /* ---- Looking back ---- */
  function records() {
    const view = describe(), past = view.phase === 'after', data = M.analysis(state), marks = view.days.flatMap(G.marks), done = marks.filter(row => row.done), now = view.phase === 'during';
    const seen = new Set(done.map(row => row.id)), pick = (rows, of) => rows.filter(row => of(row) > 0).reduce((best, row) => !best || of(row) > of(best) ? row : best, null);
    const mine = rows => { const own = now ? rows.filter(row => seen.has(row.id)) : rows; return own.length ? own : rows; };
    const longest = pick(mine(data.stays), row => row.minutes || 0);
    const rides = new Map(); data.groups.forEach(group => group.connections.forEach(row => { const own = rides.get(row.itemId) || { id: row.itemId, from: row.from, title: row.title, minutes: 0, ways: [] }; own.minutes += row.minutes || 0; own.ways.push(row.leg); rides.set(row.itemId, own); }));
    const ride = pick(mine([...rides.values()]), row => row.minutes), walk = [...rides.values()].flatMap(row => row.ways).filter(leg => leg?.trans === 'walk').reduce((sum, leg) => sum + (Number(leg.duration) || 0), 0);
    const spent = costs('all'), types = new Map();
    for (const row of marks) { const art = Art.catalog[row.art]; if (!row.item || !art || art.id === art.group || ['transport', 'lodging'].includes(row.item.theme)) continue; types.set(art.id, { art: art.id, label: art.label, tone: row.tone, count: (types.get(art.id)?.count || 0) + 1 }); }
    const most = pick([...types.values()], row => row.count), early = marks.filter(row => row.item && row.item.theme !== 'transport' && M.minutes(row.item.time) !== null).reduce((best, row) => !best || M.minutes(row.item.time) < M.minutes(best.item.time) ? row : best, null);
    const look = id => { const item = (state.itineraryItems || []).find(row => row.id === id); return item ? G.look(item, state) : { art: 'travel', tone: 'gray' }; };
    return { view, past, now, places: past || !now ? new Set(marks.map(row => row.name)).size : new Set(done.map(row => row.name)).size, bookings: M.reservations(state).length, spent: spent.total, walk, longest: longest && { ...longest, ...look(longest.id) }, ride, top: spent.top[0] || null, most: most?.count > 1 ? most : null, early: early && { ...early, ...look(early.id) } };
  }
  window.TripLog.register('features.reports.figures', { PRE, SCOPES, KINDS, entriesOf, columns, costs, plan, records, describe });
})();
