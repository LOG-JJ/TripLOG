(() => {
  'use strict';
  // The travel tab: today, bookings and tools. Everything shown here reads the
  // trip; writing goes through the shared save path.
  const S = window.TripLog.ui.sketch, F = () => window.TripLog.features.travelCompanion, M = window.TripLog.features.travelCompanion.model;
  const { act, B } = S, toast = value => window.TripLog.ui.toast.show(value);
  const TABS = [['today', '오늘'], ['wallet', '예약'], ['tools', '도구']];
  const fresh = () => ({ tab: 'today', date: '', manual: false, personal: {}, key: '', filter: 'all', past: false, pick: null, who: 0, wake: false });
  let ui = fresh(), page = null, ticket = null, ready = false, busy = false, trip = '', owner = '', lock = null, opening = 0;
  const account = () => window.TripLog.sync.controller.getAccount()?.id || 'device';
  const scope = () => `${account()}:${state.id}:${ui.date}`, canEdit = () => canWriteItinerary();
  const active = () => activePage === 'travel', desk = () => matchMedia('(min-width: 1100px)').matches && (page?.host.clientWidth || 0) >= 900;

  async function commit(patch, notice = null) {
    const id = state.id, by = account();
    if (!await window.TripLog.persistence.changes.save(patch, notice)) throw new Error('저장 실패. 기기 저장 공간 확인');
    if (state.id !== id || account() !== by) throw new Error('여행이나 계정이 변경됨');
  }

  /* ---- What only this person sees: skipped stops, the chosen one, receipts ---- */
  async function load() {
    const key = scope(); let value = null;
    try { value = await window.TripLogSyncRepository.personal(`today:${key}`); } catch (_) { /* Without storage the day still opens. */ }
    if (key !== scope()) return false;
    ui.key = key; ui.personal = value || {}; return true;
  }
  async function keep(value) {
    const key = scope(); if (ui.key !== key) throw new Error('날짜가 변경됨');
    await window.TripLogSyncRepository.personal(`today:${key}`, value);
    if (key === scope()) { ui.personal = value; draw(); }
  }
  // Every step can be taken back from the message that reports it.
  async function step(action, id) {
    const item = findItineraryItem(id); if (busy || !item || ui.key !== scope()) return; busy = true;
    const before = JSON.parse(JSON.stringify(ui.personal)), key = scope(), note = item.place;
    try {
      if (action === 'complete') {
        if (!canEdit()) return;
        const turn = async checked => { const next = window.TripLog.domain.commands.mutate(state, 'itinerary', 'complete', { id, checked }); await commit({ travelCompanion: next.travelCompanion }); };
        await turn(true); if (ui.personal.cursor === id) await keep({ ...ui.personal, cursor: '' });
        toast({ title: '완료', note, icon: 'check', tone: 'mint', undoLabel: '취소', undo: async () => { if (key !== scope() || !findItineraryItem(id)) return; try { await turn(false); await keep(before); toast({ title: '되돌림', icon: 'undo', tone: 'mint' }); } catch (error) { failed(error); } } });
      } else {
        const skipped = new Set(ui.personal.skipped || []); if (action === 'skip') skipped.add(id); else skipped.delete(id);
        await keep({ ...ui.personal, cursor: action === 'skip' ? '' : id, skipped: [...skipped] });
        toast({ title: action === 'skip' ? '건너뜀' : '여기부터', note, icon: action === 'skip' ? 'skip' : 'pin', tone: 'yellow', undoLabel: '취소', undo: async () => { if (key !== scope()) return; try { await keep(before); } catch (error) { failed(error); } } });
      }
    } catch (error) { failed(error); } finally { busy = false; draw(); }
  }
  const failed = error => toast({ title: '저장 실패', note: error.message, icon: 'alert', tone: 'yellow' });
  async function from(id) {
    const done = M.flags(state).completed.has(id);
    if (done && canEdit()) { try { const next = window.TripLog.domain.commands.mutate(state, 'itinerary', 'complete', { id, checked: false }); await commit({ travelCompanion: next.travelCompanion }); } catch (error) { failed(error); return; } }
    if (!done || canEdit()) await step('start', id);
  }
  async function toDay(date) { if (!M.days(state).includes(date)) return; ui.date = date; ui.manual = true; ui.personal = {}; await load(); draw(); window.scrollTo({ top: 0, behavior: 'auto' }); }

  /* ---- Drawing ---- */
  const view = () => window.TripLog.features.glance.workspace.describe(state);
  const walletUi = () => ({ ...ui, redraw: draw, canWake: 'wakeLock' in navigator });
  function body({ w, desk: wide }) {
    const on = Math.max(0, TABS.findIndex(row => row[0] === ui.tab)), tabs = S.seg(TABS.map(([id, label]) => [label, act('tab', { value: id })]), on, { label: '여행 기능', cls: wide ? 'no' : '', px: wide ? 20 : 12 });
    if (ui.tab === 'tools') return `<div role="tabpanel" aria-label="도구" data-key="tab-tools">${F().tools.body({ w, desk: wide, tabs })}</div>`;
    const bookings = ui.tab === 'wallet' && (M.reservationOccurrences(state).length || F().reservationForm.isOpen());
    const head = wide ? `<header class="row btw g16 px32 wrap" style="min-height:88px"><h1 class="m0 disp f32 lh38 nw" tabindex="-1" id="travelTitle">여행</h1><div class="row g12">${tabs}${bookings && canEdit() ? B('예약 추가', { icon: 'plus', h: 48, fs: 15, at: act('new') }) : ''}</div></header>` : `<h1 class="sk-hidden" tabindex="-1" id="travelTitle">여행</h1><div class="px16 pb12">${tabs}</div>`;
    let main = '';
    if (ui.tab === 'today') main = F().today.draw({ w, desk: wide, view: view(), date: ui.date, personal: ui.personal });
    else if (ui.tab === 'wallet') main = wide ? F().wallet.wide(w, ui, F().reservationForm.panel() || F().wallet.panel(walletUi())) : F().wallet.phone(w, ui);
    return `${head}<div role="tabpanel" aria-label="${TABS[on][1]}" data-key="tab-${ui.tab}">${main}</div>`;
  }
  function draw() {
    if (!ready || !active() || !page) { if (ticket?.isOpen()) ticket.draw(); return; }
    page.draw(); if (ticket?.isOpen()) ticket.draw();
  }
  function address() { if (!active()) return; const url = new URL(location.href); url.searchParams.set('travelTab', ui.tab); const tool = ui.tab === 'tools' && F().tools.current(); if (tool) url.searchParams.set('travelTool', tool); else url.searchParams.delete('travelTool'); if (url.href !== location.href) history.replaceState({ ...history.state, page: 'travel' }, '', url); }

  function reset() { const { filter, past } = fresh(); Object.assign(ui, { date: '', manual: false, personal: {}, key: '', pick: null, who: 0, filter, past }); if (ticket?.isOpen()) ticket.close(); if (F().reservationForm.isOpen()) F().reservationForm.close(); }
  async function open(tab = 'today', filter = 'all', { tool = '' } = {}) {
    if (!ready) return;
    if (tab === 'review') { window.TripLog.features.redesign.workspace.navigate('report'); window.TripLog.features.reports.workspace.setTab('itinerary'); return; }
    const run = ++opening; if (trip !== state.id || owner !== account()) reset(); trip = state.id; owner = account();
    ui.tab = TABS.some(row => row[0] === tab) ? tab : 'today'; F().tools.adopt(ui.tab === 'tools' ? tool : ''); ui.filter = F().wallet.FILTERS.some(row => row[0] === filter) ? filter : 'all';
    const known = M.days(state).includes(ui.date); if (!ui.manual || !known) { ui.date = M.defaultItineraryDate(state); ui.manual = false; }
    if (!active()) window.TripLog.features.redesign.workspace.navigate('travel');
    if (ui.key !== scope()) { ui.personal = {}; await load(); }
    if (ui.tab === 'tools') await F().toolsStore.load();
    if (run !== opening || !active()) return;
    address(); draw(); window.scrollTo({ top: 0, behavior: 'auto' });
  }
  function render() {
    if (!ready) return;
    if (trip && (trip !== state.id || owner !== account())) { reset(); trip = ''; }
    if (!F().toolsStore.ready()) F().toolsStore.load();
    if (!active()) { if (ticket?.isOpen()) ticket.draw(); F().tools.after(); return; }
    if (trip !== state.id) { const at = new URL(location.href).searchParams, asked = at.get('travelTab'); open(TABS.some(row => row[0] === asked) ? asked : ui.tab, 'all', { tool: at.get('travelTool') || '' }); return; }
    if (!M.days(state).includes(ui.date)) { ui.date = M.defaultItineraryDate(state); ui.manual = false; ui.personal = {}; load().then(loaded => loaded && draw()); }
    draw();
  }

  /* ---- Tickets and bookings ---- */
  const picked = () => F().wallet.find(ui.pick?.id, ui.pick?.occurrence);
  function showReservation(id, _open = true, occurrence = '', from = null) {
    const row = F().wallet.find(id, occurrence); if (!row) { toast({ title: '예약 없음', icon: 'alert', tone: 'yellow' }); return; }
    ui.pick = { id: row.id, occurrence: row.occurrenceId || '' }; ui.who = 0;
    const wide = matchMedia('(min-width: 1100px)').matches;
    if (wide) { if (F().reservationForm.isOpen()) F().reservationForm.close(); const go = active() && ui.tab === 'wallet' ? Promise.resolve(draw()) : open('wallet'); go.then(() => document.querySelector('#walletTicket')?.focus({ preventScroll: true })); return; }
    ticket ||= S.screen({ id: 'travelTicket', kind: 'page', width: 440, title: '티켓', bare: true, draw: ({ w, page: whole }) => { const own = picked(); return own ? whole ? F().wallet.page(w, own, walletUi()) : `<div class="bg-mint" style="margin:-18px -26px -26px;border-radius:22px;overflow:hidden">${F().wallet.page(w + 52, own, walletUi())}</div>` : ''; }, acts, onClose: () => { wake(false); } });
    ticket.open({ returnFocus: from });
  }
  async function wake(on) {
    ui.wake = on;
    try { if (on) { lock = await navigator.wakeLock.request('screen'); if (!ui.wake) { lock.release(); lock = null; } } else { await lock?.release(); lock = null; } }
    catch (_) { ui.wake = false; lock = null; if (on) toast({ title: '화면 켜짐 유지 불가', icon: 'alert', tone: 'yellow' }); }
    if (ticket?.isOpen()) ticket.draw();
  }
  function editItem(item) { if (!item) return; if (ticket?.isOpen()) ticket.close(); state.selectedItineraryDate = item.date; window.TripLog.features.redesign.workspace.navigate('itinerary', { date: item.date }); startItineraryEdit(item); }
  function edit(row, field, from) {
    if (!row) return;
    if (row.source === 'manual') { if (ticket?.isOpen()) ticket.close(); F().reservationForm.open(row, null, { field, from }); return; }
    if (row.source === 'entry') { const entry = findEntry(row.sourceId); if (entry) { if (ticket?.isOpen()) ticket.close(); window.TripLog.features.expenses.sheet.open({ id: entry.id }); } return; }
    editItem(findItineraryItem(row.sourceId));
  }
  // A booking becomes a stop, or joins one that is already there.
  async function link(row, from) {
    if (!row || row.source === 'itinerary') return;
    const same = M.dayItems(state, row.date).filter(item => !item.linkedReservationId);
    const make = async () => {
      try {
        if (row.type !== 'stay' && !M.days(state).includes(row.date)) throw new Error('예약 날짜가 여행 기간 밖');
        if (row.type === 'stay') { const stay = M.stayItinerary(state, row, row); if (!stay.itineraryItems.some(item => item.linkedReservationId === row.id)) throw new Error('숙박일이 여행 기간 밖'); await commit({ itineraryItems: stay.itineraryItems }, { title: '일정에 추가', note: row.title, icon: 'cal', tone: 'mint' }); }
        else await commit({ itineraryItems: [...(state.itineraryItems || []), M.itineraryForReservation(row, { id: createId(), trans: 'none', transits: [], duration: 0, cost: 0, linkedReservationId: row.id, createdAt: Date.now() })] }, { title: '일정에 추가', note: row.title, icon: 'cal', tone: 'mint' });
      } catch (error) { toast({ title: '일정 추가 실패', note: error.message, icon: 'alert', tone: 'yellow' }); }
    };
    if (row.type === 'stay' || !same.length) { await make(); return; }
    window.TripLog.ui.pick.list({ title: '일정에 추가', rows: same.map(item => ({ id: item.id, label: item.place, note: item.time || '시간 미정', icon: 'pin', tone: 'pink' })), add: { label: '새 일정으로 추가', run: make }, onPick: async id => {
      const item = findItineraryItem(id); if (!item || item.date !== row.date || item.linkedReservationId) return;
      try { await commit({ itineraryItems: state.itineraryItems.map(value => value.id === id ? { ...value, linkedReservationId: row.id, ...(row.type === 'transport' && (row.source === 'entry' || row.returnDate) ? { reservationJourney: row.returnJourney ? 'return' : 'outbound' } : {}) } : value) }, { title: '일정 연결', note: item.place, icon: 'link', tone: 'mint' }); } catch (error) { failed(error); }
    } }, from);
  }
  async function copy(value) {
    try { await navigator.clipboard.writeText(value); toast({ title: '복사됨', note: value, icon: 'copy', tone: 'yellow' }); }
    catch (_) { const box = S.screen({ id: 'travelCopy', width: 380, title: '직접 복사', draw: () => S.field('선택 후 복사', 'copy', 'yellow', { value, id: 'travelCopyValue', max: 2000 }) }); document.getElementById('travelCopy')?.remove(); box.open(); box.find('input').select(); }
  }
  const KINDS = { flight: ['transport', 'flight'], train: ['transport', 'train'], transport: ['transport', 'flight'], stay: ['stay', ''], activity: ['activity', ''], other: ['other', ''] };
  function newReservation(kind = '', { itineraryId = '', from } = {}) {
    if (!ready) return; const [type, transportKind] = KINDS[kind] || KINDS[ui.filter] || KINDS.transport;
    F().reservationForm.open(null, { ...(itineraryId ? F().reservationForm.fromPlan(type, itineraryId) : { date: ui.date && trip === state.id ? ui.date : M.defaultItineraryDate(state) }), type, ...(type === 'transport' && !itineraryId ? { transportKind } : {}) }, { itineraryId, from });
  }
  function saved(id) { if (id) { ui.pick = { id, occurrence: '' }; ui.filter = 'all'; } else ui.pick = null; draw(); }

  const go = (name, data) => window.TripLog.features.redesign.workspace.navigate(name, data);
  const acts = {
    tab: target => { ui.tab = target.dataset.value; F().tools.adopt(''); if (F().reservationForm.isOpen() && ui.tab !== 'wallet') F().reservationForm.close(); address(); draw(); window.scrollTo({ top: 0, behavior: 'auto' }); },
    day: target => toDay(target.dataset.date), rail: target => from(target.dataset.id), complete: target => step('complete', target.dataset.id), skip: target => step('skip', target.dataset.id),
    plan: target => { if (target.dataset.id) { const item = findItineraryItem(target.dataset.id); if (canEdit()) editItem(item); else if (item) { if (ticket?.isOpen()) ticket.close(); go('itinerary', { date: item.date }); } } else { state.selectedItineraryDate = target.dataset.date; go('itinerary', { date: target.dataset.date }); } },
    stop: target => { if (canEdit()) editItem(findItineraryItem(target.dataset.id)); }, add: () => { state.selectedItineraryDate = ui.date; go('itinerary', { date: ui.date }); window.TripLog.features.itinerary.workspace.show(); },
    expense: target => window.TripLog.features.quickAdd.workspace.open({ from: target }), expenses: () => window.TripLog.features.expenses.ledger.open(), budget: () => window.TripLog.features.expenses.ledger.open('budget'), recap: () => { go('report'); window.TripLog.features.reports.workspace.setTab('recap'); },
    tool: target => F().tools.open(target.dataset.id),
    receipt: target => window.TripLog.features.expenses.sheet.open({ id: target.dataset.id }), checked: async target => { try { await keep({ ...ui.personal, checked: [...new Set([...(ui.personal.checked || []), target.dataset.id])] }); } catch (error) { failed(error); } },
    ticket: target => showReservation(target.dataset.id, true, target.dataset.occurrence, target), copy: target => copy(target.dataset.value), filter: target => { ui.filter = target.dataset.value; draw(); }, past: () => { ui.past = !ui.past; draw(); },
    new: target => newReservation(target.dataset.kind, { from: target }), paste: target => F().reservationForm.open(null, { type: 'transport', transportKind: 'flight', date: ui.date }, { field: 'paste', from: target }),
    edit: target => edit(F().wallet.find(target.dataset.id, ui.pick?.occurrence), target.dataset.field, target), who: target => { ui.who = Number(target.dataset.value); draw(); }, link: target => link(picked() || F().wallet.first(), target),
    paid: target => { if (ticket?.isOpen()) ticket.close(); window.TripLog.features.expenses.sheet.open({ id: target.dataset.id }); }, file: () => { const row = picked() || F().wallet.first(), item = row && F().wallet.fileOf(row); if (item) window.TripLog.features.itinerary.workspace.downloadTicket(item); },
    wake: () => wake(!ui.wake),
  };
  function setup() {
    if (ready) return; ready = true;
    const host = document.createElement('section'); host.id = 'ttCompanion'; host.setAttribute('aria-labelledby', 'travelTitle'); host.innerHTML = '<div id="travelPage-sketch"></div>';
    els.travelPage.append(host);
    const form = F().reservationForm;
    page = S.mount(host.firstElementChild, { draw: body, after: () => F().tools.after(), acts: { ...F().tools.acts, ...form.acts, ...acts, 'form-close': () => form.close(), ...Object.fromEntries(['time', 'date', 'more', 'person', 'save', 'delete'].map(name => [name, form.acts[name]])), plan: target => target.closest('[data-key=wallet-side]') && form.isOpen() ? form.acts.plan(target) : acts.plan(target), paste: target => form.isOpen() ? form.acts.paste(target) : acts.paste(target) }, inputs: { ...F().tools.inputs, ...form.inputs } });
    host.addEventListener('click', event => { const leg = event.target.closest('[data-transit-open]'); if (!leg || !canEdit()) return; state.selectedItineraryDate = ui.date; go('itinerary', { date: ui.date }); window.TripLog.features.itinerary.transitEditor.open(leg.dataset.id, leg.dataset.previous); });
    F().tools.setup(host.firstElementChild);
    const tick = async () => { if (!active()) return; if (!ui.manual) { const now = M.defaultItineraryDate(state); if (now !== ui.date) { ui.date = now; ui.personal = {}; await load(); } } draw(); };
    setInterval(tick, 60000);
    document.addEventListener('visibilitychange', () => { if (document.hidden) return; tick(); if (ui.wake) wake(true); });
  }
  window.TripLog.register('features.travelCompanion.workspace', { setup, render, open, draw, commit, saved, newReservation, addReservation: kind => newReservation(kind), showReservation, docked: () => active() && ui.tab === 'wallet' && desk(), tab: () => ui.tab, adopt: tab => { ui.tab = TABS.some(row => row[0] === tab) ? tab : 'today'; }, date: () => ui.date });
})();
