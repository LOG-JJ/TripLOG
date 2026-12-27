(() => {
  'use strict';
  // How the traveler gets from one stop to the next: the parts of the way in
  // order, what it cost, and the same way in a map app.
  const S = window.TripLog.ui.sketch, P = window.TripLog.features.itinerary.parts, G = window.TripLog.features.glance.model, M = window.TripLog.features.travelCompanion.model;
  const { C, ic, esc, act, B, ib, big, bd, hard } = S, navigationKey = 'triplog.transitMapDraft.v1', DAY = 1440;
  const deskQuery = matchMedia('(min-width: 1100px)');
  const KINDS = [['walk', '도보', 'wash', 'white'], ['train', '전철', 'skyL', 'orange'], ['bus', '버스', 'mintL', 'mint'], ['taxi', '택시', 'yellowL', 'yellow'], ['car', '차', 'pinkL', 'pink']];
  const MORE = [...KINDS, ['flight', '비행기', 'skyL', 'sky']];
  const COLORS = [['#2879ef', '파랑'], ['#e93545', '빨강'], ['#248452', '초록'], ['#b96609', '주황'], ['#748197', '회색']];
  let screen = null, route = null, draft = null, serial = 0, saving = false, returnFocus = null, mode = 'transit', pending = null, watcher = null;
  const clone = value => JSON.parse(JSON.stringify(value));
  const toast = options => window.TripLog.ui.toast.show(options);

  /* ---- The two stops and what is stored between them ---- */
  function context(id) {
    const item = findItineraryItem(id); if (!item?.date) return null;
    const day = sortItineraryItems(state.itineraryItems.filter(row => row.date === item.date)), index = day.findIndex(row => row.id === id);
    return index > 0 ? { item, previous: day[index - 1] } : null;
  }
  const signature = value => JSON.stringify({ tripId: state.id, item: value.item, previous: value.previous, expense: value.item.expenseId ? state.entries.find(entry => entry.id === value.item.expenseId) : null });
  function matches(value, captured) {
    // Sync rebuilds key order and attaches positions; neither is a change.
    const content = text => { const row = JSON.parse(text); for (const part of [row.item, row.previous, row.expense]) if (part) delete part._syncPosition; return row; };
    try { return window.TripLogSyncModel.equal(content(signature(value)), content(captured)); } catch (_) { return false; }
  }
  function normalized(row) {
    const { key, ...segment } = row;
    for (const name of ['fromPlace', 'lineName']) if (name in segment) segment[name] = String(segment[name] || '').trim();
    if ('color' in segment && !/^#[0-9a-f]{6}$/i.test(segment.color || '')) delete segment.color;
    return { ...segment, trans: segment.trans || 'none', duration: Math.max(0, Math.min(DAY, Math.round(Number(segment.duration) || 0))), cost: Math.max(0, Number(segment.cost) || 0), memo: String(segment.memo || '').trim() };
  }
  const total = () => draft.rows.reduce((sum, row) => sum + (Number(row.duration) || 0), 0);
  const cost = () => draft.rows.reduce((sum, row) => sum + (Number(row.cost) || 0), 0);
  const leave = () => M.minutes(draft.previous.endTime || draft.previous.time);
  const stopName = (row, i) => i < draft.rows.length ? String(draft.rows[i].fromPlace || '').trim() : G.place(draft.item);
  const clear = () => { pending = null; watcher?.disconnect(); try { sessionStorage.removeItem(navigationKey); } catch (_) { /* The live editor stays usable. */ } };

  /* ---- Drawing ---- */
  function way(w) {
    const rows = draft.rows.map(row => ({ look: P.legLook(row), min: Number(row.duration) || 0 })), n = rows.length, start = leave(), sum = total(), known = sum > 0 && rows.every(row => row.min > 0), a = 8, room = w - a * 2, least = Math.min(room / n, 56), weight = rows.map(row => row.min || 1), all = weight.reduce((x, y) => x + y, 0);
    let widths = weight.map(value => Math.max(least, room * value / all)); const over = widths.reduce((x, y) => x + y, 0) - room, slack = widths.reduce((x, y) => x + (y - least), 0); if (over > 0 && slack > 0) widths = widths.map(value => value - (value - least) * over / slack);
    const x = widths.reduce((list, value) => [...list, list.at(-1) + value], [a]), dot = (v, fill) => `<span class="abs b" style="left:${(v - 7.5).toFixed(1)}px;top:26px;width:15px;height:15px;border-radius:50%;background:${fill}"></span>`;
    const lab = (side, value, text) => `<span class="abs disp f18 lh22 num nw" style="${side}:0;top:46px">${value === null ? '' : esc(M.clock(value % DAY).replace(/^0/, ''))} <span class="f13 w7 c-sub" style="font-family:Pretendard,sans-serif">${text}</span></span>`, end = start === null || !known ? null : start + sum;
    return `<div class="rel" style="width:${w}px;height:68px" role="img" aria-label="${start === null ? '출발 시각 미정' : `${M.clock(start)} 출발`}, ${rows.map(row => `${row.look.label} ${row.min ? `${row.min}분` : '시간 미정'}`).join(', ')}${end === null ? '' : `, ${M.clock(end % DAY)} 도착`}"><svg class="abs l0" style="top:26px" width="${w}" height="15" viewBox="0 0 ${w} 15" aria-hidden="true">${rows.map((row, i) => row.look.line === 'walk' ? `<path d="M${x[i].toFixed(1)} 7.5H${x[i + 1].toFixed(1)}" stroke="${C.sub}" stroke-width="3" stroke-dasharray=".5 6.5" stroke-linecap="round"/>` : `<path d="M${x[i].toFixed(1)} 7.5H${x[i + 1].toFixed(1)}" stroke="${row.look.line}" stroke-width="5"/>`).join('')}</svg>${rows.map((row, i) => `<span class="abs row ctr g4 f14 w8 num nw" style="left:${x[i].toFixed(1)}px;width:${widths[i].toFixed(1)}px;top:0;height:22px">${ic(row.look.icon, 20, row.look.fill)}${row.min && widths[i] > 46 ? (row.min < 100 || widths[i] > 90 ? `${row.min}분` : P.hm(row.min)) : ''}</span>`).join('')}${x.map((v, i) => dot(v, !i ? C.yellow : i === n ? C.pink : '#fff')).join('')}${lab('left', start, start === null ? '출발 미정' : '출발')}${lab('right', end, end === null ? '도착 미정' : '도착')}</div>`;
  }
  const end = (item, w) => { const look = G.look(item, state); return `<div class="col" style="width:${w}px;align-items:center;gap:5px"><span class="row ctr bg-${look.tone} b" style="width:${w - 8}px;height:70px;border-radius:14px">${S.picture(look.art, 88)}</span><span class="f15 w8 cut" style="max-width:${w}px">${esc(G.place(item))}</span></div>`; };
  function detail(row, i, w) {
    const kind = P.legLook(row).kind;
    return `<div class="bg-wash" style="border-radius:14px;padding:12px;margin-bottom:10px"><div class="row btw" role="radiogroup" aria-label="이동 수단">${MORE.map(([id, label, , fill]) => { const on = kind === id; return `<button type="button" role="radio" aria-checked="${on}" tabindex="${on || kind === 'none' && id === 'walk' ? 0 : -1}" aria-label="${label}" class="btn no ${on ? 'bg-yellow' : 'bg-white'}" ${act('kind', { key: row.key, value: id })} style="width:${Math.min(46, Math.floor((w - 44) / 6))}px;height:44px;border-radius:12px;border:${on ? 2 : 1.5}px solid ${on ? C.ink : C.line}">${ic(MORE.find(k => k[0] === id)[0] === 'flight' ? 'plane' : id, 23, fill)}</button>`; }).join('')}</div>
<div class="col g8 mt10">${i ? line('pin', 'pink', '환승 장소', 'fromPlace', row, 100) : ''}${kind === 'walk' ? '' : line('train', 'orange', '노선 이름', 'lineName', row, 60)}${line('coin', 'yellow', '교통비', 'cost', row, 12, 'decimal')}${line('chat', 'yellow', '메모', 'memo', row, 300)}</div>
<div class="row btw mt10">${kind === 'walk' ? '<span></span>' : `<div class="row g6" role="group" aria-label="노선 색">${COLORS.map(([color, name]) => { const on = row.color === color; return `<button type="button" class="btn no" aria-pressed="${on}" aria-label="${name}" ${act('color', { key: row.key, value: color })} style="width:36px;height:40px"><span class="row ctr" style="width:28px;height:28px;border-radius:50%;background:${color};border:${on ? 2.5 : 1.5}px solid ${C.ink}">${on ? ic('check', 16, null, '#fff') : ''}</span></button>`; }).join('')}</div>`}${draft.rows.length > 1 || kind !== 'none' ? `<button type="button" class="btn g4 f14 w7 c-red px8" style="height:44px" ${act('remove', { key: row.key })}>${ic('trash', 19, null, C.red)}삭제</button>` : ''}</div></div>`;
  }
  const line = (icon, fill, label, name, row, max, inputMode = '') => `<label class="row g8 bg-white px12" style="height:44px;border-radius:12px;border:1.5px solid ${C.line}">${ic(icon, 20, fill)}<input class="sk-input grow f15 w6" type="text" data-in="field" data-key-id="${row.key}" data-name="${name}" value="${esc(name === 'cost' ? row.cost || '' : row[name] || '')}" maxlength="${max}" placeholder="${label}" aria-label="${label}" autocomplete="off"${inputMode ? ` inputmode="${inputMode}"` : ''}>${name === 'cost' ? '<span class="f14 w7 c-sub">원</span>' : ''}</label>`;
  function step(row, i, w) {
    const look = P.legLook(row), to = stopName(row, i + 1), sub = String(row.memo || '').trim() || (to ? to : look.name ? look.label : ''), open = draft.open === row.key, value = Number(row.duration) || 0, many = draft.rows.length > 1;
    return `<div data-key="leg-${row.key}" data-leg="${row.key}" class="${i ? 'bt' : ''}"><div class="row" style="height:70px"><button type="button" class="btn no" data-leg-grip aria-label="${esc(look.label)} 순서 옮기기, 위아래 화살표 키" ${act('grip', { key: row.key })} style="width:32px;height:44px;margin-left:-9px;touch-action:none;cursor:grab"${many ? '' : ' disabled'}>${ic('grip', 17, '', C.faint)}</button><button type="button" class="btn grow" ${act('detail', { key: row.key })} aria-expanded="${open}" aria-label="${esc(look.label)} 자세히" style="height:100%;justify-content:flex-start"><span class="row ctr no" style="width:42px;height:42px;border-radius:50%;border:${bd};background:${look.kind === 'walk' || look.kind === 'none' ? '#fff' : /^#/.test(look.fill || '') ? look.fill : C[look.fill] || '#fff'}">${ic(look.icon, 23, 'white')}</span><span class="grow pl10"><span class="f16 w8 lh22 cut" style="display:block">${esc(look.kind === 'none' ? '이동 수단' : look.label)}</span><span class="f13 c-sub cut" style="display:block">${esc(sub)}</span></span></button>${S.pm(`${look.label} 1분 줄이기`, 'minus', act('step', { key: row.key, value: -1 }), 34, value <= 0)}<label class="row ctr nw no" style="width:${value > 99 ? 58 : 46}px;height:44px"><input class="sk-input disp num tr" type="text" inputmode="numeric" data-in="minutes" data-key-id="${row.key}" aria-label="${esc(look.label)} 시간, 분" value="${value || ''}" placeholder="—" maxlength="4" autocomplete="off" style="width:${value > 99 ? 38 : 27}px;font-size:19px"><span class="f12 w7">분</span></label>${S.pm(`${look.label} 1분 늘리기`, 'plus', act('step', { key: row.key, value: 1 }), 34, value >= DAY)}</div>${open ? detail(row, i, w) : ''}</div>`;
  }
  function late() {
    const start = leave(), due = M.minutes(draft.item.time), sum = total(); if (start === null || due === null || !sum || draft.rows.some(row => !Number(row.duration))) return '';
    const over = start + sum - due; return over > 0 ? `<p class="m0 row g6 mt12 f14 w7 c-red" role="status">${ic('clock', 19, 'pink')}다음 일정보다 ${S.minutesText ? S.minutesText(over) : `${over}분`} 늦음</p>` : '';
  }
  const stops = () => [routeStop(draft.previous), routeStop(draft.item)];
  function routeStop(item) {
    if (getBestRouteCoordinates(item, { requireSignature: true })) return item;
    const clean = value => { const text = String(value || '').trim(); return !text || /^[-–—\s]+$/.test(text) || /^(?:(?:식사|숙소)\s*)?(?:장소\s*)?미정$/.test(text) ? '' : text; };
    const stop = { ...item, place: clean(item.place), location: clean(item.location) };
    if (!stop.place && !stop.location) stop.place = clean(extractNaverMapsPlaceName(item.mapQuery || '') || extractGoogleMapsPlaceName(item.mapQuery || ''));
    return stop.place || stop.location ? stop : null;
  }
  function urls() {
    const ends = stops(); if (!ends.every(Boolean)) return null;
    const made = buildTripMapRouteUrls(ends, { travelMode: mode });
    if (isDomesticMapTrip() && made.isSearchFallback) {
      made.external = buildTripPlaceSearchUrl(ends[1].location || ends[1].place);
      if (!draft.looking) { const now = draft; draft.looking = true; resolveDomesticRouteStops(ends).then(result => { if (draft !== now || now.tripId !== state.id) return; if (result.complete) { now.found = result.stops; draw(); } }).catch(() => {}); }
    }
    return made;
  }
  const guessMode = rows => { const kinds = rows.map(row => P.legLook(row).kind); return kinds.length && kinds.every(kind => kind === 'walk') ? 'walking' : isDomesticMapTrip() && !kinds.some(kind => ['bus', 'train', 'flight', 'etc'].includes(kind)) ? 'driving' : 'transit'; };
  function body({ w }) {
    const sum = total(), link = urls(), side = Math.min(112, Math.floor((w - 92) / 2)), people = getSettlementMembers().length, money = cost(), sync = draft.syncExpense;
    return `<form id="itineraryTransitForm" novalidate><div class="b bg-white hid" style="border-radius:18px;${hard}"><div class="row btw" style="background:#CDEBFB;border-bottom:${bd};padding:14px 10px 11px">${end(draft.previous, side)}<button type="button" class="btn col ctr" ${act('route')} aria-label="${sum ? S.esc(`${sum}분, `) : ''}지도에서 경로 보기" style="align-items:center;gap:4px;min-width:60px;min-height:60px"${link ? '' : ' disabled'}><span class="nw">${sum ? sum < 100 ? `${big(String(sum), 32)}<span class="f15 w8" style="margin-left:2px">분</span>` : big(P.hm(sum), 27) : big('—', 28)}</span><svg width="58" height="14" viewBox="0 0 58 14" fill="none" aria-hidden="true"><path d="M2 7h52M48 2l6 5-6 5" stroke="${C.ink}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>${end(draft.item, side)}</div>${total() || draft.rows.some(row => P.legLook(row).kind !== 'none') ? `<div style="padding:13px 7px 8px">${way(w - 17)}</div>` : ''}</div>${late()}
<div class="mt12" data-legs>${draft.rows.map((row, i) => step(row, i, w)).join('')}</div>
<div class="row btw mt10" role="group" aria-label="구간 추가">${KINDS.map(([id, label, tone]) => `<button type="button" class="btn col rel bg-${tone}" ${act('add', { value: id })} style="width:${Math.floor((w - 40) / 5)}px;height:66px;border-radius:14px;justify-content:center;align-items:center;gap:3px;border:2px dashed ${C.edge}" aria-label="${label} 구간 추가">${ic(id, 25, 'white')}<span class="row g3 f13 w7 nw">${ic('plus', 12)}${label}</span></button>`).join('')}</div>
<div class="row b bg-white mt18" style="height:66px;border-radius:16px;${hard};padding:0 14px">${draft.money ? `<label class="row g10 grow" style="height:100%">${ic('coin', 28, 'yellow')}<input class="sk-input disp num" type="text" inputmode="decimal" data-in="total" data-enter="total-done" id="transitCostInput" value="${money || ''}" placeholder="0" aria-label="교통비 합계, 원" maxlength="12" style="font-size:22px"></label>` : `<button type="button" class="btn g10 grow" ${act('money')} style="height:100%;justify-content:flex-start" aria-label="교통비 ${formatWon(money)}${people > 1 ? `, ${people}명` : ''}">${ic('coin', 28, 'yellow')}<span class="row g6">${big(formatWon(money), 22)}${people > 1 ? `<span class="row g3 f15 w7">${ic('user', 18, 'pink')}${people}</span>` : ''}</span></button>`}<span class="row g8 pl14 no" style="height:44px;border-left:1.5px dashed ${C.edge}"><span class="f14 w7 nw" aria-hidden="true">지출 기록</span>${S.switcher('지출 기록', sync, act('sync'))}</span></div>
<p class="m0 mt12 f14 w7 c-red" id="itineraryTransitError" role="alert" ${draft.error ? '' : 'hidden'}>${esc(draft.error || '')}</p>
<div class="row g10 mt18"><div class="no" style="width:132px">${link ? B('지도 앱', { icon: 'map', k: 'w', cls: 'w100', ifill: 'mint', link: link.external, at: 'data-transit-map' }) : B('지도 앱', { icon: 'map', k: 'w', cls: 'w100', ifill: 'mint', off: true })}</div><div class="grow">${B('저장', { cls: 'w100', type: 'submit', at: 'id="itineraryTransitSave"', off: saving })}</div></div></form>`;
  }
  const draw = () => { screen?.draw(); route?.draw(); };
  const rowOf = target => draft?.rows.find(row => row.key === Number(target.dataset.key || target.dataset.keyId));
  function setKind(row, value) {
    const old = P.legLook(row).kind; if (old === value) return;
    row.trans = value === 'taxi' ? 'car' : value; if (value === 'taxi') row.lineName = '택시'; else if (row.lineName) delete row.lineName; delete row.color;
  }
  function move(key, by) { const i = draft.rows.findIndex(row => row.key === key), to = i + by; if (to < 0 || to >= draft.rows.length) return; draft.rows.splice(to, 0, draft.rows.splice(i, 1)[0]); draw(); screen.find(`[data-act=grip][data-key="${key}"]`)?.focus({ preventScroll: true }); }
  // The total belongs to the part that was paid for: rides before walks.
  function setCost(value) {
    const next = Math.max(0, Number(String(value).replace(/[^\d.]/g, '')) || 0), diff = next - cost(); if (!diff) return;
    const paid = draft.rows.filter(row => Number(row.cost) > 0), row = paid.length === 1 ? paid[0] : draft.rows.find(row_ => P.legLook(row_).kind !== 'walk') || draft.rows[0];
    if (!row) return; if ((Number(row.cost) || 0) + diff >= 0) row.cost = (Number(row.cost) || 0) + diff; else { draft.rows.forEach(other => { other.cost = 0; }); row.cost = next; }
    if (next > 0 && !draft.touchedSync) draft.syncExpense = true;
  }
  function drag(event) {
    const grip = event.target.closest('[data-leg-grip]'); if (!grip || grip.disabled || event.button) return;
    const key = Number(grip.dataset.key), box = grip.closest('[data-leg]'); let from = event.clientY; event.preventDefault(); draft.open = null; draw(); grip.setPointerCapture?.(event.pointerId);
    const onMove = ev => { const y = ev.clientY - from; box.style.transform = `translateY(${y}px)`; box.style.zIndex = 3; box.style.position = 'relative'; box.style.background = '#fff'; const step_ = 70, by = y > step_ * .6 ? 1 : y < -step_ * .6 ? -1 : 0, i = draft.rows.findIndex(row => row.key === key); if (by && draft.rows[i + by]) { from += by * step_; draft.rows.splice(i + by, 0, draft.rows.splice(i, 1)[0]); draw(); box.style.transform = `translateY(${ev.clientY - from}px)`; } };
    const stop = () => { box.style.cssText = ''; grip.removeEventListener('pointermove', onMove); grip.removeEventListener('pointerup', stop); grip.removeEventListener('pointercancel', stop); draw(); };
    grip.addEventListener('pointermove', onMove); grip.addEventListener('pointerup', stop); grip.addEventListener('pointercancel', stop);
  }
  const button = () => { const target = returnFocus?.(); return target?.isConnected ? target : [...document.querySelectorAll('[data-transit-open]')].find(row => row.dataset.id === draft?.id && row.getClientRects().length); };

  function setup() {
    if (screen) return;
    screen = S.screen({ id: 'itineraryTransitDialog', kind: 'panel', width: () => deskQuery.matches ? 390 : 560, plain: true, title: '이동 편집', draw: body,
      after: ({ desk }) => { const area = desk && deskQuery.matches ? window.TripLog.features.itinerary.dayView.area()?.getBoundingClientRect() : null; screen.dialog.style.setProperty('--sk-top', `${Math.round(area ? Math.max(16, Math.min(area.top + 16, innerHeight * .3)) : 20)}px`); },
      onClose: () => { route?.close(); const target = button(); target?.setAttribute('aria-expanded', 'false'); clear(); draft = null; returnFocus = null; if (target) target.focus({ preventScroll: true }); },
      acts: {
        step: target => { const row = rowOf(target); row.duration = Math.max(0, Math.min(DAY, (Number(row.duration) || 0) + Number(target.dataset.value))); draft.error = ''; draw(); },
        detail: target => { const key = Number(target.dataset.key); draft.open = draft.open === key ? null : key; draw(); },
        kind: target => { setKind(rowOf(target), target.dataset.value); mode = guessMode(draft.rows); draw(); },
        color: target => { const row = rowOf(target); if (row.color === target.dataset.value) delete row.color; else row.color = target.dataset.value; draw(); },
        remove: target => { const row = rowOf(target); if (draft.rows.length === 1) draft.rows = [{ key: ++serial, trans: 'none', duration: 0, cost: 0, memo: '' }]; else draft.rows.splice(draft.rows.indexOf(row), 1); draft.open = null; draw(); screen.find('#itineraryTransitDialogTitle')?.focus({ preventScroll: true }); },
        add: target => { const blank = draft.rows.length === 1 && P.legLook(draft.rows[0]).kind === 'none' && !Number(draft.rows[0].duration) && !Number(draft.rows[0].cost), row = blank ? draft.rows[0] : { key: ++serial, trans: 'walk', duration: 0, cost: 0, memo: '' }; if (!blank) draft.rows.push(row); setKind(row, target.dataset.value); mode = guessMode(draft.rows); draw(); const input = screen.find(`[data-in=minutes][data-key-id="${row.key}"]`); input?.focus(); },
        money: () => { draft.money = true; draw(); const input = screen.find('#transitCostInput'); input?.focus(); input?.select(); }, 'total-done': () => { draft.money = false; draw(); },
        sync: () => { draft.syncExpense = !draft.syncExpense; draft.touchedSync = true; draw(); }, grip: () => {}, route: openRoute,
      }, inputs: {
        minutes: target => { const row = rowOf(target); row.duration = Math.min(DAY, Number(target.value.replace(/\D/g, '')) || 0); draft.error = ''; draw(); },
        field: target => { const row = rowOf(target), name = target.dataset.name; row[name] = name === 'cost' ? Number(target.value.replace(/[^\d.]/g, '')) || 0 : target.value; if (name !== 'memo') draw(); },
        total: target => { setCost(target.value); },
      } });
  }
  function openRoute() {
    route ||= S.screen({ id: 'itineraryTransitRoute', kind: 'page', width: () => 720, back: true, title: '경로', draw: ({ w, page, pad }) => {
      const link = urls(), modes = isDomesticMapTrip() ? [['driving', '차', 'car', 'pink'], ['transit', '대중교통', 'train', 'orange'], ['walking', '도보', 'walk']] : [['transit', '대중교통', 'train', 'orange'], ['walking', '도보', 'walk']], h = Math.max(260, Math.min(560, innerHeight - (page ? 230 : 300)));
      return `<div style="padding:0 ${pad}px 12px">${S.seg(modes.map(([id, label, icon, fill]) => [label, act('mode', { value: id }), icon, fill]), Math.max(0, modes.findIndex(row => row[0] === mode)), { label: '이동 수단' })}</div><div class="rel hid bg-wash" data-hold data-key="route-map" data-route-map style="width:${w}px;height:${h}px;border:${bd};${page ? 'border-width:1.5px 0' : 'border-radius:16px'}"></div><div style="padding:16px ${pad}px 0">${B('지도 앱', { icon: 'map', cls: 'w100', ifill: 'mint', link: link?.external, at: 'data-transit-map' })}</div>`;
    }, after: showRoute, acts: { mode: target => { mode = target.dataset.value; draw(); } } });
    route.open();
    if (!route.dialog.skWay) { route.dialog.skWay = true; route.dialog.addEventListener('click', keepForMap); }
  }
  function showRoute() {
    const slot = route.find('[data-route-map]'), link = urls(); if (!slot || !link) return;
    if (isDomesticMapTrip()) {
      let host = slot.firstElementChild; if (!host) { host = document.createElement('div'); host.className = 'triplog-domestic-map'; host.style.cssText = 'position:absolute;inset:0;height:100%'; slot.append(host); }
      const ends = draft.found || stops(), key = JSON.stringify(ends.map(row => [row.place, row.lat, row.lon])); if (slot.dataset.shown === key) return; slot.dataset.shown = key;
      renderEmbeddedDomesticMap(host, ends, { isCurrent: () => Boolean(draft) && slot.isConnected }); return;
    }
    if (slot.dataset.shown === link.embed) return; slot.dataset.shown = link.embed;
    const frame = document.createElement('iframe'); frame.title = 'Google 지도 경로'; frame.referrerPolicy = 'no-referrer-when-downgrade'; frame.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0'; frame.src = link.embed; slot.replaceChildren(frame);
  }
  function open(id, previousId, preferred, options = {}) {
    setup(); if (screen.isOpen()) return;
    const source = context(id);
    if (!source || source.previous.id !== previousId) { toast({ title: '이동 구간이 바뀜', note: '다시 열기', icon: 'alert', tone: 'yellow' }); return; }
    returnFocus = typeof options.returnFocus === 'function' ? options.returnFocus : options.returnFocus ? () => options.returnFocus : null;
    const rows = getItineraryTransits(source.item).map(segment => ({ ...clone(segment), key: ++serial }));
    draft = { id, tripId: state.id, previous: clone(source.previous), item: clone(source.item), signature: signature(source), rows, original: JSON.stringify(rows.map(normalized)), syncExpense: source.item.syncExpense !== false, originalSync: source.item.syncExpense !== false, open: null, money: false, error: '' };
    mode = ['driving', 'transit', 'walking'].includes(preferred) && (preferred !== 'driving' || isDomesticMapTrip()) ? preferred : guessMode(rows);
    const from = button(); from?.setAttribute('aria-expanded', 'true');
    screen.open({ returnFocus: from });
    if (!screen.dialog.skWay) {
      screen.dialog.skWay = true; screen.dialog.addEventListener('submit', event => { event.preventDefault(); save(); }); screen.dialog.addEventListener('pointerdown', drag); screen.dialog.addEventListener('click', keepForMap);
      screen.dialog.addEventListener('focusout', event => { if (event.target.id === 'transitCostInput' && draft?.money) setTimeout(() => { if (draft?.money && document.activeElement?.id !== 'transitCostInput') { draft.money = false; draw(); } }); });
      screen.dialog.addEventListener('focusin', event => { if (event.target.dataset.in === 'minutes') event.target.select(); });
      screen.dialog.addEventListener('keydown', event => { const grip = event.target.closest('[data-leg-grip]'), by = { ArrowUp: -1, ArrowDown: 1 }[event.key]; if (grip && by) { event.preventDefault(); move(Number(grip.dataset.key), by); } });
    }
    if (Number.isInteger(options.segmentIndex) && rows[options.segmentIndex]) screen.find(`[data-in=minutes][data-key-id="${rows[options.segmentIndex].key}"]`)?.focus();
  }
  async function save() {
    if (!draft || saving) return;
    const fail = message => { draft.error = message; draw(); }, current = context(draft.id);
    if (draft.tripId !== state.id || getActiveTripId() !== state.id) return fail('다른 여행 열림. 다시 열기');
    if (!current || !matches(current, draft.signature)) return fail('다른 곳에서 바뀐 일정. 닫고 다시 확인');
    const segments = draft.rows.map(normalized);
    if (JSON.stringify(segments) === draft.original && draft.syncExpense === draft.originalSync) { screen.close(); return; }
    // Changing how long the way takes never shifts a scheduled stop.
    const updated = { ...current.item, transits: segments, ...(draft.syncExpense !== draft.originalSync ? { syncExpense: draft.syncExpense } : {}) };
    if (draft.syncExpense && updated.syncExpense === undefined) updated.syncExpense = true;
    Object.assign(updated, window.TripLog.domain.commands.transitTotals(updated));
    const result = window.TripLog.domain.commands.transitExpense(state, updated, createId), patch = { itineraryItems: state.itineraryItems.map(item => item.id === updated.id ? result.item : item) };
    if (!window.TripLogSyncModel.equal(result.entries, state.entries)) patch.entries = result.entries;
    saving = true; draw();
    let saved = false; const mine = draft;
    try { saved = await window.TripLog.persistence.changes.save(patch, { title: '이동 저장', note: `${G.place(mine.previous)} → ${G.place(mine.item)}` }); } finally { saving = false; }
    if (draft !== mine) return; if (saved) screen.close(); else fail('저장 실패. 작성 내용 유지');
  }

  /* ---- Going to a map app and back ---- */
  function keepForMap(event) {
    const link = event.target.closest('a[data-transit-map]'); if (!link || !draft) return;
    if (!matchMedia('(any-pointer: coarse)').matches || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    try { sessionStorage.setItem(navigationKey, JSON.stringify({ tripId: draft.tripId, id: draft.id, previousId: draft.previous.id, signature: draft.signature, original: draft.original, rows: draft.rows, syncExpense: draft.syncExpense, mode, savedAt: Date.now() })); link.target = '_self'; } catch (_) { link.target = '_blank'; }
  }
  function restore() {
    const root = document.documentElement.dataset; if (!pending || root.auth !== 'signed-in' || root.appReady !== 'true') return;
    const saved = pending; clear();
    if (screen?.isOpen() || saved.tripId !== getActiveTripId() || saved.tripId !== state.id || !Number.isFinite(saved.savedAt) || Date.now() - saved.savedAt > DAY * 60000 || !Array.isArray(saved.rows) || !saved.rows.length || !saved.rows.every(row => row && typeof row === 'object') || typeof saved.original !== 'string') return;
    const source = context(saved.id); if (!source || source.previous.id !== saved.previousId || !matches(source, saved.signature)) return;
    setActivePage('itinerary'); open(saved.id, saved.previousId, saved.mode);
    draft.rows = saved.rows.map(({ durationInput, ...row }) => ({ ...row, ...(durationInput !== undefined ? { duration: Number(durationInput) || 0 } : {}), key: ++serial })); draft.original = saved.original; if (typeof saved.syncExpense === 'boolean') draft.syncExpense = saved.syncExpense; draw();
  }
  try { pending = JSON.parse(sessionStorage.getItem(navigationKey) || 'null'); } catch (_) { clear(); }
  if (pending) { watcher = new MutationObserver(restore); watcher.observe(document.documentElement, { attributes: true, attributeFilter: ['data-auth', 'data-app-ready'] }); queueMicrotask(restore); }
  window.addEventListener('pageshow', () => { if (screen?.isOpen()) clear(); else restore(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && screen?.isOpen()) clear(); });
  window.TripLog.register('features.itinerary.transitEditor', { open });
})();
