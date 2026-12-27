(() => {
  'use strict';
  // The pictures that leave the app: a sheet for paper, a lock screen for each
  // day and a poster. Previews, files and print all use the same markup.
  const K = window.TripLog.ui.kit, { C, ic } = K, { text } = window.TripLog.ui.markup;
  const glance = window.TripLog.features.glance, { model: G, timetable: T, board: { badge, draw, LAND, COLORS } } = glance;
  const S = () => window.TripLog.features.home.tripSummary, W = 440, H = 622, bd = `1.5px solid ${C.ink}`;
  const n1 = value => Math.round(value * 10) / 10, dayText = day => `${day.month}.${day.day}`;
  const range = view => !view.days.length ? '' : view.days.length === 1 ? dayText(view.days[0]) : `${dayText(view.days[0])} – ${dayText(view.days.at(-1))}`;
  const nights = view => Math.max(0, view.days.length - 1), people = () => S().people(state).length;
  const art = (w, tall) => { const scene = S().scene(state), src = tall ? scene.mobileSrc || scene.src : scene.src, h = Math.round(w * (tall ? 1.25 : .6)); return `<img src="${text(src)}" data-trip-scene data-scene-fallback="${text(scene.fallbackSrc || '')}" data-scene-universal="${text(scene.universalSrc || '')}" alt="" width="${w}" height="${h}" style="object-fit:contain">`; };
  const scaled = (sheet, w, h) => { const k = w / sheet.W; return `<div class="hid" style="width:${w}px;height:${h || Math.round(sheet.H * k)}px"><div style="width:${sheet.W}px;transform:scale(${k.toFixed(4)});transform-origin:0 0;text-align:left">${sheet.html}</div></div>`; };
  const chunk = (rows, size) => Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, (i + 1) * size));
  const wave = T.wave;

  /* ---- Trip sheet, one or more A4 pages ---- */
  function head(view, drawn, page, pages) {
    const name = S().name(state), size = [...name].length > 22 ? 19 : [...name].length > 16 ? 23 : 27, more = pages > 1 ? `<span class="disp">${page}/${pages}</span>` : '';
    return drawn ? `<div class="rel hid" style="height:132px;background:#BFE6FA;border-bottom:${bd}"><svg class="tk-svg abs t0 l0" width="${W}" height="132" viewBox="0 0 ${W} 132" aria-hidden="true"><circle cx="${W - 214}" cy="34" r="15" fill="${C.yellow}" stroke="${C.ink}" stroke-width="1.6"/></svg><span class="abs" style="right:-18px;bottom:-16px">${art(250)}</span><div class="abs" style="left:20px;top:17px;width:192px;text-wrap:balance"><div class="disp gl-name" style="-webkit-line-clamp:2;font-size:${size}px;line-height:${Math.round(size * 1.19)}px">${text(name)}</div><div class="row g10 mt8 f14 w7 num nw"><span class="row g4">${ic('cal', 17, 'white')}${range(view)}</span><span class="row g4">${ic('user', 17, 'pink')}${people()}</span>${more}</div></div></div>`
      : `<div class="row btw g10" style="height:78px;padding:0 20px;border-bottom:2px solid ${C.ink}"><div class="grow"><div class="disp cut" style="font-size:23px;line-height:28px">${text(name)}</div><div class="f14 w7 num">${range(view)} ${more}</div></div>${K.wordmark(66)}</div>`;
  }
  const foot = (view, want) => `<div class="row btw g8 bg-white" style="height:54px;padding:0 20px;border-top:${bd}"><span class="row g6 f13 w7 grow hid">${want.stay && view.stays.length ? `${ic('bed', 20, 'lilac')}<span class="cut">${view.stays.map(row => `${text(row.title)} <span class="num">${row.nights}박</span>`).join(' · ')}</span>` : ''}</span>${want.plain ? '' : K.wordmark(58)}</div>`;
  const sheet = (view, want, drawn, page, pages, body) => ({ W, H, html: `<div class="bg-white" style="width:${W}px;height:${H}px">${head(view, drawn, page, pages)}${body}${foot(view, { ...want, plain: !drawn })}</div>` });
  const BODY = H - 132 - 54;

  // Five places in a line. A longer day takes a second line, and so on.
  function picture(view, want) {
    const units = view.days.flatMap(day => { const marks = G.marks(day), count = Math.max(1, Math.ceil(marks.length / 5)); let at = 0; return Array.from({ length: count }, (_, row) => { const size = Math.ceil((marks.length - at) / (count - row)); return { day, first: !row, cells: marks.slice(at, at += size) }; }); });
    const per = units.length <= 5 ? Math.max(3, units.length) : 6, pages = chunk(units, per);
    return pages.map((rows, page) => { const rh = BODY / Math.max(rows.length, page || pages.length > 1 ? per : rows.length, 3), z = rh < 80 ? 36 : 42; return (count => sheet(view, want, true, page + 1, count, `<div style="height:${BODY}px;background:${LAND[rows.at(-1).day.index % 5]}">${rows.map(({ day, first, cells }, i) => `<div class="row" style="height:${n1(rh)}px;background:${LAND[day.index % 5]};${i && first ? `border-top:${bd}` : ''}"><div class="no col hid" style="width:92px;padding:0 4px;align-items:center;gap:2px">${first || !i ? `<span class="row g5">${badge(day, 28, 14)}<span class="disp" style="font-size:18px;line-height:22px">${dayText(day)}</span></span><span class="f13 w7 cut" style="max-width:100%">${text(day.title)}</span>` : ''}</div><div class="row grow top">${cells.map((cell, k) => `<span class="col rel no" style="width:68px;align-items:center">${k ? `<span class="abs" style="right:50%;top:${z / 2 - 2}px;width:68px;border-top:3.5px solid ${COLORS[day.index % 5]}"></span>` : ''}<span class="row ctr bg-white rel b hid" style="width:${z}px;height:${z}px;border-radius:13px;z-index:1">${T.picture(cell.art, z - 4)}</span><span class="cut w7 tc" style="max-width:66px;font-size:12px;line-height:15px;margin-top:3px;letter-spacing:-.4px">${text(G.brief(cell.name))}</span><span class="num" style="font-size:12px;line-height:14px">${G.short(cell.time)}</span></span>`).join('')}</div></div>`).join('')}</div>`))(pages.length); });
  }
  // Part of a trip as its own timetable.
  function slice(view, from, count) {
    const days = view.days.slice(from, from + count).map((day, index) => ({ ...day, index, free: null })), end = days.length - 1;
    return { ...view, days, dates: days.map(day => day.date), stays: G.lanes(view.stays.filter(row => row.from < from + count && Math.max(row.last, row.to) >= from).map(row => ({ ...row, from: Math.max(0, row.from - from), to: Math.min(end, row.to - from), last: Math.min(end, row.last - from), before: row.before || row.from < from, after: row.after || row.to > from + end, start: Math.max(0, row.from - from), end: Math.max(.5, Math.min(end + 1, row.to - from)) }))) };
  }
  function timetable(view, want) {
    const per = view.days.length <= 5 ? 5 : view.days.length <= 7 ? 7 : Math.ceil(view.days.length / Math.ceil(view.days.length / 6)), count = Math.ceil(view.days.length / per);
    return Array.from({ length: count }, (_, page) => {
      const part = slice(view, page * per, per), columns = count > 1 ? per : part.days.length, inner = columns * 100 + 32 < 335 ? 335 : columns * 100 + 32, cols = part.days.map(() => (inner - 32) / columns), room = (BODY - 10) / (428 / (inner + 3));
      const options = { width: inner + 3, plain: true, full: true, inert: true, size: { f: 13.5, gut: 32, gap: 4, hh: 48, cols, ph: 32 } }, first = T.table(part, options), ph = Math.max(14, 32 + (room - first.H) / (part.h1 - part.h0)), done = T.table(part, { ...options, size: { ...options.size, ph } });
      return sheet(view, want, true, page + 1, count, `<div class="hid" style="padding:5px 6px 0;height:${BODY}px">${scaled(done, 428, BODY - 6)}</div>`);
    });
  }
  // Words only: every stop, with the chosen details under it.
  function detail(item, booking, want) { const rows = []; if (want.address && item?.location && item.location !== item.place) rows.push(item.location); if (want.code && booking?.reference) rows.push(`예약 ${booking.reference}`); return rows; }
  const wide = value => [...String(value)].reduce((sum, char) => sum + (/[\u1100-\uffdc]/.test(char) ? 1 : .56), 0);
  function words(view, want, { rowsOf = day => G.marks(day), title = '' } = {}) {
    const room = H - 78 - 54 - 20, columns = [[]], used = [0];
    const put = (html, h, keep = 0) => { if (used.at(-1) + h + keep > room && columns.at(-1).length) { columns.push([]); used.push(0); } columns.at(-1).push(html); used[used.length - 1] += h; };
    view.days.forEach(day => {
      const rows = rowsOf(day); if (title && !rows.length) return;
      const headline = more => `<div class="row g6" style="height:28px;border-bottom:1.5px solid ${C.ink}"><span class="disp no" style="font-size:18px;line-height:24px">${dayText(day)}</span><span class="f14 w8 no">${day.weekday}</span><span class="f13 c-sub cut">${more ? '이어서' : text(day.title)}</span></div>`;
      put(headline(), 28, 30);
      rows.forEach(row => { const notes = detail(row.item, row.booking, want).map(note => ({ note, lines: Math.min(3, Math.ceil(wide(note) * 12 / 134)) })), lines = Math.min(2, Math.ceil(wide(row.name) * 15 / 136)), h = 9 + lines * 20 + notes.reduce((sum, note) => sum + note.lines * 16, 0), before = columns.length; if (used.at(-1) + h > room) { columns.push([headline(true)]); used.push(28); } put(`<div class="row g8 top" style="height:${h}px;padding-top:4px"><span class="num f14 w8 no" style="width:42px;line-height:20px">${G.short(row.time) || '–'}</span><span class="grow"><span class="f15 gl-name" style="-webkit-line-clamp:${lines};line-height:20px;letter-spacing:-.2px">${text(row.name)}</span>${notes.map(({ note, lines: n }) => `<span class="f12 c-sub gl-name" style="-webkit-line-clamp:${n};line-height:16px;letter-spacing:-.2px">${text(note)}</span>`).join('')}</span></div>`, h); return before; });
      if (!rows.length) put('<div class="f14 c-sub" style="height:29px;line-height:29px">빈 날</div>', 29);
      if (used.at(-1) + 42 < room) put('<div style="height:12px"></div>', 12); else { columns.push([]); used.push(0); }
    });
    // Short plans are shared out over both columns instead of leaving one empty.
    const pages = chunk(columns.filter(column => column.length), 2);
    return pages.map(columns_ => ({ columns: columns_, want })).map((page, i) => sheet(view, want, false, i + 1, pages.length, `<div class="row top" style="padding:12px 20px 0;gap:24px;height:${H - 78 - 54}px">${page.columns.map(column => `<div class="no hid" style="width:188px">${column.join('')}</div>`).join('')}</div>`));
  }
  function sheets(view, kind, want) {
    if (kind === 'text') return words(view, want);
    const main = kind === 'time' ? timetable(view, want) : picture(view, want);
    // Addresses and booking numbers do not fit in a picture; they follow it.
    const noted = view.days.some(day => G.marks(day).some(row => detail(row.item, row.booking, want).length));
    return noted ? [...main, ...words(view, want, { title: '자세히', rowsOf: day => G.marks(day).filter(row => detail(row.item, row.booking, want).length) })] : main;
  }

  /* ---- Lock screen: the clock's place on top, the day, the city below ---- */
  const stars = rows => rows.map(([x, y, r]) => `<path d="M${n1(x)} ${n1(y - r)}Q${n1(x)} ${n1(y)} ${n1(x + r)} ${n1(y)}Q${n1(x)} ${n1(y)} ${n1(x)} ${n1(y + r)}Q${n1(x)} ${n1(y)} ${n1(x - r)} ${n1(y)}Q${n1(x)} ${n1(y)} ${n1(x)} ${n1(y - r)}z" fill="${C.yellow}"/>`).join('');
  const puff = (x, y, k) => `<path transform="translate(${x} ${y}) scale(${k})" d="M10 26a9 9 0 0 1 0-18 14 14 0 0 1 26-3 11 11 0 0 1 10 21z" fill="#fff" stroke="${C.ink}" stroke-width="${n1(1.5 / k)}"/>`;
  const WALL = {
    day: { bg: '#BFE6FA', ink: C.ink, draw: (w, h) => `${puff(14, 158, .95)}${puff(w - 62, 128, .8)}<path d="${wave(h - 190, w, 8, 3, h)}" fill="#DDF3FD"/>` },
    dusk: { bg: '#FFE9A8', ink: C.ink, draw: (w, h) => `<path d="${wave(h * .3, w, 7, 3, h)}" fill="#FFD0B0"/><path d="${wave(h * .55, w, 7, 3, h)}" fill="#F7B8CF"/><path d="${wave(h * .75, w, 7, 3, h)}" fill="#CDBBF4"/><circle cx="${w * .2}" cy="${h - 146}" r="27" fill="${C.yellow}" stroke="${C.ink}" stroke-width="1.6"/>` },
    night: { bg: '#26335F', ink: '#fff', draw: (w, h) => `<path d="${wave(h * .5, w, 7, 3, h)}" fill="#35457C"/><path d="${wave(h * .74, w, 7, 3, h)}" fill="#4A5A99"/>${stars([[30, 150, 6], [w - 34, 132, 7], [w - 66, 172, 4], [62, 128, 4], [w * .36, h - 172, 5], [w * .08, h - 118, 5]])}<path transform="translate(${w * .13} ${h - 178}) scale(2)" d="M20 15A10 10 0 1 1 11 2a8 8 0 0 0 9 13z" fill="${C.yellow}" stroke="${C.ink}" stroke-width=".9"/>` },
  };
  // The saved picture leaves the clock out: the phone writes its own there.
  function lock(view, date, theme, { clock = '', phone = false } = {}) {
    const w = 300, h = 640, wall = WALL[theme] || WALL.dusk, day = view.days.find(row => row.date === date) || view.days[0], marks = G.marks(day), shown = marks.length > 6 ? marks.slice(0, 5) : marks, rh = 42;
    return { W: w, H: h, html: `<div class="rel hid" style="width:${w}px;height:${h}px;background:${wall.bg}"><svg class="tk-svg abs t0 l0" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${wall.draw(w, h)}</svg><span class="abs" style="left:-24px;bottom:-22px">${art(348)}</span>${clock ? `<div class="abs l0 w100 tc" style="top:46px;color:${wall.ink}"><div class="f15 w7">${day.month}월 ${day.day}일 ${day.weekday}요일</div><div class="disp" style="font-size:72px;line-height:74px">${clock}</div></div>` : ''}
      <div class="abs bg-white b" style="left:18px;width:${w - 36}px;top:186px;border-radius:20px;box-shadow:0 4px 0 ${C.ink};padding:0 14px 5px"><div class="row g8" style="height:46px">${badge(day, 28, 14)}<span class="disp" style="font-size:20px;line-height:24px">${dayText(day)}</span><span class="f15 w8 grow cut">${text(day.title)}</span>${day.weather ? `${ic(day.weather.icon, 20, day.weather.fill)}<span class="disp" style="font-size:16px">${day.weather.max}°</span>` : ''}</div>${shown.map(cell => `<div class="row g10" style="height:${rh}px;border-top:1.5px dashed ${C.edge}"><span class="disp no" style="width:47px;font-size:17px">${G.short(cell.time) || '–'}</span><span class="no">${T.picture(cell.art, 50)}</span><span class="f15 w8 cut grow">${text(cell.name)}</span>${cell.booking ? ic('ticket', 19, 'yellow') : ''}</div>`).join('')}${marks.length > shown.length ? `<div class="disp tc" style="line-height:${rh}px;font-size:18px;border-top:1.5px dashed ${C.edge}">+${marks.length - shown.length}</div>` : ''}${marks.length ? '' : `<div class="f15 c-sub" style="line-height:${rh}px;border-top:1.5px dashed ${C.edge}">빈 날</div>`}</div>
      ${phone ? `<span class="abs" style="left:50%;top:13px;width:86px;height:24px;margin-left:-43px;border-radius:12px;background:${C.ink}"></span>${[['bulb', 'left:24px'], ['camera', 'right:24px']].map(([icon, side]) => `<span class="abs row ctr bg-white b" style="${side};bottom:26px;width:46px;height:46px;border-radius:50%">${ic(icon, 23, 'yellow')}</span>`).join('')}<span class="abs" style="left:50%;bottom:8px;width:104px;height:5px;margin-left:-52px;border-radius:3px;background:${C.ink}"></span>` : ''}</div>` };
  }
  const frame = (inner, w, h, small = false) => `<div class="rel no" style="width:${w + 16}px;height:${h + 16}px"><span class="abs" style="left:-3px;top:${Math.round(h * .2)}px;width:5px;height:${Math.round(h * .08)}px;border-radius:3px;background:${C.ink}"></span><span class="abs" style="right:-3px;top:${Math.round(h * .24)}px;width:5px;height:${Math.round(h * .11)}px;border-radius:3px;background:${C.ink}"></span><div class="hid" style="width:${w + 16}px;height:${h + 16}px;border-radius:${small ? 30 : 46}px;background:${C.ink};padding:8px;box-shadow:0 5px 0 rgba(23,32,58,.35)"><div class="hid" style="width:${w}px;height:${h}px;border-radius:${small ? 23 : 38}px">${inner}</div></div></div>`;

  /* ---- Poster ---- */
  const rays = (w, h, cx, cy, opacity) => `<svg class="tk-svg abs t0 l0" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6 + .1, b = a + .24, r = 900; return `<path d="M${cx} ${cy}L${Math.round(cx + r * Math.cos(a))} ${Math.round(cy + r * Math.sin(a))}L${Math.round(cx + r * Math.cos(b))} ${Math.round(cy + r * Math.sin(b))}z" fill="#fff" opacity="${opacity}"/>`; }).join('')}</svg>`;
  const fitSize = (value, room, most) => Math.max(20, Math.min(most, Math.floor(room / Math.max(1, wide(value) * (/[\u1100-\uffdc]/.test(value) ? .95 : 1.12)))));
  const crowd = size => { const count = people(), shown = Math.min(count, 6); return `<div class="row g6">${K.faces(shown, size, 6)}${count > shown ? `<span class="disp" style="font-size:18px">+${count - shown}</span>` : ''}</div>`; };
  const posterHead = (view, bg, show) => { const city = S().coverCity(state), name = S().shortName(state); return `<div class="rel hid" style="height:206px;background:${bg};border-bottom:${bd}">${rays(390, 206, 296, 118, .26)}<span class="abs" style="right:-8px;bottom:-44px">${art(196, true)}</span><div class="abs" style="left:22px;top:22px;width:240px"><div class="disp nw" style="font-size:${fitSize(city, 205, 58)}px;line-height:58px">${text(city)}</div><div class="disp gl-name" style="-webkit-line-clamp:1;max-width:190px;font-size:${wide(name) > 9 ? 18 : 22}px;line-height:30px;margin-top:4px">${text(name)}</div>${show.dates ? `<div class="f16 w8 num mt4">${range(view)}</div>` : ''}${show.faces ? `<div class="mt8" style="margin-left:-2px">${crowd(36)}</div>` : ''}</div></div>`; };
  const posterFoot = view => `<div class="row btw bg-white" style="height:62px;padding:0 20px;border-top:${bd}"><span class="row" style="gap:16px">${[['cal', 'pink', view.days.length], ['pin', 'yellow', view.days.reduce((sum, day) => sum + G.marks(day).length, 0)], ['moon', 'lilac', nights(view)]].map(([icon, tone, value]) => `<span class="row g5">${ic(icon, 23, tone)}<span class="disp" style="font-size:22px">${value}</span></span>`).join('')}</span>${K.wordmark(74)}</div>`;
  function posterBoard(view, show) { const board = draw(view, { plain: true, show }); return { W: 390, H: 206 + board.H + 62, html: `<div class="bg-white">${posterHead(view, C.yellow, show)}${board.html}${posterFoot(view)}</div>` }; }
  function posterCity(view, show) {
    const count = view.days.length, rows = Math.ceil(count / (count <= 6 ? 6 : 5)), per = Math.ceil(count / rows), rh = rows > 2 ? 62 : 116, strip = rh * rows, h = 650 + strip, city = S().coverCity(state), main = day => { const marks = G.marks(day); return marks.find(row => row.name === day.title) || marks.find(row => row.tone === 'mint') || marks.find(row => !['airport', 'hotel'].includes(row.art)) || marks[0]; };
    const cells = view.days.map((day, i) => { const pick = main(day); return `<span class="col ctr hid" style="width:${n1(390 / (Math.floor(i / per) === rows - 1 ? count - per * (rows - 1) : per))}px;height:${rh}px;align-items:center;gap:${rh > 80 ? 4 : 1}px;background:${LAND[i % 5]};${i % per ? `border-left:${bd};` : ''}${i >= per ? `border-top:${bd}` : ''}">${pick && rh > 80 ? T.picture(pick.art, 62) : ''}${show.dates ? `<span class="disp" style="font-size:18px;line-height:20px">${dayText(day)}</span>` : ''}${show.names ? `<span class="f13 w7 cut" style="max-width:94%;line-height:16px">${text(day.title)}</span>` : ''}</span>`; });
    return { W: 390, H: h + 62, html: `<div class="bg-white"><div class="rel hid" style="height:${h}px;background:${C.pink}">${rays(390, h, 250, 400, .24)}<span class="abs" style="left:-26px;bottom:${strip - 28}px">${art(442, true)}</span><div class="abs" style="left:24px;top:24px;width:350px"><div class="disp nw" style="font-size:${fitSize(city, 345, 100)}px;line-height:96px;letter-spacing:-.01em">${text(city)}</div><div class="disp cut mt4" style="font-size:26px;line-height:34px">${text(S().shortName(state))}</div>${show.dates ? `<div class="f18 w8 num">${range(view)}</div>` : ''}${show.faces ? `<div class="mt8">${crowd(36)}</div>` : ''}</div><div class="abs l0 bo0 w100 row" style="height:${strip}px;flex-wrap:wrap;border-top:${bd}">${cells.join('')}</div></div>${posterFoot(view)}</div>` };
  }
  const posterMap = (view, show, map) => ({ W: 390, H: 206 + 560 + 62, html: `<div class="bg-white">${posterHead(view, C.pink, show)}<div class="rel hid" style="height:560px">${map?.html || `<div class="row ctr bg-skyL c-sub w7" style="height:560px">위치 있는 곳 없음</div>`}</div>${posterFoot(view)}</div>` });
  const poster = (view, kind, show, map) => kind === 'city' ? posterCity(view, show) : kind === 'map' ? posterMap(view, show, map) : posterBoard(view, show);
  window.TripLog.register('features.glance.sheets', { sheets, slice, lock, frame, poster, scaled, range, mapSize: { w: 390, h: 560 } });

})();
