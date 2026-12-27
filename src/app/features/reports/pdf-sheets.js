(() => {
  'use strict';
  // The A4 pages of a report. Every expense and every note is on them: long
  // text runs on over the next page instead of being cut.
  const S = window.TripLog.ui.sketch, K = window.TripLog.ui.kit, P = window.TripLog.features.expenses.money, D = window.TripLog.features.reports.parts, F = window.TripLog.features.reports.figures, M = window.TripLog.features.travelCompanion.model, G = window.TripLog.features.glance.model, plan = window.TripLog.features.itinerary.parts;
  const { C, ic, esc, bd, big } = S, W = 440, H = 622, IN = 392, Draw = () => window.TripLog.features.glance.sheets, Trip = () => window.TripLog.features.home.tripSummary, Print = () => window.TripLog.features.print.model;
  const wrap = body => ({ W, H, html: S.inline(`<div class="rel hid bg-white" style="width:${W}px;height:${H}px;color:${C.ink};font-size:15px;line-height:1.45;letter-spacing:-.2px">${body}<div class="abs l0 row btw bx num f13 w7 c-sub" style="bottom:0;width:${W}px;height:38px;padding:0 24px">${K.wordmark(60)}<span>%%PAGE%%</span></div></div>`) });
  const chunks = (value, size) => { const parts = []; let part = '', used = 0; for (const char of String(value || '')) { const cost = char === '\n' ? 40 : 1; if (part && used + cost > size) { parts.push(part); part = ''; used = 0; } part += char; used += cost; } if (part) parts.push(part); return parts; };

  // Rows are measured with the page's own fonts, then dealt out over pages.
  function deal(rows, first, room) {
    const box = document.createElement('div'); box.className = 'sk'; box.setAttribute('aria-hidden', 'true');
    box.style.cssText = `position:absolute;left:-9999px;top:0;width:${IN}px;font-size:15px;line-height:1.45;letter-spacing:-.2px;visibility:hidden`;
    box.innerHTML = S.inline(rows.map(row => `<div>${row.html}</div>`).join('')); document.body.append(box);
    const heights = [...box.children].map(node => node.getBoundingClientRect().height); box.remove();
    const pages = [[]]; let used = 0, limit = first;
    rows.forEach((row, i) => { const keep = row.head ? heights[i + 1] || 0 : 0; if (pages.at(-1).length && used + heights[i] + keep > limit) { pages.push([]); used = 0; limit = room; if (row.again) { pages.at(-1).push(row.again); used += 34; } } pages.at(-1).push(row.html); used += heights[i]; });
    return pages;
  }
  const scene = w => { const own = Trip().scene(state); return `<img src="${esc(own.src)}" data-trip-scene data-scene-fallback="${esc(own.fallbackSrc || '')}" data-scene-universal="${esc(own.universalSrc || '')}" alt="" width="${w}" height="${Math.round(w * .6)}" style="display:block;object-fit:contain;width:${w}px;height:${Math.round(w * .6)}px">`; };

  /* ---- Expenses ---- */
  // period: all, __pretrip__ or one date
  function entriesFor(period, before = true) { return Print().sortedEntries(state.entries).filter(entry => (period === 'all' || (entry.date || '') === period) && (before || entry.date !== F.PRE)); }
  const periodText = period => period === 'all' ? Trip().periodText(state) : period === F.PRE ? '사전 결제' : period ? Print().dateLabel(period) : '날짜 미정';
  function summary(entries, period, { charts }) {
    const view = F.costs('all', { ...state, entries }), one = period !== 'all', days = one ? view.days.filter(day => day.date === period) : view.days, peak = view.top[0];
    const facts = [!one && view.average !== null ? ['sun', 'yellow', '여행 중 하루 평균', D.won(view.average)] : null, ['star', 'pink', '최대 지출', peak ? D.won(peak.won) : '0원'], view.people > 1 ? ['user', 'mint', '1인', D.won(view.each)] : null, view.refunds ? ['undo', 'gray', '환불', D.won(view.refunds)] : null].filter(Boolean), total = D.won(view.total);
    const fact = ([icon, tone, label, value]) => `<div><div class="row g4 f13 w7 c-sub">${ic(icon, 17, tone)}${label}</div>${big(value, D.fit(value, 148, 19))}</div>`, chart = charts && view.kinds.length;
    return wrap(`<div class="rel hid bg-pink" style="height:118px;border-bottom:${bd}"><span class="abs" style="right:-4px;bottom:-14px">${scene(206)}</span><div class="abs" style="left:24px;top:16px;width:250px"><div class="f14 w8 cut">${esc(Trip().name(state))}</div>${big(total, D.fit(total, 230, 38, 22))}<div class="f13 w7 num">${esc(periodText(period))}, 지출 ${view.count}건</div></div></div>
<div style="padding:16px 24px 0">${chart ? K.suitcase(IN, view.kinds, { height: 132, bare: true, share: true }) : ''}<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 24px;margin-top:8px">${view.kinds.map(row => { const kind = S.category(row.name); return `<div class="row g6 f13 w7" style="height:27px;border-bottom:1px solid ${C.line}"><span class="b bx bg-${kind.tone}" style="width:13px;height:13px;border-radius:4px"></span><span class="grow">${esc(row.name)}${chart ? '' : ` <span class="c-sub num">${row.share}</span>`}</span><span class="num">${D.won(row.amount)}</span></div>`; }).join('')}</div>
${chart && days.length > 1 ? `<div class="row g16" style="margin-top:16px;align-items:stretch"><div class="no">${D.bags(228, days, { perDay: view.perDay, max: 66, bw: 34, paper: true })}</div><div class="col grow g6" style="justify-content:space-between">${facts.map(fact).join('')}</div></div>` : `<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px 24px;margin-top:22px">${facts.map(fact).join('')}</div>`}</div>`);
  }
  function ledger(entries, { memo }) {
    const rows = entries.flatMap(entry => {
      const row = P.rowOf(entry), names = chunks(row.name, 300), notes = memo ? chunks(entry.note, 620) : [], n = Math.max(names.length, notes.length, 1), when = entry.date === F.PRE ? '사전' : P.shortDay(entry.date) || '미정', paid = row.paid && row.paid !== entry.date ? P.shortDay(row.paid) : '';
      return Array.from({ length: n }, (_, i) => ({ html: `<div class="row g10 top" ${i ? 'data-more' : `data-entry="${esc(entry.id)}"`} style="padding:6px 0;border-bottom:1px solid ${C.line}"><span class="num f13 w7 c-sub no" style="width:40px;line-height:26px">${i ? '' : entry.date === F.PRE && paid ? `<span class="f12" style="display:block;line-height:14px">사전<br>${paid}</span>` : when}</span><span class="row ctr no b bx bg-${row.kind.tone}" style="width:26px;height:26px;border-radius:8px${i ? ';visibility:hidden' : ''}">${ic(row.kind.icon, 16, 'white')}</span><span class="grow" style="overflow-wrap:anywhere">${names[i] ? `<span class="f15 w7" style="line-height:26px;margin-right:8px">${esc(names[i])}</span>` : ''}${!i && row.foreign ? `<span class="f12 w6 c-sub num" style="display:inline-block">${esc(row.foreign)}</span>` : ''}${notes[i] ? `<span class="f12 w6 c-sub" style="display:block;line-height:17px;white-space:pre-wrap">${esc(notes[i])}</span>` : ''}</span>${i ? '' : `<span class="f13 w6 c-sub no cut" style="max-width:58px;line-height:26px">${esc(P.nameOf(row.payer))}</span>`}<span class="f15 w8 num no tr ${row.won < 0 ? 'c-blue' : ''}" style="width:92px;line-height:26px">${i ? '' : D.won(row.won)}</span></div>` }));
    });
    const total = entries.reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0);
    if (rows.length) rows.at(-1).head = true;
    rows.push({ html: rows.length ? `<div class="row btw" style="height:52px"><span class="f16 w8">합계</span>${big(D.won(total), 24)}</div>` : '<p class="m0 tc f15 c-sub" style="padding:60px 0">지출 없음</p>' });
    return deal(rows, H - 62 - 38 - 8, H - 62 - 38 - 8).map(page => wrap(`<div class="row btw bx" style="height:62px;padding:0 24px;border-bottom:2px solid ${C.ink}"><span class="disp" style="font-size:23px">지출 내역</span><span class="f14 w7 num">${entries.length}건</span></div><div style="padding:6px 24px 0">${page.join('')}</div>`));
  }

  /* ---- Plan ---- */
  const wayText = item => { const legs = getItineraryTransits(item).filter(leg => leg && (leg.trans && leg.trans !== 'none' || Number(leg.duration) > 0 || Number(leg.cost) || leg.memo)); return legs.map(leg => { const look = plan.legLook(leg); return [look.label, look.duration ? `${look.duration}분` : '', Number(leg.cost) ? D.won(Number(leg.cost)) : '', String(leg.memo || '').trim()].filter(Boolean).join(' '); }).join(' → '); };
  function details(view, want) {
    const rows = [], head = (title, sub, more = '') => `<div class="row g6" style="height:34px;border-bottom:1.5px solid ${C.ink}"><span class="disp num" style="font-size:19px;line-height:24px">${title}</span><span class="f14 w8 cut">${sub}</span>${more}</div>`;
    const outside = view.outside.filter(item => item.date), groups = [...view.days.map(day => ({ title: `${day.month}.${day.day}`, sub: `${day.weekday} ${esc(day.title || '')}`, items: day.items })), ...[...new Set(outside.map(item => item.date))].sort().map(date => ({ title: esc(P.shortDay(date) || date), sub: '여행 날짜 밖', items: outside.filter(item => item.date === date) }))];
    for (const group of groups) {
      if (!group.items.length) continue;
      const again = head(group.title, group.sub, '<span class="f13 c-sub no auto">이어서</span>'); rows.push({ html: head(group.title, group.sub), head: true });
      group.items.forEach((item, at) => {
        const booking = M.reservationForItem(state, item), look = G.look(item, state), way = want.way && at ? wayText(item) : '', notes = want.memo ? chunks(item.memo, 620) : [], times = [G.short(item.time), G.short(item.endTime)].filter(Boolean).join(' – ') || '시간 미정';
        const line = (icon, tone, value) => `<span class="row g4 top f12 w6 c-sub" style="line-height:17px;overflow-wrap:anywhere">${ic(icon, 14, tone)}<span class="grow">${esc(value)}</span></span>`, facts = [way ? line('train', 'sky', way) : '', want.address && item.location && item.location !== item.place && item.location !== `${state.city || ''} ${item.place}`.trim() ? line('pin', 'pink', item.location) : '', want.code && booking?.reference ? line('ticket', 'yellow', booking.reference) : ''].filter(Boolean);
        Array.from({ length: Math.max(1, notes.length) }, (_, i) => rows.push({ again, html: `<div class="row g10 top" ${i ? 'data-more' : `data-stop="${esc(item.id)}"`} style="padding:6px 0;border-bottom:1px solid ${C.line}"><span class="num f13 w7 no" style="width:88px;line-height:26px;white-space:nowrap">${i ? '' : times}</span><span class="row ctr no b bx bg-${look.tone}" style="width:26px;height:26px;border-radius:8px${i ? ';visibility:hidden' : ''}">${ic(look.icon, 16, 'white')}</span><span class="grow col g2" style="min-width:0;overflow-wrap:anywhere">${i ? '' : `<span class="f15 w7" style="line-height:26px">${esc(G.place(item))}</span>${facts.length ? `<span style="display:flex;flex-wrap:wrap;gap:2px 12px">${facts.join('')}</span>` : ''}`}${notes[i] ? `<span class="f12 w6 c-sub" style="line-height:17px;white-space:pre-wrap">${esc(notes[i])}</span>` : ''}</span></div>` }));
      });
    }
    if (!rows.length) return [];
    return deal(rows, H - 62 - 38 - 8, H - 62 - 38 - 8).map(page => wrap(`<div class="row btw bx" style="height:62px;padding:0 24px;border-bottom:2px solid ${C.ink}"><span class="disp" style="font-size:23px">일정 자세히</span><span class="f14 w7 num">${esc(Trip().periodText(state))}</span></div><div style="padding:6px 24px 0">${page.join('')}</div>`));
  }

  // options: { kind: cost|full, period, want: { charts, pre, memo, address, way, code }, wide, gray, money }
  function build({ kind, period, want, wide = false, gray = false, money = true }) {
    const list = [], add = (label, sheets) => sheets.forEach((sheet, i) => list.push({ label: sheets.length > 1 ? `${label} ${i + 1}` : label, sheet }));
    if (kind === 'full') {
      const view = F.describe(), at = view.days.findIndex(day => day.date === period), part = period === 'all' ? view : at >= 0 ? { ...Draw().slice(view, at, 1), outside: [] } : null;
      if (part?.days.length) { add('일정', Draw().sheets(part, 'pic', { stay: true })); add('시간표', Draw().sheets(part, 'time', { stay: true })); }
      if (part && (want.address || want.memo || want.way || want.code)) add('자세히', details(period === 'all' ? view : { ...view, days: [view.days[at]], outside: [] }, want));
    }
    if (money) { const entries = entriesFor(period, kind !== 'cost' || want.pre || period === F.PRE); add(kind === 'cost' ? '요약' : '지출', [summary(entries, period, { charts: want.charts })]); add('내역', ledger(entries, { memo: want.memo })); }
    const pages = list.map((row, i) => ({ ...row, sheet: { ...row.sheet, html: row.sheet.html.replace('%%PAGE%%', list.length > 1 ? `${i + 1} / ${list.length}` : '') } })), tint = html => gray ? `<div style="filter:grayscale(1)">${html}</div>` : html;
    if (!wide) return pages.map(({ label, sheet }) => ({ label, sheet: { ...sheet, html: tint(sheet.html) } }));
    // Lying paper carries two pages next to each other.
    return Array.from({ length: Math.ceil(pages.length / 2) }, (_, i) => { const two = pages.slice(i * 2, i * 2 + 2); return { label: [...new Set(two.map(row => row.label))].join('·'), sheet: { W: H, H: W, html: tint(`<div style="display:flex;width:${H}px;height:${W}px;background:#fff">${two.map((row, k) => `<div style="width:311px;height:440px;overflow:hidden;box-sizing:border-box;${k ? `border-left:1px dashed ${C.edge}` : ''}">${Draw().scaled(row.sheet, 311, 440)}</div>`).join('')}</div>`) } }; });
  }
  window.TripLog.register('features.reports.pdfSheets', { build, entriesFor, periodText });
})();
