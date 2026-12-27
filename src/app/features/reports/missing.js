(() => {
  'use strict';
  // Times nobody has written yet. A tap picks the length; everything is saved
  // together and other parts of the plan stay as they are.
  const S = window.TripLog.ui.sketch, G = window.TripLog.features.glance.model, M = window.TripLog.features.travelCompanion.model, F = window.TripLog.features.reports.figures, D = window.TripLog.features.reports.parts;
  const { C, ic, esc, act, B, bd, hard } = S, clone = value => window.TripLogSyncModel.clone(value);
  const canEdit = () => window.TripLog.features.redesign.workspace.canEditTripSettings(), itemOf = id => (state.itineraryItems || []).find(item => item.id === id);
  let screen = null, picks = {}, date = 'all', saving = false, done = null;
  const keyOf = row => `${row.kind}:${row.itemId}:${row.segmentIndex ?? ''}`, read = () => F.plan(date);
  const clock = value => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
  const pic = id => { const item = itemOf(id); return item ? S.picture(G.look(item, state).art, 50) : ''; }, name = value => esc(G.place({ place: value }));

  function card(row, view, w) {
    const group = view.groups.find(own => own.items.some(item => item.id === row.itemId)), day = view.view.days.find(own => own.date === group?.date), key = keyOf(row), stay = row.kind === 'stay', item = itemOf(row.itemId), start = stay ? M.minutes(item?.time) : 0, slim = w < 330;
    const choices = stay ? [[30, '30분'], [60, '1시간'], [120, '2시간']].filter(([value]) => start !== null && start + value < 1440) : [[10, '10분'], [20, '20분'], [30, '30분']];
    const title = stay ? `${row.title} 체류 시간` : `${row.from}에서 ${row.title}까지`;
    const way = !stay && row.leg?.trans && row.leg.trans !== 'none' ? window.TripLog.features.itinerary.parts.legLook(row.leg) : null;
    const head = stay ? `${slim ? '' : `<span class="row ctr no">${pic(row.itemId)}</span>`}<span class="f15 w8 cut">${name(row.title)}</span><span class="auto f14 w7 num c-sub nw">${G.short(item?.time) || '시간 미정'}</span>` : `${slim ? '' : `<span class="row ctr no">${pic(row.previousId)}</span>`}<span class="f15 w8 cut">${name(row.from)}</span><span class="row no">${way ? ic(way.icon, 18, way.fill || 'white') : ic('right', 15, null, C.sub)}</span><span class="f15 w8 cut">${name(row.title)}</span>${slim ? '' : `<span class="row ctr no auto">${pic(row.itemId)}</span>`}`;
    return `<div class="b bx bg-white" data-key="${esc(key)}" style="border-radius:18px;${hard};padding:12px 12px 14px"><div class="row g8" style="min-width:0">${day ? D.badge(day, 32, 15) : ''}${head}</div><div class="row g6 mt12" role="radiogroup" aria-label="${esc(title)}">${choices.map(([value, label], i) => { const on = picks[key] === value; return `<button type="button" class="btn grow f15 w7 bx num nw ${on ? 'bg-yellow b' : 'bg-wash'}" role="radio" aria-checked="${on}" tabindex="${on || !i ? 0 : -1}" ${act('length', { key, value })} style="height:44px;border-radius:22px">${label}</button>`; }).join('')}<button type="button" class="btn grow f15 w7 bx nw bg-wash" ${act('own', { id: row.itemId, from: row.previousId, at: row.segmentIndex, kind: row.kind })} style="height:44px;border-radius:22px">직접 입력</button></div></div>`;
  }
  function body({ w, desk }) {
    const view = read(), rows = view.ways.concat(view.open), n = rows.filter(row => picks[keyOf(row)]).length;
    if (!rows.length) return `<div class="col g12" style="align-items:center;padding:28px 0">${S.picture('train', 120)}<p class="m0 f16 w8">모두 입력됨</p></div>${B('닫기', { cls: 'w100', at: act('dismiss') })}`;
    return `${view.ways.length ? `<div class="col g12 mt12">${view.ways.map(row => card(row, view, w)).join('')}</div>` : ''}${view.open.length ? `${view.ways.length ? S.lab('체류 시간', 24) : ''}<div class="col g12 ${view.ways.length ? '' : 'mt12'}">${view.open.map(row => card(row, view, w)).join('')}</div>` : ''}<div class="row g10 mt20">${desk ? B('취소', { k: 'w', cls: 'px24 no', at: act('dismiss') }) : ''}<div class="grow">${B(saving ? '저장 중' : n ? `${n}건 저장` : '저장', { cls: 'w100', off: !n || saving, at: act('save') })}</div></div>`;
  }
  async function save() {
    if (saving || !canEdit()) return;
    const view = read(), chosen = view.missing.filter(row => picks[keyOf(row)]); if (!chosen.length) return;
    const byId = new Map(); chosen.forEach(row => byId.set(row.itemId, [...(byId.get(row.itemId) || []), row]));
    const itineraryItems = state.itineraryItems.map(item => {
      const rows = byId.get(item.id); if (!rows) return item;
      let next = clone(item);
      for (const row of rows) {
        const value = picks[keyOf(row)];
        if (row.kind === 'stay') { next.endTime = clock(M.minutes(next.time) + value); continue; }
        if (!next.transits?.length) next.transits = [{ trans: next.trans || 'none', duration: 0, cost: next.cost || 0, memo: '' }];
        next.transits[row.segmentIndex] = { ...next.transits[row.segmentIndex], duration: value };
        Object.assign(next, window.TripLog.domain.commands.transitTotals(next));
      }
      return next;
    });
    const n = chosen.length; saving = true; screen.draw();
    let ok = false; try { ok = await window.TripLog.persistence.changes.save({ itineraryItems }, { title: '시간 저장', note: `${n}건` }); } finally { saving = false; }
    if (ok) { picks = {}; if (read().missing.length) screen.draw(); else screen.close(); } else screen.draw();
  }
  function own(target) {
    const { id, from, kind, at } = target.dataset;
    if (kind === 'stay') { startItineraryEdit(itemOf(id)); return; }
    window.TripLog.features.itinerary.transitEditor.open(id, from, undefined, { segmentIndex: Number(at) || 0, returnFocus: target });
  }
  function open(at = 'all', { onClose } = {}) {
    if (!canEdit()) { window.TripLog.ui.toast.show('보기 전용. 수정 권한 없음'); return; }
    date = at; picks = {}; done = onClose || null;
    screen ||= S.screen({ id: 'reportMissing', width: 560, title: () => { const view = read(); return view.ways.length || !view.open.length ? '이동 시간 입력' : '체류 시간 입력'; }, draw: body, onClose: () => done?.(), acts: { length: target => { const { key, value } = target.dataset; if (picks[key] === Number(value)) delete picks[key]; else picks[key] = Number(value); screen.draw(); }, own, save } });
    screen.open();
  }
  window.TripLog.register('features.reports.missing', { open, draw: () => screen?.isOpen() && screen.draw() });
})();
