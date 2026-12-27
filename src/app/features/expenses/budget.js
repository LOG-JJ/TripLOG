(() => {
  'use strict';
  // The budget tab: today's bill, spending per day, and how much of each
  // category is left. The whole budget stays in totalBudget; categories are
  // optional and live beside the settlement (settlement/marks.js).
  const S = window.TripLog.ui.sketch, P = window.TripLog.features.expenses.money, K = window.TripLog.ui.kit, Marks = window.TripLog.features.settlement.marks, X = window.TripLog.shared.expenseAllocation, Costs = window.TripLog.shared.travelCosts;
  const { C, ic, esc, act, B, H, big, bd, hard } = S, tray = window.TripLog.features.glance.tray, M = window.TripLog.features.travelCompanion.model;
  const toast = value => window.TripLog.ui.toast.show(value), canEdit = () => window.TripLog.features.redesign.workspace.canEditTripSettings();
  const USUAL = { 식비: 25, 교통: 20, 관광: 10, 쇼핑: 10, 숙소: 30, 기타: 5 };
  let edit = null, sheet = null, seen = { trip: '', part: 0 };

  function read() {
    const today = M.dateInZone(M.defaultZone(state) || undefined), dates = M.days(state), during = dates.includes(today), cost = Costs.summarize(state, { date: during ? today : '' }), total = Number(state.totalBudget) || 0, plans = Marks.budgets(state), spent = Object.fromEntries(P.CATS.map(name => [name, 0]));
    for (const entry of state.entries || []) spent[P.catName(entry.category)] += Number(entry.amount) || 0;
    const now = window.TripLog.features.overview.workspace.budget({ today, dates }), days = dates.map(date => ({ date, amount: Costs.summarize(state, { date }).dayTotal, today: date === today, ahead: date > today, day: Number(date.slice(8)), weekday: '일월화수목금토'[new Date(`${date}T12:00:00Z`).getUTCDay()] }));
    return { today, dates, during, before: dates.length && today < dates[0], cost, total, left: total - cost.total, percent: total ? cost.total / total * 100 : 0, plans, spent, now, days, dayNo: dates.indexOf(today) + 1, perDay: now?.perDay || 0 };
  }
  const label = view => view.during ? `DAY ${view.dayNo}` : view.before ? '여행 전' : view.dates.length ? '여행 끝' : '날짜 미정';
  const bill = (w, view) => K.budgetBill(w, { perDay: Math.max(0, view.perDay), spent: view.cost.dayTotal, left: view.now ? view.now.today : 0, icons: view.now?.icons || [], id: 'money' });
  const none = w => `<button type="button" class="btn w100 g10" ${act('budget-edit')} ${canEdit() ? '' : 'disabled'} style="width:${w}px;height:96px;border-radius:18px;border:2px dashed ${C.ink};background:#fff">${ic('purse', 28, 'yellow')}<span class="f17 w8">예산 정하기</span></button>`;
  const alarm = () => `<div class="row g10 px14 b" style="height:62px;border-radius:16px">${ic('bell', 24, 'yellow')}<span class="grow f15 w8">하루 예산 80% 알림</span>${S.switcher('하루 예산 80% 알림', Marks.alert(state), act('budget-alert'))}</div>`;
  const rows = (view, base) => { const shown = P.CATS.filter(name => view.spent[name] || view.plans[name]).map(name => ({ name, spent: Math.max(0, view.spent[name]), plan: view.plans[name] || 0 })).sort((a, b) => b.spent - a.spent); return shown.length ? shown.map((row, i) => base(row, i)).join('') : `<p class="m0 tc f15 c-sub" style="padding:24px 0">지출 없음</p>`; };
  const daily = (w, view, max) => view.days.length ? `<div class="gl">${tray.money(view.days, w, { max, perDay: view.perDay })}</div>` : P.note('cal', 'pink', '여행 날짜 정한 뒤 표시');
  const leftText = view => `${big(formatWon(Math.abs(view.left)), 32)}<span class="f14 w7">${view.left < 0 ? '초과' : '남음'}</span>`;

  function phone(w) {
    const view = read(), c = Math.min(w - 32, 560), px = (w - c) / 2, wrap = (html, top) => `<section style="width:${c}px;margin:${top}px auto 0">${html}</section>`;
    return `${P.band('yellow', `<div style="padding:16px ${px}px 14px">${H('오늘 예산', P.now(label(view), 'white'))}<div class="mt10">${view.total ? bill(c, view) : none(c)}</div></div>`)}
${wrap(`${H('일자별 지출', `<span class="row g5 f13 w7 c-sub">${ic('ticket', 18, 'lilac')}사전 결제 제외</span>`)}<div class="mt12">${daily(c, view, 104)}</div>`, 24)}
${wrap(`${H(view.total ? '전체 예산' : '분류별 지출', canEdit() ? B(view.total ? '수정' : '예산', { icon: 'edit', k: 'w', h: 44, fs: 14, ifill: 'yellow', cls: 'px12', at: act('budget-edit') }) : '')}${view.total ? `<div class="row btw end mt4 wrap" style="column-gap:12px"><span class="row g8 base">${leftText(view)}</span><span class="f14 w7 c-sub num" style="padding-bottom:6px">전체 ${formatWon(view.total)}</span></div><div class="mt10">${P.gauge(c, view.percent, 'yellow', 26)}</div>` : ''}`, 28)}
${wrap(rows(view, P.pocket), 20)}${wrap(alarm(), 10)}`;
  }
  function desk(w) {
    const view = read(), left = Math.min(520, Math.round((w - 104) * .47)), right = w - 104 - left;
    return `${P.band('yellow', `<div class="row g40 px32" style="min-height:216px"><div class="no" style="width:${left}px"><div class="row btw mb12"><h2 class="m0 f18 w8">오늘 예산</h2>${P.now(label(view), 'white')}</div>${view.total ? bill(left, view) : none(left)}</div><div class="grow"><div class="f18 w8">${view.total ? '전체 예산' : '쓴 돈'}</div>${view.total ? `<div class="row btw end" style="margin-top:6px"><span class="row g8 base">${big(formatWon(Math.abs(view.left)), 44)}<span class="f16 w7">${view.left < 0 ? '초과' : '남음'}</span></span><span class="f15 w7 num" style="padding-bottom:10px">전체 ${formatWon(view.total)}</span></div><div class="mt8">${P.gauge(right, view.percent, 'pink', 30)}</div><div class="row btw mt8 f15 w7 num"><span>쓴 돈 ${formatWon(view.cost.total)}</span><span>${Math.round(view.percent)}%</span></div>` : `<div style="margin-top:6px">${big(formatWon(view.cost.total), 44)}</div>`}</div></div>`)}
<div class="px32 pt24 pb32 row g40 top"><section class="no" style="width:${left}px">${H('일자별 지출', `<span class="row g5 f14 w7 c-sub">${ic('ticket', 19, 'lilac')}사전 결제 제외</span>`, { f: 20 })}<div class="mt12">${daily(left, view, 176)}</div><div class="mt20">${alarm()}</div></section><section class="grow">${H('분류별', `<span class="f14 w7 c-sub num">${P.CATS.filter(name => view.spent[name] || view.plans[name]).length}개</span>`, { f: 20 })}<div class="mt4">${rows(view, P.pocket)}</div></section></div>`;
  }
  const draw = ({ w, desk: wide }) => wide ? desk(w) : phone(w);

  /* ---- Editing ---- */
  const clean = value => Math.min(Number.MAX_SAFE_INTEGER, Number(String(value ?? '').replace(/\D/g, '')) || 0), sum = () => P.CATS.reduce((all, name) => all + (edit.rows[name] || 0), 0);
  const step = () => edit.total >= 1000000 || !edit.total ? 10000 : edit.total >= 100000 ? 5000 : 1000;
  function spread() {
    const weights = P.CATS.map(name => edit.rows[name] || 0), base = weights.some(Boolean) ? weights : P.CATS.map(name => Math.max(0, edit.spent[name])), use = base.some(Boolean) && !(weights.every(value => !value) && base.filter(Boolean).length < 3) ? base : P.CATS.map(name => USUAL[name]);
    X.distribute(edit.total, use).forEach((value, i) => { edit.rows[P.CATS[i]] = value; });
  }
  const matched = () => { const gap = edit.total - sum(); return !sum() ? '' : !gap ? `<span class="row g5 f14 w7 num">${ic('check', 18, '', 'green')}합계 일치</span>` : `<span class="f14 w7 num ${gap < 0 ? 'c-red' : 'c-sub'}">${gap < 0 ? '초과' : '남음'} ${formatWon(Math.abs(gap))}</span>`; };
  const paper = (w, h) => `<div class="rel" style="width:${w}px;height:${h}px">${P.paper(w, h - 4, { tone: 'yellow', head: 46 })}<div class="rel px16"><div class="row btw" style="height:46px"><span class="f15 w8">전체</span><span class="row g5 f14 w7 num">${ic('user', 18, 'white')}1인 ${formatWon(Math.round(edit.total / P.members().length))}</span></div><label class="row btw g8" style="height:${h - 62}px"><span class="no" style="width:${Math.min(w - 90, Math.ceil(S.advance(P.num(edit.total || 0), 34)) + 8)}px">${S.input({ id: 'budgetTotal', at: 'data-in="total" data-enter="save" style="font-family:var(--sk-disp);height:46px;line-height:46px"', value: edit.total ? P.num(edit.total) : '', ph: '0', mode: 'numeric', max: 18, label: '전체 예산', fs: 34 })}</span><span class="disp grow" style="font-size:24px">원</span>${ic('edit', 23, 'yellow')}</label></div></div>`;
  const pm = (name, delta, icon) => `<button type="button" class="btn no bg-white b" ${act('budget-step', { value: name, delta })} style="width:40px;height:40px;border-radius:50%" aria-label="${name} 예산 ${delta < 0 ? '줄이기' : '늘리기'}">${ic(icon, 19)}</button>`;
  const line = (name, i, h = 66, slim = false) => { const own = S.category(name), value = edit.rows[name] || 0; return `<div class="row ${slim ? 'g4' : 'g10'} ${i ? 'bt' : ''}" style="height:${h}px"><span class="row ctr no b bg-${own.tone}" style="width:40px;height:40px;border-radius:12px">${ic(own.icon, 22, 'white')}</span><span class="grow" style="min-width:0"><span class="f15 w8 lh22" style="display:block">${name}</span><span class="f13 w6 c-sub num lh18 nw" style="display:block">${slim ? '' : '씀 '}${P.num(edit.spent[name])}</span></span>${pm(name, -1, 'minus')}<span class="tc no" style="width:${slim ? 76 : 92}px;height:40px">${S.input({ id: `budget-${name}`, at: `data-in="row" data-name="${name}" style="font-family:var(--sk-disp);text-align:center;height:40px"`, value: value ? P.num(value) : '', ph: '0', mode: 'numeric', max: 15, label: `${name} 예산`, fs: slim ? 15 : 18 })}</span>${pm(name, 1, 'plus')}</div>`; };
  const perDay = () => { const { dates, today, during, cost } = edit.view, days = dates.filter(date => date >= today).length || dates.length; return days ? Math.max(0, Math.floor((edit.total - cost.total + (during ? cost.dayTotal : 0)) / days)) : 0; };
  const dayBox = () => `<div class="row btw bg-mintL px14 f15 w8" style="height:50px;border-radius:12px"><span class="row g6">${ic('sun', 21, 'yellow')}하루</span>${big(formatWon(perDay()), 20)}</div>`;
  const auto = () => edit.total && edit.total !== sum() ? `<button type="button" class="btn g6 f14 w8 bg-yellowL b px12" ${act('budget-auto')} style="height:36px;border-radius:18px">${ic('pie', 18, 'mint')}자동 배분</button>` : '';
  const buttons = () => `<div class="row g10 mt16">${B('취소', { k: 'w', at: act('close') })}${B(edit.saving ? '저장 중' : '저장', { cls: 'grow', at: act('save'), off: edit.saving })}</div>`;
  function form({ w }) {
    if (!edit) return '';
    const head = `<div class="row btw" style="min-height:40px"><h2 class="m0 f16 w8">분류별</h2><span class="row g8">${matched()}${auto()}</span></div>`;
    if (w < 700) return `${paper(w, 126)}<div class="mt12">${head}</div>${P.CATS.map((name, i) => line(name, i, 66, w < 320)).join('')}<div class="mt12">${dayBox()}</div>${buttons()}`;
    const packed = P.CATS.filter(name => edit.rows[name]).map(name => ({ category: name, amount: edit.rows[name] }));
    return `<div class="row g28 top"><div class="no" style="width:330px">${paper(330, 136)}${packed.length ? `<div class="mt20" inert>${K.suitcase(330, Costs.categoryShares(packed))}</div>` : ''}<div class="mt20">${dayBox()}</div></div><div class="grow">${head}${P.CATS.map((name, i) => line(name, i, 62)).join('')}${buttons()}</div></div>`;
  }
  async function save() {
    if (!edit || edit.saving) return; if (edit.trip !== state.id) { sheet.close(); return; }
    edit.saving = true; sheet.draw(); const now = edit, patch = { totalBudget: now.total };
    if (JSON.stringify(now.rows) !== now.before) patch.settlement = Marks.setBudgets(state, now.rows);
    const saved = await window.TripLog.persistence.changes.save(patch, { title: '예산 저장', note: now.total ? formatWon(now.total) : '예산 없음', icon: 'purse' });
    now.saving = false; if (edit !== now) return; if (saved) sheet.close(); else sheet.draw();
  }
  const setTotal = value => { edit.total = clean(value); };
  const typing = (node, run) => { const tail = node.value.length - (node.selectionStart ?? node.value.length); run(node.value); sheet.draw(); const at = Math.max(0, node.value.length - tail); node.setSelectionRange?.(at, at); };
  function open(from) {
    if (!canEdit()) { toast({ title: '보기 전용', icon: 'lock', tone: 'yellow' }); return; }
    const view = read(), rows = Object.fromEntries(P.CATS.map(name => [name, view.plans[name] || 0]));
    edit = { trip: state.id, view, total: view.total, rows, before: JSON.stringify(rows), spent: view.spent, saving: false };
    sheet ||= S.screen({ id: 'budgetEditor', title: '예산 수정', width: 900, draw: form, onClose: () => { edit = null; }, inputs: { total: node => typing(node, setTotal), row: node => typing(node, value => { edit.rows[node.dataset.name] = clean(value); }) }, acts: {
      save, 'budget-auto': () => { spread(); sheet.draw(); }, 'budget-step': node => { const { value, delta } = node.dataset; edit.rows[value] = Math.max(0, (edit.rows[value] || 0) + Number(delta) * step()); sheet.draw(); } } });
    sheet.open({ returnFocus: from }); if (!view.total) sheet.find('#budgetTotal')?.focus({ preventScroll: true });
  }
  // The day is told once when it passes 80%, after any other notice is gone.
  function watch() {
    const view = read(), part = view.during && view.perDay > 0 ? view.cost.dayTotal / view.perDay : 0, before = seen.trip === state.id ? seen.part : null;
    seen = { trip: state.id, part }; if (before === null || before >= .8 || part < .8 || !Marks.alert(state)) return;
    const trip = state.id; setTimeout(() => { if (state.id !== trip || seen.part < .8) return; toast({ title: `오늘 예산 ${Math.round(seen.part * 100)}%`, note: part >= 1 ? '하루 예산 초과' : `남음 ${formatWon(Math.max(0, read().now?.today || 0))}`, icon: 'bell', tone: 'yellow', act: { label: '보기', run: () => window.TripLog.features.expenses.ledger.open('budget') } }); }, 8400);
  }
  const acts = { 'budget-edit': node => open(node), 'budget-alert': async () => { if (!canEdit()) { toast({ title: '보기 전용', icon: 'lock', tone: 'yellow' }); return; } await window.TripLog.persistence.changes.save({ settlement: Marks.setAlert(state, !Marks.alert(state)) }); } };
  window.TripLog.register('features.expenses.budget', { read, draw, open, watch, acts });
})();
