(() => {
  'use strict';
  // The trip as a board game: one land per day and one road through all of
  // them. A long day bends the road once more; what still does not fit is "+N".
  const K = window.TripLog.ui.kit, { C, ic } = K, { text } = window.TripLog.ui.markup;
  const { model: G, timetable: T } = window.TripLog.features.glance, M = window.TripLog.features.travelCompanion.model;
  const LAND = ['#CDEBFB', '#FCD3E1', '#FFEE9E', '#C8F0DC', '#E2DAFB'], HILL = ['#B9E2F8', '#FAC0D4', '#FFE47A', '#B2E8CD', '#D5CAF8'], COLORS = ['#1763BF', '#C42F6B', '#B45F06', '#0F7A4D', '#7B4FC4'];
  const n1 = value => Math.round(value * 10) / 10, of = (list, index) => list[index % list.length];
  const badge = (day, size = 28, font = 15, { color = of(COLORS, day.index), ink = C.ink } = {}) => `<span class="row ctr no disp bg-white" style="width:${size}px;height:${size}px;border-radius:50%;border:${size > 32 ? 3.5 : 3}px solid ${color};color:${ink};font-size:${font}px;line-height:1">${day.weekday}</span>`;

  // options: w, plain (a picture to keep), inert, faces, dates, times, names
  function draw(view, { w = 390, plain = false, inert = plain, faces = 0, show = {} } = {}) {
    const wide = w > 600, small = w < 350, per = wide ? 6 : small ? 3 : 4, s = wide ? 70 : 56, up = wide ? 78 : 72, down = wide ? 100 : 91, pitch = wide ? 126 : 110, E = 31, R = 40, days = view.days;
    const want = { faces: true, dates: true, times: true, names: true, ...show }, here = plain ? '' : G.here(view), all = days.map(G.marks), over = view.phase === 'after';
    const flat = all.flat().map(row => row.id), at = flat.indexOf(here), passed = row => !plain && !over && at >= 0 && flat.indexOf(row.id) < at;
    let y = 28; const heads = [], rows = [];
    days.forEach((day, i) => {
      heads.push(y); let gap = 0;
      G.rowsOf(all[i], per, small ? 3 : 2, here).forEach((cells, r) => { if (r && here && cells.some(row => row.id === here)) gap = wide ? 14 : 12; rows.push({ i, cells, y: y + up + r * pitch + gap, first: !r }); });
      y = rows.at(-1).y + down;
    });
    const H = Math.round(y - 12), right = r => r % 2 === 0, edge = wide ? 60 : 53;
    const X = (r, k) => { const part = (k + .5) / rows[r].cells.length; return right(r) ? edge + (w - 2 * edge) * part : w - edge - (w - 2 * edge) * part; };
    const way = (r1, x) => { let d = `M36 ${rows[0].y}`; for (let r = 0; r < r1; r++) { const e = right(r) ? w - E : E, q = right(r) ? e - R : e + R, a = rows[r].y, b = rows[r + 1].y; d += `H${q}Q${e} ${a} ${e} ${a + R}V${b - R}Q${e} ${b} ${q} ${b}`; } return `${d}H${x.toFixed(1)}`; };
    const last = rows.length - 1, full = way(last, right(last) ? w - 36 : 36);
    let nr = -1, nx = 0; rows.forEach((row, r) => row.cells.forEach((cell, k) => { if (here && cell.id === here) { nr = r; nx = X(r, k); } }));
    const today = days.findIndex(day => day.today), set = M.minutes(days[today]?.sun?.sunset), night = !plain && today >= 0 && set !== null && view.now >= set;
    const land = i => night && i === today ? '#FFD3B5' : of(LAND, i), hill = i => night && i === today ? '#D3C1F4' : of(HILL, i);
    const tag = inert ? 'div' : 'button type="button"', end = inert ? 'div' : 'button';

    const tiles = rows.map((row, r) => row.cells.map((cell, k) => {
      const x = X(r, k), room = (w - 2 * edge) / row.cells.length, day = days[row.i];
      if (cell.more) return `<${tag} class="btn abs row ctr" ${inert ? '' : `data-gl="open-day" data-date="${day.date}"`} aria-label="${cell.past ? `다녀온 ${cell.more}곳 보기` : `${cell.more}곳 더 보기`}" style="left:${n1(x - s / 2)}px;top:${n1(row.y - s / 2)}px;width:${s}px;height:${s}px;border-radius:16px;background:${cell.past ? '#FFF3B8' : '#fff'};border:2px dashed ${C.ink}"><span class="disp" style="font-size:22px">+${cell.more}</span></${end}>`;
      const now = cell.id === here && Boolean(here), done = passed(cell), z = now ? s + 8 : s, bw = Math.min(wide ? 120 : 100, Math.max(s + 4, room - 2)), cx = bw / 2, top = z / 2, cap = top + s / 2 + 8;
      const clock = G.short(cell.time);
      return `<${tag} class="btn abs gl-tile" ${inert ? '' : `data-gl="stop" data-id="${text(cell.id)}"`} aria-label="${text(cell.name)}${clock ? ` ${clock}` : ', 시간 미정'}${done ? ', 다녀옴' : now ? ', 지금 여기' : ''}" style="left:${n1(x - cx)}px;top:${n1(row.y - z / 2)}px;width:${n1(bw)}px;height:${Math.round(cap + (wide ? 36 : 33))}px;display:block"><span class="abs row ctr" style="left:${n1(cx - z / 2)}px;top:0;width:${z}px;height:${z}px;border-radius:${now ? 18 : 16}px;background:${now ? C.yellow : '#fff'};border:${now ? 2.5 : 1.6}px solid ${C.ink};box-shadow:0 3px 0 ${C.ink}"><span style="${done ? 'opacity:.5' : ''}">${T.picture(cell.art, z - 7)}</span></span>${cell.booking && !done && !plain ? `<span class="abs row ctr bg-white b" style="left:${n1(cx + s / 2 - 14)}px;top:-8px;width:23px;height:23px;border-radius:8px">${ic('ticket', 16, 'yellow')}</span>` : ''}${now && faces ? `<span class="abs row ctr" style="left:0;width:100%;top:-15px;z-index:3">${K.faces(faces, 26)}</span>` : ''}<span class="abs col nw" style="left:0;width:100%;top:${n1(cap)}px;align-items:center">${want.names ? `<span class="w8 cut" style="max-width:100%;font-size:${wide ? 15 : 12.5}px;line-height:${wide ? 19 : 16}px;letter-spacing:-.4px">${text(cell.name)}</span>` : ''}${now ? '<span class="disp bg-yellow b" style="font-size:12px;line-height:14px;border-radius:8px;padding:0 7px">Now</span>' : want.times && clock ? `<span class="num w6" style="font-size:${wide ? 14 : 12.5}px;line-height:16px;color:#4B556B">${clock}</span>` : ''}</span></${end}>`;
    }).join('') + (!row.cells.length && view.editable && !inert && !days[row.i].past ? `<button type="button" class="btn abs row ctr bg-white" data-gl="add" data-date="${days[row.i].date}" aria-label="${days[row.i].weekday}요일 일정 추가" style="left:${n1(w / 2 - s / 2)}px;top:${n1(row.y - s / 2)}px;width:${s}px;height:${s}px;border-radius:16px;border:2px dashed ${C.ink}">${ic('plus', 24)}</button>` : '')).join('');
    const moons = rows.slice(1).map((row, r) => { if (!row.first) return ''; const x = right(r) ? w - E : E, my = (rows[r].y + row.y) / 2, was = plain || over || nr > r; return `<span class="abs row ctr" aria-hidden="true" style="left:${x - 16}px;top:${my - 16}px;width:32px;height:32px;border-radius:50%;background:${was ? C.lilac : '#fff'};border:1.6px solid ${C.ink}">${ic('moon', 18, was ? 'white' : 'yellow')}</span>`; }).join('');
    const signs = days.map((day, i) => `<div class="abs row ctr l0 w100" style="top:${heads[i] - 18}px;z-index:2;pointer-events:none"><${tag} class="btn row g8 b nw ${day.today && !plain ? 'bg-yellow' : 'bg-white'}" ${inert ? '' : `data-gl="open-day" data-date="${day.date}"`} aria-label="${day.month}월 ${day.day}일 ${day.weekday}요일, ${text(day.title)}" style="max-width:${w - 110}px;height:36px;border-radius:18px;padding:0 13px 0 6px;box-shadow:0 2.5px 0 ${C.ink};pointer-events:auto">${badge(day, 26, 13)}${want.dates ? `<span class="disp" style="font-size:17px;line-height:22px">${day.month}.${day.day}</span>` : ''}<span class="f14 w7 cut">${text(day.title)}</span>${night && day.today ? ic('moon', 18, 'yellow') : day.weather ? ic(day.weather.icon, 18, day.weather.fill) : ''}</${end}></div>`).join('');
    // The evening of today: a moon and a few stars over its land.
    const dusk = () => {
      if (!night) return '';
      const h = heads[today], star = (x, sy, r) => `<path d="M${x} ${sy - r}Q${x} ${sy} ${x + r} ${sy}Q${x} ${sy} ${x} ${sy + r}Q${x} ${sy} ${x - r} ${sy}Q${x} ${sy} ${x} ${sy - r}z" fill="${C.yellow}" stroke="${C.ink}" stroke-width="1.2"/>`, m = w - (wide ? 170 : 82), z = wide ? 15 : 11, my = h + (wide ? 22 : 24);
      return `<path d="M${n1(m + z * .35)} ${my - z}A${z} ${z} 0 1 0 ${m + z} ${n1(my + z * .35)}A${n1(z * .82)} ${n1(z * .82)} 0 0 1 ${n1(m + z * .35)} ${my - z}z" fill="${C.yellow}" stroke="${C.ink}" stroke-width="1.5"/>${(wide ? [[112, 26, 8], [164, 14, 5], [226, 27, 6], [w - 226, 26, 6], [w - 280, 16, 5]] : [[72, 22, 6], [98, 34, 4], [w - 112, 33, 4]]).map(([x, dy, r]) => star(x, h + dy, r)).join('')}`;
    };
    const layer = d => `<svg class="tk-svg abs t0 l0" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const lands = days.map((_, i) => `${i ? `<path d="${T.wave(heads[i], w + 8, 6, wide ? 5 : 3, H + 8)}" transform="translate(-4 0)" fill="${land(i)}" stroke="${C.ink}" stroke-width="1.5"/>` : `<path d="M0 0H${w}V${H}H0z" fill="${land(0)}"/>`}<path d="M0 ${heads[i] + 92}Q${w * .25} ${heads[i] + 52} ${w * .52} ${heads[i] + 90}T${w} ${heads[i] + 74}V${(heads[i + 1] ?? H) + 12}H0z" fill="${hill(i)}"/>`).join('');
    const road = `<path d="${full}" stroke="${C.ink}" stroke-width="31" transform="translate(0 3)"/><path d="${full}" stroke="${C.ink}" stroke-width="31"/><path d="${full}" stroke="${over && !plain ? C.yellow : '#fff'}" stroke-width="27.5"/>${nr >= 0 ? `<path d="${way(nr, nx)}" stroke="${C.yellow}" stroke-width="27.5"/>` : ''}<path d="${full}" stroke="${C.ink}" stroke-opacity=".28" stroke-width="2.5" stroke-dasharray=".1 9"/>`;
    return { W: w, H, html: `<div class="rel hid gl-board" style="width:${w}px;height:${H}px;background:${LAND[0]}" role="${inert ? 'img' : 'group'}" aria-label="${days.length}일 일정을 길로 이은 말판">${layer(lands + dusk())}${layer(road)}${signs}${tiles}${moons}</div>` };
  }

  const people = () => window.TripLog.features.collaboration.tripCollaboration.getTripMembers().length;
  function page(view, layout) {
    const { button } = window.TripLog.features.glance.workspace, ui = window.TripLog.features.glance.workspace.ui();
    if (!layout.desk) {
      const board = draw(view, { w: layout.width, faces: people() });
      return `<div class="gl-frame">${board.html}</div><div class="px16 pt16 gl-cols g10">${button('그림으로 저장', { icon: 'down2', attributes: 'data-gl="share" data-value="poster"' })}${button('일행에게 보내기', { icon: 'share', fill: 'sky', kind: 'white', attributes: `data-gl="send-board"${ui.sending ? ' disabled' : ''}` })}</div>`;
    }
    const board = draw(view, { w: layout.table, faces: people() });
    return `<div class="gl-split"><section class="no hid" style="width:${layout.table}px" aria-label="말판">${board.html}</section><aside class="gl-aside">${aside(view)}<div class="mt20">${button('포스터로 저장', { icon: 'down2', attributes: 'data-gl="share" data-value="poster"' })}</div></aside></div>`;
  }
  // The next place and what is left of the day it belongs to.
  function aside(view) {
    const here = G.here(view), start = view.phase === 'during' ? view.days.filter(day => day.date >= view.today) : view.phase === 'before' ? view.days : [];
    const left = day => { const rows = G.marks(day); return rows.filter(row => !row.done && row.id !== here && !row.current); };
    const day = start.find(row => left(row).length); if (!day) return '';
    const [next, ...rest] = left(day), clock = row => G.short(row.time) || '–', today = day.today;
    return `<h2 class="gl-h">다음 칸</h2><button type="button" class="btn col b hid w100" data-gl="stop" data-id="${text(next.id)}" style="align-items:stretch;border-radius:18px;margin-top:10px"><span class="row ctr bg-${next.tone}" style="height:150px;border-bottom:1.5px solid ${C.ink}">${T.picture(next.art, 214)}</span><span class="row g10" style="padding:16px"><span class="grow f18 w8 cut" style="text-align:left">${text(next.name)}</span>${next.booking ? `<span class="row g4 f16 w8 num">${ic('ticket', 21, 'yellow')}${next.tickets || ''}</span>` : ''}<span class="disp" style="font-size:20px">${clock(next)}</span></span></button>
      ${rest.length ? `<h2 class="gl-h mt24">${today ? '오늘' : `${day.weekday}요일`} 남은 칸</h2><div class="b bg-white hard" style="border-radius:16px;padding:0 14px;margin-top:10px">${rest.map((row, i) => `<button type="button" class="btn w100 row g12" data-gl="stop" data-id="${text(row.id)}" style="height:${rest.length > 3 ? 58 : 72}px;${i ? `border-top:1.5px dashed ${C.edge}` : ''}">${T.picture(row.art, 72)}<span class="grow f16 w8 cut" style="text-align:left">${text(row.name)}</span>${row.booking ? ic('ticket', 20, 'yellow') : ''}<span class="disp" style="font-size:18px">${clock(row)}</span></button>`).join('')}</div>` : ''}`;
  }
  function act(gl) { if (gl !== 'send-board') return false; window.TripLog.features.glance.share.sendBoard(); return true; }

  window.TripLog.register('features.glance.board', { draw, page, badge, act, LAND, HILL, COLORS });
})();
