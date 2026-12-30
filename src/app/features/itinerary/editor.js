(() => {
  'use strict';
  // Writing one plan: the plan itself, its hours, and finding its place.
  const S = window.TripLog.ui.sketch, P = window.TripLog.features.itinerary.parts, W = window.TripLog.ui.wheel, { C, ic, esc, act, B, ib, big, bd, hard } = S;
  const G = window.TripLog.features.glance.model, M = window.TripLog.features.travelCompanion.model, Art = window.TripLog.shared.itineraryArt;
  const Places = () => window.TripLog.features.itinerary.placeSearch, toast = options => window.TripLog.ui.toast.show(options);
  let pinScreen = null, pinEntry = null;
  const mapDraftKey = 'triplog.itineraryMapDraft.v1', DAY = 1440;
  const deskQuery = matchMedia('(min-width: 1100px)');
  let form = null, clock = null, finder = null, manual = null, renaming = false, pictures = false, saving = false, find = null, hand = null, pick = null, look = null, guest = null, ready = false;
  const draft = () => guest?.row || itineraryDraft;
  const canEdit = () => canWriteItinerary();
  const gm = (z = 20) => isDomesticMapTrip() ? ic('map', z, 'mint') : S.img('./src/assets/google-maps-icon.png', z, z);
  const mapName = () => isDomesticMapTrip() ? '네이버지도' : '구글맵';
  // The window sits over the map, at the height of the map.
  const place = screen => ({ desk }) => { const area = desk && deskQuery.matches ? window.TripLog.features.itinerary.dayView.area()?.getBoundingClientRect() : null; screen().dialog.style.setProperty('--sk-top', `${Math.round(area ? Math.max(16, Math.min(area.top + 16, innerHeight * .3)) : 20)}px`); screen().dialog.style.minHeight = desk && deskQuery.matches && screen() !== form && form?.isOpen() ? `${form.dialog.offsetHeight}px` : ''; };
  const touch = () => { const row = draft(); if (row) row.touched = true; window.TripLog.sync.drafts?.keep?.(); };
  const redraw = () => { form?.draw(); clock?.draw(); };

  /* ---- The plan ---- */
  const areaText = row => /^위도 .+, 경도 /.test(row.location) || (row.location === row.place && row.candidate?.source === 'coordinate-text') ? '지도에서 고른 위치' : row.location && row.location !== row.place ? row.location : '';
  const asItem = row => ({ ...findItineraryItem(row.id || ''), place: row.place, location: row.location, theme: row.theme, themeSubtype: row.themeSubtype, memo: row.memo });
  function mapUrl(row) { const item = row.candidate?.place === row.place ? row.candidate : { place: row.place, location: row.location }; return row.place ? buildPlaceMapUrl(item) : ''; }
  function placeCard(w, row) {
    const art = G.look(asItem(row), state);
    const tool = (icon, label, at, k, link) => {
      const inside = `${icon}<span class="cut">${label}</span>`;
      const style = `class="btn grow col g4 f${w < 310 ? 13 : 14} w7 nw${k === 2 ? ' bg-yellowL' : ''}" style="height:100%;${k ? `border-left:1.5px dashed ${C.edge}` : ''}"`;
      return link ? `<a href="${esc(link)}" data-map-link target="_blank" rel="noopener noreferrer" ${style}>${inside}</a>` : `<button type="button" ${style} ${at}>${inside}</button>`;
    };
    if (!row.place) return `<button type="button" class="btn w100 g14" ${act('find')} style="height:92px;border-radius:18px;border:2px dashed ${C.ink};padding:0 16px;justify-content:flex-start">${S.picture('travel', 88)}<span class="grow f18 w8">장소 찾기</span><span class="row ctr bg-yellow b" style="width:44px;height:44px;border-radius:50%;box-shadow:0 2.5px 0 ${C.ink}">${ic('search', 22, 'white')}</span></button>`;
    const name = renaming ? `<input class="sk-input f19 w8" id="itineraryNameInput" data-in="name" data-enter="name-done" maxlength="80" value="${esc(row.place)}" aria-label="장소 이름" autocomplete="off" style="height:36px;border-bottom:2px solid ${C.ink}">` : `<span class="f19 w8 lh26" id="itineraryPlaceName" style="display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere">${esc(row.place)}</span>`;
    return `<div class="b bg-white hid" style="width:${w}px;border-radius:18px;${hard}"><div class="row str" style="min-height:92px"><button type="button" class="btn no bg-${art.tone}" ${act('pictures')} aria-label="그림 바꾸기" aria-expanded="${pictures}" style="width:${w < 300 ? 100 : 126}px;border-right:${bd}">${S.picture(art.art, w < 300 ? 88 : 110)}</button><div class="grow col px14 py8" style="justify-content:center">${name}${isGoogleSearchOnlyItem(row.candidate) ? `<span class="row g4 f14 w6 c-blue mt4">${ic('pin', 17, 'sky')}${window.TripLog.features.glance.routes.wishPoint(row.candidate)?.rough ? '추정 위치' : '좌표 미확정'}</span>` : areaText(row) ? `<button type="button" class="btn g4 f14 c-sub" style="justify-content:flex-start;min-height:24px" ${act('copy-address')} aria-label="주소 복사: ${esc(areaText(row))}">${ic('pin', 17, 'pink')}<span class="cut">${esc(areaText(row))}</span></button>` : ''}</div></div>${pictures ? pictureRow(row, w) : ''}<div class="row" style="height:62px;border-top:${bd}">${tool(ic('search', 19, 'yellow'), '장소 변경', act('find'))}${renaming ? tool(ic('check', 19, 'mint'), '이름 확인', act('name-done'), 1) : tool(ic('edit', 19, 'yellow'), '이름 변경', act('rename'), 1)}${tool(ic('link', 21), '핀 등록', act('register-pin'), 2)}${tool(gm(), mapName(), '', 1, mapUrl(row))}</div></div>`;
  }
  // The drawing follows the name by itself; this is for choosing another.
  function pictureRow(row, w) {
    const list = [{ id: '', label: '자동' }, ...Art.subtypes(row.theme)];
    return `<div class="row g8" data-scroll="pictures" role="radiogroup" aria-label="그림" style="width:${w - 3}px;padding:10px 12px;overflow:auto hidden;border-top:1.5px dashed ${C.edge}">${list.map(item => { const on = (row.themeSubtype || '') === item.id, art = item.id ? G.look({ ...asItem(row), themeSubtype: item.id }, state).art : G.look({ ...asItem(row), themeSubtype: '' }, state).art; return `<button type="button" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}" class="btn no col g3" ${act('subtype', { value: item.id })} style="width:76px;padding:6px 0;align-items:center;border-radius:12px;${on ? `background:${C.yellowL};border:2px solid ${C.ink}` : `border:1.5px solid ${C.line}`}">${S.picture(art, 58)}<span class="f12 w7 lh16 cut" style="max-width:70px">${esc(item.label)}</span></button>`; }).join('')}</div>`;
  }
  const minutes = M.minutes, stay = row => { const a = minutes(row.time), b = minutes(row.endTime); return a === null || b === null ? null : (b - a + DAY) % DAY; };
  const timeCells = (row, on = '') => `<div class="row g8">${[['time', '시작', row.time, 'yellow'], ['endTime', '끝', row.endTime, 'pink']].map(([key, label, value, tone], k) => `${k ? ic('right', 17, null, C.sub) : ''}<button type="button" class="btn grow ${on === key ? 'bg-yellow' : 'bg-white'}" ${act('time', { key })} style="height:66px;border-radius:15px;padding:0 13px;border:${on === key ? 2.5 : 1.5}px solid ${C.ink};box-shadow:0 2.5px 0 ${C.ink}" aria-label="${label} ${value || '미정'}"><span class="grow"><span class="f13 w7 lh18 ${on === key ? '' : 'c-sub'}" style="display:block">${label}</span>${value ? big(G.short(value), 24) : '<span class="f17 w7 c-sub lh30">미정</span>'}</span>${ic('clock', 23, tone)}</button>`).join('')}</div>`;
  const links = memo => [...new Set(String(memo).match(/https?:\/\/[^\s<>"']+/gi) || [])].slice(0, 6).map(value => { try { const url = new URL(value.replace(/[.,!?;，。！？)\]}]+$/u, '')); return `<a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer" class="btn g6 bg-skyL f14 w7" style="height:38px;border-radius:19px;padding:0 13px 0 10px;max-width:100%">${ic('link', 18, 'white')}<span class="cut">${esc(url.host.replace(/^www\./, ''))}</span></a>`; } catch (_) { return ''; } }).join('');
  const paidFor = row => row.id && (state.entries || []).find(entry => entry.linkedItineraryId === row.id);
  function body({ w }) {
    const row = draft(); if (!row) return '';
    const view = P.describe(), day = view.days.find(entry => entry.date === row.date), item = row.id && findItineraryItem(row.id), booking = item && M.reservationForItem(state, item), paid = paidFor(row), hasTicket = Boolean(booking || row.voucherFile || row.voucherName || row.voucherCode), guests = booking?.type === 'activity' && Number(booking.guests) > 0 ? Number(booking.guests) : 0, urls = links(row.memo);
    return `<form id="itineraryForm" novalidate>${placeCard(w, row)}<div class="mt18">${P.cats(row.theme, Math.min(48, Math.floor((w - 40) / 6)))}</div>
${S.lab('날짜', 20)}${view.days.length ? `<div style="margin:0 -${w > 300 ? 4 : 0}px">${P.days(view, row.date, w + (w > 300 ? 8 : 0), { pad: w > 300 ? 4 : 0, role: 'radio', done: false, at: null, label: '날짜' })}</div>` : '<p class="m0 f15 c-sub">여행 날짜 미정</p>'}
<div class="row btw mb8" style="margin-top:4px"><h3 class="m0 f15 w8 lh22">시간</h3>${day?.sun?.sunset ? P.badge('sunset', 'orange', G.short(day.sun.sunset)) : ''}</div>${timeCells(row, clock?.isOpen() ? pick?.key : '')}${P.spans(stay(row))}
<div class="mt20">${S.note({ value: row.memo, at: 'data-in="memo"', id: 'itineraryMemoInput', ph: '메모' })}</div>${urls ? `<div class="row g8 mt10 wrap">${urls}</div>` : ''}
${row.id ? `<div class="cols2 g10 mt10"><button type="button" class="btn g8 ${hasTicket ? 'bg-mintL b' : ''}" ${act('ticket')} style="height:52px;border-radius:14px;${hasTicket ? '' : `border:2px dashed ${C.edge}`}">${ic('ticket', hasTicket ? 24 : 23, hasTicket ? 'mint' : '')}<span class="f15 ${hasTicket ? 'w8' : 'w7'}">티켓</span>${guests ? big(String(guests), 18) : hasTicket ? '' : ic('plus', 17)}</button><button type="button" class="btn g8 ${paid ? 'bg-yellowL b' : ''}" ${act('expense')} style="height:52px;border-radius:14px;min-width:0;${paid ? '' : `border:2px dashed ${C.edge}`}">${ic('receipt', 23, paid ? 'white' : '')}${paid ? big(formatWon(paid.amount), 17) : `<span class="f15 w7">지출</span>${ic('plus', 17)}`}</button></div>` : ''}
<p class="m0 mt12 f14 w7 c-red" id="itineraryFormError" role="alert" ${row.error ? '' : 'hidden'}>${esc(row.error || '')}</p>
<div class="row g10 mt20">${row.id ? `${ib('trash', '일정 삭제', { cls: 'bg-white b', s: 52, stroke: C.red, at: act('delete') })}${ib('copy', '일정 복사', { cls: 'bg-white b', s: 52, fill: 'sky', at: act('copy') })}` : ''}${B(row.date || !row.wish || row.id ? '저장' : '담기', { cls: 'grow', type: 'submit', at: 'id="itinerarySubmitButton"', off: saving })}</div></form>`;
  }
  function setLength(value) { const row = draft(), start = minutes(row.time); if (start === null) { row.time = '10:00'; row.endTime = M.clock(600 + value); } else row.endTime = M.clock((start + value) % DAY); touch(); redraw(); }
  async function save() {
    const row = draft(); if (!row || saving) return false;
    if (renaming) finishName();
    if (!row.place.trim()) { openFinder(); return false; }
    if (!row.date && !row.wish) { row.error = '날짜 선택'; redraw(); return false; }
    row.error = ''; saving = true; redraw();
    let item = false;
    try { item = await saveItineraryDraft(row); } finally { saving = false; }
    if (item && draft() === row) close(); else redraw();
    return item;
  }
  // Leaving for a ticket or an expense keeps what was written.
  async function settle(next) { const row = draft(), id = row.id; if (row.touched) { if (!await save()) return; } else close(); const item = findItineraryItem(id); if (item) next(item); }
  async function remove() {
    const item = findItineraryItem(draft()?.id), trip = state.id; if (!item) return;
    if (!await window.TripLog.ui.confirmation.ask({ kind: item.expenseId ? 'itinerary-linked' : 'itinerary', subject: item.place || '장소 미정' }) || state.id !== trip || draft()?.id !== item.id) return;
    if (findItineraryItem(item.id)?.expenseId !== item.expenseId) { toast({ title: '연결된 지출이 바뀜', note: '다시 확인', icon: 'alert', tone: 'yellow' }); return; }
    if (await deleteItineraryItem(item.id)) close();
  }
  function finishName() {
    const row = draft(), name = (form.find('#itineraryNameInput')?.value || '').trim(); renaming = false;
    if (name && name !== row.place) {
      const old = row.candidate?.place === row.place ? row.candidate : { place: row.place, location: row.location };
      row.candidate = { ...old, place: name, location: old.location || row.location, mapQuery: old.mapQuery || old.location || old.place, source: old.source || old.coordinateSource || 'manual-address' };
      row.place = name; if (!row.location) row.location = old.place; touch();
    }
    redraw(); form.find('[data-act=rename]')?.focus({ preventScroll: true });
  }
  async function copyText(value) { try { await navigator.clipboard.writeText(value); toast({ title: '주소 복사' }); } catch (_) { toast({ title: value, note: '복사 불가', icon: 'alert', tone: 'yellow', time: 8000 }); } }
  function openForm(row, { returnFocus } = {}) {
    itineraryDraft = row; editingItineraryId = row.id; renaming = false; pictures = false; saving = false;
    form ||= S.screen({ id: 'itineraryEditor', kind: 'panel', width: () => deskQuery.matches ? 390 : 560, plain: true, title: () => draft()?.id ? '일정 편집' : draft()?.copying ? '일정 복사' : draft()?.wish && !draft()?.date ? '장소 담기' : '일정 추가', draw: body, after: at => place(() => form)(at),
      onClose: () => { if (pinScreen?.isOpen()) pinScreen.close(); if (finder?.isOpen()) finder.close(); if (clock?.isOpen()) clock.close(); if (ticket?.isOpen()) ticket.close(); clearItineraryEditMode(); clearMapDraft(); window.TripLog.features.itinerary.dayView.draw(); window.TripLog.features.itinerary.ideas?.draw(); },
      acts: {
        find: () => openFinder(), 'register-pin': openPin, rename: () => { renaming = true; redraw(); const input = form.find('#itineraryNameInput'); input?.focus(); input?.select(); }, 'name-done': finishName, 'copy-address': () => copyText(areaText(draft())),
        pictures: () => { pictures = !pictures; redraw(); }, subtype: target => { draft().themeSubtype = target.dataset.value; touch(); redraw(); },
        theme: target => { const row_ = draft(); if (row_.theme !== target.dataset.value) { row_.theme = target.dataset.value; row_.themeSubtype = ''; touch(); redraw(); } },
        day: target => { const row_ = draft(); row_.date = row_.wish && row_.date === target.dataset.date ? '' : target.dataset.date; row_.error = ''; touch(); redraw(); },
        time: target => openClock(target.dataset.key, target), length: target => setLength(Number(target.dataset.value)),
        ticket: target => { const row_ = draft(), item = findItineraryItem(row_.id), booking = item && M.reservationForItem(state, item); if (booking) settle(() => window.TripLog.features.travelCompanion.workspace.showReservation(booking.id, true, booking.occurrenceId)); else openTicket(target); },
        expense: () => { const paid = paidFor(draft()); settle(saved => window.TripLog.features.expenses.sheet.open(paid ? { id: paid.id } : { prefill: { linkedItineraryId: saved.id, date: saved.date, description: saved.place, category: { food: '식비', lodging: '숙소', shopping: '쇼핑', transport: '교통' }[saved.theme] || '관광' } })); },
        delete: remove, copy: async () => { const id = draft().id; close(); await copyItineraryImmediately(id); },
      }, inputs: { memo: target => { draft().memo = target.value; touch(); }, name: () => {} } });
    form.open({ returnFocus });
    if (!form.dialog.skForm) { form.dialog.skForm = true; form.dialog.addEventListener('submit', event => { event.preventDefault(); save(); }); form.dialog.addEventListener('click', keepForMap); }
    window.TripLog.features.itinerary.dayView.draw();
  }
  function close() { if (form?.isOpen()) form.close(); }
  function open(row, { find: search = false, query = '' } = {}) { openForm(row); if (search) openFinder(query); }
  // A new plan starts with finding its place.
  function show({ date = '', time = '', wish = false, search = true, query = '' } = {}) {
    if (!canEdit()) return;
    const days = getTripDays().map(day => day.date), at = days.includes(date) ? date : wish ? '' : days.includes(state.selectedItineraryDate) ? state.selectedItineraryDate : days.includes(state.lastActiveItineraryDate) ? state.lastActiveItineraryDate : days[0] || '';
    open(newItineraryDraft({ date: at, time, wish: wish || !days.length }), { find: search, query });
  }

  /* ---- A ticket kept with the plan ---- */
  const FILES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf'];
  let ticket = null;
  const newBooking = saved => window.TripLog.features.travelCompanion.workspace.newReservation(saved.theme === 'lodging' ? 'stay' : saved.theme === 'transport' ? 'transport' : 'activity', { itineraryId: saved.id });
  function openTicket(from) {
    ticket ||= S.screen({ id: 'itineraryTicket', width: 440, title: '티켓', draw: () => { const row = draft(); if (!row) return ''; return `<div class="col g12">${S.field('이름', 'ticket', 'mint', { value: row.voucherName, id: 'itineraryVoucherName', at: 'data-in="voucher" data-name="voucherName"', max: 80 })}${S.field('예약 번호', 'qr', 'yellow', { value: row.voucherCode, id: 'itineraryVoucherCode', at: 'data-in="voucher" data-name="voucherCode"', max: 80 })}</div>
${row.voucherFile ? `<div class="row g8 mt12 bg-mintL b px12" style="height:56px;border-radius:14px">${ic('file', 23, 'white')}<button type="button" class="btn grow f15 w7" style="height:44px;justify-content:flex-start" ${act('open-file')}><span class="cut">${esc(row.voucherFileName || '첨부 파일')}</span></button>${ib('trash', '첨부 삭제', { stroke: C.red, at: act('drop-file') })}</div>` : `<label class="btn rel g8 mt12 w100" style="height:52px;border-radius:14px;border:2px dashed ${C.edge};cursor:pointer">${ic('photo', 22, 'pink')}<span class="f15 w7">사진 · PDF</span><input type="file" accept="image/*,application/pdf" data-in="file" id="itineraryVoucherFile" aria-label="티켓 파일" style="position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer"></label>`}
<div class="row g10 mt20"><div class="no" style="width:150px">${B('예약 추가', { icon: 'plus', k: 'w', cls: 'w100', fs: 15, at: act('book') })}</div><div class="grow">${B('확인', { cls: 'w100', at: act('close') })}</div></div>`; },
      onClose: () => { if (draft()) form.draw(); }, inputs: {
        voucher: target => { draft()[target.dataset.name] = target.value; touch(); },
        file: target => {
          const file = target.files?.[0], row = draft(); target.value = ''; if (!file) return;
          if (!FILES.includes(file.type)) { toast({ title: '사진 · PDF만 첨부', icon: 'alert', tone: 'yellow' }); return; }
          if (file.size > 1.5 * 1024 * 1024) { toast({ title: '1.5MB까지 첨부', icon: 'alert', tone: 'yellow' }); return; }
          const reader = new FileReader(); reader.onload = () => { if (draft() !== row) return; row.voucherFile = reader.result; row.voucherFileName = file.name; touch(); ticket.draw(); }; reader.onerror = () => toast({ title: '파일 읽기 실패', icon: 'alert', tone: 'yellow' }); reader.readAsDataURL(file);
        } },
      acts: { 'open-file': () => downloadTicket(draft()), 'drop-file': () => { draft().voucherFile = null; draft().voucherFileName = null; touch(); ticket.draw(); }, book: () => { ticket.close(); settle(newBooking); } } });
    ticket.open({ returnFocus: from });
  }

  /* ---- Hours ---- */
  function openClock(key, from) {
    pick = { key, time: draft().time, endTime: draft().endTime };
    if (minutes(pick[key]) === null) { const start = minutes(pick.time); pick[key] = key === 'time' ? minutes(pick.endTime) === null ? '10:00' : M.clock(Math.max(0, minutes(pick.endTime) - 60)) : start === null ? '11:00' : M.clock((start + 60) % DAY); }
    clock ||= S.screen({ id: 'itineraryClock', width: () => deskQuery.matches ? 330 : 420, plain: true, title: '시간', right: () => `<button type="button" class="btn f14 w7 c-sub px10" style="height:44px" ${act('clear')}>미정</button>`, draw: ({ w }) => {
      const value = minutes(pick[pick.key]) ?? 600, m = value % 60, steps = Array.from({ length: 12 }, (_, i) => i * 5), marks = steps.includes(m) ? steps : [...steps, m].sort((a, b) => a - b);
      return `<div class="row g8" role="tablist" aria-label="시각">${[['time', '시작'], ['endTime', '끝']].map(([name, label]) => { const on = pick.key === name; return `<button type="button" role="tab" aria-selected="${on}" tabindex="${on ? 0 : -1}" class="btn grow col" ${act('side', { key: name })} style="height:68px;border-radius:15px;justify-content:center;align-items:center;${on ? `background:${C.yellow};border:2.5px solid ${C.ink};${hard}` : `border:1.5px solid ${C.edge}`}"><span class="f13 w7 lh18">${label}</span>${pick[name] ? big(G.short(pick[name]), 25) : '<span class="f16 w7 c-sub lh32">미정</span>'}</button>`; }).join('')}</div>
<div class="rel row ctr mt16" style="height:200px"><span class="abs bg-yellowL" style="left:${w < 300 ? 10 : 36}px;right:${w < 300 ? 10 : 36}px;top:78px;height:44px;border-radius:14px;border:${bd}"></span><div class="rel row" style="gap:18px;z-index:1">${W.markup('hour', Array.from({ length: 24 }, (_, i) => i), Math.floor(value / 60), { label: '시', unit: '시' })}<span class="disp" style="font-size:29px;line-height:40px">:</span>${W.markup('minute', marks, m, { label: '분', unit: '분' })}</div></div>
<div class="mt8">${P.spans(stay(pick))}</div><div class="mt18">${B('확인', { cls: 'w100', at: act('done') })}</div>`; },
      after: at => { W.bind(clock.dialog, (part, value) => { const now = minutes(pick[pick.key]) ?? 600; turn(part === 'hour' ? value * 60 + now % 60 : Math.floor(now / 60) * 60 + value); }); if (at.desk && deskQuery.matches && form?.isOpen()) { const box = form.dialog.getBoundingClientRect(), cell = form.find('[data-act=time]')?.getBoundingClientRect(); clock.dialog.style.margin = '0'; clock.dialog.style.left = `${Math.max(12, Math.round(box.left - 342))}px`; clock.dialog.style.top = `${Math.round(Math.max(16, Math.min(innerHeight - clock.dialog.offsetHeight - 16, (cell?.top || 200) - 90)))}px`; } else { clock.dialog.style.margin = ''; clock.dialog.style.left = ''; clock.dialog.style.top = ''; } },
      onClose: () => { const row = pick; pick = null; if (draft()) form.draw(); if (row) form.find(`[data-act=time][data-key="${row.key}"]`)?.focus({ preventScroll: true }); },
      acts: { side: target => { const { key: name } = target.dataset; pick.key = name; if (!pick[name]) pick[name] = name === 'endTime' ? M.clock(((minutes(pick.time) ?? 600) + 60) % DAY) : M.clock(Math.max(0, (minutes(pick.endTime) ?? 660) - 60)); redraw(); }, clear: () => { pick[pick.key] = ''; if (pick.key === 'time') pick.endTime = ''; confirmClock(); }, done: () => { W.flush(clock.dialog); confirmClock(); }, length: target => { const start = minutes(pick.time) ?? 600; pick.time = M.clock(start); pick.endTime = M.clock((start + Number(target.dataset.value)) % DAY); redraw(); } } });
    clock.open({ returnFocus: from }); form.draw();
  }
  // Moving the start keeps how long the stop is.
  function turn(value) { const length = stay(pick), at = M.clock((value + DAY) % DAY); if (pick.key === 'time') { pick.time = at; if (length !== null && length > 0) pick.endTime = M.clock((value + length) % DAY); } else pick.endTime = at; redraw(); }
  function confirmClock() { const row = draft(); row.time = pick.time; row.endTime = pick.endTime; touch(); clock.close(); }

  /* ---- Finding a place ---- */
  const candidateMap = (slot, preview = look) => {
    const { item, key } = preview || {}; if (!slot || !item) { if (slot && !item) { slot.replaceChildren(); slot.dataset.shown = ''; } return; }
    if (slot.dataset.shown === key) return; slot.dataset.shown = key;
    if (isDomesticMapTrip()) { let host = slot.querySelector('.triplog-domestic-map'); if (!host) { slot.replaceChildren(); host = document.createElement('div'); host.className = 'triplog-domestic-map'; host.style.cssText = 'position:absolute;inset:0;height:100%'; slot.append(host); } renderEmbeddedDomesticMap(host, [item], { isCurrent: () => slot.isConnected && slot.dataset.shown === key }); return; }
    const frame = document.createElement('iframe'); frame.title = 'Google 지도 위치 미리보기'; frame.referrerPolicy = 'no-referrer-when-downgrade'; frame.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0'; frame.src = buildPlaceEmbedUrl(item); slot.replaceChildren(frame);
  };
  const lookAt = item => { look = item && !item.dull ? { item, key: JSON.stringify([item.place, item.location, item.lat, item.lon, item.mapQuery]) } : null; };
  const mapBox = (w, h, st) => `<div class="rel hid bg-wash" style="width:${w}px;height:${h}px;${st}" role="group" aria-label="지도에서 본 위치"><div data-hold data-key="lookmap" data-look-map style="position:absolute;inset:0"></div>${look ? `<a href="${esc(buildPlaceMapUrl(look.item))}" data-map-link target="_blank" rel="noopener noreferrer" class="btn abs g6 bg-white b f14 w8 nw" style="right:10px;top:10px;height:44px;border-radius:14px;padding:0 13px 0 10px;box-shadow:0 2.5px 0 ${C.ink};z-index:4">${gm(22)}${mapName()} 열기</a>` : `<div class="abs row ctr" style="inset:0">${S.picture('travel', 150)}</div>`}</div>`;
  const credit = source => ({ 'google-places': `${gm(16)}Google Maps`, 'nominatim-search': '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a>', 'knowledge-search': 'Wikipedia' }[source] || '');
  // An embedded search may show a marker even though the draft only has text.
  const needsPin = row => Boolean(row && !guest && draft()?.place &&
    (row.current || row.place === draft().place) && !getBestRouteCoordinates(row, { requireSignature: false }));
  function results(w) {
    const wide = find.rows.length > 5;
    return `<div class="col g8" role="radiogroup" aria-label="장소 검색 결과" ${wide ? '' : ''}>${find.rows.map((row, k) => { const on = k === find.on, art = G.look({ ...asItem(draft()), place: row.place, location: row.location, themeSubtype: '' }, state), sub = isGoogleSearchOnlyItem(row) ? `${mapName()} 검색 · 좌표 미확정` : /^위도/.test(row.location || '') ? '지도에서 고른 위치' : row.location; return `<button type="button" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}" class="btn w100" ${act('result', { n: k })} style="min-height:66px;border-radius:15px;padding:8px 13px 8px 11px;gap:11px;${on ? `background:${C.yellowL};border:2.5px solid ${C.ink};${hard}` : `border:1.5px solid ${C.edge}`}"><span class="row ctr no bg-${art.tone}" style="width:42px;height:42px;border-radius:50%;border:${bd}">${ic(row.source === 'google-query-preview' ? 'search' : art.icon, 23, 'white')}</span><span class="grow"><span class="row g6"><span class="f16 w8 lh22 cut">${esc(row.place)}</span>${row.current ? '<span class="f12 w7 lh18 px6 r6 bg-mintL nw no">현재</span>' : ''}</span><span class="f14 c-sub cut lh20" style="display:block">${esc(sub || '')}</span></span>${on && !needsPin(row) ? `<span class="row ctr no bg-yellow b" style="width:28px;height:28px;border-radius:50%">${ic('check', 17)}</span>` : ''}</button>`; }).join('')}</div>`;
  }
  function finderBody({ w, page, pad }) {
    const inner = w - pad * 2, found = find.rows.filter(row => !row.current && row.source !== 'google-query-preview'), label = draft()?.id ? '이 장소로 변경' : '이 장소 선택', hint = find.busy ? '찾는 중' : find.asked && !found.length ? '주소 후보 없음' : '', input = `<form data-find class="row g8 bg-white b pl14" style="width:${inner}px;height:54px;border-radius:16px;padding-right:5px">${ic('search', 22)}<input class="sk-input grow f16 w7" id="itineraryPlaceInput" type="search" enterkeyhint="search" maxlength="200" data-in="query" value="${esc(find.query)}" placeholder="장소 이름, 주소, 지도 링크" aria-label="장소" autocomplete="off">${find.query ? ib('x', '지우기', { i: 17, s: 40, at: act('wipe') }) : ''}<button type="submit" id="placeSearchButton" class="btn bg-yellow b f15 w8 nw" style="height:44px;border-radius:12px;padding:0 15px">검색</button></form>`;
    const list = `<div class="row btw mb10"><h2 class="m0 row g8 f${page ? 18 : 16} w8 lh26">검색 결과${found.length ? S.count(found.length) : ''}</h2><span class="row g4 f13 w6 c-sub nw" role="status">${hint || credit(found[0]?.source)}</span></div>${results(inner)}`;
    const selected = find.rows[find.on];
    if (needsPin(selected)) {
      const note = `<div class="bg-skyL r12 p12 mt14 f14 w6 lh20 keep" role="status">미리보기 위치를 저장하려면 공유 링크를 붙여넣어 주세요.</div>`;
      const buttons = `<div class="row g10 mt16"><div class="grow">${B('직접 입력', { k: 'w', cls: 'w100', fs: 15, at: act('manual') })}</div><div class="grow">${B('핀 등록', { icon: 'link', cls: 'w100', at: act('register-pin') })}</div></div>`;
      return `<section style="padding:${page ? '4px 16px 0' : '0'}">${input}<div class="mt12">${mapBox(inner, page ? 216 : 190, `border:${bd};border-radius:16px`)}</div><div class="mt16">${list}</div>${note}${buttons}</section>`;
    }
    const confirm = `${B(label, { icon: page ? 'pin' : '', ifill: 'white', cls: 'w100', at: act('choose'), off: find.on < 0 })}`, byHand = page ? `<button type="button" class="btn g8 f15 w8 w100" ${act('manual')} style="height:52px;border-radius:15px;border:2px dashed ${C.edge}">${ic('edit', 21, 'yellow')}직접 입력</button>` : '';
    return page ? `<section class="px16 pt4 pb14">${input}</section>${mapBox(w, 236, `border-top:${bd};border-bottom:${bd}`)}<section class="px16 pt18">${list}<div class="mt12">${byHand}</div><div class="mt18">${confirm}</div></section>`
      : `${input}<div class="mt12">${mapBox(w, 190, `border:${bd};border-radius:16px`)}</div><div class="mt16">${list}</div><div class="row g10 mt16"><div class="no" style="width:128px">${B('직접 입력', { k: 'w', cls: 'w100', fs: 15, at: act('manual') })}</div><div class="grow">${confirm}</div></div>`;
  }
  function openFinder(query = '') {
    const row = draft(); if (!row) return;
    const now = row.place ? { ...(row.candidate?.place === row.place ? row.candidate : { place: row.place, location: row.location }), current: true } : null;
    find = { query: query || row.place, rows: now ? [now] : [], on: now ? 0 : -1, busy: false, asked: false, job: null }; lookAt(now);
    finder ||= S.screen({ id: 'itineraryFinder', kind: 'page', side: true, width: () => deskQuery.matches ? 390 : 560, plain: true, back: true, title: () => draft()?.id || draft()?.place ? '장소 변경' : '장소 찾기', draw: finderBody, after: at => { placeFinder(finder, at); candidateMap(finder.find('[data-look-map]')); },
      onClose: () => { if (pinScreen?.isOpen()) pinScreen.close(); find?.job?.abort(); find = null; if (manual?.isOpen()) manual.close(); if (guest) { guest = null; return; } if (form?.isOpen()) { form.draw(); if (!draft()?.place && !draft()?.touched) close(); } },
      acts: { close: () => finder.close(), dismiss: () => { finder.close(); }, wipe: () => { find.query = ''; finder.draw(); finder.find('#itineraryPlaceInput')?.focus(); }, result: target => { find.on = Number(target.dataset.n); lookAt(find.rows[find.on]); finder.draw(); }, choose: () => choose(find.rows[find.on]), manual: openManual, 'register-pin': openPin },
      inputs: { query: target => { const had = Boolean(find.query); find.query = target.value; if (had !== Boolean(find.query)) finder.draw(); } } });
    finder.open({ focusTitle: Boolean(now) });
    if (!finder.dialog.skForm) { finder.dialog.skForm = true; finder.dialog.addEventListener('submit', event => { event.preventDefault(); search(); }); finder.dialog.addEventListener('click', keepForMap); }
    if (!now) finder.find('#itineraryPlaceInput')?.focus({ preventScroll: true });
    if (query) search();
  }
  // Other forms borrow the finder: they name a place and get the choice back.
  function findPlace({ place: name = '', location = '' }, done, from) { if (form?.isOpen()) return; guest = { row: { id: null, place: name, location, theme: 'sightseeing', transits: [], date: state.selectedItineraryDate || state.startDate }, done }; openFinder(); void from; }
  const placeFinder = (screen, at) => place(() => screen)(at);
  async function search() {
    const query = find.query.trim(); if (!query) return;
    find.job?.abort(); const job = find.job = new AbortController(), run = find, base = find.rows.filter(row => row.current), ask = Places().createGoogleMapSearchCandidate(query, appendTripDestinationContext(query));
    run.busy = true; run.asked = true; run.rows = [...base, ...(ask ? [ask] : [])]; run.on = ask ? run.rows.length - 1 : -1; lookAt(run.rows[run.on]); finder.draw();
    const rows = await Places().lookUpPlaces(query, job);
    if (find !== run || run.job !== job) return;
    run.busy = false; run.job = null;
    // The same display text may carry a newly resolved or corrected pin.
    const fresh = rows.filter(row => !base.some(other => other.place === row.place && other.location === row.location
      && other.lat === row.lat && other.lon === row.lon && other.mapQuery === row.mapQuery
      && (other.googlePlaceId || other.placeId || '') === (row.googlePlaceId || row.placeId || ''))).slice(0, 6);
    run.rows = [...fresh.slice(0, 1), ...base, ...fresh.slice(1), ...(ask && !fresh.some(row => row.source === 'coordinate-text') ? [ask] : [])]; run.on = fresh.length ? 0 : ask ? run.rows.length - 1 : -1; lookAt(run.rows[run.on]); finder.draw();
  }
  function choose(row, { pinOnly = false } = {}) {
    if (!row) return;
    if (row.plusCode) {
      const { plusCode, ...pin } = row;
      const previous = draft()?.place;
      row = { ...pin, place: previous && !window.TripLog.shared.plusCode.read(previous) && !/^https?:/i.test(previous) ? previous : pin.place };
    }
    if (guest) { const { done } = guest, { current, ...value } = row; finder.close(); done(value); return; }
    const to = draft();
    if (!row.current) {
      const { current, ...candidate } = row; to.candidate = candidate; to.place = candidate.place; to.location = candidate.location || candidate.place;
      if (!pinOnly && !to.id && to.theme === 'sightseeing' && !to.touched) { to.theme = window.TripLog.shared.placeText.theme(to.place); }
      touch();
    }
    if (finder?.isOpen()) finder.close(); form.draw(); form.find('#itineraryPlaceName')?.closest('.sk-body')?.querySelector('h1')?.focus({ preventScroll: true });
  }

  /* ---- Both pin sources change only the location of this draft ---- */
  function pinBody(at) {
    const { row, mode, picker, point } = pinEntry, onMap = mode === 'map';
    const art = G.look(asItem(row), state), ready = onMap ? picker.point() : point;
    const header = `<div class="row g10 r16 bg-lilacL px12 py8">
      ${S.picture(art.art, at.w < 350 ? 46 : 58)}
      <div class="grow"><div class="f18 w8 lh24" style="overflow-wrap:anywhere">${esc(row.place)}</div>
      <div class="f13 w6 c-sub lh18 mt4 keep">일정 이름은 그대로 두고 위치만 바꿔요.</div></div></div>`;
    const tabs = `<div class="row p4 r14 bg-wash g4 mt12" role="tablist" aria-label="핀 등록 방법">${
      [['map', '지도에서 지정', 'pin'], ['link', '링크 등록', 'link']].map(([key, label, icon]) =>
        `<button type="button" role="tab" aria-selected="${key === mode}" tabindex="${key === mode ? 0 : -1}" ${act('pin-mode', { mode: key })} class="btn grow g6 r10 H42 f${at.w < 350 ? 14 : 15} w8 nw ${key === mode ? 'bg-yellow b' : 'c-sub'}">${ic(icon, 18, 'white')}${label}</button>`
      ).join('')}</div>`;
    return `<section style="padding:${at.page ? 4 : 0}px ${at.pad}px 4px">${header}${tabs}
      ${onMap ? picker.view(at) : linkBody()}
      <div class="mt12">${B('이 핀 사용', { k: ready ? 'y' : 's', cls: 'w100', at: act('use'), off: !ready })}</div>
      <div class="f13 w6 tc c-sub lh18 mt10">일정 편집에서 저장하면 적용돼요.</div></section>`;
  }
  function linkBody() {
    const { value, busy, point, failed } = pinEntry;
    const input = `<label class="row mt18 mb8 w8 f16" for="itineraryPinLink">구글맵 공유 링크</label>
      <div class="row g8"><div class="row grow bg-white b r12 px12 H48">
      <input class="sk-input grow f16" id="itineraryPinLink" data-in="link" value="${esc(value)}" placeholder="https://maps.app.goo.gl/…" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="4096" aria-describedby="itineraryPinStatus"></div>
      ${B(failed ? '다시 붙여넣기' : '붙여넣기', { k: 'w', cls: 'bg-lilacL no', st: 'padding:0 11px', h: 48, fs: 14, at: act('paste') })}</div>`;
    const preview = point ? `<div class="rel b r16 hid mt16 bg-wash" style="height:clamp(160px,26vh,238px)" data-pin-preview data-key="pin-preview" data-hold></div>` : '';
    const status = point ? `<div class="row g8 bg-mintL c-green r12 px12 py10 w8 f15">${ic('check', 19, '', C.green)}위치 확인됨</div>
      <div class="row g8 mt14 f15 w7 lh22">${ic('pin', 20, 'pink')}<span class="grow" style="overflow-wrap:anywhere">${esc(point.location)}</span></div>`
      : failed ? `<div class="row g8 bg-pinkL c-red r12 p12 w7 f14 lh20">${ic('alert', 19, '', C.red)}좌표를 찾지 못했어요. 구글맵에서 위치를 선택하고 공유 링크를 복사해 주세요.</div>`
      : busy ? `<div class="row g8 bg-skyL c-blue r12 p12 w7 f14">${ic('refresh', 18, '', C.blue)}위치 확인 중</div>`
      : '<div class="f14 c-sub w6">공유 링크를 붙여넣어 주세요.</div>';
    return `${input}${preview}<div role="status" class="mt12" id="itineraryPinStatus">${status}</div>`;
  }
  function pinMode(target) {
    const mode = target.dataset.mode;
    if (pinEntry.mode === mode) return;
    if (mode === 'link') pinEntry.picker.detach();
    pinEntry.mode = mode;
    pinScreen.draw();
  }
  function clearPinRequest() {
    clearTimeout(pinEntry?.timer);
    pinEntry?.job?.abort();
  }
  function readPin(value) {
    clearPinRequest();
    const job = new AbortController(), run = pinEntry = { ...pinEntry, value, job, point: null, failed: false, busy: Boolean(value.trim()) };
    pinScreen.draw();
    if (!run.busy) return;
    run.timer = setTimeout(async () => {
      const point = await Places().resolveSharedPin(value.trim(), job.signal).catch(() => null);
      if (job.signal.aborted || pinEntry !== run || draft() !== run.row || !pinScreen.isOpen()) return;
      run.point = point; run.busy = false; run.failed = !point;
      pinScreen.draw();
    }, 250);
  }
  async function pastePin() {
    const run = pinEntry;
    let value;
    try { value = await navigator.clipboard.readText(); } catch (_) { /* Native paste is still available. */ }
    if (pinEntry !== run || run.mode !== 'link' || !pinScreen.isOpen()) return;
    if (value?.trim()) readPin(value.trim().slice(0, 4096));
    else {
      const input = pinScreen.find('#itineraryPinLink');
      input.focus(); input.select();
      toast({ title: '입력란에 직접 붙여넣어 주세요', icon: 'link', tone: 'sky' });
    }
  }
  function applyPin() {
    const { row, mode, picker } = pinEntry;
    const selected = mode === 'map' && picker.point();
    const point = mode === 'link' ? pinEntry.point : selected && Places().coordinateCandidate(selected);
    if (!point || row !== draft() || row.tripId !== state.id || !canEdit()) return;
    pinScreen.close();
    choose({ ...point, place: row.place }, { pinOnly: true });
  }
  function openPin(from) {
    if (!draft()?.place || guest || !canEdit()) return;
    if (renaming) finishName();
    pinEntry = { row: draft(), value: '', mode: 'map', picker: window.TripLog.features.itinerary.pinPicker.create(draft(), () => pinScreen.draw()) };
    pinScreen ||= S.screen({
      id: 'itineraryPin', kind: 'page', side: true, plain: true, back: true, title: '핀 등록',
      width: () => deskQuery.matches ? 390 : 560, draw: pinBody,
      after: at => {
        placeFinder(pinScreen, at);
        // Reserve space for the preview and confirmation before the link resolves.
        if (deskQuery.matches) {
          const panel = pinScreen.dialog;
          const top = Math.min(parseFloat(panel.style.getPropertyValue('--sk-top')), Math.max(16, innerHeight - (pinEntry.mode === 'map' ? 928 : 796)));
          panel.style.setProperty('--sk-top', top + 'px');
          panel.style.minHeight = Math.max(0, (form.dialog.getBoundingClientRect().bottom - top)) + 'px';
        }
        if (pinEntry.mode === 'map') return pinEntry.picker.mount(pinScreen.find('[data-picker-map]'));
        const item = pinEntry.point;
        if (item) candidateMap(pinScreen.find('[data-pin-preview]'), { item, key: item.mapQuery });
      },
      inputs: { link: target => readPin(target.value), 'pin-query': target => pinEntry.picker.type(target.value) },
      acts: { paste: pastePin, use: applyPin, 'pin-mode': pinMode,
        ...Object.fromEntries(['search', 'result', 'wipe', 'reset', 'zoom', 'retry'].map(key =>
          ['pick-' + key, target => pinEntry.picker.action(key, target)])) },
      onClose: () => { clearPinRequest(); pinEntry?.picker.detach(); pinEntry = null; },
    });
    pinScreen.open({ returnFocus: from });
  }

  /* ---- By hand ---- */
  function handItem() {
    const name = hand.name.trim(), where = hand.where.trim(), at = where && Places().createCoordinateTextPlaceCandidate(where);
    if (at) {
      const { plusCode, ...pin } = at;
      return { ...pin, place: name || pin.place };
    }
    const opened = hand.opened?.where === where ? hand.opened.at : null;
    if (opened && Number.isFinite(opened.lat)) return { ...Places().createCoordinateTextPlaceCandidate(`${opened.lat},${opened.lon}`), place: name || opened.name || '지도 좌표', location: opened.address || opened.name || `위도 ${opened.lat}, 경도 ${opened.lon}` };
    if (opened?.plus || window.TripLog.shared.plusCode.read(where)) return { dull: true };
    if (opened?.name) return { place: name || opened.name, location: opened.address || opened.name, mapQuery: where, source: 'manual-address' };
    const named = /^https?:/i.test(where) ? Places().extractGoogleMapsPlaceName(where) : '';
    if (/^https?:/i.test(where)) return named ? { place: name || named, location: named, mapQuery: where, source: 'manual-address' } : { place: name, location: name, mapQuery: where, source: 'manual-address', dull: true };
    return name || where ? { id: `manual-address:${where}`, place: name || where, location: where || name, source: 'manual-address' } : null;
  }
  function unfold(submit = false) {
    const mine = hand, where = mine.where.trim(), service = window.TripLog.services.maps.placeFinder;
    if (mine.opened?.where === where && (mine.opened.busy || mine.opened.at || !submit)) return mine.opened.pending;
    const plus = window.TripLog.shared.plusCode.read(where);
    const link = service.isShort(where) || (plus && /^https?:/i.test(where));
    if (plus?.point || !link && !(submit && plus)) return;
    const opened = mine.opened = { where, busy: true };
    opened.pending = (link ? service.openLink(where) : service.resolveCode(plus).then(point => ({ ...point, name: plus.label, plus })))
      .then(at => { opened.at = at; }).catch(() => { opened.at = null; }).finally(() => {
        opened.busy = false;
        if (hand === mine && mine.opened === opened && mine.where.trim() === where && manual?.isOpen()) {
          lookAt(handItem()); manual.draw();
        }
      });
    manual.draw();
    return opened.pending;
  }
  async function useManual() {
    const mine = hand, where = mine.where.trim();
    clearTimeout(mine.timer);
    await unfold(true);
    if (hand !== mine || mine.where.trim() !== where || !manual?.isOpen()) return;
    const item = handItem();
    if (!item?.place || item.dull) return;
    manual.close(); choose(item);
  }
  function openManual() {
    const row = draft(); hand = { name: find.query && !/^https?:/i.test(find.query) ? find.query.trim() : row.place, where: row.place && !/^위도/.test(row.location) && row.location !== row.place ? row.location : '', timer: 0 };
    const refresh = () => { clearTimeout(hand.timer); hand.timer = setTimeout(() => { if (!manual?.isOpen()) return; lookAt(handItem()); manual.draw(); unfold(); }, 600); };
    manual ||= S.screen({ id: 'itineraryManual', kind: 'page', side: true, width: () => deskQuery.matches ? 390 : 560, plain: true, back: true, title: '직접 입력', after: at => { placeFinder(manual, at); candidateMap(manual.find('[data-look-map]')); }, onClose: () => { clearTimeout(hand?.timer); if (find && finder?.isOpen()) { lookAt(find.rows[find.on]); finder.draw(); } },
      draw: ({ w, page }) => {
        const item = handItem(), h = page ? Math.max(260, Math.min(460, innerHeight - 380)) : 300, ok = item && !item.dull && hand.where, dull = item?.dull ? `<p class="m0 mt6 f13 w6 c-sub" role="status">${hand.opened?.busy ? '링크 여는 중' : '링크 위치 확인 실패. 주소 입력 권장'}</p>` : '';
        const fields = `${S.field('이름', 'edit', 'yellow', { value: hand.name, id: 'itineraryManualName', at: 'data-in="name"', max: 80 })}<div class="mt16">${S.field(`주소 또는 ${mapName()} 링크`, 'link', 'sky', { value: hand.where, id: 'itineraryLocationInput', at: 'data-in="where"', max: 1000, r: ok ? ic('check', 20, null, C.green) : '' })}</div>${dull}`;
        const foot = `<div class="row g10"><div class="no" style="width:112px">${B('취소', { k: 'w', cls: 'w100', at: act('close') })}</div><div class="grow">${B(draft()?.id ? '이 장소로 변경' : '이 장소 선택', { cls: 'w100', at: act('use'), off: !hand.name.trim() && !hand.where.trim() })}</div></div>`;
        return page ? `<section class="px16 pt4">${fields}</section><div class="mt18">${mapBox(w, h, `border-top:${bd};border-bottom:${bd}`)}</div><section class="px16 pt18">${foot}</section>` : `${fields}<div class="mt16">${mapBox(w, h, `border:${bd};border-radius:16px`)}</div><div class="mt16">${foot}</div>`;
      }, acts: { use: useManual }, inputs: { name: target => { hand.name = target.value; refresh(); }, where: target => { hand.where = target.value; refresh(); } } });
    lookAt(handItem()); manual.open();
    if (!manual.dialog.skForm) { manual.dialog.skForm = true; manual.dialog.addEventListener('click', keepForMap); }
  }

  /* ---- Going to a map app and back ---- */
  function clearMapDraft() { try { sessionStorage.removeItem(mapDraftKey); } catch (_) { /* Storage may be unavailable. */ } }
  function keepForMap(event) {
    const link = event.target.closest('a[data-map-link]'); if (!link || guest || !draft()) return;
    // A phone hands the link to its map app only from the same tab; the page may
    // be gone when the traveler comes back, so the writing is put aside first.
    if (!matchMedia('(any-pointer: coarse)').matches || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    try { sessionStorage.setItem(mapDraftKey, JSON.stringify({ tripId: getActiveTripId(), savedAt: Date.now(), editingId: draft().id, copying: draft().copying, ...itineraryDraftSnapshot() })); link.target = '_self'; }
    catch (_) { link.target = '_blank'; }
  }
  function restore() {
    let saved = null; try { saved = JSON.parse(sessionStorage.getItem(mapDraftKey) || 'null'); } catch (_) { clearMapDraft(); }
    if (!saved || document.documentElement.dataset.auth !== 'signed-in') return Boolean(saved);
    clearMapDraft();
    if (form?.isOpen() || saved.tripId !== getActiveTripId() || !Number.isFinite(saved.savedAt) || Date.now() - saved.savedAt > DAY * 60000 || saved.editingId && !findItineraryItem(saved.editingId)) return false;
    setActivePage('itinerary');
    const item = saved.editingId && findItineraryItem(saved.editingId), row = draftFromSnapshot(saved);
    openForm({ ...row, id: item ? item.id : null, copying: Boolean(saved.copying), initialCandidate: null });
    return false;
  }
  function resume(value) { setActivePage('itinerary'); openForm(draftFromSnapshot(value)); toast({ title: '초안 불러옴', note: '새 일정', icon: 'edit', tone: 'mint' }); }
  async function downloadTicket(item) {
    if (String(item.voucherFile || '').startsWith('triplog-attachment:')) {
      try { const link = document.createElement('a'); link.href = await window.TripLog.sync.controller.attachmentUrl(state.id, item.voucherFile); link.download = item.voucherFileName || '여행-티켓'; link.rel = 'noopener noreferrer'; link.click(); }
      catch (_) { toast({ title: '첨부 열기 실패', note: '연결과 여행 권한 확인', icon: 'alert', tone: 'yellow' }); }
      return;
    }
    if (!/^data:(image\/[a-z0-9.+-]+|application\/pdf);base64,/i.test(item.voucherFile || '')) { toast({ title: '열 수 없는 첨부', icon: 'alert', tone: 'yellow' }); return; }
    const link = document.createElement('a'); link.href = item.voucherFile; link.download = item.voucherFileName || '여행-티켓'; link.click();
  }
  function setup() {
    if (ready) return; ready = true;
    // Signing in can finish after start; a plan returns only inside the app.
    queueMicrotask(() => { if (!restore()) return; const watch = new MutationObserver(() => { if (document.documentElement.dataset.auth === 'signed-in') { watch.disconnect(); restore(); } }); watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-auth'] }); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && form?.isOpen()) clearMapDraft(); });
  }
  function render() { if (form?.isOpen() && (draft()?.tripId !== state.id || !canEdit())) close(); else if (form?.isOpen()) form.draw(); }
  const api = { setup, render, open, show, close, time: () => openClock('time', form?.find('[data-act=time]')), resume, downloadTicket, isOpen: () => Boolean(form?.isOpen()), search: openFinder, findPlace };
  window.TripLog.register('features.itinerary.editor', api);
  window.TripLog.register('features.itinerary.workspace', api);
})();
