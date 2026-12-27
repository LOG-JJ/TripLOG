(() => {
  'use strict';
  // One way for the redesigned screens to change the trip: apply, save, put
  // back when saving fails, and offer to undo exactly the rows that changed.
  const KINDS = { itineraryItems: 'itinerary', entries: 'expense', packingList: 'packing', companions: 'participant', reservations: 'reservation' };
  const same = (a, b) => window.TripLogSyncModel ? window.TripLogSyncModel.equal(a ?? null, b ?? null) : JSON.stringify(a) === JSON.stringify(b);
  const clean = row => { if (!row || typeof row !== 'object') return row; const { _syncPosition, updatedAt, ...rest } = row; return rest; };
  const rows = value => Array.isArray(value) ? value : [];
  const collections = trip => ({ itineraryItems: rows(trip.itineraryItems), entries: rows(trip.entries), packingList: rows(trip.packingList), companions: rows(trip.companions), reservations: rows(trip.travelCompanion?.reservations) });
  let running = null;
  function record(before, after, keys) {
    const old = collections(before), now = collections(after), lists = {};
    for (const name of Object.keys(KINDS)) {
      if (old[name] === now[name]) continue;
      const a = new Map(old[name].filter(row => row?.id).map(row => [row.id, row])), b = new Map(now[name].filter(row => row?.id).map(row => [row.id, row])), changed = [];
      for (const [id, row] of a) if (!b.has(id)) changed.push({ id, before: row, after: null, index: old[name].indexOf(row) }); else if (!same(clean(row), clean(b.get(id)))) changed.push({ id, before: row, after: b.get(id) });
      for (const [id, row] of b) if (!a.has(id)) changed.push({ id, before: null, after: row });
      if (changed.length) lists[name] = changed;
    }
    const plain = {};
    for (const key of keys) if (!KINDS[key] && key !== 'travelCompanion' && !same(before[key], after[key])) plain[key] = [before[key], after[key]];
    return { lists, plain };
  }
  const removed = change => Object.entries(change.lists).flatMap(([name, list]) => list.filter(row => !row.after).map(row => [KINDS[name], row.id]));
  // A removed row may already be gone on the server for good, so it returns
  // under a new id and everything that pointed at it follows.
  function reverse(change) {
    const now = collections(state), ids = new Map(), result = {};
    for (const [name, list] of Object.entries(change.lists)) {
      const map = new Map(now[name].map(row => [row.id, row]));
      for (const row of list) if (row.after && (!map.has(row.id) || !same(clean(map.get(row.id)), clean(row.after)))) return null;
      for (const row of list) if (!row.after) ids.set(row.id, createId());
    }
    for (const [key, [, after]] of Object.entries(change.plain)) if (!same(state[key], after)) return null;
    for (const [name, list] of Object.entries(change.lists)) {
      const edits = new Map(list.map(row => [row.id, row])), next = now[name].filter(row => !edits.has(row.id) || edits.get(row.id).before).map(row => edits.has(row.id) ? edits.get(row.id).before : row);
      list.filter(row => !row.after).sort((a, b) => a.index - b.index).forEach(row => { const { _syncPosition, ...value } = row.before; next.splice(Math.min(row.index, next.length), 0, { ...value, id: ids.get(row.id) }); });
      result[name] = next;
    }
    if (ids.size) {
      const swap = value => typeof value === 'string' ? ids.get(value) || value.replace(/^(manual:|entry:|plan:)(.+)$/, (all, head, id) => ids.has(id) ? head + ids.get(id) : all) : value;
      for (const name of Object.keys(KINDS)) { const list = result[name] || now[name]; let touched = false; const next = list.map(row => { let copy = row; for (const field of ['expenseId', 'linkedItineraryId', 'linkedExpenseId', 'linkedReservationId']) if (row[field] && swap(row[field]) !== row[field]) { copy = { ...copy, [field]: swap(row[field]) }; touched = true; } return copy; }); if (touched) result[name] = next; }
    }
    const patch = {};
    for (const [name, list] of Object.entries(result)) if (name === 'reservations') patch.travelCompanion = { ...state.travelCompanion, reservations: list }; else patch[name] = list;
    for (const [key, [before]] of Object.entries(change.plain)) patch[key] = before;
    if (ids.size && change.completed) patch.travelCompanion = { ...(patch.travelCompanion || state.travelCompanion), completedItineraryIds: [...new Set([...(state.travelCompanion?.completedItineraryIds || []), ...change.completed.map(id => ids.get(id) || id)])] };
    const splits = change.splits?.filter(([id]) => ids.has(id.replace(/^current:/, '')));
    if (splits?.length) patch.settlement = { ...(patch.settlement || state.settlement), itemSplits: { ...state.settlement?.itemSplits, ...Object.fromEntries(splits.map(([id, value]) => [`current:${ids.get(id.replace(/^current:/, ''))}`, value])) } };
    return patch;
  }
  // notice: { title, note, icon, tone, undo: false } or null to stay quiet.
  // A change made while another is being written waits for it; when that one
  // had to be put back, the later change was built on it and is dropped too.
  async function save(patch, notice = null) {
    const owner = state.id;
    while (running) if (!await running || state.id !== owner) return false;
    const work = write(patch, notice); running = work;
    try { return await work; } finally { if (running === work) running = null; }
  }
  async function write(patch, notice) {
    const tripId = state.id, keys = Object.keys(patch), before = Object.fromEntries(keys.map(key => [key, state[key]])), whole = { ...state };
    const change = record(whole, { ...whole, ...patch }, keys), gone = removed(change), dropped = new Set(gone.map(([, id]) => id));
    const moved = keys.some(key => KINDS[key] && Array.isArray(patch[key]) && patch[key].some((row, i) => row.id !== whole[key]?.[i]?.id));
    if (!Object.keys(change.lists).length && !Object.keys(change.plain).length && !moved && !keys.includes('travelCompanion')) return true;
    change.completed = rows(whole.travelCompanion?.completedItineraryIds).filter(id => dropped.has(id));
    change.splits = Object.entries(whole.settlement?.itemSplits || {}).filter(([id]) => dropped.has(id.replace(/^current:/, '')));
    {
      gone.forEach(([kind, id]) => window.TripLog.persistence.stateStorage.markDeletedEntity(kind, id));
      Object.assign(state, patch);
      if (!await saveAndRender()) {
        if (state.id === tripId) { for (const key of keys) state[key] = before[key]; render(); }
        window.TripLog.ui.toast.show({ title: notice?.title || '저장 실패', note: '저장 실패', icon: 'alert', tone: 'yellow', act: { label: '재시도', icon: 'refresh', run: () => save(patch, notice) } });
        return false;
      }
      if (state.id !== tripId) return true;
      // Saving may fill in defaults; undo compares against what is really there.
      const now = collections(state); for (const [name, list] of Object.entries(change.lists)) for (const row of list) if (row.after) row.after = now[name].find(other => other.id === row.id) || row.after;
      if (window.TripLogSyncRepository?.cached(tripId)?.conflicts.length) { window.TripLog.ui.toast.show({ title: '겹친 변경 보관', note: '저장 상태에서 확인', icon: 'alert', tone: 'yellow', act: { label: '보기', run: () => window.TripLog.sync.statusUi.open() } }); return true; }
      if (notice) window.TripLog.ui.toast.show({ icon: 'check', tone: 'mint', ...notice, undo: notice.undo === false ? null : () => undo(change, tripId), undoLabel: gone.length ? '복구' : '취소' });
      return true;
    }
  }
  async function undo(change, tripId) {
    if (state.id !== tripId) return;
    const patch = reverse(change);
    if (!patch) { window.TripLog.ui.toast.show({ title: '되돌리기 불가', note: '그사이 바뀐 내용', icon: 'alert', tone: 'yellow' }); return; }
    if (await save(patch)) window.TripLog.ui.toast.show({ title: '되돌림', icon: 'undo', tone: 'mint' });
  }
  window.TripLog.register('persistence.changes', { save });
})();
