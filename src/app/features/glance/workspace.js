(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const K = window.TripLog.ui.kit, { C, ic } = K, { text } = window.TripLog.ui.markup;
  const glance = window.TripLog.features.glance, { model: G, moves: V, timetable: T, tray: R } = glance;
  const M = window.TripLog.features.travelCompanion.model;
  const weather = window.TripLog.services.weather, costs = window.TripLog.shared.travelCosts;
  const desk = matchMedia('(min-width: 1100px)'), still = matchMedia('(prefers-reduced-motion: reduce)');
  const VIEWS = [['time', '시간표'], ['route', '동선'], ['board', '말판']];
  // What is open belongs to one trip and is forgotten when the trip changes.
  const fresh = id => ({ trip: id, view: 'time', wide: '', layer: 'move', route: '', move: null, peek: '', undo: null, scroll: {}, share: null, dist: '', from: '' });
  let ui = fresh(''), drawn = '', table = null, mount = null, sheet = null, swapDialog = null, busy = false, drag = null;

  const active = () => activePage === 'itinerary' && window.TripLog.features.itinerary.summary.isActive();
  const canEdit = () => canWriteItinerary();
  const find = id => findItineraryItem(id);
  const button = (label, { icon = '', fill = '', kind = 'yellow', attributes = '', href = '', style = '' } = {}) => {
    const inner = `${icon ? ic(icon, 20, fill) : ''}<span>${text(label)}</span>`, look = `class="btn gl-main is-${kind} w100" style="${style}" ${attributes}`;
    return href ? `<a ${look} href="${text(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>` : `<button type="button" ${look}>${inner}</button>`;
  };
  const go = action => `data-rd-action="${action}"`;

  /* ---- Clock, sun and weather of the destination ---- */
  const suns = new Map();
  function city() {
    const tools = window.TripLog.features.travelCompanion.toolsModel, known = tools.destination(state) || tools.cityList(state).find(row => row.id === 'destination');
    if (known) return known;
    const zone = M.defaultZone(state), scene = window.TripLog.features.home.tripSummary.scene(state), point = window.TripLog.data.destinationCoordinates.get(scene?.destinationId || scene?.id);
    return zone && point ? { ...point, zone } : null;
  }
  function sunOn(date) {
    let place; try { place = city(); } catch (_) { return null; }
    if (!place) return null;
    const key = `${place.lat}|${place.lon}|${place.zone}|${date}`;
    if (suns.has(key)) return suns.get(key);
    suns.set(key, null);
    window.TripLog.features.travelCompanion.tools.libraries().then(library => {
      try { suns.set(key, window.TripLog.features.travelCompanion.toolsModel.solar(place, date, library.sunCalc)); } catch (_) { suns.set(key, null); }
      clearTimeout(sunOn.timer); sunOn.timer = setTimeout(() => window.dispatchEvent(new Event('triplog:weather')), 0);
    }).catch(() => { suns.delete(key); });
    return null;
  }
  const zoneTime = zone => { try { return new Intl.DateTimeFormat('en-GB', { timeZone: zone || undefined, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()); } catch (_) { return ''; } };
  function describe(trip = state) {
    const zone = M.defaultZone(trip);
    return G.describe(trip, { today: M.dateInZone(zone || undefined), time: zoneTime(zone), weather: date => weather.day(trip, date), sun: sunOn, editable: canEdit() });
  }

  /* ---- Saving through the same path as the plan editor ---- */
  async function commit(next, label) {
    if (busy || !next?.changed || !canEdit()) return false;
    const tripId = state.id, previous = { itineraryItems: state.itineraryItems, entries: state.entries, travelCompanion: state.travelCompanion };
    busy = true;
    Object.assign(state, { itineraryItems: next.itineraryItems, entries: next.entries, travelCompanion: next.travelCompanion });
    ui.undo = null;
    try {
      if (!await saveAndRender()) {
        if (state.id === tripId) { Object.assign(state, previous); render_(); }
        showToast('저장 실패. 저장 상태 확인'); return false;
      }
      if (state.id !== tripId) return true;
      if (window.TripLogSyncRepository?.cached(tripId)?.conflicts.length) { showToast('변경 보관. 저장 상태에서 겹친 변경 확인'); return true; }
      if (next.undo) offerUndo(label, next.undo);
      return true;
    } finally { busy = false; }
  }
  const render_ = () => window.TripLog.core?.render ? window.TripLog.core.render() : globalThis.render();
  function offerUndo(label, record) {
    ui.undo = { label, record, trip: state.id };
    window.TripLog.ui.toast.show({ title: label, note: '일정 저장', undo });
    if (active()) render();
  }
  async function undo() {
    const row = ui.undo; if (!row || row.trip !== state.id || busy) return;
    const next = V.undo(state, row.record, window.TripLogSyncModel?.equal);
    ui.undo = null;
    if (!next) { render(); showToast('그사이 바뀐 일정이라 되돌리기 불가'); return; }
    if (await commit({ changed: true, ...next })) { showToast('되돌림'); mount?.querySelector('h1')?.focus?.({ preventScroll: true }); }
  }

  /* ---- Page parts ---- */
  function head(on, layout) {
    const seg = `<div class="gl-seg no" role="tablist" aria-label="요약 보기 방식">${VIEWS.map(([id, label]) => `<button type="button" class="btn" role="tab" id="glTab-${id}" data-gl="view" data-value="${id}" aria-selected="${id === on}" aria-controls="glPanel" tabindex="${id === on ? 0 : -1}">${label}</button>`).join('')}</div>`;
    if (!layout.desk) return `<div class="gl-head"><h1 class="gl-title" tabindex="-1">요약</h1>${seg}</div>`;
    return `<div class="gl-head is-desk"><h1 class="gl-title" tabindex="-1">요약</h1><div class="row g10">${seg}<button type="button" class="btn gl-main is-white" data-gl="edit">${ic('list', 20)}<span>날짜별 편집</span></button><button type="button" class="btn gl-main is-white" data-gl="share">${ic('share', 20, 'sky')}<span>저장·공유</span></button></div></div>`;
  }
  const actCards = view => [canEdit() ? ['add-plan', '일정 추가', 'pinkL', 'data-gl="add"'] : null, canEdit() && view.dates.length > 1 ? ['act-swap', '날짜 바꾸기', 'skyL', 'data-gl="swap" aria-haspopup="dialog"'] : null, ['act-share', '저장·공유', 'lilacL', 'data-gl="share"']].filter(Boolean);
  const total = () => costs.summarize(state, { members: K_members() });
  const K_members = () => window.TripLog.features.collaboration.tripCollaboration.getTripMembers().length;
  function dayMoney(view) {
    const cost = total(), budget = Number(state.totalBudget) || 0, today = view.phase === 'during' ? view.today : '', left = view.dates.filter(date => view.phase !== 'during' || date >= today).length;
    const spent = date => costs.summarize(state, { date }).dayTotal;
    const perDay = budget > 0 && view.dates.length ? view.phase === 'after' ? (budget - cost.pretrip) / view.dates.length : left ? Math.floor((budget - cost.total + (today ? spent(today) : 0)) / left) : 0 : 0;
    return { cost, perDay: Math.max(0, perDay), rows: view.days.map(day => ({ weekday: day.weekday, day: day.day, amount: spent(day.date), today: day.today, ahead: view.phase === 'before' || view.phase === 'during' && day.date > today })) };
  }
  // Stops without a day, or without a time, wait here until they get a slot.
  function waiting(view) { return canEdit() ? [...view.outside.filter(item => !V.pinned(state, item)).map(item => ({ item, day: null })), ...view.days.filter(day => !day.past).flatMap(day => day.untimed.filter(row => !row.done && !V.pinned(state, row.item)).map(row => ({ item: row.item, day })))] : []; }
  const stay = item => { const span = G.span(item); return span?.end ? span.end - span.start : 60; };
  function firstGap(view, item, only) {
    const length = stay(item);
    for (const day of view.days) {
      if (day.past || only && day.date !== only) continue;
      let at = Math.max(600, day.today && view.now !== null ? Math.ceil((view.now + 10) / 10) * 10 : 0);
      for (const row of [...day.blocks].sort((a, b) => a.start - b.start)) { if (row.start - 15 >= at + length) break; at = Math.max(at, row.stop + 20); }
      if (at + length <= 1290) return { date: day.date, time: M.clock(Math.ceil(at / 5) * 5) };
    }
    return null;
  }
  const plus = size => `<span class="row ctr no bg-yellow b" style="width:${size}px;height:${size}px;border-radius:50%;box-shadow:0 2px 0 ${C.ink}">${ic('plus', Math.round(size * .6))}</span>`;
  function waitingCards(view, vertical) {
    const rows = waiting(view); if (!rows.length) return '';
    const note = ({ item, day }) => day ? `${day.weekday} ${day.day}일` : G.span(item)?.end ? `${Math.floor(stay(item) / 60)}:${String(stay(item) % 60).padStart(2, '0')}` : '날짜 미정';
    const title = `<div class="row btw ${vertical ? '' : 'px16'}"><h2 class="gl-h row g8" id="glWaiting">담아 둔 곳<span class="disp bg-yellow b" style="font-size:16px;line-height:23px;border-radius:13px;padding:0 9px">${rows.length}</span></h2></div>`;
    if (vertical) return `<section aria-labelledby="glWaiting">${title}<div class="col g10 mt12">${rows.map(row => { const look = G.look(row.item, state); return `<div class="row g10 b bg-white hid" style="height:72px;border-radius:16px;box-shadow:0 2.5px 0 ${C.ink};padding-right:12px"><button type="button" class="btn grow row g10" style="height:100%;justify-content:flex-start;text-align:left" data-gl="stop" data-id="${text(row.item.id)}"><span class="row ctr no bg-${look.tone}L" style="width:92px;height:100%;border-right:1.5px solid ${C.ink}">${T.picture(look.art, 80)}</span><span class="grow"><span class="f15 w8 cut lh20" style="display:block">${text(G.place(row.item))}</span><span class="row g4 f13 w7 c-sub">${ic(row.day ? 'cal' : 'clock', 17, 'sky')}${text(note(row))}</span></span></button><button type="button" class="btn no" style="width:44px;height:44px;margin-right:-4px" data-gl="place" data-id="${text(row.item.id)}" aria-label="${text(G.place(row.item))} 빈 시간에 넣기">${plus(36)}</button></div>`; }).join('')}</div></section>`;
    return `<section class="pt20" aria-labelledby="glWaiting">${title}<div class="row g12 gl-swipe-x" tabindex="0" role="group" aria-labelledby="glWaiting" style="margin-top:10px;padding:0 16px 5px">${rows.map(row => { const look = G.look(row.item, state); return `<div class="no rel b bg-white" style="width:128px;height:138px;border-radius:16px;box-shadow:0 3px 0 ${C.ink}"><button type="button" class="btn w100" style="display:block;height:100%;text-align:left" data-gl="stop" data-id="${text(row.item.id)}"><span class="row ctr bg-${look.tone}" style="height:76px;border-radius:14px 14px 0 0;border-bottom:1.5px solid ${C.ink}">${T.picture(look.art, 108)}</span><span style="display:block;padding:9px 11px 0"><span class="f15 w8 cut lh20" style="display:block;padding-right:0">${text(G.place(row.item))}</span><span class="row g4 f13 w7 c-sub" style="margin-top:2px">${ic(row.day ? 'cal' : 'clock', 16, 'sky')}${text(note(row))}</span></span></button><button type="button" class="btn abs" style="right:2px;top:54px;width:44px;height:44px" data-gl="place" data-id="${text(row.item.id)}" aria-label="${text(G.place(row.item))} 빈 시간에 넣기">${plus(32)}</button></div>`; }).join('')}</div></section>`;
  }
  // Shapes of what could go here, while the trip has nothing yet.
  const bare = view => view.dates.length && !view.count && !view.stays.length && !view.days.some(day => day.blocks.length || day.untimed.length);
  function emptySlots({ X, y, cols, gap, H, view }) {
    const last = view.days.length - 1, wideCol = cols[0] > 100, radius = wideCol ? 16 : 12, z = wideCol ? 44 : 30, word = wideCol ? 'f16' : 'f13';
    const slot = (i, from, to, body, attributes, label) => `<button type="button" class="btn abs col ctr g4 gl-slot" ${attributes} aria-label="${label}" style="left:${X[i]}px;width:${cols[i] - gap}px;top:${y(from)}px;height:${y(to) - y(from)}px;border-radius:${radius}px;z-index:2">${body}</button>`;
    const flight = (i, from, to, label) => slot(i, from, to, `<span style="opacity:${wideCol ? 1 : .55}">${T.picture('airport', Math.min(cols[i] - gap - 8, wideCol ? 112 : 60))}</span><span class="${word} w8">${label}</span>`, go('companion-transport-new'), `${label} 교통 추가`);
    const add = (i, from, to) => slot(i, from, to, `${plus(z)}${wideCol ? '<span class="f15 w8 mt4">일정 추가</span>' : ''}`, `data-gl="add" data-date="${view.days[i].date}" data-time="${M.clock(from)}"`, `${view.days[i].weekday}요일 일정 추가`);
    const bed = wideCol ? [54, 104, 25] : [44, 78, 21], right = Math.max(X[0] + 60, X[last] + (last ? 0 : cols[0]) - 16 - 0);
    return `${last ? flight(0, 620, 800, '가는 편') + add(0, 840, 1020) : add(0, 540, 1020)}${view.days.slice(1, -1).map(day => add(day.index, 540, 1020)).join('')}${last ? add(last, 540, 730) + flight(last, 770, 950, '오는 편') : ''}${last ? `<button type="button" class="btn abs g8 row ctr" ${go('companion-stay-new')} aria-label="숙소 추가" style="left:${X[0] + 8}px;width:${right - X[0]}px;top:${H - bed[1]}px;height:${bed[0]}px;border:2px dashed #fff;border-radius:${bed[0] / 2}px;background:rgba(255,255,255,.12);color:#fff;z-index:2">${ic('bed', bed[2], '', '#fff')}<span class="f14 w8">숙소</span>${ic('plus', 17, '', '#fff')}</button>` : ''}`;
  }

  function timeTable(view, layout, coins) {
    const wide = view.days.findIndex(day => day.date === ui.wide), empty = bare(view);
    const move = ui.move && find(ui.move.id) ? ui.move : null;
    table = T.table(view, {
      width: layout.table, wide: wide < 0 ? null : wide, mode: !layout.desk && ui.layer === 'money' && !move && !empty && wide < 0 ? 'money' : '', select: ui.peek, ghost: move ? move.id : '', full: view.phase === 'after', money: R.man,
      ...(empty && !layout.desk ? { size: { ph: 31 } } : {}),
      layer: geometry => `${empty && canEdit() ? emptySlots(geometry) : ''}${coins ? coinLayer(view, geometry) : ''}${move ? `<div data-gl-layer>${moveLayer(view, geometry, move)}</div>` : ''}`,
    });
    return table.html;
  }
  function coinLayer(view, { X, y, cols, gap, top, bottom }) {
    const rows = G.coins(state, view), floor = new Map();
    return rows.map(row => {
      const r = Math.min(32, Math.max(11, Math.sqrt(row.amount) * .07)), w = cols[row.index] - gap, cx = X[row.index] + w / 2, z = Math.ceil(r * 2 + 6), big = r > 17;
      const cy = Math.min(bottom - r, Math.max(top + r, y(row.at), (floor.get(row.index) ?? -Infinity) + r + 2)); floor.set(row.index, cy + r);
      const disc = `<svg class="tk-svg no" width="${z}" height="${z}" viewBox="${-z / 2} ${-z / 2} ${z} ${z}" aria-hidden="true"><circle cy="2.5" r="${r}" fill="${C.ink}" stroke="${C.ink}" stroke-width="1.6"/><circle r="${r}" fill="${row.pre ? C.lilac : C.yellow}" stroke="${C.ink}" stroke-width="1.6"/><circle r="${r - (r > 26 ? 4.5 : big ? 2.8 : 3.5)}" fill="none" stroke="${row.pre ? '#9C86DC' : '#D9A410'}" stroke-width="1.5"${big ? ' stroke-dasharray="2 3"' : ''}/>${big ? '' : `<path d="M-3-4L0 0l3-4M0 0v5M-3 1.5h6" fill="none" stroke="${C.ink}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`}</svg>`;
      const label = `role="img" aria-label="${text(row.name)} ${text(formatWon(Math.round(row.amount)))}"`;
      return big ? `<div class="abs" ${label} style="left:${cx - z / 2}px;top:${cy - z / 2}px;z-index:5">${disc}<span class="abs row ctr disp nw t0 l0 w100" style="height:100%;font-size:${r > 26 ? 16 : r > 22 ? 13.5 : 12.5}px">${R.man(row.amount)}</span></div>` : `<div class="abs row ctr" ${label} style="left:${X[row.index]}px;width:${w}px;top:${cy - z / 2}px;z-index:5">${disc}<span class="disp nw" style="font-size:12px;margin-left:-3px">${R.man(row.amount)}</span></div>`;
    }).join('');
  }
  const credit = () => describe.wet ? `<p class="gl-credit px16 pt16"><a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">날씨 Open-Meteo</a></p>` : '';

  function nums(rows) {
    return `<div class="b hard bg-white" style="border-radius:18px;padding:2px 16px">${rows.map(([icon, tone, label, value], i) => `<div class="row g8" style="height:60px;${i ? `border-top:1.5px dashed ${C.edge}` : ''}">${ic(icon, 24, tone)}<span class="grow f15 w7">${label}</span>${typeof value === 'number' ? R.hours(value, 23) : `<span class="disp nw" style="font-size:24px;line-height:30px">${text(value)}</span>`}</div>`).join('')}</div>`;
  }
  function dayStats(day) {
    return [['pin', 'pink', '장소', String(day.places)], ['camera', 'mint', '관광', day.visit], ['train', 'sky', '이동', day.move]];
  }
  const tripStats = view => [['pin', 'pink', '다녀온 곳', String(view.places)], ['train', 'sky', '이동', view.move], ['coin', 'yellow', '쓴 돈', R.man(total().total)]];

  function timeBody(view, layout) {
    const day = view.days.find(row => row.date === ui.wide), money = ui.layer === 'money' && !layout.desk && !day && !bare(view), w = layout.usable;
    if (!view.dates.length) return `<div class="px16 pt20">${K.dashed('여행 날짜 정하기', 'trip-edit-current')}</div>`;
    const frame = `<div class="gl-frame">${timeTable(view, layout, money)}</div>`;
    if (layout.desk) return `<div class="gl-split"><section class="gl-board-side no" style="width:${layout.table}px;background:${T.SKY.night}" aria-label="시간표">${frame}</section><aside class="gl-aside">${deskAside(view, layout.aside, day)}</aside></div>`;
    if (ui.move) return `${frame}${dock(view, layout)}`;
    let rest = '';
    if (day) rest = `<section class="px16 pt16" aria-label="${day.weekday}요일">${R.stats(w, dayStats(day))}${day.sun?.sunset ? `<div class="mt12">${R.sun(w, day.sun, { at: day.today ? view.now : null })}</div>` : ''}<div class="gl-cols g10 mt16">${button(`${day.weekday}요일 열기`, { attributes: `data-gl="edit-day" data-date="${day.date}"` })}${button('동선 보기', { kind: 'white', icon: 'route', fill: 'mint', attributes: `data-gl="route-day" data-date="${day.date}"` })}</div></section>`;
    else if (bare(view)) rest = canEdit() ? `<section class="px16 pt20">${R.acts([['add-booking', '예약 추가', 'skyL', go('companion-transport-new')], ['add-plan', '일정 추가', 'pinkL', 'data-gl="add"'], ['act-share', '저장·공유', 'lilacL', 'data-gl="share"']])}</section>` : '';
    else if (view.phase === 'after') rest = `<section class="px16 pt20">${R.stats(w, tripStats(view))}<div class="gl-cols g10 mt16">${R.tall('add-diary', '돌아보기', 'pinkL', go('nav-report'))}${R.tall('act-share', '포스터', 'lilacL', 'data-gl="share" data-value="poster"')}</div></section>`;
    else {
      const cards = waitingCards(view), acts = `<div class="${layout.tablet ? 'mt16' : ''}">${R.acts(actCards(view))}</div>`;
      const sums = () => { const row = dayMoney(view); return `${R.layer('money', `<span class="disp nw" style="font-size:24px">${text(formatWon(Math.round(row.cost.total)))}</span>`)}<section class="px16 pt12">${R.money(row.rows, layout.lower, { perDay: row.perDay })}<div class="mt12">${R.paid(layout.lower, row.cost.during, row.cost.pretrip)}</div><div class="gl-cols g10 mt16">${canEdit() ? button('지출 적기', { icon: 'plus', attributes: go('expense-new') }) : ''}${button('예산 보기', { kind: 'white', attributes: go('nav-budget') })}</div></section>`; };
      const moves = () => `${R.layer('move', R.hours(view.move, 25))}<section class="px16 pt12">${R.rails(view, layout.lower)}</section>`;
      const now = view.days.find(row => row.today) || view.days[0], sun = now.sun?.sunset ? now : null;
      if (layout.tablet) rest = `${cards}<div class="row g20 top" style="padding-right:16px"><div class="grow">${money ? sums() : moves()}</div><div class="no pt16" style="width:${layout.side}px">${sun ? R.sun(layout.side, sun.sun, { at: sun.today ? view.now : null }) : ''}${acts}</div></div>`;
      else rest = view.phase === 'before' && cards ? `${cards}<section class="px16 pt20">${acts}</section>` : `${cards}${money ? sums() : moves()}${money ? '' : `<section class="px16 pt20">${acts}</section>`}`;
    }
    return `${frame}${rest}${credit()}`;
  }
  function deskAside(view, w, day) {
    const title = (label, right = '') => `<div class="row btw" style="min-height:30px"><h2 class="gl-h">${label}</h2>${right}</div>`;
    if (ui.move) return dock(view, { usable: w, desk: true });
    if (day) return `<div class="row btw g8"><h2 class="gl-h is-big cut">${text(day.title)}</h2>${day.weather ? `<span class="row g6 no">${ic(day.weather.icon, 25, day.weather.fill)}<span class="disp" style="font-size:21px">${day.weather.max}°C</span></span>` : ''}</div><div class="f15 w7 num">${day.month}.${day.day} ${day.weekday}요일</div><div class="mt16">${nums(dayStats(day))}</div>${day.sun?.sunset ? `<div class="mt20">${R.sun(w, day.sun, { at: day.today ? view.now : null })}</div>` : ''}<div class="col g10 mt20">${button(`${day.weekday}요일 열기`, { attributes: `data-gl="edit-day" data-date="${day.date}"` })}${button('동선 보기', { kind: 'white', icon: 'route', fill: 'mint', attributes: `data-gl="route-day" data-date="${day.date}"` })}</div>${credit()}`;
    if (bare(view)) return canEdit() ? `${title('빈 여행 채우기')}<div class="col g12 mt12">${R.tall('add-booking', '예약 추가', 'skyL', go('companion-transport-new'), { a: [92, 90] })}${R.tall('add-plan', '일정 추가', 'pinkL', 'data-gl="add"', { a: [92, 90] })}${R.tall('act-share', '저장·공유', 'lilacL', 'data-gl="share"', { a: [92, 90] })}</div>` : '';
    const row = dayMoney(view), sum = `<span class="disp nw" style="font-size:${view.phase === 'after' ? 22 : 24}px">${text(formatWon(Math.round(row.cost.total)))}</span>`, money = `${title('쓴 돈', sum)}<div class="mt4">${R.money(row.rows, w, { max: 84, perDay: row.perDay })}</div>`;
    if (view.phase === 'after') return `${title('여행 기록')}<div class="mt12">${nums(tripStats(view))}</div><div class="mt24">${money}</div><div class="col g12 mt24">${R.tall('add-diary', '돌아보기', 'pinkL', go('nav-report'), { a: [92, 90] })}${R.tall('act-share', '포스터', 'lilacL', 'data-gl="share" data-value="poster"', { a: [92, 90] })}</div>${credit()}`;
    const cards = waitingCards(view, true), now = view.days.find(row_ => row_.today) || view.days[0];
    if (view.phase === 'before' && cards) return `${cards}<div class="mt20">${R.acts(actCards(view), { h: 92, a: 44, f: 'f14' })}</div>${credit()}`;
    return `${title('이동', R.hours(view.move, 24))}<div style="margin-top:6px">${R.rails(view, w, { rh: 43 })}</div><div class="mt24">${money}</div>${now.sun?.sunset ? `<div class="mt24">${R.sun(w, now.sun, { at: now.today ? view.now : null })}</div>` : ''}<div class="mt20">${R.acts(actCards(view), { h: 76, a: 38, f: 'f14' })}</div>${cards ? `<div class="mt24">${cards}</div>` : ''}${credit()}`;
  }

  /* ---- Details of one block ---- */
  function sunsetStrip(item, day, w, slim) {
    const set = M.minutes(day?.sun?.sunset), span = G.span(item);
    if (set === null || !span?.end || set <= span.start || set >= span.end) return '';
    const label = G.clock(set);
    if (slim) return `<div class="row g10 mt12" style="height:44px;padding:0 12px;border-radius:12px;background:${T.SKY.gold}">${T.halfSun(30)}<span class="f15 w7 grow">일몰</span><span class="disp" style="font-size:20px">${label}</span></div>`;
    const x = value => (value - span.start) / (span.end - span.start) * w, at = Math.min(w - 78, Math.max(78, x(set))), cut = value => Math.max(0, Math.min(w, value)).toFixed(1);
    return `<div class="rel mt16 hid b" style="height:62px;border-radius:12px"><svg class="tk-svg" width="${w}" height="62" viewBox="0 0 ${w} 62" aria-hidden="true"><path d="M0 0h${w}v62H0z" fill="${T.SKY.gold}"/><path d="M${cut(x(set))} 0H${w}v62H${cut(x(set))}z" fill="${T.SKY.peach}"/><path d="M${cut(x(set + 20))} 0H${w}v62H${cut(x(set + 20))}z" fill="${T.SKY.dusk}"/><path d="M${cut(x(set + 40))} 0H${w}v62H${cut(x(set + 40))}z" fill="${T.SKY.eve}"/><path d="M${(at - 24).toFixed(1)} 62a24 24 0 0 1 48 0z" fill="${C.yellow}" stroke="${C.ink}" stroke-width="1.5"/></svg><span class="abs f13 w7 num" style="left:12px;top:10px">${G.short(item.time)}</span><span class="abs f13 w8 num tc" style="left:${(at - 45).toFixed(1)}px;top:10px;width:90px">일몰 ${label}</span><span class="abs f13 w7 num" style="right:12px;top:10px;color:${span.end > set + 45 ? '#fff' : C.ink}">${G.short(item.endTime)}</span></div>`;
  }
  function details(item, w, slim) {
    const view = describe(), day = view.days.find(row => row.date === item.date), booking = M.reservationForItem(state, item), look = G.look(item, state), legs = G.legsTo(item), span = G.span(item);
    const list = day ? M.dayItems(state, day.date) : [], before = list[list.findIndex(row => row.id === item.id) - 1], length = legs.reduce((sum, leg) => sum + leg.duration, 0), ended = before ? G.span(before)?.end ?? null : null;
    const depart = span && length ? ended !== null && ended + length <= span.start ? ended : span.start - length : null, tickets = booking?.type === 'activity' && Number(booking.guests) > 0 ? Number(booking.guests) : 0;
    const when = `${day ? `${day.weekday} ` : item.date ? `${K.shortDate(item.date)} ` : '날짜 미정 '}${span ? `${G.short(item.time)}${item.endTime ? ` – ${span.end > G.DAY ? '다음 날 ' : ''}${G.short(item.endTime)}` : ''}` : '시간 미정'}`;
    const href = M.directions(item, state), query = [item.place, item.location].filter(Boolean).join(' '), map = query ? buildTripPlaceSearchUrl(query, state) : '', size = slim ? [84, 64] : [w < 330 ? 84 : 104, w < 330 ? 64 : 78], pinned = V.pinned(state, item);
    const second = booking ? `<button type="button" class="btn gl-main is-white w100" ${go('reservation-open')} data-id="${text(booking.id)}" data-occurrence="${text(booking.occurrenceId || '')}">${ic('ticket', 20, 'mint')}<span>${tickets ? `티켓 ${tickets}` : '예약'}</span></button>` : map ? button('지도', { kind: 'white', icon: 'map', fill: 'mint', href: map }) : '';
    const tools = canEdit() ? [['clock', 'sky', '시간 변경', `data-gl="time" data-id="${text(item.id)}"`], pinned ? ['ticket', 'pink', '예약 보기', booking ? `${go('reservation-open')} data-id="${text(booking.id)}"` : go('companion-wallet')] : ['cal', 'pink', '날짜 변경', `data-gl="move" data-id="${text(item.id)}"`], ['edit', 'mint', '일정 편집', `${go('plan')} data-id="${text(item.id)}"`]] : [];
    return `<div class="row g14 top"><div class="row ctr no b bg-${look.tone}" style="width:${size[0]}px;height:${size[1]}px;border-radius:${slim ? 12 : 14}px">${T.picture(look.art, size[0] - 6)}</div><div class="grow"><h1 class="gl-peek-title" id="glPeekTitle" tabindex="-1">${text(G.place(item))}</h1><div class="${slim ? 'f15' : 'f16'} w7 num">${text(when)}</div>${booking ? `<div class="row g4 f14 w7 mt4">${ic('check', 17, '', 'green')}예약 완료</div>` : ''}</div><button type="button" class="btn no gl-close" data-gl="close" aria-label="닫기">${ic('x', 22)}</button></div>${item.memo ? `<p class="gl-memo mt12">${text(item.memo)}</p>` : ''}${sunsetStrip(item, day, w - 3, slim)}${legs.length ? `<div class="${slim ? 'mt12' : 'mt16'}">${R.way(w, legs, { depart: depart === null || depart < 0 ? '' : G.clock(depart), arrive: depart === null || depart < 0 ? '' : G.clock(depart + length) })}</div>` : ''}<div class="gl-cols ${slim ? 'g8' : 'g10'} mt16">${href ? button('길찾기', { icon: 'nav', fill: 'white', href }) : ''}${second}</div>${tools.length ? `<div class="${slim ? 'mt12' : 'mt16'}">${R.tools(w, tools, slim ? 66 : 70, slim ? 28 : 30)}</div>` : ''}`;
  }
  function closePeek({ focus = true } = {}) {
    const id = ui.peek; if (!id) return;
    ui.peek = '';
    if (sheet?.open) sheet.close();
    $('#glPop')?.remove();
    if (active()) { render(); if (focus) mount.querySelector(`[data-gl="stop"][data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }); }
  }
  function openPeek(id) {
    const item = find(id); if (!item) return;
    if (ui.peek && ui.peek !== id) closePeek({ focus: false });
    ui.peek = id;
    render();
    if (layoutNow().desk && ui.view === 'time') { $('#glPeekTitle')?.focus({ preventScroll: true }); return; }
    if (!sheet) {
      sheet = window.TripLog.ui.dialog.create({ id: 'glPeek', className: 'tk-sheet gl-sheet', labelledBy: 'glPeekTitle', dismissOutside: true, fallbackFocus: () => mount?.querySelector('h1'), markup: '<div class="tk-grabber"></div><div class="gl" data-gl-peek></div>', onClose: () => { if (ui.peek) closePeek(); } });
      sheet.addEventListener('click', act);
    }
    const width = Math.min(480, document.documentElement.clientWidth) - 32;
    sheet.querySelector('[data-gl-peek]').innerHTML = details(item, width, false);
    window.TripLog.ui.dialog.open(sheet, { returnFocus: mount.querySelector(`[data-gl="stop"][data-id="${CSS.escape(id)}"]`) || document.activeElement });
  }
  function popover(view) {
    const item = ui.peek && find(ui.peek), row = item && view.days.flatMap(day => day.blocks.map(block => ({ block, day }))).find(row_ => row_.block.id === ui.peek), day = row?.day || view.days.find(row_ => row_.date === item?.date);
    if (!item || !table) return '';
    const w = 338, i = day?.index ?? 0, right = table.X[i] + table.cols[i] + 4, scroll = mount?.querySelector('[data-gl-scroll]')?.scrollLeft || 0, flip = right - scroll + w > table.W && right - scroll + w > layoutNow().table, left = flip ? Math.max(8, table.X[i] - scroll - w - 12) : right - scroll, anchor = row ? table.y((row.block.start + Math.min(row.block.stop, table.h1 * 60)) / 2) : table.hh + 30;
    return `<div class="abs b bg-white gl-pop${flip ? ' is-flipped' : ''}" id="glPop" role="dialog" aria-labelledby="glPeekTitle" style="left:${Math.round(left)}px;width:${w}px;--anchor:${Math.round(anchor)}px" data-anchor="${Math.round(anchor)}">${details(item, w - 35, true)}</div>`;
  }
  // Placed after drawing, when its height is known.
  function settlePopover() {
    const pop = $('#glPop'); if (!pop || !table) return;
    const anchor = Number(pop.dataset.anchor), top = Math.max(8, Math.min(table.H - pop.offsetHeight - 12, anchor - pop.offsetHeight * .6));
    pop.style.top = `${Math.round(top)}px`; pop.style.setProperty('--arrow', `${Math.round(Math.min(pop.offsetHeight - 40, Math.max(14, anchor - top - 13)))}px`);
  }

  /* ---- Moving a stop: by dragging, or with buttons and arrow keys ---- */
  function startMove(id, target = {}) {
    const item = find(id), reason = V.pinned(state, item);
    if (!item || !canEdit()) return false;
    if (reason) { showToast(reason === 'stay' ? '숙소 날짜는 예약에서 변경' : '예약한 교통편은 예약에서 변경'); return false; }
    const view = describe(), ahead = view.days.filter(day => !day.past), here = view.days.find(day => day.date === item.date), other = ahead.find(day => day.date > item.date) || ahead.find(day => day.date !== item.date) || here || view.days[0];
    if (!other) return false;
    if (ui.peek) closePeek({ focus: false });
    ui.view = 'time'; ui.wide = '';
    ui.move = { id, date: target.date || other.date, time: target.time || item.time || '10:00', drag: Boolean(target.drag) };
    render();
    if (!target.drag) { const dock_ = mount.querySelector('.gl-dock, .gl-aside'); dock_?.querySelector('[data-gl="move-day"]:not(:disabled)')?.focus({ preventScroll: true }); showLanding(); }
    return true;
  }
  function showLanding() { mount?.querySelector('.gl-landing')?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: still.matches ? 'auto' : 'smooth' }); }
  function moveLayer(view, { X, y, cols, gap, top, bottom, view: shown }, move) {
    const item = find(move.id), index = view.days.findIndex(day => day.date === move.date); if (!item || index < 0) return '';
    const next = V.times(item, move.time), start = M.minutes(next.time) ?? 600, length = G.span(item)?.end ? stay(item) : 60, w = cols[index] - gap, y0 = y(start), h = Math.max(26, Math.min(y(start + length), bottom) - y0), look = G.look(item, state), legs = G.legMinutes(item), big = w > 100;
    const held = Math.min(Math.max(w + 30, 104), 240), left = Math.max(X[0] - 6, Math.min(X.at(-1) + cols.at(-1) - held, X[index] - 18));
    return `<div class="abs gl-drop" style="left:${X[index] - 4}px;width:${w + 8}px;top:${top - 8}px;height:${bottom - top + 8}px"></div>${legs && y(start - legs) > top ? `<div class="abs row ctr f12 w7 num" style="left:${X[index]}px;width:${w}px;top:${y(start - legs)}px;height:${Math.max(18, y0 - y(start - legs))}px;z-index:7;color:${table?.dark?.(y0) ? '#fff' : C.ink}">${ic('train', 15, '', table?.dark?.(y0) ? '#fff' : C.ink)}<span style="margin-left:4px">${legs}분</span></div>` : ''}<div class="abs gl-landing" style="left:${X[index]}px;width:${w}px;top:${y0}px;height:${h}px"></div><div class="abs gl-held bg-${look.tone}" style="left:${left}px;width:${held}px;top:${y0 - 6}px;height:${Math.max(48, h + 8)}px"><div class="${big ? 'f16' : 'f15'} w8 lh18 cut">${text(G.place(item))}</div><div class="f13 w7 num nw">${G.short(next.time)}${next.endTime ? ` – ${G.short(next.endTime)}` : ''}</div></div>`;
  }
  const moveTitle = (view, move) => `${view.days.find(day => day.date === move.date)?.weekday || ''}요일로 옮기는 중`;
  function dock(view, { usable, desk: inAside }) {
    const move = ui.move, item = move && find(move.id); if (!item) return '';
    const from = view.days.find(day => day.date === item.date), to = view.days.find(day => day.date === move.date), index = view.days.indexOf(to), look = G.look(item, state), next = V.times(item, move.time);
    const step = (kind, delta, icon, label, off) => `<button type="button" class="btn no gl-step" data-gl="move-${kind}" data-delta="${delta}" aria-label="${label}"${off ? ' disabled' : ''}>${ic(icon, 20)}</button>`;
    const tight = usable < 330, same = move.date === item.date && next.time === (item.time || '');
    const ticket = `<div data-gl-ticket>${R.moveTicket(usable, { picture: look.art, tone: look.tone, name: G.place(item), from: [from?.weekday || '미정', G.short(item.time)], to: [to.weekday, G.short(next.time)] })}</div>`;
    const cancel = `<div class="row ctr gl-cancel mt12" data-gl-cancel>${ic('undo', 20)}여기 놓으면 취소</div>`;
    const controls = `<div class="row btw ${tight ? '' : 'g8'} mt12"><div class="row ${tight ? 'g2' : 'g6'}" role="group" aria-label="옮길 날짜">${step('day', -1, 'left', '하루 앞으로', index <= 0)}<span class="disp tc" style="min-width:${tight ? 50 : 52}px;font-size:${tight ? 18 : 19}px" aria-live="polite">${to.weekday} ${to.day}</span>${step('day', 1, 'right', '하루 뒤로', index >= view.days.length - 1)}</div><div class="row ${tight ? 'g2' : 'g6'}" role="group" aria-label="옮길 시각">${step('time', -10, 'minus', '10분 앞으로', M.minutes(next.time) < 10)}<span class="disp tc" style="min-width:${tight ? 50 : 52}px;font-size:${tight ? 18 : 19}px" aria-live="polite">${G.short(next.time)}</span>${step('time', 10, 'plus', '10분 뒤로', false)}</div></div><div class="row g10 mt12"><div class="no" style="width:104px">${button('취소', { kind: 'white', attributes: 'data-gl="move-cancel"' })}</div><div class="grow">${button('옮기기', { icon: 'check', attributes: `data-gl="move-save"${same ? ' disabled' : ''}` })}</div></div>`;
    return `<section class="${inAside ? '' : 'gl-dock'}" aria-label="일정 옮기기">${inAside ? `<h2 class="gl-h mt4" style="margin-bottom:12px">${moveTitle(view, move)}</h2>` : ''}${ticket}${move.drag ? cancel : controls}</section>`;
  }
  function changeMove(change) {
    if (!ui.move) return;
    Object.assign(ui.move, change);
    render(); showLanding();
  }
  function cancelMove() {
    const id = ui.move?.id; ui.move = null; drag = null; render();
    if (id) mount.querySelector(`[data-gl="stop"][data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  }
  async function saveMove() {
    const move = ui.move, item = move && find(move.id); if (!item) { ui.move = null; render(); return; }
    const result = V.moveItem(state, move.id, { date: move.date, time: V.times(item, move.time).time }), day = describe().days.find(row => row.date === move.date);
    ui.move = null; drag = null;
    if (!result.changed) { render(); if (result.reason && result.reason !== 'same') showToast('옮기지 못함'); return; }
    if (result.bookings) showToast('예약한 곳에도 변경 필요');
    await commit(result, `${day.weekday}요일 ${G.short(result.item.time)}`);
    mount.querySelector(`[data-gl="stop"][data-id="${CSS.escape(move.id)}"]`)?.focus({ preventScroll: true });
  }

  function dragTarget(event) {
    const box = mount.querySelector('.gl-table').getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top - drag.offset, zone = mount.querySelector('[data-gl-cancel]')?.getBoundingClientRect();
    const over = zone && event.clientX >= zone.left && event.clientX <= zone.right && event.clientY >= zone.top - 6 && event.clientY <= zone.bottom + 60;
    let index = table.X.findIndex((left, i) => x < left + table.cols[i]); if (index < 0) index = table.X.length - 1;
    const minutes = Math.max(table.h0 * 60, Math.min(Math.min(1435, table.h1 * 60 - 20), Math.round((table.h0 * 60 + (y - table.top) / table.ph * 60) / 5) * 5));
    return { over, date: table.view.days[index].date, time: M.clock(minutes) };
  }
  function paintDrag(event) {
    const target = dragTarget(event); drag.last = event; drag.over = target.over;
    mount.querySelector('[data-gl-cancel]')?.classList.toggle('is-over', Boolean(target.over));
    if (target.over || target.date === ui.move.date && target.time === ui.move.time) return;
    Object.assign(ui.move, { date: target.date, time: target.time });
    const view = table.view, item = find(ui.move.id); if (!item) return;
    mount.querySelector('[data-gl-layer]').innerHTML = moveLayer(view, table, ui.move);
    const shell = document.createElement('div'); shell.innerHTML = dock(view, { usable: drag.usable, desk: layoutNow().desk });
    mount.querySelector('[data-gl-ticket]').innerHTML = shell.querySelector('[data-gl-ticket]').innerHTML;
    const title = mount.querySelector(layoutNow().desk ? '.gl-aside h2' : 'h1'); if (title) title.textContent = moveTitle(view, ui.move);
  }
  function edgeScroll() {
    if (!drag?.live) return;
    const event = drag.last, strip = mount.querySelector('[data-gl-scroll]'), box = strip.getBoundingClientRect(), dockTop = mount.querySelector('.gl-dock')?.getBoundingClientRect().top ?? innerHeight;
    const down = event.clientY > dockTop - 56 && event.clientY < dockTop ? 9 : event.clientY < 70 ? -9 : 0, side = event.clientX > box.right - 34 ? 8 : event.clientX < box.left + 46 ? -8 : 0;
    if (down) window.scrollBy(0, down); if (side) strip.scrollLeft += side;
    if (down || side) paintDrag(event);
    drag.frame = requestAnimationFrame(edgeScroll);
  }
  function beginDrag(event) {
    const pending = drag, block = mount.querySelector(`[data-gl="stop"][data-id="${CSS.escape(pending.id)}"]`), box = block?.getBoundingClientRect();
    clearTimeout(pending.timer);
    const item = find(pending.id);
    if (!startMove(pending.id, { drag: true, date: item?.date && M.days(state).includes(item.date) ? item.date : undefined, time: item?.time || undefined })) { drag = null; return; }
    drag = { ...pending, live: true, last: event, offset: box && item?.time ? pending.y - box.top : 14, usable: layoutNow().desk ? layoutNow().aside : layoutNow().usable };
    document.documentElement.classList.add('gl-moving');
    try { mount.setPointerCapture(pending.pointer); } catch (_) { /* The pointer may already be gone. */ }
    navigator.vibrate?.(12);
    paintDrag(event); drag.frame = requestAnimationFrame(edgeScroll);
  }
  function endDrag(save) {
    const current = drag; if (!current) return;
    clearTimeout(current.timer); cancelAnimationFrame(current.frame); document.documentElement.classList.remove('gl-moving');
    if (!current.live) { drag = null; return; }
    drag = null; mount.dataset.quiet = String(Date.now());
    if (save && !current.over) saveMove(); else cancelMove();
  }
  function pointers() {
    mount.addEventListener('pointerdown', event => {
      const block = event.target.closest('.gl-stop[data-id], .gl-loose[data-id]');
      if (!block || event.button || drag || ui.move || !event.isPrimary || !canEdit()) return;
      drag = { id: block.dataset.id, x: event.clientX, y: event.clientY, pointer: event.pointerId, touch: event.pointerType !== 'mouse', live: false };
      if (drag.touch) drag.timer = setTimeout(() => { if (drag && !drag.live) beginDrag(event); }, 380);
    });
    mount.addEventListener('pointermove', event => {
      if (!drag || event.pointerId !== drag.pointer) return;
      if (drag.live) { paintDrag(event); return; }
      const far = Math.hypot(event.clientX - drag.x, event.clientY - drag.y);
      if (drag.touch ? far > 9 : far > 5) { if (drag.touch) endDrag(false); else beginDrag(event); }
    });
    mount.addEventListener('pointerup', event => { if (drag?.pointer === event.pointerId) endDrag(true); });
    mount.addEventListener('pointercancel', event => { if (drag?.pointer === event.pointerId) endDrag(false); });
    // A held finger must not scroll the page under the stop it carries. The stop
    // is drawn anew when it is picked up, so the touched node itself listens too.
    const still = event => { if (drag?.live && event.cancelable) event.preventDefault(); };
    mount.addEventListener('touchmove', still, { passive: false });
    mount.addEventListener('touchstart', event => event.target.addEventListener('touchmove', still, { passive: false }), { passive: true });
    mount.addEventListener('contextmenu', event => { if (drag || event.target.closest('.gl-stop') && event.pointerType === 'touch') event.preventDefault(); });
    mount.addEventListener('dragstart', event => event.preventDefault());
  }

  /* ---- Swapping two days ---- */
  let swap = null;
  function openSwap() {
    const view = describe(); if (!canEdit() || view.dates.length < 2) return;
    const later = view.days.filter(day => view.phase !== 'during' || day.date > view.today), days = later.length > 1 ? later : view.days.filter(day => !day.past), pool = days.length > 1 ? days : view.days;
    const first = pool.find(day => day.date === ui.wide) || pool[0], second = pool[pool.indexOf(first) + 1] || pool[pool.indexOf(first) - 1];
    swap = { pick: [first.date, second.date], open: new Set(pool.map(day => day.date)), flipped: true };
    if (!swapDialog) {
      swapDialog = window.TripLog.ui.dialog.create({ id: 'glSwap', className: 'tk-page gl-page gl-swap', labelledBy: 'glSwapTitle', fallbackFocus: () => mount?.querySelector('h1'), markup: '<div class="gl" data-gl-swap></div>', onClose: () => { swap = null; } });
      swapDialog.addEventListener('click', act);
    }
    paintSwap(); window.TripLog.ui.dialog.open(swapDialog);
    swapDialog.querySelector('.gl-cal .btn.bg-yellow')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }
  function paintSwap() {
    if (!swap || !swapDialog) return;
    const view = describe(), [a, b] = [...swap.pick].sort(), first = view.days.find(day => day.date === a), second = view.days.find(day => day.date === b); if (!first || !second) return;
    const wide = document.documentElement.clientWidth >= 1000, W = wide ? 1068 : Math.min(620, document.documentElement.clientWidth), scroll = swapDialog.querySelector('.gl-cal')?.scrollLeft || 0;
    const effect = V.swapEffect(state, a, b, { weather: date => weather.day(state, date), sun: sunOn }), tw = 62, step = 74, tx = i => (wide ? 8 : 16) + i * step, calW = tx(view.days.length - 1) + tw + 16;
    const mid = [tx(first.index) + tw / 2, tx(second.index) + tw / 2];
    const tiles = view.days.map((day, i) => { const on = swap.pick.includes(day.date), off = !swap.open.has(day.date); return `<button type="button" class="btn abs ${on ? 'bg-yellow' : 'bg-white'}" data-gl="swap-day" data-date="${day.date}"${off ? ' disabled' : ''} aria-pressed="${on}" aria-label="${day.month}월 ${day.day}일 ${day.weekday}요일" style="left:${tx(i)}px;top:36px;width:${tw}px;height:66px;display:block;border-radius:14px;border:${on ? 2.5 : 1.5}px solid ${on ? C.ink : C.edge};${on ? `box-shadow:0 3px 0 ${C.ink};` : ''}">${[15, tw - 21].map(x => `<span class="abs bg-white" style="left:${x - (on ? 2.5 : 1.5)}px;top:-8px;width:7px;height:14px;border-radius:4px;border:1.5px solid ${on ? C.ink : C.faint}"></span>`).join('')}<span class="f13 w8 tc" style="display:block;line-height:17px;padding-top:9px">${day.weekday}</span><span class="disp tc" style="display:block;font-size:24px;line-height:28px">${day.day}</span></button>`; }).join('');
    const arc = `<svg class="tk-svg abs t0 l0" width="${calW}" height="112" viewBox="0 0 ${calW} 112" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M${mid[0]} 21Q${(mid[0] + mid[1]) / 2} -7 ${mid[1]} 19M${mid[1] - 11} 14L${mid[1]} 21l4-13M${mid[0] + 11} 14L${mid[0]} 21l-4-13" stroke="${C.ink}" stroke-width="2.4"/></svg>`;
    const calendar = `<div class="gl-cal gl-swipe-x" role="group" aria-label="바꿀 날짜 둘"><div class="rel" style="width:${calW}px;height:112px">${arc}${tiles}</div></div>`;
    const cw = wide ? 280 : Math.floor((W - 48) / 2), after = swap.flipped, limit = 7;
    const card = (at, source) => {
      const wet = G.WET.has(at.weather?.kind), rows = source.items.filter(item => item.theme !== 'transport' && !item.reservationStayDate && !(at !== source && V.pinned(state, item))), kept = at !== source ? at.items.filter(item => V.pinned(state, item) && !item.reservationStayDate && item.theme !== 'transport') : [], all = [...rows, ...kept], main = rows.map(item => G.look(item, state)).find(look => look.tone === 'mint') || rows.map(item => G.look(item, state))[0], ph = wide ? 142 : 104, z = wide ? 176 : Math.min(112, cw - 40);
      return `<article class="b hard bg-white hid" style="width:${cw}px;border-radius:18px" aria-label="${at.month}월 ${at.day}일 ${at.weekday}요일, ${text(source.title)}"><div class="row btw" style="height:50px;padding:0 10px;border-bottom:1.5px solid ${C.ink};background:${wet ? '#C9E3F2' : '#FFEFA6'}"><span class="row g6">${glance.board.badge(at, 29, 14)}<span class="disp" style="font-size:19px">${at.month}.${at.day}</span></span>${at.weather ? `<span class="row g4">${ic(at.weather.icon, 23, wet ? 'white' : at.weather.fill)}<span class="disp" style="font-size:16px">${at.weather.max}°</span></span>` : ''}</div><div class="rel hid" style="height:${ph}px;background:${glance.board.LAND[source.index % 5]};border-bottom:1.5px solid ${C.ink}"><span class="abs disp cut" style="left:12px;right:8px;top:8px;font-size:${source.title.length > 6 ? 17 : 20}px;line-height:25px;z-index:1">${text(source.title)}</span>${main ? `<span class="abs" style="right:8px;bottom:3px">${T.picture(main.art, z)}</span>` : ''}</div><div style="padding:3px 10px 5px;min-height:${Math.min(5, limit) * 50 + 8}px">${all.slice(0, limit).map((item, k) => { const look = G.look(item, state); return `<div class="row g8" style="height:50px;${k ? `border-top:1.5px dashed ${C.edge}` : ''}"><span class="rel no">${T.picture(look.art, 48)}${wet && G.outdoors(item, state) ? `<span class="abs row ctr bg-white b" role="img" aria-label="비 맞는 곳" style="left:-6px;top:-10px;width:21px;height:21px;border-radius:50%">${ic('umbrella', 14, 'sky')}</span>` : ''}</span><span class="grow"><span class="f14 w8 cut" style="display:block;line-height:18px;letter-spacing:-.4px">${text(G.place(item))}</span><span class="f13 num c-sub" style="display:block;line-height:16px">${item.time ? G.short(item.time) : '시간 미정'}</span></span></div>`; }).join('') || `<p class="c-sub f14" style="padding:16px 0">빈 날</p>`}${all.length > limit ? `<p class="disp tc" style="line-height:34px">+${all.length - limit}</p>` : ''}</div></article>`;
    };
    const num = (value, color = C.ink) => `<span class="disp" style="font-size:23px;line-height:28px;color:${color}">${value}</span>`, arrow = ic('right', 13, '', 'sub');
    const wetCell = effect.wet ? `${num(effect.wet[0])}${arrow}${num(effect.wet[1], effect.wet[1] > effect.wet[0] ? C.red : C.ink)}` : num('–'), sunCell = effect.sunset ? `${ic(effect.sunset[0].icon, 27, effect.sunset[0].fill)}${arrow}${ic(effect.sunset[1].icon, 27, effect.sunset[1].fill)}` : num('–');
    const diffs = [['umbrella', 'sky', '비 맞는 곳', wetCell], ['sunset', 'orange', '노을', sunCell], ['ticket', 'mint', '예약 변경', num(effect.bookings, effect.bookings ? C.red : C.ink)]];
    const cards = `<div class="rel row btw top" style="${wide ? 'width:100%' : ''}">${card(first, after ? second : first)}${card(second, after ? first : second)}<button type="button" class="btn abs bg-yellow b" data-gl="swap-flip" aria-label="다시 맞바꾸기" aria-pressed="${after}" style="left:50%;top:${wide ? 90 : 77}px;width:${wide ? 60 : 52}px;height:${wide ? 60 : 52}px;margin-left:${wide ? -30 : -26}px;border-radius:50%;border-width:2px;box-shadow:0 3px 0 ${C.ink};z-index:3">${ic('swap', wide ? 31 : 27, 'white')}</button></div>`;
    const actions = `<div class="row g10 mt16"><div class="no" style="width:112px">${button('취소', { kind: 'white', attributes: 'data-gl="close"' })}</div><div class="grow">${button('바꾸기', { icon: 'swap', fill: 'white', attributes: `data-gl="swap-save"${after && effect.next.changed ? '' : ' disabled'}` })}</div></div>`;
    const kept = effect.next.kept?.filter(item => !item.reservationStayDate).length ? `<p class="f13 c-sub mt12">예약한 교통편과 숙소는 그대로</p>` : '';
    const focus = swapDialog.contains(document.activeElement) ? document.activeElement : null, key = focus?.dataset.gl && `[data-gl="${focus.dataset.gl}"]${focus.dataset.date ? `[data-date="${focus.dataset.date}"]` : ''}`;
    swapDialog.querySelector('[data-gl-swap]').innerHTML = wide
      ? `<header class="row g10" style="min-height:44px;margin-bottom:12px"><h1 class="gl-page-title grow" id="glSwapTitle" tabindex="-1">날짜 바꾸기</h1><button type="button" class="btn no gl-close" data-gl="close" aria-label="닫기">${ic('x', 22)}</button></header><div class="row str" style="gap:32px"><div class="no col" style="width:390px"><div style="margin:0 -8px">${calendar}</div><div class="mt20 b hard bg-white" style="border-radius:18px;padding:4px 20px">${diffs.map(([icon, tone, label, value], k) => `<div class="row g10" style="height:68px;${k ? `border-top:1.5px dashed ${C.edge}` : ''}">${ic(icon, 26, tone)}<span class="grow f16 w8">${label}</span><span class="row g8">${value}</span></div>`).join('')}</div>${kept}<div style="margin-top:auto;padding-top:4px">${actions}</div></div><div class="grow bg-skyL b" style="border-radius:20px;padding:22px 22px 26px">${cards}</div></div>`
      : `<header class="row g4 gl-back"><button type="button" class="btn no" data-gl="close" aria-label="뒤로">${ic('left', 22)}</button><h1 class="gl-page-title grow" id="glSwapTitle" tabindex="-1">날짜 바꾸기</h1></header>${calendar}<section class="mt12 bg-skyL" style="border-top:1.5px solid ${C.ink};border-bottom:1.5px solid ${C.ink};padding:18px 16px 21px">${cards}</section><section class="px16 pt20">${R.slip(W - 32, 92, diffs.map(([icon, tone, label, value]) => `<div class="col ctr" style="height:100%;align-items:center;gap:6px"><span class="row g5 ${W < 350 ? 'f13' : 'f14'} w7 nw">${ic(icon, W < 350 ? 18 : 21, tone)}${label}</span><span class="row g6" style="height:28px">${value}</span></div>`))}${kept}${actions}</section>`;
    swapDialog.querySelector('.gl-cal').scrollLeft = scroll;
    if (key) swapDialog.querySelector(key)?.focus({ preventScroll: true });
  }
  async function saveSwap() {
    if (!swap?.flipped) return;
    const [a, b] = [...swap.pick].sort(), view = describe(), day = date => view.days.find(row => row.date === date)?.weekday, next = V.swapDays(state, a, b);
    if (!next.changed) return;
    swapDialog.close(); ui.wide = '';
    if (next.bookings) showToast(`예약 ${next.bookings}건, 예약한 곳에도 변경 필요`);
    await commit(next, `${day(a)} ↔ ${day(b)}`);
  }

  /* ---- Drawing ---- */
  function layoutNow() {
    const width = Math.max(280, mount?.clientWidth || document.documentElement.clientWidth), split = desk.matches && width >= 1000, tablet = !split && width >= 700;
    if (split) { const table_ = Math.round(Math.max(660, width - 346)); return { width, desk: true, table: table_, aside: width - table_ - 47, usable: width - table_ - 47, lower: width - table_ - 47 }; }
    const side = tablet ? Math.min(380, Math.round(width * .455)) : 0, usable = width - 32;
    return { width, desk: false, tablet, table: width, usable, side, lower: tablet ? width - side - 52 : usable };
  }
  const focusKey = element => { const data = element?.dataset; if (!data) return ''; const parts = ['gl', 'rdAction', 'id', 'date', 'value', 'delta'].filter(name => data[name] !== undefined).map(name => `[data-${name.replace(/[A-Z]/g, char => `-${char.toLowerCase()}`)}="${CSS.escape(data[name])}"]`); return parts.join(''); };
  function render(force = false) {
    mount = $('#itinerarySummaryView');
    if (!mount || !active()) return;
    if (ui.trip !== state.id) { ui = fresh(state.id); drag = null; if (sheet?.open) sheet.close(); if (swapDialog?.open) swapDialog.close(); drawn = ''; }
    if (drag?.live) return;
    setup();
    const layout = layoutNow(), view = describe();
    describe.wet = view.days.some(day => day.weather);
    if (ui.move && (!find(ui.move.id) || !canEdit())) ui.move = null;
    if (ui.wide && !view.dates.includes(ui.wide)) ui.wide = '';
    if (ui.peek && !find(ui.peek)) ui.peek = '';
    if (ui.view === 'route' && !ui.share) glance.distance.tick(view);
    let markup;
    if (ui.dist && (ui.view !== 'route' || !view.dates.length || ui.dist !== 'all' && !view.dates.includes(ui.dist))) ui.dist = '';
    if (ui.share) markup = glance.share.page(view, layout, ui.share);
    else if (ui.dist && !layout.desk) markup = glance.distancePage.page(view, layout, ui);
    else {
      const title = ui.move && !layout.desk ? `<div class="gl-head"><h1 class="gl-title" tabindex="-1">${moveTitle(view, ui.move)}</h1></div>` : head(ui.view, layout);
      const body = !view.dates.length ? timeBody(view, layout) : ui.view === 'route' ? glance.routes.page(view, layout, ui) : ui.view === 'board' ? glance.board.page(view, layout) : timeBody(view, layout);
      markup = `${title}<div id="glPanel" role="tabpanel" aria-labelledby="glTab-${ui.view}">${body}</div>`;
      if (layout.desk && ui.view === 'time' && ui.peek) markup = markup.replace('</section><aside', () => `${popover(view)}</section><aside`);
    }
    if (swapDialog?.open) paintSwap();
    if (!force && markup === drawn && mount.firstElementChild) return;
    const focused = mount.contains(document.activeElement) ? focusKey(document.activeElement) : '', strip = mount.querySelector('[data-gl-scroll]'), keep = strip?.scrollLeft, stripKey = `${ui.view}|${ui.wide}`;
    drawn = markup;
    if (!markup.includes('data-gl-map') && glance.routes.release) glance.routes.release();
    mount.innerHTML = markup;
    settlePopover();
    const next = mount.querySelector('[data-gl-scroll]');
    if (next && table?.scrolls) {
      const index = view.days.findIndex(day => ui.move ? day.date === ui.move.date : ui.wide ? day.date === ui.wide : day.today);
      next.scrollLeft = keep !== undefined && ui.scroll.key === stripKey ? keep : index > 0 ? table.X[index] - table.gut - 12 : 0;
      ui.scroll.key = stripKey;
    }
    mount.querySelectorAll('[data-gl-near]').forEach(node => { node.scrollLeft = Number(node.dataset.glNear) - node.clientWidth / 2; });
    if (ui.view === 'route' && !ui.share) glance.routes.mountMap?.(mount, view, ui);
    if (ui.dist) mount.querySelector('.gl-dist [aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    if (ui.share) glance.share.mounted?.(mount, view, ui.share);
    if (focused) mount.querySelector(focused)?.focus({ preventScroll: true });
  }

  /* ---- Actions ---- */
  function addPlan(date, time) {
    if (!canEdit()) return;
    const view = describe(), day = view.days.find(row => row.date === (date || ui.wide)) || view.days.find(row => row.today) || view.days[0]; if (!day) return;
    window.TripLog.features.itinerary.workspace.show({ date: day.date, time });
  }
  function show(view) { if (ui.peek) closePeek({ focus: false }); ui.move = null; ui.dist = ''; ui.view = view; ui.wide = view === 'time' ? ui.wide : ''; render(); }
  function editDay(date) { ui.wide = ''; window.TripLog.features.itinerary.summary.editDay(date); }
  function act(event) {
    const target = event.target.closest('[data-gl], [data-rd-action]');
    if (!target) return;
    if (mount?.dataset.quiet && Date.now() - Number(mount.dataset.quiet) < 350) { event.preventDefault(); event.stopPropagation(); return; }
    // Existing screens open on top of the summary, never under its own sheet.
    if (target.dataset.rdAction) { if (ui.peek) closePeek({ focus: false }); return; }
    const { gl, id, date, value, delta, time } = target.dataset;
    if (glance.share.act?.(gl, target, ui)) return;
    switch (gl) {
      case 'view': show(value); break;
      case 'layer': ui.layer = value; ui.wide = ''; render(); break;
      case 'day': if (ui.move) changeMove({ date }); else { if (ui.peek) closePeek({ focus: false }); ui.wide = ui.wide === date ? '' : date; render(); } break;
      case 'stop': if (!ui.move) openPeek(id); break;
      case 'booking': window.TripLog.features.travelCompanion.workspace.showReservation(id, true, target.dataset.occurrence); break;
      case 'close': if (swapDialog?.open) swapDialog.close(); else closePeek(); break;
      case 'add': addPlan(date, time); break;
      case 'edit': window.TripLog.features.itinerary.summary.setMode('edit'); break;
      case 'edit-day': editDay(date); break;
      case 'open-day': ui.view = 'time'; ui.wide = date; render(); window.scrollTo({ top: 0, behavior: 'instant' }); break;
      case 'route-day': ui.view = 'route'; ui.dist = ''; ui.route = date; render(); window.scrollTo({ top: 0, behavior: 'instant' }); break;
      case 'route': ui.dist = ''; ui.route = date || ''; render(); break;
      case 'dist': openDistance(date, { from: ui.dist ? ui.from : '' }); break;
      case 'dist-back': closeDistance(); break;
      case 'dist-start': glance.distance.start(describe()); break;
      case 'dist-stop': glance.distance.stop(); break;
      case 'dist-pin': { const item = find(id); if (item && canEdit()) { const { form, editor } = window.TripLog.features.itinerary; editor.open(form.draftOfItem(item), { find: true }); } break; }
      case 'time': { const item = find(id); closePeek({ focus: false }); if (item) { startItineraryEdit(item); window.TripLog.features.itinerary.workspace.time(); } break; }
      case 'move': startMove(id); break;
      case 'place': { const item = find(id), view = describe(), gap = item && (firstGap(view, item, view.dates.includes(item.date) ? item.date : '') || firstGap(view, item)); if (item) startMove(id, gap || {}); break; }
      case 'move-day': { const days = M.days(state), index = Math.max(0, Math.min(days.length - 1, days.indexOf(ui.move.date) + Number(delta))); changeMove({ date: days[index] }); break; }
      case 'move-time': changeMove({ time: M.clock(Math.max(0, Math.min(1435, (M.minutes(V.times(find(ui.move.id), ui.move.time).time) ?? 600) + Number(delta)))) }); break;
      case 'move-cancel': cancelMove(); break;
      case 'move-save': saveMove(); break;
      case 'swap': openSwap(); break;
      case 'swap-day': if (!swap.pick.includes(date)) { swap.pick = [swap.pick[1], date]; swap.flipped = true; paintSwap(); } break;
      case 'swap-flip': swap.flipped = !swap.flipped; paintSwap(); break;
      case 'swap-save': saveSwap(); break;
      case 'share': if (ui.peek) closePeek({ focus: false }); ui.share = glance.share.start(value || (ui.view === 'board' ? 'poster' : 'sheet')); render(); window.scrollTo({ top: 0, behavior: 'instant' }); mount.querySelector('h1')?.focus({ preventScroll: true }); break;
      case 'undo': undo(); break;
      default: glance.board.act?.(gl, target, ui) || glance.routes.act?.(gl, target, ui); break;
    }
  }
  function keys(event) {
    const tab = event.target.closest('[role="tab"], [role="radio"]');
    if (tab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      const tabs = [...tab.closest('[role="tablist"], [role="radiogroup"]').querySelectorAll('[role="tab"], [role="radio"]')], at = tabs.indexOf(tab), next = tabs[event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (at + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length], key = focusKey(next);
      event.preventDefault(); next.click(); mount.querySelector(key)?.focus({ preventScroll: true }); return;
    }
    if (ui.move && !drag) {
      const now = M.minutes(V.times(find(ui.move.id), ui.move.time).time) ?? 600, days = M.days(state), at = days.indexOf(ui.move.date), day = { ArrowLeft: -1, ArrowRight: 1 }[event.key], minutes = { ArrowUp: -10, ArrowDown: 10 }[event.key];
      if (day) { event.preventDefault(); changeMove({ date: days[Math.max(0, Math.min(days.length - 1, at + day))] }); }
      else if (minutes) { event.preventDefault(); changeMove({ time: M.clock(Math.max(0, Math.min(1435, now + minutes))) }); }
    }
  }
  let ready = false;
  function setup() {
    if (ready) return; ready = true;
    mount.classList.add('gl');
    mount.addEventListener('click', act); mount.addEventListener('keydown', keys); pointers();
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !active() || document.querySelector('dialog[open]')) return;
      if (drag?.live) endDrag(false); else if (ui.move) cancelMove(); else if (ui.peek) closePeek(); else if (ui.share) { ui.share = null; render(); } else if (ui.dist) closeDistance();
    });
    document.addEventListener('pointerdown', event => { if (ui.peek && !sheet?.open && active() && !event.target.closest('#glPop, .gl-stop, dialog, .rd-toast')) closePeek({ focus: false }); });
    window.addEventListener('triplog:weather', () => { if (active()) render(); });
    let width = 0;
    new ResizeObserver(() => { const next = mount.clientWidth; if (!next || next === width || !active()) return; width = next; drawn = ''; if (sheet?.open) closePeek({ focus: false }); render(); }).observe(mount);
    setInterval(() => { if (active() && !document.hidden) render(); }, 30000);
  }
  // Leaving the summary also drops whatever was half done in it.
  function leave() { ui.move = null; ui.peek = ''; ui.share = null; ui.dist = ''; ui.wide = ''; if (drag) endDrag(false); if (sheet?.open) sheet.close(); if (swapDialog?.open) swapDialog.close(); glance.routes.release?.(mount); drawn = ''; if (mount) mount.replaceChildren(); }
  function openView(view) { ui.view = VIEWS.some(([id]) => id === view) ? view : 'time'; }

  /* Distances: the whole trip first, one day behind it. Coming from a day of
     the plan, back leads there again. */
  function turned() { render(); window.scrollTo({ top: 0, behavior: 'instant' }); mount?.querySelector('.gl-dist h1, .gl-aside h2')?.focus({ preventScroll: true }); }
  function openDistance(date = 'all', { from = '' } = {}) {
    const { summary } = window.TripLog.features.itinerary;
    if (!summary.isActive()) summary.setMode('summary', { restoreScroll: false });
    ui.view = 'route'; ui.route = ''; ui.share = null; ui.dist = date; ui.from = from; turned();
  }
  function closeDistance() {
    if (ui.from === 'itinerary') { ui.dist = ui.from = ''; window.TripLog.features.itinerary.summary.setMode('edit'); return; }
    ui.dist = ui.dist === 'all' ? '' : 'all'; turned();
  }

  // Other pages reach the save-and-share page through here.
  function openShare(tab) { const { summary } = window.TripLog.features.itinerary; window.TripLog.features.redesign.workspace.navigate('itinerary', { date: 'all' }); summary.setMode('summary', { restoreScroll: false }); ui.share = glance.share.start(tab); render(); window.scrollTo({ top: 0, behavior: 'instant' }); mount?.querySelector('h1')?.focus({ preventScroll: true }); }

  window.TripLog.register('features.glance.workspace', { render, leave, openView, openShare, openDistance, describe, button, layout: layoutNow, commit, openPeek, canEdit, sunOn, bare, me: () => window.TripLog.features.home.tripSummary.mine(state), ui: () => ui });
})();
