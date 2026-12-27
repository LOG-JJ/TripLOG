(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const { text } = window.TripLog.ui.markup;
  const K = window.TripLog.ui.kit;
  const model = () => window.TripLog.features.travelCompanion.model;
  const members = () => window.TripLog.features.collaboration.tripCollaboration.getTripMembers();
  const costs = () => window.TripLog.shared.travelCosts;
  const list = value => Array.isArray(value) ? value.filter(Boolean) : [];
  const { ic } = K;

  function nowIn(zone, now = new Date()) {
    try { return new Intl.DateTimeFormat('en-GB', { timeZone: zone || undefined, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now); }
    catch (_) { return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`; }
  }
  const clock = value => `${String(Math.floor(value / 60) % 24).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
  const dayGap = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);
  const spoken = value => { const [, month, day] = value.split('-').map(Number); return `${month}월 ${day}일`; };

  // Everything below is derived from the saved trip and the destination clock.
  function describe(trip) {
    const M = model(), zone = M.defaultZone(trip), today = M.dateInZone(zone || undefined), dates = M.days(trip);
    const phase = !dates.length ? 'open' : today < dates[0] ? 'before' : today > dates.at(-1) ? 'after' : 'during';
    return { trip, today, time: nowIn(zone), dates, phase, completed: M.flags(trip).completed, year: today.slice(0, 4) };
  }
  // Sunset uses the bundled solar library, which loads after the first paint.
  const sunsets = new Map();
  function sunset(trip, date) {
    const tools = window.TripLog.features.travelCompanion.toolsModel, city = tools.destination(trip) || tools.cityList(trip).find(row => row.id === 'destination');
    if (!city) return '';
    const key = `${city.lat}|${city.lon}|${city.zone}|${date}`;
    if (sunsets.has(key)) return sunsets.get(key);
    sunsets.set(key, '');
    window.TripLog.features.travelCompanion.tools.libraries().then(library => {
      sunsets.set(key, tools.solar(city, date, library.sunCalc).sunset || '');
      if (sunsets.get(key) && activePage === 'overview') renderOverview();
    }).catch(() => { sunsets.delete(key); });
    return '';
  }
  function heroTime(view) {
    const { trip, today, dates, phase, year } = view;
    if (phase === 'open') return { headline: '날짜 미정', label: '여행 날짜 미정', plain: true, period: '날짜 미정', periodLabel: '여행 날짜 미정' };
    const first = dates[0], last = dates.at(-1), nights = dates.length - 1, single = first === last;
    const result = {
      period: single ? K.shortDate(first, year) : `${K.shortDate(first, year)} – ${K.shortDate(last, first.slice(0, 4))}`, nights,
      periodLabel: single ? `${spoken(first)}, 당일치기` : `${spoken(first)}부터 ${spoken(last)}까지, ${nights}박 ${dates.length}일`,
    };
    if (phase === 'before') { const left = dayGap(today, first); return { ...result, headline: `D-${left}`, label: `${left}일 뒤 출발` }; }
    if (phase === 'after') return { ...result, headline: window.TripLog.features.home.tripLibrary.badge(trip), label: window.TripLog.features.home.tripLibrary.badge(trip), plain: true };
    const day = dates.indexOf(today) + 1;
    return { ...result, headline: `DAY ${day}`, date: K.shortDate(today), label: `여행 ${day}일째, ${spoken(today)}`, sunset: sunset(trip, today), live: true };
  }

  function legsTo(item) {
    const segments = list(item.transits);
    const rows = segments.length ? segments : item.trans && item.trans !== 'none' ? [item] : [];
    return rows.map(row => ({ trans: row.trans || 'none', duration: Math.ceil(Number(row.duration) || 0) })).filter(row => row.duration > 0);
  }
  function nextPlan(view) {
    const M = model(), now = M.minutes(view.time);
    for (const date of view.dates.filter(date => date >= view.today)) {
      const items = M.dayItems(view.trip, date), index = items.findIndex(item => !view.completed.has(item.id) && (date !== view.today || M.minutes(item.time) === null || M.minutes(item.time) > now));
      if (index < 0) continue;
      const item = items[index], start = M.minutes(item.time), legs = legsTo(item), total = legs.reduce((sum, leg) => sum + leg.duration, 0), before = index ? M.minutes(items[index - 1].endTime) : null;
      const depart = start === null || !total ? null : before !== null && before + total <= start ? before : start - total;
      const gap = dayGap(view.today, date);
      return { item, date, start, legs: depart === null || depart < 0 ? [] : legs, total, depart, arrive: depart === null ? null : depart + total,
        when: gap === 0 ? start === null ? '오늘' : `${K.minutesText(start - now)} 뒤` : gap === 1 ? '내일' : K.shortDate(date) };
    }
    return null;
  }
  function currentPlan(view, items) {
    const M = model(), now = M.minutes(view.time);
    return items.findLast(item => { const start = M.minutes(item.time), end = M.minutes(item.endTime); return start !== null && start <= now && (end === null || end < start || end > now) && !view.completed.has(item.id); });
  }
  function art(item, width, height, className = '') {
    const source = window.TripLog.shared.itineraryArt.resolve(item, state);
    return `<img class="${className}" src="${text(source.src)}" data-art-fallback="${text(source.fallbackSrc || '')}" width="${width}" height="${height}" alt="" loading="lazy" decoding="async">`;
  }
  const place = item => String(item.place || '').trim() || '장소 미정';
  const linkButton = (href, label, icon, tone, extra = '') => href
    ? `<a class="tk-btn" href="${text(href)}" target="_blank" rel="noopener noreferrer" ${extra}>${ic(icon, 22, tone)}${label}</a>`
    : `<span class="tk-btn is-off">${ic(icon, 22)}${label}</span>`;
  const mapUrl = item => { const query = [item.place, item.location].filter(Boolean).join(' '); return query ? buildTripPlaceSearchUrl(query, state) : ''; };

  // An activity booking admits one ticket per person.
  const tickets = booking => booking?.type === 'activity' && Number(booking.guests) > 0 ? Number(booking.guests) : 0;
  function nextSection(view, layout) {
    const plan = nextPlan(view), today = view.today;
    const right = K.more(layout.narrow ? '오늘' : '오늘 전체', 'companion');
    if (!plan) return `<section>${K.heading('다음 일정', right)}${K.dashed('일정 추가', 'overview-add-plan', `data-date="${today}"`)}</section>`;
    const { item } = plan, M = model(), booking = M.reservationForItem(state, item);
    const directions = linkButton(M.directions(item, state), '길찾기', 'nav', layout.narrow ? '' : 'white');
    const map = linkButton(mapUrl(item), '지도', 'map', 'mint');
    if (layout.narrow) return `<section>${K.heading('다음 일정', right)}
      <button type="button" class="tk-btn ov-next-line" data-rd-action="plan" data-id="${text(item.id)}"><b class="tk-num">${text(item.time || plan.when)}</b><span><strong>${text(place(item))}</strong><small>${text(plan.legs.length ? plan.legs.map(leg => `${K.legNames[leg.trans] || '이동'} ${K.minutesText(leg.duration)}`).join(', ') : plan.when)}</small></span>${art(item, 78, 46)}</button>
      <div class="ov-next-actions">${directions}${map}</div></section>`;
    const second = booking
      ? `<button type="button" class="tk-btn" data-rd-action="reservation-open" data-id="${text(booking.id)}">${ic('ticket', 24, 'mint')}${tickets(booking) ? `티켓 <span>${tickets(booking)}</span>` : '예약'}</button>` : map;
    return `<section>${K.heading('다음 일정', right)}${K.planTicket(layout.main, {
      when: plan.when, time: item.time, name: place(item), art: art(item, 182, 120), legs: plan.legs,
      depart: plan.depart === null ? '' : clock(plan.depart), arrive: plan.arrive === null ? '' : clock(plan.arrive), buttons: directions + second,
    })}</section>`;
  }

  function dayRows(view, date, { rich = false, live = false } = {}) {
    const M = model(), items = M.dayItems(state, date), current = live ? currentPlan(view, items) : null, limit = rich ? 8 : 5, shown = items.slice(0, limit);
    if (!items.length) return K.dashed('일정 추가', 'overview-add-plan', `data-date="${date}"`);
    const rows = shown.map((item, index) => {
      const done = live && view.completed.has(item.id), active = item === current, next = shown[index + 1], leave = active && next ? legsTo(next).reduce((sum, leg) => sum + leg.duration, 0) : 0;
      const ticket = M.reservationForItem(state, item), start = next ? M.minutes(next.time) : null, out = active ? item.endTime || (start !== null && leave ? clock(start - leave) : '') : '';
      const state_ = active ? out ? `<em>${text(out)}에 출발</em>` : '<em>지금</em>' : done ? `<em class="is-done">${ic('check', 18, '', 'green')}완료</em>` : ticket ? `<em>${ic('ticket', 20, 'mint')}${tickets(ticket) ? `티켓 ${tickets(ticket)}장` : '예약'}</em>` : '';
      const picture = rich ? art(item, live ? 78 : 74, live ? 46 : 43) : (() => { const kind = themeTile(item); return K.tile(kind.icon, kind.tone, 32, 9); })();
      return `<li><button type="button" class="tk-btn ov-plan${active ? ' is-now' : ''}${done ? ' is-done' : ''}" data-rd-action="plan" data-id="${text(item.id)}"${active ? ' aria-current="time"' : ''}><time>${text(item.time || '미정')}</time>${picture}<strong>${text(place(item))}</strong>${state_}</button></li>`;
    }).join('');
    return `<ol class="ov-plans${rich ? ' is-rich' : ''}${live ? ' is-live' : ''}">${rows}</ol>${items.length > limit ? `<button type="button" class="tk-btn ov-rest" data-rd-action="overview-itinerary" data-date="${date}">+${items.length - limit}</button>` : ''}`;
  }
  // The place picture already knows an airport from a station; follow it.
  const artTiles = { airport: ['plane', 'sky'], bus: ['bus', 'sky'], car: ['car', 'sky'], taxi: ['taxi', 'sky'], walk: ['walk', 'sky'], cafe: ['cup', 'orange'], tea: ['cup', 'orange'], bakery: ['cup', 'orange'], dessert: ['cup', 'orange'] };
  const themeTiles = { transport: ['train', 'sky'], lodging: ['bed', 'lilac'], food: ['fork', 'orange'], shopping: ['shop', 'pink'], sightseeing: ['camera', 'mint'] };
  function themeTile(item) {
    const [icon, tone] = artTiles[window.TripLog.shared.itineraryArt.resolve(item, state).id] || themeTiles[item.theme] || ['pin', 'gray'];
    return { icon, tone };
  }

  // What today's money went to, in the order it was written down.
  function spentIcons(entries) {
    const rows = entries.map(entry => { const { icon, tone } = K.category(entry.category); return entry.category === '식비' && /카페|커피|디저트|베이커리|빵/.test(entry.description || '') ? { icon: 'cup', tone } : { icon, tone }; });
    return rows.filter((row, index) => rows.findIndex(other => other.icon === row.icon) === index);
  }
  function budget(view) {
    const total = Number(state.totalBudget) || 0;
    if (!(total > 0)) return null;
    const cost = costs().summarize(state, { date: view.today }), left = total - cost.total, days = view.dates.filter(date => date >= view.today).length;
    const perDay = days ? Math.floor((left + cost.dayTotal) / days) : 0;
    return { total, left, perDay, spent: cost.dayTotal, today: perDay - cost.dayTotal,
      icons: spentIcons(list(state.entries).filter(entry => entry.date === view.today && Number(entry.amount) > 0)) };
  }
  function budgetSection(money, width, layout) {
    if (!money) return '';
    const bill = K.budgetBill(width, { perDay: Math.max(0, money.perDay), spent: money.spent, left: money.today, icons: money.icons });
    return `<section>${K.heading('오늘 예산', K.more('전체 예산', 'nav-budget'))}${bill}${layout.wide ? `<p class="ov-budget-left">${ic('wallet', 22, 'yellow')}전체 예산 ${formatWon(Math.abs(Math.round(money.left)))} ${money.left < 0 ? '초과' : '남음'}</p>` : ''}</section>`;
  }

  function bookingSection(view, width, layout) {
    const M = model(), rows = M.reservationOccurrences(state), count = M.reservations(state).length, now = `${view.today} ${view.time}`;
    const ahead = row => row.type === 'stay' ? (row.endDate || row.date) > view.today : `${row.date} ${row.time || '99:99'}` >= now;
    const pick = type => { const own = rows.filter(row => row.type === type); return own.find(ahead) || own.at(-1); };
    const ride = pick('transport'), stay = pick('stay'), open = row => `data-rd-action="reservation-open" data-id="${text(row.id)}" data-occurrence="${text(row.occurrenceId || '')}"`;
    const height = layout.wide ? 148 : 118;
    let cards = '';
    if (ride) {
      const number = ride.serviceNumber || ride.operator || '', date = K.shortDate(ride.date, view.year) || '미정';
      cards += K.boardingPass(width, height, { id: 'ride', kind: ride.transportKind || Object.entries({ train: /KTX|SRT|기차|열차/i, flight: /항공|비행/ }).find(([, rule]) => rule.test(ride.title))?.[0] || 'other', from: ride.from, to: ride.to, title: ride.title, number, date, time: ride.time, attributes: open(ride),
        label: `${ride.from && ride.to ? `${ride.from}에서 ${ride.to}` : ride.title}, ${date}${ride.time ? ` ${ride.time}` : ''} 출발, 예약 보기` });
    } else cards += K.dashed('교통 추가', 'companion-transport-new');
    if (stay) {
      const nights = stay.endDate ? Math.max(0, dayGap(stay.date, stay.endDate)) : 0, inside = stay.date <= view.today && view.today < stay.endDate, now_ = inside ? dayGap(stay.date, view.today) + 1 : 0;
      const period = [K.shortDate(stay.date, view.year), K.shortDate(stay.endDate, String(stay.date).slice(0, 4))].filter(Boolean).join(' – ') || '날짜 미정';
      cards += K.stayCard(width, layout.wide && view.phase === 'before' ? 118 : height, { title: stay.title, period, nights, now: stay.endDate && stay.endDate <= view.today ? nights + 1 : now_, attributes: open(stay), label: `${stay.title}, ${period}, ${nights}박${now_ ? ` 중 ${now_}박째` : ''}, 예약 보기` });
    } else cards += K.dashed('숙소 추가', 'companion-stay-new');
    return `<section>${K.heading('예약', K.more(count ? `전체 ${count}건` : '전체', 'companion-wallet'))}<div class="ov-bookings">${cards}</div></section>`;
  }

  function costSection(view, width, money, team) {
    const cost = costs().summarize(state, { members: team }), shares = costs().categoryShares(state.entries), before = view.phase === 'before' && money;
    const side = before ? `${ic('wallet', 20, 'yellow')}${formatWon(Math.abs(Math.round(money.left)))} ${money.left < 0 ? '초과' : '남음'}` : cost.count ? `${ic('user', 19, 'pink')}1인 ${formatWon(cost.perPerson)}` : '';
    const body = cost.count ? K.suitcase(width, shares) : K.dashed('지출 추가', 'expense-new');
    return `<section>${K.heading('여행 경비', K.more(before ? '예산' : cost.count ? `지출 ${cost.count}건` : '지출', 'nav-budget'))}<div class="ov-total"><b class="tk-num">${formatWon(Math.round(cost.total))}</b><span>${side}</span></div>${body}</section>`;
  }
  function packingRow(boxed = false) {
    const items = list(state.packingList), done = items.filter(item => item.checked).length;
    return `<button type="button" class="tk-btn ov-row${boxed ? ' is-boxed' : ''} rd-packing-summary" data-rd-action="packing" aria-label="준비물 ${items.length}개 중 ${done}개 완료">${ic('pack', boxed ? 28 : 26, 'yellow')}<strong>준비물</strong><small><b>${done}</b> / ${items.length}</small>${ic('right', 16)}</button>`;
  }
  const linkRow = (label, icon, tone, action, extra = '') => `<button type="button" class="tk-btn ov-row" data-rd-action="${action}" ${extra}>${ic(icon, 26, tone)}<strong>${label}</strong>${ic('right', 16)}</button>`;

  // Drawn cards need real widths, so the layout is measured, not guessed.
  function measure() {
    const root = $('#rdOverview'), width = root?.clientWidth || document.documentElement.clientWidth - (window.TripLog.navigation.appHeader.wide.matches ? 236 : 0);
    const narrow = width < 360, split = width >= 900, pad = split ? 32 : narrow ? 16 : 20, usable = width - pad * 2;
    if (!split) return { width, narrow, split, wide: false, main: usable, side: usable };
    const main = Math.round((usable - 40) * 1.35 / 2.35);
    return { width, narrow, split, wide: true, main, side: usable - 40 - main };
  }
  function sections(view, layout, team) {
    const money = budget(view), next = () => nextSection(view, layout), bookings = bookingSection(view, layout.side, layout), cost = costSection(view, layout.main, money, team);
    const firstDay = `<section>${K.heading(view.phase === 'before' ? '첫날 일정' : '일정', view.dates.length ? K.more('요약', 'itinerary-summary') : '')}${view.dates.length ? dayRows(view, view.dates[0], { rich: layout.split }) : linkRow('여행 날짜 정하기', 'cal', 'yellow', 'trip-edit-current')}</section>`;
    const today = `<section>${K.heading('오늘 일정', K.more('여행 화면', 'companion'))}${dayRows(view, view.today, { rich: true, live: true })}</section>`;
    const review = `<div class="ov-links">${linkRow('전체 일정', 'cal', 'pink', 'all-itinerary')}${linkRow('여행 리포트', 'chart', 'mint', 'nav-report')}</div>`;
    if (layout.split) {
      if (view.phase === 'during') return [[today, cost], [budgetSection(money, layout.side, layout), bookings]];
      if (view.phase === 'after') return [[cost], [bookings, review]];
      return [[firstDay, cost], [bookings, packingRow(true)]];
    }
    if (view.phase === 'during') return [layout.narrow ? [budgetSection(money, layout.main, layout), next(), bookings, cost, packingRow()] : [next(), budgetSection(money, layout.main, layout), bookings, cost, packingRow()]];
    if (view.phase === 'after') return [[cost, bookings, review]];
    return [[bookings, firstDay, cost, packingRow()]];
  }

  let drawn = '';
  function renderOverview() {
    const root = $('#rdOverview'), layout = measure(), view = describe(state), team = members().length;
    const columns = sections(view, layout, team);
    const markup = `${window.TripLog.features.overview.tripHero.render({ trip: state, when: heroTime(view), memberCount: team, layout })}<div class="ov-body${layout.split ? ' is-split' : ''}${layout.narrow ? ' is-narrow' : ''}">${columns.map(rows => `<div class="ov-column">${rows.join('')}</div>`).join('')}</div>`;
    // Sync updates call this often. Unchanged markup keeps focus and images.
    if (markup === drawn && root.firstElementChild?.classList.contains('th-trip-hero')) return;
    const focused = root.contains(document.activeElement) ? document.activeElement : null, key = focused && `[data-rd-action="${focused.dataset.rdAction}"]${focused.dataset.id ? `[data-id="${CSS.escape(focused.dataset.id)}"]` : ''}`;
    drawn = markup;
    root.innerHTML = markup;
    if (key && focused.dataset.rdAction) root.querySelector(key)?.focus({ preventScroll: true });
  }
  document.addEventListener('error', event => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement) || !image.dataset.artFallback) return;
    const fallback = image.dataset.artFallback; delete image.dataset.artFallback;
    if (image.getAttribute('src') !== fallback) image.src = fallback;
  }, true);
  let width = 0;
  function watch() {
    const root = $('#rdOverview');
    if (!root) return;
    new ResizeObserver(() => {
      if (activePage !== 'overview' || !root.clientWidth || root.clientWidth === width) return;
      width = root.clientWidth;
      if (root.querySelector('.th-trip-hero')) renderOverview();
    }).observe(root);
    // "45분 뒤" and the current stop follow the clock while the page is open.
    window.addEventListener('triplog:weather', () => { if (activePage === 'overview' && root.querySelector('.th-trip-hero')) renderOverview(); });
    setInterval(() => { if (activePage === 'overview' && !document.hidden && root.querySelector('.th-trip-hero')) renderOverview(); }, 30000);
  }
  window.TripLog.register('features.overview.workspace', { setup: watch, render: renderOverview, budget });
})();
