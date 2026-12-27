(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const K = window.TripLog.ui.kit;
  const legacyLogo = '<img class="rd-logo" src="src/assets/triplog-wordmark.png" alt="TripLOG">';
  // One header serves both layouts: a bar on phones and tablets, and the left
  // column on wide screens. The same query decides the drawing widths in JS.
  const wide = matchMedia('(min-width: 1200px) and (min-height: 640px)');

  function markup() {
    return `<header class="rd-header">
      <a href="/Travel?page=start" class="rd-brand-link" data-rd-nav="start" aria-label="내 여행 보관함">${legacyLogo}${K.wordmark(120)}</a>
      <button type="button" class="tk-btn hd-trip" id="rdOverviewTripButton" data-rd-action="trip-choose" aria-haspopup="dialog" aria-controls="rdTripChooser" aria-expanded="false"><i class="hd-passport"></i><span class="hd-trip-copy"><b></b><small></small></span>${K.ic('down', 16)}</button>
      <button type="button" class="tk-btn hd-search" data-rd-action="search" aria-haspopup="dialog" aria-label="검색">${K.ic('search', 22)}<span>검색</span></button>
      <div class="hd-library"><div id="rdLibraryFind"></div><div class="tk-seg" role="group" aria-label="여행 보기 방식"><button type="button" class="tk-btn" data-library-go="passport" aria-pressed="false">여권</button><button type="button" class="tk-btn" data-library-go="route" aria-pressed="false">노선도</button></div><button type="button" class="tk-btn tk-primary" data-rd-action="new-trip">${K.ic('plus', 20)}새 여행<span>&nbsp;만들기</span></button></div>
      <button type="button" class="tk-btn tl-library-profile" data-rd-action="profile" aria-haspopup="dialog" aria-label="내 정보"><i class="hd-face"></i></button>
      <div class="rd-header-actions"><button type="button" class="tk-btn hd-settings" id="rdMenuButton" data-rd-action="nav-settings" aria-label="설정 열기"><i class="hd-face"></i>${K.ic('gear', 21)}<span>설정</span></button></div>
      <div class="hd-me" aria-hidden="true"><i class="hd-face"></i><b></b></div>
    </header>`;
  }
  const quickAdd = () => `<button type="button" class="tk-btn rd-fab" data-rd-action="quick-add" aria-haspopup="dialog" aria-label="빠른 추가">${K.ic('plus', 28)}<span>빠른 추가</span></button>`;

  let drawn = '';
  function render(trip, members) {
    const button = $('#rdOverviewTripButton');
    if (!button) return;
    const title = String(trip.tripName || '').trim() || '새로운 여행', account = window.TripLog.features.collaboration.tripCollaboration.getCurrentAccount();
    const mine = Math.max(0, members.findIndex(member => account?.id && member.id === account.id));
    const year = String(new Date().getFullYear()), start = K.shortDate(trip.startDate, year), end = K.shortDate(trip.endDate, String(trip.startDate || '').slice(0, 4));
    const period = start && end ? `${start} – ${end}` : '날짜 미정', name = members[mine]?.name || account?.displayName || '나';
    K.setMe(mine, account?.tone);
    const key = JSON.stringify([trip.id, title, trip.city, trip.countryCode, period, mine, name, account?.tone]);
    if (key !== drawn) {
      drawn = key;
      button.title = title;
      button.setAttribute('aria-label', `여행 바꾸기: ${title}`);
      button.querySelector('.hd-passport').innerHTML = K.passport(trip, 31);
      button.querySelector('b').textContent = title;
      button.querySelector('small').textContent = period;
      document.querySelectorAll('.rd-header .hd-face').forEach(node => { node.innerHTML = K.face(mine, 36, true); });
      $('.hd-me b').textContent = String(name);
    }
    if (activePage === 'settings') $('#rdMenuButton').setAttribute('aria-current', 'page');
    else $('#rdMenuButton').removeAttribute('aria-current');
  }
  window.TripLog.register('navigation.appHeader', { markup, quickAdd, render, wide });
})();
