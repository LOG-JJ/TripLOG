(() => {
  'use strict';
  // The plan of one day: calendar, map, the line of stops. Rearranging and the
  // full map are two more faces of the same view.
  const S = window.TripLog.ui.sketch, P = window.TripLog.features.itinerary.parts, E = window.TripLog.ui.empty, { C, ic, esc, act, go, B, ib, small, big, bd, hard } = S;
  const G = window.TripLog.features.glance.model, M = window.TripLog.features.travelCompanion.model, glance = window.TripLog.features.glance;
  const query = selector => document.querySelector(selector);
  const desk = matchMedia('(min-width: 1100px)');
  const fresh = trip => ({ trip, face: 'day', pick: '', layers: { route: true, wish: false, book: false }, order: null, calendar: false, here: null });
  let ui = fresh(''), view = null, page = null, drag = null, leafScroll = '';
  const canEdit = () => canWriteItinerary();
  const dayAt = () => view.days.find(day => day.date === state.selectedItineraryDate) || view.days[0];
  const wishPoints = () => ui.layers.wish ? P.wishes().map(item => ({ id: item.id, name: G.place(item), ...glance.routes.wishPoint(item) })).filter(row => Number.isFinite(row.lat)) : [];

  /* ---- Pieces ---- */
  const mainButtons = add => `${small('가고 싶은 곳', 'heart', 'pink', act('ideas'))}${small('요약', 'cal', 'yellow', act('summary'))}${add || ''}`;
  const headRow = (label, right = '') => `<div class="row btw g8 px16 pb8 wrap" style="min-height:52px"><h1 class="m0 disp f28 lh34 nw" tabindex="-1">${label}</h1><div class="row g8">${right}</div></div>`;
  const deskHead = (label, right) => `<header class="row btw g16 px32 wrap" style="min-height:88px"><h1 class="m0 disp f32 lh38 nw" tabindex="-1">${label}</h1><div class="row g10">${right}</div></header>`;
  const credit = day => day.weather ? '<a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer" class="f12 c-sub" style="display:inline-block;padding:10px 0;text-decoration:none">날씨 Open-Meteo</a>' : '';
  const deskDay = (day, on) => `<button type="button" role="tab" aria-selected="${on}" tabindex="${on ? 0 : -1}" data-leaf="${day.date}" aria-label="${P.spoken(day)} ${esc(day.title)}, 장소 ${day.places}곳, 이동 ${P.hm(day.move)}" ${act('day', { date: day.date })} class="btn grow rel" style="min-width:200px;height:72px;border-radius:16px;justify-content:flex-start;gap:12px;padding:0 14px;border:${on ? 2.5 : 1.5}px solid ${on ? C.ink : C.edge};background:${on ? C.yellow : '#fff'};${on ? hard : ''}">${['14%', '82%'].map(x => `<span class="abs bg-white" style="left:${x};top:-9px;width:7px;height:15px;border-radius:4px;border:1.5px solid ${on ? C.ink : C.faint}"></span>`).join('')}${P.seal(day, 34, 17)}<span class="grow"><span class="row g6">${big(P.shortDate(day), 20)}<span class="f16 w8 cut">${esc(day.title === '빈 날' ? '' : day.title)}</span></span><span class="row g8 ${on ? '' : 'c-sub'}">${P.badge('pin', 'pink', String(day.places))}${P.badge('train', 'sky', P.hm(day.move))}</span></span>${day.past ? ic('check', 20, null, C.green) : day.weather ? ic(day.weather.icon, 26, G.WET.has(day.weather.kind) ? 'sky' : on ? 'white' : 'yellow') : ''}</button>`;
  const lensPill = (name, label, icon, fill) => `<button type="button" class="btn g6 b nw f14 w8 no ${ui.layers[name] ? 'bg-yellow' : 'bg-white'}" aria-pressed="${ui.layers[name]}" ${act('layer', { name })} style="height:44px;border-radius:22px;padding:0 13px 0 10px;box-shadow:0 2.5px 0 ${C.ink}">${ic(icon, 19, fill)}${label}</button>`;
  const lenses = () => [['route', '동선', 'route', 'white'], ['wish', '가고 싶은 곳', 'heart', 'pink'], ['book', '예약', 'ticket', 'mint']].map(row => lensPill(...row)).join('');
  const number = n => `<span class="row ctr disp no bg-yellow" style="width:30px;height:30px;border-radius:50%;border:2px solid ${C.ink};font-size:16px;line-height:1">${n}</span>`;

  // Every stop with its number on the map, so cards and pins agree.
  function stopsOf(day) {
    const marks = new Map(G.marks(day).map((mark, i) => [mark.id, i + 1]));
    return P.rows(view, day).filter(row => row.item).map((row, i) => ({ ...row, no: marks.get(row.id) ?? '' , order: i }));
  }
  // When to leave for a stop and when that gets you there.
  function trip(row) {
    const span = G.span(row.item), length = P.legTotal(row.legs), before = row.previous && G.span(row.previous)?.end;
    if (!span || !length) return { depart: '', arrive: '', length };
    const depart = Number.isFinite(before) && before + length <= span.start ? before : span.start - length;
    return depart < 0 ? { depart: '', arrive: '', length } : { depart: G.clock(depart), arrive: G.clock(depart + length), length };
  }
  const wayOf = (w, row) => glance.tray.way(w, row.legs.map(leg => ({ trans: leg.kind === 'none' ? 'etc' : leg.kind === 'taxi' ? 'car' : leg.kind, duration: leg.duration })).filter(leg => leg.duration), trip(row));

  /* ---- Day ---- */
  function empty(w, wide) {
    const start = view.days[0]?.date || '', stops = [['airport', 'plane', 'sky', '가는 편', act('book', { kind: 'transport' })], ['hotel', 'bed', 'lilac', '숙소', act('book', { kind: 'stay' })], ['urban', 'pin', 'pink', '첫 장소', act('add', { date: start })]];
    const buttons = canEdit() ? `${B('일정 추가', { icon: 'plus', cls: wide ? 'px24' : 'grow', at: act('add', { date: start }) })}${B('가져오기', { icon: 'link', k: 'w', cls: wide ? 'px24' : '', at: act('import') })}` : '';
    if (wide) { const room = Math.min(1040, w - 64); return `${deskHead('일정', mainButtons())}${view.days.length ? `<div class="row ctr" style="padding-bottom:4px"><div style="width:${Math.min(w - 64, Math.max(460, view.days.length * 74))}px">${P.days(view, dayAt()?.date, Math.min(w - 64, Math.max(460, view.days.length * 74)), { pad: 0 })}</div></div>` : ''}${E.scene(w, 300, 'mint', 'travel', 430, E.wideSky(w))}<section class="row ctr" style="padding:32px 0 44px"><div style="width:${room}px">${canEdit() ? E.railWide(room, stops) : '<p class="m0 tc f16 c-sub">일정 없음</p>'}<div class="row ctr g12" style="margin-top:32px">${buttons}</div></div></section>`; }
    return `${headRow('일정', mainButtons())}${view.days.length ? P.days(view, dayAt()?.date, w) : ''}${E.scene(w, 132, 'mint', 'travel', 206)}<section class="px16 pt16">${canEdit() ? E.rail(w - 32, stops) : '<p class="m0 tc f16 c-sub py16">일정 없음</p>'}<div class="row g10 mt16">${buttons}</div></section>`;
  }
  const strip = (w, points) => points ? `<div class="rel hid" data-key="band" style="height:148px;border-top:${bd};border-bottom:${bd}"><div data-hold data-key="map" class="gl" data-map-slot style="position:absolute;inset:0;pointer-events:none"></div><button type="button" class="btn abs" ${act('map')} aria-label="지도 크게 보기" style="inset:0;align-items:flex-start;justify-content:flex-end;padding:12px;z-index:9"><span class="row ctr bg-white b" style="width:44px;height:44px;border-radius:13px;box-shadow:0 2.5px 0 ${C.ink}">${ic('map', 22, 'yellow')}</span></button></div>` : '';
  const lineOf = (day, w, pad) => day.items.length || day.blocks.length ? P.line(view, day, { w, pad, edit: canEdit() }) : `<div class="row ctr" style="padding:18px 0 6px">${S.picture('travel', 132, 'opacity:.9')}</div>`;
  function phone(w) {
    const day = dayAt(), points = glance.routes.points(view, day.index);
    return `${headRow('일정', mainButtons())}${P.days(view, day.date, w)}${strip(w, points)}<section class="px16 pt18">${P.dayHead(day, { w: w - 32, view })}${P.facts(day)}</section><section class="px16 pt8">${lineOf(day, w - 32, 16)}${canEdit() ? `<div class="mt12">${P.add(w - 32, act('add', { date: day.date }))}</div>` : ''}${credit(day)}</section>`;
  }
  function placeCard(row) {
    const w = 291, item = row.item, day = dayAt(), extra = [], set = M.minutes(day.sun?.sunset), time = G.span(item), memo = String(item.memo || '').replace(/\s+/g, ' ').trim(), url = M.directions(item, state), way = wayOf(w, row);
    if (row.tickets || row.booking) extra.push(row.tickets ? P.badge('ticket', 'mint', String(row.tickets)) : `<span class="row g4 f14 w7">${ic('ticket', 20, 'mint')}예약</span>`);
    if (set !== null && time?.end && time.start < set && time.end > set && G.outdoors(item, state)) extra.push(P.badge('sunset', 'orange', G.short(day.sun.sunset)));
    if (memo) extra.push(`<span class="row g4 f14 w7 grow">${ic('chat', 20, 'yellow')}<span class="cut">${esc(memo)}</span></span>`);
    return `<div class="abs b bg-white hid" role="dialog" aria-labelledby="dayCardTitle" data-key="card" style="z-index:12;right:16px;top:16px;width:326px;border-radius:20px;${hard}"><div class="row ctr bg-${row.tone} rel" style="height:158px;border-bottom:${bd}">${S.picture(row.art, 232)}${ib('x', '닫기', { i: 20, cls: 'abs bg-white b', st: 'right:10px;top:10px;border-radius:50%', at: act('unpick') })}</div><div style="padding:14px 16px 18px"><div class="row g8">${row.no ? number(row.no) : ''}<h3 class="m0 f21 w8 lh28 cut" id="dayCardTitle" tabindex="-1">${esc(row.name)}</h3></div><div class="row btw g8 mt6">${P.span(row.from, row.to, 21)}${P.area(item) ? `<span class="row g4 f14 c-sub" style="min-width:0">${ic('pin', 17, 'pink')}<span class="cut">${esc(P.area(item))}</span></span>` : ''}</div>${way ? `<div class="mt14" style="padding-top:14px;border-top:1.5px dashed ${C.edge}">${way}</div>` : ''}${extra.length ? `<div class="row g12 mt12" style="min-height:46px;border-top:1.5px dashed ${C.edge};padding-top:10px">${extra.join('')}</div>` : ''}<div class="row g8 mt12"><div class="grow">${url ? B('길찾기', { icon: 'nav', ifill: 'white', h: 50, cls: 'w100', link: url }) : B('일정 편집', { icon: 'edit', ifill: 'white', h: 50, cls: 'w100', at: act('edit', { id: row.id }), off: !canEdit() })}</div>${url && canEdit() ? ib('edit', '일정 편집', { s: 50, i: 23, fill: 'mint', cls: 'bg-white b', at: act('edit', { id: row.id }) }) : ''}</div></div></div>`;
  }
  // Nothing to draw yet: say why, and offer the way out.
  function blankMap(day) {
    const lost = glance.routes.missing(view, day.index), busy = lost && glance.routes.looking();
    return `<span class="f16 w7 c-sub" role="status">${busy ? '위치 찾는 중' : lost ? '위치를 못 찾음' : '지도에 보일 장소 없음'}</span>${lost && !busy ? B(canEdit() ? '위치 지정' : '다시 찾기', { icon: 'pin', ifill: 'pink', k: 'w', h: 48, fs: 15, at: act('place-find') }) : ''}`;
  }
  function deskPage(w) {
    const day = dayAt(), picked = ui.pick && !window.TripLog.features.itinerary.editor?.isOpen() && stopsOf(day).find(row => row.id === ui.pick), points = glance.routes.points(view, day.index) || wishPoints().length;
    return `${deskHead('일정', `${S.seg([['날짜별', act('nothing')], ['요약', act('summary')]], 0, { cls: 'no', h: 40, px: 18, label: '보기' })}${B('가고 싶은 곳', { icon: 'heart', k: 'w', h: 48, fs: 15, ifill: 'pink', at: act('ideas') })}${canEdit() ? B('일정 추가', { icon: 'plus', h: 48, fs: 15, at: act('add', { date: day.date }) }) : ''}`)}
<div class="row g10 px32" data-scroll="days" role="tablist" aria-label="날짜" style="padding-top:9px;padding-bottom:20px;overflow:auto hidden">${view.days.map(row => deskDay(row, row === day)).join('')}</div>
<div class="row str" style="border-top:${bd}"><section class="no px20 pt20 pb24" style="width:430px;border-right:${bd}">${P.dayHead(day, { w: 389, view })}${P.facts(day)}<div class="mt8">${lineOf(day, 389, 20)}</div>${canEdit() ? `<div class="mt16">${P.add(389, act('add', { date: day.date }))}</div>` : ''}${credit(day)}</section>
<section class="grow rel hid" data-map-area style="min-height:820px;background:#EEF1EA"><div class="abs l0 r0" style="top:0;left:0;right:0;height:max(820px, min(100%, calc(100vh - 24px)));position:sticky" data-key="sticky"><div data-hold data-key="map" class="gl" data-map-slot style="position:absolute;inset:0"></div>${points ? '' : `<div class="abs row ctr col g12" style="inset:0;align-items:center">${S.picture('travel', 180)}${blankMap(day)}</div>`}<div class="abs row g8" style="left:16px;top:16px;z-index:10">${lenses()}</div>${picked ? placeCard(picked) : ''}</div></section></div>`;
  }

  /* ---- Full map on a phone ---- */
  function mapCard(row, w) {
    const at = trip(row), url = M.directions(row.item, state);
    return `<article class="b bg-white hid no" data-key="mc-${esc(row.id)}" data-map-card="${esc(row.id)}" style="width:${w}px;height:184px;border-radius:18px;scroll-snap-align:center;${hard}"><div class="row bg-${row.tone}" style="height:74px;border-bottom:${bd};padding:0 14px 0 12px;gap:12px">${S.picture(row.art, 98)}<div class="grow"><div class="row g8">${row.no ? number(row.no) : ''}<h3 class="m0 f18 w8 cut">${esc(row.name)}</h3></div><div class="row g10 mt4">${P.span(row.from, row.to, 16)}${row.tickets ? P.badge('ticket', 'yellow', String(row.tickets)) : ''}</div></div></div><div style="padding:9px 14px 0"><div class="row btw g8" style="height:30px">${at.depart ? `<span class="row g6 no">${big(at.depart, 17)}${ic('right', 13, null, C.sub)}${big(at.arrive, 17)}</span>` : `<span class="f14 c-sub cut">${esc(P.area(row.item) || (row.previous ? '이동 기록 없음' : '하루의 시작'))}</span>`}<span class="row g10 f14 w7 num" style="overflow:hidden">${row.legs.slice(0, 3).map(leg => `<span class="row g3 nw">${ic(leg.icon, 18, leg.fill)}${leg.duration ? `${leg.duration}분` : '미정'}</span>`).join('')}</span></div><div class="row g8 mt8"><div class="grow">${url ? B('길찾기', { icon: 'nav', ifill: 'white', h: 46, cls: 'w100', link: url }) : B('위치 없음', { k: 's', h: 46, cls: 'w100', off: true })}</div>${canEdit() ? ib('edit', '일정 편집', { s: 48, i: 23, fill: 'mint', cls: 'bg-white b', at: act('edit', { id: row.id }) }) : ''}</div></div></article>`;
  }
  function mapPage(w) {
    const day = dayAt(), rows = stopsOf(day), cw = Math.min(330, w - 48);
    return `<div data-key="mapface" role="region" aria-label="지도로 보기" style="position:fixed;z-index:60;inset:0 0 var(--tl-nav-dock-height,0px) var(--tk-side,0px);background:#EEF1EA;overflow:hidden"><div data-hold data-key="map" class="gl" data-map-slot style="position:absolute;inset:0"></div>
<div class="abs row g8" style="left:12px;right:12px;top:max(12px, env(safe-area-inset-top));z-index:12"><div class="grow row btw bg-white b" style="height:48px;border-radius:15px;box-shadow:0 2.5px 0 ${C.ink}">${ib('left', '일정으로', { at: act('map-close') })}<button type="button" class="btn g8" style="height:44px;min-width:0" aria-label="날짜 바꾸기, ${P.spoken(day)}" aria-expanded="${ui.calendar}" ${act('calendar')}>${P.seal(day, 28, 14)}${big(P.shortDate(day), 19)}<span class="f16 w8 cut">${esc(day.title === '빈 날' ? '' : day.title)}</span>${ic('down', 16)}</button><span style="width:44px"></span></div>${ib('target', '내 위치', { cls: 'bg-white b', s: 48, i: 24, fill: 'sky', st: `border-radius:15px;box-shadow:0 2.5px 0 ${C.ink}`, at: act('here') })}</div>
${ui.calendar ? `<div class="abs bg-white b" data-key="calendar" style="left:12px;right:12px;top:72px;z-index:14;border-radius:18px;${hard};padding-top:8px">${P.days(view, day.date, w - 27, { pad: 12, at: null })}</div>` : ''}
<div class="abs row g8" style="left:12px;right:0;top:70px;z-index:11;overflow:auto hidden;padding-bottom:6px">${lenses()}</div>
<div class="abs row g10" data-map-cards data-scroll="cards" style="left:0;right:0;bottom:14px;height:190px;z-index:11;overflow:auto hidden;scroll-snap-type:x mandatory;padding:0 ${Math.round((w - cw) / 2)}px;align-items:flex-start;scrollbar-width:none">${rows.map(row => mapCard(row, cw)).join('') || `<div class="b bg-white row ctr g10 no" style="width:${cw}px;height:92px;border-radius:18px;${hard}">${canEdit() ? B('일정 추가', { icon: 'plus', at: act('add', { date: day.date }) }) : '일정 없음'}</div>`}</div></div>`;
  }

  /* ---- Rearranging: the new hours show before anything is saved ---- */
  const strike = time => `<span class="disp num nw c-sub" style="font-size:15px;line-height:20px;text-decoration:line-through">${time}</span>`;
  const diff = (icon, fill, label, a, b) => `<div class="col ctr" style="height:100%;align-items:center;gap:6px"><span class="row g5 f14 w7" style="max-width:96%">${ic(icon, 20, fill)}<span class="cut">${esc(label)}</span></span><span class="row g5">${big(a, 15, 'c-sub')}${ic('right', 11, null, C.sub)}${big(b, 19)}</span></div>`;
  const merged = (trip_, next) => next?.changed ? { ...trip_, itineraryItems: next.itineraryItems, entries: next.entries || trip_.entries, travelCompanion: next.travelCompanion || trip_.travelCompanion } : trip_;
  const staged = () => ui.order.staged || state;
  function plan() {
    const base = staged(), hold = ui.order.hold;
    if (!hold) return { base, next: base };
    const result = glance.moves.arrange(base, hold.id, { date: hold.date, index: hold.index });
    return { base, next: merged(base, result), reason: result.changed ? '' : result.reason };
  }
  function stamps(day, before, w, h, o = {}) {
    const hold = ui.order.hold, moved = hold?.id;
    return day.items.map((item, i) => {
      const look = G.look(item, state), [from, to] = P.times(item), old = before.get(item.id), changed = old && old.time !== item.time && item.time, lifted = item.id === moved;
      const time = changed && !lifted ? `${strike(G.short(old.time))}${big(from, h > 70 ? 17 : 16)}` : from ? P.span(from, to, w < 250 ? 14 : 15) : '<span class="f14 w7 c-sub">시간 미정</span>';
      const fixed = Boolean(glance.moves.pinned(state, item)), card = P.card(w, { name: G.place(item), tone: look.tone, art: look.art, h, time: `<span class="row g6">${time}${fixed ? ic('ticket', 15, 'mint') : ''}</span>`, on: lifted || ui.order.focus === item.id, data: `data-key="oc-${esc(item.id)}" data-card="${esc(item.id)}" data-day="${day.date}" data-index="${i}"`, at: `${act('lift', { id: item.id })} data-order="${esc(item.id)}" aria-label="${esc(G.place(item))}, ${i + 1}번째. 위아래 화살표로 순서, 좌우 화살표로 날짜 이동"` });
      return { item, card, lifted };
    });
  }
  function column(day, before, w, h, w8) {
    const hold = ui.order.hold, out = [], original = hold?.live && staged().itineraryItems.find(item => item.id === hold.id), from = original?.date === day.date ? P_items(staged(), day.date).findIndex(item => item.id === hold.id) : -1;
    const rows = stamps(day, before, w, h);
    rows.forEach((row, i) => {
      // Over its own place there is nothing to open up yet, so neighbours stay near.
      if (row.lifted && hold.live && i === from) out.push(`<div class="row ctr" data-key="was" style="height:${h}px;border-radius:16px;border:2px dashed ${C.edge}"><span style="opacity:.35">${S.picture(G.look(original, state).art, 60)}</span></div>`);
      else if (row.lifted && hold.live) out.push(`<div class="rel" data-key="gap" data-gap style="height:${w8 ? 104 : 112}px"><span class="abs" style="left:0;right:0;top:9px;height:6px;border-radius:3px;background:${C.yellow};border:${bd}"></span><span class="abs bg-yellow b" style="left:-5px;top:4px;width:16px;height:16px;border-radius:50%"></span></div>`);
      else out.push(row.card);
      if (hold?.live && from >= 0 && i === from && !row.lifted) out.push(`<div class="row ctr" data-key="was" style="height:52px;border-radius:16px;border:2px dashed ${C.edge}"><span style="opacity:.35">${S.picture(G.look(original, state).art, 60)}</span></div>`);
    });
    if (hold?.live && from >= 0 && !rows.some(row => row.lifted)) out.splice(Math.min(from, out.length), 0, `<div class="row ctr" data-key="was" style="height:52px;border-radius:16px;border:2px dashed ${C.edge}"><span style="opacity:.35">${S.picture(G.look(original, state).art, 60)}</span></div>`);
    return out.join('');
  }
  const P_items = (trip_, date) => M.dayItems(trip_, date);
  function summary(w, h, before, next, days) {
    const items = new Map((state.itineraryItems || []).map(item => [item.id, item])), cells = [], last = ui.order.hold?.id || ui.order.last;
    const list = next.itineraryItems.filter(item => { const old = items.get(item.id); return old && (old.time !== item.time || old.date !== item.date); }).sort((a, b) => (b.id === last) - (a.id === last) || String(a.date + a.time).localeCompare(b.date + b.time));
    const stamp = (item, other) => item.date === other.date ? G.short(item.time) || '미정' : `${Number(item.date.slice(5, 7))}.${Number(item.date.slice(8))}`;
    list.slice(0, 2).forEach(item => { const look = G.look(item, state), old = items.get(item.id); cells.push(diff(look.icon, look.tone, G.place(item), stamp(old, item), stamp(item, old))); });
    const was = days.reduce((sum, day) => sum + (view.days[day.index]?.move || 0), 0), now = days.reduce((sum, day) => sum + day.move, 0);
    if (was !== now) cells.push(diff('train', 'sky', '이동', P.hm(was), P.hm(now)));
    else if (list[2]) { const item = list[2], look = G.look(item, state), old = items.get(item.id); cells.push(diff(look.icon, look.tone, G.place(item), stamp(old, item), stamp(item, old))); }
    return cells.length ? glance.tray.slip(w, h, cells) : '';
  }
  function orderPage(w, wide) {
    const { next, reason } = plan(), hold = ui.order.hold, shown = glance.workspace.describe(next), before = new Map((state.itineraryItems || []).map(item => [item.id, item])), date = hold?.date || ui.order.date;
    const changed = Boolean(ui.order.staged), ghost = hold?.live ? ghostCard(shown, before, wide ? 218 : w - 32) : '', note = hold && reason && reason !== 'same' ? `<p class="m0 mt12 f14 w7 c-sub tc" role="status">${{ stay: '숙소 예약일 고정', booking: '예약 시간 고정', outside: '여행 기간 밖' }[reason] || ''}</p>` : '';
    if (wide) {
      const cw = Math.max(200, Math.min(218, Math.floor((w - 64 - 18 * (view.days.length - 1)) / view.days.length)));
      return `${deskHead('순서 바꾸기', `${B('취소', { k: 'w', h: 48, fs: 15, at: act('order-cancel') })}${B('저장', { h: 48, fs: 15, cls: 'px24', at: act('order-save'), off: !changed })}`)}<div class="px32" style="border-top:${bd};padding-top:24px;padding-bottom:32px"><div class="row str btw" data-scroll="columns" style="gap:18px;overflow:auto hidden;padding:4px 10px 14px;margin:0 -10px">${shown.days.map(day => `<section class="no" data-column="${day.date}" style="width:${cw}px;min-height:420px;${date === day.date ? `background:${C.yellowL};box-shadow:0 0 0 9px ${C.yellowL};border-radius:8px` : ''}"><div class="row btw" style="height:44px"><span class="row g8" style="min-width:0">${P.seal(day, 32, 15)}${big(P.shortDate(day), 20)}<span class="f15 w8 cut">${esc(day.title === '빈 날' ? '' : day.title)}</span></span><span class="row g3 no">${ic('train', 18, 'sky')}${big(P.hm(day.move), 15)}</span></div><div class="col g10 mt10" data-list="${day.date}">${column(day, before, cw, 68, true)}<button type="button" class="btn w100" ${act('add', { date: day.date })} aria-label="${P.spoken(day)}에 일정 추가" style="height:52px;border-radius:16px;border:2px dashed ${C.line}">${ic('plus', 19, null, C.faint)}</button></div></section>`).join('')}</div>${note}<div class="mt32 row ctr" style="min-height:92px">${summary(Math.min(720, w - 64), 92, before, next, shown.days)}</div></div>${ghost}`;
    }
    const day = shown.days.find(row => row.date === date) || shown.days[0];
    return `${headRow('순서 바꾸기', hold?.live ? '' : `${B('취소', { k: 'w', h: 44, fs: 15, at: act('order-cancel') })}${B('저장', { h: 44, fs: 15, at: act('order-save'), off: !changed })}`)}${P.days(shown, day.date, w, { drop: Boolean(hold), at: null })}<section class="px16 col g10" data-list="${day.date}">${column(day, before, w - 32, 62, false) || `<p class="m0 tc c-sub f15" style="padding:20px 0">빈 날</p>`}</section><section class="px16">${note}<div class="mt20">${summary(w - 32, 86, before, next, [day])}</div></section>${ghost}`;
  }
  function ghostCard(shown, before, w) {
    const item = shown.days.flatMap(day => day.items).find(row => row.id === ui.order.hold.id) || state.itineraryItems.find(row => row.id === ui.order.hold.id), look = G.look(item, state), [from, to] = P.times(item);
    return `<div data-key="ghost" data-ghost aria-hidden="true" style="position:fixed;z-index:80;left:${Math.round(drag?.left ?? 0)}px;top:${Math.round(drag?.top ?? 0)}px;transform:rotate(-2.2deg);filter:drop-shadow(0 9px 9px rgba(23,32,58,.24));pointer-events:none">${P.card(w, { name: G.place(item), tone: look.tone, art: look.art, h: 78, on: true, time: from ? P.span(from, to, 17) : '시간 미정' })}</div>`;
  }
  function startOrder(id, { quick = false } = {}) {
    if (!canEdit()) return;
    const day = dayAt(); ui.order = { date: day.date, staged: null, hold: null, focus: id || '', last: '', quick }; ui.face = 'order'; ui.pick = '';
    draw(); if (!quick) { window.scrollTo({ top: 0, behavior: 'instant' }); focusCard(id); }
  }
  const focusCard = id => { if (id) page.host.querySelector(`[data-order="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }); };
  function endOrder() { ui.order = null; ui.face = 'day'; drag = null; document.documentElement.classList.remove('sk-dragging'); draw(); }
  // Keeps a rearranged plan aside until it is saved.
  function stage(id, target) {
    const result = glance.moves.arrange(staged(), id, target);
    if (!result.changed) { const word = { stay: '숙소 예약일 고정', booking: '예약 시간 고정', outside: '여행 기간 밖' }[result.reason]; if (word) window.TripLog.ui.toast.show({ title: word, icon: 'ticket', tone: 'yellow' }); return false; }
    ui.order.staged = merged(staged(), result); ui.order.last = id; if (target.date) ui.order.date = target.date;
    return true;
  }
  async function saveOrder() {
    const order = ui.order; if (!order?.staged) { endOrder(); return; }
    const { itineraryItems, entries, travelCompanion } = order.staged, item = itineraryItems.find(row => row.id === order.last), same = window.TripLogSyncModel.signature(state.itineraryItems) === window.TripLogSyncModel.signature(order.source || state.itineraryItems);
    if (!same) { window.TripLog.ui.toast.show({ title: '그사이 바뀐 일정', note: '다시 옮기기', icon: 'alert', tone: 'yellow' }); endOrder(); return; }
    if (order.date && view.dates.includes(order.date)) state.selectedItineraryDate = state.lastActiveItineraryDate = order.date;
    ui.order = null; ui.face = 'day'; document.documentElement.classList.remove('sk-dragging');
    await window.TripLog.persistence.changes.save({ itineraryItems, entries, travelCompanion }, { title: item ? G.place(item) : '순서', note: '순서 저장' });
    draw(); focusCard(order.last); page.host.querySelector(`[data-focus="${CSS.escape(order.last || '')}"]`)?.focus({ preventScroll: true });
  }
  function keyboard(event) {
    const card = event.target.closest?.('[data-order]'); if (!card || !ui.order || ui.order.hold) return;
    const id = card.dataset.order, item = staged().itineraryItems.find(row => row.id === id); if (!item) return;
    const list = P_items(staged(), item.date), at = list.findIndex(row => row.id === id), days = view.dates, d = days.indexOf(item.date);
    const target = event.key === 'ArrowUp' && at > 0 ? { date: item.date, index: at - 1 } : event.key === 'ArrowDown' && at < list.length - 1 ? { date: item.date, index: at + 1 } : event.key === 'ArrowLeft' && d > 0 ? { date: days[d - 1] } : event.key === 'ArrowRight' && d < days.length - 1 ? { date: days[d + 1] } : null;
    if (event.key === 'Escape') { event.preventDefault(); endOrder(); return; }
    if (!target) return;
    event.preventDefault(); ui.order.source ||= state.itineraryItems;
    if (stage(id, target)) { ui.order.focus = id; draw(); focusCard(id); }
  }

  /* ---- Carrying a card ---- */
  function pointers(host) {
    host.addEventListener('pointerdown', event => {
      if (event.button || !event.isPrimary || drag || !canEdit() || ui.face === 'map') return;
      const grip = event.target.closest('[data-act=order]'), card = event.target.closest('[data-card]'); if (!grip && !card) return;
      if (grip && desk.matches) return;
      const box = (card || grip.closest('[data-stop]')).getBoundingClientRect();
      drag = { id: grip ? grip.dataset.id : card.dataset.card, x: event.clientX, y: event.clientY, dx: event.clientX - box.left, dy: Math.min(60, event.clientY - box.top), pointer: event.pointerId, touch: event.pointerType !== 'mouse', live: false, grip: Boolean(grip), last: event };
      if (drag.touch) drag.timer = setTimeout(() => { if (drag && !drag.live) lift(); }, grip ? 160 : 380);
    });
    const move = event => {
      if (!drag || event.pointerId !== drag.pointer) return;
      drag.last = event;
      if (drag.live) { follow(); return; }
      const far = Math.hypot(event.clientX - drag.x, event.clientY - drag.y);
      if (drag.touch && !drag.grip ? far > 9 : far > 5) { if (drag.touch && !drag.grip) cancel(); else lift(); }
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', event => { if (drag?.pointer === event.pointerId) drop(); });
    document.addEventListener('pointercancel', event => { if (drag?.pointer === event.pointerId) cancel(); });
    const still = event => { if (drag?.live && event.cancelable) event.preventDefault(); };
    host.addEventListener('touchmove', still, { passive: false });
    host.addEventListener('touchstart', event => event.target.addEventListener('touchmove', still, { passive: false }), { passive: true });
    host.addEventListener('contextmenu', event => { if (drag) event.preventDefault(); });
    host.addEventListener('dragstart', event => event.preventDefault());
    host.addEventListener('keydown', keyboard);
  }
  function lift() {
    clearTimeout(drag.timer); drag.live = true;
    if (ui.face !== 'order') { const day = dayAt(); ui.order = { date: day.date, staged: null, hold: null, focus: '', last: '', quick: true }; ui.face = 'order'; }
    ui.order.source ||= state.itineraryItems;
    const item = staged().itineraryItems.find(row => row.id === drag.id); if (!item) { cancel(); return; }
    ui.order.hold = { id: drag.id, live: true, date: item.date, index: P_items(staged(), item.date).findIndex(row => row.id === drag.id) }; ui.order.focus = '';
    document.documentElement.classList.add('sk-dragging'); navigator.vibrate?.(12); place(); draw(); follow(); drag.frame = requestAnimationFrame(edge);
  }
  function place() { const wide = desk.matches; drag.left = wide ? drag.last.clientX - Math.min(drag.dx, 200) : page.host.getBoundingClientRect().left + 24; drag.top = drag.last.clientY - (drag.dy || 30); }
  function follow() {
    place(); const ghost = page.host.querySelector('[data-ghost]'); if (ghost) { ghost.style.left = `${Math.round(drag.left)}px`; ghost.style.top = `${Math.round(drag.top)}px`; }
    const hold = ui.order.hold, { clientX: x } = drag.last, y = drag.top + 39, leaf = [...page.host.querySelectorAll('[data-leaf]')].find(node => { const box = node.getBoundingClientRect(); return x >= box.left && x <= box.right && drag.last.clientY >= box.top && drag.last.clientY <= box.bottom; });
    const column_ = desk.matches ? [...page.host.querySelectorAll('[data-column]')].find(node => { const box = node.getBoundingClientRect(); return x >= box.left - 9 && x <= box.right + 9; })?.dataset.column : leaf?.dataset.leaf;
    const date = column_ || hold.date, cards = [...page.host.querySelectorAll(`[data-list="${date}"] [data-card]`)].filter(node => node.dataset.card !== hold.id), index = date !== hold.date && !desk.matches ? null : cards.filter(node => { const box = node.getBoundingClientRect(); return box.top + box.height / 2 < y; }).length;
    if (date !== hold.date || index !== null && index !== hold.index) { hold.date = date; hold.index = index ?? P_items(staged(), date).length; ui.order.date = date; draw(); }
  }
  function edge() {
    if (!drag?.live) return;
    const y = drag.last.clientY, bottom = innerHeight - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tl-nav-dock-height')) || 0), step = y > bottom - 70 ? 9 : y < 70 ? -9 : 0, columns = page.host.querySelector('[data-scroll=columns]');
    if (step) window.scrollBy(0, step);
    if (columns) { const box = columns.getBoundingClientRect(), side = drag.last.clientX > box.right - 40 ? 9 : drag.last.clientX < box.left + 40 ? -9 : 0; if (side) columns.scrollLeft += side; }
    if (step || columns) follow();
    drag.frame = requestAnimationFrame(edge);
  }
  function release() { if (!drag) return; clearTimeout(drag.timer); cancelAnimationFrame(drag.frame); drag = null; document.documentElement.classList.remove('sk-dragging'); }
  function cancel() { const live = drag?.live; release(); if (!live) return; ui.order.hold = null; if (ui.order.quick) endOrder(); else draw(); }
  function drop() {
    const live = drag?.live; release(); if (!live) return;
    page.host.dataset.quiet = String(Date.now());
    const hold = ui.order.hold, moved = stage(hold.id, { date: hold.date, index: hold.index });
    ui.order.hold = null; ui.order.focus = hold.id;
    if (!ui.order.quick) { draw(); focusCard(hold.id); } else if (moved) saveOrder(); else endOrder();
  }

  /* ---- Actions ---- */
  function selectDay(date) {
    if (ui.face === 'order') { ui.order.date = date; draw(); return; }
    state.selectedItineraryDate = date; state.lastActiveItineraryDate = date; ui.pick = ''; ui.calendar = false;
    saveStateSilently(); draw();
  }
  const add = date => { if (view.dates.includes(date)) { state.selectedItineraryDate = date; state.lastActiveItineraryDate = date; } window.TripLog.features.itinerary.workspace.show(); };
  const edit = id => { const item = findItineraryItem(id); if (item) startItineraryEdit(item); };
  function pick(id) { ui.pick = id; draw(); if (ui.face === 'map') scrollToCard(id); else page.host.querySelector('#dayCardTitle')?.focus({ preventScroll: true }); }
  const acts = {
    nothing() {}, day: target => { if (target.dataset.date !== (ui.order?.date || dayAt()?.date) || ui.calendar) selectDay(target.dataset.date); },
    ideas: () => window.TripLog.features.itinerary.ideas.open(), summary: () => window.TripLog.features.itinerary.summary.setMode('summary'), import: () => window.TripLog.features.itinerary.ideas.openImport(),
    add: target => { if (ui.face === 'order') endOrder(); add(target.dataset.date); }, edit: target => edit(target.dataset.id),
    stop: target => { if (desk.matches) pick(target.dataset.id); else if (canEdit()) edit(target.dataset.id); else window.TripLog.features.travelCompanion.workspace.showReservation?.(M.reservationForItem(state, findItineraryItem(target.dataset.id))?.id, true); },
    unpick: () => { const id = ui.pick; ui.pick = ''; draw(); page.host.querySelector(`[data-focus="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }); },
    order: target => startOrder(target.dataset.id), lift: target => { ui.order.focus = target.dataset.id; draw(); }, 'order-cancel': endOrder, 'order-save': saveOrder,
    book: target => window.TripLog.features.travelCompanion.workspace.newReservation(target.dataset.kind),
    distance: target => glance.workspace.openDistance(target.dataset.date, { from: 'itinerary' }),
    map: () => openMap(dayAt().date), 'map-close': () => closeMap(), calendar: () => { ui.calendar = !ui.calendar; draw(); },
    layer: target => { const { name } = target.dataset; ui.layers[name] = !ui.layers[name]; draw(); if (name === 'wish' && ui.layers.wish && !wishPoints().length) window.TripLog.ui.toast.show({ title: P.wishes().length ? '위치를 아는 곳 없음' : '담아 둔 곳 없음', icon: 'heart', tone: 'pink' }); },
    'place-find': () => glance.routes.findNow(view, dayAt().index), pin: target => pick(target.dataset.id), 'wish-pin': target => edit(target.dataset.id), here: locate,
  };
  function locate() {
    if (!navigator.geolocation) { window.TripLog.ui.toast.show({ title: '위치를 쓸 수 없는 기기', icon: 'alert', tone: 'yellow' }); return; }
    const tripId = state.id;
    navigator.geolocation.getCurrentPosition(at => { if (state.id !== tripId || ui.face !== 'map') return; ui.here = { lat: at.coords.latitude, lon: at.coords.longitude }; draw(); }, () => window.TripLog.ui.toast.show({ title: '위치 확인 불가', note: '위치 권한 확인', icon: 'alert', tone: 'yellow' }), { maximumAge: 60000, timeout: 10000 });
  }
  function openMap(date, { wish = false } = {}) {
    if (wish) ui.layers.wish = true;
    if (date && view?.dates.includes(date) || getTripDays().some(day => day.date === date)) { state.selectedItineraryDate = date; state.lastActiveItineraryDate = date; }
    if (window.TripLog.features.itinerary.summary.isActive()) window.TripLog.features.itinerary.summary.setMode('edit', { restoreScroll: false });
    if (desk.matches) { draw(); window.scrollTo({ top: 0, behavior: 'instant' }); return; }
    ui.face = 'map'; ui.here = null; const day = (draw(), dayAt()), rows = stopsOf(day), next = rows.find(row => row.now) || rows.find(row => !row.done) || rows[0];
    ui.pick = next?.id || ''; draw(); scrollToCard(ui.pick, true); page.host.querySelector('[data-act=map-close]')?.focus({ preventScroll: true });
  }
  function closeMap() { ui.face = 'day'; ui.pick = ''; ui.here = null; ui.calendar = false; draw(); page.host.querySelector('[data-act=map]')?.focus({ preventScroll: true }); }
  function scrollToCard(id, instant = false) { const box = page.host.querySelector('[data-map-cards]'), card = box?.querySelector(`[data-map-card="${CSS.escape(id || '')}"]`); if (card) box.scrollTo({ left: card.offsetLeft - (box.clientWidth - card.clientWidth) / 2, behavior: instant || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); }

  /* ---- Drawing ---- */
  function markup({ w, desk: wide }) {
    if (ui.face === 'order') return orderPage(w, wide);
    if (!view.days.length || glance.workspace.bare(view) && !view.count && ui.face !== 'map') return empty(w, wide);
    if (ui.face === 'map') return wide ? (ui.face = 'day', deskPage(w)) : mapPage(w);
    return wide ? deskPage(w) : phone(w);
  }
  function after({ w, desk: wide }) {
    const host = page.host, slot = host.querySelector('[data-map-slot]'), day = view.days.length && dayAt();
    if (day && !drag && ui.face !== 'order') { glance.routes.seek(view, day.index, ui.layers.wish ? P.wishes() : []); glance.distance.tick(view); }
    if (slot && day) {
      const big_ = ui.face === 'map', own = big_ || wide ? { pick: true, sel: ui.pick, wishes: wishPoints(), lines: ui.layers.route, booked: ui.layers.book, here: ui.here, low: big_ ? 206 : 0, top: big_ ? 122 : 72, pad: big_ ? { top: 170, right: 58, bottom: 250, left: 58 } : { top: 110, right: ui.pick ? 380 : 90, bottom: 80, left: 90 }, focus: big_ ? ui.pick : '', block: big_ ? [[0, 0, w, 116], [0, slot.clientHeight - 208, w, slot.clientHeight]] : [[0, 0, 420, 68], ...(ui.pick ? [[slot.clientWidth - 350, 0, slot.clientWidth, 480]] : [])] } : { pick: false, wishes: [], bare: false, pad: { top: 40, right: 60, bottom: 34, left: 44 } };
      if (!glance.routes.attach(slot, view, { only: day.index, hot: null, big: wide, own })) glance.routes.release(host);
    } else glance.routes.release(host);
    // The chosen day of a long trip stays in sight.
    const strip_ = host.querySelector('[data-scroll=days]'), leaf = strip_?.querySelector('[aria-selected=true],[aria-checked=true]'), key = `${ui.face}${leaf?.dataset.leaf}`;
    if (leaf && leafScroll !== key) { leafScroll = key; strip_.scrollLeft = leaf.offsetLeft - (strip_.clientWidth - leaf.clientWidth) / 2; }
    const cards = host.querySelector('[data-map-cards]');
    if (cards && !cards.skBound) { cards.skBound = true; let timer = 0; cards.addEventListener('scroll', () => { clearTimeout(timer); timer = setTimeout(() => { const middle = cards.scrollLeft + cards.clientWidth / 2, near = [...cards.querySelectorAll('[data-map-card]')].sort((a, b) => Math.abs(a.offsetLeft + a.clientWidth / 2 - middle) - Math.abs(b.offsetLeft + b.clientWidth / 2 - middle))[0]; if (near && near.dataset.mapCard !== ui.pick) { ui.pick = near.dataset.mapCard; draw(); } }, 110); }, { passive: true }); }
  }
  const active = () => activePage === 'itinerary' && !window.TripLog.features.itinerary.summary.isActive();
  function setup() {
    if (page) return;
    const host = query('#itineraryEditView');
    page = S.mount(host, { draw: markup, after, acts, inputs: {} }); pointers(host);
    host.addEventListener('click', event => {
      if (host.dataset.quiet && Date.now() - Number(host.dataset.quiet) < 350 && event.target.closest('[data-card], [data-stop]')) { event.preventDefault(); event.stopPropagation(); return; }
      const leg = event.target.closest('[data-transit-open]'); if (leg) window.TripLog.features.itinerary.transitEditor.open(leg.dataset.id, leg.dataset.previous, '', { returnFocus: leg });
    }, true);
    for (const name of ['triplog:weather', 'triplog:places']) window.addEventListener(name, () => { if (active()) draw(); });
    desk.addEventListener('change', () => { if (active()) { if (ui.face === 'order' && !drag) ui.order.hold = null; draw(); } });
  }
  function draw() { view = glance.workspace.describe(); return page.draw(); }
  function render() {
    setup();
    if (ui.trip !== state.id) { release(); ui = fresh(state.id); leafScroll = ''; window.TripLog.features.itinerary.ideas?.close(); }
    if (drag?.live) return;
    if (!active()) { leave(); return; }
    if (ui.order && ui.order.source && window.TripLogSyncModel.signature(state.itineraryItems) !== window.TripLogSyncModel.signature(ui.order.source)) { ui.order = null; ui.face = 'day'; }
    const dates = getTripDays().map(day => day.date);
    if (!dates.includes(state.selectedItineraryDate)) state.selectedItineraryDate = dates.includes(state.lastActiveItineraryDate) ? state.lastActiveItineraryDate : dates.includes(M.dateInZone(M.defaultZone(state) || undefined)) ? M.dateInZone(M.defaultZone(state) || undefined) : dates[0] || '';
    draw();
  }
  function leave() { if (!page) return; release(); if (ui.face !== 'day') { ui.face = 'day'; ui.order = null; ui.pick = ''; } glance.routes.release(page.host); S.paint(page.host, ''); }
  window.TripLog.register('features.itinerary.dayView', { render, leave, draw: () => { if (page && active()) draw(); }, openMap, startOrder, wayOf, trip, area: () => query('[data-map-area]'), face: () => ui.face });
})();
