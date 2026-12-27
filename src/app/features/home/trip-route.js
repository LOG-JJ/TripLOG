(() => {
  'use strict';
  // Every trip is a stop on a line: solid where we have been, dotted ahead.
  const K = window.TripLog.ui.kit, { ic, C } = K;
  const { text } = window.TripLog.ui.markup;
  const T = () => window.TripLog.features.home.tripSummary;
  const lines = { together: { label: '함께', color: '#D9447A', icon: 'users' }, alone: { label: '혼자', color: '#1763BF', icon: 'user' } };
  const total = ['pin|도시|pink', 'moon|숙박|yellow', 'plane|예정|sky'].map(row => row.split('|'));

  function stops(trips) {
    const library = window.TripLog.features.home.tripLibrary;
    return trips.map(trip => {
      const status = library.status(trip), nights = T().nights(trip);
      return { trip, line: T().party(trip), state: status === 'past' ? 'past' : status === 'ongoing' ? 'now' : 'next', city: T().city(trip), date: T().startText(trip), nights,
        slept: status === 'past' ? nights : status === 'ongoing' ? Math.min(nights, T().progress(trip).day - 1) : 0, scene: T().scene(trip) };
    }).sort((a, b) => String(a.trip.startDate && a.date !== '날짜 미정' ? a.trip.startDate : '9999').localeCompare(String(b.trip.startDate && b.date !== '날짜 미정' ? b.trip.startDate : '9999')) || String(a.trip.id).localeCompare(String(b.trip.id)));
  }
  function summary(rows) {
    const been = rows.filter(row => row.state !== 'next');
    return [new Set(been.map(row => row.scene.destinationId || row.city)).size, been.reduce((sum, row) => sum + row.slept, 0), rows.length - been.length];
  }
  // Paper with two perforations, one cell per figure.
  function ticketPath(w, h) {
    const r = 14, n = 6, cuts = [w / 3, w * 2 / 3], R = w - 1, H = h - 4;
    return `M${r} 1${cuts.map(x => `H${(x - n).toFixed(1)}a${n} ${n} 0 0 0 ${2 * n} 0`).join('')}H${R - r}a${r} ${r} 0 0 1 ${r} ${r}V${H - r}a${r} ${r} 0 0 1-${r} ${r}${[...cuts].reverse().map(x => `H${(x + n).toFixed(1)}a${n} ${n} 0 0 0-${2 * n} 0`).join('')}H${r + 1}a${r} ${r} 0 0 1-${r}-${r}V${r + 1}a${r} ${r} 0 0 1 ${r}-${r}z`;
  }
  function summaryTicket(rows, w, big) {
    const h = big ? 64 : 54, d = ticketPath(w, h), values = summary(rows);
    return `<div class="tr-sum${big ? ' is-big' : ''}" style="width:${w}px;height:${h}px"><svg class="tk-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}" transform="translate(0 3)" fill="${C.ink}"/><path d="${d}" fill="#fff" stroke="${C.ink}" stroke-width="1.6" stroke-linejoin="round"/>${[1, 2].map(i => `<path d="M${(w * i / 3).toFixed(1)} 13V${h - 15}" stroke="${C.edge}" stroke-width="1.6" stroke-dasharray="4 4"/>`).join('')}</svg>${total.map(([icon, label, tone], i) => `<span>${ic(icon, big ? 28 : w < 330 ? 20 : 23, tone)}<small>${label}</small><b class="tk-num">${values[i]}</b></span>`).join('')}</div>`;
  }
  const dot = (kind, size, style = '') => `<i class="tr-dot" style="width:${size}px;height:${size}px;background:${lines[kind].color};${style}" aria-hidden="true">${ic(lines[kind].icon, Math.round(size * .64), '', '#fff')}</i>`;
  const badge = (kind, count, big) => `<span class="tr-badge${big ? ' is-big' : ''}" style="border-color:${lines[kind].color}">${dot(kind, big ? 33 : 27)}<span>${lines[kind].label}</span><b class="tk-num">${count}</b></span>`;
  const used = rows => Object.keys(lines).filter(kind => rows.some(row => row.line === kind));

  // Phones read down the page, wide screens read across it.
  function place(rows, { width, wide }) {
    const kinds = used(rows), both = kinds.length > 1;
    if (!wide) {
      const left = Math.max(56, Math.round(width * 90 / 390)), right = width - Math.max(44, Math.round(width * 70 / 390));
      rows.forEach((row, i) => { row.x = both && row.line === 'alone' ? right : left; row.y = 66 + i * 130; row.end = both && row.line === 'alone'; });
      return { width, height: 66 + (rows.length - 1) * 130 + 74, card: both ? right - left - 62 : width - left - 52 };
    }
    const step = rows.length > 1 ? Math.max(188, Math.min(260, (width - 110 - 200) / (rows.length - 1))) : 0;
    rows.forEach((row, i) => { row.x = 110 + i * step; row.y = both && row.line === 'alone' ? 252 : 130; });
    // A card may grow until the next stop on its own line.
    rows.forEach((row, i) => { const next = rows.slice(i + 1).find(other => other.y === row.y); row.room = Math.round(next ? Math.min(320, next.x - row.x - 10) : 220); });
    return { width: Math.max(width, Math.round(110 + (rows.length - 1) * step + 200)), height: both ? 560 : 400 };
  }
  function tracks(rows, wide) {
    return used(rows).map(kind => {
      const own = rows.filter(row => row.line === kind), first = own[0], been = own.filter(row => row.state !== 'next').at(-1), last = own.at(-1), lead = wide ? 70 : 44;
      const from = { x: first.x - (wide ? lead : 0), y: first.y - (wide ? 0 : lead) };
      return { kind, start: from, solid: [from, been || from], dotted: last.state === 'next' ? [been || from, last] : null };
    });
  }
  function drawing(rows, size, wide) {
    const thick = wide ? 16 : 13, path = ([a, b], color, dash) => `<path d="M${a.x} ${a.y}L${b.x} ${b.y}" stroke="${color}" stroke-width="${thick}" stroke-linecap="round" ${dash ? `stroke-dasharray="1 ${wide ? 26 : 20}"` : ''}/>`;
    const all = tracks(rows, wide);
    return `<svg class="tk-svg" width="${size.width}" height="${size.height}" viewBox="0 0 ${size.width} ${size.height}" fill="none" aria-hidden="true">${all.map(track => (track.dotted ? path(track.dotted, lines[track.kind].color, true) : '') + (track.solid[0] === track.solid[1] ? '' : path(track.solid, lines[track.kind].color))).join('')}${rows.map(row => {
      const now = row.state === 'now', radius = wide ? now ? 23 : 17 : now ? 19 : 14;
      return `<circle cx="${row.x}" cy="${row.y}" r="${radius}" fill="${now ? C.yellow : '#fff'}" stroke="${row.state === 'next' ? lines[row.line].color : C.ink}" stroke-width="${wide ? 4.5 : 4}"/>${now ? `<circle cx="${row.x}" cy="${row.y}" r="${wide ? 7 : 6}" fill="${C.ink}"/>` : ''}`;
    }).join('')}</svg>${all.map(track => { const size_ = wide ? 38 : 32; return dot(track.kind, size_, `position:absolute;left:${track.start.x - size_ / 2}px;top:${track.start.y - size_ / 2}px`); }).join('')}`;
  }
  function card(row, size, wide) {
    const style = wide ? `left:${row.x - 34}px;top:${row.y + 28}px;max-width:${row.room}px` : row.end ? `right:${size.width - row.x + 28}px;top:${row.y - 66}px;width:${size.card}px` : `left:${row.x + 32}px;top:${row.y - 66}px;width:${size.card}px`;
    const state = row.state === 'now' ? '여행 중' : row.state === 'next' ? '예정' : '다녀온 여행';
    return `<li><button type="button" class="tk-btn tr-card${row.end ? ' is-end' : ''} is-${row.state}" style="${style}" data-library-trip="${text(row.trip.id)}" aria-label="${text(`${T().rowName(row.trip)}, ${row.date}${row.nights ? `, ${row.nights}박` : ''}, ${lines[row.line].label}, ${state}`)}"><span class="tr-picture">${K.picture(row.scene, 'loading="lazy"')}</span>${row.state === 'now' ? '<em class="tk-num">Now</em>' : ''}<span class="tr-copy"><b class="tk-num">${text(row.city)}</b><small>${text(row.date)}${row.nights ? `<span>${ic('moon', wide ? 18 : 17, 'yellow')}${row.nights}</span>` : ''}</small></span></button></li>`;
  }
  function markup(trips, { width, wide }) {
    const rows = stops(trips), size = place(rows, { width, wide });
    const badges = `<div class="tr-badges">${Object.keys(lines).map(kind => badge(kind, rows.filter(row => row.line === kind).length, wide)).join('')}</div>`;
    const head = wide ? `<div class="tr-head"><h1 class="tk-num">내 여행 노선도</h1>${summaryTicket(rows, 462, true)}${badges}</div>` : `<div class="tr-head">${summaryTicket(rows, Math.min(420, width - 40), false)}${badges}</div>`;
    return `${head}<div class="tr-map" ${size.width > width ? 'tabindex="0" role="region" aria-label="내 여행 노선도, 옆으로 넘겨 보기"' : ''}><div style="width:${size.width}px;height:${size.height}px">${drawing(rows, size, wide)}<ol>${rows.map(row => card(row, size, wide)).join('')}</ol></div></div>`;
  }

  // The same phone layout painted once, so it can leave the app as a picture.
  const load = source => new Promise(resolve => { const image = new Image(); image.onload = () => resolve(image); image.onerror = () => resolve(null); image.src = source; });
  async function picture(trips) {
    const rows = stops(trips), width = 390, size = place(rows, { width, wide: false }), top = 190, height = top + size.height + 24, scale = Math.min(2, 16000 / height);
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
    canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
    await Promise.all([document.fonts.load("30px 'TripLOG Jua'", '내 여행 Now 0'), document.fonts.load("700 15px 'TripLOG Collaboration'", '도시')]).catch(() => {});
    const images = await Promise.all(rows.map(row => load(row.scene.mobileSrc || row.scene.src)));
    const show = "'TripLOG Jua', sans-serif", plain = "'TripLOG Collaboration', 'Pretendard', sans-serif";
    const write = (value, x, y, font, align = 'left', color = C.ink) => { g.font = font; g.textAlign = align; g.fillStyle = color; g.fillText(value, x, y); };
    const glyph = (name, x, y, size_, fill, stroke = C.ink) => { const shape = window.TripLog.ui.icons.paths[name]; g.save(); g.translate(x, y); g.scale(size_ / 24, size_ / 24); if (fill && shape.f) { g.save(); g.translate(1.3, 1.3); g.fillStyle = C[fill]; g.fill(new Path2D(shape.f)); g.restore(); } g.strokeStyle = stroke; g.lineWidth = shape.w || 1.75; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(shape.l)); g.restore(); };
    const disc = (x, y, r, fill, stroke, line) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); if (stroke) { g.lineWidth = line; g.strokeStyle = stroke; g.stroke(); } };
    const fit = (value, font, max) => { g.font = font; if (g.measureText(value).width <= max) return value; let cut = value; while (cut.length > 1 && g.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1); return `${cut}…`; };
    g.scale(scale, scale); g.fillStyle = '#fff'; g.fillRect(0, 0, width, height);
    write('내 여행 노선도', 20, 48, `28px ${show}`);
    const sheet = new Path2D(ticketPath(350, 54)), values = summary(rows);
    g.save(); g.translate(20, 68); g.save(); g.translate(0, 3); g.fillStyle = C.ink; g.fill(sheet); g.restore(); g.fillStyle = '#fff'; g.fill(sheet); g.strokeStyle = C.ink; g.lineWidth = 1.6; g.stroke(sheet); g.restore();
    total.forEach(([icon, label, tone], i) => { const x = 20 + i * 350 / 3 + 14; glyph(icon, x, 82, 23, tone); write(label, x + 29, 98, `600 14px ${plain}`); write(String(values[i]), x + 62, 101, `23px ${show}`); });
    Object.keys(lines).forEach((kind, i) => { const x = 20 + i * 121, { color, label, icon } = lines[kind]; g.beginPath(); g.roundRect(x, 136, 111, 38, 19); g.strokeStyle = color; g.lineWidth = 1.6; g.stroke(); disc(x + 18, 155, 13.5, color); glyph(icon, x + 9.5, 146.5, 17, '', '#fff'); write(label, x + 39, 160.500, `800 15px ${plain}`); write(String(rows.filter(row => row.line === kind).length), x + 97, 162, `19px ${show}`, 'right'); });
    g.translate(0, top);
    tracks(rows, false).forEach(track => {
      const color = lines[track.kind].color, stroke = ([a, b], dash) => { g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.strokeStyle = color; g.lineWidth = 13; g.lineCap = 'round'; g.setLineDash(dash); g.stroke(); g.setLineDash([]); };
      if (track.dotted) stroke(track.dotted, [1, 20]);
      if (track.solid[0] !== track.solid[1]) stroke(track.solid, []);
      disc(track.start.x, track.start.y, 16, color); glyph(lines[track.kind].icon, track.start.x - 10, track.start.y - 10, 20, '', '#fff');
    });
    rows.forEach((row, i) => {
      const now = row.state === 'now', image = images[i], left = row.end ? row.x - 28 - 84 : row.x + 32, y = row.y - 66, side = row.end ? row.x - 28 : left, align = row.end ? 'right' : 'left';
      disc(row.x, row.y, now ? 19 : 14, now ? C.yellow : '#fff', row.state === 'next' ? lines[row.line].color : C.ink, 4);
      if (now) disc(row.x, row.y, 6, C.ink);
      const frame = new Path2D(); frame.roundRect(left, y, 84, 72, 12);
      g.save(); g.globalAlpha = row.state === 'next' ? .55 : 1; g.fillStyle = C.wash; g.fill(frame); g.clip(frame);
      if (image) { const ratio = Math.max(84 / image.width, 72 / image.height), w = image.width * ratio, h = image.height * ratio; g.drawImage(image, left + (84 - w) / 2, y + (72 - h) * .72, w, h); }
      g.restore(); g.save(); g.globalAlpha = row.state === 'next' ? .55 : 1; g.strokeStyle = C.ink; g.lineWidth = 1.5; g.stroke(frame); g.restore();
      write(fit(row.city, `20px ${show}`, size.card), side, y + 98, `20px ${show}`, align);
      write(`${row.date}${row.nights ? `  ${row.nights}박` : ''}`, side, y + 119, `600 14px ${plain}`, align);
      if (now) { g.beginPath(); g.roundRect(left + 94, y + 4, 48, 28, 8); g.fillStyle = C.yellow; g.fill(); g.strokeStyle = C.ink; g.lineWidth = 1.5; g.stroke(); write('Now', left + 118, y + 24, `16px ${show}`, 'center'); }
    });
    return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  }
  async function share(trips) {
    const blob = await picture(trips);
    if (!blob) throw new Error('PICTURE_FAILED');
    const file = new File([blob], 'TripLOG-노선도.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: '내 여행 노선도' }); return 'shared'; }
      catch (error) { if (error?.name === 'AbortError') return 'canceled'; }
    }
    const link = document.createElement('a'), url = URL.createObjectURL(blob);
    link.href = url; link.download = file.name; document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return 'saved';
  }
  window.TripLog.register('features.home.tripRoute', { markup, share, dot, lines, totals: trips => summary(stops(trips)) });
})();
