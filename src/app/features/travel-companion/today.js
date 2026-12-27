(() => {
  'use strict';
  // Today: where we are, what comes next, and at night a look back and ahead.
  const S = window.TripLog.ui.sketch, K = window.TripLog.ui.kit, T = window.TripLog.features.travelCompanion.pieces, P = window.TripLog.features.itinerary.parts, E = window.TripLog.ui.empty;
  const M = window.TripLog.features.travelCompanion.model, G = window.TripLog.features.glance.model;
  const { C, ic, esc, act, B, H, more, big, bd, hard, count } = S;
  const canEdit = () => canWriteItinerary();
  const wayOf = row => { const legs = row.legs.map(leg => ({ trans: leg.kind === 'none' ? 'etc' : leg.kind === 'taxi' ? 'car' : leg.kind, duration: leg.duration })).filter(leg => leg.duration), total = legs.reduce((sum, leg) => sum + leg.duration, 0), start = M.minutes(row.item.time), before = row.previous && M.minutes(row.previous.endTime);
    if (!total) return null;
    const depart = start === null ? null : before !== null && before !== undefined && before + total <= start ? before : start - total;
    return { legs, total, depart: depart === null || depart < 0 ? '' : G.clock(depart), arrive: depart === null || depart < 0 ? '' : G.clock(depart + total) }; };

  // What the page shows for a day: the stop of the moment, the next one, the rest.
  function read({ view, date, personal }) {
    const day = view.days.find(row => row.date === date); if (!day) return null;
    const live = day.today, completed = M.flags(state).completed, skipped = new Set((personal.skipped || []).filter(id => !completed.has(id))), now = live ? view.now : null;
    const rows = P.rows(view, day).filter(row => row.item).map(row => ({ ...row, skipped: skipped.has(row.id), checked: completed.has(row.id), stop: G.span(row.item) }));
    const cursor = rows.findIndex(row => row.id === personal.cursor), open = row => !row.checked && !row.skipped;
    const passed = row => live && row.stop && (row.stop.end ?? row.stop.start + 60) <= now && row.item.theme !== 'lodging';
    const at = cursor >= 0 ? rows.findIndex((row, i) => i >= cursor && open(row)) : rows.findIndex(row => open(row) && !passed(row));
    const last = rows.at(-1), home = last?.item.theme === 'lodging' && last.stop && live && now >= last.stop.start && at === rows.length - 1 && cursor < 0;
    const night = rows.length > 0 && (view.phase === 'after' || day.past || at < 0 || home), hero = night ? null : rows[at], begun = hero && live && (cursor >= 0 || hero.stop && hero.stop.start <= now);
    const rest = night ? [] : rows.slice(at + 1).filter(open);
    rows.forEach((row, i) => { row.behind = row.checked || !row.skipped && (night || i < at); });
    return { view, day, date, live, now, rows, at: night ? -1 : at, night, hero, begun, rest, last };
  }
  const railOf = (w, info, o) => T.rail(w, info.rows.map(row => ({ id: row.id, name: row.name, time: row.from, icon: row.icon, tone: row.tone, done: row.behind, skipped: row.skipped })), info.at, { now: info.begun, ...o });
  function whenText(info, row) {
    const start = M.minutes(row.item.time);
    if (!info.live) return `${info.day.month}.${info.day.day} ${info.day.weekday}`;
    if (start === null) return '오늘'; const left = start - info.now;
    return left > 0 ? `${K.minutesText(left)} 뒤` : '지금';
  }
  const label = value => `<span class="disp bg-yellow b bx nw" style="display:inline-block;font-size:16px;line-height:25px;border-radius:14px;padding:0 11px">${esc(value)}</span>`;

  /* ---- By day ---- */
  function hero(w, info, desk) {
    const row = info.hero, h = desk ? 346 : 300, room = desk ? w * .56 : w - 40, size = T.fitSize(row.name, room, desk ? 56 : 34, desk ? 30 : 22), time = [row.from, row.to].filter(Boolean).join(' – ') || '시간 미정', pic = desk ? 400 : w < 340 ? 176 : 222;
    const before = info.view.phase === 'before' ? `D-${info.view.dday ?? Math.round((Date.parse(info.view.days[0].date) - Date.parse(info.view.today)) / 86400000)}` : info.begun ? 'Now' : whenText(info, row);
    const buttons = canEdit() ? `${B('완료', { icon: 'check', cls: desk ? 'px24' : 'grow', h: desk ? 52 : 50, at: act('complete', { id: row.id }) })}${B('건너뛰기', { icon: 'skip', k: 'w', cls: 'px16', fs: desk ? 16 : 15, h: desk ? 52 : 50, at: act('skip', { id: row.id }) })}` : B('건너뛰기', { icon: 'skip', k: 'w', cls: 'px16', fs: 15, h: 50, at: act('skip', { id: row.id }) });
    const head = `${label(before)}<h2 class="m0 disp cut" tabindex="-1" id="todayStop" style="font-size:${size}px;line-height:${Math.round(size * 1.22)}px;margin-top:8px">${esc(row.name)}</h2><div class="row g6 mt6">${ic('clock', desk ? 25 : 22, 'yellow')}${big(time, desk ? 23 : 18)}</div>`;
    if (desk) return `<section class="rel hid bg-${row.tone} bx" aria-labelledby="todayStop" style="height:${h}px;border-top:${bd};border-bottom:${bd}"><div class="abs hid" style="right:26px;top:18px">${S.picture(row.art, pic)}</div><div class="abs" style="left:32px;top:26px;width:${Math.round(room)}px">${head}<div class="row g10 mt14">${buttons}</div></div><div class="abs" style="left:0;bottom:6px">${railOf(w - 1, info, { z: 38 })}</div></section>`;
    return `<section class="rel hid bg-${row.tone} bx" aria-labelledby="todayStop" style="height:${h}px;border-top:${bd};border-bottom:${bd}"><div class="abs hid" style="right:-4px;top:16px">${S.picture(row.art, pic)}</div><div class="abs" style="left:20px;right:20px;top:22px">${head}</div><div class="abs" style="left:10px;top:156px">${railOf(w - 20, info)}</div><div class="abs row g10" style="left:20px;right:20px;bottom:16px">${buttons}</div></section>`;
  }
  function nextTicket(w, info, row) {
    const way = wayOf(row), booking = row.booking, tickets = row.tickets, map = buildTripPlaceSearchUrl(row.item.location || row.item.place), second = booking ? ['ticket', 'mint', tickets ? `티켓 <span class="disp" style="font-size:19px">${tickets}</span>` : '티켓', `${row.name} 티켓`, act('ticket', { id: booking.id, occurrence: booking.occurrenceId })] : map ? ['map', 'mint', '지도', '', 'data-map-link', map] : null;
    return T.next(w, { when: whenText(info, row), time: row.from, name: row.name, art: row.art, way: way ? room => window.TripLog.features.glance.tray.way(room, way.legs, way) : null, buttons: [['nav', 'sky', '길찾기', '', 'data-map-link', M.directions(row.item, state)], ...(second ? [second] : [])] });
  }
  function restLines(w, info, list, pad) {
    const lines = list.map(row => row.previous ? P.lineOf(row.legs) : 'walk');
    return list.map((row, i) => `${row.previous ? P.legRow(row, lines[i], { w, edit: canEdit() }) : ''}${P.stopRow({ ...row, now: false, done: false }, { w, pad, up: lines[i], dn: lines[i + 1], extra: P.extras(row, info.view, info.day) })}`).join('');
  }
  const QUICK = first => [[first, '지출', 'mintL', act('expense')], ['coin', '환율', 'yellowL', act('tool', { id: 'currency' })], ['bell', '하차 알림', 'pinkL', act('tool', { id: 'alarm' })], ['pack', '준비물', 'orangeL', act('tool', { id: 'packing' })]];
  function budget(w, info, f) {
    const money = window.TripLog.features.overview.workspace.budget({ dates: M.days(state), today: info.date });
    if (!money) return `<section>${H(info.live ? '오늘 지출' : '지출', more('지출', act('expenses')), { f })}<div class="mt10">${T.addBox(w, '예산 정하기', act('budget'))}</div></section>`;
    return `<section>${H(info.live ? '오늘 예산' : '하루 예산', more('전체 예산', act('budget')), { f })}<div class="mt10">${K.budgetBill(w, { perDay: Math.max(0, money.perDay), spent: money.spent, left: money.today, icons: money.icons, id: 'today' })}</div></section>`;
  }
  const stays = (w, info, f) => { const list = M.activeStays(state, info.date); return list.length ? `<section>${H('숙소', more('예약', act('tab', { value: 'wallet' })), { f })}<div class="col g12 mt12">${list.map(row => T.coming(w, row, info.date)).join('')}</div></section>` : ''; };
  const others = (w, info, pad) => info.view.days.length < 2 ? '' : `<section class="pt24"><div style="padding:0 ${pad}px">${H('다른 날')}</div>${P.days(info.view, info.date, pad > 16 ? Math.min(w, Math.max(500, info.view.days.length * 78)) : w, { pad })}</section>`;

  function quiet(w, info, desk) {
    const inner = desk ? Math.min(1040, w - 64) : w - 40, art = info.day ? 'travel' : 'airport';
    const picture = E.scene(w, desk ? 260 : 168, 'sky', art, desk ? 380 : 236, desk ? E.wideSky(w) : {});
    const name = info.day ? `<div class="row g10">${label(info.live ? 'Today' : `${info.day.month}.${info.day.day} ${info.day.weekday}`)}<h2 class="m0 f20 w8" tabindex="-1">일정 없음</h2></div>` : '<h2 class="m0 f20 w8" tabindex="-1">여행 날짜 미정</h2>';
    const first = !canEdit() ? '' : `<div class="mt14">${info.day ? T.addBox(inner, '일정 추가', act('add')) : T.addBox(inner, '날짜 정하기', S.go('trip-edit-current'))}</div>`;
    return `${picture}<section class="${desk ? 'row ctr' : 'px20'}" style="padding-top:${desk ? 28 : 20}px"><div style="width:${inner}px">${name}${first}<div class="mt24">${T.quick(desk ? 124 : 102, QUICK('cash'), desk ? 72 : 54)}</div>${info.day ? `<div class="mt28">${budget(inner, info, desk ? 20 : 18)}</div>` : ''}</div></section>${info.view.days.length ? others(w, info, desk ? 32 : 16) : ''}`;
  }

  /* ---- By night ---- */
  const stars = (w, list) => `<svg class="tk-svg abs t0 l0" width="${w}" height="200" viewBox="0 0 ${w} 200" aria-hidden="true" fill="#fff">${list.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</svg>`;
  const moon = z => `<svg class="tk-svg" width="${z}" height="${z}" viewBox="0 0 48 48" aria-hidden="true"><path d="M30 5a20 20 0 1 0 13 29A17 17 0 0 1 30 5z" fill="${C.yellow}" stroke="${C.ink}" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
  const spentOn = date => (state.entries || []).filter(entry => entry.date === date).reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0);
  function numbers(w, info, h = 88) {
    const money = formatWon(Math.round(spentOn(info.date))), cells = [['pin', 'pink', '장소', String(info.day.places)], ['train', 'sky', '이동', P.hm(info.day.move)], ['receipt', 'yellow', '지출', money]], z = T.fitSize(money, w / 3 - 14, 20, 14);
    return `<div class="c-ink">${window.TripLog.features.glance.tray.slip(w, h, cells.map(([icon, tone, name, value], i) => `<div class="col ctr" style="height:100%;align-items:center;gap:4px"><span class="row g4 f14 w7">${ic(icon, 20, tone)}${name}</span><span class="disp num nw" style="font-size:${i === 2 ? z : 20}px;line-height:26px">${value}</span></div>`))}</div>`;
  }
  function nightHero(w, info, desk) {
    const bed = info.rows.find(row => row.item.theme === 'lodging' && row === info.last), title = `DAY ${info.day.index + 1}`, date = `${info.day.month}.${info.day.day}`, home = bed ? `<div class="row g8 w7 num ${desk ? 'f18 mt8' : 'f15 mt4'}">${ic('bed', desk ? 26 : 21, null, '#fff')}<span class="cut" style="max-width:${desk ? 300 : 150}px">${esc(bed.from || bed.name)}</span></div>` : '';
    if (desk) return `<section class="rel hid bg-night bx" style="height:372px;border-top:${bd};border-bottom:${bd};color:#fff">${stars(w, [[420, 40, 2], [500, 96, 1.6], [360, 150, 1.6], [560, 34, 1.5], [300, 34, 1.7], [470, 168, 1.4]])}<div class="abs" style="right:-14px;bottom:-22px">${S.img('src/assets/glance/night-town.webp', 602, 366)}</div><div class="abs" style="left:32px;top:34px"><h2 class="m0 disp nw" tabindex="-1" style="font-size:64px;line-height:72px">${title}<span class="num" style="font-size:32px;margin-left:16px">${date}</span></h2>${home}</div><div class="abs" style="left:420px;top:52px">${moon(78)}</div><div class="abs" style="left:32px;bottom:26px">${numbers(Math.min(520, w - 640), info, 100)}</div></section>`;
    const a = Math.round(w * 1.036), town = Math.round(a / 1.644);
    return `<section class="rel hid bg-night bx" style="height:326px;color:#fff;border-top:${bd};border-bottom:${bd}">${stars(w, [[206, 24, 1.8], [250, 52, 1.4], [w - 18, 24, 1.6], [180, 70, 1.3], [292, 20, 1.5], [w - 24, 86, 1.3], [150, 96, 1.4]])}<div class="abs" style="right:30px;top:16px">${moon(50)}</div><div class="abs" style="left:20px;top:15px"><h2 class="m0 disp nw" tabindex="-1" style="font-size:40px;line-height:44px">${title}<span class="num" style="font-size:22px;margin-left:10px">${date}</span></h2>${home}</div><div class="abs" style="left:-7px;bottom:-2px">${S.img('src/assets/glance/night-town.webp', a, town)}</div></section>`;
  }
  // Someone else paid, or a photo was read: worth one look before the day ends.
  function receipts(info, personal) {
    const seen = new Set(personal.checked || []), mine = getSettlementMembers()[window.TripLog.features.home.tripSummary.mine(state)]?.key || 'leader';
    return (state.entries || []).filter(entry => entry.date === info.date && Number(entry.amount) && !seen.has(entry.id) && (entry.receipt || (entry.payerKey || 'leader') !== mine));
  }
  function slip(w, entry) {
    const key = entry.payerKey || 'leader', member = getSettlementMembers().find(row => row.key === key), foreign = isForeignEntry(entry) ? formatForeign(entry) : '';
    return `<div class="rel" data-key="slip-${esc(entry.id)}" style="width:${w}px;height:146px;filter:drop-shadow(0 3px 0 ${C.ink})">${S.zig(w, 142)}<div class="rel bx" style="padding:14px 16px 0"><div class="row g12">${S.cat(entry.category, 46)}<span class="grow"><span class="f17 w8 lh24 cut" style="display:block">${esc(entry.description)}</span><span class="row g6 f14 c-sub">${T.faceOf(key, 22)}<span class="cut">${esc(member?.name || '')}</span></span></span><span class="tr no"><span class="disp num" style="display:block;font-size:${String(Math.round(entry.amount)).length > 7 ? 19 : 24}px;line-height:28px">${esc(formatWon(entry.amount))}</span>${foreign ? `<span class="f14 w6 c-sub num">${esc(foreign)}</span>` : ''}</span></div><div class="cols2 g10" style="margin-top:12px">${B('수정', { icon: 'edit', k: 'w', h: 44, fs: 15, ifill: 'yellow', at: act('receipt', { id: entry.id }), off: !canEdit() })}${B('확인', { icon: 'check', h: 44, fs: 15, at: act('checked', { id: entry.id }) })}</div></div></div>`;
  }
  function formatForeign(entry) { const meta = getCurrencyMeta(entry.currency); return `${meta?.symbol || entry.currencySymbol || ''}${Number(entry.foreignAmount).toLocaleString('ko-KR')}`; }
  function tomorrow(w, info) {
    const day = info.view.days[info.day.index + 1]; if (!day) return '';
    const row = P.rows(info.view, day).find(other => other.item), p = 120, foot = [], money = window.TripLog.features.overview.workspace.budget({ dates: M.days(state), today: day.date });
    if (day.weather) foot.push(`<span class="row g6 f15 w7 num">${ic(day.weather.icon, 23, day.weather.fill || 'yellow')}${Math.round(day.weather.max)}°C${day.wet ? `<span style="width:2px"></span>${ic('umbrella', 23, 'pink')}` : ''}</span>`);
    if (money && money.perDay > 0) foot.push(`<span class="row g6 f15 w7 num">${ic('wallet', 22, 'mint')}하루 ${formatWon(money.perDay)}</span>`);
    if (!foot.length) foot.push(`<span class="row g6 f15 w7 num">${ic('pin', 22, 'pink')}${day.places}곳</span>`);
    const way = row && wayOf(row), q = p + (way ? 62 : 14), h = q + 56, wide = w > 420, a = wide ? 190 : w < 320 ? 130 : 166, main = way && [...way.legs].sort((x, y) => y.duration - x.duration)[0];
    return `<button type="button" class="btn rel" ${act('day', { date: day.date })} aria-label="내일 ${day.month}월 ${day.day}일, ${esc(row ? `${row.from || '시간 미정'} ${row.name}` : '일정 없음')}" style="display:block;width:${w}px;height:${h + 4}px">${T.vt(w, h, q, { p, top: C.yellowL })}<span class="abs hid row" style="right:12px;top:4px;height:${p - 4}px;align-items:flex-end">${S.picture(row?.art || 'travel', a)}</span><span class="abs" style="left:18px;top:13px;right:${Math.round(a * .55)}px;display:block"><span class="row g6">${P.seal(day, 30, 15)}${big(`${day.month}.${day.day}`, 18)}</span><span class="disp num" style="display:block;font-size:${row?.from ? 36 : 24}px;line-height:40px;margin-top:6px">${esc(row ? row.from || '시간 미정' : '일정 없음')}</span><span class="f17 w8 lh24 cut" style="display:block">${esc(row?.name || '')}</span></span>${way ? `<span class="abs row bx" style="left:0;top:${p}px;width:${w}px;height:62px;padding:0 18px">${way.depart ? `<span class="row g6">${big(way.depart, 20)}<span class="f14 w7 c-sub">출발</span></span>` : ''}<span class="grow" style="border-top:3px dotted ${C.sub};margin:0 10px"></span><span class="row g4 f15 w8 num">${ic({ walk: 'walk', bus: 'bus', car: 'car', etc: 'plane', flight: 'plane' }[main.trans] || 'train', 21, main.trans === 'walk' ? '' : 'sky')}${K.minutesText(way.total)}</span><span class="grow" style="border-top:3px dotted ${C.sub};margin:0 10px"></span><span class="no b bx bg-pink" style="width:15px;height:15px;border-radius:50%"></span></span>` : ''}<span class="abs row btw bx" style="left:0;top:${q}px;width:${w}px;height:${h - q}px;padding:0 18px">${foot.join('')}</span></button>`;
  }
  function night(w, info, personal, desk) {
    const own = receipts(info, personal), next = info.view.days[info.day.index + 1], f = desk ? 20 : 18, plan = more('일정', act('plan', { date: next?.date || info.date }));
    if (desk) {
      const right = Math.min(560, Math.round((w - 108) / 2)), left = w - 64 - 44 - right;
      const first = own.length ? `<section>${H('영수증 확인', `<span class="row" style="height:32px">${count(own.length)}</span>`, { f })}<div class="col g12 mt12">${own.slice(0, 5).map(entry => slip(left, entry)).join('')}</div></section>` : budget(left, info, f);
      const second = next ? `<section>${H('내일', plan, { f })}<div class="mt12">${tomorrow(right, info)}</div></section>` : `<section>${H('여행 돌아보기', '', { f })}<div class="mt12">${B('돌아보기', { icon: 'spark', at: act('recap') })}</div></section>`;
      return `${nightHero(w, info, true)}<div class="pt24">${railOf(w, info, { z: 38 })}</div><div class="px32 pt20 pb32" style="display:grid;grid-template-columns:${left}px ${right}px;gap:44px">${first}${second}</div>${others(w, info, 32)}`;
    }
    const inner = w - 40;
    return `${nightHero(w, info)}<section class="px16 pt20">${numbers(w - 32, info)}</section><section class="pt16" style="padding-left:10px">${railOf(w - 20, info, { z: 32 })}</section>${own.length ? `<section class="px20 pt16">${H('영수증 확인', count(own.length))}<div class="col g12 mt10">${own.slice(0, 5).map(entry => slip(inner, entry)).join('')}</div></section>` : ''}${next ? `<section class="px20 pt20">${H('내일', plan)}<div class="mt10">${tomorrow(inner, info)}</div></section>` : `<section class="px20 pt20">${B('여행 돌아보기', { icon: 'spark', cls: 'w100', at: act('recap') })}</section>`}${others(w, info, 16)}`;
  }

  function draw({ w, desk, view, date, personal }) {
    const info = read({ view, date, personal });
    if (!info) return quiet(w, { view, date, day: null }, desk);
    const back = info.live || info.night && view.phase === 'after' ? '' : view.days.length > 1 ? P.days(view, date, desk ? Math.min(w, Math.max(500, view.days.length * 78)) : w, { pad: desk ? 32 : 16 }) : '';
    if (!info.rows.length) return `${back}${quiet(w, info, desk)}`;
    if (info.night) return `${back}${night(w, info, personal, desk)}`;
    // On the way to a stop the ticket is about that stop; once there, the next.
    const lead = info.begun ? info.rest[0] : info.hero, rest = info.rest.filter(row => row !== lead), f = desk ? 20 : 18, name = info.begun ? '다음 일정' : '가는 길', all = more(info.live ? '오늘 전체' : '하루 전체', act('plan', { date }));
    const shown = Boolean(lead);
    if (desk) {
      const left = Math.min(560, Math.round((w - 108) / 2)), right = w - 64 - 44 - left;
      return `${back}${hero(w, info, true)}<div class="px32 pt28 pb32" style="display:grid;grid-template-columns:${left}px ${right}px;gap:44px"><div>${shown ? `<section>${H(name, all, { f })}<div class="mt12">${nextTicket(left, info, lead)}</div></section>` : ''}${rest.length ? `<section class="${shown ? 'mt28' : ''}">${H('남은 일정', more('일정 편집', act('plan', { date })), { f })}<div class="mt4">${restLines(left, info, rest, 0)}</div></section>` : ''}</div><div><section>${H('바로가기', '<span style="height:32px"></span>', { f })}<div class="mt12">${T.quick(124, QUICK('cash'), 72)}</div></section><div class="mt32">${budget(right, info, f)}</div><div class="mt28">${stays(right, info, f)}</div></div></div>${back ? '' : others(w, info, 32)}`;
    }
    const inner = w - 40;
    return `${back}${hero(w, info)}${shown ? `<section class="px20 pt24">${H(name, all)}<div class="mt10">${nextTicket(inner, info, lead)}</div></section>` : ''}<section class="px20 pt24">${T.quick(102, QUICK('cash'), w < 340 ? 46 : 54)}</section>${rest.length ? `<section class="px20 pt28">${H('남은 일정', more('일정 편집', act('plan', { date })))}<div class="mt4">${restLines(inner, info, rest, 20)}</div></section>` : ''}<div class="px20 pt24">${budget(inner, info, 18)}</div>${back ? '' : others(w, info, 16)}`;
  }
  window.TripLog.register('features.travelCompanion.today', { draw, read, wayOf, receipts, slip, tomorrow });
})();
