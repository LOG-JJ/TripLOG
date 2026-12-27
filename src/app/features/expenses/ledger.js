(() => {
  'use strict';
  // The expense page: what was spent, day by day, and its budget. Choosing
  // what to see, the order of the list and the open form live here only.
  const S = window.TripLog.ui.sketch, P = window.TripLog.features.expenses.money, Costs = window.TripLog.shared.travelCosts, Order = window.TripLog.shared.expenseOrder, M = window.TripLog.features.travelCompanion.model;
  const { C, ic, esc, act, B, ib, bd, hard, big, seg, lab } = S, tray = window.TripLog.features.glance.tray, toast = value => window.TripLog.ui.toast.show(value);
  const Sheet = () => window.TripLog.features.expenses.sheet, Budget = () => window.TripLog.features.expenses.budget, design = () => window.TripLog.features.redesign.workspace;
  const PRE = '__pretrip__', ART = { 식비: 'restaurant', 교통: 'train', 관광: 'sightseeing', 쇼핑: 'shopping', 숙소: 'hotel', 기타: 'travel' }, SORTS = [['최근순', 'recent'], ['금액순', 'amount'], ['직접 정한 순', 'custom']];
  const fresh = () => ({ tab: 'expenses', cats: [], days: [], payers: [], methods: [], min: '', max: '', query: '', sort: '', filter: false });
  let ui = fresh(), page = null, sheet = null, sorter = null, trip = '', owner = '', picked = '';
  const account = () => window.TripLog.sync.controller.getAccount()?.id || 'device', canEdit = () => design().canEditTripSettings();
  const active = () => activePage === 'budget', today = () => M.dateInZone(M.defaultZone(state) || undefined);
  const entries = () => (state.entries || []).filter(row => row && typeof row === 'object');
  const sortBy = () => ui.sort || (entries().some(row => Order.rank(row) !== null) ? 'custom' : 'recent');
  const hidden = () => { const record = window.TripLogSyncRepository.cached(state.id); return Boolean(record?.role && record.role !== 'owner' && state.collaboration?.privacy?.shareExpenses === false); };

  /* ---- What is shown ---- */
  const limit = value => Number(String(value).replace(/\D/g, '')) || 0;
  const filtering = () => Boolean(ui.cats.length || ui.days.length || ui.payers.length || ui.methods.length || limit(ui.min) || limit(ui.max) || ui.query.trim());
  function matches(entry, use = ui) {
    const amount = Number(entry.amount) || 0, query = use.query.trim().toLowerCase();
    if (use.cats.length && !use.cats.includes(P.catName(entry.category)) || use.days.length && !use.days.includes(entry.date)) return false;
    if (use.payers.length && !use.payers.includes(entry.payerKey || 'leader') || use.methods.length && !use.methods.includes(entry.paymentMethod || 'card')) return false;
    if (limit(use.min) && amount < limit(use.min) || limit(use.max) && amount > limit(use.max)) return false;
    return !query || [entry.description, entry.note, entry.category, P.PAY[entry.paymentMethod]?.[0], P.nameOf(entry.payerKey || 'leader')].some(value => String(value || '').toLowerCase().includes(query));
  }
  const dayTitle = date => { const days = M.days(state), at = days.indexOf(date); return date === PRE ? ['사전 결제', ''] : at >= 0 ? [`DAY ${at + 1}`, P.shortDay(date)] : [P.shortDay(date) || '날짜 미정', '']; };
  function groups(list) {
    const how = sortBy(), rows = how === 'amount' ? list.slice().sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0) || Order.newest(a, b)) : how === 'custom' ? Order.sort(list) : list.slice().sort(Order.newest), now = today();
    if (how !== 'recent') return rows.length ? [{ key: how, title: how === 'amount' ? '금액순' : '직접 정한 순', sub: '', tone: 'pinkL', rows: rows.map(entry => { const row = P.rowOf(entry); return { ...row, when: dayTitle(entry.date)[0] }; }) }] : [];
    const byDay = new Map(); for (const entry of rows) { if (!byDay.has(entry.date)) byDay.set(entry.date, []); byDay.get(entry.date).push(P.rowOf(entry)); }
    return [...byDay].sort(([a], [b]) => (a === PRE) - (b === PRE) || String(b).localeCompare(String(a))).map(([date, own]) => { const [title, sub] = dayTitle(date); return { key: date || 'none', title, sub, tone: date === now ? 'yellow' : date === PRE ? 'lilacL' : 'pinkL', rows: own.sort((a, b) => (b.when.includes(':') ? b.when : '').localeCompare(a.when.includes(':') ? a.when : '')) }; });
  }

  /* ---- Pieces ---- */
  const cost = () => Costs.summarize(state, { date: M.days(state).includes(today()) ? today() : '' });
  const each = value => `<span class="row g4 f13 w7 num bg-white b nw" style="height:26px;border-radius:13px;padding:0 9px 0 6px" aria-label="1인 평균 ${formatWon(value)}">${ic('user', 16, 'pink')}1인 ${P.num(value)}</span>`;
  const spent = (w, now) => tray.slip(w, 74, [['ticket', 'lilac', '사전', now.pretrip], ['coin', 'yellow', '여행 중', now.during], ['sun', 'yellow', '오늘', now.dayTotal]].map(([icon, tone, label, value]) => { const text = P.num(value); return `<div class="col ctr" style="height:100%;align-items:center;gap:2px"><span class="row g5 f13 w7">${ic(icon, 18, tone)}${label}</span><span class="disp num nw" style="font-size:${text.length > 9 ? 14 : w < 330 ? 15 : 17}px;line-height:24px">${text}</span></div>`; }));
  const fit = (text, room, size) => { let z = size; while (z > 20 && S.advance(text, z) > room) z--; return z; };
  const budgetLine = now => { const total = Number(state.totalBudget) || 0, left = total - now.total; return total ? { percent: now.total / total * 100, text: `예산 ${Math.round(now.total / total * 100)}%`, side: `${left < 0 ? '초과' : '남음'} ${formatWon(Math.abs(left))}` } : null; };
  function hero(w, c) {
    const now = cost(), plan = budgetLine(now), px = (w - c) / 2, thin = w < 340, art = thin ? 78 : 108, value = formatWon(now.total), z = fit(value, c - art - 4, thin ? 33 : 40);
    return `${P.band('pink', `<div class="abs" style="right:${Math.max(4, px - 6)}px;top:8px">${P.purse(art)}</div><div style="padding:16px ${px}px 58px"><div class="row g8"><h1 class="m0 f15 w8" id="moneyTitle" tabindex="-1">여행 경비</h1>${now.members > 1 ? each(now.perPerson) : ''}</div><div class="disp num nw" style="font-size:${z}px;line-height:50px;margin-top:4px">${value}</div>${plan ? `<div style="margin-top:14px">${P.gauge(c, plan.percent)}</div><div class="row btw f14 w7 num" style="margin-top:7px"><span>${plan.text}</span><span>${plan.side}</span></div>` : `<button type="button" class="btn g8 bg-white b f14 w8 px14" ${act('money-tab', { value: 'budget' })} style="height:44px;border-radius:22px;margin-top:14px">${ic('purse', 20, 'yellow')}예산 정하기</button>`}</div>`)}<div class="rel" style="width:${c}px;margin:-42px auto 0;z-index:2">${spent(c, now)}</div>`;
  }
  function deskHero(w) {
    const now = cost(), plan = budgetLine(now), value = formatWon(now.total);
    return P.band('pink', `<div class="row g32 px32" style="height:148px"><div class="no"><div class="row g8 f15 w8">여행 경비${now.members > 1 ? each(now.perPerson) : ''}</div><div class="disp num nw" style="font-size:${fit(value, 330, 48)}px;line-height:58px;margin-top:4px">${value}</div></div><div class="grow">${plan ? `<div class="row btw f15 w7 num"><span>${plan.text}</span><span>${plan.side}</span></div><div class="mt8">${P.gauge('100%', plan.percent, 'yellow', 26)}</div>` : `<button type="button" class="btn g8 bg-white b f15 w8 px14" ${act('money-tab', { value: 'budget' })} style="height:48px;border-radius:24px">${ic('purse', 22, 'yellow')}예산 정하기</button>`}</div><div class="no">${spent(390, now)}</div>${w > 1130 ? P.purse(116) : ''}</div>`);
  }
  const daysLabel = () => { const real = ui.days.filter(day => day !== PRE).sort(), pre = ui.days.includes(PRE); return [pre ? '사전' : '', real.length > 1 ? `${P.shortDay(real[0])} – ${P.shortDay(real.at(-1))}` : P.shortDay(real[0])].filter(Boolean).join(', '); };
  // Every condition stays in sight and can be taken off alone.
  function chips() {
    const chip = (icon, tone, label, name, value = '') => `<button type="button" class="btn no g6 f14 w8 bg-${tone} b nw num" ${act('drop', { name, value })} style="height:44px;border-radius:22px;padding:0 10px 0 11px" aria-label="${esc(label)} 조건 빼기">${icon}<span class="cut" style="max-width:150px">${esc(label)}</span>${ic('x', 15)}</button>`;
    return [...ui.cats.map(name => chip(ic(S.category(name).icon, 19, 'white'), S.category(name).tone, name, 'cats', name)), ...(ui.days.length ? [chip(ic('cal', 19, 'white'), 'pink', daysLabel(), 'days')] : []), ...ui.payers.map(key => chip(P.av(key, 22), `${P.toneOf(key)}L`, P.nameOf(key), 'payers', key)), ...ui.methods.map(key => chip(ic(P.PAY[key][1], 19, 'white'), P.PAY[key][2], P.PAY[key][0], 'methods', key)), ...(limit(ui.min) || limit(ui.max) ? [chip(ic('coin', 19, 'white'), 'yellow', `${limit(ui.min) ? P.num(limit(ui.min)) : ''} – ${limit(ui.max) ? P.num(limit(ui.max)) : ''}`, 'range')] : []), ...(ui.query.trim() ? [chip(ic('search', 19), 'grayL', ui.query.trim(), 'query')] : [])].join('');
  }
  function result(w, c, list) {
    const one = ui.cats.length === 1 && S.category(ui.cats[0]), sum = list.reduce((all, row) => all + (Number(row.amount) || 0), 0), whole = cost().total, px = (w - c) / 2, value = formatWon(sum);
    return P.band(one ? one.tone : 'yellow', `<div class="abs" style="right:${Math.max(8, px - 4)}px;bottom:0">${S.picture(ART[ui.cats.length === 1 ? ui.cats[0] : '기타'], 150)}</div><div style="padding:16px ${px}px 18px"><h1 class="m0 row g6 f15 w8" id="moneyTitle" tabindex="-1">${ic(one ? one.icon : 'filter', 21, 'white')}${one ? ui.cats[0] : '거른 지출'}</h1><div class="disp num nw" style="font-size:${fit(value, c - 130, 38)}px;line-height:48px;margin-top:2px">${value}</div><div class="row g12 f14 w7 num" style="margin-top:4px"><span>${list.length}건</span>${whole > 0 ? `<span>전체의 ${Math.round(sum / whole * 100)}%</span>` : ''}</div></div>`);
  }
  const searchBox = w => `<label class="row g8 px14 bg-wash" style="width:${w}px;height:44px;border-radius:12px">${ic('search', 19, '', 'sub')}<span class="grow">${S.input({ type: 'search', id: 'expenseSearch', at: 'data-in="query"', value: ui.query, ph: '지출 검색', label: '지출 검색', max: 80, fs: 15 })}</span></label>`;
  const filterButton = () => ib('filter', '필터와 정렬', { cls: ui.filter || filtering() ? 'bg-yellow b' : 'bg-wash', fill: ui.filter || filtering() ? 'white' : 'yellow', at: act('filter') });
  const sums = () => { const rows = Object.fromEntries(P.CATS.map(name => [name, 0])); for (const entry of entries()) rows[P.catName(entry.category)] += Number(entry.amount) || 0; return rows; };
  const order = values => { const used = P.CATS.filter(name => values[name]).sort((a, b) => values[b] - values[a]); return [...used, ...P.CATS.filter(name => !values[name])]; };
  const handles = () => sortBy() === 'custom' && canEdit() && !filtering() ? row => window.TripLog.ui.sortableList.handle({ label: row.name, instructionsId: 'expenseSortHelp', className: 'ex-handle' }) : null;
  const nothing = () => `<div class="col g12" style="align-items:center;padding:34px 0">${ic('search', 34, 'yellow')}<span class="f16 w7">맞는 지출 없음</span>${B('초기화', { k: 'w', h: 44, fs: 15, at: act('clear') })}</div>`;
  const starts = (desk) => [['add-expense', '지출', 'yellowL', act('add')], ['add-receipt', '영수증', 'orangeL', act('scan')], ['add-booking', '예약에서', 'mintL', act('bookings')]].map(([art, label, tone, at]) => `<button type="button" class="btn grow col b bg-${tone}" ${at} style="flex:1 1 0;height:${desk ? 132 : 92}px;border-radius:16px;padding:9px 0;justify-content:space-between;align-items:center;${hard}">${tray.art(art, desk ? 74 : 46, desk ? 74 : 46)}<span class="f${desk ? 17 : 15} w8 lh20 nw">${label}</span></button>`).join('');
  const planButton = desk => canEdit() && !(Number(state.totalBudget) > 0) ? `<button type="button" class="btn g10 w100 mt16" ${act('budget-edit')} style="height:${desk ? 64 : 60}px;border-radius:16px;border:2px dashed ${C.ink}">${ic('purse', 25, 'yellow')}<span class="f${desk ? 17 : 16} w8">예산 정하기</span></button>` : '';
  const dock = () => canEdit() ? `<div class="row g8 bg-white b pl14 ex-dock" style="height:60px;border-radius:20px;padding-right:7px;${hard}">${ic('spark', 24, 'yellow')}<button type="button" class="btn grow f16 w5 c-sub nw" ${act('line')} style="height:100%;justify-content:flex-start" aria-label="한 줄로 지출 적기"><span class="cut">${esc(window.TripLog.features.quickAdd.workspace.hint())}</span></button>${ib('camera', '영수증 읽기', { fill: 'sky', at: act('scan') })}<button type="button" class="btn row ctr no bg-yellow b" ${act('add')} style="width:46px;height:46px;border-radius:15px" aria-label="지출 추가">${ic('plus', 25)}</button></div>` : '';
  const locked = () => `<div class="px16 pt24"><div style="max-width:560px;margin:0 auto">${P.note('lock', 'mint', '여행 주인이 지출을 비공개로 둠')}</div></div>`;

  /* ---- Phone and desk ---- */
  function phone(w) {
    const all = entries(), c = Math.min(w - 32, 620), wrap = (html, top) => `<section style="width:${c}px;margin:${top}px auto 0">${html}</section>`;
    if (!all.length) return `${P.band('pink', `<div class="row ctr" style="padding:26px 0 0">${S.picture('market', Math.min(270, w - 40))}</div>`)}<section class="tc pt24"><h1 class="m0 disp num" style="font-size:40px;line-height:48px" id="moneyTitle" tabindex="-1">0원</h1><p class="m0 f15 w6 c-sub mt4">항공권, 숙소부터 추가</p></section>${canEdit() ? wrap(`<div class="row g8">${starts()}</div>${planButton()}`, 20) : ''}${dock()}`;
    const list = all.filter(entry => matches(entry)), on = filtering(), values = sums(), grip = handles();
    return `${on ? result(w, c, list) : hero(w, c)}${on ? wrap(`<div class="row g8 wrap">${chips()}<button type="button" class="btn f14 w7 c-sub px8 nw" ${act('clear')} style="height:44px;margin-left:auto">초기화</button></div>`, 16) : wrap(P.kinds([], c, { all: cost().total, order: order(values), z: w < 340 ? 38 : 46, sums: w < 340 ? null : values }), 20)}
${wrap(`<div class="row btw" style="height:44px"><h2 class="m0 row g8 f18 w8">내역<span class="disp num" style="font-size:19px">${list.length}</span></h2><div class="row g8">${ib('search', '지출 검색', { cls: 'bg-wash', at: act('search') })}${filterButton()}</div></div><div class="col g16 mt10" id="expenseRows">${list.length ? groups(list).map(group => P.slip(c, group, { handles: grip })).join('') : nothing()}</div>`, on ? 12 : 16)}${dock()}`;
  }
  function desk(w) {
    const all = entries(), form = Sheet().panel(), side = form || (ui.filter ? { label: '필터', draw: filterPanel } : null), room = w - (side ? 392 : 0), c = room - 60;
    if (!all.length) return `${P.band('pink', `<div class="row ctr" style="height:${side ? 220 : 300}px;align-items:flex-end"><div style="margin-bottom:-6px">${S.picture('market', side ? 340 : 460)}</div></div>`)}<div class="row str"><section class="grow col" style="align-items:center;padding:30px 32px 44px"><h2 class="m0 disp num" style="font-size:64px;line-height:74px">0원</h2><div class="mt24" style="width:${Math.min(760, c)}px">${canEdit() ? `<div class="row g8">${starts(true)}</div>${planButton(true)}` : ''}</div></section>${side ? aside(side) : ''}</div>`;
    const list = all.filter(entry => matches(entry)), on = filtering(), values = sums(), grip = handles(), wide = room > 1000, sum = list.reduce((total, row) => total + (Number(row.amount) || 0), 0), whole = cost().total;
    return `${deskHero(w)}<div class="row str" style="min-height:calc(100dvh - 240px)"><section class="grow" style="padding:22px 28px 32px 32px"><div class="row btw g16"><div style="width:470px">${P.kinds(ui.cats, 470, { all: whole, order: order(values), z: 50, sums: values })}</div><div class="row g8">${searchBox(wide ? 220 : Math.max(120, c - 470 - 78))}${filterButton()}</div></div>${on ? `<div class="row btw g16 mt20 b bg-${ui.cats.length === 1 ? S.category(ui.cats[0]).tone : 'yellow'}L" style="min-height:78px;border-radius:18px;padding:12px 18px;${hard}"><span class="row g8 wrap">${chips()}</span><span class="row g16 no"><span class="f15 w7 num">${list.length}건</span>${whole > 0 ? `<span class="f15 w7 num">${Math.round(sum / whole * 100)}%</span>` : ''}${big(formatWon(sum), 28)}</span></div>` : ''}<div class="col g16 mt20" id="expenseRows">${list.length ? groups(list).map(group => P.slip(c, group, { desk: true, on: picked, handles: grip })).join('') : nothing()}</div></section>${side ? aside(side) : ''}</div>`;
  }
  const aside = side => `<aside class="no" aria-label="${side.label}" data-key="aside" style="width:392px;padding:20px 20px 28px;border-left:${bd}">${side.draw(350)}</aside>`;

  /* ---- Filter ---- */
  const dayChip = (top, label, value) => { const on = ui.days.includes(value); return `<button type="button" aria-pressed="${on}" class="btn col no ${on ? 'bg-yellow' : 'bg-white'}" ${act('day', { value })} aria-label="${esc(value === PRE ? '사전 결제' : `${top}요일 ${label}일`)}" style="flex:1 0 50px;height:60px;border-radius:13px;align-items:center;justify-content:center;border:${on ? `2.5px solid ${C.ink};box-shadow:0 2.5px 0 ${C.ink}` : `1.5px solid ${C.edge}`}"><span class="f13 w7 lh18 ${on ? '' : 'c-sub'}">${top}</span><span class="disp num ${on ? '' : 'c-sub'}" style="font-size:18px;line-height:22px">${label}</span></button>`; };
  function filterBody(w) {
    const days = [...new Set([...M.days(state), ...entries().map(row => row.date).filter(date => /^\d{4}-/.test(date))])].sort(), count = entries().filter(entry => matches(entry)).length, range = (name, label) => `<label class="row grow b px14" style="height:50px;border-radius:14px">${S.input({ id: `expense-${name}`, at: `data-in="range" data-name="${name}" style="font-weight:700"`, value: ui[name] ? P.num(limit(ui[name])) : '', ph: label, mode: 'numeric', max: 15, label, fs: 16 })}<span class="f15 w7 no">원</span></label>`;
    return `${lab('분류', 4)}${P.kinds(ui.cats.length ? ui.cats : ['-'], w, { z: 50 })}${lab('날짜', 22)}<div class="row g6" data-scroll="filter-days" style="overflow:auto hidden;padding-bottom:4px">${dayChip('사전', '결제', PRE)}${days.map(date => dayChip('일월화수목금토'[new Date(`${date}T12:00:00Z`).getUTCDay()], Number(date.slice(8)), date)).join('')}</div>
${P.members().length > 1 ? `${lab('낸 사람', 22)}${P.who(ui.payers, w, { many: true, name: 'by' })}` : ''}${lab('결제 수단', 22)}${P.pays(ui.methods, { name: 'means' })}${lab('금액', 22)}<div class="row g8">${range('min', '최소')}<span class="f16 w7">–</span>${range('max', '최대')}</div>${lab('정렬', 22)}${seg(SORTS.map(([label, value]) => [label, act('sort', { value })]), SORTS.findIndex(row => row[1] === sortBy()), { label: '정렬', px: 8 })}<div class="row g10 mt24">${B('초기화', { k: 'w', at: act('clear') })}${B(`${count}건 보기`, { cls: 'grow', at: act('filter-close') })}</div>`;
  }
  const filterPanel = w => `<div class="row btw mb12" data-docked-form><h2 class="m0 f20 w8" id="expenseFilterTitle" tabindex="-1">필터</h2>${ib('x', '닫기', { at: act('filter-close'), st: 'margin-right:-6px' })}</div>${filterBody(w)}`;

  /* ---- Actions ---- */
  const flip = (list, value) => list.includes(value) ? list.filter(row => row !== value) : [...list, value];
  const clear = () => { const { tab, filter } = ui; ui = { ...fresh(), tab, filter }; draw(); };
  const chosen = (name, value) => { ui[name] = value ? flip(ui[name], value) : []; draw(); };
  const own = {
    'money-tab': node => open(node.dataset.value, node),
    'open-expense': node => { picked = node.dataset.id; ui.filter = false; Sheet().open({ id: node.dataset.id, from: node }); },
    add: node => { ui.filter = false; picked = ''; Sheet().open({ from: node, prefill: ui.days.length === 1 ? { date: ui.days[0] } : {} }); }, scan: node => window.TripLog.features.expenses.receipt.open(node),
    bookings: () => window.TripLog.features.travelCompanion.workspace.open('wallet'), line: () => window.TripLog.features.quickAdd.workspace.open({ type: true }), search: () => window.TripLog.features.search.workspace.open({ query: '' }),
    day: node => chosen('days', node.dataset.value), by: node => chosen('payers', node.dataset.key), means: node => chosen('methods', node.dataset.value),
    sort: node => { ui.sort = node.dataset.value; draw(); }, clear,
    drop: node => { const { name, value } = node.dataset; if (name === 'range') { ui.min = ui.max = ''; } else if (name === 'query') ui.query = ''; else ui[name] = value ? ui[name].filter(row => row !== value) : []; draw(); },
    filter: node => { if (page && wideNow()) { ui.filter = !ui.filter; if (ui.filter && Sheet().isOpen()) Sheet().close(); draw(); if (ui.filter) document.querySelector('#expenseFilterTitle')?.focus({ preventScroll: true }); return; } sheet ||= S.screen({ id: 'expenseFilter', title: '필터', width: 440, draw: ({ w }) => filterBody(w), acts, inputs, onClose: () => page?.draw() }); sheet.open({ returnFocus: node }); },
    'filter-close': () => { ui.filter = false; if (sheet?.isOpen()) sheet.close(); draw(); },
  };
  // The kind row filters the list; inside the form it sets that expense.
  const acts = { ...Sheet().acts, ...Budget().acts, ...own, kind: node => { if (node.closest('aside') && Sheet().isOpen()) { Sheet().acts.kind(node); return; } chosen('cats', node.dataset.value); } };
  const inputs = { ...Sheet().inputs, query: node => { ui.query = node.value; draw(); }, range: node => { const value = limit(node.value); ui[node.dataset.name] = value ? P.num(value) : ''; node.value = ui[node.dataset.name]; draw(); } };

  /* ---- The page ---- */
  const wideNow = () => matchMedia('(min-width: 1100px)').matches && (page?.host.clientWidth || 0) >= 900;
  function body({ w, desk: wide }) {
    const budget = ui.tab === 'budget', tabs = P.tabs(ui.tab, wide);
    const head = wide ? P.top(budget ? '예산' : '지출', `${tabs}${!canEdit() ? '' : budget ? (Number(state.totalBudget) > 0 ? B('수정', { icon: 'edit', h: 48, fs: 15, k: 'w', ifill: 'yellow', at: act('budget-edit') }) : '') : entries().length || Sheet().isOpen() ? `${B('영수증', { icon: 'receipt', k: 'w', h: 48, fs: 15, ifill: 'yellow', at: act('scan') })}${B('지출 추가', { icon: 'plus', h: 48, fs: 15, at: act('add') })}` : ''}`) : `<div class="px16 pb12">${tabs}</div>`;
    return `${head}<div role="tabpanel" aria-label="${budget ? '예산' : '지출'}" data-key="money-${ui.tab}">${hidden() ? locked() : budget ? Budget().draw({ w, desk: wide }) : wide ? desk(w) : phone(w)}</div>`;
  }
  function sortable() {
    const list = page.host.querySelector('[data-expense-rows=custom]'); if (!list || !handles()) { sorter = null; return; }
    if (sorter?.list === list) { sorter.engine.refresh(); return; }
    list.parentElement.querySelectorAll('.tl-sort-announcement').forEach(node => node.remove());
    const engine = window.TripLog.ui.sortableList.setup({ list, itemSelector: '.ex-line', rowSelector: '.ex-line', group: 'expense', label: '지출', instructionsId: 'expenseSortHelp', getScope: () => `${account()}:${state.id}`, enabled: () => Boolean(handles()), find: findEntry, getItems: () => Order.sort(entries()), getLabel: entry => entry.description,
      move: (id, target, placement) => { const next = Order.move(state.entries, id, target, placement); return next.changed ? window.TripLog.persistence.changes.save({ entries: next.items }, { title: '순서 변경', note: findEntry(id)?.description }) : false; } });
    sorter = { list, engine }; engine.refresh();
  }
  function draw() {
    if (sheet?.isOpen()) sheet.draw();
    if (!active() || !page) return;
    picked = Sheet().editId() || ''; page.draw(); sortable();
  }
  function address() { if (!active()) return; const url = new URL(location.href); url.searchParams.set('moneyTab', ui.tab); if (url.href !== location.href) history.replaceState({ ...history.state, page: 'budget' }, '', url); }
  function open(tab = 'expenses') {
    if (tab === 'settlement') { design().navigate('settlement'); document.querySelector('#settlementPage #moneyTitle')?.focus({ preventScroll: true }); return; }
    ui.tab = tab === 'budget' ? 'budget' : 'expenses'; if (ui.tab === 'budget' && Sheet().isOpen()) Sheet().close();
    if (!active()) design().navigate('budget'); address(); draw(); window.scrollTo({ top: 0, behavior: 'auto' }); page?.host.querySelector('#moneyTitle, [aria-selected=true]')?.focus({ preventScroll: true });
  }
  // Shows one category, such as from the suitcase of another page.
  function only(category) { const { tab } = fresh(); ui = { ...fresh(), tab, cats: category ? [P.catName(category)] : [] }; open('expenses'); }
  // After saving, the row that was written comes into view.
  function show(id) { if (!active()) return; const entry = findEntry(id); if (entry && filtering() && !matches(entry)) clear(); else draw(); page?.host.querySelector(`.ex-line[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  function setup() { if (page) return; const host = document.createElement('div'); host.id = 'moneyPage'; document.querySelector('#budgetPage').replaceChildren(host); page = S.mount(host, { draw: body, acts, inputs }); }
  function render() {
    if (!page) setup();
    if (trip !== state.id || owner !== account()) { const first = !trip; if (!first) { Sheet().reset(); ui = { ...fresh(), tab: ui.tab }; if (sheet?.isOpen()) sheet.close(); } trip = state.id; owner = account(); sorter = null; if (first && new URL(location.href).searchParams.get('moneyTab') === 'budget') ui.tab = 'budget'; }
    if (active()) address(); draw(); Budget().watch();
  }
  window.TripLog.register('features.expenses.ledger', { render, draw, open, only, show, canDock: wideNow, root: () => page?.host, setTab: open });
})();
