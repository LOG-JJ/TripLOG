(function () {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const text = value => escapeHtml(String(value ?? ''));
  const normalize = value => String(value || '').normalize('NFKC').toLocaleLowerCase('ko-KR').replace(/\s+/g, '');
  const R = () => window.TripLogSyncRepository;
  const K = window.TripLog.ui.kit, { ic } = K;
  const S = () => window.TripLog.features.home.tripSummary;
  const route = () => window.TripLog.features.home.tripRoute;
  const VIEW_STORAGE_KEY = 'triplog.tripLibraryView.v1';
  const views = { passport: ['grid', '여권으로 보기'], list: ['list', '목록으로 보기'], route: ['route', '노선도로 보기'] };
  function readViewPreference() {
    try { const saved = localStorage.getItem(VIEW_STORAGE_KEY); return views[saved] ? saved : 'passport'; }
    catch (_) { return 'passport'; }
  }
  // Phones and wide screens have their own drawings; between them the phone
  // parts get more room.
  const desk = matchMedia('(min-width: 1200px)'), phone = matchMedia('(max-width: 767px)');
  let filter = 'all', opening = '', removing = '', ready = false, menuTrip = '', sharing = false, routeMap = null;
  let viewMode = readViewPreference(), viewAnimation = null, lastView = viewMode === 'route' ? 'list' : viewMode;
  let pendingInitialTrip = new URLSearchParams(location.search).get('trip') || '';
  const today = () => window.TripLog.features.redesign.model.localDate();
  const statusLabels = { upcoming: 'UP NEXT', ongoing: 'ON THE GO', past: 'MEMORIES', undated: 'PLANNING' };
  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T12:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }
  function status(trip, date = today()) {
    if (!validDate(trip.startDate) || !validDate(trip.endDate) || trip.endDate < trip.startDate) return 'undated';
    if (trip.endDate < date) return 'past';
    return trip.startDate > date ? 'upcoming' : 'ongoing';
  }
  function badge(trip, date = today()) {
    const group = status(trip, date);
    if (group !== 'upcoming') return statusLabels[group];
    const days = Math.round((Date.parse(`${trip.startDate}T12:00:00`) - Date.parse(`${date}T12:00:00`)) / 86400000);
    return `${statusLabels.upcoming} · D-${days}`;
  }
  function dates(trip) {
    if (!validDate(trip.startDate) || !validDate(trip.endDate) || trip.endDate < trip.startDate) return '날짜 정하기';
    const sameYear = trip.startDate.slice(0, 4) === trip.endDate.slice(0, 4);
    const start = sameYear ? trip.startDate : trip.startDate.slice(2), end = sameYear ? trip.endDate.slice(5) : trip.endDate.slice(2);
    return `${start.replaceAll('-', '.')} – ${end.replaceAll('-', '.')}`;
  }
  function cover(trip) {
    if (trip.countryCode === 'JP' || /일본|japan/i.test(trip.country || '')) return 'pink';
    const domestic = trip.countryCode === 'KR' || trip.travelMode === 'domestic';
    const place = trip.city || trip.tripName || '';
    if (domestic && /제주|jeju/i.test(place)) return 'mint';
    if (domestic && /강릉|속초|동해|부산|gangneung|busan/i.test(place)) return 'blue';
    return 'generic';
  }
  function trips() {
    // The repository already isolates the authenticated account. Never inject
    // the previous active trip or show an automatic empty migration placeholder.
    return window.TripLog.persistence.stateStorage.getTrips().filter(trip => { const record = R()?.cached(trip.id); return !record?.placeholder && !record?.hidden; });
  }
  function markup() {
    return `<section class="tl-library" data-view="${viewMode}" aria-labelledby="tripLibraryTitle">
      <div id="tripLibraryHero"></div>
      <div class="tl-route-bar"><button type="button" class="tk-btn" data-library-back aria-label="뒤로">${ic('left', 22)}</button><h1>내 여행 노선도</h1><button type="button" class="tk-btn" data-library-share aria-label="노선도 보내기">${ic('share', 22, 'sky')}</button></div>
      <div class="tl-library-top">
        <div class="tl-library-heading"><h1 id="tripLibraryTitle">내 여행</h1></div>
        <div class="tl-library-filters" id="rdTripTabs" role="group" aria-label="여행 기간 필터">${[['all', '전체'], ['upcoming', '예정'], ['past', '지난 여행']].map(([key, label]) => `<button type="button" class="tk-btn tk-chip" data-library-filter="${key}" aria-pressed="${key === 'all'}">${label}<span>0</span></button>`).join('')}</div>
        <div class="tl-library-toolbar tl-library-view-switch" role="group" aria-label="여행 보기 방식">${Object.entries(views).map(([key, [icon, label]]) => `<button type="button" class="tk-btn" data-library-view="${key}" aria-pressed="${viewMode === key}" aria-label="${label}" title="${label}" aria-controls="rdTripList">${ic(icon, 22)}</button>`).join('')}</div>
        <div id="tripLibraryFindSlot"><div class="tl-library-search" role="search">${ic('search', 20, '', 'sub')}<input id="tripLibrarySearch" type="search" placeholder="여행 이름이나 도시" aria-label="여행 이름이나 도시 검색" autocomplete="off"><button id="tripLibrarySearchClear" type="button" class="tk-btn" aria-label="여행 검색 지우기" hidden>${ic('x', 18)}</button></div></div>
      </div>
      <p class="tk-sr" id="tripLibraryResult" role="status" aria-live="polite"></p>
      <div class="tl-library-empty" id="tripLibraryEmpty" hidden></div>
      <div id="rdTripList"><div id="tripLibraryItems"></div></div>
      <div id="tripLibraryRoute"></div>
      <button type="button" id="rdTripCreate" class="tk-btn tk-primary" data-rd-action="new-trip">${ic('plus', 20)}새 여행 만들기</button>
      <div class="tl-menu" id="tripLibraryMenu" role="menu" hidden></div>
    </section>`;
  }
  const locked = () => opening || removing ? 'disabled' : '';
  function card(trip, width) {
    const summary = S(), state = summary.stateText(trip);
    return `<div class="tl-passport-entry"><button type="button" class="tk-btn tl-passport" data-library-trip="${text(trip.id)}" aria-label="${text([summary.rowName(trip), summary.periodText(trip), state === 'Now' ? '여행 중' : state].filter(Boolean).join(', '))}, 여행 열기" ${locked()}>${K.passportCover({ color: K.tone(trip), width, city: summary.coverCity(trip), name: summary.shortName(trip), date: summary.startText(trip), state: opening === trip.id ? '여는 중' : text(state), art: summary.scene(trip) })}</button></div>`;
  }
  const more = (trip, place) => `<button type="button" class="tk-btn tl-more" data-library-menu="${text(trip.id)}" aria-haspopup="menu" aria-expanded="${menuTrip === trip.id}" aria-label="${text(place)} 더 보기" ${locked()}>${removing === trip.id ? ic('clock', 22) : ic('dots', 22)}</button>`;
  // One small row, shared with the trip switcher.
  function rowCopy(trip, title = S().rowName(trip)) {
    const summary = S(), tone = K.tone(trip), state = summary.stateText(trip);
    return `<span class="tl-mini" style="--book:${K.C[tone]};--spine:${K.covers[tone][1]}">${K.picture(summary.scene(trip), 'loading="lazy"')}</span><span class="tl-row-copy"><strong>${text(title)}</strong><span class="tl-row-dates">${ic('cal', 17, tone)}${text(summary.periodText(trip, { long: true }))}</span>${opening === trip.id ? '<em>여는 중</em>' : state ? `<em>${state === 'Now' ? '여행 중' : text(state)}</em>` : ''}</span>`;
  }
  function listCard(trip) {
    const summary = S(), label = `${text(summary.rowName(trip))} 여행 열기`;
    if (!desk.matches) return `<div class="tl-passport-entry tl-trip-list-entry"><button type="button" class="tk-btn tl-trip-row" data-library-trip="${text(trip.id)}" aria-label="${label}" ${locked()}>${rowCopy(trip)}</button>${more(trip, summary.rowName(trip))}</div>`;
    const tone = K.tone(trip), state = summary.stateText(trip), nights = summary.nights(trip), team = summary.people(trip).length;
    return `<div class="tl-passport-entry tl-trip-strip${state === 'Now' ? ' is-now' : ''}"><button type="button" class="tk-btn tl-trip-row" data-library-trip="${text(trip.id)}" aria-label="${label}" ${locked()}>
      <span class="tl-strip-art" style="--book:${K.C[tone]}">${K.picture(summary.scene(trip), 'loading="lazy"')}</span>
      <span class="tl-strip-name"><strong class="tk-num">${text(summary.city(trip))}</strong><span>${text(summary.shortName(trip))}</span></span>
      <span class="tl-strip-dates">${ic('cal', 23, 'yellow')}<b class="tk-num">${text(summary.periodText(trip))}</b></span>
      <span class="tl-strip-nights"${nights ? ` role="img" aria-label="${nights}박"` : ''}>${nights ? `${ic('moon', 22, 'yellow')}<b class="tk-num">${nights}</b>` : ''}</span>
      <span class="tl-strip-team">${route().dot(summary.party(trip), 32)}${K.faces(team, 34, 3)}${team > 3 ? `<b class="tk-num">+${team - 3}</b>` : ''}</span>
      <span class="tl-strip-state">${opening === trip.id ? '<em class="tk-num">여는 중</em>' : state ? `<em class="tk-num">${text(state)}</em>` : ''}</span></button>${more(trip, summary.city(trip))}</div>`;
  }
  // The trip under way sits on top with its day and what comes next.
  function hero(trip, width) {
    const summary = S(), big = desk.matches, scene = summary.scene(trip), plan = summary.progress(trip).next, word = summary.coverCity(trip);
    const size = big ? Math.min(112, 680 / K.coverWord(word)) : Math.min(phone.matches ? 58 : 76, (Math.min(width, 620) - 40) / K.coverWord(word)), side = big ? 40 : phone.matches ? 20 : 32;
    const w = big ? 820 : Math.min(420, width - side * 2), h = big ? 112 : 88, stub = big ? 134 : w < 320 ? 74 : 88, place = plan ? String(plan.item.place || '').trim() || '장소 미정' : '';
    const track = summary.dayTrack(trip, big ? 5 : Math.min(8, Math.floor((w - 62) / 32)), big);
    const image = plan ? window.TripLog.shared.itineraryArt.resolve(plan.item, trip) : null;
    const when = plan ? plan.today ? plan.item.time || '오늘' : `${K.shortDate(plan.date)}${plan.item.time ? ` ${plan.item.time}` : ''}` : '';
    const next = plan ? `<img src="${text(image.src)}" data-art-fallback="${text(image.fallbackSrc || '')}" alt="" decoding="async"><span class="tl-next-copy"><span><small>NEXT</small><b class="tk-num">${text(when)}</b></span><strong>${text(place)}</strong></span>` : `<span class="tl-next-copy"><strong>${text(summary.shortName(trip))}</strong></span>`;
    const team = summary.people(trip).length;
    return `<section class="tl-hero" aria-label="${text(summary.rowName(trip))}, 여행 중" style="--tone:${K.C[K.tone(trip)]};--stub:${stub}px" data-destination-id="${text(scene.destinationId)}">
      <div class="tl-hero-art"><picture>${big ? '' : `<source srcset="${text(scene.mobileSrc || scene.src)}">`}<img src="${text(scene.src)}" data-trip-scene data-scene-fallback="${text(scene.fallbackSrc)}" data-scene-universal="${text(scene.universalSrc)}" alt="" decoding="async"></picture></div>
      <button type="button" class="tk-btn tl-hero-open" data-library-trip="${text(trip.id)}" aria-label="${text(summary.rowName(trip))} 여행 열기" ${locked()}></button>
      <div class="tl-hero-copy"><h2 class="tk-num" style="font-size:${size.toFixed(1)}px;line-height:${(size + 4).toFixed(1)}px">${text(word)}</h2><p>${text(summary.shortName(trip))}</p><div><span>${ic('cal', big ? 34 : 24, 'yellow')}${text(summary.periodText(trip))}</span>${window.TripLog.services.weather.chip(trip, big ? 34 : 24)}${big ? K.faces(team, 42) : ''}</div></div>
      <div class="tl-hero-next" style="width:${w}px">${big ? '' : track}<button type="button" class="tk-btn tl-next" style="height:${h}px" data-library-today="${text(trip.id)}" aria-label="오늘 일정 열기${plan ? text(`, 다음은 ${when} ${place}`) : ''}" ${locked()}>${K.stubTicket(w, h, w - stub)}${big ? track : ''}<span class="tl-next-main">${next}</span><span class="tl-next-stub">${ic('route', big ? 38 : 30, big ? '' : 'orange')}<b class="tk-num">TODAY</b></span></button></div>
    </section>`;
  }
  // The search box lives in the header on larger screens and above the list on
  // phones. It is one input, so a query survives the move.
  function placeSearch() {
    const box = $('.tl-library-search'), slot = phone.matches ? $('#tripLibraryFindSlot') : $('#rdLibraryFind');
    if (box && slot && box.parentElement !== slot) slot.appendChild(box);
  }
  const searchable = () => viewMode !== 'route' && (viewMode === 'list' || !phone.matches);
  function setViewMode(value) {
    if (!views[value] || value === viewMode) return;
    if (value !== 'route') lastView = value;
    viewMode = value; closeMenu();
    if (!searchable()) $('#tripLibrarySearch').value = '';
    // A device display preference, never a trip mutation or a sync command.
    try { localStorage.setItem(VIEW_STORAGE_KEY, value); } catch (_) { /* Keep this session usable when storage is unavailable. */ }
    if (viewAnimation) { viewAnimation.stop(); viewAnimation = null; }
    render();
    const grid = value === 'route' ? $('#tripLibraryRoute') : $('#rdTripList');
    grid.style.removeProperty('opacity'); grid.style.removeProperty('transform');
    if (value === 'route') window.scrollTo({ top: 0, behavior: 'auto' });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !window.TripLogMotion?.animate) return;
    try {
      const control = window.TripLogMotion.animate(grid,
        { opacity: [.65, 1], transform: ['translateY(6px)', 'translateY(0px)'] },
        { duration: .2, ease: [.22, 1, .36, 1] });
      viewAnimation = control;
      const finishAnimation = () => {
        if (viewAnimation !== control) return;
        viewAnimation = null;
        grid.style.removeProperty('opacity'); grid.style.removeProperty('transform');
      };
      Promise.resolve(control).then(finishAnimation, finishAnimation);
      // A switch stopped half way may never report its end, or write one more
      // frame. Whatever happened, the list is fully visible shortly after.
      setTimeout(() => {
        if (viewAnimation === control) { control.stop(); finishAnimation(); }
        if (!viewAnimation) { grid.style.removeProperty('opacity'); grid.style.removeProperty('transform'); }
      }, 600);
    } catch (_) {
      grid.style.removeProperty('opacity'); grid.style.removeProperty('transform');
    }
  }
  const focusKeys = ['libraryTrip', 'libraryMenu', 'libraryToday'];
  function paint(node, html) {
    if (node.drawn === html) return;
    const active = node.contains(document.activeElement) ? document.activeElement : null, key = active && focusKeys.find(name => active.dataset[name]), id = key && active.dataset[key];
    node.drawn = html; node.innerHTML = html;
    if (key) [...node.querySelectorAll('button')].find(button => button.dataset[key] === id)?.focus({ preventScroll: true });
  }
  const groupOf = (trip, date) => { const group = status(trip, date); return group === 'undated' ? 'upcoming' : group; };
  function render() {
    // Hidden passports would still download every picture.
    if (!ready || activePage !== 'start') return;
    const library = $('.tl-library'), all = trips(), date = today(), summary = S();
    const loading = !all.length && !window.TripLog.features.collaboration.tripCollaboration.isTripListReady();
    const shown = viewMode === 'route' && !all.length ? lastView : viewMode;
    library.dataset.view = document.body.dataset.library = shown;
    library.dataset.empty = String(!all.length);
    placeSearch();
    document.querySelectorAll('[data-library-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.libraryView === shown)));
    document.querySelectorAll('[data-library-go]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.libraryGo === shown)));
    const query = searchable() ? normalize($('#tripLibrarySearch').value) : '', counts = { all: all.length, upcoming: 0, ongoing: 0, past: 0 };
    all.forEach(trip => counts[groupOf(trip, date)]++);
    document.querySelectorAll('[data-library-filter]').forEach(button => {
      const key = button.dataset.libraryFilter;
      button.querySelector('span').textContent = counts[key];
      button.setAttribute('aria-pressed', String(key === filter));
    });
    const order = { ongoing: 0, upcoming: 1, undated: 2, past: 3 };
    const sorted = [...all].sort((a, b) => order[status(a, date)] - order[status(b, date)] || (status(a, date) === 'past' ? String(b.startDate).localeCompare(String(a.startDate)) : String(a.startDate).localeCompare(String(b.startDate))) || String(a.id).localeCompare(String(b.id)));
    const visible = sorted.filter(trip => (filter === 'all' || groupOf(trip, date) === filter) && normalize([trip.tripName, trip.city, trip.country, summary.coverCity(trip)].join(' ')).includes(query));
    const now = shown === 'passport' ? sorted.find(trip => trip.id === state.id && status(trip, date) === 'ongoing') || sorted.find(trip => status(trip, date) === 'ongoing') : null;
    // Its passport is not repeated below, unless a search is looking for it.
    const rest = now && !query ? visible.filter(trip => trip !== now) : visible, width = library.clientWidth || document.documentElement.clientWidth;
    $('#tripLibrarySearchClear').hidden = !$('#tripLibrarySearch').value;
    $('#tripLibraryResult').textContent = loading ? '여행을 불러오는 중' : `${visible.length}개의 여행`;
    paint($('#tripLibraryHero'), now ? hero(now, width) : '');
    let html = '';
    if (shown === 'passport') {
      const usable = width - (phone.matches ? 40 : 64), book = desk.matches ? 198 : Math.min(164, Math.floor((usable - 18) / 2));
      $('#rdTripList').style.setProperty('--book-width', `${book}px`);
      html = rest.map(trip => card(trip, book)).join('');
    } else if (shown === 'list') html = desk.matches
      ? [['ongoing', '여행 중'], ['upcoming', '예정'], ['past', '지난 여행']].map(([key, label]) => { const rows = rest.filter(trip => groupOf(trip, date) === key); return rows.length ? `<section><h2>${label}<span class="tk-num">${rows.length}</span></h2>${rows.map(listCard).join('')}</section>` : ''; }).join('')
      : rest.map(listCard).join('');
    paint($('#tripLibraryItems'), html);
    paint($('#tripLibraryRoute'), shown === 'route' ? route().markup(all, { width, wide: desk.matches }) : '');
    const map = $('.tr-map'), here = map && map !== routeMap && map.querySelector('.is-now, .is-next');
    // A long map opens where the traveller is, not at the oldest trip.
    if (here && desk.matches) map.scrollLeft = here.offsetLeft - map.clientWidth / 2;
    routeMap = map;
    $('#rdTripList').hidden = shown === 'route';
    $('#rdTripList').setAttribute('aria-busy', String(Boolean(opening || removing) || loading));
    $('#rdTripCreate').disabled = Boolean(opening || removing) || loading;
    $('#rdTripCreate').classList.toggle('is-quiet', shown === 'passport' && Boolean(all.length));
    const empty = $('#tripLibraryEmpty');
    empty.hidden = shown === 'route' || Boolean(rest.length) || Boolean(now && filter === 'all');
    const nothing = empty.hidden ? '' : loading ? '<strong>여행을 불러오는 중</strong>' : !all.length ? `${K.passportCover({ color: 'yellow', width: 164, city: 'TRIP', name: '첫 여행', art: window.TripLog.shared.destinationScenes.resolve({}) })}<strong>아직 여행 없음</strong>`
      : `<strong>${query ? '검색 결과 없음' : filter === 'past' ? '지난 여행 없음' : '예정된 여행 없음'}</strong><button type="button" class="tk-btn tk-white" data-library-reset>전체 여행 보기</button>`;
    if (empty.innerHTML !== nothing) empty.innerHTML = nothing;
    if (menuTrip && !all.some(trip => trip.id === menuTrip)) closeMenu();
  }
  // More: what one trip can do from here.
  function closeMenu({ focus = false } = {}) {
    if (!menuTrip) return;
    const id = menuTrip, button = [...document.querySelectorAll('[data-library-menu]')].find(node => node.dataset.libraryMenu === id);
    menuTrip = ''; $('#tripLibraryMenu').hidden = true;
    button?.setAttribute('aria-expanded', 'false');
    if (focus) button?.focus({ preventScroll: true });
  }
  function openMenu(button) {
    const id = button.dataset.libraryMenu, again = menuTrip === id;
    closeMenu();
    if (again) return;
    const menu = $('#tripLibraryMenu'), trip = trips().find(row => row.id === id);
    if (!trip) return;
    menuTrip = id; button.setAttribute('aria-expanded', 'true');
    const name = text(S().rowName(trip)), record = R()?.cached(id);
    menu.setAttribute('aria-label', `${S().rowName(trip)} 더 보기`);
    menu.innerHTML = `${record?.role === 'viewer' || record?.archivedAt ? '' : `<button type="button" class="tk-btn" role="menuitem" data-library-edit="${text(id)}">${ic('edit', 20, 'sky')}여행 정보</button>`}<button type="button" class="tk-btn is-danger" role="menuitem" data-library-remove="${text(id)}" aria-label="${name} 여행 삭제">${ic('trash', 20, '', 'red')}여행 삭제</button>`;
    menu.hidden = false;
    const host = $('.tl-library').getBoundingClientRect(), box = button.getBoundingClientRect(), below = box.bottom + menu.offsetHeight + 90 < innerHeight;
    menu.style.right = `${Math.round(host.right - box.right)}px`;
    menu.style.top = `${Math.round((below ? box.bottom + 4 : box.top - menu.offsetHeight - 4) - host.top)}px`;
    menu.querySelector('button').focus({ preventScroll: true });
  }
  async function shareRoute() {
    if (sharing) return;
    const button = $('[data-library-share]');
    sharing = true; button.disabled = true; button.setAttribute('aria-busy', 'true');
    try { if (await route().share(trips()) === 'saved') showToast('노선도 그림 저장'); }
    catch (_) { showToast('노선도 그림 만들기 실패. 다시 시도'); }
    finally { sharing = false; button.disabled = false; button.removeAttribute('aria-busy'); }
  }
  async function openTrip(id, show = () => window.TripLog.features.redesign.workspace.navigate('overview')) {
    if (opening || removing) return;
    if (!trips().some(trip => trip.id === id)) { render(); showToast('여행 목록 변경됨. 다시 선택'); return; }
    const account = window.TripLog.sync.controller.getAccount()?.id;
    opening = id; render();
    try {
      const saved = await window.TripLog.persistence.stateStorage.switchTrip(id);
      if (saved === false) { showToast('여행 열기 실패. 저장 상태를 확인하고 다시 시도'); return; }
      if (state.id !== id || account !== window.TripLog.sync.controller.getAccount()?.id || !trips().some(trip => trip.id === id)) return;
      show();
    } finally { opening = ''; render(); }
  }
  async function removeTrip(id) {
    if (opening || removing || !trips().some(trip => trip.id === id)) return;
    closeMenu(); removing = id; render();
    try {
      await window.TripLog.persistence.stateStorage.deleteTrip(id);
    } finally {
      removing = ''; render();
      if (activePage === 'start') ([...document.querySelectorAll('[data-library-menu]')].find(button => button.dataset.libraryMenu === id) || $('#tripLibrarySearch'))?.focus({ preventScroll: true });
    }
  }
  function setup() {
    if (ready) return;
    ready = true;
    $('#tripLibrarySearch').addEventListener('input', render);
    $('#tripLibrarySearch').addEventListener('keydown', event => { if (event.key === 'Escape') { event.target.value = ''; render(); } });
    $('#tripLibrarySearchClear').addEventListener('click', () => { $('#tripLibrarySearch').value = ''; render(); $('#tripLibrarySearch').focus(); });
    $('.tl-library').addEventListener('click', event => {
      const view = event.target.closest('[data-library-view]');
      if (view) { setViewMode(view.dataset.libraryView); return; }
      const period = event.target.closest('[data-library-filter]');
      if (period) { filter = period.dataset.libraryFilter; render(); return; }
      if (event.target.closest('[data-library-reset]')) { filter = 'all'; $('#tripLibrarySearch').value = ''; render(); return; }
      if (event.target.closest('[data-library-back]')) { setViewMode(lastView); $(`[data-library-view="${lastView}"]`).focus({ preventScroll: true }); return; }
      if (event.target.closest('[data-library-share]')) { shareRoute(); return; }
      const menu = event.target.closest('[data-library-menu]');
      if (menu) { openMenu(menu); return; }
      const edit = event.target.closest('[data-library-edit]');
      if (edit) { const id = edit.dataset.libraryEdit; closeMenu({ focus: true }); window.TripLog.features.home.tripForm.edit(id).catch(() => showToast('여행 정보 열기 실패. 다시 시도')); return; }
      const remove = event.target.closest('[data-library-remove]');
      if (remove) { removeTrip(remove.dataset.libraryRemove).catch(() => showToast('여행 제거 실패. 다시 시도')); return; }
      const next = event.target.closest('[data-library-today]');
      if (next) { openTrip(next.dataset.libraryToday, () => window.TripLog.features.travelCompanion.workspace.open('today')).catch(() => showToast('여행 열기 실패. 다시 시도')); return; }
      const trip = event.target.closest('[data-library-trip]');
      if (trip) { const { libraryTrip: id } = trip.dataset, own = trips().find(row => row.id === id); openTrip(id, own && status(own) === 'past' ? () => { window.TripLog.features.redesign.workspace.navigate('report'); window.TripLog.features.reports.workspace.setTab('recap', { from: 'start' }); } : undefined).catch(() => showToast('여행 열기 실패. 다시 시도')); }
    });
    $('.rd-header').addEventListener('click', event => {
      const view = event.target.closest('[data-library-go]');
      if (view) setViewMode(view.dataset.libraryGo);
    });
    document.addEventListener('click', event => { if (menuTrip && !event.target.closest('#tripLibraryMenu, [data-library-menu]')) closeMenu(); });
    $('#tripLibraryMenu').addEventListener('keydown', event => {
      const items = [...event.currentTarget.querySelectorAll('button')], at = items.indexOf(document.activeElement);
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeMenu({ focus: true }); }
      else if (event.key === 'Tab') closeMenu();
      else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); items[(at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus(); }
    });
    $('.tl-library-view-switch').addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      const focusedView = event.target.closest('[data-library-view]');
      if (!focusedView) return;
      event.preventDefault();
      const keys = Object.keys(views), at = keys.indexOf(focusedView.dataset.libraryView);
      const next = event.key === 'Home' ? keys[0] : event.key === 'End' ? keys.at(-1) : keys[(at + (event.key === 'ArrowRight' ? 1 : -1) + keys.length) % keys.length];
      setViewMode(next);
      // The phone route map replaces this switch with its own back button.
      const target = $(`[data-library-view="${next}"]`);
      (target.getClientRects().length ? target : $('[data-library-back]')).focus({ preventScroll: true });
    });
    let renderFrame;
    const requestRender = () => {
      if (activePage !== 'start' || renderFrame) return;
      renderFrame = requestAnimationFrame(() => { renderFrame = null; if (activePage === 'start') render(); });
    };
    R()?.subscribe(requestRender);
    window.addEventListener('triplog:sync-status', requestRender);
    window.addEventListener('triplog:weather', requestRender);
    window.addEventListener('resize', () => { closeMenu(); requestRender(); });
    // Old home bookmarks should reach the collection, while explicit trip links
    // and links directly to an itinerary/expense screen keep their intent.
    if (activePage === 'start') { pendingInitialTrip = ''; history.replaceState({ page: 'start' }, '', window.TripLog.navigation.pageRouter.pageUrl('start')); }
    render();
  }
  function reconcileInitialTrip() {
    if (!pendingInitialTrip || activePage === 'start') return true;
    if (state.id === pendingInitialTrip && trips().some(trip => trip.id === pendingInitialTrip)) { pendingInitialTrip = ''; return true; }
    if (!window.TripLog.features.collaboration.tripCollaboration.isTripListReady()) return false;
    pendingInitialTrip = '';
    window.TripLog.features.redesign.workspace.navigate('start');
    showToast({ title: '여행을 찾을 수 없음', note: '보관함에서 선택', icon: 'book', tone: 'yellow' });
    return false;
  }
  // Stop waiting for the linked trip and read what this device already keeps.
  function openSaved() { pendingInitialTrip = ''; window.TripLog.features.redesign.workspace.navigate(trips().some(trip => trip.id === state.id) ? 'overview' : 'start', { replace: true }); render(); window.TripLog.features.render.main.render(); }
  window.TripLog.register('features.home.tripLibrary', { markup, setup, render, openTrip, reconcileInitialTrip, openSaved, trips, status, statusLabels, badge, dates, cover, today, rowCopy });
})();
