(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const { text } = window.TripLog.ui.markup;
  const K = window.TripLog.ui.kit, { ic } = K;
  const M = () => window.TripLog.features.travelCompanion.model;
  const S = () => window.TripLog.features.search.model;
  const limit = 20;
  let dialog, input, scope = 'trip', found = null;

  function setup() {
    if (dialog) return;
    dialog = window.TripLog.ui.dialog.create({ id: 'tlSearch', className: 'tk-page sr-dialog', dismissOutside: true, fallbackFocus: () => $('.hd-search'), markup: `
      <h1 id="tlSearchTitle" class="tk-sr" tabindex="-1">검색</h1>
      <header class="sr-head" role="search"><button type="button" class="tk-btn sr-back" data-search="close" aria-label="뒤로">${ic('left', 22)}</button>
        <div class="sr-field">${ic('search', 27, 'yellow')}<input id="tlSearchInput" type="search" maxlength="80" enterkeyhint="search" autocomplete="off" aria-label="일정, 예약, 지출 검색" aria-controls="tlSearchResults"><button type="button" class="tk-btn" data-search="clear" aria-label="지우기" hidden>${ic('x', 18)}</button></div>
        <button type="button" class="tk-btn sr-close" data-search="close" aria-label="닫기">${ic('x', 22)}</button></header>
      <div class="sr-body"><div class="sr-scope" role="group" aria-label="검색할 여행"><button type="button" class="tk-btn tk-chip" data-search="trip"></button><button type="button" class="tk-btn tk-chip" data-search="all">전체 여행</button></div>
        <p class="tk-sr" id="tlSearchCount" role="status" aria-live="polite"></p><div id="tlSearchResults"></div></div>` });
    input = $('#tlSearchInput');
    input.addEventListener('input', render);
    input.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); dialog.querySelector('[data-hit]')?.focus(); } });
    dialog.addEventListener('click', choose);
  }
  function open({ query = '' } = {}) {
    if (!dialog || dialog.open) return;
    scope = 'trip'; input.value = query;
    window.TripLog.ui.dialog.open(dialog, { focusTitle: false });
    render(); input.focus({ preventScroll: true });
  }
  function trips() {
    if (scope === 'trip') return [state];
    return [state, ...window.TripLog.features.home.tripLibrary.trips().filter(trip => trip.id !== state.id)];
  }
  const hi = value => { const [before, match, after] = S().mark(value, input.value); return `${text(before)}${match ? `<mark>${text(match)}</mark>` : ''}${text(after)}`; };
  function day(value, trip) { return value === '__pretrip__' ? '여행 전' : K.shortDate(value, String(trip.startDate || '').slice(0, 4)); }
  const weekday = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? '일월화수목금토'[new Date(`${value}T00:00:00Z`).getUTCDay()] : '';
  // Phones name the weekday and the head count; wide rows show an icon instead.
  const phone = value => value ? `<span class="sr-phone">${text(value)}</span>` : '';
  function hit(kind, index, { picture, title, detail, weekday = '', time = '', guests = 0, side = '', copy = '', more = '', trip }) {
    const other = trip.id !== state.id ? trip.tripName || '새로운 여행' : '';
    return `<div class="sr-hit"><button type="button" class="tk-btn" data-hit="${kind}" data-index="${index}"><i>${picture}</i><span><strong>${title}</strong><small>${text(detail)}${phone(weekday ? ` ${weekday}` : '')}${time ? ` ${text(time)}` : ''}${phone(more)}${phone(guests ? `${copy ? ', ' : ''}${guests}명` : '')}${other ? text(`${detail ? ', ' : ''}${other}`) : ''}</small></span>${guests ? `<span class="sr-wide sr-guests">${ic('user', 19, 'pink')}${guests}</span>` : ''}${side}<span class="sr-go${copy ? ' is-copy' : ''}">${ic('right', 16, '', 'sub')}</span></button>${copy ? `<button type="button" class="tk-btn sr-copy" data-search="copy" data-code="${text(copy)}" aria-label="예약번호 복사">${ic('copy', 22)}</button>` : ''}</div>`;
  }
  function group(label, unit, rows, draw) {
    if (!rows.length) return '';
    return `<section><h2>${label} <span>${rows.length}<span class="sr-phone">${unit}</span></span></h2>${rows.slice(0, limit).map(draw).join('')}${rows.length > limit ? `<p class="sr-rest">+${rows.length - limit}</p>` : ''}</section>`;
  }
  const bookingIcon = { transport: ['train', 'sky'], stay: ['bed', 'lilac'], activity: ['ticket', 'mint'], other: ['ticket', 'yellow'] };
  function render() {
    const query = input.value.trim();
    dialog.querySelector('[data-search="clear"]').hidden = !input.value;
    dialog.querySelectorAll('.tk-chip').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.search === scope)));
    dialog.querySelector('.tk-chip[data-search="trip"]').innerHTML = `<span class="sr-phone">현재 여행</span><span class="sr-wide">${text(state.city || '현재 여행')}</span>`;
    const host = $('#tlSearchResults');
    if (!query) { found = null; host.innerHTML = ''; $('#tlSearchCount').textContent = ''; return; }
    found = S().find(trips(), query, M().reservations);
    const count = found.plans.length + found.bookings.length + found.expenses.length;
    $('#tlSearchCount').textContent = `검색 결과 ${count}개`;
    host.innerHTML = group('일정', '곳', found.plans, ({ row, trip }, index) => {
      const art = window.TripLog.shared.itineraryArt.resolve(row, trip);
      return hit('plans', index, { trip, picture: `<img src="${text(art.src)}" data-art-fallback="${text(art.fallbackSrc || '')}" alt="" width="74" height="43">`, title: hi(row.place || '장소 미정'), detail: day(row.date, trip), weekday: weekday(row.date), time: row.time });
    }) + group('예약', '건', found.bookings, ({ row, trip }, index) => {
      const [icon, tone] = bookingIcon[row.type] || bookingIcon.other;
      return hit('bookings', index, { trip, picture: K.tile(row.transportKind === 'flight' ? 'plane' : icon, tone, 42, 12), title: hi(row.title), detail: row.reference || (row.guests ? '' : day(row.date, trip)), guests: Number(row.guests) || 0, copy: row.reference });
    }) + group('지출', '건', found.expenses, ({ row, trip }, index) => hit('expenses', index, { trip, picture: K.categoryTile(row.category, 42), title: hi(row.description || row.category), detail: row.date === '__pretrip__' ? day(row.paymentDate, trip) : day(row.date, trip), more: row.date === '__pretrip__' ? ' 미리 결제' : '', side: `<b>${formatWon(row.amount)}</b>` }))
      + (count ? '' : `<p class="sr-empty">${ic('search', 34, 'yellow')}<strong>검색 결과 없음</strong></p>`)
      + `<section class="sr-shortcut"><h2>바로가기</h2><button type="button" class="tk-btn" data-search="expense"><i class="sr-phone">${K.tile('receipt', 'yellow', 42, 12)}</i><i class="sr-wide">${ic('plus', 20)}</i><span><strong><span class="sr-phone">${hi(query)}</span><span class="sr-wide">${text(query)}</span> 지출 추가</strong><small class="sr-phone">${text(day(window.TripLog.features.quickAdd.workspace.defaultDate(), state))}</small></span><i class="sr-phone">${ic('right', 16, '', 'sub')}</i><i class="sr-wide">${ic('receipt', 24, 'yellow')}</i></button></section>`;
  }
  async function choose(event) {
    const action = event.target.closest('[data-search]'), target = event.target.closest('[data-hit]');
    if (action) {
      const name = action.dataset.search;
      if (name === 'close') dialog.close();
      if (name === 'clear') { input.value = ''; render(); input.focus(); }
      if (name === 'trip' || name === 'all') { scope = name; render(); }
      if (name === 'expense') { const line = input.value.trim(); dialog.close(); window.TripLog.features.quickAdd.workspace.open({ line: `${line} ` }); }
      if (name === 'copy') {
        try { await navigator.clipboard.writeText(action.dataset.code); showToast('예약번호 복사'); }
        catch (_) { showToast('복사 실패'); }
      }
      return;
    }
    const result = target && found?.[target.dataset.hit]?.[Number(target.dataset.index)];
    if (!result) return;
    const { trip, row } = result, kind = target.dataset.hit, design = window.TripLog.features.redesign.workspace;
    dialog.close();
    if (trip.id !== state.id) {
      saveStateSilently();
      if (await window.TripLog.persistence.stateStorage.switchTrip(trip.id) === false || state.id !== trip.id) { showToast('여행 열기 실패'); return; }
    }
    if (kind === 'plans') {
      const item = findItineraryItem(row.id);
      if (item) { design.navigate('itinerary', { date: item.date }); startItineraryEdit(item); }
    } else if (kind === 'expenses') {
      const entry = findEntry(row.id);
      if (entry) { design.navigate('budget'); window.TripLog.features.expenses.sheet.open({ id: entry.id }); }
    } else {
      if (activePage === 'start') design.navigate('overview');
      window.TripLog.features.travelCompanion.workspace.showReservation(row.id);
    }
  }
  window.TripLog.register('features.search.workspace', { setup, open });
})();
