(() => {
  'use strict';
  // Shapes of the travel page: the line of the day, tickets torn across, and
  // the rows of the wallet. Phones and desktops only differ in width.
  const S = window.TripLog.ui.sketch, K = window.TripLog.ui.kit, { C, ic, esc, act, big, bd, hard } = S;
  const M = window.TripLog.features.travelCompanion.model, G = window.TripLog.features.glance.model, Art = window.TripLog.shared.itineraryArt;
  const { obj } = window.TripLog.ui.objects, n1 = value => Math.round(value * 10) / 10, gap = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);
  let uid = 0, library = null, asked = false;

  // A ticket torn across the middle. p ends the sky, q is the tear.
  function vt(w, h, q, o = {}) {
    const r = o.r || 16, n = 8, R = w - .75, B = h - .75, id = `tcvt${++uid}`, p = o.p;
    const d = `M${r} .75H${w - r}Q${R} .75 ${R} ${r}V${q - n}a${n} ${n} 0 0 0 0 ${2 * n}V${h - r}Q${R} ${B} ${w - r} ${B}H${r}Q.75 ${B} .75 ${h - r}V${q + n}a${n} ${n} 0 0 0 0-${2 * n}V${r}Q.75 .75 ${r} .75z`;
    return `<svg class="tk-svg abs t0 l0" width="${w}" height="${h + 4}" viewBox="0 0 ${w} ${h + 4}" fill="none" aria-hidden="true" stroke="${C.ink}" stroke-width="1.5"><defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs><path d="${d}" transform="translate(0 4)" fill="${C.ink}"/><path d="${d}" fill="#fff"/><g clip-path="url(#${id})">${p ? `<path d="M-2 -2h${w + 4}v${p + 2}H-2z" fill="${o.top || C.skyL}" stroke="none"/>${o.sky || ''}<path d="M0 ${p}h${w}"/>` : ''}${o.half ? `<path d="M0 ${q}h${w / 2}v${h - q}H0z" fill="${C.yellow}" stroke="none"/><path d="M${w / 2} ${q}v${h - q}"/>` : o.foot ? `<path d="M0 ${q}h${w}v${h - q}H0z" fill="${C.yellow}" stroke="none"/>` : ''}</g><path d="M${n + 5} ${q}H${w - n - 5}" stroke-dasharray="4 5" stroke-linecap="round"/><path d="${d}"/></svg>`;
  }
  const sky = (x, y, w, clear = 0) => `<g stroke-width="1.5" stroke-linejoin="round">${clear > x - 22 ? '' : `<circle cx="${x}" cy="${y}" r="17" fill="${C.yellow}"/>`}<path transform="translate(${w - 350} 0)" d="M306 36h25a6 6 0 0 0-2.8-11.5 9.7 9.7 0 0 0-18-1.3A6.5 6.5 0 0 0 306 36z" fill="#fff"/></g>`;
  // A ticket torn down the side: a colored stub on the left.
  function ht(w, h, k, c, o = {}) {
    const r = 14, n = 7, R = w - .75, B = h - .75, id = `tcht${++uid}`, d = `M${r} .75H${k - n}a${n} ${n} 0 0 0 ${2 * n} 0H${w - r}Q${R} .75 ${R} ${r}V${h - r}Q${R} ${B} ${w - r} ${B}H${k + n}a${n} ${n} 0 0 0-${2 * n} 0H${r}Q.75 ${B} .75 ${h - r}V${r}Q.75 .75 ${r} .75z`;
    return `<svg class="tk-svg abs t0 l0" width="${w}" height="${h + 4}" viewBox="0 0 ${w} ${h + 4}" fill="none" aria-hidden="true" stroke="${C.ink}" stroke-width="1.5"><defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>${o.flat ? '' : `<path d="${d}" transform="translate(0 3)" fill="${C.ink}"/>`}<path d="${d}" fill="${o.fill || '#fff'}"/><g clip-path="url(#${id})"><path d="M0 0H${k}V${h}H0z" fill="${C[c]}" stroke="none"/></g><path d="M${k} ${n + 5}V${h - n - 5}" stroke-dasharray="4 5" stroke-linecap="round"/><path d="${d}"/></svg>`;
  }
  const badge = label => `<span class="disp bg-yellow b bx nw" style="display:inline-block;font-size:15px;line-height:23px;border-radius:13px;padding:0 10px">${esc(label)}</span>`;
  const fact = (icon, fill, value, z = 15) => `<span class="row g5 f${z} w7 num nw" style="min-width:0">${ic(icon, z + 6, fill)}<span class="cut">${esc(value)}</span></span>`;
  // Buttons under the tear: [icon, fill, markup, label, attributes, link]
  const foot = (w, q, h, rows) => rows.map(([icon, fill, inner, label, at, link], k) => `<${link ? `a href="${esc(link)}" target="_blank" rel="noopener noreferrer"` : 'button type="button"'} class="btn abs g8 f16 w8" ${at || ''} style="left:${rows.length > 1 ? k * w / 2 : 0}px;top:${q}px;width:${rows.length > 1 ? w / 2 : w}px;height:${h - q}px"${label ? ` aria-label="${esc(label)}"` : ''}>${ic(icon, 23, fill)}${inner}</${link ? 'a' : 'button'}>`).join('');
  const landscape = (art, a, p, right) => `<div class="abs hid row" style="right:${right}px;top:4px;height:${p - 4}px;align-items:flex-end" aria-hidden="true">${S.picture(art, a)}</div>`;
  // Large names step down before they are cut.
  const fitSize = (value, room, size, floor = 17) => { let z = size; while (z > floor && K.advance(value, z) > room) z--; return z; };

  // o: { when, time, name, art, way, buttons }
  function next(w, o) {
    const g = w > 420, p = g ? 148 : 128, q = p + (o.way ? 88 : 0), h = q + 58, a = g ? 214 : w < 320 ? 142 : 182, half = o.buttons.length > 1, z = fitSize(o.name, w - (g ? 48 : 36) - a * .62, g ? 20 : 17, 15);
    return `<div class="rel" style="width:${w}px;height:${h + 4}px">${vt(w, h, q, { p: o.way ? p : 0, half, foot: !half, sky: sky(w - (g ? 256 : a - 20), 40, w) })}${o.way ? '' : `<svg class="tk-svg abs t0 l0" width="${w}" height="${p}" viewBox="0 0 ${w} ${p}" fill="none" stroke="${C.ink}" aria-hidden="true"><path d="M1.5 ${p - 9}V17Q1.500 1.500 17 1.500H${w - 17}Q${w - 1.5} 1.500 ${w - 1.5} 17V${p - 9}q-6 2-7 8H8q-1-6-6.500-8z" fill="${C.skyL}" stroke="none"/>${sky(w - (g ? 256 : a - 20), 40, w)}</svg>`}${landscape(o.art, a, p, g ? 22 : 10)}
<div class="abs" style="left:${g ? 24 : 18}px;top:${g ? 18 : 14}px;right:14px"><span class="row g4 f13 w8 bg-white b num" style="display:inline-flex;height:28px;padding:0 10px 0 7px;border-radius:14px">${ic('clock', 17, 'yellow')}${esc(o.when)}</span><div class="disp num" style="font-size:${o.time ? (g ? 50 : 42) : 26}px;line-height:${g ? 54 : 46}px;margin-top:5px">${esc(o.time || '시간 미정')}</div><div class="f${z} w8 cut" style="line-height:${g ? 28 : 24}px;max-width:${Math.round(w - (g ? 46 : 28) - a * .58)}px">${esc(o.name)}</div></div>
${o.way ? `<div class="abs" style="left:${g ? 24 : 18}px;top:${p + 11}px">${o.way(w - (g ? 48 : 36))}</div>` : ''}${foot(w, q, h, o.buttons)}</div>`;
  }

  // The day as one line: solid behind, dotted ahead. A long day keeps the
  // stops around now. stops: [{ id, time, icon, tone, name, done }]
  function rail(w, stops, on, o = {}) {
    if (!stops.length) return '';
    const room = Math.max(3, Math.floor(w / (w < 320 ? 52 : 58))), most = Math.min(room, w > 700 ? 12 : 7), at = on < 0 ? stops.length : on, from = Math.max(0, Math.min(stops.length - most, at - Math.floor(most / 2))), list = stops.slice(from, from + most).map((row, i) => ({ ...row, n: from + i }));
    const g = o.z || 34, s = w / list.length, x = i => s * (i + .5), y = 22, dn = Math.max(0, Math.min(list.length - 1, at - from));
    return `<div class="rel" style="width:${w}px;height:66px" role="group" aria-label="${stops.length}곳 중 ${stops.filter(row => row.done).length}곳 완료"><svg class="tk-svg abs t0 l0" width="${w}" height="44" viewBox="0 0 ${w} 44" fill="none" aria-hidden="true">${from ? `<path d="M0 ${y}H${n1(x(0))}" stroke="${C.ink}" stroke-width="4"/>` : ''}<path d="M${n1(x(0))} ${y}H${n1(x(dn))}" stroke="${C.ink}" stroke-width="4"/>${dn < list.length - 1 ? `<path d="M${n1(x(dn))} ${y}H${n1(x(list.length - 1))}" stroke="${C.ink}" stroke-width="3.5" stroke-linecap="round" stroke-dasharray=".5 7"/>` : ''}${from + most < stops.length ? `<path d="M${n1(x(list.length - 1))} ${y}H${w}" stroke="${C.ink}" stroke-width="3.5" stroke-linecap="round" stroke-dasharray=".5 7"/>` : ''}</svg>${list.map((row, k) => { const now = row.n === on, z = now ? g + 8 : g, tag = o.fixed ? 'span' : 'button'; return `<${tag}${o.fixed ? '' : ` type="button" ${act('rail', { id: row.id })} aria-label="${esc(row.name)} ${row.time || '시간 미정'}${row.done ? ', 완료' : row.skipped ? ', 건너뜀' : now ? ', 지금' : ''}${row.done || now ? '' : ', 여기부터'}"`} class="btn abs" style="left:${n1(s * k)}px;top:0;width:${n1(s)}px;height:66px;display:block"><span class="abs row ctr b bx ${now ? 'bg-yellow' : row.done ? `bg-${row.tone}` : 'bg-white'}" style="left:${n1(s / 2 - z / 2)}px;top:${y - z / 2}px;width:${z}px;height:${z}px;border-radius:50%;${now ? `border-width:2.5px;box-shadow:0 2.5px 0 ${C.ink}` : row.skipped ? 'border-style:dashed;opacity:.7' : ''}">${ic(row.done ? 'check' : row.skipped ? 'skip' : row.icon, now ? 23 : 19, row.done ? '' : now ? 'white' : row.tone)}</span><span class="abs tc disp num nw" style="left:0;width:100%;top:${y + 25}px;font-size:${now ? 15 : 14}px;line-height:19px">${now && o.now !== false ? 'Now' : esc(row.time || '미정')}</span></${tag}>`; }).join('')}</div>`;
  }
  // cells: [object, label, color, attributes]
  const quick = (h, cells, z = 54) => `<div class="cols${cells.length} g9">${cells.map(([name, label, tone, at]) => `<button type="button" class="btn col b bg-${tone}" ${at} style="height:${h}px;border-radius:16px;padding:9px 0;justify-content:space-between;align-items:center;${hard}"><span class="row ctr" style="height:${z}px">${obj(name, z)}</span><span class="f14 w8 lh20 nw">${label}</span></button>`).join('')}</div>`;

  /* ---- Bookings ---- */
  const KIND = [['flight', '항공', 'plane', 'sky'], ['train', '기차', 'train', 'mint'], ['stay', '숙소', 'bed', 'lilac'], ['activity', '입장권', 'ticket', 'pink'], ['other', '기타', 'dots', 'gray']];
  const RIDES = [['bus', '버스', 'bus'], ['subway', '지하철', 'train'], ['ferry', '배', 'ticket'], ['car', '차량', 'car'], ['taxi', '택시', 'taxi']];
  function kindOf(row) {
    if (row.type !== 'transport') return row.type;
    const kind = row.transportKind || (/항공|비행|flight/i.test(row.title || '') ? 'flight' : /KTX|SRT|기차|열차|철도|train/i.test(row.title || '') ? 'train' : 'other');
    return ['flight', 'train'].includes(kind) ? kind : 'ride';
  }
  function look(row) {
    const plan = !['stay', 'transport'].includes(row.type) && (state.itineraryItems || []).find(item => row.source === 'itinerary' ? item.id === row.sourceId : row.id && item.linkedReservationId === row.id);
    const kind = kindOf(row), ride = kind === 'ride' && RIDES.find(other => other[0] === row.transportKind);
    if (kind === 'flight') return { kind, icon: 'plane', tone: 'sky', art: 'airport' };
    if (kind === 'train') return { kind, icon: 'train', tone: 'mint', art: 'train' };
    if (kind === 'ride') return { kind, icon: ride?.[2] || 'route', tone: 'orange', art: { bus: 'bus', ferry: 'ferry', car: 'car', taxi: 'taxi', subway: 'subway' }[row.transportKind] || 'transport' };
    if (kind === 'stay') return { kind, icon: 'bed', tone: 'lilac', art: Art.resolve({ place: row.title, theme: 'lodging', location: row.location }, state).id };
    return { kind, icon: kind === 'activity' ? 'ticket' : 'dots', tone: kind === 'activity' ? 'pink' : 'gray', art: Art.resolve(plan || { place: row.title, location: row.location, theme: 'sightseeing' }, state).id };
  }
  const year = () => String(new Date().getFullYear());
  const short = value => K.shortDate(value, String(state.startDate || year()).slice(0, 4));
  const route = row => row.from && row.to ? `${row.from} → ${row.to}` : row.title;
  const names = row => { const keys = M.people(row), all = getSettlementMembers(); return keys.length ? all.filter(member => keys.includes(member.key)) : all; };
  const faceOf = (key, z = 28) => { const all = getSettlementMembers(), i = all.findIndex(member => member.key === key); return K.face(Math.max(0, i), z); };
  function faces(list, z = 28, most = 4) { return `<span class="row" aria-hidden="true">${list.slice(0, most).map((member, i) => `<span style="${i ? `margin-left:${-Math.round(z * .22)}px` : ''}">${faceOf(member.key, z)}</span>`).join('')}</span>`; }

  // Today's ticket, open at the door.
  function today(w, row) {
    const g = w > 420, p = 132, q = p + 56, h = q + 58, a = g ? 210 : w < 320 ? 130 : 168, own = look(row), who = names(row), title = row.type === 'transport' ? route(row) : row.title, z = fitSize(title, w - 30 - a * .55, 22, 16), codes = M.ticketCodes(row), at = { id: row.id, occurrence: row.occurrenceId };
    const place = row.seats || row.location || row.serviceNumber || row.operator, count = row.type === 'activity' && Number(row.guests) || who.length, way = row.type === 'transport' && !row.from && !row.location ? '' : M.directions({ place: row.type === 'transport' ? row.from || row.location : row.title, location: row.type === 'transport' ? row.from || row.location : row.location }, state);
    return `<article class="rel" data-key="today-${esc(row.occurrenceId || row.id)}" style="width:${w}px;height:${h + 4}px">${vt(w, h, q, { p, half: Boolean(way), foot: !way, sky: sky(w - (g ? 254 : a - 10), 36, w, 22 + K.advance(title, z)) })}${landscape(own.art, a, p, g ? 24 : 10)}
<div class="abs" style="left:18px;top:16px;right:14px">${badge('Today')}<div class="w8 cut" style="font-size:${z}px;line-height:30px;margin-top:12px;max-width:${Math.round(w - 24 - a * .5)}px">${esc(title)}</div><div class="disp num nw" style="font-size:25px;line-height:32px">${esc(row.time ? G.short(row.time) : '시간 미정')}${row.endTime ? ` – ${G.short(row.endTime)}` : ''}</div></div>
<div class="abs row btw g8" style="left:0;top:${p}px;width:${w}px;height:${q - p}px;padding:0 18px">${place && w - 160 - K.advance(row.reference || '', 18) > 64 ? `<span style="min-width:0;flex:0 1 auto">${fact(row.type === 'transport' ? own.icon : 'pin', row.type === 'transport' ? own.tone : 'pink', place)}</span>` : ''}<span class="row g6 no">${faces(who, 28, 3)}<span class="f15 w7 num">${count}명</span></span>${row.reference ? `<button type="button" class="btn g6 disp num no" ${act('copy', { value: row.reference })} style="height:44px;font-size:${row.reference.length > 9 ? 15 : 19}px;max-width:${Math.round(w * .42)}px" aria-label="예약번호 ${esc(row.reference)} 복사"><span class="cut">${esc(row.reference)}</span>${ic('copy', 19, 'yellow')}</button>` : ''}</div>${foot(w, q, h, [[codes.length ? 'qr' : 'ticket', 'white', codes.length ? 'QR' : '티켓', `${title} 티켓 크게 보기`, act('ticket', at)], ...(way ? [['nav', 'sky', '길찾기', '', 'data-map-link', way]] : [])])}</article>`;
  }
  // One booking still ahead: a night card, a boarding pass or an entry slip.
  function coming(w, row, date) {
    const at = act('ticket', { id: row.id, occurrence: row.occurrenceId }), h = 118;
    if (row.type === 'stay') {
      const nights = M.validDate(row.endDate) ? Math.max(0, gap(row.date, row.endDate)) : 0, now = row.date <= date && date < row.endDate ? gap(row.date, date) + 1 : 0, period = [short(row.date), short(row.endDate)].filter(Boolean).join(' – ') || '날짜 미정';
      return K.stayCard(w, h, { title: row.title, period, nights, now, attributes: at, label: `${row.title}, ${period}, ${nights}박, 티켓 보기` });
    }
    if (row.type === 'transport') {
      const own = short(row.date) || '미정';
      return K.boardingPass(w, 100, { id: `w${++uid}`, kind: row.transportKind || (look(row).kind === 'flight' ? 'flight' : look(row).kind === 'train' ? 'train' : 'other'), from: row.from, to: row.to, title: row.title, number: row.serviceNumber || row.operator || '', date: own, time: G.short(row.time), attributes: at, label: `${route(row)}, ${own}${row.time ? ` ${row.time}` : ''} 출발, 티켓 보기` });
    }
    const own = look(row), k = w >= 440 ? 150 : w < 320 ? 92 : 118;
    return `<button type="button" class="btn rel" ${at} aria-label="${esc(row.title)}, ${esc(short(row.date) || '날짜 미정')} ${esc(row.time || '')}, 티켓 보기" style="display:block;width:${w}px;height:104px">${ht(w, 100, k, own.tone === 'gray' ? 'wash' : own.tone)}<span class="rel row" style="height:100px"><span class="row ctr no" style="width:${k}px">${S.picture(own.art, Math.min(110, k - 8))}</span><span class="grow col g4" style="padding:0 14px 0 16px"><span class="f17 w8 lh24 cut">${esc(row.title)}</span><span class="row g10">${fact('cal', 'yellow', short(row.date) || '날짜 미정')}${row.time ? fact('clock', 'sky', G.short(row.time)) : ''}</span>${row.reference ? `<span class="f13 w6 c-sub cut num">${esc(row.reference)}</span>` : ''}</span></span></button>`;
  }
  // Bookings behind us are low slips.
  const used = (w, rows) => `<div class="col g10">${rows.map(row => { const own = look(row), note = [G.short(row.time), row.type === 'stay' && M.validDate(row.endDate) ? `${gap(row.date, row.endDate)}박` : '', row.serviceNumber, row.seats].filter(Boolean).join(', ') || row.reference || ''; return `<button type="button" class="btn rel" ${act('ticket', { id: row.id, occurrence: row.occurrenceId })} style="display:block;width:${w}px;height:65px">${ht(w, 62, 62, own.tone === 'gray' ? 'wash' : `${own.tone}L`, { flat: 1 })}<span class="rel row g12" style="height:62px"><span class="row ctr no" style="width:62px">${ic(own.icon, 25)}</span><span class="grow"><span class="f16 w8 lh22 cut" style="display:block">${esc(row.type === 'transport' ? route(row) : row.title)}</span>${note ? `<span class="f14 c-sub num lh20 cut" style="display:block">${esc(note)}</span>` : ''}</span><span class="disp num no" style="font-size:18px">${esc(short(row.date))}</span><span class="row ctr no" style="width:36px;margin-right:6px">${ic('check', 20, '', C.green)}</span></span></button>`; }).join('')}</div>`;
  const addBox = (w, label, at, h = 60) => `<button type="button" class="btn g10" ${at} style="width:${w}px;height:${h}px;border-radius:16px;border:2px dashed ${C.ink}"><span class="row ctr bg-yellow b" style="width:30px;height:30px;border-radius:50%;box-shadow:0 2px 0 ${C.ink}">${ic('plus', 18)}</span><span class="f16 w8">${label}</span></button>`;

  /* ---- The ticket held up to a reader ---- */
  function useCodes(done) {
    if (library || asked) return; asked = true;
    window.TripLog.features.travelCompanion.tools.libraries().then(value => { library = value; done?.(); }).catch(() => { asked = false; });
  }
  function qr(value, z, done, label = '입장 QR') {
    if (!library) { useCodes(done); return `<span class="row ctr bg-wash" style="width:${z}px;height:${z}px;border-radius:14px" role="img" aria-label="QR 준비 중">${ic('qr', 52, '', C.faint)}</span>`; }
    let code; try { code = library.qrcode(0, 'M'); code.addData(value, 'Byte'); code.make(); } catch (_) { return `<span class="row ctr bg-wash f14 w7 c-sub tc" style="width:${z}px;height:${z}px;border-radius:14px">QR 내용이 너무 김</span>`; }
    const n = code.getModuleCount(); let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (code.isDark(y, x)) { let run = 1; while (x + run < n && code.isDark(y, x + run)) run++; d += `M${x} ${y}h${run}v1h-${run}z`; x += run - 1; }
    return `<svg class="tk-svg" width="${z}" height="${z}" viewBox="0 0 ${n} ${n}" role="img" aria-label="${label}" shape-rendering="crispEdges" style="display:block"><path d="${d}" fill="${C.ink}"/></svg>`;
  }
  const whoTabs = (list, on) => list.length < 2 ? '' : `<div class="row g8" data-scroll="who" role="tablist" aria-label="티켓 주인" style="overflow:auto hidden;padding-bottom:4px">${list.map((member, i) => `<button type="button" role="tab" aria-selected="${i === on}" tabindex="${i === on ? 0 : -1}" ${act('who', { value: i })} class="btn grow g6 f15 w8 ${i === on ? 'bg-yellow' : 'bg-white'}" style="height:48px;min-width:${list.length > 3 ? 104 : 0}px;padding:0 10px;border-radius:24px;border:${i === on ? 2.5 : 1.5}px solid ${C.ink};${i === on ? hard : ''}">${faceOf(member.key, 30)}<span class="cut">${esc(member.name)}</span></button>`).join('')}</div>`;
  // o: { center: markup, height, cells: [[icon, fill, label, value]], links: [markup] }
  function pass(w, row, o) {
    const own = look(row), p = 112, q = p + o.height, h = q + (o.cells.length ? 72 : 10) + (o.links.length ? 56 : 0), k = (w - 36) / Math.max(1, o.cells.length), title = row.type === 'transport' ? route(row) : row.title, a = w < 320 ? 128 : 158, z = fitSize(title, w - 26 - a * .62, 23, 16);
    return `<article class="rel" style="width:${w}px;height:${h + 4}px" aria-label="${esc(title)}">${vt(w, h, q, { p, sky: sky(w - a + 8, 34, w, 24 + K.advance(title, z)) })}${landscape(own.art, a, p, 10)}
<div class="abs" style="left:20px;top:22px;right:14px"><h2 class="m0 w8 lh30 cut" style="font-size:${z}px;max-width:${Math.round(w - 28 - a * .56)}px">${esc(title)}</h2><div class="mt6" style="max-width:${Math.round(w - 28 - a)}px">${row.location || row.serviceNumber ? fact(row.type === 'transport' ? own.icon : 'pin', row.type === 'transport' ? own.tone : 'pink', row.type === 'transport' ? row.serviceNumber || row.location : row.location) : ''}</div></div>
<div class="abs col" style="left:0;top:${p}px;width:${w}px;height:${o.height}px;align-items:center;justify-content:center">${o.center}</div>
<div class="abs row" style="left:18px;top:${q + 13}px">${o.cells.map(([icon, fill, label, value], i) => `<div class="col" style="width:${n1(k)}px;align-items:center;${i ? `border-left:1.5px dashed ${C.edge}` : ''}"><span class="row g4 f13 w7 c-sub">${ic(icon, 18, fill)}${label}</span><span class="disp num cut" style="font-size:${String(value).length > 7 ? 17 : 22}px;line-height:28px;max-width:${Math.round(k - 8)}px">${esc(value)}</span></div>`).join('')}</div>
${o.links.length ? `<div class="abs row btw" style="left:0;top:${h - 56}px;width:${w}px;padding:0 14px">${o.links.join('')}</div>` : ''}</article>`;
  }
  window.TripLog.register('features.travelCompanion.pieces', { vt, ht, sky, badge, fact, foot, next, rail, quick, KIND, RIDES, kindOf, look, short, route, names, faceOf, faces, today, coming, used, addBox, qr, useCodes, whoTabs, pass, fitSize });
})();
