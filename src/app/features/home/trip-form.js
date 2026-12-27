(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const { text } = window.TripLog.ui.markup;
  const K = window.TripLog.ui.kit, { ic } = K;
  const S = () => window.TripLog.features.home.tripSummary;
  const library = () => window.TripLog.features.home.tripLibrary;
  const design = () => window.TripLog.features.redesign.workspace;
  const storage = () => window.TripLog.persistence.stateStorage;
  const desk = matchMedia('(min-width: 1200px)');
  const moneyNames = { JPY: '일본 엔', KRW: '한국 원', USD: '미국 달러', CNY: '중국 위안', EUR: '유로', GBP: '영국 파운드', TWD: '대만 달러', THB: '태국 바트', VND: '베트남 동' };
  const weekday = value => '일월화수목금토'[new Date(`${value}T00:00:00Z`).getUTCDay()];
  const shift = (value, days) => { const date = new Date(`${value}T00:00:00Z`); date.setUTCDate(date.getUTCDate() + days); return date.toISOString().slice(0, 10); };
  const month = (value, add = 0) => { const [y, m] = value.split('-').map(Number), date = new Date(Date.UTC(y, m - 1 + add, 1)); return date.toISOString().slice(0, 7); };

  const label = (title, body, id = '') => `<div class="tf-field"${id ? ` data-field="${id}"` : ''}>${title}${body}</div>`;
  const swatches = () => `<div class="tf-colors" role="radiogroup" aria-label="표지 색">${Object.entries(K.coverColors).map(([key, name]) => `<button type="button" class="tk-btn" role="radio" data-cover="${key}" aria-label="${name} 표지" aria-checked="false"><i style="background:${K.C[key]}"></i></button>`).join('')}</div>`;
  const modes = '<div class="tk-seg tf-modes" role="group" aria-label="여행 방식"><button type="button" class="tk-btn" data-mode="domestic" aria-pressed="false">국내</button><button type="button" class="tk-btn" data-mode="overseas" aria-pressed="false">해외</button></div>';
  const money = prefix => `<div class="tf-money">${label(`<label for="${prefix}Currency">현지 통화</label>`, `<span class="tk-box is-select">${ic('coin', 20, 'yellow')}<select id="${prefix}Currency" data-native></select>${ic('down', 16)}</span>`)}${label(`<label for="${prefix}Rate"></label>`, `<span class="tk-box is-rate">${ic('won', 20, 'mint')}<span class="tf-rate"><input id="${prefix}Rate" type="text" inputmode="decimal" autocomplete="off"><span>원</span></span></span>`)}</div>`;

  function syncColors(root, color) {
    $$('[data-cover]', root).forEach(button => { const on = button.dataset.cover === color; button.setAttribute('aria-checked', String(on)); button.tabIndex = on ? 0 : -1; });
  }
  function colorKeys(root, choose) {
    $('.tf-colors', root).addEventListener('click', event => { const button = event.target.closest('[data-cover]'); if (button) choose(button.dataset.cover); });
    $('.tf-colors', root).addEventListener('keydown', event => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const all = $$('[data-cover]', root), next = all[(all.indexOf(document.activeElement) + step + all.length) % all.length];
      choose(next.dataset.cover); next.focus();
    });
  }
  // Currency and rate are one pair: a new currency brings its usual rate, and
  // a rate typed by hand is kept as typed.
  function createMoney(prefix, root) {
    const select = $(`#${prefix}Currency`, root), rate = $(`#${prefix}Rate`, root), title = $(`label[for="${prefix}Rate"]`, root);
    let touched = false, chosen = false;
    setupCommaNumberInputs([rate], { allowDecimal: true, maxFractionDigits: 4 });
    const pen = document.createElement('canvas').getContext('2d');
    // The unit follows the figure, so the box is as wide as what is typed.
    const fit = () => { pen.font = `600 16px ${getComputedStyle(rate).fontFamily}`; rate.style.width = `${Math.ceil(pen.measureText(rate.value || '0').width) + 1}px`; };
    function options() {
      const value = select.value;
      select.innerHTML = currencies.map(row => `<option value="${row.code}">${text(desk.matches ? `${row.code} ${row.symbol}` : `${row.symbol} ${moneyNames[row.code] || row.label}`)}</option>`).join('');
      if (value) select.value = value;
    }
    function frame() {
      const currency = getCurrencyMeta(select.value), won = isWonCurrency(currency);
      title.textContent = won ? '환율' : `${currency.symbol}${currency.rateBase}${desk.matches ? '' : ' 환율'}`;
      rate.disabled = won; if (won) setCommaNumberInputValue(rate, 1);
      fit();
    }
    select.addEventListener('change', () => { chosen = true; touched = false; setCommaNumberInputValue(rate, getDefaultExchangeRateForCurrency(select.value)); frame(); });
    rate.addEventListener('input', () => { touched = true; fit(); });
    desk.addEventListener('change', () => { options(); frame(); });
    options();
    return {
      set(code, value) { select.value = getCurrencyMeta(code).code; touched = false; chosen = false; setCommaNumberInputValue(rate, value || getDefaultExchangeRateForCurrency(select.value)); frame(); },
      follow(countryCode, mode) { if (!chosen && !touched) { const code = getCurrencyCodeForCountry(countryCode, mode); if (code !== select.value) this.set(code); } },
      value: () => ({ code: select.value, rate: isWonCurrency(select.value) ? 1 : parseFormattedNumber(rate.value), touched, chosen }),
      rate,
    };
  }

  /* A new trip: three steps on phones, one page on wide screens. */
  let dialog, places, cash, draft, saving = false;
  const known = new Set(['방장', '나']);
  const accountName = () => window.TripLog.features.collaboration.tripCollaboration.getCurrentAccount()?.displayName?.trim() || '나';

  function setupNew() {
    const step = (n, body, className = '') => `<div class="tf-block ${className}" data-step="${n}">${body}</div>`;
    dialog = window.TripLog.ui.dialog.create({ id: 'newTripModal', className: 'tk-page tl-dialog tf-new', labelledBy: 'newTripModalTitle', fallbackFocus: () => $('#rdTripCreate'), markup: `<form id="newTripForm" novalidate autocomplete="off">
      <header class="tf-bar"><button type="button" class="tk-btn tf-back" data-form="back" aria-label="뒤로">${ic('left', 22)}</button>${K.wordmark(132)}<h1 id="newTripModalTitle" tabindex="-1">새 여행</h1><span class="tf-count" role="status"></span><button type="button" class="tk-btn tk-white tf-cancel" data-form="close">취소</button><i class="tf-me">${K.face(0, 40, true)}</i></header>
      <div class="tf-steps" aria-hidden="true"><i></i><i></i><i></i></div>
      <div class="tf-body">
        <aside class="tf-cover tf-block" data-step="2"><div class="tf-preview"></div><div class="tf-paint"><span>표지 색</span>${swatches()}</div><div class="tf-length"></div></aside>
        <div class="tf-main"><h2 class="tk-num tf-title">새 여행</h2>
          <div class="tf-left">
            ${step(1, `<h2 class="tk-num tf-ask" tabindex="-1">어디로<br>떠나요?</h2><h3>목적지</h3><div class="tf-place">${modes}<div id="newTripPlaces"></div></div>`)}
            ${step(2, label('<label for="newTripNameInput">여행 이름</label>', '<span class="tk-box"><input id="newTripNameInput" type="text" maxlength="28"></span>'))}
            ${step(2, `<div class="tf-dates-head"><h3>날짜</h3><span id="newTripPeriod"></span></div><div class="tf-calendar" id="newTripCalendar"></div>`)}
          </div>
          <div class="tf-right">
            ${step(3, `<h2 class="tk-num tf-ask" tabindex="-1">누구랑<br>가요?</h2><h3>멤버</h3><div id="newTripPeople"></div><div class="tf-field tf-add"><label for="newTripGuest">이름으로 추가</label><span class="tk-box">${ic('plus', 20)}<input id="newTripGuest" type="text" maxlength="20" placeholder="정산에만 쓸 이름도 괜찮아요" enterkeyhint="done"><button type="button" class="tk-btn" data-form="guest" hidden>추가</button></span></div><p class="tf-error" id="newTripGuestError" role="alert"></p>`)}
            ${step(3, '<div class="tf-note"><b>초대는 만든 뒤에 링크로 보내요</b><p>받은 사람은 로그인하고 바로 함께 고칠 수 있어요.</p></div>', 'tf-phone')}
            ${step(3, `<h3 class="tf-phone">통화</h3>${money('newTrip')}`, 'tf-money-block')}
            ${step(2, '<button type="button" class="tk-btn tf-copy" id="newTripCopy" role="switch" aria-checked="true"></button>', 'tf-copy-block')}
            <p class="tf-error" id="newTripError" role="alert"></p>
            <div class="tf-actions"><button type="button" class="tk-btn tf-prev" data-form="back">이전</button><button type="button" class="tk-btn tk-primary tf-next" data-form="next"></button><button type="submit" class="tk-btn tk-primary tf-submit">여행 만들기</button></div>
          </div>
        </div>
      </div></form>` });
    places = window.TripLog.features.home.tripPlaces.create($('#newTripPlaces'), { onChange: choosePlace });
    cash = createMoney('newTrip', dialog);
    colorKeys(dialog, color => { draft.color = color; draft.colored = true; renderCover(); });
    $('#newTripNameInput').addEventListener('input', event => { draft.named = Boolean(event.target.value.trim()); renderCover(); });
    $('#newTripGuest').addEventListener('input', event => { $('[data-form="guest"]').hidden = !event.target.value.trim(); $('#newTripGuestError').textContent = ''; });
    $('#newTripGuest').addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) { event.preventDefault(); addGuest(); } });
    $('#newTripCalendar').addEventListener('keydown', calendarKeys);
    dialog.addEventListener('click', click);
    dialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
    $('#newTripForm').addEventListener('submit', event => { event.preventDefault(); if (!desk.matches && draft.step < 3) next(); else submit(); });
    desk.addEventListener('change', () => { if (dialog.open) renderAll(); });
  }
  // The latest finished trip lends its packing list and names.
  // The plan of a finished trip, without what belonged to that trip only.
  function daysOf(trip) {
    const dates = window.TripLog.features.travelCompanion.model.days(trip);
    return (trip.itineraryItems || []).filter(item => dates.includes(item.date) && !(item.linkedReservationId && ['transport', 'lodging'].includes(item.theme))).map(item => {
      const copy = JSON.parse(JSON.stringify(item));
      for (const key of ['_syncPosition', 'expenseId', 'linkedReservationId', 'reservationStayDate', 'reservationJourney', 'transportReservation', 'voucherName', 'voucherCode', 'voucherFile', 'voucherFileName', 'likes']) delete copy[key];
      return { ...copy, day: dates.indexOf(item.date), cost: 0, syncExpense: false, transits: (copy.transits || []).map(leg => ({ ...leg, cost: 0 })) };
    });
  }
  function source(chosen) {
    if (chosen) return { trip: chosen, packing: (chosen.packingList || []).filter(item => String(item?.name || '').trim()), names: guests(chosen), items: daysOf(chosen) };
    const past = library().trips().filter(trip => library().status(trip) === 'past').sort((a, b) => String(b.endDate).localeCompare(String(a.endDate)));
    return past.map(trip => ({ trip, packing: (trip.packingList || []).filter(item => String(item?.name || '').trim()), names: guests(trip) })).find(row => row.packing.length || row.names.length) || null;
  }
  function guests(trip) {
    const members = S().people(trip), mine = S().mine(trip);
    return [...new Set(members.filter((_, index) => index !== mine).map(member => String(member.name || '').trim()).filter(name => name && !known.has(name) && name !== accountName()))];
  }
  function create({ copyDays = false } = {}) {
    if (dialog.open) return;
    const today = library().today(), met = new Map(), ahead = trip => Number(!['past', 'ongoing'].includes(library().status(trip)));
    // Trips already taken come first; the latest one names each person.
    [...library().trips()].sort((a, b) => ahead(a) - ahead(b) || String(b.startDate || '').localeCompare(String(a.startDate || ''))).forEach(trip => guests(trip).forEach(name => { if (!met.has(name)) met.set(name, `${S().city(trip)}에 함께 ${ahead(trip) ? '가요' : '갔어요'}`); }));
    const from = source(copyDays ? state : null), length = copyDays ? Math.max(0, S().nights(state)) : 2;
    draft = { step: 1, mode: state.travelMode === 'overseas' ? 'overseas' : 'domestic', place: null, color: 'sky', colored: false, named: false, start: today, end: shift(today, length), waiting: false, month: today.slice(0, 7), met, chosen: new Set(from?.names || []), added: [], from, copy: Boolean(from) };
    $('#newTripForm').reset();
    ['#newTripError', '#newTripGuestError'].forEach(id => { $(id).textContent = ''; });
    $('[data-form="guest"]').hidden = true;
    places.set({ mode: draft.mode, ...(copyDays ? { city: state.city, country: state.country, countryCode: state.countryCode } : {}) }); cash.set(draft.mode === 'overseas' ? 'JPY' : 'KRW');
    if (copyDays && String(state.city || '').trim()) choosePlace({ city: state.city, title: state.city, country: state.country || '', countryCode: state.countryCode || '' });
    renderAll();
    window.TripLog.ui.dialog.open(dialog, { focusTitle: false });
    dialog.scrollTop = 0;
    if (desk.matches) places.input.focus({ preventScroll: true }); else $('.tf-ask', dialog).focus({ preventScroll: true });
  }
  function choosePlace(place) {
    draft.place = place;
    if (place) {
      if (!draft.named) $('#newTripNameInput').value = `${place.city} 여행`.slice(0, 28);
      if (!draft.colored) draft.color = K.tone(preview());
      cash.follow(place.countryCode, draft.mode);
    } else if (!draft.named) $('#newTripNameInput').value = '';
    $('#newTripError').textContent = '';
    renderCover(); renderStep();
  }
  const preview = () => ({ ...(draft.place || {}), travelMode: draft.mode, tripName: $('#newTripNameInput').value.trim() || '새 여행', startDate: draft.start, endDate: draft.end });
  function renderCover() {
    const trip = preview(), nights = S().dayGap(draft.start, draft.end), wide = desk.matches;
    $('.tf-preview', dialog).innerHTML = K.passportCover({ color: draft.color, width: wide ? 290 : 172, city: draft.place ? S().coverCity(trip) : 'TRIP', name: draft.place ? S().shortName(trip) : trip.tripName, date: S().startText(trip), state: wide ? '' : K.nightsDays(nights, 17, 15), art: S().scene(trip) });
    $('.tf-length', dialog).innerHTML = K.nightsDays(nights, 28, 26);
    $('.tf-cover', dialog).style.setProperty('--tone', K.C[draft.color]);
    syncColors(dialog, draft.color);
  }
  function renderDates() {
    const year = library().today().slice(0, 4), short = value => K.shortDate(value, year), one = draft.start === draft.end;
    $('#newTripPeriod').innerHTML = desk.matches ? `${ic('cal', 21, 'yellow')}<b class="tk-num">${short(draft.start)}${one ? '' : ` – ${short(draft.end)}`}</b>` : `${short(draft.start)} ${weekday(draft.start)}${one ? '' : ` – ${short(draft.end)} ${weekday(draft.end)}`}`;
    const [y, m] = draft.month.split('-').map(Number), blank = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), count = new Date(Date.UTC(y, m, 0)).getUTCDate(), focus = draft.start.startsWith(draft.month) ? draft.start : draft.end.startsWith(draft.month) ? draft.end : `${draft.month}-01`;
    $('#newTripCalendar').innerHTML = `<div class="tf-month"><button type="button" class="tk-btn" data-month="-1" aria-label="이전 달">${ic('left', 18)}</button><b class="${desk.matches ? 'tk-num' : ''}" aria-live="polite">${desk.matches ? `${y}.${m}` : `${y}년 ${m}월`}</b><button type="button" class="tk-btn" data-month="1" aria-label="다음 달">${ic('right', 18)}</button></div><div class="tf-week" aria-hidden="true">${[...'일월화수목금토'].map(day => `<span>${day}</span>`).join('')}</div><div class="tf-days" role="group" aria-label="${y}년 ${m}월, 가는 날과 오는 날 고르기">${Array.from({ length: count }, (_, index) => {
      const value = `${draft.month}-${String(index + 1).padStart(2, '0')}`, first = value === draft.start, last = value === draft.end, on = value >= draft.start && value <= draft.end;
      return `<button type="button" class="tk-btn${on ? ' is-on' : ''}${first ? ' is-first' : ''}${last ? ' is-last' : ''}" data-day="${value}" aria-pressed="${on}" aria-label="${m}월 ${index + 1}일 ${weekday(value)}요일${first ? ', 가는 날' : ''}${last ? ', 오는 날' : ''}" tabindex="${value === focus ? 0 : -1}"${index ? '' : ` style="grid-column-start:${blank + 1}"`}>${index + 1}</button>`;
    }).join('')}</div>`;
  }
  function pickDay(value) {
    if (draft.waiting && value >= draft.start) { draft.end = value; draft.waiting = false; }
    else { draft.start = draft.end = value; draft.waiting = true; }
    renderDates(); renderCover();
    $(`[data-day="${value}"]`, dialog)?.focus({ preventScroll: true });
  }
  function calendarKeys(event) {
    const day = event.target.dataset?.day, step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (!day || !step) return;
    event.preventDefault();
    const value = shift(day, step);
    if (value.slice(0, 7) !== draft.month) { draft.month = value.slice(0, 7); renderDates(); }
    const button = $(`[data-day="${value}"]`, dialog);
    $$('[data-day]', dialog).forEach(node => { node.tabIndex = node === button ? 0 : -1; });
    button.focus({ preventScroll: true });
  }
  function renderPeople() {
    $('#newTripGuest').placeholder = matchMedia('(min-width: 768px)').matches ? '이름 입력' : '정산에만 쓸 이름도 괜찮아요';
    const names = [...new Set([...draft.met.keys(), ...draft.added])], shown = names.filter((name, index) => index < 5 || draft.chosen.has(name));
    const row = (name, index, note) => { const on = draft.chosen.has(name); return `<button type="button" class="tk-btn" data-guest="${text(name)}" aria-pressed="${on}">${K.face(index + 1, 44)}<span><b>${text(name)}</b><small>${text(note)}</small></span>${K.check(on, 28)}</button>`; };
    $('#newTripPeople').innerHTML = `<div class="is-me">${K.face(0, 44)}<span><b>${text(accountName())}</b><small>나, 여행장</small></span><em>${ic('star', 19, 'yellow')}여행장</em></div>${shown.map((name, index) => row(name, index, draft.met.get(name) || '정산에 쓸 이름')).join('')}`;
  }
  function addGuest() {
    const input = $('#newTripGuest'), name = input.value.trim(), error = $('#newTripGuestError');
    if (!name) return;
    if (known.has(name) || name === accountName() || draft.added.includes(name) || draft.chosen.has(name)) { error.textContent = '이미 있는 이름'; return; }
    if (!draft.met.has(name)) draft.added.push(name);
    draft.chosen.add(name); input.value = ''; error.textContent = ''; $('[data-form="guest"]').hidden = true;
    renderPeople(); input.focus({ preventScroll: true });
  }
  function renderCopy() {
    const button = $('#newTripCopy'), { from } = draft;
    button.closest('.tf-block').hidden = !from;
    if (!from) return;
    const title = `${S().city(from.trip)}${desk.matches ? '' : ' 여행'}에서 가져오기`, parts = [from.items?.length && `일정 ${from.items.length}개`, from.packing.length && `준비물 ${from.packing.length}개`, from.names.length && `멤버 ${from.names.length}명`].filter(Boolean);
    button.setAttribute('aria-checked', String(draft.copy));
    button.setAttribute('aria-label', `${title}, ${parts.join(', ')}`);
    button.innerHTML = `${ic('copy', 26, 'yellow')}<span><b>${text(title)}</b><small>${desk.matches ? `${from.items?.length ? `<i>${ic('cal', 18, 'sky')}${from.items.length}</i>` : ''}${from.packing.length ? `<i>${ic('pack', 18, 'orange')}${from.packing.length}</i>` : ''}${from.names.length ? `<i>${ic('user', 18, 'pink')}${from.names.length}</i>` : ''}` : text(from.items ? parts.join(' · ') : parts.length > 1 ? `준비물 ${from.packing.length}개와 멤버 ${from.names.length}명` : parts[0])}</small></span>${K.toggle(draft.copy)}`;
  }
  function renderStep() {
    dialog.dataset.step = String(draft.step);
    dialog.dataset.mode = draft.mode;
    $('.tf-count', dialog).textContent = `${draft.step} / 3`;
    $$('.tf-steps i', dialog).forEach((bar, index) => bar.classList.toggle('is-on', index < draft.step));
    $$('.tf-modes button', dialog).forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === draft.mode)));
    const next = $('.tf-next', dialog);
    next.textContent = draft.step === 1 ? '다음: 날짜 고르기' : '다음: 함께 갈 사람';
    next.disabled = draft.step === 1 && !draft.place;
  }
  function renderAll() { renderCover(); renderDates(); renderPeople(); renderCopy(); renderStep(); }
  function go(step) {
    draft.step = step; $('#newTripError').textContent = ''; renderStep(); dialog.scrollTop = 0;
    const target = step === 2 ? $('#newTripModalTitle') : $(`.tf-block[data-step="${step}"] .tf-ask`, dialog);
    target.focus({ preventScroll: true });
  }
  function next() { if (draft.step === 1 && !draft.place) { places.input.focus(); return; } go(Math.min(3, draft.step + 1)); }
  function click(event) {
    if (saving) return;
    const button = event.target.closest('button');
    if (!button) return;
    const { form, month: add, day, guest, mode } = button.dataset;
    if (form === 'close') dialog.close();
    else if (form === 'back') { if (draft.step === 1 || desk.matches) dialog.close(); else go(draft.step - 1); }
    else if (form === 'next') next();
    else if (form === 'guest') addGuest();
    else if (mode) { if (mode !== draft.mode) { draft.mode = mode; places.setMode(mode); cash.set(mode === 'overseas' ? 'JPY' : 'KRW'); renderCover(); renderStep(); } }
    else if (add) { draft.month = month(`${draft.month}-01`, Number(add)); renderDates(); $(`[data-month="${add}"]`, dialog).focus({ preventScroll: true }); }
    else if (day) pickDay(day);
    else if (guest !== undefined) {
      if (draft.chosen.has(guest)) draft.chosen.delete(guest); else draft.chosen.add(guest);
      renderPeople(); $$('[data-guest]', dialog).find(node => node.dataset.guest === guest)?.focus({ preventScroll: true });
    } else if (button.id === 'newTripCopy') {
      draft.copy = !draft.copy;
      draft.from.names.forEach(name => { if (draft.copy) draft.chosen.add(name); else draft.chosen.delete(name); });
      renderCopy(); renderPeople();
    }
  }
  async function submit() {
    if (saving) return;
    const error = (message, target, step) => { if (!desk.matches && step && draft.step !== step) go(step); $('#newTripError').textContent = message; target?.focus({ preventScroll: false }); };
    if ($('#newTripGuest').value.trim()) { addGuest(); if ($('#newTripGuest').value) return; }
    if (!draft.place) return error('목적지 선택', places.input, 1);
    const wallet = cash.value();
    if (!(wallet.rate > 0)) return error('환율을 0보다 크게 입력', cash.rate, 3);
    const button = $('.tf-submit', dialog), overseas = draft.mode === 'overseas';
    saving = true; button.disabled = true; $('#newTripForm').setAttribute('aria-busy', 'true'); $('#newTripError').textContent = '';
    let created = false;
    try {
      created = await storage().createNewTrip({
        tripName: $('#newTripNameInput').value.trim() || `${draft.place.city} 여행`.slice(0, 28), travelMode: draft.mode, ...draft.place, startDate: draft.start, endDate: draft.end, coverColor: draft.color,
        ...(overseas ? { currencyCode: wallet.code, ...(wallet.touched ? { exchangeRate: wallet.rate } : {}) } : {}),
        ...(draft.copy && draft.from.packing.length ? { packingList: draft.from.packing.map(item => ({ id: createId(), name: String(item.name).trim(), checked: false })) } : {}),
        ...(draft.copy && draft.from.items?.length ? { itineraryItems: draft.from.items.map(({ day, ...item }) => { const date = shift(draft.start, day); return { ...item, id: createId(), date: date <= draft.end ? date : '', createdAt: Date.now() }; }) } : {}),
        companions: [...draft.chosen].map(name => ({ id: createId(), name, individualSpent: 0 })),
      });
    } catch (_) { created = false; }
    finally { saving = false; button.disabled = false; $('#newTripForm').setAttribute('aria-busy', 'false'); }
    if (created === false) { $('#newTripError').textContent = '여행 저장 실패. 입력 내용 유지'; return; }
    dialog.close();
    design().navigate('overview');
    showToast('새 여행 추가');
  }

  /* Trip details: a sheet over whichever screen asked for it. */
  let sheet, target, purse, form = null, editing = '', editSaving = false;
  const isEditing = () => Boolean(editing && editing === state.id);
  function setupEdit() {
    sheet = window.TripLog.ui.dialog.create({ id: 'rdTripEdit', className: 'tk-sheet tl-dialog tf-edit', labelledBy: 'rdTripEditTitle', dismissOutside: true, onClose: () => { editing = ''; form = null; }, markup: `
      <div class="tk-grabber" aria-hidden="true"></div>
      <header class="tk-sheet-head"><h1 id="rdTripEditTitle" tabindex="-1">여행 정보</h1><button type="button" class="tk-btn tk-close" data-edit="close" aria-label="닫기">${ic('x', 22)}</button></header>
      <form id="rdTripEditForm" novalidate autocomplete="off"><div class="te-cover"><div class="te-preview"></div><div class="tf-paint"><span>표지 색</span>${swatches()}</div></div>
      <div class="te-fields"><div id="rdTripEditName"></div>
        <div class="tf-field te-place"><span>목적지</span><button type="button" class="tk-btn tk-box" data-edit="place" aria-expanded="false" aria-controls="rdTripEditPlaces">${ic('pin', 20, 'pink')}<span></span>${ic('down', 16)}</button><div id="rdTripEditPlaces" hidden></div></div>
        <div id="rdTripEditDates"></div>
        <div class="tf-field"><span>여행 방식</span>${modes}</div>
        <div class="te-money">${money('rdTripEdit')}<p>기존 지출 금액 유지</p></div>
        <p class="tf-error" id="rdTripEditError" role="alert"></p><button type="submit" class="tk-btn tk-primary" id="rdTripSave">저장</button></div></form>` });
    const mount = (selector, host, title, className) => { const field = $(selector).closest('label'); field.hidden = false; field.className = `tf-field ${className}`; $('span', field).textContent = title; $(host).appendChild(field); };
    mount('#tripNameInput', '#rdTripEditName', '여행 이름', 'te-name');
    mount('#startDateInput', '#rdTripEditDates', '가는 날', 'te-date'); mount('#endDateInput', '#rdTripEditDates', '오는 날', 'te-date');
    $$('.custom-date-button', sheet).forEach(button => button.insertAdjacentHTML('afterbegin', ic('cal', 20, 'pink')));
    target = window.TripLog.features.home.tripPlaces.create($('#rdTripEditPlaces'), { onChange: (place, typing) => { if (!form || typing) return; form.place = place; if (place) { purse.follow(place.countryCode, form.mode); openPlaces(false); $('[data-edit="place"]').focus({ preventScroll: true }); } renderEdit(); } });
    purse = createMoney('rdTripEdit', sheet);
    colorKeys(sheet, color => { form.color = color; form.colored = true; renderEdit(); });
    els.tripNameInput.addEventListener('input', () => { if (form) renderEdit(); });
    els.startDateInput.addEventListener('change', () => { if (!form) return; if (els.endDateInput.value < els.startDateInput.value) { els.endDateInput.value = els.startDateInput.value; syncCustomDatePicker(els.endDateInput); } renderEdit(); });
    sheet.addEventListener('click', event => {
      const button = event.target.closest('[data-edit],[data-mode]');
      if (!button || editSaving) return;
      if (button.dataset.edit === 'close') sheet.close();
      else if (button.dataset.edit === 'place') { openPlaces($('#rdTripEditPlaces').hidden); if (!$('#rdTripEditPlaces').hidden) target.input.focus({ preventScroll: true }); }
      else if (button.dataset.mode && button.dataset.mode !== form.mode) { form.mode = button.dataset.mode; form.place = null; target.setMode(form.mode); purse.set(form.mode === 'overseas' ? 'JPY' : 'KRW'); openPlaces(true); renderEdit(); }
    });
    sheet.addEventListener('cancel', event => { if (editSaving) event.preventDefault(); });
    $('#rdTripEditForm').addEventListener('submit', event => { event.preventDefault(); save(); });
    desk.addEventListener('change', () => { if (form) renderEdit(); });
  }
  function openPlaces(open) { $('#rdTripEditPlaces').hidden = !open; $('[data-edit="place"]').setAttribute('aria-expanded', String(open)); }
  function renderEdit() {
    const trip = { ...state, ...(form.place || { city: '', country: '', countryCode: '' }), travelMode: form.mode, tripName: els.tripNameInput.value.trim() || '새로운 여행', startDate: els.startDateInput.value, endDate: els.endDateInput.value, coverColor: form.color };
    $('.te-preview', sheet).innerHTML = K.passportCover({ color: form.color, width: innerWidth >= 960 ? 204 : 104, city: S().coverCity(trip), name: S().shortName(trip), date: S().startText(trip), art: S().scene(trip) });
    $('.te-cover', sheet).style.setProperty('--tone', K.C[form.color]);
    syncColors(sheet, form.color);
    $('[data-edit="place"] > span', sheet).textContent = form.place ? [form.place.city, form.place.country].filter(Boolean).join(', ') || '목적지 미정' : '목적지 고르기';
    $$('.tf-modes button', sheet).forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === form.mode)));
    sheet.dataset.mode = form.mode;
  }
  async function edit(id) {
    if (sheet.open || !library().trips().some(trip => trip.id === id) && id !== state.id) return;
    const returnFocus = document.activeElement;
    if (id !== state.id && await storage().switchTrip(id) === false || state.id !== id) return;
    if (!design().canEditTripSettings()) { showToast('보기 전용 여행'); return; }
    editing = id;
    form = { mode: state.travelMode === 'overseas' ? 'overseas' : 'domestic', place: { city: state.city || '', country: state.country || '', countryCode: state.countryCode || '' }, color: K.tone(state), colored: false };
    els.tripNameInput.value = state.tripName || ''; els.startDateInput.value = state.startDate; els.endDateInput.value = state.endDate;
    syncCustomDatePicker(els.startDateInput); syncCustomDatePicker(els.endDateInput);
    target.set({ mode: form.mode, ...form.place }); openPlaces(false);
    purse.set(form.mode === 'overseas' ? state.currencyCode : 'KRW', form.mode === 'overseas' ? state.exchangeRate : 1);
    $('#rdTripEditError').textContent = '';
    renderEdit();
    window.TripLog.ui.dialog.open(sheet, { returnFocus: returnFocus?.isConnected ? returnFocus : null });
    sheet.scrollTop = 0;
  }
  async function save() {
    if (!isEditing() || editSaving) return;
    const id = state.id, tripName = els.tripNameInput.value.trim(), startDate = els.startDateInput.value, endDate = els.endDateInput.value, wallet = purse.value();
    const error = (message, node) => { $('#rdTripEditError').textContent = message; node?.focus(); };
    if (!tripName) return error('여행 이름 입력', els.tripNameInput);
    if (!form.place) { openPlaces(true); return error('목적지 선택', target.input); }
    if (!startDate || !endDate || startDate > endDate) return error('여행 시작일과 종료일 확인');
    if (!(wallet.rate > 0)) return error('환율을 0보다 크게 입력', purse.rate);
    const overseas = form.mode === 'overseas', changes = { tripName, startDate, endDate };
    const moved = form.mode !== state.travelMode || form.place.city !== (state.city || '') || form.place.countryCode !== (state.countryCode || '');
    if (form.colored) changes.coverColor = form.color;
    if (moved) Object.assign(changes, { travelMode: form.mode, ...form.place });
    if (form.mode !== state.travelMode || wallet.code !== state.currencyCode || wallet.touched) {
      const currency = getCurrencyMeta(overseas ? wallet.code : 'KRW');
      Object.assign(changes, { currencyCode: currency.code, currencySymbol: currency.symbol, currencyUnit: currency.unit, exchangeBase: currency.rateBase,
        exchangeRate: overseas ? wallet.rate : 1, exchangeRateSource: !overseas ? '국내 원화' : wallet.touched ? '수동 입력' : '국가 기본값', exchangeRateUpdatedAt: '' });
      // A rate still being fetched for the old choice must not replace this one.
      exchangeRateFetchToken++;
    }
    if (moved || changes.currencyCode) changes.currencyAutoMatchedCountryCode = overseas ? String(form.place.countryCode || form.place.country).trim().toUpperCase() : 'KR';
    Object.assign(state, changes);
    const dates = getTripDays().map(day => day.date);
    if (!isPreTripExpenseDate(state.selectedDate) && !dates.includes(state.selectedDate)) state.selectedDate = startDate;
    if (state.selectedItineraryDate !== 'all' && !dates.includes(state.selectedItineraryDate)) state.selectedItineraryDate = startDate;
    if (!dates.includes(state.lastActiveItineraryDate)) state.lastActiveItineraryDate = startDate;
    if (changes.currencyCode) syncCurrencyControlsFromPreferred();
    editSaving = true; $('#rdTripSave').disabled = true;
    let saved = false;
    try { saved = await saveAndRender(); } finally { editSaving = false; $('#rdTripSave').disabled = false; }
    if (state.id !== id) return;
    if (!saved) return error('저장 실패. 저장 상태를 확인하고 다시 시도');
    sheet.close();
    showToast('여행 정보 수정');
  }
  function setup() { if (dialog) return; setupNew(); setupEdit(); }
  const cancelEdit = () => { if (sheet?.open) sheet.close(); editing = ''; form = null; };
  window.TripLog.register('features.home.tripForm', { setup, create, edit, isEditing, cancelEdit });
})();
