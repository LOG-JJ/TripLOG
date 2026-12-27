(() => {
  'use strict';
  // The next thing to leave for. While the app is open this keeps one quiet
  // notification up to date, which a phone also shows on its lock screen.
  const K = window.TripLog.ui.kit, M = window.TripLog.features.travelCompanion.model, G = window.TripLog.features.glance.model, Prefs = window.TripLog.features.settings.preferences, Today = () => window.TripLog.features.travelCompanion.today;
  const TAG = 'triplog-next', AHEAD = 30;
  let shown = '', told = new Set();
  function read(trip = state) {
    const view = window.TripLog.features.glance.workspace.describe(trip), date = view.days.find(day => day.today)?.date || view.days[0]?.date; if (!date) return { view, info: null, next: null };
    const info = Today().read({ view, date, personal: {} }), row = info?.hero && !info.begun ? info.hero : info?.rest?.[0] || info?.hero || info?.rows?.[0]; if (!row) return { view, info, next: null };
    const way = Today().wayOf(row), leave = way?.depart || row.item.time || '', at = M.minutes(leave), left = info.live && at !== null ? at - info.now : null;
    return { view, info, next: { id: row.id, item: row.item, name: row.name, place: row.item.location || row.item.place, leave, begin: row.item.time || '', way, left } };
  }
  // Tickets of today that still have to be used, and what waits in a locker.
  function ticket(info) {
    if (!info?.live) return null;
    const rows = M.reservations(state).filter(row => row.type === 'transport' && row.date === info.date && row.time && M.minutes(row.time) >= info.now && M.minutes(row.time) - info.now <= 240).sort((a, b) => a.time.localeCompare(b.time)), row = rows[0];
    return row ? { title: `${row.serviceNumber || row.title} ${row.time}`, note: [row.from && row.to ? `${row.from} – ${row.to}` : '', row.terminal, row.gate ? `탑승구 ${row.gate}` : '', row.seat ? `좌석 ${row.seat}` : ''].filter(Boolean).join(', ') } : null;
  }
  function bag() {
    const store = window.TripLog.features.travelCompanion.toolsStore, row = store.shared('locker').filter(item => !item.done).sort((a, b) => `${a.date || '9'}${a.time || '99'}`.localeCompare(`${b.date || '9'}${b.time || '99'}`))[0];
    return row ? { title: `맡긴 짐 ${row.spot || row.what || ''}`.trim(), note: [row.place, row.time ? `${row.time}까지` : ''].filter(Boolean).join(', ') } : null;
  }
  async function notify(rows) {
    const text = rows.map(row => `${row.title}${row.note ? ` ${row.note}` : ''}`).join('\n'); if (text === shown) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') return; shown = text;
    try {
      const worker = await navigator.serviceWorker?.getRegistration();
      if (!rows.length) { for (const note of await worker?.getNotifications({ tag: TAG }) || []) note.close(); return; }
      const [first, ...rest] = rows, options = { tag: TAG, body: [first.note, ...rest.map(row => `${row.title} ${row.note}`)].filter(Boolean).join('\n'), silent: true, icon: '/icons/triplog-icon-192.png' };
      if (worker?.active) await worker.showNotification(first.title, options); else new Notification(first.title, options);
    } catch (_) { /* The app itself still shows the same thing. */ }
  }
  function tick() {
    if (typeof state === 'undefined' || !state.startDate) return; let now; try { now = read(); } catch (_) { return; }
    const { info, next } = now; if (!info?.live) { if (shown) notify([]); return; }
    const soon = next && next.left !== null && next.left >= 0 && next.left <= AHEAD, key = next && `${state.id}:${info.date}:${next.id}:${next.leave}`;
    const rows = [Prefs.get('lockDepart') && soon ? { title: `${next.leave} 출발`, note: next.name } : null, Prefs.get('lockTicket') ? ticket(info) : null, Prefs.get('lockLocker') ? bag() : null].filter(Boolean);
    notify(rows);
    if (!soon || !Prefs.get('depart') || told.has(key)) return; told.add(key);
    const map = M.directions?.(next.item, state) || window.buildTripPlaceSearchUrl?.(next.place) || '';
    window.TripLog.ui.toast.show({ title: `${next.name}${next.begin ? ` ${next.begin}` : ''}`, note: `출발 ${next.leave}`, icon: 'bell', tone: 'lilac', time: 12000, ...(map ? { act: { label: '길찾기', icon: 'nav', fill: 'sky', run: () => window.open(map, '_blank', 'noopener') } } : {}) });
  }
  async function allow() { if (!('Notification' in window)) return 'none'; if (Notification.permission === 'default') await Notification.requestPermission().catch(() => {}); shown = ''; tick(); return Notification.permission; }
  function start() { Prefs.load().then(tick); setInterval(tick, 30000); document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); }); }
  window.TripLog.register('features.settings.departure', { start, read, tick, allow, ticket, bag });
})();
