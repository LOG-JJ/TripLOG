(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const { text } = window.TripLog.ui.markup;
  const K = window.TripLog.ui.kit, { ic, C } = K;
  const design = () => window.TripLog.features.redesign.workspace;
  const companion = () => window.TripLog.features.travelCompanion;
  const pretrip = '__pretrip__';
  const items = [
    ['expense', '지출', 'yellowL'], ['receipt', '영수증', 'orangeL'], ['plan', '일정', 'pinkL'], ['booking', '예약', 'mintL'], ['pack', '준비물', 'skyL'],
  ];
  let dialog, input, scope = '', date = '', draft = null, saving = false, last = null;
  const account = () => window.TripLog.sync.controller.getAccount()?.id || 'device';
  const currentScope = () => `${account()}|${state.id}`;

  function pouch() {
    // The zipper stretches with the sheet; only its pull keeps a fixed size.
    return `<div class="qa-pouch"><div class="qa-zip" aria-hidden="true"><i></i><svg class="tk-svg" width="50" height="18" viewBox="0 0 50 18" fill="${C.pink}" stroke="${C.ink}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M1 1h13a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4H1z"/><path d="M18 8.500h5" stroke-width="2.500"/><rect x="22" y="3" width="25" height="11" rx="5.500"/><circle cx="41" cy="8.500" r="1.600" fill="${C.ink}"/></svg></div>
      <div class="qa-cells">${items.map(([key, label, tone]) => `<button type="button" class="tk-btn" data-quick="${key}" style="--qa-tone:${C[tone]}"><img src="src/assets/quick-add/${key}.webp" alt="" width="60" height="60"><span>${label}</span></button>`).join('')}</div></div>`;
  }
  function setup() {
    if (dialog) return;
    dialog = window.TripLog.ui.dialog.create({ id: 'tlQuickAdd', className: 'tk-sheet qa-sheet', dismissOutside: true, fallbackFocus: () => $('.rd-fab'), markup: `
      <div class="tk-grabber" aria-hidden="true"></div>
      <header class="tk-sheet-head"><h1 id="tlQuickAddTitle" class="tk-num" tabindex="-1" aria-label="빠른 추가">ADD</h1>
        <label class="qa-date">${ic('cal', 20, 'yellow')}<b></b>${ic('down', 15)}<select data-native aria-label="넣을 날짜"></select></label>
        <button type="button" class="tk-btn tk-close" data-quick="close" aria-label="닫기">${ic('x', 22)}</button></header>
      <form class="qa-form" autocomplete="off">
        <div class="qa-line">${ic('spark', 24, 'yellow')}<input id="tlQuickLine" type="text" maxlength="160" enterkeyhint="done" aria-label="한 줄로 지출 적기" aria-describedby="tlQuickError"><button type="button" class="tk-btn" data-quick="clear" aria-label="지우기" hidden>${ic('x', 19)}</button></div>
        <p id="tlQuickError" class="qa-error" role="alert" hidden></p>
        <div class="qa-result" hidden><div class="qa-slip"></div>
          <div class="qa-actions"><button type="button" class="tk-btn tk-white" data-quick="detail">자세히</button><button type="submit" class="tk-btn tk-primary">${ic('check', 20)}저장</button></div></div>
      </form>
      ${pouch()}
      <div class="qa-foot"><div class="qa-recent" role="status"></div><button type="button" class="tk-btn qa-search" data-quick="search">${ic('search', 21)}<span></span>${ic('right', 16, '', 'sub')}</button></div>` });
    input = $('#tlQuickLine');
    input.addEventListener('input', update);
    dialog.querySelector('select').addEventListener('change', event => { date = event.target.value; renderDate(); });
    dialog.querySelector('form').addEventListener('submit', save);
    dialog.addEventListener('click', choose);
    const viewport = window.visualViewport;
    const fit = () => {
      if (!dialog.open) return;
      const hidden = viewport ? Math.max(0, innerHeight - viewport.height - viewport.offsetTop) : 0;
      dialog.style.setProperty('--sheet-keyboard', `${hidden > 60 ? Math.round(hidden) : 0}px`);
      dialog.style.setProperty('--sheet-view', `${Math.round(viewport?.height || innerHeight)}px`);
      const slip = dialog.querySelector('.qa-slip');
      if (draft && slip.clientWidth !== slipWidth) renderSlip();
    };
    viewport?.addEventListener('resize', fit); viewport?.addEventListener('scroll', fit); window.addEventListener('resize', fit);
    dialog.fit = fit;
  }

  const days = () => companion().model.days(state);
  function renderDate() {
    const year = String(new Date().getFullYear());
    dialog.querySelector('.qa-date b').textContent = date === pretrip ? '여행 전' : K.shortDate(date, year);
  }
  function renderDates() {
    const all = days(), year = String(new Date().getFullYear());
    dialog.querySelector('select').innerHTML = `<option value="${pretrip}">여행 전</option>${all.map((day, index) => `<option value="${day}">DAY ${index + 1}, ${K.shortDate(day, year)}</option>`).join('')}`;
    dialog.querySelector('select').value = date;
    renderDate();
  }
  function defaultDate() {
    const model = companion().model, all = days(), today = model.dateInZone(model.defaultZone(state) || undefined);
    return all.includes(today) ? today : !all.length || today < all[0] ? pretrip : all.at(-1);
  }
  // An example in the words of this trip, such as "라멘 3400엔 지민이 냄".
  function hint() {
    const code = tripCurrency().code, other = roster()[1]?.name || '', tail = other.charCodeAt(other.length - 1) - 0xac00, particle = tail >= 0 && tail < 11172 && tail % 28 ? '이' : '가';
    return `라멘 ${({ KRW: '12000', JPY: '3400' })[code] || 20}${getCurrencyMeta(code).unit}${other && other.length < 6 ? ` ${other}${particle} 냄` : ''}`;
  }
  function open({ line = '', type = false } = {}) {
    if (!dialog || dialog.open) return;
    if (scope !== currentScope()) { scope = currentScope(); last = null; }
    date = defaultDate();
    input.value = line;
    input.placeholder = hint();
    const phone = matchMedia('(max-width: 767px)').matches;
    renderDates(); renderRecent();
    window.TripLog.ui.dialog.open(dialog, { focusTitle: phone && !line && !type });
    if (!phone || line || type) input.focus({ preventScroll: true });
    dialog.fit(); update();
  }

  // The settlement roster owns payer keys; faces follow the same order.
  const roster = () => getSettlementMembers();
  function selfKey() {
    const mine = window.TripLog.features.collaboration.tripCollaboration.getCurrentAccount(), team = window.TripLog.features.collaboration.tripCollaboration.getTripMembers();
    const index = team.findIndex(member => mine?.id && member.id === mine.id);
    return index > 0 ? roster().find(member => member.name === team[index].name)?.key || 'leader' : 'leader';
  }
  const tripCurrency = () => state.travelMode === 'overseas' ? getPreferredCurrencyMeta() : getCurrencyMeta('KRW');
  function convert(amount, code) {
    const currency = getCurrencyMeta(code);
    if (code === 'KRW') return { currency, rate: 1, won: Math.round(amount) };
    const saved = code === state.currencyCode && Number(state.exchangeRate) > 0 ? Number(state.exchangeRate) : 0;
    const rate = saved || getDefaultExchangeRateForCurrency(code), base = saved ? Number(state.exchangeBase) || currency.rateBase || 1 : currency.rateBase || 1;
    return { currency: { ...currency, rateBase: base }, rate, won: Math.round(amount * rate / base) };
  }
  let slipWidth = 0;
  function renderSlip() {
    const host = dialog.querySelector('.qa-slip'), big = host.clientWidth > 440, width = Math.max(240, host.clientWidth - (big ? 45 : 32)), height = big ? 156 : 143, team = roster();
    slipWidth = host.clientWidth;
    const { won, currency } = convert(draft.amount, draft.currency), foreign = draft.currency !== 'KRW';
    const main = foreign ? `${currency.symbol}${draft.amount.toLocaleString('en-US')}` : formatWon(Math.round(draft.amount));
    const payer = team.findIndex(member => member.key === (draft.payerKey || 'leader')), name = team[payer]?.name || '나';
    const model = companion().model, zone = model.defaultZone(state);
    const time = new Intl.DateTimeFormat('en-GB', { timeZone: zone || undefined, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
    const title = draft.description || draft.category;
    host.innerHTML = `<div class="qa-slip-paper${big ? ' is-big' : ''}" style="width:${width + 24}px;height:${height + 6}px" role="img" aria-label="${text(`${title}, ${draft.category}, ${main}${foreign ? `, ${formatWon(won)}` : ''}, ${name} 결제, ${team.length}명 균등`)}"><i></i><div style="width:${width}px;height:${height}px">${K.receiptPaper(width, height + 12)}
      <div class="qa-slip-main">${K.categoryTile(draft.category, big ? 52 : 44)}<strong>${text(title)}</strong><span><b class="tk-num" style="--fit:${Math.min(big ? 36 : 30, Math.floor((width - (big ? 190 : 140)) / Math.max(1, K.advance(main, 1))))}px">${text(main)}</b>${foreign ? `<small>${formatWon(won)}</small>` : ''}</span></div>
      <div class="qa-slip-info"><span>${ic('wallet', 20, 'yellow')}${K.face(payer, 26)}</span><span>${ic('pie', 20, 'mint')}${K.faces(team.length, 26, 4)}</span><span>${ic('clock', 20, 'sky')}${time}</span></div></div></div>`;
  }
  function update() {
    const value = input.value.trim(), writing = Boolean(value);
    showError('');
    draft = writing ? window.TripLog.features.quickAdd.lineParser.parse(value, { currency: tripCurrency().code, members: roster(), self: selfKey(), fallbackCategory: getDefaultExpenseCategory() }) : null;
    if (draft && !(draft.amount > 0)) draft.amount = 0;
    dialog.classList.toggle('is-line', writing);
    dialog.querySelector('[data-quick="clear"]').hidden = !writing;
    dialog.querySelector('.qa-result').hidden = !writing;
    dialog.querySelector('.qa-search').hidden = !writing;
    dialog.querySelector('.qa-search span').textContent = draft?.description ? `${draft.description} 검색` : '검색';
    if (writing) renderSlip();
  }
  function showError(message) { const node = $('#tlQuickError'); node.textContent = message; node.hidden = !message; }
  // The newest expense of this trip; one just added here wins over older ones.
  const recent = () => state.entries.find(row => last && row.id === last) || state.entries.reduce((newest, row) => !newest || (Number(row.createdAt) || 0) >= (Number(newest.createdAt) || 0) ? row : newest, null);
  function renderRecent() {
    const host = dialog.querySelector('.qa-recent'), entry = recent();
    if (!entry) { host.innerHTML = ''; return; }
    const amount = isForeignEntry(entry) && entry.currency !== 'KRW' ? `${getEntryCurrency(entry).symbol}${Number(entry.foreignAmount).toLocaleString('en-US')}` : formatWon(entry.amount);
    host.innerHTML = `${K.categoryTile(entry.category, 36)}<strong>${text(entry.description)}</strong><b>${text(amount)}</b>${design().canEditTripSettings() ? `<button type="button" class="tk-btn" data-quick="undo" data-id="${text(entry.id)}" aria-label="${text(entry.description)} 취소">${ic('undo', 18)}취소</button>` : ''}`;
  }

  async function save(event) {
    event.preventDefault();
    if (saving || !draft) return;
    if (scope !== currentScope()) { dialog.close(); showToast('여행이 바뀌어 저장 안 함'); return; }
    if (!design().canEditTripSettings()) return showError('보기 권한만 있는 여행');
    if (!(draft.amount > 0)) { showError('금액을 함께 입력'); input.focus(); return; }
    const { won, currency, rate } = convert(draft.amount, draft.currency), overseas = state.travelMode === 'overseas' || draft.currency !== 'KRW', tripId = state.id;
    if (!(won > 0)) { showError('금액 확인 필요'); return; }
    const entry = {
      id: createId(), date, category: draft.category, description: draft.description || draft.category, amount: won, note: '',
      paymentMethod: draft.paymentMethod || DEFAULT_PAYMENT_METHOD, mode: overseas ? 'overseas' : 'domestic',
      currency: overseas ? currency.code : '', currencySymbol: overseas ? currency.symbol : '', currencyUnit: overseas ? currency.unit : '',
      exchangeBase: overseas ? currency.rateBase : 1, foreignAmount: overseas ? draft.amount : 0, exchangeRate: overseas ? rate : 0,
      createdAt: Date.now(), paymentDate: window.TripLog.features.redesign.model.localDate(), payerKey: draft.payerKey || 'leader',
    };
    const previous = state.entries;
    saving = true;
    try {
      state.entries = [...previous, entry];
      if (!await saveAndRender()) {
        if (state.id === tripId) { state.entries = previous; window.TripLog.features.render.main.render(); }
        showError('기기에 저장하지 못함'); return;
      }
      if (state.id !== tripId) { dialog.close(); return; }
      last = entry.id; input.value = ''; update(); renderRecent();
      input.blur(); dialog.querySelector('[data-quick="undo"]')?.focus({ preventScroll: true });
    } finally { saving = false; }
  }
  // The full form keeps ownership of advanced fields, so hand it the draft.
  function openDetail() {
    const current = draft, sheet = window.TripLog.features.expenses.sheet; dialog.close();
    sheet.open({ prefill: { date, ...(date === pretrip ? { paymentDate: window.TripLog.features.redesign.model.localDate() } : {}), ...(current ? { description: current.description, category: current.category, method: current.paymentMethod, payer: current.payerKey, amount: current.amount || '', code: current.currency, ...(current.amount && current.currency !== 'KRW' ? { rate: convert(current.amount, current.currency).rate } : {}) } : {}) } });
  }
  async function choose(event) {
    const action = event.target.closest('[data-quick]')?.dataset.quick;
    if (!action) return;
    if (action === 'close') { dialog.close(); return; }
    if (action === 'clear') { input.value = ''; update(); input.focus(); return; }
    if (action === 'undo') {
      const id = event.target.closest('[data-id]')?.dataset.id, entry = id && findEntry(id), trip = state.id;
      if (!entry) return;
      // An older record may matter to others, so ask before removing it.
      if (id !== last && !await window.TripLog.ui.confirmation.ask({ kind: 'expense', subject: `${entry.description || '지출'} · ${formatWon(entry.amount)}`, message: state.itineraryItems.some(item => item.expenseId === id) ? '연결된 일정은 유지됨' : '' })) return;
      if (trip === state.id && await deleteEntry(id)) { last = null; renderRecent(); showToast('지출 취소'); input.focus({ preventScroll: true }); }
      return;
    }
    const query = draft?.description || '';
    if (action === 'search') { dialog.close(); window.TripLog.features.search.workspace.open({ query }); return; }
    if (action === 'detail') { openDetail(); return; }
    if (action === 'expense') { draft = null; openDetail(); return; }
    if (action === 'receipt') { draft = null; dialog.close(); window.TripLog.features.expenses.receipt.open(); return; }
    const day = days().includes(date) ? date : days()[0] || state.startDate;
    dialog.close();
    if (action === 'plan') {
      state.selectedItineraryDate = state.lastActiveItineraryDate = day;
      design().navigate('itinerary', { date: day }); saveAndRender();
      window.TripLog.features.itinerary.workspace.show();
    }
    if (action === 'booking') companion().workspace.addReservation();
    if (action === 'pack') companion().tools.open('packing');
  }
  // Called after a new expense is stored from the full form.
  function noteAdded(id) { if (scope !== currentScope()) scope = currentScope(); last = id; }
  function close() { if (dialog?.open) dialog.close(); }
  window.TripLog.register('features.quickAdd.workspace', { setup, open, hint, defaultDate, close, noteAdded });
})();
