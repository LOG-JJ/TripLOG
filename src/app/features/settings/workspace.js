(() => {
  'use strict';
  // Settings. A phone opens members, restore points and widgets as pages of
  // their own; a wide screen shows the first two beside the rest.
  const S = window.TripLog.ui.sketch, K = window.TripLog.ui.kit, P = window.TripLog.features.settings.pieces, People = window.TripLog.features.settings.people, Prefs = window.TripLog.features.settings.preferences, Sheets = window.TripLog.features.settings.sheets, History = window.TripLog.features.settings.history;
  const { C, ic, esc, act, go, B, bd } = S, Trip = () => window.TripLog.features.home.tripSummary, design = () => window.TripLog.features.redesign.workspace, collaboration = () => window.TripLog.features.collaboration.tripCollaboration;
  const toast = row => window.TripLog.ui.toast.show(row), active = () => activePage === 'settings', repo = () => window.TripLogSyncRepository.cached(state.id);
  let page = null, members = null, typed = '', making = false, seen = '';

  /* ---- What the cards say ---- */
  const placeName = () => { const city = Trip().city(state); return city && city !== '미정' ? city : state.country || Trip().name(state); };
  function save() {
    const status = window.TripLog.sync.controller.status(), row = repo(), waiting = status.pending || 0, last = row?.lastConfirmedAt ? People.stamp(row.lastConfirmedAt) : '';
    const label = status.label.startsWith('오프라인') ? '오프라인' : status.label;
    return { tone: status.tone, label, note: status.tone === 'offline' || label === '오프라인' || waiting && status.tone !== 'saving' ? `변경 ${waiting}건 보관` : last, last };
  }
  function money() {
    const row = getPreferredCurrencyMeta(); if (isWonCurrency(row)) return ['통화', '원화', ''];
    return ['환율', `${Number(state.exchangeRate || getDefaultExchangeRateForCurrency(row.code)).toLocaleString('ko-KR', { maximumFractionDigits: 2 })}원`, `${row.symbol}${row.rateBase} 기준`];
  }
  function tiles(w, wide) {
    const nights = Trip().nights(state), dated = Trip().dated(state), total = Number(state.totalBudget || 0), count = collaboration().getTripMembers().length, [rate, value, base] = money(), scene = Trip().scene(state);
    const span = dated ? `<span class="row g4">${ic('moon', 16, 'yellow')}${nights}<span style="width:5px"></span>${ic('sun', 16, 'yellow')}${nights + 1}</span>` : '날짜 미정';
    const info = ['여행 정보', placeName(), span, 'pinkL', act('trip'), z => K.passport(state, Math.round(z * .72)), wide ? P.sceneImage(scene, 186, 112) : ''];
    const rest = [['멤버', `${count}명`, '', 'skyL', act('members'), z => K.faces(count, z < 50 ? 25 : 34, 3)], [rate, value, base, 'yellowL', act('currency'), z => window.TripLog.ui.objects.obj('cash', z)], ['예산', total ? window.TripLog.features.glance.tray.man(total) : '없음', '', 'mintL', act('budget'), z => window.TripLog.ui.objects.obj('purse', z)]];
    return P.tiles(w, wide ? [info, rest[1], rest[2]] : [info, ...rest], { h: wide ? 116 : 112 });
  }
  const lockCount = () => ['lockDepart', 'lockTicket', 'lockLocker'].filter(Prefs.get).length;
  const app = o => P.appRows([
    { art: 'bell', title: '출발 알림', note: '30분 전', on: Prefs.get('depart'), at: act('pref', { value: 'depart' }) },
    { art: 'sunset', title: '야간 모드', note: '하루 일정 후 자동', on: Prefs.get('night'), at: act('pref', { value: 'night' }) },
    { art: P.handset, title: '위젯, 잠금화면', note: lockCount() ? `${lockCount()}개 사용` : '', at: act('widgets') },
    { art: 'plug', title: '서버 연결', note: '', at: act('connection') },
  ], o);
  const privacy = () => state.collaboration?.privacy || {};
  const scope = w => P.scope(w, [['cal', '일정', privacy().shareItinerary !== false, act('scope', { value: 'shareItinerary' }), 'pinkL'], ['cash', '지출·정산', privacy().shareExpenses !== false, act('scope', { value: 'shareExpenses' }), 'mintL'], ['mail', '내 이메일', privacy().showMemberEmail === true, act('scope', { value: 'showMemberEmail' }), 'skyL']], !Sheets.isOwner());
  const leaveRow = wide => `<div class="row g10" style="${wide ? 'margin-top:20px' : ''}">${B('로그아웃', { k: 's', h: 48, fs: 15, cls: 'grow', icon: 'logout', at: act('logout') })}${B('여행 삭제', { k: 's', h: 48, fs: 15, cls: 'grow c-red', at: act('trip-delete') })}</div>`;

  /* ---- Members ---- */
  function ticket() {
    const own = state.collaboration || {}, live = own.inviteToken && own.lastInviteUrl && !(own.inviteExpiresAt && Date.parse(own.inviteExpiresAt) <= Date.now()), days = own.inviteExpiresAt ? Math.max(1, Math.ceil((Date.parse(own.inviteExpiresAt) - Date.now()) / 86400000)) : 0;
    const off = !repo()?.serverId ? '연결 대기' : !Sheets.isOwner() ? '여행장 전용' : repo()?.archivedAt ? '보관된 여행' : own.privacy?.allowInviteRequests === false ? '초대 꺼짐' : '';
    return { name: Trip().coverCity(state), period: Trip().dated(state) ? Trip().periodText(state) : '날짜 미정', note: live && days ? `${days}일 유효` : '', link: live && !off ? own.lastInviteUrl : '', passport: K.passport(state, 25), off, busy: making };
  }
  const invite = (w, h) => { const row = ticket(); return `${P.invite(w, { ...row, h })}<div class="row g10 mt16">${B('초대 보내기', { icon: 'share', cls: 'grow', ifill: 'white', fs: w < 330 ? 15 : 16, at: act('invite-send'), off: Boolean(row.off) || making })}${B('링크 복사', { icon: 'link', k: 'w', cls: 'px14', fs: w < 330 ? 15 : 16, at: act('invite-copy'), off: Boolean(row.off) || making })}</div>`; };
  const team = (w, pad) => { const people = People.team(), own = repo(); return `${P.cabin(w, people, { pad, invite: !ticket().off })}${own?.serverId && own.role !== 'owner' ? `<div class="mt12">${B('여행 나가기', { icon: 'logout', k: 's', h: 48, fs: 15, cls: 'w100 c-red', at: act('leave') })}</div>` : ''}`; };
  function nameList(w) {
    const can = design().canEditTripSettings(), leader = getSettlementLeaderName(), rows = People.names(), me = People.me();
    const list = [...(rows.length || leader !== me.name ? [{ id: 'leader', name: leader, face: 0, note: '여행장, 정산 이름' }] : []), ...rows.map(row => ({ ...row, note: row.spent ? `예전 추가 지출 ${formatWon(row.spent)}` : '' }))].map(row => ({ ...row, off: !can }));
    return `${can ? P.nameOnly(w, typed) : ''}${P.nameRows(list)}`;
  }
  const quiet = text => `<span class="f13 w6 c-sub">${text}</span>`, h2 = (title, right = '') => `<div class="row btw" style="min-height:34px;margin-bottom:12px"><h2 class="m0 f20 w8">${title}</h2>${right}</div>`;
  const sec = (title, body, { x = 20, pt = 28, right = '' } = {}) => `<section style="padding:${pt}px ${x}px 0">${S.H(title, right)}<div class="mt12">${body}</div></section>`;
  function membersPage({ w, page: phone }) {
    const x = phone ? w < 330 ? 16 : 20 : 0, inner = w - 2 * x;
    return `<section class="bg-sky" style="border-top:${bd};border-bottom:${bd};padding:20px ${phone ? x : 20}px 22px">${invite(phone ? inner : w - 40, inner < 330 ? 138 : 152)}</section>${sec('참여 멤버', team(inner, inner < 330 ? 4 : 8), { x, pt: 24, right: `<span class="f15 w8 num">${People.team().length}명</span>` })}${sec('공개 범위', scope(inner), { x })}${sec('비회원 추가', nameList(inner), { x, right: quiet('정산 전용') })}<div style="height:32px"></div>`;
  }

  /* ---- The page ---- */
  function phone(w) {
    const x = w < 330 ? 16 : 20, c = Math.min(w - 2 * x, 560), side = Math.round((w - c) / 2), small = c < 330, o = { x: side }, sums = window.TripLog.features.home.tripRoute.totals(window.TripLog.persistence.stateStorage.getTrips());
    return `${window.TripLog.navigation.appHeader.wide.matches ? '<header class="row px32" style="min-height:88px"><h1 class="m0 disp f32 lh38" id="settingsTitle" tabindex="-1">설정</h1></header>' : `<header class="row g4 bx" style="min-height:60px;padding:8px 10px 0 6px">${S.ib('left', '뒤로', { at: act('back') })}<h1 class="m0 f18 w8 grow" id="settingsTitle" tabindex="-1" style="padding-left:6px">설정</h1></header>`}
<section class="rel hid bg-pink" style="border-top:${bd};border-bottom:${bd}">${P.rays(side + 62, 78)}<div class="rel" style="padding:22px ${side}px 60px">${P.profile(People.me(), c, small ? { z: 78, f: 32, g: 16 } : {})}</div></section><div class="rel" style="margin:-32px ${side}px 0;z-index:2">${P.sums(c, 64, sumRows(sums), small ? 21 : 24, small ? 22 : 25)}</div>
${sec('여행 관리', tiles(c), { ...o, pt: 24 })}${sec('저장·백업', P.saveCard(c, save()), o)}${sec('앱 설정', `<div style="margin-top:-8px">${app()}</div>`, o)}<div style="padding:16px ${side}px 32px">${leaveRow()}</div>`;
  }
  const sumRows = values => [['pin', 'pink', '도시', values[0]], ['moon', 'yellow', '숙박', values[1]], ['plane', 'sky', '예정', values[2]]];
  function wide(w) {
    const inner = w - 64, a = 330, m = Math.min(408, inner - 2 * a - 48), status = save(), route = P.route(a, { title: status.label, ...P.routeLook(status), note: status.last });
    return `<header class="row btw px32" style="min-height:88px"><h1 class="m0 disp f32 lh38" id="settingsTitle" tabindex="-1">설정</h1></header><section class="rel hid bg-pink bx" style="height:176px;border-top:${bd};border-bottom:${bd}">${P.rays(100, 88)}<div class="abs row btw" style="left:32px;right:32px;top:0;height:100%"><div style="width:${Math.min(480, inner - 480)}px">${P.profile(People.me(), Math.min(480, inner - 480), { z: 104, f: 44, g: 26 })}</div>${P.sums(440, 78, sumRows(window.TripLog.features.home.tripRoute.totals(window.TripLog.persistence.stateStorage.getTrips())), 28, 30)}</div></section>
<div class="px32 pb32 bx" style="display:flex;justify-content:${m < 408 ? 'space-between' : 'flex-start'};align-items:flex-start;gap:${m < 408 ? 24 : Math.min(68, (inner - 2 * a - m) / 2)}px;padding-top:28px"><div class="no" style="width:${a}px">${h2('여행 관리')}${tiles(a, true)}<div class="mt28">${h2('앱 설정')}<div style="margin-top:-10px">${app({ h: 72 })}</div></div><div class="mt20">${h2('공개 범위')}${scope(a)}</div>${leaveRow(true)}</div>
<div class="no" style="width:${m}px">${h2('멤버', `<span class="f15 w8 num">${People.team().length}명</span>`)}${team(m, m < 390 ? 4 : 10)}<div class="mt20 bg-sky b bx" style="border-radius:20px;padding:18px 18px 20px">${invite(m - 39, 150)}</div><div class="mt28">${h2('비회원 추가', quiet('정산 전용'))}${nameList(m)}</div></div>
<div class="no" style="width:${a}px">${h2('저장·백업')}<button type="button" class="btn" ${act('save-status')} style="display:block;border-radius:18px" aria-label="저장 상태, ${esc(status.label)}">${route}</button><div class="row g10 mt16">${B('백업', { icon: 'down2', k: 'w', h: 48, fs: 15, ifill: 'sky', cls: 'px8 grow', at: act('export') })}${B('불러오기', { icon: 'up2', k: 'w', h: 48, fs: 15, ifill: 'mint', cls: 'px8 grow', at: act('import') })}${B('PDF', { icon: 'file', k: 'w', h: 48, fs: 15, ifill: 'pink', cls: 'px8 grow', at: act('pdf') })}</div><div class="mt28">${h2('저장 기록', `<button type="button" class="btn g4 f14 w7 num" style="height:44px" ${act('history')} aria-label="저장 기록 전체 보기">${History.all().length + 1}개${ic('right', 15)}</button>`)}${History.list(a)}</div></div></div>`;
  }
  const body = ({ w }) => w >= 1080 && matchMedia('(min-width: 1100px)').matches ? wide(w) : phone(w);

  async function makeInvite() {
    if (making) return ''; const tripId = state.id, own = ticket(); if (own.off) { toast({ title: '초대 만들기 불가', note: own.off, icon: 'lock', tone: 'yellow' }); return ''; }
    if (own.link) return own.link;
    making = true; draw(); members?.draw(); let made = null;
    try { made = await collaboration().createTripInvite(); } finally { making = false; }
    if (state.id !== tripId) return ''; draw(); members?.draw();
    if (!made) { toast({ title: '초대 만들기 실패', note: navigator.onLine === false ? '오프라인' : '연결 확인 뒤 다시 시도', icon: 'alert', tone: 'yellow' }); return ''; }
    return state.collaboration.lastInviteUrl;
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch (_) { const area = document.createElement('textarea'); area.value = text; area.style.cssText = 'position:fixed;opacity:0'; (document.querySelector('dialog[open]:last-of-type') || document.body).append(area); area.select(); const done = document.execCommand('copy'); area.remove(); return done; }
  }
  const acts = {
    back: () => design().navigate('overview'), profile: node => Sheets.openProfile(node), trip: () => window.TripLog.features.home.tripForm.edit(state.id), members: node => openMembers(node), currency: node => Sheets.openCurrency(node), budget: () => window.TripLog.features.expenses.ledger.open('budget'),
    'save-status': () => window.TripLog.sync.statusUi.open(), history: node => History.open(node), pdf: node => window.TripLog.features.reports.pdf.open('expense', { from: node }), widgets: node => window.TripLog.features.settings.widgets.open(node), connection: node => Sheets.openConnection(node),
    pref: async node => { const name = node.dataset.value, on = !Prefs.get(name); await Prefs.set(name, on); draw(); if (name === 'depart' && on) window.TripLog.features.settings.departure.allow(); if (name === 'night') window.TripLog.features.travelCompanion.workspace.render?.(); },
    logout: () => Sheets.logout(), 'trip-delete': () => window.TripLog.persistence.stateStorage.deleteTrip(state.id),
    'invite-make': () => makeInvite(), 'invite-copy': async () => { const link = await makeInvite(); if (link) toast(await copy(link) ? { title: '초대 링크 복사', note: ticket().note, icon: 'link', tone: 'sky' } : '복사하지 못함. 다시 시도'); },
    'invite-send': async () => { const link = await makeInvite(); if (!link) return; if (navigator.share) { try { await navigator.share({ title: `${Trip().name(state)} 초대`, url: link }); return; } catch (error) { if (error.name === 'AbortError') return; } } toast(await copy(link) ? { title: '초대 링크 복사', note: '메신저에 붙여넣기', icon: 'link', tone: 'sky' } : '복사하지 못함. 다시 시도'); },
    role: node => Sheets.role(node.dataset.id, node), leave: () => Sheets.leave(),
    scope: async node => { const key = node.dataset.value, on = privacy()[key] === undefined ? key !== 'showMemberEmail' : privacy()[key] === true; await collaboration().updatePrivacy(key, !on); draw(); members?.draw(); },
    'name-add': () => { const name = typed.trim(); if (!name) { (document.querySelector('dialog[open] #settingsNameOnly') || document.querySelector('#settingsNameOnly'))?.focus(); return; } if (!design().canEditTripSettings()) return; if (getSettlementMembers().some(row => row.name === name)) { toast({ title: '이미 있는 이름', note: name, icon: 'alert', tone: 'yellow' }); return; } typed = ''; addCompanion(name); draw(); members?.draw(); toast({ title: '정산 멤버 추가', note: name, icon: 'receipt', tone: 'yellow' }); },
    'name-edit': node => Sheets.openName(node.dataset.id, node), 'name-remove': async node => { const index = (state.companions || []).findIndex(row => row.id === node.dataset.id); if (index >= 0 && await deleteCompanion(index)) { draw(); members?.draw(); } },
    ...History.acts,
  };
  const inputs = { 'name-only': node => { typed = node.value; } };
  function draw() { if (page && active()) page.draw(); members?.draw(); }
  function openMembers(from) {
    if (active() && matchMedia('(min-width: 1100px)').matches && page.host.clientWidth >= 1080) { const target = page.host.querySelector('[data-act="invite-send"]'); target?.scrollIntoView({ block: 'center' }); target?.focus({ preventScroll: true }); return; }
    members ||= S.screen({ id: 'settingsMembers', kind: 'page', width: 520, title: '멤버', draw: membersPage, acts, inputs });
    members.open({ returnFocus: from }); People.load().then(() => members.draw());
    if (!ticket().off && !ticket().link) makeInvite();
  }
  function render() {
    if (!page) return; const key = `${state.id}`;
    if (active() && seen !== key) { seen = key; typed = ''; Prefs.load().then(draw); People.load(); History.load(); }
    draw();
  }
  const leave = () => { seen = ''; };
  function setup() {
    if (page) return; const host = document.createElement('div'); host.id = 'settingsPageBody'; document.querySelector('#settingsPage').replaceChildren(host);
    page = S.mount(host, { draw: body, acts, inputs });
    People.watch(() => { draw(); }); window.addEventListener('triplog:sync-status', () => { if (active()) draw(); }); Prefs.load();
  }
  window.TripLog.register('features.settings.workspace', { setup, render, draw, leave, openMembers, save, makeInvite, copy, acts });
})();
