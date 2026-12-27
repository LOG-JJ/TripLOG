(() => {
  'use strict';
  // One quiet notice when someone else on the trip changed something here.
  const People = window.TripLog.features.settings.people, told = new Set();
  let timer = 0, last = 0;
  const FRESH = 3 * 60000, REST = 15000;
  async function notice() {
    await People.load(true);
    const me = People.me().id, rows = People.recent(12).filter(row => row.actor !== me && row.actor && !told.has(`${state.id}:${row.sequence}`) && Date.now() - row.created < FRESH);
    if (!rows.length || document.visibilityState === 'hidden') return;
    rows.forEach(row => told.add(`${state.id}:${row.sequence}`));
    if (Date.now() - last < REST) return; last = Date.now();
    const [row] = rows, item = row.kind === 'itinerary' && !row.gone ? findItineraryItem(row.id) : null, what = /(추가|삭제|변경)/.exec(row.title)?.[0] || '변경', title = item ? [item.place, item.time].filter(Boolean).join(' ') : row.name || row.title;
    const go = item ? () => { window.TripLog.features.redesign.workspace.navigate('itinerary', { date: item.date }); startItineraryEdit(findItineraryItem(row.id)); } : row.kind === 'expense' && !row.gone ? () => { window.TripLog.features.redesign.workspace.navigate('budget'); } : () => window.TripLog.features.settings.saving.open();
    window.TripLog.ui.toast.show({ title, note: `${row.who}, ${row.part ? `${row.part} ` : ''}${what}${rows.length > 1 ? ` 외 ${rows.length - 1}` : ''}`, face: row.face ?? 1, tone: 'sky', act: { label: '보기', icon: 'right', run: go } });
  }
  window.addEventListener('triplog:trip-merged', event => { if (event.detail.id !== state.id) return; clearTimeout(timer); timer = setTimeout(() => notice().catch(() => { /* The change itself is already on the page. */ }), 900); });
  window.TripLog.register('features.settings.peers', { notice });
})();
