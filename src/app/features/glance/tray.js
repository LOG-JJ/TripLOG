(() => {
  'use strict';
  // The parts under the timetable. Each one is drawn at a given width, so a
  // phone, a tablet and a desk share them.
  const K = window.TripLog.ui.kit, { C, ic } = K, { text } = window.TripLog.ui.markup, G = window.TripLog.features.glance.model;
  const n1 = value => Math.round(value * 10) / 10;
  const ART = 'src/assets/glance/';
  const SHARED = { 'add-plan': 'src/assets/quick-add/plan.webp', 'add-booking': 'src/assets/quick-add/booking.webp', 'add-expense': 'src/assets/quick-add/expense.webp', 'add-receipt': 'src/assets/quick-add/receipt.webp' };
  const art = (name, w, h = w, style = '') => `<img src="${SHARED[name] || `${ART}${name}.webp`}" alt="" width="${n1(w)}" height="${n1(h)}" style="object-fit:contain;${style}" decoding="async">`;
  let serial = 0;
  const unit = (value, size) => `<span class="w7 gl-unit" style="font-size:${Math.round(size * .6)}px">${value}</span>`;
  // Big figures with small units.
  const hours = (value, size = 22) => { const h = Math.floor(value / 60), m = value % 60; return `<span class="disp nw" style="font-size:${size}px;line-height:${Math.round(size * 1.25)}px">${h ? h + unit('시간', size) : ''}${m || !h ? m + unit('분', size) : ''}</span>`; };
  const spoken = value => { const h = Math.floor(value / 60), m = value % 60; return `${h ? `${h}시간` : ''}${m ? `${h ? ' ' : ''}${m}분` : ''}` || '0분'; };
  const man = value => { const v = Math.round(value), a = Math.abs(v); return a >= 1e8 ? `${+(v / 1e8).toFixed(1)}억` : a >= 1e4 ? `${+(v / 1e4).toFixed(a >= 1e6 ? 0 : 1)}만` : v.toLocaleString('ko-KR'); };

  const layer = (mode, total) => `<div class="row btw g8 px16 pt16"><div class="row gl-pick no" role="tablist" aria-label="겹쳐 볼 것">${[['move', '이동', 'train', 'sky'], ['money', '쓴 돈', 'coin', 'yellow']].map(([id, label, icon, tone]) => `<button type="button" class="btn g6 f15 w7 nw" role="tab" data-gl="layer" data-value="${id}" aria-selected="${mode === id}">${ic(icon, 20, tone)}${label}</button>`).join('')}</div>${total}</div>`;

  function rails(view, w, { rh = 42 } = {}) {
    const max = Math.max(1, ...view.days.map(day => day.move)), long = view.days.length > 7, side = long ? 48 : 24, R = Math.round(w - side - 84), days = long ? view.days.filter(day => day.move || day.today) : view.days, dense = days.length > 9 ? 34 : rh;
    // On a long trip a weekday is not enough, and days without a ride only add rows.
    if (!days.length) return '<p class="c-sub f15">이동 기록 없음</p>';
    return `<div class="gl-rails" role="list" aria-label="날마다 이동 시간">${days.map(day => {
      const L = day.move ? Math.max(30, Math.round(R * day.move / max)) : 0, now = day.today;
      return `<div class="row" role="listitem" aria-label="${day.month}월 ${day.day}일 ${day.weekday}요일 ${day.move ? spoken(day.move) : '이동 기록 없음'}" style="height:${dense}px"><span class="no f15 ${now ? 'w8' : 'w6 c-sub'}" style="width:${side}px">${day.weekday}${long ? ` <span class="num">${day.day}</span>` : ''}</span><span class="rel no" style="width:${R}px;height:30px"><svg class="tk-svg abs l0 t0" width="${R}" height="30" viewBox="0 0 ${R} 30" aria-hidden="true"><path d="M0 15H${R}" stroke="${C.gray}" stroke-width="2" stroke-dasharray="1 7" stroke-linecap="round"/>${L ? `<path d="M0 15H${Math.max(0, L - 20)}" stroke="#7C89A3" stroke-width="2.5"/><path d="${Array.from({ length: Math.max(0, Math.floor((L - 26) / 8)) }, (_, k) => `M${3 + k * 8} 10.5v9`).join('')}" stroke="#7C89A3" stroke-width="2.5"/>` : ''}</svg>${L ? `<span class="abs row ctr b ${now ? 'bg-yellow' : 'bg-sky'}" style="left:${L - 30}px;top:0;width:30px;height:30px;border-radius:50%">${ic('train', 19, 'white')}</span>` : ''}</span><span class="grow tr f14 ${now ? 'w8' : 'w7'} num nw">${day.move ? spoken(day.move) : '–'}</span></div>`;
    }).join('')}</div>`;
  }

  // Money by day: a stack of coins per day, with the daily budget as a line.
  const GOLD = '#F0BC1F', JIT = [0, 2, -1.5, 1.5, -2, .5, 2, -1, 1, -2, 0, 1.5];
  function pile(x, y, h, rx) {
    const count = Math.max(1, Math.round(h / 9)), t = h / count, ry = rx * .27;
    return Array.from({ length: count }, (_, i) => {
      const cx = n1(x + JIT[i % 12]), top = n1(y - (i + 1) * t), l = n1(cx - rx), edge = Math.max(.5, n1(t - 3.5));
      return `<path d="M${l} ${top}v${n1(t)}a${rx} ${n1(ry)} 0 0 0 ${2 * rx} 0v-${n1(t)}" fill="${GOLD}"/><path d="M${n1(cx - rx * .55)} ${n1(top + ry * .9 + 2)}v${edge}M${cx} ${n1(top + ry + 2)}v${edge}M${n1(cx + rx * .55)} ${n1(top + ry * .9 + 2)}v${edge}" stroke-width="1.2"/><ellipse cx="${cx}" cy="${top}" rx="${rx}" ry="${n1(ry)}" fill="${C.yellow}"/>${i === count - 1 ? `<ellipse cx="${cx}" cy="${top}" rx="${n1(rx * .66)}" ry="${n1(ry * .6)}" fill="${GOLD}" stroke-width="1.2"/>` : ''}`;
    }).join('');
  }
  // rows: [{ weekday, day, amount, today, ahead }]
  function money(rows, w0, { max = 104, perDay = 0 } = {}) {
    const each = Math.max(46, (w0 - 20) / Math.max(1, rows.length)), w = Math.max(w0, Math.ceil(each * rows.length + 20)), S = max + 58, low = 40, h = S + low + 4, H = h - 4, R = w - 1, r = 16, X = i => 10 + each * (i + .5), base = S - 15;
    const peak = Math.max(1, perDay, ...rows.map(row => row.amount)), k = max / peak, line = perDay > 0 ? base - perDay * k : 0, rx = n1(Math.min(25, each * .36)), id = `glmny${++serial}`;
    const d = `M${r + 1} 1H${R - r}a${r} ${r} 0 0 1 ${r} ${r}V${H - r}a${r} ${r} 0 0 1-${r} ${r}H${r + 1}a${r} ${r} 0 0 1-${r}-${r}V${r + 1}a${r} ${r} 0 0 1 ${r}-${r}z`;
    const spokenRows = rows.map(row => `${row.weekday} ${formatWon(Math.round(row.amount))}`).join(', ');
    return `<div class="${w > w0 ? 'gl-swipe-x' : ''}"${w > w0 ? ` tabindex="0" data-gl-near="${Math.round(X(Math.max(0, rows.findIndex(row => row.today))))}"` : ''} role="group" aria-label="날마다 쓴 돈"><div class="rel" style="width:${w}px;height:${h}px" role="img" aria-label="${text(spokenRows)}${perDay > 0 ? `, 하루 예산 ${text(formatWon(Math.round(perDay)))}` : ''}"><svg class="tk-svg abs l0 t0" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" stroke="${C.ink}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs><path d="${d}" transform="translate(0 3)" fill="${C.ink}" stroke="none"/><path d="${d}" fill="#fff" stroke="none"/><g clip-path="url(#${id})"><path d="M0 0h${w}v${S}H0z" fill="${C.mintL}" stroke="none"/><path d="M0 ${base - 4}h${w}v${S - base + 4}H0z" fill="${C.mint}" stroke="none"/><path d="M0 ${S}h${w}" stroke-width="1.6"/></g>${line ? `<path d="M12 ${n1(line)}H${w - 12}" stroke-width="2" stroke-dasharray="1 6"/>` : ''}${rows.map((row, i) => row.amount > 0 ? pile(X(i), base, Math.max(5, row.amount * k), rx) : `<ellipse cx="${n1(X(i))}" cy="${base - 3}" rx="${rx}" ry="${n1(rx * .27)}" fill="#fff" stroke-dasharray="4 4"/>`).join('')}<path d="${d}" stroke-width="1.6"/></svg>
      ${rows.map((row, i) => row.amount > 0 ? `<span class="abs disp tc nw" style="left:${n1(X(i) - each / 2)}px;width:${n1(each)}px;top:${Math.max(4, Math.round(base - Math.max(5, row.amount * k) - rx * .27 - 24))}px;font-size:${each < 56 ? 15 : 18}px;line-height:22px">${man(row.amount)}</span>` : '').join('')}${line ? `<span class="abs row g6 bg-white b nw" style="right:12px;top:${Math.max(4, Math.round(line - 14))}px;height:28px;border-radius:14px;padding:0 11px"><span class="f13 w7">1 DAY</span><span class="disp f16">${man(perDay)}</span></span>` : ''}
      <div class="abs row l0" style="top:${S}px;width:${w}px;height:${low}px;padding:0 10px">${rows.map(row => `<span class="row ctr no" style="width:${n1(each)}px"><span class="row ctr f14 ${row.today ? 'w8 bg-yellow b' : row.ahead ? 'w7 c-sub' : 'w7'}" style="width:28px;height:28px;border-radius:50%">${rows.length > 7 ? row.day : row.weekday}</span></span>`).join('')}</div></div></div>`;
  }

  // A white slip split by torn lines.
  function slab(w, h, count) {
    const r = 14, q = 6, R = w - 1, B = h - 4, x = Array.from({ length: count - 1 }, (_, i) => w * (i + 1) / count);
    const d = `M${r} 1${x.map(v => `H${n1(v - q)}a${q} ${q} 0 0 0 ${2 * q} 0`).join('')}H${R - r}a${r} ${r} 0 0 1 ${r} ${r}V${B - r}a${r} ${r} 0 0 1-${r} ${r}${[...x].reverse().map(v => `H${n1(v + q)}a${q} ${q} 0 0 0-${2 * q} 0`).join('')}H${r + 1}a${r} ${r} 0 0 1-${r}-${r}V${r + 1}a${r} ${r} 0 0 1 ${r}-${r}z`;
    return `<svg class="tk-svg abs t0 l0" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}" transform="translate(0 3)" fill="${C.ink}"/><path d="${d}" fill="#fff" stroke="${C.ink}" stroke-width="1.6" stroke-linejoin="round"/>${x.map(v => `<path d="M${n1(v)} 13V${B - 11}" stroke="${C.edge}" stroke-width="1.6" stroke-dasharray="4 4"/>`).join('')}</svg>`;
  }
  const slip = (w, h, cells) => `<div class="rel" style="width:${w}px;height:${h}px">${slab(w, h, cells.length)}<div class="rel row" style="height:${h - 3}px">${cells.map(cell => `<div class="no" style="width:${n1(w / cells.length)}px;height:100%">${cell}</div>`).join('')}</div></div>`;
  const paid = (w, during, before) => slip(w, 80, [['coin', 'yellow', '여행 중', during], ['ticket', 'lilac', '사전 결제', before]].map(([icon, tone, label, value]) => `<div class="col ctr" style="height:100%;align-items:center;gap:3px"><span class="row g6 f14 w7">${ic(icon, 21, tone)}${label}</span><span class="disp nw" style="font-size:${formatWon(value).length > 11 ? 17 : 21}px;line-height:26px">${text(formatWon(Math.round(value)))}</span></div>`));
  // values: number = minutes, string = as is
  const stats = (w, rows, h = 92) => slip(w, h, rows.map(([icon, tone, label, value]) => `<div class="col ctr" style="height:100%;align-items:center;gap:5px"><span class="row g5 f14 w7">${ic(icon, 21, tone)}<span>${label}</span></span>${typeof value === 'number' ? hours(value, w < 330 ? 19 : 23) : `<span class="disp" style="font-size:${w < 330 ? 19 : 23}px;line-height:29px">${text(value)}</span>`}</div>`));
  const tools = (w, rows, h = 70, size = 30) => slip(w, h, rows.map(([icon, tone, label, attributes]) => `<button type="button" class="btn col ctr w100" ${attributes} style="height:100%;gap:5px"><span class="row ctr no bg-${tone} b" style="width:${size}px;height:${size}px;border-radius:50%">${ic(icon, Math.round(size * .56), 'white')}</span><span class="${w < 330 ? 'f13' : 'f14'} w8 nw lh18">${label}</span></button>`));
  // cards: [art, label, tone, attributes]
  const acts = (cards, { h = 82, a = 42, f = 'f15' } = {}) => `<div class="gl-cols g8" style="--n:${cards.length}">${cards.map(([name, label, tone, attributes]) => `<button type="button" class="btn col b hard bg-${tone}" ${attributes} style="height:${h}px;border-radius:16px;padding:8px 0 9px;justify-content:space-between">${art(name, a)}<span class="${f} w8 lh20 nw">${label}</span></button>`).join('')}</div>`;
  const tall = (name, label, tone, attributes, { h = 112, a = [82, 78] } = {}) => `<button type="button" class="btn b hard rel hid w100 bg-${tone}" ${attributes} style="height:${h}px;border-radius:18px;align-items:flex-start;justify-content:flex-start;padding:16px"><span class="f17 w8 lh22">${label}</span><span class="abs" style="right:10px;bottom:6px">${art(name, ...a)}</span></button>`;

  // From which day and time to which, on one ticket.
  function moveTicket(w, { picture, tone, name, from, to }) {
    const h = 104, p = w < 330 ? 72 : 104, r = 16, q = 8, R = w - 1, H = h - 4, id = `glmv${++serial}`;
    const d = `M${r + 1} 1H${p - q}a${q} ${q} 0 0 0 ${2 * q} 0H${R - r}a${r} ${r} 0 0 1 ${r} ${r}V${H - r}a${r} ${r} 0 0 1-${r} ${r}H${p + q}a${q} ${q} 0 0 0-${2 * q} 0H${r + 1}a${r} ${r} 0 0 1-${r}-${r}V${r + 1}a${r} ${r} 0 0 1 ${r}-${r}z`;
    const at = ([day, time], on) => `<span class="row ctr g6 no nw ${on ? 'bg-yellow b' : 'bg-wash c-sub'}" style="height:38px;border-radius:19px;padding:0 ${w < 350 ? 8 : 12}px"><span class="f14 w8">${day}</span><span class="disp" style="font-size:${w < 350 ? 16 : 18}px;line-height:22px">${time || '미정'}</span></span>`;
    return `<div class="rel" style="width:${w}px;height:${h}px"><svg class="tk-svg abs l0 t0" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" aria-hidden="true"><defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs><path d="${d}" transform="translate(0 3)" fill="${C.ink}"/><path d="${d}" fill="#fff"/><path d="M0 0h${p}v${h}H0z" fill="${C[tone]}" clip-path="url(#${id})"/><path d="${d}" stroke="${C.ink}" stroke-width="1.6" stroke-linejoin="round"/><path d="M${p} 14V${H - 13}" stroke="${C.ink}" stroke-width="1.5" stroke-dasharray="4 5" stroke-linecap="round"/></svg><span class="abs row ctr l0 t0" style="width:${p}px;height:${H}px">${window.TripLog.features.glance.timetable.picture(picture, Math.min(88, p - 12))}</span><div class="abs col" style="left:${p + 14}px;right:12px;top:14px;gap:9px"><span class="f18 w8 lh24 cut">${text(name)}</span><span class="row btw" role="img" aria-label="${from.join(' ')}에서 ${to.join(' ')}로">${at(from)}<svg class="tk-svg no" width="${w < 350 ? 18 : 26}" height="14" viewBox="0 0 26 14" fill="none" aria-hidden="true"><path d="M2 7h20M17 2l6 5-6 5" stroke="${C.ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>${at(to, true)}</span></div></div>`;
  }

  // Sunrise over the fields, sunset over the sea, and where the sun is now.
  const LAND = .2242, CLOUD = 'M10 26a9 9 0 0 1 0-18 14 14 0 0 1 26-3 11 11 0 0 1 10 21z';
  function sun(w, info, { at = null } = {}) {
    const M = window.TripLog.features.travelCompanion.model, rise = M.minutes(info?.sunrise), set = M.minutes(info?.sunset);
    if (rise === null || set === null || set <= rise) return '';
    const length = set - rise, low = 50, lh = Math.round(w * LAND), h = lh + 98, S = h - low - 4, H = h - 4, R = w - 1, r = 16, small = w < 330, y0 = S - lh * .52, y1 = S - lh * .24, x0 = w * .195, x1 = w * .826, top = 19, id = `glsun${++serial}`;
    const X = f => x0 + (x1 - x0) * f, Y = f => { const b = y0 + (y1 - y0) * f; return b - (b - top) * Math.sqrt(Math.max(0, 1 - (2 * f - 1) ** 2)); };
    const path = (a, b) => `M${Array.from({ length: 61 }, (_, i) => a + (b - a) * i / 60).map(f => `${n1(X(f))} ${n1(Y(f))}`).join('L')}`, f = at !== null && at > rise && at < set ? (at - rise) / length : null;
    const disc = (x, y, z, fill) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${z}" fill="${fill}" stroke="${C.ink}" stroke-width="1.6"/>`, glow = (x, y, a, b) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="78" fill="${a}"/><circle cx="${n1(x)}" cy="${n1(y)}" r="50" fill="${b}"/>`;
    const d = `M${r + 1} 1H${R - r}a${r} ${r} 0 0 1 ${r} ${r}V${H - r}a${r} ${r} 0 0 1-${r} ${r}H${r + 1}a${r} ${r} 0 0 1-${r}-${r}V${r + 1}a${r} ${r} 0 0 1 ${r}-${r}z`;
    const cell = (icon, tone, label, value) => `<span class="row ctr ${small ? 'g6' : 'g8'} no" style="width:50%;height:100%">${ic(icon, small ? 23 : 26, tone)}<span class="f15 w7">${label}</span><span class="disp" style="font-size:${small ? 22 : 25}px;line-height:30px">${G.clock(value)}</span></span>`;
    return `<div class="rel" style="width:${w}px;height:${h}px" role="img" aria-label="일출 ${G.clock(rise)}, 일몰 ${G.clock(set)}, 낮 ${spoken(length)}"><svg class="tk-svg abs l0 t0" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" aria-hidden="true"><defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs><path d="${d}" transform="translate(0 3)" fill="${C.ink}"/><path d="${d}" fill="#fff"/><g clip-path="url(#${id})"><path d="M0 0h${w}v${S}H0z" fill="#CDEBFA"/>${glow(x0, y0, '#FFF0BF', '#FFE58A')}${glow(x1, y1, '#FBCBD9', '#FFC28C')}<path transform="translate(${n1(w * .33)} 36) scale(.56)" d="${CLOUD}" fill="#fff"/><path transform="translate(${n1(w * .58)} 44) scale(.8)" d="${CLOUD}" fill="#fff"/><path d="${path(0, 1)}" stroke="${C.ink}" stroke-width="2.2" stroke-dasharray=".5 7" stroke-linecap="round"/>${f ? `<path d="${path(0, f)}" stroke="#F0A21F" stroke-width="4" stroke-linecap="round"/>` : ''}${disc(x0, y0, 19, C.yellow)}${disc(x1, y1, 19, '#F98A4B')}${f ? disc(X(f), Y(f), 12, C.yellow) : ''}<path d="M0 ${S}h${w}v${h}H0z" fill="#fff"/></g></svg><span class="abs" style="left:1px;top:${S - lh}px">${art('sun-land', w - 2, lh, 'object-fit:fill')}</span><svg class="tk-svg abs l0 t0" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" aria-hidden="true"><path d="M0 ${S}H${w}" stroke="${C.ink}" stroke-width="1.6"/><path d="M${w / 2} ${S + 12}V${H - 11}" stroke="${C.edge}" stroke-width="1.6" stroke-dasharray="4 4"/><path d="${d}" stroke="${C.ink}" stroke-width="1.6" stroke-linejoin="round"/></svg><div class="abs row l0" style="top:${S}px;width:${w}px;height:${low}px">${cell('sunrise', 'yellow', '일출', rise)}${cell('sunset', 'orange', '일몰', set)}</div></div>`;
  }

  // The way to a stop as a small line map. Dots are walked, solid is ridden.
  function way(w, legs, { depart = '', arrive = '' } = {}) {
    if (!legs.length) return '';
    const shown = legs.slice(0, 4), a = 8, room = w - 2 * a, floor = Math.min(66, room / shown.length), total = shown.reduce((sum, leg) => sum + leg.duration, 0), extra = Math.max(0, room - floor * shown.length);
    const x = shown.reduce((points, leg) => [...points, points.at(-1) + floor + extra * leg.duration / total], [a]);
    const icons = { walk: 'walk', car: 'car', bus: 'bus', flight: 'plane', etc: 'plane' }, walk = leg => leg.trans === 'walk';
    const dot = (at, fill) => `<span class="abs b" style="left:${n1(at - 7.5)}px;top:26px;width:15px;height:15px;border-radius:50%;background:${fill}"></span>`;
    const label = (side, time, word) => time ? `<span class="abs disp ${w < 300 ? 'f16' : 'f18'} lh22 nw" style="${side}:0;top:46px">${time} <span class="f13 w7 c-sub gl-body">${word}</span></span>` : '';
    return `<div class="rel" style="width:${w}px;height:${depart || arrive ? 68 : 44}px" role="img" aria-label="${text(`${depart ? `${depart} 출발, ` : ''}${legs.map(leg => `${K.legNames[leg.trans] || '이동'} ${leg.duration}분`).join(', ')}${arrive ? `, ${arrive} 도착` : ''}`)}"><svg class="tk-svg abs l0" style="top:26px" width="${w}" height="15" viewBox="0 0 ${w} 15" aria-hidden="true">${shown.map((leg, i) => walk(leg) ? `<path d="M${n1(x[i])} 7.5H${n1(x[i + 1])}" stroke="${C.sub}" stroke-width="3" stroke-dasharray=".5 6.5" stroke-linecap="round"/>` : `<path d="M${n1(x[i])} 7.5H${n1(x[i + 1])}" stroke="#F39700" stroke-width="5"/>`).join('')}</svg>${shown.map((leg, i) => `<span class="abs row ctr g4 f14 w8 num nw" style="left:${n1(x[i])}px;width:${n1(x[i + 1] - x[i])}px;top:0;height:22px">${ic(icons[leg.trans] || 'train', 20, walk(leg) ? 'mint' : 'orange')}${leg.duration < 100 ? `${leg.duration}분` : K.minutesText(leg.duration)}</span>`).join('')}${x.map((at, i) => dot(at, i === 0 ? C.yellow : i === x.length - 1 ? C.pink : '#fff')).join('')}${label('left', depart, '출발')}${label('right', arrive, '도착')}</div>`;
  }

  window.TripLog.register('features.glance.tray', { art, hours, spoken, man, pile, layer, rails, money, paid, slip, stats, tools, acts, tall, moveTicket, sun, way });
})();
