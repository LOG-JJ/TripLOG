(() => {
  'use strict';
  // Shared drawing parts of the redesign. Every function returns markup for
  // data passed in; nothing here reads trip state or stores anything.
  const { paths } = window.TripLog.ui.icons;
  const esc = value => escapeHtml(String(value ?? ''));
  const C = Object.freeze({
    ink: '#17203A', sub: '#56607A', faint: '#8790A5', line: '#E2E7EF', edge: '#C6CEDB', white: '#FFFFFF', wash: '#F3F6FA',
    yellow: '#FFE14A', yellowL: '#FFF6C9', pink: '#F9AFCB', pinkL: '#FDE4ED', sky: '#A9DDF7', skyL: '#E3F4FD', mint: '#A0E4C3', mintL: '#E0F6EB',
    lilac: '#CBBDF6', lilacL: '#EEEAFD', orange: '#FFC28C', orangeL: '#FFEEDD', gray: '#D5DAE3', grayL: '#EEF1F5', red: '#C92A45', blue: '#1763BF', green: '#0C7A50',
  });
  const categories = Object.freeze({
    숙소: { tone: 'lilac', icon: 'bed' }, 식비: { tone: 'orange', icon: 'fork' }, 관광: { tone: 'mint', icon: 'camera' },
    교통: { tone: 'sky', icon: 'train' }, 쇼핑: { tone: 'pink', icon: 'shop' }, 기타: { tone: 'gray', icon: 'dots' },
  });
  const category = name => categories[name === '숙박' ? '숙소' : name] || categories.기타;

  function ic(name, size = 22, fill = '', stroke = 'ink') {
    const shape = paths[name];
    if (!shape) throw new Error(`Unknown icon: ${name}`);
    const face = fill && shape.f ? `<path d="${shape.f}" fill="${C[fill] || fill}" transform="translate(1.3 1.3)"/>` : '';
    return `<svg class="tk-svg tk-ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">${face}<path d="${shape.l}" stroke="${C[stroke] || stroke}" stroke-width="${shape.w || (size > 30 ? 1.5 : 1.75)}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  const tile = (name, tone, size = 40, radius = 11) => `<span class="tk-tile" style="width:${size}px;height:${size}px;border-radius:${radius}px;background:${C[tone]}">${ic(name, Math.round(size * .56))}</span>`;
  const categoryTile = (name, size = 40) => { const row = category(name); return tile(row.icon, row.tone, size); };

  // Members are told apart by hair and color, in roster order.
  const hair = [
    'M9 21c-1-9 4-13 11-13s12 4 11 13c-1-4-3-6-5-7-4 2-9 2-12 1-2 1-4 3-5 6zM9 20c-1 4-1 8 0 11M31 20c1 4 1 8 0 11',
    'M10 19c0-8 4-11 10-11s10 3 10 11c-2-2-3-4-4-6-3 1-5 .5-7-.5-2 2-6 3-9 6.5z',
    'M9.5 20c-1-3 0-5 1.5-6-1-3 2-6 4-5 2-3 6-3 8-1 3-1 6 1 6 4 2 1 2.5 5 1.5 8-1-3-2-5-4-6-4 2-8 2-12 0-3 1-4 3-5 6z',
  ];
  const faceTones = ['pink', 'sky', 'mint', 'orange', 'lilac', 'yellow'];
  // The traveler picked a color for the own face; companions keep theirs.
  let own = { index: -1, tone: '' };
  const setMe = (index, tone) => { own = { index: faceTones.includes(tone) ? index : -1, tone }; };
  const toneAt = index => index === own.index ? own.tone : faceTones[Math.max(0, index) % faceTones.length];
  function face(index = 0, size = 32, ring = false) {
    const at = Math.max(0, index), tone = C[toneAt(at)];
    return `<svg class="tk-svg tk-face" width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="${ring ? 18.5 : 20}" fill="${tone}"${ring ? ` stroke="${C.ink}" stroke-width="1.8"` : ''}/><path d="M8 40c0-7 5-10 12-10s12 3 12 10" fill="#fff" stroke="${C.ink}" stroke-width="1.5"/><path d="M11 19a9 9.5 0 0 1 18 0c0 6-4 10-9 10s-9-4-9-10z" fill="#FFE9DB" stroke="${C.ink}" stroke-width="1.5"/><path d="${hair[at % hair.length]}" fill="${C.ink}" stroke="${C.ink}" stroke-width="1" stroke-linejoin="round"/><path d="M16.5 21v.8M23.5 21v.8" stroke="${C.ink}" stroke-width="2" stroke-linecap="round"/><path d="M18 25c1.2 1 2.8 1 4 0" stroke="${C.ink}" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>`;
  }
  function faces(count, size = 26, limit = 4) {
    const shown = Math.min(Math.max(0, count), limit);
    return `<i class="tk-faces" style="--face-lap:${(size * -.28).toFixed(1)}px" aria-hidden="true">${Array.from({ length: shown }, (_, index) => `<i>${face(index, size)}</i>`).join('')}</i>`;
  }

  // The trip's passport color is also its header color.
  const coverTones = { pink: 'pink', mint: 'mint', blue: 'sky', generic: 'sky' };
  const spines = { pink: '#E07BA2', mint: '#5CB88B', sky: '#5FA9D3', lilac: '#8F79D6', orange: '#E08D45', yellow: '#E8BE1F' };
  // A color the traveler picked wins; older trips keep their destination color.
  const coverColors = Object.freeze({ pink: '분홍', sky: '하늘', mint: '민트', lilac: '보라', orange: '주황', yellow: '노랑' });
  const tone = trip => coverColors[trip?.coverColor] ? trip.coverColor : coverTones[window.TripLog.features.home.tripLibrary.cover(trip || {})] || 'sky';
  const passportArt = {
    'jp-tokyo': `<circle cx="21.5" cy="10.5" r="3.3" fill="${C.yellow}"/><path d="M8 29.500c4-3 8-2.5 17.5-1.5" fill="none"/><path d="M15.5 5.500v5"/><path d="M14.3 10h2.400l4 19.500h-3.200q-2-4.5-4 0h-3.200z" fill="#F0552F"/><path d="M12.9 19.500h5.2" stroke="#fff" stroke-width="1.8" stroke-linecap="butt"/>`,
    'kr-jeju': `<circle cx="20.5" cy="10.5" r="3.4" fill="${C.yellow}"/><path d="M7.5 24c2.5-7 4.5-9.5 7.5-9.500h3c3 0 4.5 3.5 7 9.500z" fill="#4FA85B"/><path d="M7.5 28q2.2-2 4.4 0t4.4 0 4.4 0 4.4 0" fill="none" stroke="${C.blue}"/>`,
    'jp-osaka': `<circle cx="16" cy="13" r="4.2" fill="${C.yellow}"/><path d="M11.5 17v12M20.5 17v12M10.5 21.500h11" fill="none" stroke="${C.ink}" stroke-width="4"/><path d="M11.5 17v11.500M20.5 17v11.500M10.5 21.500h11" fill="none" stroke="#F0552F" stroke-width="2"/><path d="M8.5 14.500q7.5 2.5 15 0l-.6 3.300H9.100z" fill="#F0552F"/>`,
  };
  const passportPlane = `<g transform="translate(6.2 7.4) scale(.86)" stroke-width="1.7"><path d="${paths.plane.l}" fill="${C.yellow}"/></g>`;
  function passport(trip, width = 31) {
    const color = tone(trip), id = window.TripLog.shared.destinationScenes.resolve(trip || {}).destinationId;
    return `<svg class="tk-svg tk-passport" width="${width}" height="${(width * 40 / 32).toFixed(1)}" viewBox="0 0 32 40" aria-hidden="true" stroke="${C.ink}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"><path d="M6 5h20.500a4.5 4.5 0 0 1 4.5 4.500V34a5 5 0 0 1-5 5H7a4 4 0 0 1-4-4z" fill="${C.ink}"/><path d="M6 4h20a4 4 0 0 1 4 4v25a4 4 0 0 1-4 4H6a3 3 0 0 1-3-3z" fill="#fff"/><path d="M3.5 1H24a4 4 0 0 1 4 4v25a4 4 0 0 1-4 4H3.500A2.5 2.5 0 0 1 1 31.500v-28A2.5 2.5 0 0 1 3.5 1z" fill="${color === 'pink' ? '#fff' : C[`${color}L`]}"/><path d="M3.5 1H6v33H3.500A2.5 2.5 0 0 1 1 31.500v-28A2.5 2.5 0 0 1 3.5 1z" fill="${spines[color]}"/>${passportArt[id] || passportPlane}</svg>`;
  }
  const wordmark = (width = 120) => `<svg class="tk-svg tk-word" width="${width}" height="${(width * .3).toFixed(1)}" viewBox="0 0 120 36" aria-hidden="true"><rect x="58" y="6" width="60" height="28" rx="9" fill="${C.ink}"/><rect x="58" y="2.5" width="59" height="28" rx="9" fill="${C.pink}" stroke="${C.ink}" stroke-width="2.2"/><g font-size="26" fill="${C.ink}" stroke="${C.ink}" stroke-width=".36" stroke-linejoin="round"><text x="1" y="26" textLength="55">TRIP</text><text x="87.5" y="26" text-anchor="middle">LOG</text></g></svg>`;

  // Section heading with one quiet link on the right.
  const more = (label, action, extra = '') => `<button type="button" class="tk-btn tk-more" data-rd-action="${action}" ${extra}><span>${esc(label)}</span>${ic('right', 15, '', 'sub')}</button>`;
  const heading = (title, right = '', id = '') => `<div class="tk-heading"><h2${id ? ` id="${id}"` : ''}>${esc(title)}</h2>${right}</div>`;
  const dashed = (label, action, extra = '') => `<button type="button" class="tk-btn tk-dashed" data-rd-action="${action}" ${extra}>${ic('plus', 19)}<span>${esc(label)}</span></button>`;

  // Approximate advance widths keep figures inside their paper shapes before
  // the fonts are measured: digits, separators and Hangul differ clearly.
  const advance = (value, size) => [...String(value)].reduce((sum, char) => sum + (/[,.\s:]/.test(char) ? .29 : /[\u3131-\ud7a3]/.test(char) ? .95 : .6), 0) * size;

  // Today's budget is one bill. Its full width is the day's budget and the
  // torn-off part is what was spent, in proportion.
  function budgetBill(width, { perDay, spent, left, icons = [], id = 'budget' }) {
    const big = width >= 440, w = Math.round(width), h = big ? 108 : 96, r = 14, teeth = 8, depth = 5, gap = 9, step = (h - 1.5) / teeth, R = w - .75, B = h - .75;
    const over = left < 0, whole = spent <= 0 && !over, leftText = formatWon(Math.abs(Math.round(left))), spentText = formatWon(Math.round(spent));
    const needRight = Math.max(advance(spentText, 16) + depth + 24, 70);
    let size = big ? 42 : w < 320 ? 25 : 32;
    while (size > 18 && 18 + advance(leftText, size) + 10 + gap + needRight > w) size--;
    const needLeft = 18 + advance(leftText, size) + 8;
    const x = Math.round(Math.min(w - gap - needRight, Math.max(needLeft, (w - gap) * (perDay > 0 ? Math.max(0, left) / perDay : 0)))), g = x + gap;
    const tear = (start, up) => Array.from({ length: teeth }, (_, index) => { const k = up ? teeth - index - 1 : index + 1; return `L${(start + (k % 2 ? depth : 0)).toFixed(1)} ${(.75 + k * step).toFixed(1)}`; }).join('');
    const full = `M${r} .75H${w - r}Q${R} .75 ${R} ${r}V${h - r}Q${R} ${B} ${w - r} ${B}H${r}Q.75 ${B} .75 ${h - r}V${r}Q.75 .75 ${r} .75z`;
    const bill = whole ? full : `M${r} .75H${x}${tear(x)}H${r}Q.75 ${B} .75 ${h - r}V${r}Q.75 .75 ${r} .75z`;
    const gone = over ? full : `M${g} .75H${w - r}Q${R} .75 ${R} ${r}V${h - r}Q${R} ${B} ${w - r} ${B}H${g}${tear(g, true)}z`;
    const clip = `tk-bill-${id}`, seal = big ? 28 : 22, cx = whole ? w - 58 : big ? x - 34 : x + 2, cy = h / 2;
    const label = `하루 예산 ${formatWon(Math.round(perDay))} 중 ${spentText} 지출, ${leftText} ${over ? '초과' : '남음'}`;
    return `<div class="tk-bill" style="width:${w}px;height:${h + 36}px" role="img" aria-label="${esc(label)}"><svg class="tk-svg" width="${w}" height="${h + 4}" viewBox="0 0 ${w} ${h + 4}" fill="none" aria-hidden="true"><defs><clipPath id="${clip}"><path d="${bill}"/></clipPath></defs>
      ${whole ? '' : `<path d="${gone}" fill="${over ? C.pinkL : C.wash}" stroke="${C.sub}" stroke-width="1.5" stroke-dasharray="4 4" stroke-linejoin="round"/>`}
      ${over ? '' : `<path d="${bill}" transform="translate(0 4)" fill="${C.ink}" stroke="${C.ink}" stroke-width="1.5" stroke-linejoin="round"/><path d="${bill}" fill="${C.mint}"/>
      <g clip-path="url(#${clip})"><g stroke="#6CC79C" stroke-width="1.5">${[30, 20, 10].map(q => `<circle cx="${cx}" cy="${cy}" r="${seal + q}"/>`).join('')}<circle cx="${cx}" cy="${cy}" r="${seal}" fill="#BDEED6"/>${big ? `<path d="M${cx - 13} ${cy - 11}l6.5 22 6.5-19 6.5 19 6.5-22M${cx - 17} ${cy - 2}h34M${cx - 17} ${cy + 4}h34" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>` : ''}</g><path d="M${whole ? w - 7.5 : w} 7.500H${r + 1}Q7.5 7.5 7.5 ${r + 1}V${h - r - 1}Q7.5 ${h - 7.5} ${r + 1} ${h - 7.5}H${whole ? w - 7.5 : w}${whole ? 'z' : ''}" stroke="${C.ink}" stroke-width="1.2" opacity=".45"/></g>
      <path d="${bill}" stroke="${C.ink}" stroke-width="1.5" stroke-linejoin="round"/>`}</svg>
      <div class="tk-bill-left${over ? ' is-over' : ''}" style="height:${h}px"><span>${over ? '초과' : '남은 돈'}</span><b class="tk-num" style="font-size:${size}px;line-height:${size + 6}px">${leftText}</b></div>
      ${whole ? '' : `<div class="tk-bill-spent" style="left:${g + depth + 9}px;height:${h}px"><span>쓴 돈</span><b>${spentText}</b>${icons.length ? `<i>${icons.slice(0, 3).map(({ icon, tone }) => ic(icon, 20, tone)).join('')}</i>` : ''}</div>`}
      <div class="tk-bill-scale" style="top:${h + 12}px"><i></i><span>${ic('sun', 20, 'yellow')}<b class="tk-num">1 DAY</b><b>${formatWon(Math.round(perDay))}</b></span><i></i></div></div>`;
  }

  // A next stop as a ticket: sky with the stop, the way there, two buttons.
  const legIcons = { walk: 'walk', car: 'car', train: 'train', bus: 'bus', flight: 'plane', etc: 'plane', none: 'route' };
  const legNames = { walk: '도보', car: '차량', train: '기차', bus: '버스', flight: '비행', etc: '비행', none: '이동' };
  const minutesText = value => value >= 60 ? `${Math.floor(value / 60)}시간${value % 60 ? ` ${value % 60}분` : ''}` : `${value}분`;
  function planTicket(width, { when, time, name, art, legs = [], depart, arrive, buttons, id = 'next' }) {
    const w = Math.round(width), sky = 128, route = legs.length > 0, foot = route ? 212 : sky, h = foot + 56, r = 16, n = 8, R = w - .75, B = h - .75;
    const d = `M${r} .75H${w - r}Q${R} .75 ${R} ${r}V${foot - n}a${n} ${n} 0 0 0 0 ${2 * n}V${h - r}Q${R} ${B} ${w - r} ${B}H${r}Q.75 ${B} .75 ${h - r}V${foot + n}a${n} ${n} 0 0 0 0-${2 * n}V${r}Q.75 .75 ${r} .75z`;
    const shown = legs.length > 5 ? [{ trans: 'none', duration: legs.reduce((sum, leg) => sum + leg.duration, 0) }] : legs;
    const span = w - 51, weights = shown.map(leg => Math.sqrt(Math.max(1, leg.duration))), sum = weights.reduce((a, b) => a + b, 0), floor = Math.min(62, span / Math.max(1, shown.length));
    let widths = weights.map(value => Math.max(floor, span * value / sum));
    const extra = widths.reduce((a, b) => a + b, 0) - span, roomy = widths.reduce((a, b) => a + b - floor, 0);
    if (extra > 0 && roomy > 0) widths = widths.map(value => value - extra * (value - floor) / roomy);
    let x = 25.5;
    const stops = [x], track = shown.map((leg, index) => {
      const from = x, wide = widths[index]; x += wide; stops.push(x);
      const walk = leg.trans === 'walk';
      return `<span class="tk-leg" style="left:${from.toFixed(1)}px;width:${wide.toFixed(1)}px">${ic(legIcons[leg.trans] || 'route', 20, walk ? '' : 'orange')}${minutesText(leg.duration)}</span><i class="tk-leg-line${walk ? ' is-walk' : ''}" style="left:${(from + 8).toFixed(1)}px;width:${(wide - 16).toFixed(1)}px"></i>`;
    }).join('');
    const routeLabel = `${depart} 출발, ${shown.map(leg => `${legNames[leg.trans] || '이동'} ${minutesText(leg.duration)}`).join(', ')}, ${arrive} 도착`;
    const artWidth = Math.min(182, w * .52);
    return `<div class="tk-ticket" style="width:${w}px;height:${h + 4}px"><svg class="tk-svg" width="${w}" height="${h + 4}" viewBox="0 0 ${w} ${h + 4}" aria-hidden="true"><defs><clipPath id="tk-ticket-${id}"><path d="${d}"/></clipPath></defs><path d="${d}" transform="translate(0 4)" fill="${C.ink}"/><path d="${d}" fill="#fff"/><g clip-path="url(#tk-ticket-${id})"><path d="M0 0h${w}v${sky}H0z" fill="${C.skyL}"/><g stroke="${C.ink}" stroke-width="1.5" stroke-linejoin="round"><circle cx="${w - 162}" cy="40" r="17" fill="${C.yellow}"/><path d="M${w - 44} 36h25a6 6 0 0 0-2.8-11.5 9.7 9.7 0 0 0-18-1.300A6.5 6.5 0 0 0 ${w - 44} 36z" fill="#fff"/></g><path d="M0 ${foot}h${w / 2}v${h - foot}H0z" fill="${C.yellow}"/>${route ? `<path d="M0 ${sky}h${w}" stroke="${C.ink}" stroke-width="1.5"/>` : ''}<path d="M${w / 2} ${foot}v${h - foot}" stroke="${C.ink}" stroke-width="1.5"/></g><path d="M${n + 5} ${foot}H${w - n - 5}" stroke="${C.ink}" stroke-width="1.5" stroke-dasharray="4 5" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${C.ink}" stroke-width="1.5"/></svg>
      <div class="tk-ticket-art" style="width:${artWidth}px;height:${sky - 4}px">${art}</div>
      <div class="tk-ticket-copy" style="max-width:${w - 36}px"><span class="tk-when">${ic('clock', 17, 'yellow')}${esc(when)}</span><b class="tk-num${time ? '' : ' is-open'}">${esc(time || '시간 미정')}</b><strong>${esc(name)}</strong></div>
      ${route ? `<div role="img" aria-label="${esc(routeLabel)}">${track}${stops.map((at, index) => `<i class="tk-stop" style="left:${(at - 7.5).toFixed(1)}px;background:${index ? index === stops.length - 1 ? C.pink : '#fff' : C.yellow}"></i>`).join('')}<span class="tk-ticket-time is-from"><b class="tk-num">${esc(depart)}</b> 출발</span><span class="tk-ticket-time is-to"><b class="tk-num">${esc(arrive)}</b> 도착</span></div>` : ''}
      <div class="tk-ticket-actions" style="top:${foot}px">${buttons}</div></div>`;
  }

  // Transport is a boarding pass, a stay is a building at night.
  const transportIcons = { flight: 'plane', train: 'train', subway: 'train', bus: 'bus', ferry: 'ticket', car: 'car', taxi: 'taxi', other: 'ticket' };
  function terminal(value) {
    const raw = String(value || '').trim(), code = raw.match(/(?:^|[^A-Za-z])([A-Z]{3})(?=$|[^A-Za-z])/)?.[1] || '';
    return code ? { main: code, sub: raw.replace(code, '').replace(/[()[\]·,\-/]/g, ' ').replace(/\s+/g, ' ').trim() } : { main: raw, sub: '' };
  }
  function boardingPass(width, height, { kind, from, to, title, number, date, time, attributes = '', label, id }) {
    const big = width >= 440, w = Math.round(width), h = height, r = 14, n = 8, stub = big ? 128 : w < 320 ? 88 : 104, k = w - stub, R = w - .75, B = h - .75, mid = k / 2, arc = big ? 62 : w < 320 ? 28 : 38;
    const d = `M${r} .75H${k - n}a${n} ${n} 0 0 0 ${2 * n} 0H${w - r}Q${R} .75 ${R} ${r}V${h - r}Q${R} ${B} ${w - r} ${B}H${k + n}a${n} ${n} 0 0 0-${2 * n} 0H${r}Q.75 ${B} .75 ${h - r}V${r}Q.75 .75 ${r} .75z`;
    const route = from && to, icon = transportIcons[kind] || 'ticket', side = mid - arc - 24;
    const place = (value, where) => {
      const row = terminal(value), code = /^[A-Z]{3}$/.test(row.main), size = code ? Math.min(big ? 38 : w < 320 ? 25 : 31, Math.floor(side / 1.86)) : Math.max(14, Math.min(big ? 28 : 22, Math.floor(side / Math.max(1, row.main.length * .98))));
      return `<span class="tk-terminal is-${where}" style="width:${side.toFixed(0)}px;top:${h / 2 - 28}px"><b class="${code ? 'tk-num' : ''}" style="font-size:${size}px">${esc(row.main)}</b>${row.sub ? `<small>${esc(row.sub)}</small>` : ''}</span>`;
    };
    return `<button type="button" class="tk-btn tk-pass" style="width:${w}px;height:${h + 4}px" ${attributes} aria-label="${esc(label)}"><svg class="tk-svg" width="${w}" height="${h + 4}" viewBox="0 0 ${w} ${h + 4}" fill="none" aria-hidden="true" stroke="${C.ink}" stroke-width="1.5"><defs><clipPath id="tk-pass-${id}"><path d="${d}"/></clipPath></defs><path d="${d}" transform="translate(0 4)" fill="${C.ink}" stroke="none"/><path d="${d}" fill="#fff"/><g clip-path="url(#tk-pass-${id})"><path d="M${k} 0H${w}V${h}H${k}z" fill="${C.sky}" stroke="none"/></g><path d="M${k} ${n + 5}V${h - n - 5}" stroke-dasharray="4 5" stroke-linecap="round"/><path d="${d}"/>${route ? `<path d="M${mid - arc} ${h / 2 + 2}Q${mid} ${h / 2 - 44} ${mid + arc} ${h / 2 + 2}" stroke-dasharray="4 5" stroke-linecap="round"/><circle cx="${mid - arc}" cy="${h / 2 + 2}" r="4" fill="${C.yellow}"/><circle cx="${mid + arc}" cy="${h / 2 + 2}" r="4" fill="${C.pink}"/>` : ''}</svg>
      <span class="tk-pass-main" style="width:${k}px;height:${h}px">${route ? `${place(from, 'from')}${place(to, 'to')}<i class="tk-pass-icon${icon === 'plane' ? ' is-plane' : ''}" style="left:${mid - 16}px;top:${h / 2 - 37}px">${ic(icon, 26, 'sky')}</i>${number ? `<span class="tk-pass-number" style="left:${mid - 46}px;top:${h / 2 + 11}px">${esc(number)}</span>` : ''}` : `<span class="tk-pass-title">${tile(icon, 'skyL', 46, 13)}<b>${esc(title)}</b></span>`}</span>
      <span class="tk-pass-stub" style="width:${stub}px;height:${h}px"><b class="tk-num">${esc(date)}</b>${time ? `<span>${ic('clock', 18, 'white')}${esc(time)}</span>` : ''}</span></button>`;
  }
  function stayCard(width, height, { title, period, nights, now = 0, attributes = '', label }) {
    const w = Math.round(width), h = height, s = width >= 440 ? 150 : w < 320 ? 96 : 118, x = s / 2 - 35, lit = [1, 0, 1, 1, 1, 0, 0, 1, 1];
    const fits = nights > 0 && 34 + (nights - 1) * 34 <= w - s - 32;
    const moons = fits ? Array.from({ length: nights }, (_, index) => { const night = index + 1; return night === now ? `<i class="is-now">${ic('moon', 21, 'white')}</i>` : night < now ? `<i class="is-done">${ic('check', 16)}</i>` : `<i>${ic('moon', 16, '', 'sub')}</i>`; }).join('')
      : nights > 0 ? `<i class="${now > nights ? 'is-done' : now ? 'is-now' : ''}">${now > nights ? ic('check', 16) : ic('moon', now ? 21 : 16, now ? 'white' : '')}</i><b>${now && now <= nights ? `${now} / ${nights}` : nights}</b>` : '';
    return `<button type="button" class="tk-btn tk-stay" style="width:${w}px;height:${h}px" ${attributes} aria-label="${esc(label)}"><svg class="tk-svg" width="${s}" height="${h}" viewBox="0 0 ${s} ${h}" fill="none" aria-hidden="true" stroke="${C.ink}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M0 0h${s}v${h}H0z" fill="${C.lilac}" stroke="none"/><path d="M${s - 17} 9a8.5 8.5 0 1 0 6 14.5 8 8 0 0 1-6-14.500z" fill="${C.yellow}"/><path d="M14 20v6M11 23h6M${x + 22} 11v5M${x + 19.5} 13.500h5" stroke="#fff"/><path d="M${x - 14} ${h}V66h16v${h - 66}z" fill="${C.sky}"/><path d="M${x + 58} ${h}V74h16v${h - 74}z" fill="${C.mint}"/><path d="M${x} ${h}V36h60v${h - 36}z" fill="#fff"/><path d="M${x - 4} 29h68v8h-68z" fill="${C.pink}"/>${lit.map((on, index) => `<rect x="${x + 8 + index % 3 * 16.5}" y="${44 + Math.floor(index / 3) * 14}" width="11" height="9" rx="1.5" fill="${on ? C.yellow : '#C9D3E6'}"/>`).join('')}<path d="M${x + 21} ${h}V94h18v${h - 94}z" fill="${C.orange}"/><path d="M${x + 14} 87h32l4 8h-40z" fill="${C.pink}"/><path d="M${x - 24} ${h + 2}c-1-9 8-14 15-9 4-6 15-4 16 9zM${x + 48} ${h + 2}c0-12 11-14 15-8 6-6 17-1 16 8z" fill="#63B957"/><path d="M${s - .75} 0v${h}"/></svg>
      <span class="tk-stay-copy"><b>${esc(title)}</b><span>${ic('cal', 19, 'yellow')}${esc(period)}</span>${moons ? `<span class="tk-nights">${moons}</span>` : ''}</span></button>`;
  }

  // The whole suitcase is what was spent; each packed cell is one category.
  function suitcase(width, shares, { height = 0, bare = false, share = false } = {}) {
    const rows = shares.filter(row => row.amount > 0), w = Math.round(width), H = height || (width >= 440 ? 166 : 154), top = 17, edge = 9, W = w - 2 * edge, inner = H - 2 * edge, gap = 4;
    const total = rows.reduce((sum, row) => sum + row.amount, 0);
    if (!total) return '';
    const percent = row => row.amount / total < .0005 ? '<0.1%' : `${(row.amount / total * 100).toFixed(1)}%`;
    const [first, second, ...rest] = rows, box = [];
    if (!second) box.push([first, 0, 0, W, inner]);
    else {
      const w1 = W * first.amount / total, w2 = W - w1, restSum = rest.reduce((sum, row) => sum + row.amount, 0), h2 = inner * second.amount / (second.amount + restSum), h3 = inner - h2;
      box.push([first, 0, 0, w1, inner], [second, w1, 0, w2, h2]);
      if (rest.length < 3) { let x = w1; rest.forEach(row => { const wide = w2 * row.amount / restSum; box.push([row, x, h2, wide, h3]); x += wide; }); }
      else {
        const [third, fourth, ...tail] = rest, wide = w2 * third.amount / restSum, right = w2 - wide, tailSum = tail.reduce((sum, row) => sum + row.amount, 0), high = h3 * fourth.amount / (fourth.amount + tailSum);
        box.push([third, w1, h2, wide, h3], [fourth, w1 + wide, h2, right, high]);
        let x = w1 + wide; tail.forEach(row => { const cell = right * row.amount / tailSum; box.push([row, x, h2 + high, cell, h3 - high]); x += cell; });
      }
    }
    const cells = box.map(([row, x, y, bw, bh]) => {
      const kind = category(row.name), roomy = bw > 84 && bh > 56, named = bw > 50 && bh > 24, last = x + bw > W - 1 && y + bh > inner - 1;
      return `<i class="${roomy ? 'is-roomy' : ''}" style="left:${(x + gap / 2).toFixed(1)}px;top:${(y + gap / 2).toFixed(1)}px;width:${Math.max(1, bw - gap).toFixed(1)}px;height:${Math.max(1, bh - gap).toFixed(1)}px;background:${C[kind.tone]};border-radius:${roomy ? 9 : named ? 7 : 3}px${last ? ';border-bottom-right-radius:10px' : ''}">${!named ? '' : share && roomy ? `<span class="tk-case-share"><span>${ic(kind.icon, 23, 'white')}${esc(row.name)}</span><b style="font-size:${bw > 130 ? 30 : 23}px;line-height:${bw > 130 ? 36 : 28}px">${esc(percent(row))}</b></span>` : `${ic(kind.icon, roomy ? 26 : 17, 'white')}<span>${esc(row.name)}</span>`}</i>`;
    }).join('');
    const m = w / 2, base = top + H;
    return `<div class="tk-case" style="width:${w}px;height:${base + 9}px" role="img" aria-label="${esc(`여행 경비 비율, ${rows.map(row => `${row.name} ${percent(row)}`).join(', ')}`)}"><svg class="tk-svg" width="${w}" height="${base + 9}" viewBox="0 0 ${w} ${base + 9}" fill="none" aria-hidden="true" stroke="${C.ink}" stroke-width="1.5" stroke-linejoin="round"><path d="M34 ${base - 3}h26v7a4 4 0 0 1-4 4H38a4 4 0 0 1-4-4zM${w - 60} ${base - 3}h26v7a4 4 0 0 1-4 4h-18a4 4 0 0 1-4-4z" fill="${C.ink}"/><path d="M${m - 40} ${top + 2}V9a8 8 0 0 1 8-8h64a8 8 0 0 1 8 8v${top - 7}h-9V13a4 4 0 0 0-4-4h-54a4 4 0 0 0-4 4v${top - 11}z" fill="${C.orange}"/><rect x=".75" y="${top}" width="${w - 1.5}" height="${H - .75}" rx="18" fill="${C.yellow}"/><rect x="${edge - 1}" y="${top + edge - 1}" width="${W + 2}" height="${inner + 1.25}" rx="12" fill="#fff"/></svg><div style="left:${edge}px;top:${top + edge}px;width:${W}px;height:${inner}px">${cells}</div></div>
      ${bare ? '' : `<div class="tk-case-legend" style="--case-columns:${rows.length}">${rows.map(row => { const kind = category(row.name); return `<button type="button" class="tk-btn" data-rd-action="cost-category" data-category="${esc(row.name)}" aria-label="${esc(`${row.name} ${percent(row)}, ${formatWon(Math.round(row.amount))}, 지출 보기`)}"><i style="background:${C[kind.tone]}">${ic(kind.icon, 20, 'white')}</i><span>${esc(row.name)}</span><b>${esc(percent(row))}</b></button>`; }).join('')}</div>`}`;
  }

  // A hardcover travel book: city poster above, trip name on the cover below.
  const covers = Object.freeze({ pink: ['#F6A5C3', '#DD7FA3'], sky: ['#8FCDF0', '#5FA9D4'], mint: ['#8FD9B4', '#5DB389'], lilac: ['#BCABF0', '#927FD3'], orange: ['#FFB777', '#E08F48'], yellow: ['#FFDC45', '#DDB51E'], gray: ['#C3CAD6', '#97A1B2'] });
  const sunrays = Array.from({ length: 9 }, (_, index) => {
    const from = (index * 40 - 8) * Math.PI / 180, at = angle => `${(88 + 260 * Math.cos(angle)).toFixed(0)} ${(118 + 260 * Math.sin(angle)).toFixed(0)}`;
    return `M88 118L${at(from)}L${at(from + .3)}z`;
  }).join('');
  const coverWord = value => [...String(value)].reduce((sum, char) => sum + (/[\u3131-\ud7a3]/.test(char) ? .95 : /[\s.,]/.test(char) ? .34 : .64), 0);
  const picture = (source, attributes = '') => `<img src="${esc(source.mobileSrc || source.src)}" data-trip-scene data-scene-fallback="${esc(source.fallbackSrc || '')}" data-scene-universal="${esc(source.universalSrc || '')}" alt="" decoding="async" ${attributes}>`;
  function passportCover({ color = 'pink', width = 164, city, name, date = '', state = '', art }) {
    const k = width / 164, height = Math.round(width * 1.42), wide = (width - 5 * k).toFixed(1), high = (height - 6 * k).toFixed(1), [face_, spine] = covers[color] || covers.gray, p = value => +(value * k).toFixed(1);
    const size = Math.min(27, 131 / Math.max(1, coverWord(city)));
    return `<span class="tk-book" aria-hidden="true" style="width:${width}px;height:${height}px;--book:${face_};--spine:${spine}">
      <span class="tk-book-shade" style="inset:${p(7)}px ${p(-2)}px ${p(-3)}px ${p(9)}px;border-radius:${p(5)}px ${p(13)}px ${p(13)}px ${p(5)}px"></span>
      <span class="tk-book-pages" style="inset:${p(4)}px 0 0 ${p(4)}px;border-radius:${p(5)}px ${p(12)}px ${p(12)}px ${p(5)}px;background:repeating-linear-gradient(90deg,#fff 0 ${p(1.6)}px,#d5dae3 ${p(1.6)}px ${p(2.2)}px)"></span>
      <span class="tk-book-cover" style="width:${wide}px;height:${high}px;border-radius:${p(6)}px ${p(14)}px ${p(14)}px ${p(6)}px">
        <svg class="tk-svg" width="${wide}" height="${high}" viewBox="0 0 159 227" preserveAspectRatio="none"><path d="${sunrays}" fill="#fff" opacity=".2"/></svg>
        ${art ? picture(art, `class="tk-book-art" style="right:${p(-3)}px;bottom:${p(-4)}px;width:${p(149)}px;height:${p(186)}px"`) : ''}
        <b class="tk-num" style="left:${p(22)}px;top:${p(12)}px;font-size:${(size * k).toFixed(1)}px;line-height:${p(27)}px">${esc(city)}</b>
        <span class="tk-book-fade" style="height:${p(68)}px"></span>
        ${date ? `<span class="tk-book-date" style="left:${p(20)}px;top:${p(41)}px;gap:${p(4)}px;font-size:${Math.max(12, p(13.5))}px;line-height:${p(18)}px">${ic('cal', Math.max(14, p(17)), 'white')}${esc(date)}</span>` : ''}
        <span class="tk-book-spine" style="width:${p(13)}px"></span><span class="tk-book-stitch" style="left:${p(6)}px;border-left-width:${Math.max(1, 1.5 * k).toFixed(1)}px"></span>
        <span class="tk-book-name tk-num" style="left:${p(21)}px;right:${p(8)}px;bottom:${p(11)}px;font-size:${Math.max(13, p(18))}px;line-height:${p(24)}px">${esc(name)}</span></span>
      ${state ? `<span class="tk-book-state tk-num" style="right:${p(-5)}px;bottom:${p(48)}px;font-size:${p(15)}px;line-height:${p(23)}px;padding:0 ${p(9)}px;border-radius:${p(14)}px">${state}</span>` : ''}</span>`;
  }
  // Trip length: one moon for the nights, one sun for the days.
  const nightsDays = (nights, size = 18, font = 15) => `<span class="tk-span" style="font-size:${font}px" role="img" aria-label="${nights}박 ${nights + 1}일"><span>${ic('moon', size, 'yellow')}${nights}</span><span>${ic('sun', size, 'yellow')}${nights + 1}</span></span>`;
  const check = (on, size = 26) => `<i class="tk-check${on ? ' is-on' : ''}" style="width:${size}px;height:${size}px" aria-hidden="true">${on ? ic('check', Math.round(size * .68)) : ''}</i>`;
  const toggle = on => `<i class="tk-toggle${on ? ' is-on' : ''}" aria-hidden="true"><i></i></i>`;
  // A horizontal ticket; the stub right of the perforation is yellow.
  function stubTicket(w, h, x) {
    const r = 14, n = 9, R = w - .75, B = h - .75;
    const d = `M${r} .75H${x - n}A${n} ${n} 0 0 0 ${x + n} .75H${w - r}Q${R} .75 ${R} ${r}V${h - r}Q${R} ${B} ${w - r} ${B}H${x + n}A${n} ${n} 0 0 0 ${x - n} ${B}H${r}Q.75 ${B} .75 ${h - r}V${r}Q.75 .75 ${r} .75z`;
    const stub = `M${x} ${n}A${n} ${n} 0 0 0 ${x + n} .75H${w - r}Q${R} .75 ${R} ${r}V${h - r}Q${R} ${B} ${w - r} ${B}H${x + n}A${n} ${n} 0 0 0 ${x} ${h - n}z`;
    return `<svg class="tk-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" aria-hidden="true"><path d="${d}" fill="#fff"/><path d="${stub}" fill="${C.yellow}"/><path d="${d}" stroke="${C.ink}" stroke-width="1.5"/><path d="M${x} ${n + 5}V${h - n - 5}" stroke="${C.ink}" stroke-width="1.5" stroke-dasharray="3 5" stroke-linecap="round"/></svg>`;
  }

  // Paper with a torn lower edge, used by the printed receipt.
  function receiptPaper(width, height) {
    const n = Math.round(width / 13), s = width / n; let d = `M.75 10Q.75 .75 10 .75H${width - 10}Q${width - .75} .75 ${width - .75} 10V${height - 8}`;
    for (let index = n; index > 0; index--) d += `L${(index * s - s / 2).toFixed(1)} ${height - 1}L${Math.max(.75, (index - 1) * s).toFixed(1)} ${height - 8}`;
    return `<svg class="tk-svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" aria-hidden="true"><path d="${d}z" fill="#fff" stroke="${C.ink}" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
  }
  // Days read as 11.3; another year is written out as 27.4.3.
  function shortDate(value, year = '') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return '';
    const [y, m, d] = value.split('-');
    return `${year && y !== year ? `${y.slice(2)}.` : ''}${Number(m)}.${Number(d)}`;
  }
  window.TripLog.register('ui.kit', Object.freeze({
    C, ic, tile, category, categoryTile, face, faces, faceTones, toneAt, setMe, tone, passport, wordmark, more, heading, dashed, advance,
    budgetBill, planTicket, boardingPass, stayCard, suitcase, receiptPaper, shortDate, minutesText, legNames,
    coverColors, covers, coverWord, picture, passportCover, nightsDays, check, toggle, stubTicket,
  }));
})();
