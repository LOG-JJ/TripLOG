(() => {
  'use strict';
  // Restore points of this trip: the ones saved by hand and the ones the app
  // keeps before a change. Restoring makes a separate trip, so what is open
  // now is never replaced.
  const S = window.TripLog.ui.sketch, P = window.TripLog.features.settings.pieces, People = window.TripLog.features.settings.people, { C, ic, esc, act, B, bd } = S;
  const toast = row => window.TripLog.ui.toast.show(row), length = value => Array.isArray(value) ? value.length : 0;
  let auto = { id: '', rows: [] }, busy = false, shown = 4, sheet = null, seen = null;
  const WHY = { 'legacy-original': '처음 저장본', 'before-server-bind': '서버 연결 전', 'before-remote-change': '동행 변경 전', 'before-delete': '삭제 전', 'before-conflict-resolution': '충돌 해결 전', 'before-trip-hide': '여행 보관 전', 'before-history-restore': '복원 전', 'before-automatic-reconcile': '자동 정리 전', 'before-copy-publish': '공유 전' };
  async function load() {
    const id = state.id, rows = await window.TripLogSyncRepository.snapshots(id).catch(() => []);
    await refreshHistoryRecordsFromDb().catch(() => {});
    if (id === state.id) { auto = { id, rows }; shown = 4; window.TripLog.features.settings.workspace.draw(); }
  }
  // A point saved by hand is named after where the trip stood that day.
  function moment(value) {
    const date = new Date(value), day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`, { startDate: from, endDate: to } = state;
    if (!from || !to) return '직접 저장'; if (day < from) return '출발 전'; if (day > to) return '여행 후';
    const hour = date.getHours(); return `DAY ${Math.round((Date.parse(day) - Date.parse(from)) / 86400000) + 1} ${hour < 11 ? '아침' : hour < 17 ? '낮' : hour < 21 ? '저녁' : '마감'}`;
  }
  const own = record => record?.state?.id === state.id;
  const pointOf = (row, manual) => ({ id: `${manual ? 'save' : 'auto'}:${row.id || row.timestamp}`, manual, raw: row, time: String(row.timestamp), title: manual ? moment(row.timestamp) : WHY[row.source] || '자동 저장', at: People.stamp(row.timestamp), ...(manual ? { face: People.me().face, who: People.me().name } : {}), plans: length(row.state?.itineraryItems), costs: length(row.state?.entries) });
  function all() { return [...historyRecords.filter(own).map(row => pointOf(row, true)), ...(auto.id === state.id ? auto.rows : []).filter(row => row?.state).map(row => pointOf(row, false))].sort((a, b) => b.time.localeCompare(a.time)); }
  const others = () => historyRecords.filter(row => !own(row));
  const now = () => ({ plans: length(state.itineraryItems), costs: length(state.entries) });
  function list(w, limit = shown) {
    const rows = all(), rest = rows.length - limit;
    return `${P.points(w, now(), rows.slice(0, limit))}${rest > 0 ? `<div class="mt10">${B(`${rest}개 더 보기`, { icon: 'down', k: 's', h: 48, fs: 15, cls: 'w100', at: act('point-more') })}</div>` : ''}`;
  }
  const find = id => all().find(row => row.id === id) || others().map(row => ({ ...pointOf(row, true), title: row.state?.tripName || '여행' })).find(row => row.id === id);
  function otherRows() {
    const rows = others(); if (!rows.length) return '';
    return rows.map((row, i) => `<button type="button" class="btn w100 g12" ${act('point', { id: `save:${row.id}` })} style="min-height:62px;${i ? `border-top:1px solid ${C.line}` : ''}"><span class="no">${window.TripLog.ui.kit.passport(row.state || {}, 32)}</span><span class="grow"><span class="f16 w7 lh22 cut" style="display:block">${esc(row.state?.tripName || '여행')}</span><span class="f13 w6 c-sub num lh18" style="display:block">${esc(People.stamp(row.timestamp))}</span></span>${P.counts(length(row.state?.itineraryItems), length(row.state?.entries))}${ic('right', 16, '', C.sub)}</button>`).join('');
  }

  async function restore(id, from) {
    const point = find(id); if (!point || busy) return;
    if (!await window.TripLog.ui.confirmation.ask({ title: '이 시점으로 복원', subject: `${point.title} ${point.at}`, message: '새 여행으로 추가, 현재 여행 유지', confirmLabel: '복원' })) return;
    busy = true;
    try { if (await restoreSnapshot(point.raw.state)) { sheet?.close(); page?.close(); window.TripLog.features.redesign.workspace.navigate('overview'); toast({ title: '복원 완료', note: '새 여행으로 추가', icon: 'undo', tone: 'mint' }); } }
    catch (error) { console.warn('Restore failed', error); toast({ title: '복원 실패', note: '저장 기록 유지, 다시 시도', icon: 'alert', tone: 'yellow' }); }
    finally { busy = false; }
  }
  async function remove(id) {
    const point = find(id), record = point?.manual && point.raw, tripId = state.id; if (!record) return;
    if (!await window.TripLog.ui.confirmation.ask({ kind: 'history', subject: `${point.title} ${point.at}` }) || state.id !== tripId || !historyRecords.some(row => row.id === record.id)) return;
    try { await deleteArchiveRecord(record.id); historyRecords = historyRecords.filter(row => row.id !== record.id); saveHistoryRecords(); sheet?.close(); window.TripLog.features.settings.workspace.draw(); toast('저장 기록 삭제'); }
    catch (_) { toast('저장 기록 삭제 실패. 다시 시도'); }
  }
  function file(id) { const point = find(id); if (point) { downloadArchiveJson({ app: 'TripLOG', schemaVersion: 3, exportedAt: new Date().toISOString(), trips: [point.raw.state], records: [] }); toast({ title: '파일 저장', note: point.at, icon: 'down2', tone: 'sky' }); } }
  function show(id, from) {
    if (!find(id)) return; seen = id;
    sheet ||= S.screen({ id: 'settingsPoint', width: 480, title: () => find(seen)?.title || '저장 기록', draw: () => {
      const point = find(seen); if (!point) return ''; const plans = (Array.isArray(point.raw.state?.itineraryItems) ? point.raw.state.itineraryItems : []).filter(Boolean), days = [...new Set(plans.map(row => row.date || ''))].sort();
      return `<div class="row btw" style="min-height:32px"><span class="f14 w6 c-sub num">${point.manual ? esc(point.who) : '자동'} ${esc(point.at)}</span>${P.counts(point.plans, point.costs)}</div>
<div class="mt12 bg-wash" style="border-radius:16px;padding:4px 16px;max-height:300px;overflow:auto" tabindex="0" aria-label="저장된 일정">${days.map(day => `<div style="padding:10px 0;border-top:1px solid ${day === days[0] ? 'transparent' : C.edge}"><div class="f13 w8 c-sub num">${day ? `${Number(day.slice(5, 7))}.${Number(day.slice(8))}` : '날짜 미정'}</div>${plans.filter(row => (row.date || '') === day).sort((a, b) => String(a.time || '99').localeCompare(String(b.time || '99'))).map(row => `<div class="row g10 mt4 f15"><span class="no w7 num" style="width:46px">${esc(row.time || '–')}</span><span class="grow cut w6">${esc(row.place || '장소 미정')}</span></div>`).join('')}</div>`).join('') || '<p class="f15 w6 c-sub">일정 없음</p>'}</div>
<div class="row g10 mt16">${B('파일 저장', { icon: 'down2', ifill: 'sky', k: 'w', fs: 15, h: 48, cls: 'grow', at: act('file') })}${point.manual ? B('삭제', { icon: 'trash', k: 'd', fs: 15, h: 48, cls: 'grow', at: act('remove') }) : ''}</div><div class="mt10">${B('복원', { icon: 'undo', cls: 'w100', at: act('restore') })}</div>`; },
      acts: { file: () => file(seen), remove: () => remove(seen), restore: node => restore(seen, node) } });
    sheet.open({ returnFocus: from });
  }
  // The whole page on a phone; wide screens keep it beside the other settings.
  let page = null;
  function open(from) {
    page ||= S.screen({ id: 'settingsHistory', kind: 'page', width: 640, title: '저장 기록과 백업', draw: ({ w, page: phone }) => {
      const inner = phone ? w - 32 : w, count = all().length, others = otherRows();
      return `${phone ? `<section class="bg-lilac" style="border-top:${bd};border-bottom:${bd};padding:20px 16px">${P.backup(inner)}</section>` : P.backup(inner)}<div style="padding:${phone ? '24px 16px 32px' : '24px 0 0'}">${S.H('저장 기록', `<span class="f14 w7 num">${count + 1}개</span>`)}<div class="mt12">${list(inner)}</div><p class="m0 row ctr g6 mt16 f14 w7 bg-mintL" style="min-height:48px;border-radius:14px">${ic('lock', 19, 'mint')}복원해도 현재 여행 유지</p>${others ? `<div class="mt28">${S.H('다른 여행의 기록')}<div class="mt4">${others}</div></div>` : ''}</div>`; }, acts });
    page.open({ returnFocus: from }); load();
  }
  const acts = {
    'point-save': () => { if (saveCurrentSnapshot() === false) return; toast({ title: '현재 상태 저장', note: People.stamp(Date.now()), icon: 'undo', tone: 'mint' }); redraw(); },
    'point-more': () => { shown += 10; redraw(); }, point: node => show(node.dataset.id, node), 'point-restore': node => restore(node.dataset.id, node),
    export: () => exportHistoryJson(), import: () => requestImportHistoryJson(),
  };
  function redraw() { page?.draw(); window.TripLog.features.settings.workspace.draw(); }
  // After a backup file is read, one of its trips can be added right away.
  function imported(records, from) {
    redraw(); if (!records.length) return;
    window.TripLog.ui.pick.list({ title: '불러온 여행', width: 480, rows: records.map(row => ({ id: row.id, label: row.state?.tripName || '여행', note: `${People.stamp(row.timestamp)}, 일정 ${length(row.state?.itineraryItems)}, 지출 ${length(row.state?.entries)}`, art: window.TripLog.ui.kit.passport(row.state || {}, 32) })), onPick: id => restore(`save:${id}`) }, from);
  }
  window.TripLog.register('features.settings.history', { open, load, all, list, acts, redraw, imported, show, isOpen: () => Boolean(page?.isOpen()) });
})();
