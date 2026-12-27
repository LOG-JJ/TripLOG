(() => {
  'use strict';
  // Small windows for choosing one thing: a time, a day, or a row in a list.
  const S = window.TripLog.ui.sketch, W = window.TripLog.ui.wheel, { C, ic, esc, act, B, ib, bd, hard } = S;
  const pad = value => String(value).padStart(2, '0'), minutes = value => /^\d{2}:\d{2}$/.test(value || '') ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : null;
  const month = (value, add = 0) => { const [y, m] = value.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + add, 1)).toISOString().slice(0, 7); };
  const shift = (value, add) => new Date(Date.parse(`${value}T12:00:00Z`) + add * 86400000).toISOString().slice(0, 10);
  let clock = null, sheet = null, rows = null, t = null, d = null, l = null;

  // { title, value: 'HH:MM', clear: '미정', onPick(value) }
  function time(options, from) {
    t = { ...options, now: minutes(options.value) ?? minutes(options.start) ?? 600 };
    clock ||= S.screen({ id: 'skTimePick', width: 380, title: () => t?.title || '시간', right: () => t?.clear ? `<button type="button" class="btn f14 w7 c-sub px10" style="height:44px" ${act('clear')}>${esc(t.clear)}</button>` : '',
      draw: ({ w }) => { if (!t) return ''; const m = t.now % 60, steps = Array.from({ length: 12 }, (_, i) => i * 5), marks = steps.includes(m) ? steps : [...steps, m].sort((a, b) => a - b), side = w < 300 ? 10 : 36;
        return `<div class="rel row ctr" style="height:200px"><span class="abs bg-yellowL" style="left:${side}px;right:${side}px;top:78px;height:44px;border-radius:14px;border:${bd}"></span><div class="rel row" style="gap:18px;z-index:1">${W.markup('hour', Array.from({ length: 24 }, (_, i) => i), Math.floor(t.now / 60), { label: '시', unit: '시' })}<span class="disp" style="font-size:29px;line-height:40px">:</span>${W.markup('minute', marks, m, { label: '분', unit: '분' })}</div></div><div class="mt18">${B('확인', { cls: 'w100', at: act('done') })}</div>`; },
      after: () => W.bind(clock.dialog, (part, value) => { if (!t) return; t.now = part === 'hour' ? value * 60 + t.now % 60 : Math.floor(t.now / 60) * 60 + value; clock.draw(); }),
      onClose: () => { t = null; },
      acts: { clear: () => { const done = t.onPick; clock.close(); done(''); }, done: () => { W.flush(clock.dialog); const done = t.onPick, value = `${pad(Math.floor(t.now / 60))}:${pad(t.now % 60)}`; clock.close(); done(value); } } });
    clock.open({ returnFocus: from });
  }

  // A month grid. days: marked trip days; min and max keep the choice in range.
  function grid(at) {
    const [y, m] = at.month.split('-').map(Number), blank = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), count = new Date(Date.UTC(y, m, 0)).getUTCDate(), marks = new Set(at.days || []), focus = at.value?.startsWith(at.month) ? at.value : `${at.month}-01`;
    return `<div class="row btw mb8">${ib('left', '이전 달', { at: act('month', { value: -1 }), i: 18 })}<b class="disp" style="font-size:21px;line-height:28px" aria-live="polite">${y}.${m}</b>${ib('right', '다음 달', { at: act('month', { value: 1 }), i: 18 })}</div><div style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px" role="group" aria-label="${y}년 ${m}월">${[...'일월화수목금토'].map(day => `<span class="tc f13 w6 c-sub" style="line-height:26px" aria-hidden="true">${day}</span>`).join('')}${Array.from({ length: count }, (_, i) => { const value = `${at.month}-${pad(i + 1)}`, on = value === at.value, off = at.min && value < at.min || at.max && value > at.max; return `<button type="button" class="btn w100" ${act('date', { value })} aria-label="${m}월 ${i + 1}일" aria-pressed="${on}" tabindex="${value === focus ? 0 : -1}" ${off ? 'disabled' : ''} style="height:44px;justify-content:center;${i ? '' : `grid-column:${blank + 1}`}"><span class="row ctr disp" style="width:40px;height:40px;border-radius:50%;font-size:18px;line-height:1;${on ? `background:${C.yellow};border:2.5px solid ${C.ink}` : marks.has(value) ? `background:${C.yellowL}` : ''}">${i + 1}</span></button>`; }).join('')}</div>`;
  }
  function date(options, from) {
    d = { ...options, month: (options.value || options.near || options.days?.[0] || new Date().toISOString().slice(0, 10)).slice(0, 7) };
    sheet ||= S.screen({ id: 'skDatePick', width: 400, title: () => d?.title || '날짜', right: () => d?.clear ? `<button type="button" class="btn f14 w7 c-sub px10" style="height:44px" ${act('clear')}>${esc(d.clear)}</button>` : '', draw: () => d ? `${d.top || ''}${grid(d)}` : '',
      onClose: () => { d = null; },
      acts: { month: target => { d.month = month(`${d.month}-01`, Number(target.dataset.value)); sheet.draw(); }, clear: () => { const done = d.onPick; sheet.close(); done(''); }, date: target => { const done = d.onPick; sheet.close(); done(target.dataset.value); } } });
    sheet.open({ returnFocus: from });
    if (!sheet.dialog.skKeys) { sheet.dialog.skKeys = true; sheet.dialog.addEventListener('keydown', event => { const cell = event.target.closest('[data-act=date]'), add = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key]; if (!cell || !add) return; event.preventDefault(); const next = shift(cell.dataset.value, add); if (next.slice(0, 7) !== d.month) { d.month = next.slice(0, 7); sheet.draw(); } sheet.find(`[data-act=date][data-value="${next}"]`)?.focus({ preventScroll: true }); }); }
  }

  // rows: [{ id, label, note, icon, tone, art, value }]
  function list(options, from) {
    l = { ...options, query: '' };
    rows ||= S.screen({ id: 'skListPick', width: () => l?.width || 460, title: () => l?.title || '', draw: () => {
      if (!l) return ''; const query = l.query.trim().toLocaleLowerCase('ko-KR'), shown = l.rows.filter(row => !query || `${row.label} ${row.note || ''}`.toLocaleLowerCase('ko-KR').includes(query));
      return `${l.rows.length > 7 ? `<label class="row g8 bg-wash px14 mb12" style="height:48px;border-radius:14px">${ic('search', 20)}${S.input({ type: 'search', value: l.query, at: 'data-in="query"', label: '찾기', ph: l.ph || '찾기', id: 'skListQuery' })}</label>` : ''}<div class="col g8">${shown.map(row => { const on = row.id === l.value; return `<button type="button" aria-pressed="${on}" class="btn w100 g12 ${on ? 'bg-yellowL' : 'bg-white'}" ${act('row', { id: row.id })} style="min-height:60px;border-radius:15px;border:${on ? `2.5px solid ${C.ink};${hard}` : `1.5px solid ${C.edge}`};padding:7px 12px">${row.art || (row.icon ? `<span class="row ctr no b bg-${row.tone || 'wash'}" style="width:40px;height:40px;border-radius:12px">${ic(row.icon, 22, 'white')}</span>` : '')}<span class="grow"><span class="f16 w8 lh22 cut" style="display:block">${esc(row.label)}</span>${row.note ? `<span class="f13 c-sub lh18 cut num" style="display:block">${esc(row.note)}</span>` : ''}</span>${row.value ? `<span class="f15 w8 num no nw">${esc(row.value)}</span>` : ''}</button>`; }).join('') || '<p class="m0 tc f15 c-sub" style="padding:22px 0">없음</p>'}</div>${l.add ? `<button type="button" class="btn g8 w100 mt10 f15 w8" ${act('add')} style="height:54px;border-radius:15px;border:2px dashed ${C.ink}">${ic('plus', 19)}${esc(l.add.label)}</button>` : ''}`; },
      onClose: () => { l = null; },
      acts: { row: target => { const done = l.onPick; rows.close(); done(target.dataset.id); }, add: () => { const run = l.add.run; rows.close(); run(); } }, inputs: { query: target => { l.query = target.value; rows.draw(); } } });
    rows.open({ returnFocus: from });
  }
  window.TripLog.register('ui.pick', { time, date, list, grid, month, shift });
})();
