(() => {
  'use strict';
  // Dividing one expense: evenly between chosen people, by amount, or by
  // percent. The draft is a plain object, so the expense form and the
  // settlement page share this editor.
  const S = window.TripLog.ui.sketch, P = window.TripLog.features.expenses.money, X = window.TripLog.shared.expenseAllocation;
  const { C, ic, esc, act, B, bd } = S, MODES = [['equal', '균등', 'users'], ['amount', '금액', 'won'], ['percent', '비율', 'pie']];
  const keys = () => P.members().map(member => member.key), comma = value => Number.isFinite(value) ? value.toLocaleString('ko-KR') : '';
  const hosts = new Map();

  const zero = () => Object.fromEntries(keys().map(key => [key, 0]));
  function evenly(total, on) { const rows = keys(), picked = rows.filter(key => on.includes(key)), result = zero(); if (picked.length && total > 0) X.distribute(total, picked.map(() => 1)).forEach((value, i) => { result[picked[i]] = value; }); return result; }
  // What is stored keeps its exact amounts; a share between some people that
  // is even to the won opens as people switched on and off.
  function read(stored, total) {
    const all = keys(), draft = { mode: 'equal', on: all, values: {}, exact: null, last: '', unknown: false };
    if (stored?.mode !== 'custom') return draft;
    const shares = Object.fromEntries(all.map(key => [key, Number(stored.shares?.[key]) || 0])), on = all.filter(key => shares[key] > 0);
    draft.unknown = Object.entries(stored.shares || {}).some(([key, value]) => Number(value) && !all.includes(key));
    if (on.length && JSON.stringify(evenly(total, on)) === JSON.stringify(shares)) return { ...draft, on };
    return { ...draft, mode: 'amount', on, values: Object.fromEntries(all.map(key => [key, comma(shares[key])])), exact: { total, shares } };
  }
  function result(draft, total) {
    const all = keys();
    if (draft.mode === 'equal') { const shares = evenly(total, draft.on), valid = X.validMoney(total) && draft.on.some(key => all.includes(key)); return { shares, units: Object.fromEntries(X.percentages(total, all.map(key => shares[key])).map((value, i) => [all[i], value])), valid, inputOK: true, diff: 0, percentDiff: 0 }; }
    const preview = X.preview(draft.mode, total, all.map(key => draft.values[key] ?? '0')), kept = draft.mode === 'percent' && draft.exact?.total === total && preview.valid;
    return { shares: kept ? draft.exact.shares : Object.fromEntries(all.map((key, i) => [key, preview.shares[i]])), units: Object.fromEntries(all.map((key, i) => [key, preview.units[i]])), valid: preview.valid, inputOK: preview.inputOK, diff: preview.diff, percentDiff: 10000 - preview.percentTotal };
  }
  function problem(draft, total) {
    if (!(total > 0)) return '';
    if (draft.unknown) return '지금 없는 동행의 몫이 남아 있음';
    const now = result(draft, total);
    if (!now.inputOK) return draft.mode === 'percent' ? '비율은 0~100, 소수 둘째 자리까지' : '원 단위 금액만';
    return now.valid ? '' : draft.mode === 'equal' ? '한 명 이상 선택' : '분담 합계 확인';
  }
  // The stored form. Everyone evenly is the default and needs no amounts.
  function store(draft, total, before) {
    const all = keys(), status = before?.status ? { status: before.status } : {}, even = draft.mode === 'equal' && all.every(key => draft.on.includes(key));
    if (even) return before?.mode === 'custom' || before?.status ? { mode: 'equal', shares: {}, ...status } : before;
    return { mode: 'custom', shares: { ...result(draft, total).shares }, ...status };
  }
  const same = (a, b) => { const plain = value => JSON.stringify(value?.mode === 'custom' ? Object.entries(value.shares || {}).filter(([, amount]) => Number(amount)).sort(([x], [y]) => x.localeCompare(y)) : 'equal'); return plain(a) === plain(b); };

  /* ---- Saving one split alone ---- */
  // Members who may only change splits write this one row against the stored
  // trip, so a change made elsewhere meets the usual conflict handling.
  const account = () => window.TripLog.sync.controller.getAccount()?.id || '';
  async function persist(id, value, { amount, before } = {}) {
    const R = window.TripLogSyncRepository, tripId = state.id, owner = account(), record = R.cached(tripId), key = `current:${id}`;
    if (!window.TripLog.features.redesign.workspace.canEditExpenseSplits()) throw new Error('분담 수정 권한 없음');
    if (!record || record.archivedAt || record.removal) throw new Error('현재 여행 확인 필요');
    const snapshot = record.snapshot, entry = snapshot.entries.find(row => row.id === id), stored = snapshot.settlement?.itemSplits?.[key];
    if (!entry || entry.amount !== amount || !same(stored, before)) throw new Error('다른 곳에서 바뀜. 다시 열기');
    if (!value || JSON.stringify(value) === JSON.stringify(stored)) return true;
    const saved = await R.save({ ...snapshot, settlement: { ...snapshot.settlement, itemSplits: { ...snapshot.settlement?.itemSplits, [key]: value } } }, snapshot, { sourceSnapshot: snapshot, expectedScope: { accountId: record.accountId, projectId: record.projectId, serverId: record.serverId } });
    if (tripId !== state.id || owner !== account()) return false;
    window.TripLog.persistence.stateStorage.applyRepositoryChange(tripId);
    return Boolean(saved);
  }

  /* ---- Changing the draft ---- */
  function mode(draft, next, total) {
    if (next === draft.mode) return;
    const now = result(draft, total), all = keys(), shares = Object.fromEntries(all.map(key => [key, Number.isFinite(now.shares[key]) ? now.shares[key] : 0]));
    draft.exact = now.valid ? { total, shares } : null;
    draft.values = next === 'percent' ? Object.fromEntries(X.percentages(total, all.map(key => shares[key])).map((value, i) => [all[i], X.percentText(value)])) : Object.fromEntries(all.map(key => [key, comma(shares[key])]));
    if (next === 'equal') { const on = all.filter(key => shares[key] > 0); draft.on = on.length ? on : all; }
    draft.mode = next;
  }
  function toggle(draft, key) { draft.on = draft.on.includes(key) ? draft.on.filter(other => other !== key) : keys().filter(other => other === key || draft.on.includes(other)); draft.unknown = false; }
  function type(draft, key, value) { draft.values[key] = value; draft.exact = null; draft.last = key; draft.unknown = false; }
  const target = draft => keys().includes(draft.last) ? draft.last : keys().at(-1);
  function fill(draft, total, only) {
    const now = result(draft, total), all = keys(), percent = draft.mode === 'percent', gap = percent ? now.percentDiff : now.diff; if (!Number.isFinite(gap) || !gap) return;
    const read = key => percent ? now.units[key] : now.shares[key], next = Object.fromEntries(all.map(key => [key, read(key)]));
    let rest = gap;
    if (only) { const value = Math.max(0, next[only] + rest); rest -= value - next[only]; next[only] = value; }
    // Taking away never goes below nothing, so the others cover what is left.
    for (let turn = 0; rest && turn < all.length; turn++) { const open = all.filter(key => rest > 0 || next[key] > 0); if (!open.length) break; X.distribute(Math.abs(rest), open.map(() => 1)).forEach((value, i) => { const moved = rest > 0 ? value : -Math.min(value, next[open[i]]); next[open[i]] += moved; }); rest = gap - all.reduce((sum, key) => sum + next[key] - read(key), 0); }
    draft.values = Object.fromEntries(all.map(key => [key, percent ? X.percentText(next[key]) : comma(next[key])])); draft.exact = null;
  }
  function slide(draft, total, order, index, part) {
    const now = result(draft, total), a = order[index], b = order[index + 1]; if (!b || !now.inputOK) return;
    const percent = draft.mode === 'percent', all = percent ? 10000 : total, value = key => percent ? now.units[key] : now.shares[key];
    const before = order.slice(0, index).reduce((sum, key) => sum + value(key), 0), pair = value(a) + value(b), step = percent ? 100 : total >= 100000 ? 1000 : total >= 10000 ? 100 : 1;
    const left = Math.max(0, Math.min(pair, Math.round((part * all - before) / step) * step));
    draft.values = { ...draft.values, [a]: percent ? X.percentText(left) : comma(left), [b]: percent ? X.percentText(pair - left) : comma(pair - left) }; draft.exact = null; draft.last = b;
  }

  /* ---- Drawing. id names the host so two editors can be open. ---- */
  function people(w, draft, total, id, off) {
    const members = P.members(), now = result(draft, total), columns = Math.min(members.length, w < 300 ? 2 : 3), cell = (w - (columns - 1) * 8) / columns;
    return `<div style="display:grid;grid-template-columns:repeat(${columns},minmax(0,1fr));gap:8px">${members.map((member, i) => {
      const key = member.key, share = now.shares[key], on = draft.mode === 'equal' ? draft.on.includes(key) : true;
      if (draft.mode === 'equal') { const text = on ? P.num(share) : '제외'; return `<button type="button" aria-pressed="${on}" aria-label="${esc(member.name)} ${on ? formatWon(share) : '제외'}" class="btn col rel bx ${on ? '' : 'bg-white c-sub'}" ${act('split-on', { key, host: id })}${off ? ' disabled' : ''} style="height:112px;border-radius:16px;padding:0 6px;align-items:center;gap:2px;${on ? `background:${C[`${P.toneOf(key)}L`]};border:${bd}` : `border:1.5px dashed ${C.edge}`}">${P.av(key, 42, on)}<span class="f14 w7 lh20 cut" style="margin-top:3px;max-width:100%">${esc(member.name)}</span><span class="disp num nw" style="font-size:${text.length * 10 > cell - 12 ? 14 : 18}px;line-height:24px">${text}</span>${on ? `<span class="abs row ctr bg-yellow b bx" style="right:7px;top:7px;width:21px;height:21px;border-radius:50%">${ic('check', 13)}</span>` : ''}</button>`; }
      const raw = draft.values[key] ?? '0', percent = draft.mode === 'percent', bad = !Number.isFinite(X.parse(raw, percent));
      return `<label class="col bx" style="display:flex;flex-direction:column;align-items:center;gap:6px;padding-top:2px"><span class="row g6 f14 w7" style="max-width:100%">${P.av(key, 28)}<span class="cut">${esc(member.name)}</span></span><span class="row ctr bx bg-white w100" style="height:48px;border-radius:13px;padding:0 8px;border:${bad ? `2px solid ${C.red}` : draft.last === key ? `2.5px solid ${C.ink}` : bd}"><input type="text" class="sk-input disp num tr" id="split-${id}-${i}" data-in="split" data-host="${id}" data-key="${esc(key)}" value="${esc(raw)}" inputmode="${percent ? 'decimal' : 'numeric'}" maxlength="16" autocomplete="off" aria-label="${esc(member.name)} ${percent ? '비율' : '금액'}"${bad ? ' aria-invalid="true"' : ''}${off ? ' disabled' : ''} style="font-size:${String(raw).length * 10 > cell - 40 ? 15 : 19}px;height:44px"><span class="f13 w7 no" style="margin-left:3px">${percent ? '%' : '원'}</span></span><span class="f13 w7 c-sub num nw">${percent ? formatWon(Number.isFinite(share) ? share : 0) : `${X.percentText(now.units[key])}%`}</span></label>`; }).join('')}</div>`;
  }
  // o: { id, off, sum: show the total even when it matches }
  function editor(w, draft, total, o = {}) {
    const id = o.id || 'form', now = result(draft, total), order = keys().filter(key => now.shares[key] > 0), modes = `<div class="row p4 r14 bg-wash g4" role="tablist" aria-label="분담 방식">${MODES.map(([key, label, icon]) => { const on = key === draft.mode; return `<button type="button" role="tab" aria-selected="${on}" tabindex="${on ? 0 : -1}" class="btn grow g6 r10 f15 w7 nw ${on ? 'bg-white b' : 'c-sub'}" ${act('split-mode', { value: key, host: id })}${o.off ? ' disabled' : ''} style="height:42px">${ic(icon, 19, on ? 'mint' : '', on ? 'ink' : 'sub')}${label}</button>`; }).join('')}</div>`;
    const bar = draft.mode === 'equal' || !(total > 0) ? '' : `<div class="mt12" data-split-bar="${id}" data-order="${esc(JSON.stringify(order))}">${P.split(w, order.map(key => [key, now.shares[key]]), { h: 46, total, grip: !o.off, labels: draft.mode === 'percent' ? order.map(key => `${X.percentText(now.units[key])}%`) : null })}</div>`;
    return `${modes}${bar}<div class="mt12">${people(w, draft, total, id, o.off)}</div>${foot(draft, total, now, o, id)}`;
  }
  function foot(draft, total, now, o, id) {
    const issue = problem(draft, total);
    if (!issue) return o.sum && total > 0 ? `<div class="row g8 mt12 f14 w7 num bg-mintL px12" role="status" style="height:40px;border-radius:12px">${ic('check', 19, '', 'green')}<span class="grow">분담 합계</span>${formatWon(total)}</div>` : '';
    const percent = draft.mode === 'percent', gap = percent ? now.percentDiff : now.diff;
    if (draft.mode === 'equal' || !now.inputOK || draft.unknown || !gap) return `<div class="row g8 mt12 px14 f15 w8 c-red" role="alert" style="min-height:48px;border-radius:14px;background:#FDE7EA">${ic('alert', 21, '', 'red')}${issue}</div>`;
    const over = gap < 0, key = target(draft), size = percent ? `${X.percentText(Math.abs(gap))}%` : formatWon(Math.abs(gap));
    return `<div class="row g8 mt14 px14" role="alert" style="height:52px;border-radius:14px;background:#FDE7EA">${ic('alert', 23, '', 'red')}<span class="grow f15 w8 c-red">${over ? '초과' : '부족'}</span><span class="disp num c-red" style="font-size:22px">${size}</span></div><div class="cols2 g10 mt10">${B(over ? '나눠 빼기' : '나눠 채우기', { icon: 'users', k: 'w', h: 48, fs: 15, cls: 'px8', ifill: 'mint', at: act('split-fill', { host: id }) })}<button type="button" class="btn g8 bg-white b r12 f15 w7 px8" ${act('split-fill', { host: id, key })} style="height:48px">${P.av(key, 26)}<span class="cut">${esc(P.nameOf(key))} ${over ? '빼기' : '추가'}</span></button></div>`;
  }

  /* ---- Hosts ---- */
  // host: { draft(), total(), changed() }
  const bind = (id, host) => hosts.set(id, host);
  const via = (node, run) => { const host = hosts.get(node.dataset.host), draft = host?.draft(); if (!draft) return; run(draft, host.total()); host.changed(); };
  const acts = {
    'split-mode': node => via(node, (draft, total) => mode(draft, node.dataset.value, total)),
    'split-on': node => via(node, draft => toggle(draft, node.dataset.key)),
    'split-fill': node => via(node, (draft, total) => fill(draft, total, node.dataset.key)),
  };
  const inputs = { split: node => via(node, draft => type(draft, node.dataset.key, node.value)) };
  document.addEventListener('focusout', event => { const node = event.target.closest?.('[data-in=split]'), host = node && hosts.get(node.dataset.host), draft = host?.draft(); if (!draft || draft.mode !== 'amount') return; const value = X.parse(node.value); if (Number.isFinite(value) && node.value !== comma(value)) { draft.values[node.dataset.key] = comma(value); host.changed(); } });
  document.addEventListener('pointerdown', event => {
    const grip = event.target.closest?.('.ex-grip'), bar = grip?.closest('[data-split-bar]'), host = bar && hosts.get(bar.dataset.splitBar); if (!host?.draft()) return;
    event.preventDefault(); const order = JSON.parse(bar.dataset.order), index = Number(grip.dataset.grip), box = bar.getBoundingClientRect(), stop = new AbortController(), { signal } = stop;
    window.addEventListener('pointermove', move => { if (move.pointerId !== event.pointerId || !host.draft()) return; slide(host.draft(), host.total(), order, index, (move.clientX - box.left) / box.width); host.changed(); }, { signal });
    for (const name of ['pointerup', 'pointercancel']) window.addEventListener(name, up => { if (up.pointerId === event.pointerId) stop.abort(); }, { signal });
  });
  window.TripLog.register('features.expenses.split', { read, result, problem, store, same, persist, mode, toggle, type, fill, evenly, editor, bind, acts, inputs });
})();
