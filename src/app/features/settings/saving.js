(() => {
  'use strict';
  // Saving: how far the trip has come, what waits while the connection is cut,
  // and the choice between two versions of the same thing.
  const S = window.TripLog.ui.sketch, K = window.TripLog.ui.kit, E = window.TripLog.ui.empty, P = window.TripLog.features.settings.pieces, People = window.TripLog.features.settings.people, { C, ic, esc, act, B, bd } = S;
  const sync = () => window.TripLog.sync.controller, repo = () => window.TripLogSyncRepository.cached(state.id), toast = row => window.TripLog.ui.toast.show(row), Compare = window.TripLog.sync.presentation, Panel = () => window.TripLog.sync.statusUi;
  const settings = () => window.TripLog.features.settings, count = value => Array.isArray(value) ? value.length : 0;

  /* ---- Saved ---- */
  let status = null, others = 0;
  const chip = row => `<span class="row g6 no bg-white b bx" style="height:36px;border-radius:18px;padding:0 13px 0 4px">${S.face(row.person?.face || 0, 27)}<span class="f14 w8 cut" style="max-width:110px">${esc(row.person?.name || '동행')}</span><span class="row g4 f13 w7 c-green nw">${ic(row.icon, 16, 'mint')}${esc(row.note)}</span></span>`;
  function statusBody({ w }) {
    const now = settings().workspace.save(), info = sync().status(), row = repo(), look = P.routeLook(now), here = People.looking(), recent = People.recent(3), notes = [['notes', 'edit', 'yellow', '공동 메모'], ['comments', 'chat', 'sky', '댓글'], ['settlement', 'coin', 'mint', '정산 확정'], ['recovery', 'undo', 'lilac', '보관함']];
    const more = info.tone === 'saved' ? '' : `<p class="m0 mt12 f14 w6 c-sub" style="line-height:20px">${esc(info.detail)}</p>`;
    const fix = info.retryable ? B('다시 연결', { icon: 'refresh', k: 'w', cls: 'w100', at: act('retry') }) : row?.quarantined && !row.serverId ? B('새 공유 여행으로 저장', { icon: 'cloud', cls: 'w100', at: act('publish') }) : '';
    return `${P.route(w, { title: now.label, ...look, note: now.tone === 'saved' ? now.last : info.pending ? `대기 ${info.pending}` : now.last })}${more}${fix ? `<div class="mt12">${fix}</div>` : ''}${others ? `<p class="m0 mt10 row g6 f14 w6 c-sub">${ic('clock', 17, 'yellow')}다른 여행 저장 대기 ${others}건</p>` : ''}
${here.length ? `<div class="row btw g12 mt20"><h2 class="m0 f18 w8 no">접속 중</h2><div class="row g6" style="overflow:auto;justify-content:flex-end">${here.slice(0, 3).map(chip).join('')}</div></div>` : ''}
${recent.length ? `<div class="mt20">${S.H('최근 저장', S.more('전체', act('panel', { value: 'activity' })))}${P.log(recent)}</div>` : ''}
<div class="row g10 mt16">${B('저장 기록', { icon: 'undo', k: 'w', fs: 15, cls: 'grow', ifill: 'yellow', at: act('history') })}${B('지금 백업', { icon: 'down2', fs: 15, cls: 'grow', ifill: 'white', at: act('export') })}</div>
<div class="row mt16" style="border-top:1.5px dashed ${C.edge};padding-top:8px">${notes.map(([id, icon, tone, label]) => `<button type="button" class="btn grow col ctr g4 f13 w7" ${act('panel', { value: id })} style="height:62px;align-items:center">${ic(icon, 23, tone)}${label}</button>`).join('')}</div>`;
  }
  const statusActs = { history: () => { status.close(); settings().history.open(); }, export: () => exportHistoryJson(), retry: () => { sync().retry(); toast('다시 연결 중'); }, panel: node => { const tab = node.dataset.value; status?.close(); offline?.close(); Panel().openPanel(tab); },
    publish: async () => { try { await sync().publishCopy(state.id); status.draw(); toast({ title: '공유 여행으로 저장', icon: 'cloud', tone: 'sky' }); } catch (error) { toast({ title: '저장 실패', note: error.message, icon: 'alert', tone: 'yellow' }); } } };

  /* ---- Cut off ---- */
  let offline = null;
  const LIST = { itinerary: ['itineraryItems', 'place', 'cal', 'pink', '일정'], expense: ['entries', 'description', 'receipt', 'orange', '지출'], packing: ['packingList', 'name', 'pack', 'mint', '준비물'], participant: ['companions', 'name', 'users', 'sky', '정산 멤버'] };
  function waiting() {
    const rows = [];
    for (const job of repo()?.queue || []) for (const patch of job.patches || []) {
      const [list, key, icon, tone, kind] = LIST[patch.kind] || [], booking = patch.kind === 'reservation', source = booking ? state.travelCompanion?.reservations : state[list], item = (source || []).find(row => row.id === patch.id), was = patch.before || {}, name = item?.[booking ? 'title' : key] || was['g:place']?.place || was['p:description'] || was['p:name'] || { trip: '여행 정보', settings: '설정', split: '분담', share: '정산', progress: '완료 표시', note_update: '공동 메모', comment: '댓글' }[patch.kind] || kind || '변경';
      const fields = Object.keys(patch.fields || {}), memo = patch.action === 'patch' && fields.length === 1 && fields[0] === 'p:memo', style = patch.kind === 'expense' ? S.category(item?.category || '기타') : null;
      rows.push({ key: `${patch.kind}:${patch.id}`, icon: patch.action === 'delete' ? 'trash' : memo ? 'edit' : style?.icon || icon || (booking ? 'ticket' : 'edit'), tone: patch.action === 'delete' ? 'pink' : memo ? 'yellow' : style?.tone || tone || 'yellow', title: `${name}${patch.action === 'delete' ? ' 삭제' : memo ? ' 메모' : ''}`, value: patch.kind === 'expense' && item && patch.action !== 'delete' ? item.foreignAmount && item.currency && item.currency !== 'KRW' ? `${getCurrencyMeta(item.currency).symbol}${Number(item.foreignAmount).toLocaleString('ko-KR')}` : formatWon(Number(item.amount || 0)) : '', time: People.stamp(job.createdAt) });
    }
    if (!rows.length && sync().status().pending) return [{ key: 'trip', icon: 'book', tone: 'pink', title: state.tripName || '새 여행', value: '', time: People.stamp(repo()?.updatedAt || Date.now()) }];
    return [...new Map(rows.map(row => [row.key, row])).values()].reverse();
  }
  function offlineBody({ w, full, page, pad }) {
    const rows = waiting(), pending = sync().status().pending || rows.length, art = name => S.img(`./src/assets/quick-add/${name}.webp`, 46, 46), M = window.TripLog.features.travelCompanion.model, shown = rows.slice(0, 20);
    const list = `${S.H('저장 대기', '<span class="f14 w6 c-sub">연결 후 자동 저장</span>')}${rows.length ? E.wait(shown) : `<p class="m0 f15 w6 c-sub" style="padding:14px 0">대기 없음</p>`}${rows.length > shown.length ? `<p class="m0 f14 w6 c-sub num">외 ${rows.length - shown.length}건</p>` : ''}`;
    const use = `${S.H('오프라인 사용')}<div class="mt8">${E.can([['예약', M.reservations(state).length, 'mintL', art('booking'), act('go', { value: 'travel' })], ['일정', count(state.itineraryItems), 'pinkL', art('plan'), act('go', { value: 'itinerary' })], ['지출', count(state.entries), 'yellowL', art('expense'), act('go', { value: 'budget' })]])}</div><div class="mt20">${S.H('연결 필요')}<div class="mt8">${E.later()}</div></div>`;
    if (full) { const a = Math.min(560, Math.round((w - 64) * .56)), b = Math.min(470, w - 64 - a - 40); return `<div class="px32 pt28 pb32 row g40 top" style="border-top:${bd};min-height:calc(100vh - 88px)"><div class="no" style="width:${a}px">${E.broken(a, pending)}<div class="mt28">${list}</div></div><div class="no" style="width:${b}px">${use}</div></div>`; }
    const c = w - 2 * pad; return `<div style="padding:${page ? '8px 16px 32px' : '0'}">${E.broken(c, pending)}<div class="mt20">${list}</div><div class="mt16">${use}</div><div class="mt16">${B('다시 연결', { icon: 'refresh', k: 'w', cls: 'w100', at: act('retry') })}</div></div>`;
  }
  const offlineActs = { retry: async node => { if (navigator.onLine === false) { toast({ title: '연결 끊김', note: '네트워크 확인', icon: 'cloudoff', tone: 'orange' }); return; } sync().retry(); offline.close(); toast({ title: '다시 연결 중', icon: 'cloud', tone: 'sky' }); }, go: node => { offline.close(); window.TripLog.features.redesign.workspace.navigate(node.dataset.value); if (node.dataset.value === 'travel') window.TripLog.features.travelCompanion.workspace.open('wallet'); } };

  /* ---- Two versions ---- */
  let clash = null, pick = { id: '', side: {}, notes: false, busy: false, error: '' };
  const LABEL = { 'g:schedule': ['clock', 'yellow', '시간'], 'g:place': ['pin', 'pink', '장소'], 'g:transit': ['train', 'orange', '이동'], 'g:voucher': ['ticket', 'mint', '티켓'], 'g:money': ['coin', 'yellow', '금액'], 'g:payment': ['coin', 'yellow', '결제'], 'g:dates': ['cal', 'pink', '여행 기간'], 'g:destination': ['pin', 'pink', '여행지'], 'g:currency': ['coin', 'yellow', '환율'], 'p:memo': ['edit', 'yellow', '메모'], 'p:itineraryOrder': ['list', 'sky', '순서'], '@position': ['list', 'sky', '순서'], '*': ['edit', 'yellow', '항목'] };
  // A cost on a leg and its expense must change together, so they share one choice.
  const tie = (patches, patch, field) => patches.length > 1 && (patches.some(row => row.action !== 'patch') || ['g:transit', 'g:money'].includes(field) && new Set(patches.map(row => row.kind)).size > 1 || patches.some(row => row.kind === 'expense') && patches.some(row => row.kind === 'itinerary') && ['g:schedule', 'p:date'].includes(field)) ? 'linked' : `${patch.kind}:${patch.id}:${field}`;
  function read() {
    const row = repo(), list = row?.conflicts || [], conflict = list.find(item => item.id === pick.id) || list[0]; if (!conflict) return null;
    const patches = conflict.patches || [], cards = patches.map(patch => { const view = Compare.comparison(row, conflict, patch), whole = patch.action !== 'patch' || view.local.absent || view.shared.absent;
      const lines = whole ? [{ field: '*', key: tie(patches, patch, '*'), whole: true, local: view.local, shared: view.shared }] : view.fields.filter(field => !Compare.same(view.localFields?.[field], view.sharedFields?.[field])).map(field => ({ field, key: tie(patches, patch, field), local: view.localFields?.[field], shared: view.sharedFields?.[field], text: side => view[side].rows.filter(item => item.field === field) }));
      return { patch, view, lines }; });
    const detail = conflict.details?.find(item => item.current)?.current, base = patches.map(patch => row.base?.[`${patch.kind}:${patch.id}`]).find(Boolean), actor = detail?.updated_by || base?.updatedBy, who = People.team().find(person => person.id === actor && !person.me);
    return { list, conflict, cards, index: list.indexOf(conflict), who, theirs: conflict.source === 'tab' ? '다른 탭' : who ? `${who.name} 수정` : '공유 내용', at: detail?.updated_at };
  }
  const sideOf = key => pick.side[key] || 'local', mark = on => `<span class="abs row ctr b bx ${on ? 'bg-yellow' : 'bg-white'}" style="right:10px;top:10px;width:24px;height:24px;border-radius:50%">${on ? ic('check', 16) : ''}</span>`;
  const cell = (on, body, label, right, key) => `<button type="button" role="radio" aria-checked="${on}" aria-label="${esc(label)}" ${act('side', { key, value: right ? 'server' : 'local' })} class="btn grow rel" style="display:block;padding:12px ${right ? 12 : 12}px 14px 14px;min-height:74px;text-align:left;align-self:stretch;${on ? `background:${C.yellowL};` : ''}${right ? `border-left:${bd}` : ''}">${mark(on)}${body}</button>`;
  const small = text => `<span class="f13 w6 c-sub cut" style="display:block;line-height:18px;padding-right:28px">${esc(text)}</span>`, value = (text, size = 16) => `<span class="${size > 18 ? 'disp num' : 'w8'}" style="display:block;font-size:${size}px;line-height:${Math.round(size * 1.35)}px;padding-right:${size > 18 ? 0 : 26}px;white-space:pre-line;overflow-wrap:anywhere;max-height:120px;overflow:hidden">${esc(text)}</span>`;
  const mins = text => /^\d{1,2}:\d{2}$/.test(text || '') ? Number(text.split(':')[0]) * 60 + Number(text.split(':')[1]) : null;
  function timeCell(fields, both, tone) {
    const from = mins(fields?.time), to = mins(fields?.endTime), all = both.flatMap(row => [mins(row?.time), mins(row?.endTime)]).filter(item => item !== null), low = Math.min(...all), high = Math.max(...all), length = from !== null && to !== null ? (to - from + 1440) % 1440 : null, room = Math.max(60, high - low);
    const text = from === null ? '시간 미정' : `${fields.time}${fields.endTime ? `–${fields.endTime}` : ''}`, date = both[0]?.date !== both[1]?.date && fields?.date ? Compare.date(fields.date) : '';
    return `${small([length ? K.minutesText(length) : '시작 시간', date].filter(Boolean).join(', '))}${value(text, 21)}${length && to > from ? `<span class="rel" style="display:block;height:14px;margin-top:9px;border-radius:7px;background:${C.grayL}"><span class="abs b bx bg-${tone}" style="left:${(from - low) / room * 100}%;width:${(to - from) / room * 100}%;top:0;height:14px;border-radius:7px"></span></span>` : ''}`;
  }
  function lineBody(line, side, tone) {
    const data = line[side]; if (line.whole) return `${small(data.absent ? side === 'local' ? '내 기기' : '공유 내용' : data.date ? Compare.date(data.date) : '항목')}${value(data.headline)}${data.caption && data.caption !== data.headline ? small(data.caption) : ''}`;
    if (line.field === 'g:schedule') return timeCell(data, [line.local, line.shared], tone);
    const rows = line.text(side), other = line.text(side === 'local' ? 'shared' : 'local'), differs = rows.filter(row => other.find(item => item.label === row.label)?.value !== row.value), used = differs.length ? differs : rows;
    if (!used.length) return value('없음'); return used.slice(0, 4).map(row => `${used.length > 1 || !['메모', '내용'].includes(row.label) ? small(row.label) : ''}${value(row.label === '금액' ? `${row.value}원` : row.value, row.label === '금액' ? 21 : 16)}`).join('');
  }
  function clashBody({ w }) {
    const info = read(); if (!info) return '<p class="m0 f16 w6">해결할 충돌 없음</p>';
    const { cards, conflict, list, index } = info, head = [['내 수정', People.stamp(conflict.createdAt), 'pink', People.me().face], [info.theirs, info.at ? People.stamp(info.at) : '', 'sky', info.who?.face]], memo = cards.some(card => card.lines.some(line => line.field === 'p:memo' && line.local && line.shared));
    const lines = cards.map((card, i) => { const item = card.patch.kind === 'itinerary' ? (state.itineraryItems || []).find(row => row.id === card.patch.id) : null, fields = card.view.localFields || card.view.sharedFields || {}, name = item?.place || fields['g:place']?.place || fields['p:description'] || fields['p:name'] || fields['p:title'] || card.view.title, date = card.view.date === '날짜 미정' ? '' : card.view.date, picture = card.patch.kind === 'itinerary' ? S.picture(window.TripLog.features.glance.model.look(item || { ...fields['g:place'], theme: fields['p:theme'], themeSubtype: fields['p:themeSubtype'] }, state).art, 92) : '', [icon, tone] = LIST[card.patch.kind]?.slice(2) || ['edit', 'yellow'];
      return { title: `<div class="row g12" style="${i ? 'margin-top:20px' : cards.length > 1 ? 'margin-top:14px' : 'margin-top:-4px'}">${picture ? `<span class="no hid row ctr" style="width:92px;height:54px">${picture}</span>` : `<span class="row ctr no b bx bg-${tone}" style="width:48px;height:48px;border-radius:14px">${ic(icon, 26, 'white')}</span>`}<div class="grow"><div class="f18 w8 lh24 cut">${esc(name)}</div><div class="row g5 f14 w6 num">${date ? `${ic('cal', 17, 'yellow')}${esc(date)}` : esc(card.view.kind)}</div></div>${!i && list.length > 1 ? `<div class="row no"><span class="f14 w7 num" aria-live="polite">${index + 1} / ${list.length}</span>${S.ib('left', '이전 충돌', { i: 18, s: 40, at: act('step', { value: -1 }), off: !index })}${S.ib('right', '다음 충돌', { i: 18, s: 40, at: act('step', { value: 1 }), off: index === list.length - 1 })}</div>` : ''}</div>`,
        table: card.lines.map(line => { const [icon, tone, label] = LABEL[line.field] || ['edit', 'yellow', line.text?.('local')[0]?.label || '내용']; return `<div style="border-top:${bd}"><div class="row ctr g6 bg-wash f13 w7" style="height:30px;border-bottom:1px solid ${C.edge}">${ic(icon, 17, tone)}${esc(label)}</div><div class="row str" role="radiogroup" aria-label="${esc(label)}">${cell(sideOf(line.key) === 'local', lineBody(line, 'local', 'pink'), `내 수정, ${label}`, false, line.key)}${cell(sideOf(line.key) === 'server', lineBody(line, 'shared', 'sky'), `${info.theirs}, ${label}`, true, line.key)}</div></div>`; }).join('') }; });
    const vs = `<div class="row str rel" style="height:78px">${head.map(([label, at, tone, index], i) => `<button type="button" class="btn grow bg-${tone}" ${act('all', { value: i ? 'server' : 'local' })} style="gap:9px;padding:0 13px;justify-content:flex-start;${i ? `border-left:${bd};flex-direction:row-reverse` : ''}" aria-label="${esc(label)} 모두 선택">${index === undefined ? `<span class="row ctr no bg-white b bx" style="width:44px;height:44px;border-radius:50%">${ic('cloud', 26, 'sky')}</span>` : S.face(index, 44, true)}<span class="grow" style="text-align:${i ? 'right' : 'left'};${i ? 'padding-left:14px' : 'padding-right:14px'}"><span class="f15 w8 cut lh20" style="display:block">${esc(label)}</span>${at ? `<span class="f13 w7 num lh18 cut" style="display:block">${esc(at)}</span>` : ''}</span></button>`).join('')}<span class="abs row ctr disp bg-white b bx" style="left:50%;top:20px;width:38px;height:38px;margin-left:-19px;border-radius:50%;font-size:17px;pointer-events:none">VS</span></div>`;
    const same = lines.every(line => !line.table), body = lines.length > 1 ? `<div class="hid bg-white mt14" style="${P.card}">${vs}</div>${lines.map(line => `${line.title}${line.table ? `<div class="hid bg-white mt10" style="${P.card};border-top:0">${line.table}</div>` : ''}`).join('')}` : `${lines[0]?.title || ''}<div class="hid bg-white mt14" style="${P.card}">${vs}${lines[0]?.table || ''}</div>`;
    return `${body}${same ? '<p class="m0 mt12 f15 w6 c-sub">두 내용 동일</p>' : ''}${conflict.source === 'validation' ? `<p class="m0 mt12 row g6 f14 w6">${ic('alert', 18, 'yellow')}서버 저장 조건에 맞지 않는 변경</p>` : ''}${memo ? `<button type="button" role="checkbox" aria-checked="${pick.notes}" class="btn w100 g10 mt10" ${act('notes')} style="min-height:48px">${S.ck(pick.notes)}<span class="grow f15 w7" style="text-align:left">메모 모두 유지</span></button>` : ''}${window.TripLog.features.settings.sheets.say(pick.error)}
<div class="mt12">${B(pick.busy ? '저장 중' : '선택 내용 저장', { cls: 'w100', icon: 'check', at: act('save'), off: pick.busy })}</div><div class="mt6">${B('내 수정본 따로 보관', { cls: 'w100', icon: 'pack', k: 'p', h: 46, fs: 14, at: act('copy'), off: pick.busy })}</div><div class="row ctr g6 f13 w6 c-sub">${ic('undo', 16, '', C.sub)}미선택 내용은 저장 기록에 보관</div>`;
  }
  // Only what was picked from my side goes back out.
  function chosen(info) {
    const lines = info.cards.flatMap(card => card.lines.map(line => ({ ...line, patch: card.patch }))), mine = lines.filter(line => sideOf(line.key) === 'local' || pick.notes && line.field === 'p:memo'); if (!mine.length) return null;
    const keep = new Map(); for (const line of mine) keep.set(`${line.patch.kind}:${line.patch.id}`, [...(keep.get(`${line.patch.kind}:${line.patch.id}`) || []), line]);
    return patches => patches.flatMap(patch => { const rows = keep.get(`${patch.kind}:${patch.id}`); if (!rows) return []; if (rows.some(row => row.whole)) return [patch];
      const fields = {}; for (const row of rows) { const both = pick.notes && row.field === 'p:memo' && row.local && row.shared; fields[row.field] = both ? row.shared.includes(row.local) ? row.shared : row.local.includes(row.shared) ? row.local : `${row.shared}\n${row.local}` : patch.fields[row.field]; } return [{ ...patch, fields }]; });
  }
  async function settle(kind) {
    const info = read(), tripId = state.id; if (!info || pick.busy) return; const adapt = kind === 'copy' ? null : chosen(info); pick.busy = true; pick.error = ''; clash.draw();
    try { await sync().engine.resolve(tripId, info.conflict.id, kind === 'copy' ? 'copy' : adapt ? 'local' : 'server', adapt || undefined); }
    catch (error) { pick.busy = false; pick.error = /[가-힣]/.test(error.message) ? error.message : '저장 실패. 다시 시도'; clash.draw(); return; }
    pick = { id: '', side: {}, notes: false, busy: false, error: '' }; const left = count(window.TripLogSyncRepository.cached(tripId)?.conflicts);
    if (state.id !== tripId) return; if (left) clash.draw(); else clash.close();
    toast({ title: kind === 'copy' ? '수정본 따로 보관' : '선택 내용 저장', note: left ? `남은 충돌 ${left}건` : '', icon: 'check', tone: 'mint' });
  }
  const clashActs = { side: node => { pick.side[node.dataset.key] = node.dataset.value; clash.draw(); }, all: node => { const info = read(); for (const line of info?.cards.flatMap(card => card.lines) || []) pick.side[line.key] = node.dataset.value; clash.draw(); }, notes: () => { pick.notes = !pick.notes; clash.draw(); }, save: () => settle('pick'), copy: () => settle('copy'),
    step: node => { const info = read(), next = info?.list[info.index + Number(node.dataset.value)]; if (next) { pick = { id: next.id, side: {}, notes: false, busy: false, error: '' }; clash.draw(); } } };

  function open() {
    if (count(repo()?.conflicts)) { pick = { id: '', side: {}, notes: false, busy: false, error: '' }; clash ||= S.screen({ id: 'syncConflict', width: 640, title: '저장 충돌', draw: clashBody, acts: clashActs }); clash.open(); People.load(); return; }
    if (navigator.onLine === false) { offline ||= S.screen({ id: 'syncOffline', kind: 'page', width: 560, full: true, title: '저장 상태', right: ({ full }) => full ? B('다시 연결', { icon: 'refresh', k: 'w', h: 48, fs: 15, at: act('retry') }) : '', draw: offlineBody, acts: offlineActs }); offline.open(); return; }
    status ||= S.screen({ id: 'syncSaved', width: 480, title: '저장 상태', draw: statusBody, acts: statusActs }); status.open(); People.load(true);
    window.TripLogSyncRepository.all().then(rows => { const account = sync().engine.status().accountId, before = others; others = rows.filter(row => row.localId !== state.id && row.accountId === account && row.queue.length).reduce((sum, row) => sum + row.queue.length, 0); if (before !== others) status.draw(); }).catch(() => {});
  }
  function refresh() {
    if (clash?.isOpen()) { if (!read() && !pick.busy) clash.close(); else clash.draw(); }
    if (offline?.isOpen()) { if (navigator.onLine !== false) { offline.close(); toast({ title: '다시 연결됨', note: sync().status().pending ? '대기 중인 변경 저장 중' : '', icon: 'cloud', tone: 'mint' }); } else offline.draw(); }
    if (status?.isOpen()) status.draw();
  }
  window.addEventListener('triplog:sync-status', refresh); window.addEventListener('online', refresh); window.addEventListener('offline', refresh);
  People.watch(() => { if (status?.isOpen()) status.draw(); }); window.TripLogSyncRepository.subscribe(id => { if (!id || id === state.id) refresh(); });
  window.TripLog.register('features.settings.saving', { open, refresh, waiting });
})();
