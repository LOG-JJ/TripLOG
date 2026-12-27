(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const { text } = window.TripLog.ui.markup;
  const K = window.TripLog.ui.kit, { ic } = K;
  const S = () => window.TripLog.features.home.tripSummary;
  const library = () => window.TripLog.features.home.tripLibrary;
  const wide = window.TripLog.navigation.appHeader.wide;
  const normalize = value => String(value || '').normalize('NFKC').toLocaleLowerCase('ko-KR').replace(/\s+/g, '');
  let dialog;

  function setup() {
    if (dialog) return;
    dialog = window.TripLog.ui.dialog.create({ id: 'rdTripChooser', className: 'tk-sheet tl-dialog tc-sheet', dismissOutside: true, fallbackFocus: () => $('#rdOverviewTripButton'),
      onClose: () => $('#rdOverviewTripButton')?.setAttribute('aria-expanded', 'false'), markup: `
      <div class="tk-grabber" aria-hidden="true"></div>
      <header class="tk-sheet-head"><h1 id="rdTripChooserTitle" tabindex="-1">여행 바꾸기</h1><button type="button" class="tk-btn tk-close" data-rd-action="close" aria-label="닫기">${ic('x', 22)}</button></header>
      <div class="tl-library-search tc-search" role="search">${ic('search', 20, '', 'sub')}<input id="rdTripSearch" type="search" placeholder="여행 이름이나 도시" aria-label="여행 이름이나 도시 검색" autocomplete="off"><button type="button" class="tk-btn" data-rd-action="trip-search-clear" aria-label="검색어 지우기" hidden>${ic('x', 18)}</button></div>
      <p id="rdTripSearchCount" class="tk-sr" role="status" aria-live="polite"></p>
      <div id="rdTripChooserList"></div>
      <footer class="tc-foot"><button type="button" class="tk-btn tk-white rd-chooser-all" data-rd-action="nav-start">${ic('grid', 20, 'yellow')}전체 여행</button><button type="button" class="tk-btn tk-white" data-rd-action="new-trip">${ic('plus', 20)}새 여행</button></footer>` });
    $('#rdTripSearch').addEventListener('input', render);
    wide.addEventListener('change', () => { if (dialog.open) render(); });
  }
  function choice(trip) {
    const summary = S(), current = trip.id === state.id, stateText = summary.stateText(trip);
    const open = `class="tk-btn tc-choice" data-rd-action="trip-select" data-id="${text(trip.id)}" aria-current="${current}"`;
    if (!wide.matches) return `<button type="button" ${open}>${library().rowCopy(trip)}${current ? ic('check', 22) : ''}</button>`;
    return `<button type="button" ${open}><span class="tl-strip-art" style="--book:${K.C[K.tone(trip)]}">${K.picture(summary.scene(trip))}</span><span class="tc-copy"><strong>${text([trip.city, summary.shortName(trip)].filter(Boolean).join(', '))}</strong><small>${text(summary.periodText(trip))}</small></span>${current ? ic('check', 22) : stateText ? `<b class="tk-num">${text(stateText)}</b>` : ''}</button>`;
  }
  function render() {
    const all = [state, ...library().trips().filter(trip => trip.id !== state.id)], input = $('#rdTripSearch'), query = normalize(input.value);
    const past = trip => library().status(trip) === 'past';
    const rows = all.filter(trip => normalize([trip.tripName, trip.city, trip.country].join(' ')).includes(query)).sort((a, b) => {
      if (a.id === state.id) return -1;
      if (b.id === state.id) return 1;
      return Number(past(a)) - Number(past(b)) || (past(a) ? String(b.startDate || '').localeCompare(String(a.startDate || '')) : String(a.startDate || '').localeCompare(String(b.startDate || '')));
    });
    // A phone sheet that already shows every trip needs no search box.
    dialog.querySelector('.tc-search').hidden = !wide.matches && all.length <= 5;
    dialog.querySelector('[data-rd-action="trip-search-clear"]').hidden = !input.value;
    $('#rdTripSearchCount').textContent = query ? `${rows.length}개의 여행을 찾았어요` : `저장된 여행 ${all.length}개`;
    const list = $('#rdTripChooserList'), html = rows.length ? rows.map(choice).join('') : '<p class="tc-empty">검색 결과 없음</p>';
    if (list.drawn === html) return;
    const focused = list.contains(document.activeElement) ? document.activeElement.dataset.id : '';
    list.drawn = html; list.innerHTML = html;
    if (focused) [...list.querySelectorAll('.tc-choice')].find(button => button.dataset.id === focused)?.focus({ preventScroll: true });
  }
  function open() {
    $('#rdTripSearch').value = ''; render();
    window.TripLog.ui.dialog.open(dialog);
    $('#rdTripChooserList').scrollTop = 0;
    $('#rdOverviewTripButton')?.setAttribute('aria-expanded', 'true');
  }
  const refresh = () => { if (dialog?.open) render(); };
  const clear = () => { $('#rdTripSearch').value = ''; render(); $('#rdTripSearch').focus(); };
  window.TripLog.register('features.home.tripChooser', { setup, open, refresh, clear });
})();
