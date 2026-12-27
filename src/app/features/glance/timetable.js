(() => {
  'use strict';
  // The trip as a timetable: the background is that day's sky and the height of
  // a block is the time spent there. Markup only; the workspace owns events.
  const G = window.TripLog.features.glance.model, M = window.TripLog.features.travelCompanion.model;
  const { C, ic } = window.TripLog.ui.kit, { text } = window.TripLog.ui.markup;
  const SKY = Object.freeze({ day: '#E6F4FC', rain: '#C9DCEA', gold: '#FFF0BF', peach: '#FFD6BD', dusk: '#D9C3EF', eve: '#3A4778', night: '#1B2547' });
  const CROP = new Set(['beach', 'urban', 'oldtown', 'island', 'forest', 'mountain', 'lake']); // scenes drawn to their edges touch the corner
  const n1 = value => Math.round(value * 10) / 10;
  const wave = (y, W, a, n, H) => { const s = W / n; let d = `M0 ${n1(y)}`; for (let i = 0; i < n; i++) d += `Q${n1(i * s + s / 2)} ${n1(y + (i % 2 ? a : -a))} ${n1((i + 1) * s)} ${n1(y)}`; return `${d}V${H}H0z`; };
  const cloud = (x, y, k = 1, fill = '#fff') => `<path transform="translate(${n1(x)} ${n1(y)}) scale(${n1(k)})" d="M10 26a9 9 0 0 1 0-18 14 14 0 0 1 26-3 11 11 0 0 1 10 21z" fill="${fill}"/>`;
  const stars = points => points.map(([x, y, r = 1.4]) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${r}" fill="#FFF6C9"/>`).join('');
  const moon = (x, y, k) => `<path transform="translate(${n1(x)} ${n1(y)}) scale(${k})" d="M20 15A10 10 0 1 1 11 2a8 8 0 0 0 9 13z" fill="${C.yellowL}"/>`;
  function drops(x, y, w, h, snow = false) {
    let d = '';
    for (let r = 0; r * 17 < h - 8; r++) for (let q = 0; q * 15 < w - 8; q++) d += snow ? `M${n1(x + 9 + q * 15 + r % 2 * 7)} ${n1(y + 6 + r * 17)}h.1` : `M${n1(x + 9 + q * 15 + r % 2 * 7)} ${n1(y + 4 + r * 17)}l-3 8`;
    return `<path d="${d}" stroke="${snow ? '#fff' : '#6FAFD6'}" stroke-width="${snow ? 4 : 2}" stroke-linecap="round"/>`;
  }
  const halfSun = (s = 20) => `<svg class="tk-svg" width="${s}" height="${n1(s * .62)}" viewBox="0 0 26 16" aria-hidden="true" style="display:block"><path d="M5 14a8 8 0 0 1 16 0z" fill="${C.yellow}" stroke="${C.ink}" stroke-width="1.6" stroke-linejoin="round"/><path d="M13 3V1M5 6 3.5 4.5M21 6l1.5-1.5M1 14h24" stroke="${C.ink}" stroke-width="1.6" stroke-linecap="round" fill="none"/></svg>`;
  const rail = (h, color, w = 12) => `<svg class="tk-svg abs" width="${w}" height="${Math.max(1, Math.round(h))}" viewBox="0 0 12 ${Math.max(1, Math.round(h))}" aria-hidden="true" style="left:50%;top:2px;margin-left:-6px"><path d="M6 0V${Math.round(h)}" stroke="${color}" stroke-width="2"/><path d="${Array.from({ length: Math.max(0, Math.floor((h - 4) / 7)) }, (_, i) => `M2 ${4 + i * 7}h8`).join('')}" stroke="${color}" stroke-width="2"/></svg>`;
  function lineCount(value, size, width) {
    let lines = 1, x = 0;
    for (const part of value.split(/(?= )/)) {
      const wide = [...part.trim()].reduce((sum, char) => sum + (/[\u1100-\uffdc]/.test(char) ? .885 : .58), 0) * size, step = wide + (part[0] === ' ' ? size * .22 : 0);
      if (x && x + step > width) { lines++; x = wide; } else x += step;
      while (x > width) { lines++; x -= width; }
    }
    return lines;
  }
  // A picture of the table has nothing to press.
  const still = markup => markup.replace(/<button type="button"/g, '<div').replace(/<\/button>/g, '</div>').replace(/ (?:data-(?:gl|id|date|time|occurrence)|aria-pressed)="[^"]*"/g, '');
  const picture = (id, width, className = '', style = '') => { const src = window.TripLog.shared.itineraryArt.catalog[id] || window.TripLog.shared.itineraryArt.catalog.travel; return `<img class="${className}" src="${src.src}" data-art-fallback="${window.TripLog.shared.itineraryArt.catalog.travel.src}" alt="" width="${Math.round(width)}" height="${Math.round(width * .583)}" style="${style}" decoding="async">`; };

  // Sizes follow the width that is really there, from a 320px phone to a desk.
  function metrics(width, count, wide) {
    const desk = width >= 800, tablet = !desk && width >= 620, small = width < 350;
    const base = desk ? { ph: 53.57, f: 15.5, gut: 40, gap: 9, hh: 56, min: 128, slim: 102, least: 64, open: 410 } : tablet ? { ph: 44, f: 15.5, gut: 38, gap: 8, hh: 54, min: 112, slim: 84, least: 52, open: 300 } : { ph: 42, f: 12, gut: 32, gap: small ? 3 : 4, hh: 48, min: 57, slim: small ? 40 : 50, least: 34, open: small ? 125 : 155 };
    const room = width - base.gut - 3;
    let cols;
    if (wide !== null && count > 1) {
      const slim = Math.max(base.least, Math.min(base.slim, (room - base.open) / (count - 1))), open = Math.max(base.open, room - slim * (count - 1));
      cols = Array.from({ length: count }, (_, i) => i === wide ? open : slim);
    } else {
      const fit = room / Math.max(1, count);
      // When days do not fit, half a column shows that there is more.
      const each = fit >= base.min ? fit : room / (Math.floor(room / (base.min + 6)) - .5);
      cols = Array.from({ length: count }, () => each);
    }
    const f = !desk && !tablet && Math.max(...cols, 0) > 100 ? 14.5 : base.f;
    return { ...base, f, cols, desk, tablet, small };
  }

  function dayCard(day, { x, w, on, slim, wide, h, past }) {
    const big = w > 100, sky = day.weather;
    const label = `${day.month}월 ${day.day}일 ${day.weekday}요일, ${day.title}${sky ? `, ${sky.label} ${sky.max}도` : ''}${on && wide ? ', 넓게 보는 중' : ''}`;
    const icon = past ? ic('check', big ? 21 : 17) : sky ? ic(sky.icon, big ? 21 : 17, on && sky.fill === 'yellow' ? 'white' : sky.fill) : '';
    return `<button type="button" class="btn abs col hid gl-day ${on ? 'bg-yellow' : day.today && slim ? 'bg-yellowL' : 'bg-white'}" data-gl="day" data-date="${day.date}" aria-pressed="${Boolean(wide)}" aria-label="${text(label)}" style="left:${n1(x)}px;width:${n1(w)}px;top:8px;height:${h}px;border-color:${on || wide ? C.ink : 'rgba(23,32,58,.22)'}"><span class="row ctr ${slim ? 'col' : 'g4'}"${slim ? ' style="line-height:17px"' : ''}><span class="f13 w7${past ? ' c-sub' : ''}">${day.weekday}</span><span class="disp" style="font-size:${slim ? 16 : big ? 22 : 18}px;line-height:${slim ? 19 : 24}px">${day.day}</span>${slim ? '' : icon}</span>${slim ? '' : `<span class="gl-day-title f${big ? 14 : 12} w7">${text(day.title)}${big && sky && !past ? ` <span class="w6">${sky.max}°C</span>` : ''}</span>`}</button>`;
  }

  // options: width, wide (day index), mode ('money'), select (id), ghost (id), plain, full, art, layer(geometry)
  function table(view, options = {}) {
    const { width, wide = null, mode = '', select = '', ghost = '', plain = false, full = false, art = true, layer, inert = false } = options;
    const { days, h0, h1, now } = view, size = { ...metrics(width, days.length, wide), ...options.size }, { cols, gut, gap, f, hh, ph } = size;
    const X = []; let q = gut; for (const col of cols) { X.push(q); q += col; }
    const W = Math.max(width, Math.ceil(q + 3)), untimed = Math.max(0, ...days.map(day => Math.min(3, day.untimed.length))), strip = untimed ? untimed * 24 + 6 : 0;
    const top = hh + 18 + strip, rows = view.stays.length ? Math.max(...view.stays.map(row => row.lane + 1)) : 0, bed = rows ? 48 + (rows - 1) * 38 : 10, H1 = (h1 - h0) * ph, H = Math.round(top + H1 + bed);
    const y = value => top + (value - h0 * 60) / 60 * ph;
    const lit = days[wide ?? days.findIndex(day => day.today)] || days[0], sun = lit?.sun, set = M.minutes(sun?.sunset), rise = M.minutes(sun?.sunrise), polar = sun?.polar === '극야';
    const dark = value => !plain && (polar || set !== null && value >= y(set + 62) || rise !== null && value < y(rise - 40));
    const end = days.length - 1, scrolls = W > width + 1;

    function sky(w = W) {
      if (plain) return '';
      const mark = Math.max(1, Math.round(W / 390)), box = `<svg class="tk-svg abs t0 l0" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" fill="none" aria-hidden="true">`;
      if (polar) return `${box}<rect width="${W}" height="${H}" fill="${SKY.night}"/>${stars(Array.from({ length: 14 }, (_, i) => [gut + (W - gut) * (i * .618 % 1), top + H1 * (i * .37 % 1), i % 3 ? 1.4 : 1.8]))}</svg>`;
      const floor = set === null ? H : y(set), scale = w_ => Math.min(1.5, w_ / 80);
      const wet = days.map((day, i) => day.wet ? `<rect x="${n1(X[i] - gap / 2)}" width="${n1(cols[i])}" height="${n1(floor)}" fill="${SKY.rain}"/>` : '').join('');
      const air = W > 300 ? days.map((day, i) => day.wet ? cloud(X[i] + 6, y(h0 * 60 + 18), scale(cols[i]), '#8FA9BE') + drops(X[i] + 4, y(h0 * 60 + 18) + scale(cols[i]) * 28, Math.min(70, cols[i] - gap), Math.min(ph * .8, 34), day.weather?.kind === 'snow') : i % 5 === 0 ? cloud(X[i] + 8, y(h0 * 60 + 35), scale(cols[i])) : '').join('') : '';
      let evening = '', morning = '';
      if (set !== null) {
        const free = !days[end]?.blocks.some(row => row.stop >= set - 20), sx = X[end] + (cols[end] - gap) / 2, late = !days[end]?.blocks.some(row => row.stop >= set);
        evening = `<path d="${wave(y(set - 45), W, 5, 6 * mark, H)}" fill="${SKY.gold}"/>${free ? `<circle cx="${n1(sx)}" cy="${n1(y(set))}" r="${n1(Math.min(24, cols[end] * .3))}" fill="${C.yellow}" stroke="${C.ink}" stroke-width="1.5"/>` : ''}<path d="${wave(y(set), W, 5, 5 * mark, H)}" fill="${SKY.peach}"/><path d="${wave(y(set + 32), W, 5, 7 * mark, H)}" fill="${SKY.dusk}"/><path d="${wave(y(set + 62), W, 5, 5 * mark, H)}" fill="${SKY.eve}"/><path d="${wave(y(set + 130), W, 5, 6 * mark, H)}" fill="${SKY.night}"/>`;
        if (y(set + 80) < H - 40) evening += stars(Array.from({ length: mark }, (_, m) => [[.07, .2], [.3, .72, 1.8], [.52, .16], [.71, .8], [.83, .34, 1.8], [.95, .66], [.89, .9], [.78, .12]].map(([a, b, r]) => [gut + (W - gut) * (a + m) / mark, y(set + 80) + (H - y(set + 80)) * b * .8, r])).flat()) + (late && y(set + 175) < H - 40 ? moon(sx - 13, y(set + 175), W > 700 ? 1.5 : 1.1) : '');
      }
      if (rise !== null && rise > h0 * 60) morning = [[rise, SKY.gold], [rise - 20, SKY.peach], [rise - 40, SKY.eve], [rise - 90, SKY.night]].filter(([at]) => y(at) > 0).map(([at, color]) => `<path d="${wave(y(at), W, 4, 5 * mark, 0)}" fill="${color}"/>`).join('');
      return `${box}<rect width="${W}" height="${H}" fill="${SKY.day}"/>${wet}${air}${evening}${morning}</svg>`;
    }

    const hours = Array.from({ length: Math.floor((h1 - h0) / 2) + 1 }, (_, i) => h0 + i * 2);
    const lines = hours.map(hour => `<div class="abs" style="left:${gut}px;right:0;top:${n1(y(hour * 60))}px;border-top:1px solid ${dark(y(hour * 60)) ? 'rgba(255,255,255,.16)' : 'rgba(23,32,58,.1)'}"></div>`).join('');
    const labels = hours.map(hour => { const at = y(hour * 60); return now !== null && !full && Math.abs(at - y(now)) < 15 ? '' : `<span class="abs f12 w7 num tr" style="left:0;width:${gut - 6}px;top:${n1(at - 9)}px;line-height:18px;color:${dark(at) ? '#fff' : C.sub}">${hour > 24 ? hour - 24 : hour}</span>`; }).join('');

    const slot = (day, i) => {
      if (!day.free || mode === 'money' || ghost || plain) return '';
      return day.free.map(([from, to]) => { const night = dark(y(from) + 20), slim = wide !== null && wide !== i, z = 28;
      return `<button type="button" class="btn abs col ctr g2 gl-slot${night ? ' is-night' : ''}" data-gl="add" data-date="${day.date}" data-time="${String(Math.floor(from / 60)).padStart(2, '0')}:${String(from % 60).padStart(2, '0')}" aria-label="${day.weekday}요일 일정 추가" style="left:${n1(X[i])}px;width:${n1(cols[i] - gap)}px;top:${n1(y(from))}px;height:${n1(y(to) - y(from))}px"><span class="row ctr bg-yellow b" style="width:${z}px;height:${z}px;border-radius:50%">${ic('plus', 17)}</span>${slim ? '' : '<span class="f12 w7 nw">일정 추가</span>'}</button>`; }).join('');
    };
    // Long rides recorded between two stops fill the gap before the next one.
    const links = (day, i) => day.blocks.map((row, at) => {
      if (!row.item || row.kind === 'ride' || row.cutBefore) return '';
      const total = G.legMinutes(row.item), before = Math.max(h0 * 60, ...day.blocks.slice(0, at).map(other => other.stop)), from = Math.max(row.start - total, before);
      if (total < 45 || row.start - from < 40) return '';
      const night = dark(y((from + row.start) / 2)), h = y(row.start) - y(from), legs = G.legsTo(row.item), kind = legs.reduce((a, b) => b.duration > a.duration ? b : a).trans;
      return `<div class="abs row ctr" aria-hidden="true" style="left:${n1(X[i])}px;width:${n1(cols[i] - gap)}px;top:${n1(y(from))}px;height:${n1(h)}px;${mode ? 'opacity:.5' : ''}">${rail(h - 4, night ? '#AEB8DA' : '#7C89A3')}<span class="row ctr rel gl-rail-chip">${ic({ car: 'car', bus: 'bus', walk: 'walk', flight: 'plane', etc: 'plane' }[kind] || 'train', 16, 'sky')}</span></div>`;
    }).join('');

    function block(row, day, i) {
      const full_ = cols[i] - gap, cap = Math.max(1, Math.floor((full_ + 2) / 20)), lanes = Math.min(row.lanes, cap), w = (full_ - (lanes - 1) * 2) / lanes, x = X[i] + row.lane * (w + 2);
      if (row.lane >= lanes) return '';
      const y0 = Math.max(y(row.start), top), h = Math.max(13, Math.min(y(row.stop), top + H1) - y0), night = dark(y0 + h / 2), slim = wide !== null && wide !== i || lanes > 1 && w < 44, big = w > 100, money = mode === 'money';
      const past = !full && row.done, current = row.current && !money && !full, picked = select === row.id;
      const spoken = `${row.name}, ${day.weekday}요일 ${G.short(row.from)}${row.to ? `부터 ${row.over ? '다음 날 ' : ''}${G.short(row.to)}까지` : ' 시작'}${row.booking ? ', 예약됨' : ''}${past ? ', 다녀옴' : current ? ', 지금' : ''}${row.lanes > 1 ? ', 겹침' : ''}`;
      const target = row.item ? `data-gl="stop" data-id="${text(row.id)}"` : `data-gl="booking" data-id="${text(row.booking.id)}" data-occurrence="${text(row.booking.occurrenceId || '')}"`;
      const open = inert ? `<div role="img" aria-label="${text(spoken)}"` : `<button type="button" ${target} aria-label="${text(spoken)}"`, close = inert ? '</div>' : '</button>';
      const more = row.lanes > cap && row.lane === lanes - 1 ? `<span class="abs disp gl-more">+${row.lanes - cap}</span>` : '';
      const box = `left:${n1(x)}px;width:${n1(w)}px;top:${n1(y0 + 1)}px;height:${n1(h - 2)}px;`;
      if (ghost && ghost === row.id) return `<div class="abs" style="${box}border:1.5px dashed ${night ? '#fff' : C.sub};border-radius:9px"></div>`;
      if (row.kind === 'ride') {
        const color = night ? '#AEB8DA' : '#7C89A3';
        return `${open} class="btn abs row ctr gl-ride${picked ? ' is-picked' : ''}" style="${box}${money || past ? 'opacity:.5' : ''}">${rail(h - 6, color)}${h > 32 ? `<span class="row ctr rel gl-rail-chip">${ic(row.icon, 16, 'sky')}</span>` : ''}${big && !slim ? `<span class="abs f13 w7 cut" style="left:50%;right:4px;padding-left:20px;text-align:left;color:${night ? '#fff' : C.ink}">${text(row.name)}</span>` : ''}${close}`;
      }
      const tone = C[`${row.tone}L`] || C.grayL, look = `background:${money || past ? tone : C[row.tone]};border:1.5px ${row.cutAfter || row.cutBefore ? 'dashed' : 'solid'} ${money ? C.edge : past ? '#8E99AF' : C.ink};border-radius:${big ? 12 : Math.min(9, h / 2)}px;`;
      const state_ = `${current ? ' is-current' : ''}${picked ? ' is-picked' : ''}`;
      if (slim) return `${open} class="btn abs hid row ctr gl-stop${state_}" style="${box}${look}">${h > 20 && w > 17 ? ic(row.icon, Math.min(18, w - 3), 'white') : ''}${more}${close}`;
      const line = Math.round(f * 1.25), marked = row.booking && !money && !big && h > 40, inset = marked && lineCount(row.name.split(' ')[0], f, w - 26) < 2 ? 17 : 0, room = w - 9 - inset, name = !big && lineCount(row.name, f, room) * line > h - 5 ? row.name.split(' ')[0] : row.name, limit = Math.max(1, Math.floor((h - 5) / line)), used = Math.min(limit, lineCount(name, f, room)), text_ = used * line;
      // The ticket keeps clear of the name: beside it, or below a long first word.
      const tight = marked && !inset;
      const badge = row.booking && !money ? `<span class="abs row ctr bg-white gl-badge" style="right:${w < 60 ? 1 : 3}px;${tight ? 'bottom' : 'top'}:${w < 60 ? 2 : 3}px;width:${big ? 24 : w < 60 ? 15 : 19}px;height:${big ? 24 : w < 60 ? 15 : 19}px">${ic('ticket', big ? 18 : w < 60 ? 12 : 14, 'yellow')}</span>` : '';
      const daySet = M.minutes(day.sun?.sunset), sunny = !money && !past && row.tone === 'mint' && daySet !== null && row.start < daySet && row.stop > daySet && h > 50 && !day.wet && G.outdoors(row.item || {}, {});
      const halo = sunny ? `<span class="abs" style="right:${big ? 8 : 3}px;top:${Math.max(big ? 0 : text_ + 5, Math.round(y(daySet) - y0) - 1)}px;z-index:2">${halfSun(big ? 30 : 22)}</span>` : '';
      const ah = big ? Math.min(w > 200 ? 62 : h > 88 ? 50 : 42, h - 8) : Math.min(38, h - text_ - 7), aw = Math.min(big ? h > 88 || w > 200 ? w * .5 : Math.max(w - 102, Math.min(w * .5, (h - 42) / .583)) : w - 3, ah / .583), crop = CROP.has(row.art);
      const pic = money || !art || ah < 22 || aw < 24 || big && h < 49 || sunny && (big ? row.booking : ah < 30) ? '' : `<span class="abs" style="right:${crop ? 0 : big ? 6 : n1(Math.max(0, (w - 3 - aw) / 2))}px;bottom:${crop ? 0 : 2}px;${past ? 'opacity:.6' : ''}">${picture(row.art, aw)}</span>`;
      const inline = big && h < 49, clock = `${G.short(row.from)}${row.to && !inline ? ` – ${G.short(row.to)}` : ''}`;
      return `${open} class="btn abs hid gl-stop${state_}" style="${box}${look}align-items:flex-start;justify-content:flex-start;padding:${big ? inline ? `${n1(Math.max(0, (h - 25) / 2))}px 9px 0` : '6px 9px' : h < 22 ? '0 2px 0 5px' : '3px 2px 0 5px'}">${pic}<span class="rel grow${money ? ' c-sub' : ''}${inline ? ' row g6' : ''}"${inset ? ` style="padding-right:${inset}px"` : ''}><span class="gl-name w7" style="font-size:${f}px;line-height:${line}px;-webkit-line-clamp:${big ? Math.max(1, Math.min(limit, inline ? 1 : 2)) : limit}">${text(name)}</span>${big && h > 24 ? `<span class="f13 num nw" style="line-height:17px;display:block">${clock}</span>` : ''}</span>${badge}${halo}${more}${close}`;
    }

    const heads = days.map((day, i) => dayCard(day, { x: X[i], w: cols[i] - gap, on: wide !== null ? wide === i : day.today && !full, slim: wide !== null && wide !== i, wide: wide === i, h: hh, past: day.past && !full && view.phase === 'during' })).join('');
    const loose = strip ? days.map((day, i) => day.untimed.slice(0, day.untimed.length > 3 ? 2 : 3).map((row, k) => `<${inert ? 'span' : `button type="button" data-gl="stop" data-id="${text(row.id)}"`} class="btn abs gl-loose${select === row.id ? ' is-picked' : ''}" aria-label="${text(row.name)}, ${day.weekday}요일, 시간 미정" style="left:${n1(X[i])}px;width:${n1(cols[i] - gap)}px;top:${hh + 14 + k * 24}px">${cols[i] > 90 ? ic(row.icon, 15, row.tone) : ''}<span class="cut">${text(row.name)}</span></${inert ? 'span' : 'button'}>`).join('') + (day.untimed.length > 3 ? `<${inert ? 'span' : `button type="button" data-gl="edit-day" data-date="${day.date}"`} class="btn abs gl-loose" aria-label="${day.weekday}요일 시간 미정 ${day.untimed.length - 2}개 더 보기" style="left:${n1(X[i])}px;width:${n1(cols[i] - gap)}px;top:${hh + 14 + 48}px">+${day.untimed.length - 2}</${inert ? 'span' : 'button'}>` : '')).join('') : '';
    const showNow = now !== null && !full && now >= h0 * 60 && now <= h1 * 60, today = days.findIndex(day => day.today);
    const nowLine = showNow ? `<div class="abs" style="left:${gut - 2}px;width:${n1(X[today] - gut + cols[today] - gap + 5)}px;top:${n1(y(now) - 1)}px;border-top:2.5px solid ${C.red};z-index:4;pointer-events:none;opacity:${mode ? .4 : 1}"></div>` : '';
    const nowLabel = showNow ? `<span class="abs num f12 w8 tc gl-now" style="width:${gut + 2}px;top:${n1(y(now) - 11)}px">${G.clock(now)}</span>` : set !== null && !plain && set < h1 * 60 ? `<span class="abs" style="left:${gut - 27}px;top:${n1(y(set) - 13)}px">${halfSun(22)}</span>` : '';
    const beds = view.stays.map(row => { const left = X[row.from] + (row.before ? 0 : row.from ? Math.min(32, cols[row.from] * .4) : 18), right = row.after ? X[end] + cols[end] - gap : X[row.to] + Math.min(26, cols[row.to] * .4), wide_ = Math.max(34, right - left);
      return `<${inert ? 'span' : `button type="button" data-gl="booking" data-id="${text(row.booking.id)}"`} class="btn abs row g8 gl-bed" aria-label="${text(row.title)}, ${row.nights}박, 예약 보기" style="left:${n1(left)}px;width:${n1(wide_)}px;top:${n1(top + H1 + 4 + row.lane * 38)}px">${ic('bed', 20, 'white')}${wide_ > 70 ? `<span class="f13 w7 grow cut" style="text-align:left">${text(row.title)}${wide_ > 150 ? ` ${row.nights}박` : ''}</span>` : ''}${mode === 'money' && row.amount && wide_ > 130 ? `<span class="f13 w8 num">${options.money(row.amount)}</span>` : ''}</${inert ? 'span' : 'button'}>`; }).join('');
    const geometry = { W, H, X, y, cols, gap, gut, top, ph, hh, dark, h0, h1, view, bottom: top + H1 };
    const markup = `<div class="gl-table rel hid" style="width:${W}px;height:${H}px;${plain ? 'background:#fff' : ''}">${sky()}${lines}${heads}${loose}${days.map((day, i) => links(day, i) + day.blocks.map(row => block(row, day, i)).join('') + slot(day, i)).join('')}${nowLine}${beds}${layer ? layer(geometry) : ''}</div>`;
    const gutter = `<div class="gl-gut" aria-hidden="true" style="width:${gut}px;height:${H}px;margin-bottom:-${H}px">${scrolls ? `<div class="abs t0 l0 hid" style="width:${gut - 1}px;height:${H}px">${sky()}</div>` : ''}${labels}${nowLabel}</div>`;
    return { ...geometry, scrolls, html: `<div class="gl-scroll" data-gl-scroll${scrolls ? ' tabindex="0" role="group" aria-label="날짜별 시간표"' : ''} style="height:${H}px"><div class="rel" style="width:${W}px;height:${H}px">${gutter}${inert ? still(markup) : markup}</div></div>` };
  }

  window.TripLog.register('features.glance.timetable', { table, metrics, halfSun, cloud, drops, stars, moon, wave, picture, lineCount, SKY });
})();
