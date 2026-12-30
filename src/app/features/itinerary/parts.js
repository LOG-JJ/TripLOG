(() => {
  'use strict';
  // Pieces shared by the plan screens: calendar leaves, stop rows, the line
  // between stops, plan cards and saved places. Phones and desktops only
  // differ in width.
  const S = window.TripLog.ui.sketch, { C, ic, esc, act, big, pm } = S;
  const G = window.TripLog.features.glance.model, M = window.TripLog.features.travelCompanion.model;
  const glance = () => window.TripLog.features.glance;
  const bd = S.bd, hard = S.hard, PW = 96;
  const hm = value => `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
  const themeNames = { sightseeing: '명소', food: '맛집', lodging: '숙소', shopping: '쇼핑', transport: '이동', etc: '기타' };
  const CATS = [['sightseeing', '명소', 'camera', 'mint'], ['food', '맛집', 'fork', 'orange'], ['lodging', '숙소', 'bed', 'lilac'], ['shopping', '쇼핑', 'shop', 'pink'], ['transport', '이동', 'train', 'sky'], ['etc', '기타', 'dots', 'gray']];
  const describe = () => glance().workspace.describe();
  const color = index => glance().board.COLORS[index % glance().board.COLORS.length];
  const seal = (day, z, font) => glance().board.badge(day, z, font);
  const spoken = day => `${day.month}월 ${day.day}일 ${day.weekday}요일`;
  const shortDate = day => `${day.month}.${day.day}`;

  // A calendar with rings; the chosen day is the yellow sheet.
  function leaf(day, on, o = {}) {
    const w = o.w || 62, h = o.h || 84, b = on ? 2.5 : 1.5, open = o.drop && !on, sky = day.weather;
    return `<button type="button" role="${o.role || 'tab'}" aria-${o.role === 'radio' ? 'checked' : 'selected'}="${Boolean(on)}" tabindex="${on ? 0 : -1}" aria-label="${spoken(day)}" ${o.at || act('day', { date: day.date })} data-leaf="${day.date}" class="btn rel no" style="display:block;width:${w}px;height:${h}px;border-radius:14px;border:${b}px ${open ? 'dashed' : 'solid'} ${on || open ? C.ink : C.edge};background:${on ? C.yellow : '#fff'};${on ? hard : ''}">${[.24, .76].map(q => `<span class="abs bg-white" style="left:${(w * q - 3.5 - b).toFixed(1)}px;top:-8px;width:7px;height:14px;border-radius:4px;border:1.5px solid ${on || open ? C.ink : C.faint}"></span>`).join('')}<span class="f13 w8 tc" style="display:block;line-height:17px;padding-top:9px">${o.many && day.day === 1 ? `${day.month}월` : day.weekday}</span><span class="disp tc" style="display:block;font-size:24px;line-height:28px">${day.day}</span><span class="row ctr" style="height:22px">${o.done !== false && day.past ? ic('check', 17, null, C.green) : sky ? ic(sky.icon, 19, G.WET.has(sky.kind) ? 'sky' : on ? 'white' : 'yellow') : ''}</span></button>`;
  }
  // A week fits; longer trips slide sideways.
  function days(view, on, w, o = {}) {
    const n = view.days.length, room = w - 2 * (o.pad ?? 16), lw = o.w || 62, fits = n * (lw + 6) - 6 <= room, narrow = !fits && n <= 6, width = narrow ? Math.floor((room - (n - 1) * 5) / n) : lw;
    return `<div class="row ${fits || narrow ? (n < 5 ? 'g12' : 'btw') : 'g8'}" ${fits || narrow ? '' : 'data-scroll="days"'} style="padding:9px ${o.pad ?? 16}px 18px;${fits || narrow ? '' : 'overflow:auto hidden'}" role="${o.role === 'radio' ? 'radiogroup' : 'tablist'}" aria-label="${o.label || '날짜'}">${view.days.map(day => leaf(day, day.date === on, { ...o, w: width, many: !fits })).join('')}</div>`;
  }
  const badge = (icon, fill, value) => `<span class="row g4 nw">${ic(icon, 19, fill)}${big(value, 15)}</span>`;
  const span = (from, to, z = 16) => big(to ? `${from} – ${to}` : from || '시간 미정', z);
  const times = item => [G.short(item.time), G.short(item.endTime)];

  /* ---- Everything on a day, in order, with the state of each stop ---- */
  function rows(view, day) {
    const blocks = new Map(day.blocks.filter(row => !row.cutBefore).map(row => [row.id, row])), loose = new Map(day.untimed.map(row => [row.id, row])), here = G.here(view);
    const list = day.items.map(item => { const row = blocks.get(item.id) || loose.get(item.id) || { id: item.id, item, booking: M.reservationForItem(state, item), name: G.place(item), ...G.look(item, state), stay: true, done: day.past, tickets: 0 }; return { ...row, from: G.short(item.time), to: G.short(item.endTime), now: day.today && row.id === here && !row.done }; });
    // A booking that never became a stop still has its place in the day.
    for (const row of day.blocks.filter(row => !row.item && !row.cutBefore)) { const at = list.findIndex(other => (M.minutes(other.item?.time) ?? 9999) > row.start), next = { ...row, from: G.short(row.from), to: G.short(row.to), now: false }; if (at < 0) list.push(next); else list.splice(at, 0, next); }
    if (view.phase === 'after') list.forEach(row => { row.done = false; });
    let previous = null;
    list.forEach(row => { row.legs = row.item && previous ? legs(row.item) : []; row.previous = row.item ? previous : null; if (row.item) previous = row.item; });
    return list;
  }
  const LEG = { walk: ['walk', null, '도보', C.faint], train: ['train', 'orange', '전철', '#F39700'], bus: ['bus', 'mint', '버스', '#45A56B'], taxi: ['taxi', 'yellow', '택시', '#E0B400'], car: ['car', 'pink', '차', '#D86A93'], flight: ['plane', 'sky', '비행기', '#5A9FD0'], etc: ['plane', 'sky', '비행기', '#5A9FD0'], none: ['route', 'white', '이동', C.faint] };
  // A taxi is stored as a car whose line name says so, which older data and the
  // command line already understand.
  const isTaxi = leg => leg.trans === 'car' && /^(?:택시|taxi)$/i.test(String(leg.lineName || '').trim());
  function legLook(leg) {
    const kind = isTaxi(leg) ? 'taxi' : LEG[leg.trans] ? leg.trans : 'none', [icon, fill, label, line] = LEG[kind], own = /^#[0-9a-f]{6}$/i.test(leg.color || '') ? leg.color : '', name = kind === 'taxi' ? '' : String(leg.lineName || '').trim();
    return { kind, icon, fill: kind === 'walk' ? null : own || fill, label: name || label, name, line: kind === 'walk' ? 'walk' : own || line, duration: Math.max(0, Math.round(Number(leg.duration) || 0)) };
  }
  const legs = item => getItineraryTransits(item).map((leg, index) => ({ ...legLook(leg), index })).filter(leg => leg.kind !== 'none' || leg.duration);
  const legTotal = list => list.reduce((sum, leg) => sum + leg.duration, 0);
  const seam = (line, style) => !line ? '' : line === 'walk' ? `<span class="abs" style="left:14px;border-left:4px dotted ${C.faint};${style}"></span>` : `<span class="abs" style="left:11px;width:10px;background:${line};border:solid ${C.ink};border-width:0 1.5px;${style}"></span>`;
  const pill = (icon, fill, value) => `<span class="row g4 f14 w7 bg-wash num" style="min-height:28px;border-radius:14px;padding:2px 11px 2px 8px;max-width:100%">${ic(icon, 18, fill)}<span class="cut">${esc(value)}</span></span>`;
  const lineOf = list => !list.length ? 'walk' : (list.find(leg => leg.line !== 'walk') || list[0]).line;

  // One stop: time, the line with its sign, name with what matters, picture.
  function stopRow(row, o) {
    const width = o.w - 86 - (o.grip ? 22 : 0), pic = o.w < 330 ? 66 : 88, open = row.item ? act('stop', { id: row.id }) : S.go('reservation-open', { id: row.booking?.id, occurrence: row.booking?.occurrenceId }), sub = !row.now && !o.extra ? row.item ? row.stay ? '' : themeNames[row.item.theme] || '' : '예약' : '';
    return `<div class="row str rel" data-key="stop-${esc(row.id)}" data-stop="${esc(row.id)}" style="${row.now ? `background:${C.yellowL};margin:0 -${o.pad}px;padding:0 ${o.pad}px;border-top:${bd};border-bottom:${bd}` : ''}"><div class="no tr" style="width:44px;padding-top:15px">${row.from ? big(row.from, 17) : '<span class="f13 w6 c-sub" style="line-height:22px">미정</span>'}${row.to ? `<div class="num f13 w6 c-sub lh18">${row.to}</div>` : ''}</div><span class="no rel" style="width:32px;margin:0 10px">${seam(o.up, 'top:0;height:24px')}${seam(o.dn, 'top:38px;bottom:0')}<span class="abs row ctr bg-${row.tone}" style="left:0;top:12px;width:32px;height:32px;border-radius:50%;border:${row.now ? 2.5 : 1.5}px solid ${C.ink};z-index:1">${row.done ? ic('check', 19) : ic(row.icon, 19, 'white')}</span></span><button type="button" ${open} data-focus="${esc(row.id)}" class="btn grow g8" style="align-items:flex-start;padding:14px 0"><span class="grow" style="max-width:${width}px"><span class="row g6"><span class="f17 w8 lh24" style="overflow-wrap:anywhere;word-break:keep-all">${esc(row.name)}</span>${row.now ? S.now : ''}</span>${sub ? `<span class="f14 c-sub lh20" style="display:block">${sub}</span>` : ''}${o.extra ? `<span class="row g6 mt6 wrap">${o.extra}</span>` : ''}</span><span class="no" style="${row.done ? 'opacity:.62' : ''}">${S.picture(row.art, pic)}</span></button>${o.grip ? `<button type="button" class="btn no" style="width:30px;margin-right:-8px" ${row.item ? act('order', { id: row.id }) : 'disabled'} aria-label="${esc(row.name)} 순서 바꾸기">${ic('grip', 18, null, C.faint)}</button>` : ''}</div>`;
  }
  function legRow(row, line, { w, link = '', edit = true, km = 0 } = {}) {
    const list = row.legs, label = `${esc(G.place(row.previous))}에서 ${esc(row.name)}까지 ${list.length ? list.map(leg => `${leg.label} ${leg.duration ? `${leg.duration}분` : '시간 미정'}`).join(', ') : '이동 기록 없음'}`;
    return `<div class="row str" data-key="leg-${esc(row.id)}" style="min-height:${link ? 60 : 42}px"><span class="no" style="width:44px"></span><span class="no rel" style="width:32px;margin:0 10px">${seam(line, 'top:0;bottom:0')}</span><button type="button" class="btn grow g6" style="justify-content:flex-start;padding:4px ${link && km ? 6 : 0}px 4px 0" data-transit-open data-id="${esc(row.id)}" data-previous="${esc(row.previous.id)}" aria-haspopup="dialog" aria-expanded="false" ${edit ? '' : 'disabled'} aria-label="${label}${km ? `, ${glance().distancePage.digits(km)}km` : ''}, 이동 편집"><span class="row grow g6 wrap">${list.length ? list.map(leg => pill(leg.icon, leg.fill, `${leg.name && leg.kind !== 'walk' ? `${leg.name} ` : ''}${leg.duration ? (leg.duration < 100 ? `${leg.duration}분` : S.minutesText(leg.duration)) : '미정'}`)).join('') : pill('route', 'white', '이동')}</span>${km ? `<span class="no">${glance().distancePage.km(km, 15, 'c-sub')}</span>` : ''}</button>${link ? `<span class="row no"><a href="${esc(link)}" target="_blank" rel="noopener noreferrer" class="btn bg-yellow b" style="width:44px;height:44px;border-radius:50%;box-shadow:0 2.5px 0 ${C.ink}" aria-label="${esc(row.name)} 길찾기">${ic('nav', 21, 'white')}</a></span>` : ''}</div>`;
  }
  // What a traveler wants to know about a stop, only when there is something.
  function extras(row, view, day) {
    const parts = [], paid = row.item && (state.entries || []).find(entry => entry.linkedItineraryId === row.id), stay = view.stays.find(stay => stay.id === row.item?.linkedReservationId || row.stay && stay.from <= day.index && stay.last >= day.index);
    if (paid) parts.push(pill('receipt', 'white', formatWon(paid.amount)));
    if (row.tickets) parts.push(pill('ticket', 'mint', `${row.tickets}장`));
    else if (row.item?.voucherFile || row.item?.voucherCode || row.item?.voucherName || row.booking && row.booking.type === 'activity') parts.push(pill('ticket', 'mint', row.item?.voucherName || '예약'));
    const set = M.minutes(day.sun?.sunset), time = row.item && G.span(row.item);
    if (set !== null && time?.end && time.start < set && time.end > set && G.outdoors(row.item, state)) parts.push(pill('sunset', 'orange', G.short(day.sun.sunset)));
    if (stay && row.item?.theme === 'lodging') { const nth = day.index - stay.from + 1 + (stay.before ? G.gap(stay.booking.date, view.dates[0]) : 0); if (nth <= stay.nights) parts.push(pill('moon', 'yellow', `${nth} / ${stay.nights}박`)); }
    const memo = String(row.item?.memo || '').replace(/\s+/g, ' ').trim();
    if (memo) parts.push(`<span class="f14 w7 bg-white bl cut" style="border-radius:4px 13px 13px 13px;line-height:26px;padding:0 10px;max-width:100%">${esc(memo)}</span>`);
    return parts.join('');
  }
  // How far each stop is from the one before it, once that is known.
  function reach(view, day) {
    const row = glance().distance.of(view).days[day.index];
    return new Map((row?.legs || []).filter(leg => !leg.pending && leg.to.mark && leg.from.mark).map(leg => [leg.to.mark.id, { from: leg.from.mark.id, km: leg.walkKm + leg.rideKm + leg.flightKm }]));
  }
  // The day as a line of stops.
  function line(view, day, { w, pad = 16, edit = true, routeTo = true } = {}) {
    const list = rows(view, day), far = reach(view, day), at = list.findIndex(row => row.now), last = list.map(row => row.done).lastIndexOf(true), next = day.today && view.phase === 'during' ? list.find((row, i) => i > Math.max(at, last) && row.item) : null;
    const lines = list.map((row, i) => i && row.previous ? lineOf(row.legs) : i ? 'walk' : '');
    return list.map((row, i) => `${i && row.previous ? legRow(row, lines[i], { w, edit, km: far.get(row.id)?.from === row.previous.id ? far.get(row.id).km : 0, link: routeTo && row === next ? M.directions(row.item, state) : '' }) : i ? `<div class="row str" data-key="gap-${esc(row.id)}" style="height:20px"><span class="no" style="width:44px"></span><span class="no rel" style="width:32px;margin:0 10px">${seam('walk', 'top:0;bottom:0')}</span></div>` : ''}${stopRow(row, { w, pad, up: lines[i], dn: lines[i + 1], extra: extras(row, view, day), grip: edit && list.length > 1 })}`).join('');
  }
  // The name of the day gives way first when there is little room; with the
  // distance beside it the figures take a line of their own instead.
  function dayHead(day, { w = 358, view = null } = {}) {
    const gone = view && glance().distancePage.day(view, day.index), title = day.title === '빈 날' ? '' : day.title, date = big(shortDate(day), 22);
    const far = gone ? `<button type="button" class="btn g4" style="height:44px" ${act('distance', { date: day.date })} aria-label="이동 거리 ${glance().distancePage.digits(gone.km)}km 자세히">${ic('route', 19, 'mint')}${glance().distancePage.km(gone.km, 16)}</button>` : '';
    const figures = `${badge('pin', 'pink', String(day.places))}${badge('train', 'sky', hm(day.move))}${far}`, below = gone && w - 50 - S.advance(shortDate(day), 22) - S.advance(title, 18) < 176 + S.advance(glance().distancePage.digits(gone.km), 16);
    const head = `<h2 class="m0 row g8 grow" id="itinerarySelectedDayTitle" tabindex="-1">${seal(day, 32, 16)}${date}<span class="f18 w8 cut">${esc(title)}</span></h2>`;
    return below ? `<div class="row">${head}</div><div class="row g12" style="padding-left:40px;min-height:44px">${figures}</div>` : `<div class="row btw g8">${head}<div class="row g12 no">${figures}</div></div>`;
  }
  function facts(day) {
    const list = [day.weather ? [day.weather.icon, day.weather.fill || 'yellow', `${Math.round(day.weather.max)}°C`] : null, day.sun?.sunset ? ['sunset', 'orange', G.short(day.sun.sunset)] : null].filter(Boolean);
    return list.length ? `<div class="row g8 mt10">${list.map(([icon, fill, value]) => `<span class="row g4 f14 w7 num nw bg-wash" style="height:30px;border-radius:15px;padding:0 11px 0 8px">${ic(icon, 19, fill)}${value}</span>`).join('')}</div>` : '';
  }
  const add = (w, at, h = 60) => `<button type="button" class="btn g10" ${at} style="width:${w}px;height:${h}px;border-radius:16px;border:2px dashed ${C.ink}"><span class="row ctr bg-yellow b" style="width:30px;height:30px;border-radius:50%;box-shadow:0 2px 0 ${C.ink}">${ic('plus', 18)}</span><span class="f16 w8">일정 추가</span></button>`;

  // A plan card: picture on the color of its kind, then name and time.
  function card(w, o) {
    const h = o.h || (o.done ? 60 : 84), pic = o.done || h < 72 ? 66 : 84, pw = w < 250 ? 80 : PW, tone = o.done ? `${o.tone}L` : o.tone;
    const body = `<span class="no row ctr bg-${C[tone] ? tone : o.tone}" style="width:${pw}px;border-right:${bd}"><span style="${o.done ? 'opacity:.6' : ''}">${S.picture(o.art, pic)}</span></span><span class="grow col" style="justify-content:center;padding:0 0 0 12px;gap:3px"><span class="row g6"><span class="f${h < 72 ? 16 : 17} w8 lh22 cut">${esc(o.name)}</span>${o.now ? S.now : ''}</span><span class="row g8 ${o.done ? 'c-sub' : ''}">${o.time || ''}</span></span>`;
    return `<div class="row str b hid rel ${o.on ? 'bg-yellowL' : 'bg-white'}" ${o.data || ''} style="width:${w}px;height:${h}px;border-radius:16px;${o.on ? 'border-width:2.5px;' : ''}${hard};${o.st || ''}">${o.at ? `<button type="button" class="btn grow" style="align-items:stretch;justify-content:flex-start" ${o.at}>${body}</button>` : `<span class="grow row str">${body}</span>`}${o.r || ''}</div>`;
  }
  const cats = (on, z = 48) => `<div class="row btw" role="radiogroup" aria-label="분류">${CATS.map(([id, label, icon, tone]) => { const sel = id === on; return `<button type="button" class="btn col g4" role="radio" aria-checked="${sel}" tabindex="${sel ? 0 : -1}" ${act('theme', { value: id })} style="width:${z + 6}px;align-items:center"><span class="row ctr rel" style="width:${z}px;height:${z}px;border-radius:50%;background:${sel ? C[tone] : C[`${tone}L`]};${sel ? `border:2.5px solid ${C.ink};box-shadow:0 2.5px 0 ${C.ink}` : ''}">${ic(icon, 24, sel ? 'white' : null)}</span><span class="f13 lh18 ${sel ? 'w8' : 'w6 c-sub'}">${label}</span></button>`; }).join('')}</div>`;
  const LENGTHS = [[30, '30분'], [60, '1시간'], [90, '1시간 30분'], [120, '2시간']];
  const spans = on => `<div class="row g6 mt10" role="radiogroup" aria-label="머무는 시간">${LENGTHS.map(([minutes, label], k) => `<button type="button" role="radio" aria-checked="${minutes === on}" tabindex="${minutes === on || !LENGTHS.some(row => row[0] === on) && !k ? 0 : -1}" ${act('length', { value: minutes })} class="btn f14 w7 nw ${minutes === on ? 'bg-yellow b' : 'bg-wash'}" style="flex:${k === 2 ? '1.4' : '1'} 1 0;min-width:0;height:42px;border-radius:21px">${label}</button>`).join('')}</div>`;

  /* ---- Saved places: plans without a date. Hearts are one field a person. ---- */
  const likeKey = id => `like_${String(id || '').replace(/[^a-zA-Z0-9]/g, '_')}`;
  // Uses the same order and faces as the member list everywhere else.
  function people() {
    const T = window.TripLog.features.home.tripSummary, mine = T.mine(state);
    return T.people(state).map((member, index) => ({ key: likeKey(/@/.test(member.id || '') ? `n_${index}` : member.id || member.name), name: member.name, index, me: index === mine }));
  }
  const wishes = () => (state.itineraryItems || []).filter(item => !item.date).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const area = item => { const parts = String(item.location || '').split(/[,\s]+/).filter(Boolean); return String(item.location || '').trim() === String(item.place || '').trim() ? '' : parts.length > 3 ? parts.slice(0, 3).join(' ') : parts.join(' '); };
  function wish(w, item, o = {}) {
    const p = o.p || 98, z = o.z || 112, look = G.look(item, state), who = people(), liked = who.filter(row => item[row.key] === true), mine = who.find(row => row.me), on = Boolean(mine && item[mine.key] === true), name = G.place(item);
    return `<article class="rel b bg-white" data-key="wish-${esc(item.id)}" style="width:${w}px;border-radius:18px;${hard}"><button type="button" class="btn w100 bg-${look.tone}" ${act('wish-edit', { id: item.id })} aria-label="${esc(name)} 편집" style="height:${p}px;border-radius:16px 16px 0 0;border-bottom:${bd};padding-left:${o.big ? 26 : 8}px;justify-content:flex-start">${S.picture(look.art, z)}</button>${o.edit === false ? '' : `<button type="button" class="btn abs bg-white b" aria-pressed="${on}" aria-label="${esc(name)} 좋아요" ${act('like', { id: item.id })} style="right:7px;top:7px;width:44px;height:44px;border-radius:50%">${ic('heart', 21, on ? 'pink' : null)}</button>`}<div style="padding:9px 11px 11px"><div class="f16 w8 cut lh22">${esc(name)}</div><div class="row g4 f13 c-sub lh18" style="min-height:18px">${area(item) ? `${ic('pin', 15, 'pink')}<span class="cut">${esc(area(item))}</span>` : ''}</div><div class="row btw mt6" style="min-height:44px"><span class="row" aria-label="좋아요 ${liked.length}명">${liked.slice(0, 4).map((row, i) => `<span style="${i ? 'margin-left:-9px;' : ''}border:2px solid #fff;border-radius:50%" title="${esc(row.name)}">${S.face(row.index, 27)}</span>`).join('')}</span>${o.edit === false ? '' : `<button type="button" class="btn no bg-yellow b" ${act('wish-plan', { id: item.id })} style="width:44px;height:44px;border-radius:50%;box-shadow:0 2.5px 0 ${C.ink}" aria-label="${esc(name)} 일정에 넣기">${ic('plus', 22)}</button>`}</div></div></article>`;
  }
  window.TripLog.register('features.itinerary.parts', { PW, CATS, LENGTHS, themeNames, hm, describe, color, seal, spoken, shortDate, leaf, days, badge, span, times, rows, legLook, legs, legTotal, lineOf, seam, pill, extras, stopRow, legRow, line, dayHead, facts, add, card, cats, spans, likeKey, people, wishes, area, wish, isTaxi });
})();
