(() => {
  'use strict';
  // Writing one expense. A phone gets the amount with its own keypad in a
  // sheet; a wide screen gets the whole form beside the ledger. Both save the
  // expense and its split together.
  const S = window.TripLog.ui.sketch, P = window.TripLog.features.expenses.money, D = window.TripLog.features.expenses.split, X = window.TripLog.shared.expenseAllocation;
  const M = window.TripLog.features.travelCompanion.model, pick = window.TripLog.ui.pick, { C, ic, esc, act, B, ib, bd, hard, big, lab } = S;
  const toast = value => window.TripLog.ui.toast.show(value), wide = matchMedia('(min-width: 1100px)');
  const CODES = ['KRW', 'JPY', 'USD', 'EUR', 'CNY', 'TWD', 'HKD', 'SGD', 'THB', 'VND', 'GBP', 'AUD'];
  const SIGN = { KRW: '₩', JPY: '¥', USD: '$', EUR: '€', CNY: '¥', TWD: 'NT$', HKD: 'HK$', SGD: 'S$', THB: '฿', VND: '₫', GBP: '£', AUD: 'A$' }, WHOLE = ['KRW', 'JPY', 'VND'];
  const HOTEL = [['hotelName', '숙소 이름', 'bed', 'lilac', 1], ['hotelRoomType', '객실', 'grid', 'mint'], ['hotelGuests', '인원', 'users'], ['hotelAddress', '주소', 'pin', '', 1]], AIR = [['flightAirline', '항공사', 'plane'], ['flightNumber', '편명', 'ticket'], ['flightFrom', '출발', 'up2'], ['flightTo', '도착', 'down2']];
  const signature = row => JSON.stringify(Object.fromEntries(Object.entries(row || {}).filter(([key]) => key !== '_syncPosition').sort(([a], [b]) => a.localeCompare(b))));
  const account = () => window.TripLog.sync.controller.getAccount()?.id || 'device', design = () => window.TripLog.features.redesign.workspace;
  let f = null, sheet = null, parts = null, host = null, saving = false, lost = null;

  /* ---- Amounts ---- */
  const comma = value => String(value ?? '').replace(/[\d,]+(\.\d*)?/g, part => { const [whole, rest] = part.replaceAll(',', '').split('.'); return whole.replace(/\B(?=(\d{3})+$)/g, ',') + (rest === undefined ? '' : `.${rest}`); });
  // "3,400+1,200" is allowed while typing, as on a calculator.
  function sum(value) {
    const text = String(value ?? '').replaceAll(',', '').replaceAll('−', '-').replace(/\s/g, ''); if (!/^\d*\.?\d*([+-]\d*\.?\d*)*$/.test(text)) return 0;
    const total = (text.match(/[+-]?\d*\.?\d+/g) || []).reduce((all, part) => all + Number(part), 0); return Number.isFinite(total) ? Math.round(total * 100) / 100 : 0;
  }
  const baseOf = code => ['JPY', 'VND'].includes(code) ? 100 : 1;
  const rateOf = code => code === 'KRW' ? { rate: '', base: 1 } : { rate: String(code === state.currencyCode && state.exchangeRate || getDefaultExchangeRateForCurrency(code) || ''), base: baseOf(code) };
  const foreign = () => f.d.code !== 'KRW', typed = () => Math.max(0, sum(f.d.amount));
  const won = () => foreign() ? Math.round(typed() * Number(f.d.rate || 0) / f.d.base) : Math.round(typed());
  const signOf = code => SIGN[code] || code;

  /* ---- Starting ---- */
  const today = () => M.dateInZone(M.defaultZone(state) || undefined);
  const inTrip = date => Boolean(state.startDate && date >= state.startDate && date <= (state.endDate || state.startDate));
  const self = () => getSettlementMembers()[window.TripLog.features.home.tripSummary.mine(state)]?.key || 'leader';
  function begin(entry, values = {}) {
    const now = today(), foreignTrip = state.travelMode === 'overseas' && state.currencyCode && state.currencyCode !== 'KRW', code = entry ? entry.mode === 'overseas' && entry.currency && entry.currency !== 'KRW' && Number(entry.foreignAmount) > 0 ? entry.currency : 'KRW' : values.code || (foreignTrip ? state.currencyCode : 'KRW');
    const paid = entry ? window.TripLog.shared.travelCosts.paymentDate(entry) : values.paymentDate || values.date || now, date = entry ? entry.date : values.date || (inTrip(now) || !state.startDate ? now : now < state.startDate ? '__pretrip__' : state.endDate || now);
    f = { tripId: state.id, account: account(), id: entry?.id || createId(), entry: entry || null, signature: signature(entry), split: null, stored: entry ? state.settlement?.itemSplits?.[`current:${entry.id}`] : undefined, touched: false, error: '', open: false, receipt: entry?.receipt || null, linked: values.linkedItineraryId || entry?.linkedItineraryId || '', stay: null, booking: null, round: false, first: !entry };
    f.d = { date, paid, category: P.catName(entry?.category || values.category || getDefaultExpenseCategory()), name: entry?.description || values.description || '', note: entry ? getPretripMemo(entry) : values.note || '', method: entry?.paymentMethod || values.method || 'card', payer: entry?.payerKey || values.payer || self(), code, amount: comma(entry ? (code === 'KRW' ? entry.amount : entry.foreignAmount) || '' : values.amount || ''), ...(entry?.exchangeRate && code !== 'KRW' ? { rate: String(entry.exchangeRate), base: Number(entry.exchangeBase) || 1 } : rateOf(code)), ...(values.rate ? { rate: String(values.rate) } : {}) };
    if (!P.members().some(member => member.key === f.d.payer)) f.d.payer = 'leader';
    f.split = values.split || D.read(f.stored, entry ? Number(entry.amount) || 0 : won());
    f.canSplit = design().canEditExpenseSplits() && !(entry && Number(entry.amount) < 0);
    if (['hotel', 'flight'].includes(entry?.pretripType)) { f.booking = Object.fromEntries([...HOTEL, ...AIR].map(([key]) => [key, String(entry[key] ?? '')]).concat(['hotelCheckIn', 'hotelCheckOut', 'flightDepartDate', 'flightDepartTime', 'flightReturnDate', 'flightReturnDepartTime', 'bookingCode'].map(key => [key, entry[key] || '']))); f.round = Boolean(entry.flightReturnDate); }
    editingId = entry?.id || null;
  }
  const only = () => Boolean(f.entry && !design().canEditTripSettings());
  // A ride's cost is written by its itinerary, so amount and day stay there.
  const ride = () => f.entry && (state.itineraryItems || []).find(item => item.expenseId === f.entry.id && item.syncExpense !== false);
  const touch = () => { f.touched = true; f.error = ''; window.TripLog.sync.drafts?.keep?.('expenseForm'); };
  const redraw = () => { host?.draw(); parts?.draw(); };
  const set = (name, value) => { f.d[name] = value; touch(); redraw(); };
  const snapshot = () => f && { ...f.d, split: f.split, linked: f.linked, stay: f.stay, booking: f.booking, round: f.round, receipt: f.receipt };
  D.bind('form', { draft: () => f?.split, total: () => won(), changed: () => { touch(); redraw(); } });

  /* ---- Pieces ---- */
  const dateText = () => f.d.date === '__pretrip__' ? f.d.paid ? P.shortDay(f.d.paid) : '사전' : P.shortDay(f.d.date);
  const datePill = () => `<button type="button" class="btn no g6 px12 b f15 w8 num nw" ${act('date')} ${only() ? 'disabled' : ''} style="height:44px;border-radius:22px" aria-label="날짜 바꾸기, ${esc(dateText())}">${ic(f.d.date === '__pretrip__' ? 'ticket' : 'cal', 20, f.d.date === '__pretrip__' ? 'lilac' : 'yellow')}${esc(dateText())}${ic('down', 15)}</button>`;
  const fit = (text, room, size) => { let z = size; while (z > 18 && S.advance(text, z) > room) z--; return z; };
  // The amount on a slip of paper. pad: typed with the keypad below it.
  function amount(w, pad) {
    const lock = ride() || only(), shown = f.d.amount, side = foreign() ? formatWon(won()) : '', room = w - 40 - (side ? S.advance(side, 19) : 0), sign = signOf(f.d.code), z = fit(`${sign}${shown || '0'}`, room, 42);
    return `<div class="rel" style="width:${w}px;height:108px">${P.paper(w, 104)}<div class="rel" style="padding:12px 16px 0"><div class="row btw"><button type="button" class="btn g5 f14 w8 bg-skyL b" ${act('code')} ${lock ? 'disabled' : ''} style="height:32px;border-radius:16px;padding:0 9px 0 11px" aria-label="통화 바꾸기, ${esc(f.d.code)}">${esc(f.d.code)}${ic('down', 14)}</button>${foreign() ? `<span class="row g5 f13 w7 c-sub num">${ic('swap', 16)}${esc(sign)}${f.d.base} =<span class="row bg-wash" style="width:76px;height:32px;border-radius:9px;padding:0 8px">${S.input({ id: 'expenseRate', at: 'data-in="rate" style="font-weight:700;text-align:right"', value: f.d.rate, mode: 'decimal', max: 14, label: '환율', fs: 14, off: Boolean(lock) })}</span>원</span>` : ''}</div>
<div class="row btw g8" style="margin-top:4px;height:48px"><span class="row grow disp num" style="font-size:${z}px;line-height:48px"><span class="no ${shown ? '' : 'c-sub'}">${esc(sign)}</span><input type="text" class="sk-input disp num" id="expenseAmount" data-in="amount" data-enter="save" value="${esc(shown)}" placeholder="0" inputmode="${pad ? 'none' : WHOLE.includes(f.d.code) ? 'numeric' : 'decimal'}" maxlength="40" autocomplete="off" aria-label="금액" ${lock ? 'disabled' : ''} style="font-size:${z}px;height:48px;line-height:48px"></span>${side ? `<span class="disp num c-sub no nw" style="font-size:19px" aria-live="polite">${side}</span>` : ''}</div></div></div>`;
  }
  const lane = (icon, tone, body, right = '') => `<div class="row g8 bx b bg-white px14" style="height:52px;border-radius:15px">${ic(icon, 21, tone)}<span class="grow">${body}</span>${right}</div>`;
  const name = right => lane('edit', 'yellow', S.input({ id: 'expenseName', at: 'data-in="name" data-enter="save" style="font-weight:800"', value: f.d.name, max: 200, ph: '내용', label: '지출 내용', fs: 17, off: only() }), right);
  const kinds = w => P.kinds([f.d.category], w, { z: 50 });
  const cell = (label, body, at, right = '') => `<button type="button" class="btn grow bx bg-white b g8" ${at} style="height:58px;border-radius:15px;padding:0 10px 0 12px;box-shadow:0 2.5px 0 ${C.ink}" aria-label="${esc(label)}"><span class="grow"><span class="row btw f12 w7 c-sub lh16"><span>${label}</span>${ic('down', 14)}</span><span class="row g6 f15 w8 lh24 nw">${body}</span></span>${right}</button>`;
  const splitText = () => { const bad = D.problem(f.split, won()), now = D.result(f.split, won()), who = f.split.mode === 'equal' ? f.split.on : P.members().map(row => row.key).filter(key => now.shares[key] > 0); return bad ? `${ic('alert', 20, '', 'red')}<span class="c-red">확인</span>` : who.length ? P.avs(who, 24, 3) : '없음'; };
  const pad = w => { const cells = ['1', '2', '3', 'del', '4', '5', '6', '+', '7', '8', '9', '−', WHOLE.includes(f.d.code) ? '00' : '.', '0', '000', 'ok']; return `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:7px;width:${w}px" role="group" aria-label="숫자판">${cells.map(key => key === 'ok' ? `<button type="button" class="btn bg-yellow b f16 w8" ${act('save')} ${blocked() ? 'disabled' : ''} style="height:48px;border-radius:13px;box-shadow:0 2.5px 0 ${C.ink}">${saving ? '저장 중' : '저장'}</button>` : `<button type="button" class="btn ${/[\d.]/.test(key) ? 'bg-wash' : 'bg-skyL'} disp num" ${act('key', { value: key })} style="height:48px;border-radius:13px;font-size:22px" aria-label="${{ del: '지우기', '+': '더하기', '−': '빼기' }[key] || key}">${key === 'del' ? ic('backspace', 24) : key}</button>`).join('')}</div>`; };
  const blocked = () => saving || Boolean(f.canSplit && D.problem(f.split, won()));
  const errorLine = () => f.error ? `<p class="m0 mt12 row g6 f15 w7 c-red" role="alert" id="expenseError">${ic('alert', 20, '', 'red')}<span class="grow">${esc(f.error)}</span></p>` : '';
  // The head of a written expense: its color, name and amount.
  function slip(w) {
    const own = S.category(f.d.category), value = formatWon(won()), side = foreign() ? `${signOf(f.d.code)}${f.d.amount || 0}` : '', z = fit(value, w - 60 - (side ? S.advance(side, 18) : 0), 32);
    return `<div class="rel" style="width:${w}px;height:128px">${P.paper(w, 124, { tone: own.tone, head: 60 })}<div class="rel px14"><div class="row g10" style="height:60px"><button type="button" class="btn row ctr no b bx bg-white" ${act('open')} ${only() ? 'disabled' : ''} aria-label="분류 ${f.d.category}, 바꾸기" aria-expanded="${f.open}" style="width:44px;height:44px;border-radius:12px">${ic(own.icon, 24, own.tone)}</button><span class="grow">${S.input({ id: 'expenseName', at: 'data-in="name" data-enter="save" style="font-weight:800"', value: f.d.name, max: 200, ph: '내용', label: '지출 내용', fs: 19, off: only() })}</span>${only() ? '' : `<button type="button" class="btn row ctr no" ${act('open')} style="width:44px;height:44px;margin-right:-8px" aria-label="분류와 금액 수정" aria-expanded="${f.open}">${ic('edit', 20, 'white')}</button>`}</div><button type="button" class="btn w100 btw g8" ${act('open')} ${only() ? 'disabled' : ''} aria-label="금액 ${value}, 수정" style="height:54px"><span class="disp num nw" style="font-size:${z}px;line-height:40px">${value}</span><span class="disp num c-sub nw" style="font-size:18px">${esc(side)}</span></button></div></div>`;
  }
  const small = (icon, tone, label, value, at, o = {}) => `<button type="button" class="btn grow g8 bx b px12" ${at} ${o.off ? 'disabled' : ''} style="height:60px;border-radius:15px;justify-content:flex-start;flex:1 1 0;min-width:0" aria-label="${label} ${esc(value)}">${ic(icon, 23, tone)}<span class="grow"><span class="f12 w7 c-sub lh16" style="display:block">${label}</span><span class="f15 w8 num lh22 cut" style="display:block">${esc(value)}</span></span></button>`;
  const planText = () => { const item = f.linked && findItineraryItem(f.linked); return item ? `${item.time ? `${item.time} ` : ''}${item.place}` : ride() ? `${ride().time ? `${ride().time} ` : ''}${ride().place || '이동'}` : '연결'; };
  // A new stay can be written down night by night.
  function stay() {
    if (f.entry || f.d.category !== '숙소') return '';
    const row = f.stay || {}, nights = row.from && row.to ? getPretripHotelNights(row.from, row.to) : 0;
    return `${lab('숙박일별 기록')}<div class="row g8">${[['from', '체크인'], ['to', '체크아웃']].map(([key, label], i) => `${i ? ic('right', 17, null, C.sub) : ''}${small('cal', i ? 'pink' : 'lilac', label, row[key] ? P.shortDay(row[key]) : '선택', act('stay', { value: key }))}`).join('')}</div>${nights > 0 ? `<div class="mt8">${P.note('bed', 'lilac', `${nights}박 · 1박 ${formatWon(Math.floor(won() / nights))}`, ib('x', '숙박일 지우기', { i: 17, s: 40, at: act('stay-clear') }))}</div>` : ''}`;
  }
  function booking() {
    if (!f.booking) return '';
    const hotel = f.entry.pretripType === 'hotel', b = f.booking, off = only(), text = ([key, label, icon, tone, full]) => `<label class="row g8 bg-white b px12" style="height:60px;border-radius:15px;${full ? 'grid-column:1/-1' : ''}">${ic(icon, 21, tone || 'white')}<span class="grow"><span class="f12 w7 c-sub lh16" style="display:block">${label}</span>${S.input({ id: `expense-${key}`, at: `data-in="booking" data-name="${key}" style="font-weight:700;height:24px"`, value: b[key], max: key === 'hotelGuests' ? 3 : 200, mode: key === 'hotelGuests' ? 'numeric' : '', label, fs: 15, off })}</span></label>`, day = (key, label) => small('cal', 'pink', label, b[key] ? P.shortDay(b[key]) : '선택', act('booking-date', { value: key }), { off }), time = (key, label) => small('clock', 'yellow', label, b[key] || '미정', act('booking-time', { value: key }), { off });
    return `${lab(hotel ? '숙소 예약' : '항공권')}<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">${(hotel ? HOTEL : AIR).map(text).join('')}${hotel ? day('hotelCheckIn', '체크인') + day('hotelCheckOut', '체크아웃') : day('flightDepartDate', '가는 날') + time('flightDepartTime', '출발 시간')}${!hotel && f.round ? day('flightReturnDate', '오는 날') + time('flightReturnDepartTime', '출발 시간') : ''}${text(['bookingCode', '예약번호', 'ticket', 'pink', 1])}</div>${hotel ? '' : `<div class="row btw mt8 f15 w7" style="height:44px">왕복${S.switcher('왕복', f.round, act('round'))}</div>`}`;
  }
  const memo = () => `<div class="row g8 mt10"><label class="row grow g8 bx bg-wash px14" style="height:52px;border-radius:15px">${ic('chat', 21, 'mint')}<span class="grow">${S.input({ id: 'expenseNote', at: 'data-in="note"', value: f.d.note, max: 1000, ph: '메모', label: '메모', fs: 15, off: only() })}</span></label>${f.d.date === f.d.paid ? '' : `<button type="button" class="btn no g6 bg-wash px12 f14 w7 num" ${act('paid')} ${only() ? 'disabled' : ''} style="height:52px;border-radius:15px" aria-label="결제일 ${esc(P.shortDay(f.d.paid))}"><span class="col"><span class="f12 w7 c-sub lh16">결제일</span><span class="lh20">${esc(P.shortDay(f.d.paid) || '선택')}</span></span></button>`}</div>`;
  const splitting = w => P.members().length < 2 ? '' : `${lab('나누기', 18)}${f.canSplit ? D.editor(w, f.split, won(), { id: 'form', sum: true }) : P.note('lock', 'mint', '분담 수정 권한 없음')}`;

  /* ---- The form ---- */
  function draw(w, desk) {
    if (!f) return '';
    const many = P.members().length > 1;
    if (f.entry) return `${slip(w)}${f.open ? `<div class="mt12">${kinds(w)}</div><div class="mt14">${amount(w, false)}</div>${ride() ? `<div class="mt8">${P.note('lock', 'mint', '금액·날짜는 이동 일정에서 수정', `<button type="button" class="btn f14 w8 px8" ${act('ride')} style="height:44px">열기</button>`)}</div>` : ''}` : ''}${many ? `${lab('낸 사람', 16)}${P.who([f.d.payer], w, { off: only() })}` : ''}${splitting(w)}${lab('결제 수단', 18)}${P.pays([f.d.method], { off: only() })}${booking()}
<div class="row g8 mt20">${small('route', 'pink', '일정', planText(), act('plan'), { off: only() })}${small('receipt', 'yellow', '영수증', f.receipt ? '1장' : '추가', act('receipt'), { off: only() })}</div>${memo()}${errorLine()}<div class="row g10 mt20">${only() ? '' : `${ib('trash', '지출 삭제', { cls: 'bg-white b', s: 52, stroke: C.red, at: act('delete') })}${ib('copy', '지출 복사', { cls: 'bg-white b', s: 52, at: act('copy') })}`}${B(saving ? '저장 중' : '저장', { cls: 'grow', at: act('save'), off: blocked() })}</div>`;
    const scan = ib('receipt', '영수증 붙이기', { fill: 'orange', st: 'margin-right:-8px', at: act('receipt') }), more = `${stay()}${f.linked || f.d.note || f.more ? `<div class="row g8 mt12">${small('route', 'pink', '일정', planText(), act('plan'))}</div>${memo()}` : ''}`;
    if (!desk) return `${amount(w, true)}<div class="mt12">${kinds(w)}</div><div class="mt12">${name(scan)}</div><div class="row g8 mt10">${many ? `${cell('낸 사람', `${P.av(f.d.payer, 24)}<span class="cut">${esc(P.nameOf(f.d.payer))}</span>`, act('payer-pick'))}${cell('나누기', splitText(), act('split-open'))}` : ''}${cell('수단', `${ic(P.PAY[f.d.method]?.[1] || 'card', 20, P.PAY[f.d.method]?.[2])}${P.PAY[f.d.method]?.[0] || '카드'}`, act('method-next'))}</div>${more}${errorLine()}<div class="mt16">${pad(w)}</div>${f.more || f.linked || f.d.note ? '' : `<button type="button" class="btn w100 g6 f14 w7 c-sub" ${act('more')} style="height:44px;margin-top:6px">${ic('down', 16, '', 'sub')}일정·메모</button>`}`;
    return `${amount(w, false)}<div class="mt12">${kinds(w)}</div><div class="mt16">${name('')}</div>${many ? `${lab('낸 사람', 18)}${P.who([f.d.payer], w)}` : ''}${splitting(w)}${lab('결제 수단', 18)}${P.pays([f.d.method])}${stay()}<div class="row g8 mt16">${small('route', 'pink', '일정', planText(), act('plan'))}</div>${memo()}<button type="button" class="btn g10 w100 bx mt16 f15 w7" ${act('receipt')} style="height:56px;border-radius:15px;border:2px dashed ${C.edge}">${ic('receipt', 23, 'orange')}${f.receipt ? '영수증 1장' : '영수증 사진'}</button>${errorLine()}<div class="mt20">${B(saving ? '저장 중' : '저장', { cls: 'w100', at: act('save'), off: blocked() })}</div>`;
  }

  /* ---- Saving ---- */
  const entryOf = () => {
    const overseas = foreign(), own = getCurrencyMeta(f.d.code), known = own.code === f.d.code, meta = f.booking ? bookingData() : {};
    return { ...(f.entry || {}), id: f.id, date: f.d.date, category: f.d.category === '숙소' && f.entry?.category === '숙박' ? '숙박' : f.d.category, description: f.d.name.trim(), amount: f.entry && Number(f.entry.amount) < 0 ? f.entry.amount : won(), note: f.d.note.trim(), paymentMethod: f.d.method, mode: overseas ? 'overseas' : 'domestic', currency: overseas ? f.d.code : '', currencySymbol: overseas ? (known ? own.symbol : signOf(f.d.code)) : '', currencyUnit: overseas ? (known ? own.unit : f.d.code) : '', exchangeBase: overseas ? f.d.base : 1, foreignAmount: overseas ? typed() : 0, exchangeRate: overseas ? Number(f.d.rate) : 0, createdAt: f.entry?.createdAt || Date.now(), ...(f.receipt ? { receipt: f.receipt } : {}), paymentDate: f.d.paid, payerKey: f.d.payer, ...(f.linked || f.entry?.linkedItineraryId ? { linkedItineraryId: f.linked } : {}), ...meta };
  };
  function bookingData() {
    const hotel = f.entry.pretripType === 'hotel', b = f.booking, fields = Object.fromEntries((hotel ? [...HOTEL.map(row => row[0]), 'hotelCheckIn', 'hotelCheckOut'] : [...AIR.map(row => row[0]), 'flightDepartDate', 'flightDepartTime', 'flightReturnDate', 'flightReturnDepartTime']).map(key => [key, String(b[key] || '').trim()])), memo = f.d.note.trim();
    fields.bookingCode = b.bookingCode.trim(); if (hotel) fields.hotelGuests = Number(fields.hotelGuests) || 0; else if (!f.round) { fields.flightReturnDate = ''; fields.flightReturnDepartTime = ''; }
    const lines = hotel ? [`체크인 ${fields.hotelCheckIn}`, `체크아웃 ${fields.hotelCheckOut}`, `${getPretripHotelNights(fields.hotelCheckIn, fields.hotelCheckOut)}박`, fields.hotelRoomType ? `객실 ${fields.hotelRoomType}` : '', fields.hotelGuests ? `${fields.hotelGuests}명` : ''] : [`출발 ${fields.flightDepartDate}${fields.flightDepartTime ? ` ${fields.flightDepartTime}` : ''}`, fields.flightReturnDate ? `복귀 출발 ${fields.flightReturnDate}${fields.flightReturnDepartTime ? ` ${fields.flightReturnDepartTime}` : ''}` : ''];
    const auto = row => hotel ? `숙소 예약 · ${row.hotelName}` : `항공권 · ${[row.flightAirline, row.flightNumber].filter(Boolean).join(' ')} · ${row.flightFrom} → ${row.flightTo}`;
    if (f.entry.description === auto(f.entry) && f.d.name.trim() === f.entry.description) fields.description = auto(fields);
    return { ...fields, pretripMemo: memo, note: [...lines, fields.bookingCode ? `예약번호 ${fields.bookingCode}` : '', memo].filter(Boolean).join(' · ') };
  }
  const within = value => M.validDate(value) && (!state.startDate || value >= state.startDate) && (!state.endDate || value <= state.endDate);
  function wrong() {
    if (state.id !== f.tripId || account() !== f.account) return '여행이나 계정이 바뀜';
    if (f.entry && !findEntry(f.entry.id)) return '이미 삭제된 지출'; if (f.entry && signature(findEntry(f.entry.id)) !== f.signature) return '다른 곳에서 바뀜. 다시 열기';
    if (!only()) {
      if (foreign() && sum(f.d.amount) > 0 && !(Number(f.d.rate) > 0)) return '환율 입력';
      if (!won() && !(f.entry && Number(f.entry.amount) < 0)) return '금액 입력'; if (!Number.isSafeInteger(won())) return '금액 확인';
      if (!f.d.name.trim()) return '내용 입력';
      if (ride() && (entryOf().amount !== f.entry.amount || f.d.date !== f.entry.date)) return '금액·날짜는 이동 일정에서 수정';
      if (f.booking) { const b = f.booking, hotel = f.entry.pretripType === 'hotel'; for (const [key, label] of hotel ? [['hotelName', '숙소 이름']] : [['flightAirline', '항공사'], ['flightFrom', '출발'], ['flightTo', '도착']]) if (!b[key].trim()) return `${label} 입력`; for (const key of hotel ? ['hotelCheckIn', 'hotelCheckOut'] : ['flightDepartDate', ...(f.round ? ['flightReturnDate'] : [])]) if (!within(b[key])) return '여행 기간 안의 날짜 선택'; if (hotel && b.hotelCheckOut <= b.hotelCheckIn) return '체크아웃은 체크인 다음 날부터'; if (!hotel && f.round && b.flightReturnDate < b.flightDepartDate) return '오는 날은 가는 날 이후'; if (hotel && b.hotelGuests && !(Number.isInteger(Number(b.hotelGuests)) && Number(b.hotelGuests) > 0 && Number(b.hotelGuests) < 1000)) return '인원 1~999'; }
      if (f.stay?.from || f.stay?.to) { if (!within(f.stay.from) || !within(f.stay.to)) return '여행 기간 안의 숙박일 선택'; if (f.stay.to <= f.stay.from) return '체크아웃은 체크인 다음 날부터'; }
    }
    return f.canSplit ? D.problem(f.split, won()) : '';
  }
  async function save() {
    if (!f || saving) return false;
    const issue = wrong(); if (issue) { f.error = issue; redraw(); const at = issue === '금액 입력' ? '#expenseAmount' : issue === '내용 입력' ? '#expenseName' : ''; if (at === '#expenseAmount' && f.entry && !f.open) { f.open = true; redraw(); } if (at) root()?.querySelector(at)?.focus(); return false; }
    const now = f; saving = true; redraw();
    try {
      let saved = false; const splits = state.settlement?.itemSplits || {};
      if (only()) { const total = Number(now.entry.amount) || 0; saved = await D.persist(now.entry.id, D.store(now.split, total, now.stored), { amount: total, before: now.stored }); if (saved) toast({ title: '분담 저장', note: now.entry.description, icon: 'check', tone: 'mint' }); }
      else {
        const entry = entryOf(), nights = !now.entry && now.stay?.from && now.stay?.to ? getPretripHotelNights(now.stay.from, now.stay.to) : 0;
        const made = nights ? createLodgingEntries({ checkIn: now.stay.from, checkOut: now.stay.to, nights, description: entry.description, amount: entry.amount, note: entry.note, paymentMethod: entry.paymentMethod, isOverseas: entry.mode === 'overseas', currency: { code: entry.currency, symbol: entry.currencySymbol, unit: entry.currencyUnit, rateBase: entry.exchangeBase }, foreignAmount: entry.foreignAmount, exchangeRate: entry.exchangeRate }).map(row => ({ ...row, paymentDate: entry.paymentDate, payerKey: entry.payerKey, ...(entry.receipt ? { receipt: entry.receipt } : {}) })) : [entry];
        const patch = { entries: now.entry ? state.entries.map(row => row.id === entry.id ? entry : row) : [...state.entries, ...made] }, changed = {};
        if (now.canSplit) for (const row of made) { const draft = nights ? shift(now.split, won(), row.amount) : now.split, next = D.store(draft, Math.abs(Number(row.amount)) || 0, now.stored); if (next && !D.same(next, splits[`current:${row.id}`]) || next?.status !== splits[`current:${row.id}`]?.status) changed[`current:${row.id}`] = next; }
        if (Object.keys(changed).length) patch.settlement = { ...(state.settlement || {}), itemSplits: { ...splits, ...changed } };
        if (entry.pretripType === 'hotel') { const moved = M.stayItinerary(state, M.stayFromEntry(entry), now.entry ? M.stayFromEntry(now.entry) : null); patch.itineraryItems = moved.itineraryItems; }
        if (entry.pretripType === 'flight') patch.itineraryItems = M.updateEntryItinerary(state, entry, now.entry);
        saved = await window.TripLog.persistence.changes.save(patch, { title: now.entry ? '지출 수정' : '지출 추가', note: `${entry.description} ${formatWon(entry.amount)}` });
        if (saved && !now.entry) window.TripLog.features.quickAdd?.workspace?.noteAdded(made[0].id);
      }
      if (!saved) return false;
      await window.TripLog.sync.drafts?.clear('expenseForm', now.tripId, now.entry?.id || null);
      if (f === now) { now.touched = false; close(); if (state.id === now.tripId) window.TripLog.features.expenses.ledger?.show?.(now.id); }
      return true;
    } catch (error) { if (f === now) now.error = error.message || '저장 실패'; return false; }
    finally { saving = false; redraw(); }
  }
  // Each night takes the same part of the whole that every person pays.
  function shift(split, total, part) { if (split.mode === 'equal') return split; const now = D.result(split, total), keys = Object.keys(now.shares), rows = X.distribute(part, keys.map(key => now.shares[key])); return { ...split, mode: 'amount', values: Object.fromEntries(keys.map((key, i) => [key, String(rows[i])])), exact: null }; }

  /* ---- Actions ---- */
  function key(value) {
    let text = f.d.amount.replaceAll(',', '');
    if (value === 'del') text = text.slice(0, -1); else if (value === '+' || value === '−') { if (!text) return; text = /[+−]$/.test(text) ? text.slice(0, -1) + value : text + value; } else if (value === '.') { const last = text.split(/[+−]/).at(-1); if (last.includes('.')) return; text += last ? '.' : '0.'; } else { const last = text.split(/[+−]/).at(-1); if (/^0*$/.test(last)) { if (/^0+$/.test(value)) return; text = text.slice(0, text.length - last.length); } if (/\.\d\d/.test(last)) return; text += value; }
    if (text.length > 30) return; f.d.amount = comma(text); touch(); redraw();
  }
  const setCode = code => { Object.assign(f.d, { code }, rateOf(code)); touch(); redraw(); };
  const acts = {
    ...D.acts, key: node => key(node.dataset.value), save: () => save(), open: () => { f.open = !f.open; redraw(); if (f.open) root()?.querySelector('#expenseAmount')?.focus({ preventScroll: true }); },
    kind: node => { if (only()) return; if (!node.dataset.value) return; f.d.category = node.dataset.value; touch(); redraw(); }, payer: node => set('payer', node.dataset.key), method: node => set('method', node.dataset.value),
    'method-next': () => { const list = Object.keys(P.PAY); set('method', list[(list.indexOf(f.d.method) + 1) % list.length]); },
    'payer-pick': node => pick.list({ title: '낸 사람', value: f.d.payer, rows: P.members().map(member => ({ id: member.key, label: member.name, art: P.av(member.key, 40) })), onPick: value => set('payer', value) }, node),
    code: node => { const usual = state.currencyCode; pick.list({ title: '통화', value: f.d.code, rows: [...new Set([usual, f.d.code, ...CODES].filter(Boolean))].map(code => ({ id: code, label: code, note: currencies.find(row => row.code === code)?.label || '', art: `<span class="row ctr no b bg-skyL disp" style="width:44px;height:40px;border-radius:12px;font-size:16px">${esc(signOf(code))}</span>` })), onPick: setCode }, node); },
    date: node => { if (ride()) { f.error = '금액·날짜는 이동 일정에서 수정'; redraw(); return; } const days = M.days(state); pick.date({ title: '날짜', value: f.d.date === '__pretrip__' ? f.d.paid : f.d.date, days, clear: f.d.date === '__pretrip__' || !state.startDate ? '' : '사전 결제', onPick: value => { const same = f.d.paid === f.d.date || f.d.date === '__pretrip__'; if (!value) f.d.date = '__pretrip__'; else { f.d.date = !state.startDate || inTrip(value) ? value : value < state.startDate ? '__pretrip__' : state.endDate || value; if (same || f.d.date !== value) f.d.paid = value; } touch(); redraw(); } }, node); },
    paid: node => pick.date({ title: '결제일', value: f.d.paid, onPick: value => set('paid', value) }, node),
    plan: node => { const near = f.d.date, rows = (state.itineraryItems || []).filter(item => item.date).sort((a, b) => (b.date === near) - (a.date === near) || a.date.localeCompare(b.date) || String(a.time).localeCompare(String(b.time))); pick.list({ title: '일정', value: f.linked, rows: [...(f.linked ? [{ id: '', label: '연결 해제', icon: 'x', tone: 'grayL' }] : []), ...rows.map(item => ({ id: item.id, label: item.place || '일정', note: `${P.shortDay(item.date)} ${item.time || ''}`.trim(), art: S.picture(window.TripLog.shared.itineraryArt.resolve(item, state).id, 60) }))], onPick: value => { f.linked = value; touch(); redraw(); } }, node); },
    'split-open': node => { parts ||= S.screen({ id: 'expenseSplit', title: '나누기', width: 440, draw: ({ w }) => { if (!f) return ''; const own = S.category(f.d.category); return `<div class="row btw g8" style="min-height:36px"><span class="row g8 f17 w8 grow">${ic(own.icon, 22, own.tone)}<span class="cut">${esc(f.d.name || f.d.category)}</span></span>${big(formatWon(won()), 22)}</div><div class="mt12">${won() ? D.editor(w, f.split, won(), { id: 'form', sum: true }) : P.note('coin', 'yellow', '금액 먼저 입력')}</div><div class="mt16">${B('확인', { cls: 'w100', at: act('close'), off: Boolean(won() && D.problem(f.split, won())) })}</div>`; }, acts: D.acts, inputs: D.inputs, onClose: () => host?.draw() }); parts.open({ returnFocus: node }); },
    more: () => { f.more = true; redraw(); }, round: () => { f.round = !f.round; touch(); redraw(); },
    stay: node => { const part = node.dataset.value, now = f.stay || {}; pick.date({ title: part === 'from' ? '체크인' : '체크아웃', value: now[part] || '', near: now.from || (inTrip(f.d.date) ? f.d.date : state.startDate), min: part === 'to' && now.from ? pick.shift(now.from, 1) : state.startDate, max: state.endDate, onPick: value => { f.stay = { ...now, [part]: value }; if (part === 'from' && !(f.stay.to > value) && pick.shift(value, 1) <= (state.endDate || '9999')) f.stay.to = pick.shift(value, 1); touch(); redraw(); } }, node); },
    'stay-clear': () => { f.stay = null; touch(); redraw(); },
    'booking-date': node => { const name = node.dataset.value; pick.date({ title: '날짜', value: f.booking[name], near: state.startDate, min: state.startDate, max: state.endDate, onPick: value => { f.booking[name] = value; touch(); redraw(); } }, node); },
    'booking-time': node => { const name = node.dataset.value; pick.time({ title: '시간', value: f.booking[name], clear: '미정', onPick: value => { f.booking[name] = value; touch(); redraw(); } }, node); },
    receipt: node => window.TripLog.features.expenses.receipt.open(node),
    ride: () => { const item = ride(); f.touched = false; close(); if (item) { setActivePage('itinerary'); startItineraryEdit(item); } },
    copy: () => { const entry = f.entry, values = { ...f.d, description: f.d.name, linkedItineraryId: f.linked, split: structuredClone(f.split) }; if (!entry) return; f.touched = false; begin(null, { ...values, date: f.d.date, paymentDate: f.d.paid }); f.touched = true; f.more = true; redraw(); host?.dialog && (host.dialog.scrollTop = 0); },
    delete: async () => { const entry = f?.entry; if (!entry || !await window.TripLog.ui.confirmation.ask({ kind: 'expense', subject: entry.description })) return; if (!f || f.entry !== entry) return; f.touched = false; if (await remove(entry.id) && (!f || f.entry === entry)) close(); },
    'form-close': () => close(),
  };
  async function remove(id) {
    const entry = findEntry(id); if (!entry) return true;
    const patch = { entries: state.entries.filter(row => row.id !== id) }; if ((state.itineraryItems || []).some(item => item.expenseId === id)) patch.itineraryItems = state.itineraryItems.map(item => item.expenseId === id ? { ...item, expenseId: null, syncExpense: false } : item);
    return window.TripLog.persistence.changes.save(patch, { title: '지출 삭제', note: `${entry.description} ${formatWon(Number(entry.amount) || 0)}`, icon: 'trash', tone: 'pink' });
  }
  const inputs = {
    ...D.inputs,
    amount: node => { const at = node.value.length - (node.selectionStart ?? node.value.length), text = node.value.replace(/[^\d.,+\-−]/g, '').replaceAll('-', '−'); f.d.amount = comma(text); node.value = f.d.amount; const place = Math.max(0, f.d.amount.length - at); node.setSelectionRange?.(place, place); touch(); redraw(); },
    rate: node => { f.d.rate = node.value.replace(/[^\d.]/g, ''); touch(); redraw(); }, name: node => { f.d.name = node.value; touch(); if (f.error) redraw(); }, note: node => { f.d.note = node.value; touch(); }, booking: node => { f.booking[node.dataset.name] = node.value; touch(); },
  };

  /* ---- Hosts ---- */
  const title = () => f?.entry ? '지출 수정' : '지출';
  const docked = () => wide.matches && activePage === 'budget' && window.TripLog.features.expenses.ledger?.canDock?.();
  const root = () => host === sheet ? sheet?.dialog : window.TripLog.features.expenses.ledger?.root?.();
  function ended() {
    const old = f; f = null; host = null; editingId = null; if (parts?.isOpen()) parts.close();
    if (old?.touched && old.tripId === state.id) { lost = old; toast({ title: '작성 중단', note: '지출', icon: 'edit', tone: 'yellow', act: { label: '이어 쓰기', run: () => { if (lost !== old || old.tripId !== state.id) return; f = old; lost = null; editingId = f.entry?.id || null; show(); } } }); }
    window.TripLog.features.expenses.ledger?.draw?.();
  }
  function close() { if (sheet?.isOpen()) sheet.close(); else if (f) ended(); }
  function show(from) {
    if (docked()) { host = { draw: () => window.TripLog.features.expenses.ledger.draw() }; host.draw(); document.querySelector(f.entry ? '#expenseFormTitle' : '#expenseAmount')?.focus({ preventScroll: true }); return; }
    sheet ||= S.screen({ id: 'expenseEditor', width: 440, title, right: () => f ? datePill() : '', draw: ({ w, desk }) => draw(w, desk), acts, inputs, onClose: ended });
    host = sheet; sheet.open({ returnFocus: from }); if (!f.entry) sheet.find('#expenseAmount')?.focus({ preventScroll: true });
  }
  // open({ id }) edits; open({ prefill }) starts a new one with what is known.
  function open({ id = '', entry = id && findEntry(id), prefill = {}, from } = {}) {
    const split = Boolean(entry) && design().canEditExpenseSplits();
    if (!design().canEditTripSettings() && !split) { toast({ title: '보기 전용', icon: 'lock', tone: 'yellow' }); return false; }
    if (id && !entry) return false;
    if (f?.touched && f.entry?.id !== entry?.id) { f.touched = false; }
    if (sheet?.isOpen()) { f.touched = false; begin(entry || null, prefill); redraw(); return true; }
    if (f && docked()) f.touched = false;
    begin(entry || null, prefill); show(from); return true;
  }
  function resume(row) {
    const old = row.fields?.draft || row.fields?.draft?.value, values = row.draft || old; if (!values) throw new Error('이전 형식의 초안');
    const entry = row.editId ? findEntry(row.editId) : null; if (row.editId && !entry) throw new Error('이미 삭제된 지출');
    begin(entry); const { split, linked, stay, booking, round, receipt, ...d } = values; Object.assign(f.d, d); Object.assign(f, { linked, stay, round, receipt, touched: true, more: true }); if (split) f.split = split; if (booking && f.booking) f.booking = booking; show();
  }
  const panel = () => f ? { label: f.entry ? '지출 수정' : '지출 추가', draw: w => `<div class="row btw mb12" data-docked-form style="min-height:44px"><h2 class="m0 f20 w8" tabindex="-1" id="expenseFormTitle">${f.entry ? '지출 수정' : '지출 추가'}</h2><span class="row g4">${datePill()}${ib('x', '닫기', { at: act('form-close'), st: 'margin-right:-10px' })}</span></div>${draw(w, true)}` } : null;
  // The receipt screen writes its result through this same form.
  function take(values) { if (!f) begin(null); const { split, receipt, ...rest } = values; Object.assign(f.d, rest); if (rest.amount !== undefined) f.d.amount = comma(rest.amount); if (split) f.split = split; if (receipt) f.receipt = receipt; f.touched = true; f.error = ''; redraw(); }
  function reset() { if (!f) return; f.touched = false; close(); f = null; lost = null; }
  window.TripLog.register('features.expenses.sheet', { open, close, panel, acts, inputs, save, take, remove, resume, reset, snapshot, sum, comma, signOf, rateOf, CODES, current: () => f, isOpen: () => Boolean(f), editId: () => f?.entry?.id || null, won: () => f ? won() : 0 });
})();
