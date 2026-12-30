(() => {
  'use strict';
  // Distances on screen: the line under the route map, and the page behind it
  // for the whole trip and for one day.
  const S = window.TripLog.ui.sketch, { C, ic, esc, B, ib, big } = S;
  const glance = window.TripLog.features.glance, { model: G, board: { badge, COLORS } } = glance, D = glance.distance;
  const hm = value => `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
  const digits = value => value >= 1000 ? Math.round(value).toLocaleString('ko-KR') : value.toFixed(1);
  const km = (value, z = 17, cls = '') => `<span class="disp num nw ${cls}" style="font-size:${z}px;line-height:${Math.round(z * 1.3)}px">${digits(value)}<span style="font-size:${Math.max(12, Math.round(z * .68))}px;margin-left:1px">km</span></span>`;
  const gl = (name, data = {}) => `data-gl="${name}"${Object.entries(data).map(([key, value]) => ` data-${key}="${esc(value)}"`).join('')}`;
  const color = index => COLORS[index % COLORS.length], short = day => `${day.month}.${day.day}`;
  const known = day => !day.pending && day.km > 0;
  const page_ = html => S.inline(html);

  /* ---- Pieces ---- */
  function split(w, a, b, h = 16) {
    if (!(a + b)) return `<span class="b bx bg-white" style="display:block;width:${w}px;height:${h}px;border-radius:${h / 2}px"></span>`;
    const x = !b ? w : !a ? 0 : Math.min(w - 10, Math.max(10, w * a / (a + b)));
    return `<span class="row hid b bx" style="width:${w}px;height:${h}px;border-radius:${h / 2}px">${x ? `<span class="no h100 bg-mint bx" style="width:${x.toFixed(1)}px;${b ? `border-right:1.5px solid ${C.ink}` : ''}"></span>` : ''}${b ? '<span class="grow h100 bg-sky"></span>' : ''}</span>`;
  }
  function hero(w, sum, label) {
    const n = w < 330, card = (icon, fill, name, value, minutes, tone) => `<div class="grow row bx bg-${tone}" style="height:64px;border-radius:14px;padding:0 ${n ? 9 : 12}px;gap:${n ? 5 : 9}px">${ic(icon, n ? 20 : 25, fill)}<span class="grow"><span class="f14 w7 nw" style="display:block;line-height:19px">${name}</span>${minutes ? `<span class="f13 w6 c-sub num nw" style="display:block;line-height:17px">${hm(minutes)}</span>` : ''}</span>${km(value, value >= 100 && n ? 15 : n ? 17 : 20)}</div>`;
    return `<div class="row btw" style="align-items:flex-end"><div><div class="f14 w7 c-sub">${label}</div>${km(sum.km, 46)}</div><span class="no" style="margin-bottom:4px">${S.picture('train', n ? 92 : 112)}</span></div><div class="mt10">${split(w, sum.walkKm, sum.rideKm, 18)}</div><div class="row g8 mt10">${card('walk', '', '도보', sum.walkKm, sum.walkMin, 'mintL')}${card('train', 'white', '교통', sum.rideKm, sum.rideMin, 'skyL')}</div>`;
  }
  const box = (html, style = '') => `<div class="b bg-white bx hard" style="border-radius:16px;padding:0 12px;${style}">${html}</div>`;
  function dayRow(w, day, most, first) {
    const room = w - 40 - 78 - 26 - 24;
    return `<button type="button" class="btn w100 g10" ${gl('dist', { date: day.day.date })} style="height:56px;text-align:left;${first ? '' : `border-top:1.5px dashed ${C.edge}`}" aria-label="${short(day.day)} ${day.day.weekday}요일 ${digits(day.km)}km"><span class="no">${badge(day.day, 32, 16)}</span><span class="grow">${day.km ? split(Math.round(Math.max(20, room * day.km / most)), day.walkKm, day.rideKm, 14) : ''}</span><span class="tr no" style="width:78px">${km(day.km, 18)}</span>${ic('right', 14, '', C.sub)}</button>`;
  }
  // Flown kilometres have their own sky and stay out of the sum on the ground.
  const cloud = (x, y, k) => `<path transform="translate(${x} ${y}) scale(${k})" d="M6 20a7 7 0 0 1 1-13.900A10 10 0 0 1 26 5a7.500 7.500 0 0 1 3 15z" fill="#fff"/>`;
  function flight(w, row) {
    const a = 62, b = w - 62, m = w / 2, port = (x, { code, name }) => `<span class="abs col" style="left:${x - 52}px;top:58px;width:104px;align-items:center">${code ? big(code, 19) : ''}<span class="f13 w7 lh18 cut" style="max-width:100%">${esc(name)}</span></span>`;
    return `<div class="rel hid b bx mt16 hard" style="width:${w}px;height:116px;border-radius:16px;background:#BFE6FA" role="group" aria-label="비행 ${digits(row.km)}km, ${esc(row.from.name)}와 ${esc(row.to.name)} 사이"><svg class="tk-svg abs t0 l0" width="${w}" height="116" viewBox="0 0 ${w} 116" aria-hidden="true">${cloud(8, 10, .8)}${cloud(w - 46, 6, .95)}${cloud(m - 58, 92, 1.1)}${cloud(m + 24, 98, .85)}<path d="M${a} 48Q${m} 4 ${b} 48" fill="none" stroke="${C.ink}" stroke-width="2" stroke-dasharray="1 6" stroke-linecap="round"/><circle cx="${a}" cy="48" r="5" fill="#fff" stroke="${C.ink}" stroke-width="2"/><circle cx="${b}" cy="48" r="5" fill="${C.yellow}" stroke="${C.ink}" stroke-width="2"/></svg><span class="abs row ctr bg-white b bx" style="left:${m - 19}px;top:7px;width:38px;height:38px;border-radius:50%;box-shadow:0 2.5px 0 ${C.ink}">${ic('plane', 23, 'yellow')}</span>${port(a, row.from)}${port(b, row.to)}<span class="abs row ctr" style="left:${m - 60}px;top:56px;width:120px">${km(row.km, w < 330 ? 20 : 25)}</span></div>`;
  }
  const source = '<p class="m0 mt14 f12 lh18 c-sub tc"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:none">© OpenStreetMap</a> · <a href="https://transitous.org/sources/" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:none">Transitous</a></p>';
  // Places left out because nobody knows where they are.
  function lost(rows, edit) {
    if (!rows.length) return '';
    const line = (row, i) => { const id = row.item?.id, art = row.stay ? 'hotel' : G.look(row.item, state).art; return `<div class="row g12" style="min-height:60px;${i ? `border-top:1.5px dashed ${C.edge}` : ''}">${S.picture(art, 66)}<span class="grow f16 w8 lh20 keep" style="padding:6px 0;overflow-wrap:anywhere">${esc(row.name)}</span>${edit && id ? `<button type="button" class="btn no g4 b bg-yellow f14 w8 nw" ${gl('dist-pin', { id })} style="height:44px;border-radius:13px;padding:0 13px 0 10px;box-shadow:0 2.5px 0 ${C.ink}">${ic('pin', 18, 'white')}핀 등록</button>` : ''}</div>`; };
    return `<div class="b bx bg-orangeL mt20" style="border-radius:16px;padding:12px 14px 8px"><h2 class="m0 row g8 f16 w8 lh24">${ic('alert', 21, 'orange')}위치를 몰라 뺀 곳${S.count(rows.length)}</h2>${rows.map(line).join('')}</div>`;
  }
  const guess = value => value < .05 ? '' : `<div class="row g10 bx bg-wash mt12" style="min-height:52px;border-radius:14px;padding:8px 14px">${ic('car', 22, 'pink')}<span class="grow f15 w7 lh20">도로로 추정 <span class="f13 w6 c-sub">노선 정보 없음</span></span>${km(value, 18)}</div>`;
  const once = rows => rows.filter((row, i) => rows.findIndex(other => (other.item?.id || other.name) === (row.item?.id || row.name)) === i);
  function whole(w, sum, edit) {
    const first = sum.days[0].day, last = sum.days.at(-1).day, most = Math.max(.1, ...sum.days.map(day => day.km));
    return `${hero(w, sum, sum.days.length > 1 ? `${short(first)} – ${short(last)}` : short(first))}${lost(once(sum.missing), edit)}${guess(sum.guessKm)}<div class="mt20">${box(sum.days.map((day, i) => dayRow(w - 27, day, most, !i)).join(''))}</div>${sum.flights.map(row => flight(w, row)).join('')}${source}`;
  }
  /* The day in order: its places, how each was reached, and how far that was. */
  const PLAIN = { walk: ['walk', '', '도보'], transit: ['train', 'sky', '대중교통'], car: ['car', 'pink', '차'], flight: ['plane', 'sky', '비행기'] };
  function chain(day, edit) {
    const tone = color(day.index), P = window.TripLog.features.itinerary.parts;
    const stop = row => `<div class="row g12" style="min-height:48px"><span class="row ctr no" style="width:32px">${row.mark ? `<span class="row ctr disp bx bg-white" style="width:28px;height:28px;border-radius:50%;border:3px solid ${tone};font-size:15px;line-height:1">${row.mark.no}</span>` : `<span class="row ctr bg-lilac b bx" style="width:28px;height:28px;border-radius:50%">${ic('bed', 17, 'white')}</span>`}</span><span class="grow f16 w8 cut">${esc(row.name)}</span><span class="no">${S.picture(row.mark?.art || 'hotel', 70)}</span></div>`;
    const chip = (icon, fill, label) => `<span class="row g4 bg-wash" style="min-height:28px;border-radius:14px;padding:2px 10px 2px 7px;max-width:100%">${ic(icon, 17, fill)}<span class="cut">${esc(label)}</span></span>`;
    const way = leg => { const item = leg.to.mark?.item, own = item ? P.legs(item).filter(row => row.kind !== 'none') : []; return own.length ? own.map(row => chip(row.icon, row.fill, `${row.label}${row.duration ? ` ${row.duration < 100 ? `${row.duration}분` : S.minutesText(row.duration)}` : ''}`)).join('') : chip(...PLAIN[leg.mode]); };
    const between = leg => `<div class="row g12"><span class="no row ctr" style="width:32px;align-self:stretch;min-height:38px"><span class="h100" style="border-left:4px dotted ${tone}"></span></span><span class="row g6 f14 w7 num grow wrap" style="padding:4px 0">${way(leg)}</span>${leg.pending ? '' : km(leg.mode === 'flight' ? leg.flightKm : leg.walkKm + leg.rideKm, 17)}</div>`;
    const legs = new Map(day.legs.map(leg => [leg.to, leg]));
    return `${day.stops.length ? `<div class="mt20">${box(day.stops.map((row, i) => `${i ? legs.has(row) ? between(legs.get(row)) : '<div style="height:10px"></div>' : ''}${stop(row)}`).join(''), 'padding:8px 12px')}</div>` : ''}`;
  }
  const one = (w, day, sum, edit) => `${hero(w, day, `${short(day.day)} ${day.day.weekday}`)}${lost(once(sum.missing.filter(row => row.date === day.day.date)), edit)}${guess(day.guessKm)}${chain(day, edit)}${source}`;

  /* ---- States ---- */
  const middle = (art, title, note, action) => `<div class="col tc" style="align-items:center;padding:44px 12px 0">${S.picture(art, 208)}<h2 class="m0 mt20 f22 w8 lh30 keep" ${note ? '' : 'role="status"'}>${title}</h2>${note ? `<p class="m0 mt8 f15 lh22 c-sub keep">${note}</p>` : ''}<div class="w100 mt24">${action}</div></div>`;
  function waiting(sum) {
    const done = sum.count - sum.pending, part = sum.count ? done / sum.count : 0, few = sum.days.length <= 7;
    const marks = sum.days.map(day => { const ready = !day.pending; return `<span class="col g6 no" style="align-items:center">${badge(day.day, 40, 18, ready ? {} : { color: C.gray, ink: C.sub })}<span class="row ctr" style="height:22px">${ready ? ic('check', 18, '', C.green) : ''}</span></span>`; }).join('');
    return middle('train', '경로를 찾고 있어요', '', `<div class="hid b bx" style="height:18px;border-radius:9px" role="progressbar" aria-label="경로 찾기" aria-valuemin="0" aria-valuemax="${sum.count}" aria-valuenow="${done}"><span class="h100 bg-yellow bx" style="display:block;width:${Math.max(6, Math.round(part * 100))}%;border-right:1.5px solid ${C.ink}"></span></div>${few ? `<div class="row ${sum.days.length > 2 ? 'btw' : 'ctr g20'} mt16">${marks}</div>` : ''}<div class="mt20">${B('그만두기', { k: 'w', cls: 'w100', at: gl('dist-stop') })}</div>`);
  }
  function body(w, view, sum, date, edit) {
    const status = D.status(sum);
    if (status === 'start') return middle('train', '얼마나 이동하는지 볼까요?', '숙소를 포함한 장소 위치를 공개 경로 서비스에 보내 계산해요. 여행 이름과 메모는 보내지 않아요.', B('거리 계산', { icon: 'route', ifill: 'white', cls: 'w100', at: gl('dist-start') }));
    if (status === 'error') return middle('transport', '거리를 계산하지 못했어요', '일정은 그대로예요. 잠시 뒤 다시 시도해 주세요.', B('다시 계산', { icon: 'refresh', cls: 'w100', at: gl('dist-start') }));
    if (status === 'loading') return waiting(sum);
    const day = sum.days.find(row => row.day.date === date);
    return day ? one(w, day, sum, edit) : whole(w, sum, edit);
  }

  /* ---- Pages ---- */
  function tabs(sum, date, narrow) {
    const many = sum.days.length > 6, tab = (value, label, dot, name) => { const on = value === date; return `<button type="button" class="btn ${many ? 'no' : 'grow'} r12 f15 w7 nw ${on ? 'b bg-yellow' : 'bg-wash'}" role="tab" aria-selected="${on}" tabindex="${on ? 0 : -1}" aria-label="${name}" ${gl('dist', { date: value })} style="height:44px;${many ? 'padding:0 13px' : ''}">${dot && !narrow ? `<span class="no" style="width:9px;height:9px;border-radius:50%;background:${dot};margin-right:5px"></span>` : ''}${label}</button>`; };
    return `<div class="row g6 px${narrow ? 12 : 16} py12${many ? ' gl-swipe-x' : ''}" role="tablist" aria-label="이동 거리 날짜">${tab('all', '전체', '', '전체 이동 거리')}${sum.days.map(({ day, index }) => tab(day.date, many ? `${day.weekday} ${day.day}` : day.weekday, color(index), `${day.month}월 ${day.day}일 ${day.weekday}요일`)).join('')}</div>`;
  }
  // A page of its own on phones and tablets.
  function page(view, layout, ui) {
    const sum = D.of(view), narrow = layout.width < 360, pad = narrow ? 12 : 16, w = Math.min(layout.width, 560) - 2 * pad, ready = D.status(sum) === 'ready';
    return page_(`<div class="gl-dist"><header class="row g4" style="min-height:52px;padding:4px 16px 4px 6px">${ib('left', '뒤로', { at: gl('dist-back') })}<h1 class="m0 disp f22 lh30" tabindex="-1">이동 거리</h1></header>${ready ? tabs(sum, ui.dist, narrow) : ''}<section style="width:${w}px;margin:0 auto;padding:8px 0 28px">${body(w, view, sum, ui.dist, glance.workspace.canEdit())}</section></div>`);
  }
  // Beside the map on a desk.
  function aside(view, layout, ui) {
    const sum = D.of(view);
    return page_(`<div class="row g4 mb8" style="margin-left:-12px">${ib('left', ui.dist === 'all' ? '동선으로' : '이동 거리로', { at: gl('dist-back') })}<h2 class="m0 f20 w8" tabindex="-1">이동 거리</h2></div>${body(layout.usable, view, sum, ui.dist, glance.workspace.canEdit())}`);
  }
  // The line under the route map.
  function total(view, w, route) {
    const sum = D.of(view, route), status = D.status(sum); if (!sum.count && !sum.missing.length) return '';
    const ready = status === 'ready' && sum.count, narrow = w < 330;
    const inner = ready ? `<span class="grow">${km(sum.km, narrow ? 21 : 24)}</span><span class="row g4 no">${ic('walk', 18)}${km(sum.walkKm, 15)}</span><span class="row g4 no">${ic('train', 18, 'sky')}${km(sum.rideKm, 15)}</span>` : `<span class="grow f17 w8">이동 거리</span>${status === 'loading' ? `<span class="f14 w7 c-sub num">찾는 중 ${sum.count - sum.pending}/${sum.count}</span>` : ''}`;
    return page_(`<button type="button" class="btn w100 b bx bg-mintL hard" ${gl('dist', { date: 'all' })} style="height:58px;border-radius:16px;padding:0 12px 0 14px;gap:${narrow ? 7 : 10}px;text-align:left" aria-label="${ready ? `전체 이동 거리 ${digits(sum.km)}km 자세히` : '이동 거리 보기'}">${ic('route', narrow ? 21 : 24, 'mint')}${inner}${ic('right', 15, '', C.sub)}</button>`);
  }
  // What a day card, a day title and the line between two stops may add.
  const mini = value => `<span class="row g4" style="margin-left:auto;margin-right:12px">${ic('route', 19, 'mint')}${km(value, 18)}</span>`;
  const day = (view, index, route) => { const row = D.of(view, route).days[index]; return row && known(row) ? row : null; };

  window.TripLog.register('features.glance.distancePage', { page, aside, total, mini, day, known, km, digits });
})();
