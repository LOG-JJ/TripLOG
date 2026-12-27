(() => {
  'use strict';
  // Bookings: the list on the left, the ticket held up on the right. A phone
  // opens the ticket as a page of its own.
  const S = window.TripLog.ui.sketch, T = window.TripLog.features.travelCompanion.pieces, E = window.TripLog.ui.empty, M = window.TripLog.features.travelCompanion.model;
  const { C, ic, esc, act, B, ib, H, bd, big, count } = S;
  const FILTERS = [['all', '전체', '', 'white'], ['transport', '교통', 'plane', 'sky'], ['stay', '숙소', 'bed', 'lilac'], ['activity', '입장권', 'ticket', 'mint'], ['other', '기타', 'dots', 'gray']];
  const canEdit = () => canWriteItinerary();
  const keyOf = row => row.occurrenceId || row.id;
  const find = (id, occurrence) => { const all = M.reservationOccurrences(state); return occurrence && all.find(row => row.occurrenceId === occurrence) || all.find(row => row.id === id) || null; };
  const plansOf = row => (state.itineraryItems || []).filter(item => row.source === 'itinerary' ? item.id === row.sourceId : item.linkedReservationId === row.id && (row.type === 'stay' || item.date === row.date));
  const paidOf = row => (state.entries || []).find(entry => entry.id === (row.source === 'entry' ? row.sourceId : row.linkedExpenseId));
  const fileOf = row => plansOf(row).find(item => item.voucherFile) || (row.source === 'manual' && (state.itineraryItems || []).find(item => item.linkedReservationId === row.id && item.voucherFile)) || null;

  function filters(all, on, wide) {
    const number = key => new Set(all.filter(row => key === 'all' || row.type === key).map(row => row.id)).size;
    return `<div class="row g8" data-scroll="filters" role="group" aria-label="예약 종류" style="overflow:auto hidden;padding-bottom:2px">${FILTERS.filter(([key]) => key !== 'other' || number('other') || on === 'other').map(([key, label, icon, tone]) => `<button type="button" class="btn g6 no f14 w7 ${key === on ? 'bg-yellow b' : 'bg-wash'}" aria-pressed="${key === on}" ${act('filter', { value: key })} style="height:42px;border-radius:21px;padding:0 ${wide ? 15 : 12}px 0 ${wide ? 12 : icon ? 9 : 13}px">${icon ? ic(icon, 20, tone) : ''}${label}${big(String(number(key)), 16)}</button>`).join('')}</div>`;
  }
  // The ticket to show first: today's, then the nearest ahead, then the last.
  function first() { const groups = M.walletGroups(state); return groups.today[0] || groups.upcoming[0] || groups.past.at(-1) || null; }
  function list(w, ui) {
    const groups = M.walletGroups(state), fits = row => ui.filter === 'all' || row.type === ui.filter, upcoming = groups.upcoming.filter(fits).sort((a, b) => (a.date || '9').localeCompare(b.date || '9') || (a.time || '').localeCompare(b.time || '')), past = groups.past.filter(fits).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    return { groups, today: groups.today.filter(fits), upcoming, past, body: (inner, f, gap) => `${upcoming.length ? `<div>${H('예정', count(upcoming.length), { f })}</div><div class="col ${gap} mt10">${upcoming.map(row => T.coming(inner, row, groups.date)).join('')}</div>` : ''}${past.length ? `<div class="${upcoming.length ? 'mt28' : ''}">${H('지난 예약', ib(ui.past ? 'up' : 'down', ui.past ? '접기' : '펼치기', { i: 19, at: `${act('past')} aria-expanded="${ui.past}"` }), { f })}</div>${ui.past ? `<div class="mt6">${T.used(inner, past)}</div>` : ''}` : ''}` };
  }
  const none = '<p class="m0 tc f16 c-sub" style="padding:34px 0">해당 예약 없음</p>';
  function empty(w, desk) {
    const rows = [['plane', 'sky', '교통', '항공, 기차, 버스', act('new', { kind: 'flight' })], ['bed', 'lilac', '숙소', '호텔, 민박', act('new', { kind: 'stay' })], ['ticket', 'pink', '입장권', '전시, 전망대, 공연', act('new', { kind: 'activity' })]];
    if (!canEdit()) return `${E.scene(w, desk ? 300 : 178, 'mint', 'airport', desk ? 440 : 262, desk ? E.wideSky(w) : {})}<p class="m0 tc f16 c-sub" style="padding:34px 0">예약 없음</p>`;
    if (desk) { const room = Math.min(1040, w - 64), k = (room - 40) / 3; return `${E.scene(w, 300, 'mint', 'airport', 440, E.wideSky(w))}<section class="row ctr" style="padding:36px 0 44px"><div style="width:${room}px">${E.stubs(Math.floor(k), rows, { h: 132, k: 92, wide: 1 })}<div class="row ctr" style="margin-top:32px">${B('예약 메일 붙여넣기', { icon: 'mail', cls: 'px24', ifill: 'white', at: act('paste') })}</div></div></section>`; }
    return `${E.scene(w, 178, 'mint', 'airport', 262, { clouds: [[18, 28, .8], [w - 68, 54, .7]], sun: [w - 90, 34, 16] })}<section class="px20 pt20">${E.stubs(w - 40, rows)}<div class="mt16">${B('예약 메일 붙여넣기', { icon: 'mail', cls: 'w100', ifill: 'white', at: act('paste') })}</div></section>`;
  }
  function phone(w, ui) {
    const all = M.reservationOccurrences(state); if (!all.length) return empty(w, false);
    const own = list(w, ui), inner = w - 40, body = own.body(inner, 18, 'g14');
    return `${own.today.length ? `<section class="px20 pt20 pb24 bg-mint" style="border-top:${bd};border-bottom:${bd}"><div class="col g16">${own.today.map(row => T.today(inner, row)).join('')}</div></section>` : ''}<section class="px20 ${own.today.length ? 'pt20' : 'pt4'}">${filters(all, ui.filter)}<div class="mt24">${body || (own.today.length ? '' : none)}</div></section>${canEdit() ? `<div class="px20 pt20">${T.addBox(inner, '예약 추가', act('new'))}</div>` : ''}`;
  }
  // left: the list, right: whatever panel the page wants (ticket or form)
  function wide(w, ui, panel) {
    const all = M.reservationOccurrences(state); if (!all.length && !panel) return empty(w, true);
    const side = w < 1040 ? 366 : 406, inner = w - side - 64, own = list(inner, ui), body = own.body(inner, 20, 'g16');
    return `<div class="row str" style="border-top:${bd};min-height:calc(100dvh - 88px)"><section class="grow px32 pt24 pb32">${all.length ? filters(all, ui.filter, true) : ''}${own.today.length ? `<div class="col g16 mt24">${own.today.map(row => T.today(inner, row)).join('')}</div>` : ''}<div class="mt28">${body || (own.today.length ? '' : none)}</div></section>
<aside class="no bx bg-${panel.tone}" data-key="wallet-side" aria-label="${panel.label}" style="width:${side}px;border-left:${bd};padding:24px ${side === 406 ? 27 : 18}px 32px">${panel.draw(side === 406 ? 350 : 328)}</aside></div>`;
  }

  /* ---- One ticket ---- */
  function cells(row, index = 0) {
    const day = value => T.short(value) || '미정', member = T.names(row);
    if (row.type === 'stay') { const nights = M.validDate(row.endDate) ? Math.round((Date.parse(row.endDate) - Date.parse(row.date)) / 86400000) : 0; return [['cal', 'sky', '체크인', `${day(row.date)}`], ['moon', 'yellow', '숙박', nights ? `${nights}박` : '미정'], ['cal', 'pink', '체크아웃', day(row.endDate)]]; }
    if (row.type === 'transport') return [['cal', 'pink', '날짜', day(row.date)], ['clock', 'yellow', '출발', row.time || '미정'], row.seats ? ['user', 'lilac', '좌석', row.seats] : ['flag', 'mint', '도착', row.endTime ? `${row.endTime}${row.arrivalDate > row.date ? ' +1' : ''}` : '미정']];
    return [['cal', 'pink', '날짜', day(row.date)], ['clock', 'yellow', '입장', row.time || '자유'], member[index] && (member.length > 1 || !Number(row.guests)) ? ['user', 'lilac', '이름', member[index].name] : ['ticket', 'lilac', '매수', Number(row.guests) || member.length]];
  }
  function ticket(w, row, ui) {
    const codes = M.ticketCodes(row), members = T.names(row), several = codes.length > 1 || row.type === 'activity' && members.length > 1, index = Math.min(ui.who || 0, Math.max(members.length, codes.length) - 1), code = codes[index] || (codes.length === 1 ? codes[0] : ''), file = fileOf(row), image = /^data:image\//.test(file?.voucherFile || ''), z = Math.min(w - 90, ui.big ? 240 : 212);
    const copy = row.reference ? `<button type="button" class="btn g8 disp num" ${act('copy', { value: row.reference })} style="height:44px;font-size:${row.reference.length > 14 ? 17 : row.reference.length > 9 ? 20 : 24}px;margin-top:6px;max-width:${w - 40}px" aria-label="예약번호 ${esc(row.reference)} 복사"><span class="cut">${esc(row.reference)}</span>${ic('copy', 21, 'yellow')}</button>` : '';
    let center, height;
    if (code) { center = `${T.qr(code, z, ui.redraw)}${copy}`; height = z + 86; }
    else if (image) { center = `<button type="button" class="btn" ${act('file')} aria-label="티켓 그림 크게 보기">${S.img(file.voucherFile, z, z, '', '티켓 그림')}</button>${copy}`; height = z + 86; }
    else { const open = file ? B('티켓 열기', { icon: 'file', k: 'w', ifill: 'mint', at: act('file') }) : canEdit() && row.source === 'manual' ? B('QR, 티켓 추가', { icon: 'qr', k: 'w', at: act('edit', { id: row.id, field: 'ticket' }) }) : ''; center = `${row.reference ? `<span class="f13 w7 c-sub">예약번호</span>${copy}` : ''}${open ? `<div class="mt12">${open}</div>` : ''}${!row.reference && !open ? '<span class="f16 w7 c-sub">예약번호 없음</span>' : ''}`; height = row.reference ? 168 : 116; }
    const plan = plansOf(row)[0], paid = paidOf(row), url = M.safeUrl(row.url), link = (label, icon, fill, at, href, value) => `<${href ? `a href="${esc(href)}" target="_blank" rel="noopener noreferrer"` : 'button type="button"'} class="btn g6 f14 w7 num" ${at || ''} style="height:44px">${ic(icon, 20, fill)}${value || label}</${href ? 'a' : 'button'}>`;
    const links = [plan ? link('일정', 'route', 'pink', act('plan', { id: plan.id })) : canEdit() && row.source !== 'itinerary' ? link('일정에 추가', 'cal', 'pink', act('link')) : '', paid ? link('지출', 'receipt', 'yellow', act('paid', { id: paid.id }), '', esc(formatWon(paid.amount))) : '', url ? link('예매처', 'out', 'sky', '', url) : ''].filter(Boolean);
    const named = members;
    return `${several ? `<div>${T.whoTabs(codes.length > members.length ? codes.map((_, i) => members[i] || { key: `n${i}`, name: `${i + 1}번` }) : named, index)}</div>` : ''}<div class="${several ? 'mt20' : ''}">${T.pass(w, row, { center, height, cells: cells(row, index), links })}</div>${details(w, row, plan)}`;
  }
  function details(w, row, plan) {
    const line = (icon, fill, value, right = '', o = {}) => `<div class="row g10" style="min-height:52px;${o.top ? '' : `border-top:1.5px dashed ${C.edge}`}">${ic(icon, 22, fill)}<span class="grow f15 w7" style="overflow-wrap:anywhere;white-space:pre-wrap;padding:9px 0">${esc(value)}</span>${right}</div>`, out = (href, label) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer" ${label === '지도' ? 'data-map-link' : ''} class="btn no f14 w7 g4 px8" style="height:44px">${label}${ic('out', 17)}</a>`;
    const rows = [], place = row.location, members = T.names(row), time = row.type === 'stay' ? [row.time && `체크인 ${row.time}`, row.endTime && `체크아웃 ${row.endTime}`].filter(Boolean).join(', ') : '';
    if (time) rows.push(['clock', 'yellow', time]);
    if (place) rows.push(['pin', 'pink', place, `${ib('copy', '주소 복사', { i: 19, at: act('copy', { value: place }) })}${out(buildTripPlaceSearchUrl(place), '지도')}`]);
    if (row.type !== 'activity' || !row.guests) rows.push(['users', 'lilac', M.people(row).length ? members.map(member => member.name).join(', ') : row.guests ? `${row.guests}명` : `전원 ${members.length}명`]);
    const service = [row.operator, row.serviceNumber, row.type === 'transport' && row.seats ? `좌석 ${row.seats}` : ''].filter(Boolean).join(', '); if (service) rows.push([T.look(row).icon, 'sky', service]);
    if (row.type === 'activity' && row.endTime) rows.push(['clock', 'pink', `퇴장 ${row.endTime}`]);
    if (row.quotedAmount > 0 && !paidOf(row)) rows.push(['coin', 'yellow', `${row.quotedCurrency || 'KRW'} ${Number(row.quotedAmount).toLocaleString('ko-KR')}`]);
    const ticketUrl = M.safeUrl(row.ticketUrl), file = fileOf(row);
    if (ticketUrl) rows.push(['ticket', 'mint', '티켓 링크', out(ticketUrl, '열기')]);
    if (file) rows.push(['file', 'mint', file.voucherFileName || '첨부 티켓', `<button type="button" class="btn no f14 w7 g4 px8" style="height:44px" ${act('file')}>열기${ic('down2', 17)}</button>`]);
    if (row.note) rows.push(['chat', 'yellow', row.note]);
    if (row.source !== 'manual') rows.push(['link', 'white', row.source === 'entry' ? '지출에서 만든 예약' : '일정에서 만든 예약']);
    return rows.length ? `<div class="mt18 b bg-white px14" style="width:${w}px;border-radius:16px">${rows.map(([icon, fill, value, right], i) => line(icon, fill, value, right, { top: !i })).join('')}</div>` : '';
  }
  const awake = (ui, w) => `<div class="row g10 mt18 px14 b bx bg-white f15 w7" style="width:${w}px;min-height:56px;border-radius:16px">${ic('sun', 25, 'yellow')}<span class="grow">화면 켜짐 유지</span>${ui.canWake ? S.switcher('화면 켜짐 유지', ui.wake, act('wake')) : '<span class="f14 c-sub">미지원</span>'}<span class="row g4 f14 w7" style="padding-left:12px;border-left:1.5px dashed ${C.edge}">${ic('down2', 21, 'mint')}저장됨</span></div>`;
  function panel(ui) {
    const row = find(ui.pick?.id, ui.pick?.occurrence) || first(); if (!row) return null;
    return { tone: 'mint', label: '티켓', draw: w => `<div class="row btw" style="min-height:44px"><h2 class="m0 f20 w8" tabindex="-1" id="walletTicket">티켓</h2>${canEdit() ? ib('edit', '예약 편집', { fill: 'yellow', at: act('edit', { id: row.id }) }) : ''}</div><div class="mt10">${ticket(w, row, ui)}</div>` };
  }
  const page = (w, row, ui) => `<div class="bg-mint" style="min-height:100dvh;padding-bottom:28px"><div class="row btw" style="height:60px;padding:8px 10px">${ib('x', '닫기', { at: act('dismiss') })}<h1 class="m0 row g8 f17 w8" tabindex="-1" id="ticketPageTitle">${ic('ticket', 24, 'white')}티켓</h1>${canEdit() ? ib('edit', '예약 편집', { fill: 'yellow', at: act('edit', { id: row.id }) }) : '<span style="width:44px"></span>'}</div><div style="padding:4px 20px 0">${ticket(w - 40, row, { ...ui, big: true })}${awake(ui, w - 40)}</div></div>`;
  window.TripLog.register('features.travelCompanion.wallet', { phone, wide, panel, page, ticket, find, plansOf, paidOf, fileOf, first, keyOf, FILTERS });
})();
