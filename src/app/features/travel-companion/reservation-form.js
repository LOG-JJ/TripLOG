(() => {
  'use strict';
  // Writing a booking. The same form sits in a sheet on a phone and beside the
  // wallet on a wide screen; only the host differs.
  const S = window.TripLog.ui.sketch, T = window.TripLog.features.travelCompanion.pieces, M = window.TripLog.features.travelCompanion.model, W = window.TripLog.features.travelCompanion.wallet;
  const { C, ic, esc, act, B, ib, bd, hard, big, lab } = S, pick = window.TripLog.ui.pick, toast = value => window.TripLog.ui.toast.show(value);
  const TEXT = ['type', 'transportKind', 'title', 'date', 'endDate', 'time', 'endTime', 'arrivalDate', 'from', 'to', 'reference', 'location', 'url', 'ticketUrl', 'note', 'guests', 'seats', 'operator', 'serviceNumber', 'returnDate', 'returnTime', 'returnEndTime', 'returnNumber'];
  const AIR = { ICN: '인천', GMP: '김포', PUS: '김해', CJU: '제주', TAE: '대구', CJJ: '청주', NRT: '나리타', HND: '하네다', KIX: '간사이', ITM: '이타미', NGO: '나고야', FUK: '후쿠오카', CTS: '신치토세', OKA: '오키나와', KOJ: '가고시마', TPE: '타이베이', TSA: '쑹산', KHH: '가오슝', HKG: '홍콩', MFM: '마카오', PEK: '베이징', PKX: '베이징', PVG: '상하이', SHA: '훙차오', SIN: '싱가포르', BKK: '방콕', DMK: '방콕', HKT: '푸껫', CNX: '치앙마이', DAD: '다낭', SGN: '호찌민', HAN: '하노이', CXR: '나트랑', PQC: '푸꾸옥', MNL: '마닐라', CEB: '세부', KUL: '쿠알라룸푸르', DPS: '발리', GUM: '괌', SPN: '사이판', HNL: '호놀룰루', LAX: '로스앤젤레스', SFO: '샌프란시스코', JFK: '뉴욕', EWR: '뉴어크', LHR: '런던', CDG: '파리', FCO: '로마', MXP: '밀라노', BCN: '바르셀로나', MAD: '마드리드', FRA: '프랑크푸르트', MUC: '뮌헨', VIE: '빈', PRG: '프라하', ZRH: '취리히', AMS: '암스테르담', IST: '이스탄불', DXB: '두바이', SYD: '시드니', MEL: '멜버른' };
  const CODES = ['KRW', 'JPY', 'USD', 'EUR', 'CNY', 'TWD', 'HKD', 'SGD', 'THB', 'VND', 'GBP', 'AUD'], FILES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf'];
  const signature = row => JSON.stringify(Object.fromEntries(Object.entries(row || {}).filter(([key]) => key !== '_syncPosition').sort(([a], [b]) => a.localeCompare(b))));
  const account = () => window.TripLog.sync.controller.getAccount()?.id || 'device';
  const own = () => normalizeTravelCompanion(state.travelCompanion, state.itineraryItems).reservations;
  let f = null, sheet = null, host = null, codes = null, paste = null, saving = false, lost = null;

  /* ---- Starting ---- */
  function payment(row) {
    const linked = (state.entries || []).find(entry => entry.id === row?.linkedExpenseId), record = window.TripLogSyncRepository.cached(state.id), code = row?.quotedCurrency || linked?.currency || (state.travelMode === 'overseas' ? state.currencyCode : 'KRW') || 'KRW';
    const p = { hidden: Boolean(record?.role && record.role !== 'owner' && state.collaboration?.privacy?.shareExpenses === false), linkedId: linked?.id || '', chosen: '', on: Boolean(linked), code, amount: String(row?.quotedAmount || (linked ? linked.mode === 'overseas' ? linked.foreignAmount : linked.amount : '') || ''), date: linked?.paymentDate || M.dateInZone(M.defaultZone(state) || undefined), method: linked?.paymentMethod || 'card', payer: linked?.payerKey || getSettlementMembers()[window.TripLog.features.home.tripSummary.mine(state)]?.key || 'leader', category: linked?.category || '', newId: createId(), signature: signature(linked) };
    return Object.assign(p, linked?.exchangeRate && linked.currency === code ? { rate: String(linked.exchangeRate), base: linked.exchangeBase || 1 } : rateOf(code), { from: '' });
  }
  const rateOf = code => ({ rate: code === 'KRW' ? '' : String(code === state.currencyCode && state.exchangeRate || getDefaultExchangeRateForCurrency(code) || ''), base: ['JPY', 'VND'].includes(code) ? getCurrencyMeta(code).rateBase || 1 : 1 });
  const stampOf = p => JSON.stringify([p.on, p.code, Number(String(p.amount).replaceAll(',', '')), p.date, p.method, p.payer, p.category, p.rate, p.chosen]);
  function begin(row, values = {}) {
    const source = row && own().find(item => item.id === (row.sourceId || row.id)) || null, dates = M.days(state);
    f = { tripId: state.id, account: account(), id: source?.id || createId(), existing: Boolean(source), signature: JSON.stringify(source), itineraryId: '', error: '', more: false, touched: false, d: Object.fromEntries(TEXT.map(key => [key, source?.[key] ?? ''])), people: M.people(source), codes: M.ticketCodes(source), file: null, fileName: '', dropFile: false, stay: '' };
    if (!source) Object.assign(f.d, { type: 'transport', transportKind: 'flight', date: values.date || M.defaultItineraryDate(state) || M.dateInZone(M.defaultZone(state) || undefined) }, values);
    if (!source && f.d.type === 'stay' && !f.d.endDate) f.d.endDate = dates.at(-1) > f.d.date ? dates.at(-1) : pick.shift(f.d.date, 1);
    if (!source && f.d.type !== 'transport') f.d.transportKind = '';
    f.round = Boolean(f.d.returnDate); f.auto = !f.d.title || f.d.title === `${f.d.from} → ${f.d.to}`;
    const file = source && W.fileOf({ id: `manual:${source.id}`, source: 'manual', type: source.type, date: source.date }); if (file) { f.file = file.voucherFile; f.fileName = file.voucherFileName || '티켓'; f.fileItem = file.id; }
    f.pay = payment(source); f.before = stampOf(f.pay);
  }
  const kind = () => T.kindOf(f.d) === 'ride' ? 'train' : T.kindOf(f.d);
  const touch = () => { f.touched = true; f.error = ''; };
  const redraw = () => host?.draw();
  // Bookings made from a stop begin with what the stop already says.
  function fromPlan(type, id) {
    const item = id && findItineraryItem(id); if (!item) return {};
    const ride = type === 'transport' ? M.transportFromItinerary?.(item) || {} : {};
    return { type, date: item.date, time: item.time || '', endTime: item.endTime || '', title: item.place || '', location: item.location || '', note: item.memo || '', reference: item.voucherCode || '', ...(type === 'transport' ? { transportKind: item.transportReservation?.kind || ride.transportKind || '', from: item.transportReservation?.from || '', to: item.transportReservation?.to || '', arrivalDate: item.transportReservation?.arrivalDate || '' } : {}), ...(type === 'stay' ? { endDate: pick.shift(item.date, 1), endTime: '' } : {}) };
  }

  /* ---- Pieces ---- */
  const box = (label, value, icon, tone, at, o = {}) => `<button type="button" class="btn bg-white b" ${at} style="flex:1 1 0;min-width:0;height:66px;border-radius:15px;padding:0 13px;box-shadow:0 2.5px 0 ${C.ink}" aria-label="${label} ${esc(value || '미정')}"><span class="grow"><span class="f13 w7 c-sub lh18" style="display:block">${label}</span>${value ? big(value, o.z || 20) : '<span class="f16 w7 c-sub" style="line-height:26px">미정</span>'}</span>${ic(icon, 22, tone)}</button>`;
  const typed = (label, name, icon, tone, o = {}) => `<label class="row g8 bg-white b" style="flex:1 1 0;min-width:0;height:66px;border-radius:15px;padding:0 13px;box-shadow:0 2.5px 0 ${C.ink}"><span class="grow"><span class="f13 w7 c-sub lh18" style="display:block">${label}</span>${S.input({ value: f.d[name], id: `reservation-${name}`, at: `data-in="field" data-name="${name}" style="font-weight:700;height:28px"`, max: o.max || 300, mode: o.mode, type: o.type, fs: 18, label, ph: o.ph })}</span>${icon ? ic(icon, 22, tone) : ''}</label>`;
  const day = value => T.short(value);
  const kinds = () => `<div class="row btw" role="radiogroup" aria-label="예약 종류">${T.KIND.map(([id, label, icon, tone]) => { const on = id === kind(); return `<button type="button" class="btn col g4" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}" ${act('kind', { value: id })} style="width:62px;align-items:center"><span class="row ctr" style="width:54px;height:54px;border-radius:50%;background:${on ? C[tone] : C[`${tone}L`]};${on ? `border:2.5px solid ${C.ink};box-shadow:0 2.5px 0 ${C.ink}` : ''}">${ic(icon, 27, on ? 'white' : null)}</span><span class="f14 lh20 ${on ? 'w8' : 'w6 c-sub'}">${label}</span></button>`; }).join('')}</div>`;
  const pasteBar = w => `<button type="button" class="btn g12 bg-yellowL b" ${act('paste')} style="width:${w}px;height:64px;border-radius:16px;padding:0 12px 0 14px;justify-content:flex-start">${window.TripLog.ui.objects.obj('mail', 42)}<span class="grow f16 w8">예약 메일로 채우기</span><span class="row g6 bg-white b f14 w7 no" style="height:38px;border-radius:19px;padding:0 13px 0 10px">${ic('copy', 18, 'yellow')}붙여넣기</span></button>`;
  const crew = () => { const all = getSettlementMembers(), on = member => !f.people.length || f.people.includes(member.key); return `<div class="row g8 wrap">${all.map(member => `<button type="button" class="btn grow g6 bg-white f15 w7 rel" ${act('person', { key: member.key })} style="height:52px;min-width:96px;padding:0 12px;border-radius:26px;border:1.5px solid ${on(member) ? C.ink : C.edge};${on(member) ? '' : 'color:' + C.sub}" aria-pressed="${on(member)}">${T.faceOf(member.key, 32)}<span class="cut">${esc(member.name)}</span>${on(member) ? `<span class="abs row ctr bg-yellow b" style="right:2px;top:-7px;width:21px;height:21px;border-radius:50%">${ic('check', 13)}</span>` : ''}</button>`).join('')}</div>`; };
  function fileRow(w) {
    if (f.file && !f.dropFile) return `<div class="row g8 bg-mintL b px12" style="width:${w}px;height:56px;border-radius:15px">${ic('file', 23, 'white')}<button type="button" class="btn grow f15 w7" style="height:44px;justify-content:flex-start" ${act('open-file')}><span class="cut">${esc(f.fileName)}</span></button>${ib('trash', '첨부 삭제', { stroke: C.red, at: act('drop-file') })}</div>`;
    return `<label class="btn rel g10 f15 w7" style="width:${w}px;height:56px;border-radius:15px;border:2px dashed ${C.edge};cursor:pointer">${ic('up2', 23, 'sky')}티켓 PDF, 사진<input type="file" accept="image/*,application/pdf" data-in="file" id="reservationFile" aria-label="티켓 PDF, 사진" style="position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer"></label>`;
  }
  const krw = p => { const amount = Number(String(p.amount).replaceAll(',', '')); return p.code === 'KRW' ? Math.round(amount) : Math.round(amount * Number(p.rate) / Number(p.base || 1)); };
  const comma = value => { const [whole, rest] = String(value ?? '').replaceAll(',', '').split('.'); return whole.replace(/\B(?=(\d{3})+$)/g, ',') + (rest === undefined ? '' : `.${rest}`); };
  function cost() {
    const p = f.pay; if (p.hidden) return '';
    const meta = CODES.includes(p.code) ? { KRW: '₩', JPY: '¥', USD: '$', EUR: '€', CNY: '¥', TWD: 'NT$', HKD: 'HK$', SGD: 'S$', THB: '฿', VND: '₫', GBP: '£', AUD: 'A$' }[p.code] : p.code, won = krw(p), chosen = p.chosen && findEntry(p.chosen);
    const rate = p.code !== 'KRW' && (p.on || Number(p.amount)) ? `<div class="row g8 mt8 bg-wash px12 f14 w7" style="min-height:48px;border-radius:14px">${ic('swap', 20, 'sky')}<span class="nw">${p.base > 1 ? `${p.base} ` : '1 '}${esc(p.code)} =</span><span style="width:78px">${S.input({ value: p.rate, id: 'reservationRate', at: 'data-in="pay" data-name="rate" style="font-weight:700;height:40px"', mode: 'decimal', max: 14, label: '환율' })}</span><span class="c-sub">원</span><span class="grow tr">${won > 0 ? big(formatWon(won), 17) : ''}</span></div>` : '';
    const extra = !p.on ? '' : chosen ? `<div class="row g10 mt8 bg-yellowL px12" style="min-height:52px;border-radius:14px">${ic('link', 20, 'white')}<span class="grow f15 w7 cut">${esc(chosen.description)}</span>${big(formatWon(chosen.amount), 16)}${ib('x', '연결 해제', { i: 17, s: 40, at: act('unchoose') })}</div>` : `<div class="row g8 mt8">${`<button type="button" class="btn g6 bg-wash f14 w7 grow" ${act('pay-date')} style="height:46px;border-radius:14px;padding:0 12px" aria-label="결제일 ${esc(day(p.date))}">${ic('cal', 19, 'pink')}${big(day(p.date), 17)}</button>`}<button type="button" class="btn g6 bg-wash f14 w7 grow" ${act('method')} style="height:46px;border-radius:14px;padding:0 12px" aria-label="결제 수단 ${p.method === 'cash' ? '현금' : '카드'}">${ic(p.method === 'cash' ? 'coin' : 'card', 19, 'mint')}${p.method === 'cash' ? '현금' : '카드'}</button>${p.linkedId ? '' : `<button type="button" class="btn g6 bg-wash f14 w7 grow nw" ${act('choose')} style="height:46px;border-radius:14px;padding:0 12px">${ic('link', 19, 'white')}기존 지출</button>`}</div>`;
    return `${lab('비용')}<div class="row g8 b bg-white" style="min-height:66px;border-radius:15px;padding:0 11px 0 6px"><button type="button" class="btn disp no" ${act('code')} style="min-width:44px;height:48px;border-radius:12px;background:${C.yellowL};font-size:19px;padding:0 9px" aria-label="통화 ${esc(p.code)}">${esc(meta)}</button><span class="grow">${S.input({ value: comma(p.amount), id: 'reservationAmount', at: `data-in="pay" data-name="amount" style="font-family:var(--sk-disp);font-size:21px;height:48px"`, mode: 'decimal', max: 16, label: '예약 금액', ph: '0', off: Boolean(chosen) })}</span>${chosen ? '' : `<button type="button" class="btn no" ${act('payer')} style="width:44px;height:44px" aria-label="결제한 사람 ${esc(getSettlementMembers().find(row => row.key === p.payer)?.name || '')}">${T.faceOf(p.payer, 30)}</button>`}<span class="row g8 f14 w7 no" style="padding-left:10px;border-left:1.5px dashed ${C.edge}">지출${S.switcher('지출에 기록', p.on, act('spend'))}</span></div>${rate}${extra}`;
  }
  function ride(w) {
    const d = f.d, p = 96, h = f.round ? 250 : 173, fly = kind() === 'flight', icon = T.look(d).icon, tone = T.look(d).tone, side = w < 310 ? 104 : 122;
    const end = (name, label, place) => { const value = d[name], z = value.length <= 3 ? 34 : value.length <= 5 ? 26 : 18; return `<label class="abs" style="display:block;${place}:16px;top:13px;width:${side}px;text-align:${place}"><input class="sk-input disp" id="reservation-${name}" data-in="field" data-name="${name}" value="${esc(value)}" maxlength="60" placeholder="${fly ? (name === 'from' ? 'ICN' : 'NRT') : (name === 'from' ? '출발' : '도착')}" aria-label="${label}" autocomplete="off" autocapitalize="${fly ? 'characters' : 'off'}" style="display:block;width:100%;height:44px;padding:0;font-size:${z}px;text-align:${place}"><span class="f14 w7 lh20" style="display:block">${esc(fly && AIR[value.trim().toUpperCase()] || label)}</span></label>`; };
    const legs = [['가는 편', 'date', 'time', 'serviceNumber'], ['오는 편', 'returnDate', 'returnTime', 'returnNumber']].slice(0, f.round ? 2 : 1), pillAt = w < 300 ? 82 : w < 330 ? 92 : 104;
    const ticket = `<div class="rel" style="width:${w}px;height:${h + 4}px">${T.vt(w, h, p, { p, top: C[tone] || C.sky })}${end('from', '출발', 'left')}${end('to', '도착', 'right')}<svg class="tk-svg abs" style="left:${w / 2 - 36}px;top:32px" width="72" height="34" viewBox="0 0 72 34" fill="none" stroke="${C.ink}" stroke-width="1.5" aria-hidden="true"><path d="M4 26Q36-10 68 26" stroke-dasharray="4 5" stroke-linecap="round"/></svg><button type="button" class="btn abs bg-white b" ${act('swap')} style="left:${w / 2 - 22}px;top:20px;width:44px;height:44px;border-radius:50%;box-shadow:0 2.5px 0 ${C.ink}" aria-label="출발과 도착 바꾸기">${ic('swap', 23)}</button>
${legs.map(([label, date, time, number], k) => `<div class="abs row btw" style="left:0;top:${p + 77 * k}px;width:${w}px;height:77px;padding:0 14px 0 18px;gap:6px;${k ? `border-top:1.5px dashed ${C.edge}` : ''}"><button type="button" class="btn col" ${act('date', { name: date })} style="min-width:66px;align-items:flex-start;height:60px;justify-content:center" aria-label="${label} 날짜 ${esc(day(d[date]) || '미정')}"><span class="f13 w7 c-sub lh18">${f.round ? label : '출발일'}</span>${d[date] ? big(day(d[date]), 24) : '<span class="f16 w7 c-sub">날짜</span>'}</button><button type="button" class="btn g6 no" ${act('time', { name: time })} style="width:${pillAt}px;height:44px;border-radius:22px;background:${C.wash}" aria-label="${label} 출발 시각 ${esc(d[time] || '미정')}">${ic('clock', 20, 'yellow')}${d[time] ? big(d[time], 19) : '<span class="f15 w7 c-sub">시각</span>'}</button><label class="row g6 no" style="width:${pillAt + 6}px;height:44px;border-radius:22px;background:${C.wash};padding:0 10px">${ic(icon, 20, tone)}<input class="sk-input f15 w8 num" data-in="field" data-name="${number}" id="reservation-${number}" value="${esc(d[number])}" placeholder="${fly ? '편명' : '번호'}" aria-label="${label} ${fly ? '편명' : '번호'}" maxlength="60" autocomplete="off" style="width:100%;min-width:0"></label></div>`).join('')}</div>`;
    const sorts = fly ? '' : `<div class="row g6 mb12 wrap" role="group" aria-label="교통수단">${[['train', '기차', 'train'], ...T.RIDES].map(([id, label, name]) => `<button type="button" class="btn g4 f14 w7 ${d.transportKind === id ? 'bg-yellow b' : 'bg-wash'}" ${act('ride', { value: id })} aria-pressed="${d.transportKind === id}" style="height:40px;border-radius:20px;padding:0 12px 0 9px">${ic(name, 18, 'white')}${label}</button>`).join('')}</div>`;
    return `${sorts}${S.seg([['편도', act('round', { value: '' })], ['왕복', act('round', { value: '1' })]], f.round ? 1 : 0, { label: '여정' })}<div class="mt14">${ticket}</div>${f.round && d.returnDate && d.returnDate < d.date ? `<p class="m0 mt8 f14 w7 c-red">오는 날이 가는 날보다 빠름</p>` : ''}<div class="mt10 row">${typed('예약번호', 'reference', 'copy', 'yellow')}</div>${lab('탑승')}${crew()}${cost()}<div class="mt10">${fileRow(w)}</div>`;
  }
  function place(w, fallback) {
    const own = T.look({ ...f.d, title: f.d.title || fallback });
    return `<div class="row str b hid bg-white" style="width:${w}px;min-height:96px;border-radius:18px;${hard}"><span class="no row ctr bg-${own.tone === 'gray' ? 'wash' : own.tone}" style="width:${w < 330 ? 92 : 122}px;border-right:${bd}">${S.picture(own.art, w < 330 ? 82 : 106)}</span><span class="grow col px14" style="justify-content:center;gap:2px"><input class="sk-input f18 w8" id="reservation-title" data-in="field" data-name="title" value="${esc(f.d.title)}" maxlength="200" placeholder="${fallback}" aria-label="예약 이름" autocomplete="off" style="width:100%;height:34px"><span class="row g4 f14 c-sub">${ic('pin', 17, 'pink')}<input class="sk-input f14 w6" id="reservation-location" data-in="field" data-name="location" value="${esc(f.d.location)}" maxlength="600" placeholder="주소, 장소" aria-label="주소, 장소" autocomplete="off" style="width:100%;height:32px;color:inherit"></span></span><button type="button" class="btn no" style="width:46px" ${act('find')} aria-label="장소 검색">${ic('search', 22, 'yellow')}</button></div>`;
  }
  function stay(w) {
    const d = f.d, nights = M.validDate(d.date) && M.validDate(d.endDate) ? Math.round((Date.parse(d.endDate) - Date.parse(d.date)) / 86400000) : 0;
    return `${place(w, '숙소 이름')}<div class="row g8 mt14">${box('체크인', day(d.date), 'cal', 'sky', act('date', { name: 'date' }), { z: 23 })}<span class="col no" style="width:40px;gap:1px;align-items:center">${ic('moon', 22, 'yellow')}${big(nights > 0 ? String(nights) : '–', 17)}</span>${box('체크아웃', day(d.endDate), 'cal', 'pink', act('date', { name: 'endDate' }), { z: 23 })}</div><div class="row g8 mt10">${box('체크인 시각', d.time, 'clock', 'yellow', act('time', { name: 'time' }))}${box('체크아웃 시각', d.endTime, 'clock', 'yellow', act('time', { name: 'endTime' }))}</div><div class="mt10 row">${typed('예약번호', 'reference', 'copy', 'yellow')}</div>${lab('숙박')}${crew()}${cost()}<div class="mt10">${fileRow(w)}</div>`;
  }
  function spot(w) {
    const d = f.d, n = Number(d.guests) || getSettlementMembers().length;
    const step = `<div class="b bg-white" style="flex:1 1 0;min-width:0;height:66px;border-radius:15px;padding:7px 8px 0 13px;box-shadow:0 2.5px 0 ${C.ink}"><span class="f13 w7 c-sub lh18" style="display:block">매수</span><span class="row btw"><span class="row g6">${ic('ticket', 20, 'mint')}${big(String(n), 20)}</span><span class="row g4">${S.pm('매수 줄이기', 'minus', act('count', { value: -1 }), 32, n <= 1)}${S.pm('매수 늘리기', 'plus', act('count', { value: 1 }), 32, n >= 99)}</span></span></div>`;
    return `${place(w, kind() === 'other' ? '예약 이름' : '장소 이름')}<div class="row g8 mt14">${box('날짜', day(d.date), 'cal', 'pink', act('date', { name: 'date' }), { z: 23 })}${step}</div><div class="row g8 mt10">${box('입장', d.time, 'clock', 'yellow', act('time', { name: 'time' }), { z: 23 })}${box('퇴장', d.endTime, 'clock', 'pink', act('time', { name: 'endTime' }), { z: 23 })}</div><div class="mt10 row">${typed('예약번호', 'reference', 'copy', 'yellow')}</div>${lab('입장')}${crew()}${cost()}<div class="row g10 b mt10 bg-mintL" style="height:56px;border-radius:15px;padding:0 6px 0 13px">${ic('qr', 24)}<span class="grow f15 w8">QR ${f.codes.length ? `${f.codes.length}장` : '없음'}</span>${f.codes.length ? `<button type="button" class="btn f14 w7 px12" ${act('codes')} style="height:44px">보기</button>` : ''}${ib('plus', 'QR 추가', { cls: 'bg-white b', s: 42, at: act('codes') })}</div><div class="mt10">${fileRow(w)}</div>`;
  }
  // Everything rarely needed folds away.
  function extras() {
    const d = f.d, transport = d.type === 'transport', filled = [transport && d.endTime, transport && d.arrivalDate, transport && d.seats, transport && d.operator, d.url, d.ticketUrl, d.note, transport && !f.auto && d.title].filter(Boolean).length;
    const plans = f.existing ? [] : M.dayItems(state, d.date).filter(item => !item.linkedReservationId), linked = f.itineraryId && findItineraryItem(f.itineraryId);
    const head = `<button type="button" class="btn w100 g8 f15 w8" ${act('more')} aria-expanded="${f.more}" style="height:52px;justify-content:flex-start;margin-top:8px">${ic('dots', 22, 'gray')}<span>자세히</span>${filled ? `<span class="disp" style="font-size:16px">${filled}</span>` : ''}<span class="grow"></span>${ic(f.more ? 'up' : 'down', 17)}</button>`;
    if (!f.more) return head;
    return `${head}<div class="col g10">${transport ? `<div class="row g8">${box('도착 시각', d.endTime, 'clock', 'yellow', act('time', { name: 'endTime' }))}${box('도착일', day(d.arrivalDate) || day(d.date), 'cal', 'pink', act('date', { name: 'arrivalDate' }))}</div>${f.round ? `<div class="row g8">${box('오는 편 도착', d.returnEndTime, 'clock', 'yellow', act('time', { name: 'returnEndTime' }))}</div>` : ''}<div class="row g8">${typed('좌석', 'seats', 'user', 'lilac', { max: 200 })}${typed(kind() === 'flight' ? '항공사' : '운영사', 'operator', T.look(d).icon, 'sky', { max: 200 })}</div><div class="row">${typed('이름', 'title', 'edit', 'yellow', { ph: d.from && d.to ? `${d.from} → ${d.to}` : '예약 이름', max: 200 })}</div>` : ''}${!f.existing && d.type !== 'stay' && plans.length ? `<button type="button" class="btn w100 g10 bg-white b" ${act('plan')} style="height:58px;border-radius:15px;padding:0 13px">${ic('route', 22, 'pink')}<span class="grow f15 w7 cut">${linked ? esc(linked.place) : '기존 일정에 연결'}</span>${ic('right', 16)}</button>` : ''}<div class="row">${typed('예매처 링크', 'url', 'out', 'sky', { max: 2000, mode: 'url', ph: 'https://' })}</div><div class="row">${typed('티켓 링크', 'ticketUrl', 'ticket', 'mint', { max: 2000, mode: 'url', ph: 'https://' })}</div>${S.note({ value: d.note, id: 'reservation-note', at: 'data-in="field" data-name="note"', max: 3000 })}</div>`;
  }
  function draw(w) {
    if (!f) return '';
    const body = kind() === 'stay' ? stay(w) : f.d.type === 'transport' ? ride(w) : spot(w);
    return `${f.existing ? '' : `${pasteBar(w)}<div class="mt18"></div>`}${kinds()}<div class="mt18">${body}</div>${extras()}${f.error ? `<p class="m0 mt12 row g6 f15 w7 c-red" role="alert" id="reservationError">${ic('alert', 20, 'yellow')}<span class="grow">${esc(f.error)}</span></p>` : ''}<div class="row g10 mt20">${f.existing ? ib('trash', '예약 삭제', { cls: 'bg-white b', s: 52, stroke: C.red, at: act('delete') }) : ''}${B(saving ? '저장 중' : '저장', { cls: 'grow', at: act('save'), off: saving })}</div>`;
  }

  /* ---- Saving ---- */
  function paid(title) {
    const p = f.pay, amount = Number(String(p.amount).replaceAll(',', '').trim() || 0), result = { quotedAmount: amount, quotedCurrency: p.code };
    if (p.hidden) return {};
    if (!Number.isFinite(amount) || amount < 0) throw new Error('예약 금액 확인');
    if (!p.on) return { ...result, payment: { mode: p.linkedId ? 'unlink' : 'none' } };
    if (p.linkedId && signature(findEntry(p.linkedId)) !== p.signature) throw new Error('연결된 지출이 변경됨. 다시 열기');
    if (p.chosen) { if (!findEntry(p.chosen)) throw new Error('연결할 지출 없음'); return { ...result, payment: { mode: 'link', expenseId: p.chosen } }; }
    if (p.linkedId && stampOf(p) === f.before) return { ...result, payment: { mode: 'none' } };
    if (!(amount > 0)) throw new Error('지출 금액 입력');
    if (!M.validDate(p.date)) throw new Error('결제일 선택');
    const overseas = p.code !== 'KRW', rate = Number(String(p.rate).replaceAll(',', '')), base = Number(p.base) || 1, previous = p.linkedId ? findEntry(p.linkedId) : null;
    if (overseas && !(rate > 0)) throw new Error('환율 입력');
    return { ...result, payment: { mode: previous ? 'update' : 'create', expenseId: previous?.id || p.newId, entry: { date: state.startDate && p.date < state.startDate ? '__pretrip__' : p.date, paymentDate: p.date, category: p.category || { transport: '교통', stay: '숙소', activity: '관광' }[f.d.type] || '기타', description: previous?.description || title, amount: overseas ? Math.round(amount * rate / base) : Math.round(amount), mode: overseas ? 'overseas' : 'domestic', currency: overseas ? p.code : '', foreignAmount: overseas ? amount : 0, exchangeRate: overseas ? rate : 0, exchangeBase: overseas ? base : 1, paymentMethod: p.method, payerKey: p.payer || 'leader', note: previous?.note || '' } } };
  }
  async function save() {
    if (saving || !f) return; const now = f; saving = true; now.error = ''; redraw();
    try {
      if (now.tripId !== state.id || now.account !== account()) throw new Error('여행이 변경됨. 다시 열기');
      if (JSON.stringify(own().find(row => row.id === now.id) || null) !== now.signature) throw new Error('다른 곳에서 수정됨. 다시 열기');
      const data = Object.fromEntries(TEXT.map(key => [key, String(now.d[key] ?? '').trim()])), transport = data.type === 'transport';
      if (transport) { if (kind() === 'flight') for (const key of ['from', 'to']) if (/^[a-z]{3}$/i.test(data[key])) data[key] = data[key].toUpperCase(); if (now.auto || !data.title) data.title = data.from && data.to ? `${data.from} → ${data.to}` : data.title || [T.KIND.find(row => row[0] === kind())?.[1], data.serviceNumber].filter(Boolean).join(' '); if (!data.time) data.endTime = ''; if (data.arrivalDate === data.date) data.arrivalDate = ''; }
      if (!transport) Object.assign(data, { arrivalDate: '', transportKind: '', from: '', to: '', operator: '', serviceNumber: '', seats: '' });
      if (!transport || !now.round) Object.assign(data, { returnDate: '', returnTime: '', returnEndTime: '', returnNumber: '' });
      else if (!data.returnDate) throw new Error('오는 날 선택');
      if (data.type !== 'stay') data.endDate = '';
      if (!data.title) throw new Error(data.type === 'stay' ? '숙소 이름 입력' : '예약 이름 입력');
      if (!transport && data.type !== 'stay' && data.endTime && (!data.time || data.endTime <= data.time)) throw new Error('퇴장 시각이 입장보다 빠름');
      data.people = now.people.join(','); data.ticketCodes = now.codes.join('\n');
      if (now.itineraryId && findItineraryItem(now.itineraryId)?.date === data.date) data.linkedItineraryId = now.itineraryId;
      Object.assign(data, paid(data.title));
      let next = window.TripLog.domain.commands.mutate(state, 'reservation', now.existing ? 'update' : 'add', { id: now.id, data });
      const linked = () => next.itineraryItems.filter(item => item.linkedReservationId === `manual:${now.id}`);
      if (now.newFile || now.dropFile) {
        if (now.newFile && !linked().length) { if (!M.days(state).includes(data.date)) throw new Error('여행 기간 밖 예약은 파일 첨부 불가'); next = window.TripLog.domain.commands.mutate(next, 'reservation', 'link', { id: now.id }); }
        const target = linked().find(item => item.id === now.fileItem) || linked()[0];
        if (target) next.itineraryItems = next.itineraryItems.map(item => item.id === target.id ? { ...item, voucherFile: now.newFile ? now.file : null, voucherFileName: now.newFile ? now.fileName : null } : item);
      }
      await window.TripLog.features.travelCompanion.workspace.commit({ travelCompanion: next.travelCompanion, itineraryItems: next.itineraryItems, entries: next.entries }, { title: '예약 저장', note: data.title, icon: T.look(data).icon, tone: 'mint' });
      if (f !== now) return;
      now.touched = false; const done = now.id; close();
      window.TripLog.features.travelCompanion.workspace.saved(`manual:${done}`);
    } catch (error) { if (f === now) { now.error = error.message || '저장 실패'; } else toast({ title: '저장 실패', note: error.message, icon: 'alert', tone: 'yellow' }); }
    finally { saving = false; redraw(); if (f?.error) (sheet?.isOpen() ? sheet.dialog : document).querySelector('#reservationError')?.scrollIntoView({ block: 'nearest' }); }
  }
  async function remove() {
    const now = f, row = own().find(item => item.id === now.id), before = JSON.stringify(row); if (!row) { close(); return; }
    if (!await window.TripLog.ui.confirmation.ask({ kind: 'reservation', subject: row.title || '예약' }) || now.tripId !== state.id) return;
    try {
      if (JSON.stringify(own().find(item => item.id === row.id)) !== before) throw new Error('예약이 변경됨. 다시 확인');
      const next = window.TripLog.domain.commands.mutate(state, 'reservation', 'remove', { id: row.id });
      if (f === now) { now.touched = false; close(); }
      await window.TripLog.features.travelCompanion.workspace.commit({ travelCompanion: next.travelCompanion, itineraryItems: next.itineraryItems }, { title: '예약 삭제', note: row.title, icon: 'trash', tone: 'pink' });
      window.TripLog.features.travelCompanion.workspace.saved('');
    } catch (error) { toast({ title: '삭제 실패', note: error.message, icon: 'alert', tone: 'yellow' }); }
  }

  /* ---- Codes and files ---- */
  const readFile = file => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('파일 읽기 실패')); reader.readAsDataURL(file); });
  async function attach(file) {
    const now = f; if (!file) return;
    if (!FILES.includes(file.type)) { toast({ title: '사진 · PDF만 첨부', icon: 'alert', tone: 'yellow' }); return; }
    if (file.size > 1.5 * 1024 * 1024) { toast({ title: '1.5MB까지 첨부', icon: 'alert', tone: 'yellow' }); return; }
    try { const value = await readFile(file); if (f !== now) return; Object.assign(now, { file: value, fileName: file.name, newFile: true, dropFile: false }); touch(); redraw(); } catch (error) { toast({ title: error.message, icon: 'alert', tone: 'yellow' }); }
  }
  async function scan(file) {
    const now = f; if (!file) return;
    if ('BarcodeDetector' in window) {
      try { const image = await createImageBitmap(file), found = await new window.BarcodeDetector().detect(image); image.close?.(); const fresh = found.map(row => row.rawValue).filter(value => value && !/\n/.test(value) && !now.codes.includes(value)); if (f !== now) return; if (fresh.length) { now.codes.push(...fresh); touch(); codes.draw(); redraw(); return; } }
      catch (_) { /* Reading is a convenience; the photo itself still works at the gate. */ }
    }
    await attach(file); if (now.newFile) { toast({ title: 'QR 읽기 불가', note: '사진 그대로 티켓에 표시', icon: 'photo', tone: 'yellow' }); codes.close(); }
  }
  function openCodes(from) {
    let line = '';
    codes = S.screen({ id: 'reservationCodes', width: 420, title: 'QR', onClose: () => { redraw(); },
      draw: ({ w }) => !f ? '' : `<div class="col g10">${f.codes.map((value, i) => `<div class="row g12 b bg-white" style="border-radius:15px;padding:10px 6px 10px 12px">${T.qr(value, 64, () => codes?.draw())}<span class="grow f14 w7 num" style="overflow-wrap:anywhere;max-height:60px;overflow:hidden">${esc(value)}</span>${ib('trash', `${i + 1}번 QR 삭제`, { stroke: C.red, at: act('drop', { n: i }) })}</div>`).join('') || '<p class="m0 tc f15 c-sub" style="padding:8px 0">QR 없음</p>'}</div><label class="btn rel g10 f15 w7 mt12" style="width:${w}px;height:56px;border-radius:15px;border:2px dashed ${C.ink};cursor:pointer">${ic('camera', 23, 'sky')}QR 사진<input type="file" accept="image/*" data-in="scan" id="reservationScan" aria-label="QR 사진" style="position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer"></label><div class="row g8 mt10"><label class="row grow g8 bg-white b px12" style="height:54px;border-radius:15px">${ic('qr', 22)}${S.input({ id: 'reservationCode', at: 'data-in="code" data-enter="add"', value: line, ph: '코드 직접 입력', label: '코드', max: 1000 })}</label>${B('추가', { h: 54, at: act('add') })}</div>`,
      acts: { drop: target => { f.codes.splice(Number(target.dataset.n), 1); touch(); codes.draw(); }, add: () => { const value = line.trim(); if (!value) return; if (!f.codes.includes(value)) f.codes.push(value); line = ''; touch(); codes.draw(); codes.find('#reservationCode').value = ''; } }, inputs: { code: target => { line = target.value; }, scan: target => { const file = target.files?.[0]; target.value = ''; scan(file); } } });
    document.getElementById('reservationCodes')?.remove(); codes.open({ returnFocus: from });
  }

  /* ---- A pasted mail ---- */
  function fill(text) {
    const found = window.TripLog.features.travelCompanion.reservationText.parse(text, { near: state.startDate || f.d.date }), { quotedAmount, quotedCurrency, ...rest } = found, useful = ['date', 'reference', 'title', 'from', 'serviceNumber', 'time'].filter(key => rest[key]).length;
    if (!useful) return false;
    const transport = rest.type === 'transport';
    Object.assign(f.d, transport ? {} : { transportKind: '' }, rest); if (transport && !rest.title) { f.d.title = ''; f.auto = true; } if (rest.returnDate) f.round = true;
    if (rest.type === 'stay' && !(f.d.endDate > f.d.date)) f.d.endDate = pick.shift(f.d.date, 1);
    if (quotedAmount) { f.pay.amount = String(quotedAmount); f.pay.code = quotedCurrency; Object.assign(f.pay, rateOf(quotedCurrency)); }
    touch(); redraw(); toast({ title: '예약 메일 입력', note: `${useful}개 항목. 저장 전 확인`, icon: 'mail', tone: 'mint' }); return true;
  }
  async function fromMail(from) {
    let text = ''; const now = f;
    try { text = await navigator.clipboard.readText(); } catch (_) { /* Some browsers only allow pasting by hand. */ }
    if (f !== now) return; if (text.trim().length > 12 && fill(text)) return;
    let value = text.trim().length > 12 ? text : '', note = value ? '예약 정보 없음. 메일 내용 확인' : '';
    document.getElementById('reservationPaste')?.remove();
    paste = S.screen({ id: 'reservationPaste', width: 480, title: '예약 메일', draw: () => `<label class="bg-wash" style="display:block;border-radius:16px;padding:14px"><textarea class="sk-input f15 w6" id="reservationMail" data-in="mail" rows="9" maxlength="20000" placeholder="예약 확인 메일 붙여넣기" aria-label="예약 확인 메일 내용" style="display:block;width:100%;resize:none">${esc(value)}</textarea></label>${note ? `<p class="m0 mt10 f15 w7 c-red" role="alert">${note}</p>` : ''}<div class="mt16">${B('채우기', { icon: 'check', cls: 'w100', at: act('fill') })}</div>`, acts: { fill: () => { if (fill(value)) paste.close(); else { note = value.trim() ? '예약 정보 없음. 메일 내용 확인' : '메일 내용 붙여넣기'; paste.draw(); } } }, inputs: { mail: target => { value = target.value; } } });
    paste.open({ returnFocus: from, focusTitle: false }); paste.find('#reservationMail')?.focus();
  }

  const setDate = (name, value) => {
    const d = f.d; if (name === 'date') { const length = M.validDate(d.date) && M.validDate(d.endDate) ? Math.max(1, Math.round((Date.parse(d.endDate) - Date.parse(d.date)) / 86400000)) : 1; if (d.type === 'stay') d.endDate = d.endDate > value ? d.endDate : pick.shift(value, length); if (d.arrivalDate && d.arrivalDate < value) d.arrivalDate = ''; if (d.returnDate && d.returnDate < value) d.returnDate = value; }
    d[name] = value; touch(); redraw();
  };
  const NAMES = { date: '날짜', endDate: '체크아웃', arrivalDate: '도착일', returnDate: '오는 날', time: '시각', endTime: '시각', returnTime: '오는 편 출발', returnEndTime: '오는 편 도착' };
  const acts = {
    kind: target => { const id = target.dataset.value, d = f.d; d.type = ['flight', 'train'].includes(id) ? 'transport' : id; if (d.type === 'transport') d.transportKind = id; else d.transportKind = ''; if (d.type === 'stay' && !(d.endDate > d.date)) { const last = M.days(state).at(-1); d.endDate = last > d.date ? last : pick.shift(d.date, 1); } touch(); redraw(); },
    ride: target => { f.d.transportKind = target.dataset.value; touch(); redraw(); },
    round: target => { f.round = Boolean(target.dataset.value); if (f.round && !f.d.returnDate) f.d.returnDate = M.days(state).at(-1) > f.d.date ? M.days(state).at(-1) : f.d.date; touch(); redraw(); },
    swap: () => { [f.d.from, f.d.to] = [f.d.to, f.d.from]; touch(); redraw(); },
    date: target => { const name = target.dataset.name, min = name === 'endDate' ? pick.shift(f.d.date, 1) : ['arrivalDate', 'returnDate'].includes(name) ? f.d.date : ''; pick.date({ title: name === 'date' && f.d.type === 'stay' ? '체크인' : NAMES[name], value: f.d[name] || '', near: f.d.date, min, days: M.days(state), clear: name === 'arrivalDate' ? '당일' : '', onPick: value => setDate(name, value) }, target); },
    time: target => { const name = target.dataset.name; pick.time({ title: target.getAttribute('aria-label').replace(/ (?:미정|\d\d:\d\d)$/, ''), value: f.d[name], start: { endTime: f.d.time, returnEndTime: f.d.returnTime }[name] || '', clear: '미정', onPick: value => { f.d[name] = value; touch(); redraw(); } }, target); },
    count: target => { f.d.guests = String(Math.max(1, Math.min(99, (Number(f.d.guests) || getSettlementMembers().length) + Number(target.dataset.value)))); touch(); redraw(); },
    person: target => { const all = getSettlementMembers().map(row => row.key), set = new Set(f.people.length ? f.people : all), key = target.dataset.key; if (set.has(key)) { if (set.size > 1) set.delete(key); } else set.add(key); f.people = set.size === all.length ? [] : all.filter(row => set.has(row)); touch(); redraw(); },
    find: target => window.TripLog.features.itinerary.editor.findPlace({ place: f.d.title, location: f.d.location }, row => { f.d.title = row.place; f.d.location = row.location && row.location !== row.place ? row.location : row.location || ''; touch(); redraw(); }, target),
    code: target => pick.list({ title: '통화', value: f.pay.code, rows: CODES.map(code => ({ id: code, label: code, note: currencies.find(row => row.code === code)?.label || { HKD: '홍콩달러', SGD: '싱가포르달러', AUD: '호주달러' }[code] || '' })), onPick: code => { f.pay.code = code; Object.assign(f.pay, rateOf(code)); touch(); redraw(); } }, target),
    payer: target => pick.list({ title: '결제한 사람', value: f.pay.payer, width: 380, rows: getSettlementMembers().map(member => ({ id: member.key, label: member.name, art: T.faceOf(member.key, 36) })), onPick: key => { f.pay.payer = key; touch(); redraw(); } }, target),
    spend: () => { f.pay.on = !f.pay.on; touch(); redraw(); }, method: () => { f.pay.method = f.pay.method === 'cash' ? 'card' : 'cash'; touch(); redraw(); },
    'pay-date': target => pick.date({ title: '결제일', value: f.pay.date, onPick: value => { f.pay.date = value; touch(); redraw(); } }, target),
    choose: target => pick.list({ title: '기존 지출', rows: [...(state.entries || [])].sort((a, b) => String(b.paymentDate || b.date).localeCompare(String(a.paymentDate || a.date))).map(entry => ({ id: entry.id, label: entry.description, note: `${T.short(entry.paymentDate || entry.date) || '여행 전'}, ${entry.category}`, value: formatWon(entry.amount), art: S.cat(entry.category, 40) })), onPick: id => { f.pay.chosen = id; touch(); redraw(); } }, target),
    unchoose: () => { f.pay.chosen = ''; touch(); redraw(); },
    plan: target => pick.list({ title: '일정 연결', value: f.itineraryId, rows: M.dayItems(state, f.d.date).filter(item => !item.linkedReservationId).map(item => ({ id: item.id, label: item.place, note: item.time || '시간 미정', icon: 'pin', tone: 'pink' })), onPick: id => { f.itineraryId = f.itineraryId === id ? '' : id; touch(); redraw(); } }, target),
    more: () => { f.more = !f.more; redraw(); }, codes: openCodes, paste: fromMail, save, delete: remove,
    'open-file': () => window.TripLog.features.itinerary.editor.downloadTicket({ voucherFile: f.file, voucherFileName: f.fileName }), 'drop-file': () => { if (f.newFile && !f.fileItem) Object.assign(f, { file: null, newFile: false }); else Object.assign(f, { dropFile: true, newFile: false }); touch(); redraw(); },
  };
  const inputs = {
    field: target => { const name = target.dataset.name; f.d[name] = target.value; if (name === 'title') f.auto = f.d.type === 'transport' && !target.value.trim(); touch(); if (['from', 'to'].includes(name)) redraw(); },
    pay: target => { f.pay[target.dataset.name] = target.value.replace(/[^\d.]/g, ''); touch(); redraw(); },
    file: target => { const file = target.files?.[0]; target.value = ''; attach(file); },
  };

  /* ---- Hosts ---- */
  function close() { if (sheet?.isOpen()) sheet.close(); else ended(); }
  function ended() {
    const old = f; f = null; host = null;
    if (old?.touched && old.tripId === state.id) { lost = old; toast({ title: '작성 중단', note: '예약', icon: 'edit', tone: 'yellow', act: { label: '이어 쓰기', run: () => { if (lost !== old || old.tripId !== state.id) return; f = old; lost = null; show(); } } }); }
    window.TripLog.features.travelCompanion.workspace.draw();
  }
  function show(from) {
    const page = window.TripLog.features.travelCompanion.workspace;
    if (page.docked()) { host = { draw: page.draw }; page.draw(); document.querySelector('#reservationHead')?.focus({ preventScroll: true }); return; }
    sheet ||= S.screen({ id: 'reservationEditor', width: 440, title: () => f?.existing ? '예약 편집' : '예약 추가', draw: ({ w }) => draw(w), acts, inputs, onClose: ended });
    host = sheet; sheet.open({ returnFocus: from });
  }
  function open(row, values, { itineraryId = '', field = '', from } = {}) {
    if (!canWriteItinerary()) { toast({ title: '보기 전용', icon: 'lock', tone: 'yellow' }); return; }
    if (f?.touched) f.touched = false;
    begin(row, values); f.itineraryId = itineraryId; show(from);
    if (field === 'ticket') (sheet?.isOpen() ? sheet.dialog : document).querySelector('[data-act=codes], #reservationFile')?.scrollIntoView({ block: 'center' });
    if (field === 'paste') fromMail(from);
  }
  const panel = () => f ? { tone: 'white', label: f.existing ? '예약 편집' : '예약 추가', draw: w => `<div class="row btw" data-docked-form style="min-height:44px"><h2 class="m0 f20 w8" tabindex="-1" id="reservationHead">${f.existing ? '예약 편집' : '예약 추가'}</h2>${ib('x', '닫기', { at: act('form-close') })}</div><div class="mt10">${draw(w)}</div>` } : null;
  window.TripLog.register('features.travelCompanion.reservationForm', { open, close, panel, acts, inputs, fromPlan, isOpen: () => Boolean(f), sheetOpen: () => Boolean(sheet?.isOpen()) });
})();
