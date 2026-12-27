(() => {
  'use strict';
  // The small windows of settings: my profile, the trip's currency, the server
  // connection, a member's role and one restore point.
  const S = window.TripLog.ui.sketch, K = window.TripLog.ui.kit, P = window.TripLog.features.settings.pieces, People = window.TripLog.features.settings.people, { C, ic, esc, act, B, bd } = S;
  const collaboration = () => window.TripLog.features.collaboration.tripCollaboration, design = () => window.TripLog.features.redesign.workspace, changes = () => window.TripLog.persistence.changes, sync = () => window.TripLog.sync.controller, pick = () => window.TripLog.ui.pick;
  const toast = row => window.TripLog.ui.toast.show(row), refresh = () => window.TripLog.features.settings.workspace.draw();
  const say = text => text ? `<p class="m0 row g6 f14 w7 c-red mt12" role="alert">${ic('alert', 18, 'pink')}<span>${esc(text)}</span></p>` : '';
  const COLORS = [['pink', '분홍'], ['sky', '하늘'], ['mint', '민트'], ['orange', '주황'], ['lilac', '보라'], ['yellow', '노랑']];
  const colors = (value, name = 'tone', fit = 46) => `<div class="row btw" role="radiogroup" aria-label="내 색">${COLORS.map(([id, label]) => `<button type="button" role="radio" aria-checked="${id === value}" aria-label="${label}" ${act(name, { value: id })} class="btn no" style="width:48px;height:50px"><span class="row ctr bg-${id} ${id === value ? 'b' : ''} bx" style="width:${fit}px;height:${fit}px;border-radius:50%;${id === value ? `box-shadow:0 0 0 2.5px #fff,0 0 0 4.5px ${C.ink}` : ''}">${id === value ? ic('check', 22) : ''}</span></button>`).join('')}</div>`;

  /* ---- My profile ---- */
  let me = null;
  const profile = S.screen({ id: 'settingsProfile', width: 440, title: '프로필 수정',
    draw: ({ w }) => { if (!me) return ''; return `<div class="row ctr" style="padding:6px 0 18px">${P.photo(me, 104)}</div>${S.field('이름', 'user', me.tone, { id: 'profileName', at: 'data-in="name" data-enter="save"', value: me.name, max: 28, auto: 'name' })}<div class="mt20"><div class="f14 w8 lh22 mb6">내 색</div>${colors(me.tone, 'tone', w < 300 ? 40 : 46)}</div>${me.email ? `<div class="row g8 mt20 f15 w6 c-sub">${ic('mail', 20)}<span class="cut">${esc(me.email)}</span></div>` : ''}${say(me.error)}<div class="mt20">${B(me.busy ? '저장 중' : '저장', { icon: 'check', cls: 'w100', at: act('save'), off: me.busy })}</div><div class="mt10">${B('로그아웃', { icon: 'logout', k: 's', fs: 15, h: 48, cls: 'w100', at: act('logout') })}</div>`; },
    onClose: () => { me = null; },
    inputs: { name: node => { me.name = node.value; me.error = ''; } },
    acts: { tone: node => { me.tone = node.dataset.value; profile.draw(); },
      logout: () => { profile.close(); logout(); },
      save: async () => {
        if (me.busy) return; const name = me.name.trim(), own = me; if (!name) { me.error = '이름 입력'; profile.draw(); profile.find('#profileName')?.focus(); return; }
        me.busy = true; me.error = ''; profile.draw();
        const saved = await collaboration().saveProfile({ displayName: name, email: own.email, tone: own.tone });
        if (me !== own) return; me.busy = false;
        if (!saved) { me.error = navigator.onLine === false ? '오프라인. 연결 뒤 다시 저장' : '저장 실패. 다시 시도'; profile.draw(); return; }
        profile.close(); refresh(); window.TripLog.features.render.main.render(); toast({ title: '프로필 저장', note: name });
      } } });
  function openProfile(from) { const now = People.me(); me = { ...now, error: '', busy: false }; profile.open({ returnFocus: from }); }
  async function logout() {
    const waiting = window.TripLogSyncRepository.cached(state.id)?.queue.length || 0;
    if (!await window.TripLog.ui.confirmation.ask({ title: '로그아웃', subject: People.me().name, message: waiting ? `서버 저장 대기 ${waiting}건\n이 기기에 보관, 다시 로그인하면 전송` : '여행은 서버와 이 기기에 보관', confirmLabel: '로그아웃' })) return;
    await collaboration().logout();
  }

  /* ---- Currency ---- */
  let money = null;
  const number = value => { const text = String(value).replace(/,/g, '').replace(/[^\d.]/g, ''), [head, ...tail] = text.split('.'); return head.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (tail.length ? `.${tail.join('').slice(0, 4)}` : ''); };
  const currency = S.screen({ id: 'settingsCurrency', width: 440, title: '환율',
    draw: () => {
      if (!money) return ''; const row = getCurrencyMeta(money.code), won = isWonCurrency(row);
      return `<button type="button" class="btn w100 g12 bg-white b bx px14" ${act('code')} style="height:64px;border-radius:16px"><span class="row ctr no b bx bg-yellow disp" style="width:40px;height:40px;border-radius:50%;font-size:18px">${esc(row.symbol)}</span><span class="grow"><span class="f17 w8 lh22" style="display:block">${row.code}</span><span class="f13 w6 c-sub lh18" style="display:block">${esc(row.label)}</span></span>${ic('down', 17)}</button>
${won ? '<p class="m0 mt14 f15 w6 c-sub">국내 여행, 환율 없음</p>' : `<div class="row g10 mt20 bg-yellowL b bx" style="border-radius:18px;height:88px;padding:0 18px"><span class="no disp num" style="font-size:24px">${esc(row.symbol)}${row.rateBase}</span><span class="no f18 w7">=</span><input class="sk-input grow disp num" id="settingsRate" style="font-size:30px;text-align:right" inputmode="decimal" data-in="rate" data-enter="save" value="${esc(money.rate)}" aria-label="${row.code} ${row.rateBase} 기준 원화"><span class="no disp" style="font-size:24px">원</span></div>
<div class="row btw mt10" style="min-height:44px"><span class="f14 w6 c-sub num">${esc(money.source)}${money.date ? ` ${esc(money.date.slice(2).replace(/-/g, '.'))}` : ''}</span>${B(money.busy ? '확인 중' : '최신 환율', { icon: 'refresh', k: 's', h: 44, fs: 15, at: act('latest'), off: money.busy })}</div>`}
${say(money.error)}<div class="mt14">${B('저장', { icon: 'check', cls: 'w100', at: act('save'), off: !design().canEditTripSettings() })}</div><p class="m0 mt12 row ctr g6 f13 w6 c-sub">${ic('receipt', 17, 'yellow')}새 지출부터 적용</p>`; },
    onClose: () => { money = null; },
    inputs: { rate: node => { const text = number(node.value), left = node.value.length - (node.selectionStart ?? node.value.length); node.value = text; const at = Math.max(0, text.length - left); node.setSelectionRange?.(at, at); money.rate = text; money.source = '수동 입력'; money.date = ''; money.error = ''; } },
    acts: { code: node => pick().list({ title: '통화', value: money.code, rows: currencies.map(row => ({ id: row.code, label: row.code, note: row.label, art: `<span class="row ctr no b bx bg-yellow disp" style="width:38px;height:38px;border-radius:50%;font-size:16px">${esc(row.symbol)}</span>` })), onPick: code => { if (!money || code === money.code) return; Object.assign(money, { code, rate: number(getDefaultExchangeRateForCurrency(code)), source: '기본값', date: '', error: '' }); currency.draw(); latest(); } }, node), latest: () => latest(true),
      save: async () => {
        const row = getCurrencyMeta(money.code), won = isWonCurrency(row), rate = won ? 1 : Number(String(money.rate).replace(/,/g, '')); if (!(rate > 0)) { money.error = '환율은 0보다 크게'; currency.draw(); currency.find('#settingsRate')?.focus(); return; }
        exchangeRateFetchToken++;
        const saved = await changes().save({ currencyCode: row.code, currencySymbol: row.symbol, currencyUnit: row.unit, exchangeBase: row.rateBase, exchangeRate: rate, exchangeRateSource: won ? '국내 원화' : money.source, exchangeRateUpdatedAt: money.date, currencyAutoMatchedCountryCode: state.travelMode === 'overseas' ? String(state.countryCode || state.country || '').trim().toUpperCase() : 'KR' }, { title: '환율 저장', note: won ? '원화' : `${row.symbol}${row.rateBase} ${number(rate)}원`, icon: 'coin', tone: 'yellow' });
        if (saved) { syncCurrencyControlsFromPreferred(); currency.close(); }
      } } });
  async function latest(asked) {
    const own = money; if (!own || isWonCurrency(own.code) || own.busy) return; own.busy = true; own.error = ''; currency.draw();
    try { const result = await fetchLatestExchangeRateToKrw(own.code); if (money === own) Object.assign(own, { rate: number(result.rate), source: result.source, date: result.date || new Date().toISOString().slice(0, 10) }); }
    catch (_) { if (money === own && asked) own.error = '최신 환율 확인 실패'; }
    if (money === own) { own.busy = false; currency.draw(); }
  }
  function openCurrency(from) { const row = getPreferredCurrencyMeta(); money = { code: row.code, rate: number(state.exchangeRate || getDefaultExchangeRateForCurrency(row.code)), source: state.exchangeRateSource || '기본값', date: state.exchangeRateUpdatedAt || '', busy: false, error: '' }; currency.open({ returnFocus: from }); }

  /* ---- Server connection ---- */
  let link = null;
  const connection = S.screen({ id: 'settingsConnection', width: 520, title: '서버 연결',
    draw: () => {
      if (!link) return ''; const status = sync().status(), config = collaboration().getSupabaseConfig(), key = getGoogleGeocodingApiKey(), [tone, icon] = P.saveLook(status.tone), owner = isOwner();
      return `<div class="row g12 px16 ${tone} b bx" style="min-height:70px;border-radius:18px">${ic(icon, 32, 'white')}<span class="grow"><span class="f16 w8 lh22" style="display:block">${esc(status.label)}</span><span class="f13 w6 lh18" style="display:block">${config.source === 'default' ? '기본 서버' : '직접 연결한 서버'}</span></span>${status.retryable ? B('다시 시도', { k: 'w', h: 44, fs: 14, at: act('retry') }) : ''}</div>
<div class="mt24">${S.H('초대 링크')}<div class="mt4">${P.appRows([{ art: 'mail', title: '초대 허용', note: owner ? '' : '여행장 전용', on: state.collaboration?.privacy?.allowInviteRequests !== false, at: `${act('allow')} ${owner ? '' : 'disabled'}` }])}</div></div>
<div class="mt20">${S.H('직접 연결')}<div class="mt12">${S.field('서버 주소', 'link', 'sky', { id: 'connectionUrl', at: 'data-in="url"', value: link.url, ph: 'https://', type: 'url' })}</div><div class="mt12">${S.field('공개 키', 'lock', 'yellow', { id: 'connectionKey', at: 'data-in="key"', value: link.key, ph: '저장된 키 사용 중', type: 'password' })}</div>${say(link.error)}<div class="row g10 mt14">${B('기본 서버', { icon: 'undo', k: 'w', h: 50, fs: 15, cls: 'grow', at: act('reset') })}${B('연결', { icon: 'check', h: 50, fs: 15, cls: 'grow', at: act('connect') })}</div></div>
<div class="mt28">${S.H('지도 검색')}<div class="mt12">${S.field('Google 지도 키', 'map', 'mint', { id: 'connectionMapKey', at: 'data-in="map"', value: link.map, ph: key ? `${key.slice(0, 6)}…${key.slice(-4)}` : '선택 입력', type: 'password' })}</div><div class="row g10 mt14">${key ? B('키 삭제', { icon: 'trash', k: 'w', h: 48, fs: 15, cls: 'grow', at: act('map-clear') }) : ''}${B('키 저장', { icon: 'check', k: 'w', ifill: 'mint', h: 48, fs: 15, cls: 'grow', at: act('map-save') })}</div></div>
<div class="mt28">${S.H('문제 해결')}<div class="mt12">${B('진단 파일 저장', { icon: 'down2', ifill: 'sky', k: 'w', h: 48, fs: 15, cls: 'w100', at: act('diagnose') })}</div><p class="m0 mt10 f13 w6 c-sub">일정, 예약번호, 로그인 정보 제외</p></div>`; },
    onClose: () => { link = null; },
    inputs: { url: node => { link.url = node.value; link.error = ''; }, key: node => { link.key = node.value; link.error = ''; }, map: node => { link.map = node.value; } },
    acts: { retry: () => { sync().retry(); toast('연결 다시 시도'); },
      allow: async () => { await collaboration().updatePrivacy('allowInviteRequests', state.collaboration?.privacy?.allowInviteRequests === false); connection.draw(); },
      connect: () => { const url = link.url.trim(); if (!/^https:\/\/[^\s]+$/.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)/.test(url)) { link.error = '서버 주소 확인'; connection.draw(); return; } if (!collaboration().saveConnection(url, link.key.trim())) { link.error = '서버 주소와 공개 키 입력'; connection.draw(); return; } link.key = ''; connection.draw(); toast({ title: '서버 연결 저장', icon: 'cloud', tone: 'sky' }); },
      reset: async () => { if (collaboration().getSupabaseConfig().source === 'default') { toast('기본 서버 사용 중'); return; } if (!await window.TripLog.ui.confirmation.ask({ title: '기본 서버로 변경', subject: '직접 연결', message: '저장한 서버 주소와 키 삭제', confirmLabel: '변경' })) return; collaboration().clearConnection(); if (link) { link.url = collaboration().getSupabaseConfig().url; link.key = ''; connection.draw(); } },
      'map-save': () => { const value = link.map.trim(); if (!value) { connection.find('#connectionMapKey')?.focus(); return; } const saved = saveGoogleGeocodingApiKey(value); link.map = ''; syncMapGeocodingSettings(); connection.draw(); toast(saved ? { title: '지도 키 저장', icon: 'map', tone: 'mint' } : '지도 키 저장 실패'); },
      'map-clear': async () => { const key = getGoogleGeocodingApiKey(); if (!key || !await window.TripLog.ui.confirmation.ask({ kind: 'map-key' }) || key !== getGoogleGeocodingApiKey()) return; clearGoogleGeocodingApiKey(); syncMapGeocodingSettings(); connection.draw(); toast('지도 키 삭제'); },
      diagnose: () => window.TripLog.sync.statusUi.diagnose() } });
  function openConnection(from) { link = { url: collaboration().getSupabaseConfig().url, key: '', map: '', error: '' }; connection.open({ returnFocus: from }); }

  /* ---- Members ---- */
  const record = () => window.TripLogSyncRepository.cached(state.id), isOwner = () => !record()?.serverId || record()?.role === 'owner';
  async function control(name, data, notice) {
    try { await sync().engine.control(state.id, name, data); await sync().engine.refresh(); await People.load(true); toast(notice); refresh(); return true; }
    catch (error) { toast({ title: '변경 실패', note: /FORBIDDEN|OWNER/.test(error.message) ? '권한 확인' : navigator.onLine === false ? '오프라인' : '다시 시도', icon: 'alert', tone: 'yellow' }); return false; }
  }
  function role(id, from) {
    const person = People.team().find(row => row.id === id), tripId = state.id; if (!person?.editable) return; const face = person.face;
    pick().list({ title: person.name, value: person.role, rows: [{ id: 'editor', label: '편집', note: '일정, 지출 수정', icon: 'edit', tone: 'yellow' }, { id: 'viewer', label: '보기', note: '내 분담만 수정', icon: 'eye', tone: 'sky' }, { id: 'owner', label: '여행장 넘기기', note: '내 권한은 편집으로 변경', icon: 'star', tone: 'mint' }, { id: 'remove', label: '내보내기', note: '이 여행 접근 해제', icon: 'logout', tone: 'pink' }], onPick: async value => {
      if (value === person.role) return;
      if (value === 'remove') { if (!await window.TripLog.ui.confirmation.ask({ kind: 'member', subject: person.name }) || state.id !== tripId) return; await control('member', { userId: id, role: 'remove' }, { title: '멤버 내보내기 완료', note: person.name, face, tone: 'pink' }); return; }
      if (value === 'owner') { if (!await window.TripLog.ui.confirmation.ask({ title: '여행장 넘기기', subject: person.name, message: '내 권한은 편집으로 변경', confirmLabel: '넘기기' }) || state.id !== tripId) return; await control('transfer-owner', { userId: id }, { title: '여행장 변경', note: person.name, face, tone: 'mint' }); return; }
      await control('member', { userId: id, role: value }, { title: '권한 변경', note: `${person.name}, ${value === 'viewer' ? '보기' : '편집'}`, face, tone: 'sky' });
    } }, from);
  }
  async function leave() {
    const tripId = state.id, own = record(); if (!own || own.role === 'owner' || !await window.TripLog.ui.confirmation.ask({ kind: 'leave', subject: own.snapshot.tripName || '공유 여행' }) || state.id !== tripId) return;
    try {
      await sync().engine.control(tripId, 'leave', {});
      await window.TripLogSyncRepository.update(tripId, row => ({ ...row, hidden: true, lastError: { code: 'FORBIDDEN', at: Date.now() } }), { snapshot: true, source: 'before-trip-hide' });
      const identity = sync().engine.status(); await window.TripLog.persistence.stateStorage.activateAccount(identity.accountId, identity.projectId);
      design().navigate('start'); toast('여행에서 나감');
    } catch (_) { toast('나가기 실패. 다시 시도'); }
  }
  // Names used only for the money. The leader's name is the payer's name.
  let naming = null;
  const nameEdit = S.screen({ id: 'settingsName', width: 420, title: () => naming?.id === 'leader' ? '정산 이름' : '이름 수정',
    draw: () => naming ? `${S.field('이름', 'user', 'yellow', { id: 'settlementName', at: 'data-in="name" data-enter="save"', value: naming.name, max: 80 })}${naming.id === 'leader' && People.me().name !== naming.name ? `<div class="mt10">${B('내 프로필 이름', { icon: 'user', k: 's', h: 46, fs: 15, at: act('mine') })}</div>` : ''}${say(naming.error)}<div class="mt16">${B('저장', { icon: 'check', cls: 'w100', at: act('save'), off: naming.busy })}</div>` : '',
    onClose: () => { naming = null; }, inputs: { name: node => { naming.name = node.value; naming.error = ''; } },
    acts: { mine: () => { naming.name = People.me().name; nameEdit.draw(); nameEdit.find('#settlementName')?.focus(); }, save: async () => {
      const own = naming, name = own.name.trim(), fail = text => { if (naming === own) { own.busy = false; own.error = text; nameEdit.draw(); } };
      if (own.busy) return; if (own.trip !== state.id || own.account !== (People.me().id || '')) return fail('여행이나 계정 변경됨. 다시 열기');
      if (!design().canEditTripSettings()) return fail('보기 전용 여행'); if (!name || name.length > 80) return fail('이름 1~80자');
      const people = state.companions || [], companion = people.find(row => row.id === own.id), now = own.id === 'leader' ? getSettlementSettings().leaderName : companion?.name;
      if (now === undefined || now !== own.before) return fail('다른 곳에서 변경됨. 다시 열기');
      if (name === now) { nameEdit.close(); return; }
      if (getSettlementMembers().some(row => row.name === name && row.key !== (own.id === 'leader' ? 'leader' : `companion:${own.id}`))) return fail('이미 있는 이름');
      own.busy = true; nameEdit.draw();
      const saved = await changes().save(own.id === 'leader' ? { settlement: { ...state.settlement, leaderName: name } } : { companions: people.map(row => row.id === own.id ? { ...row, name } : row) }, { title: '이름 저장', note: name });
      if (!saved) return fail('저장 실패. 다시 시도');
      const stored = record(); if (own.id === 'leader' && stored && stored.snapshot.settlement?.leaderName !== name) return fail('다른 변경과 겹침. 저장 상태 확인');
      nameEdit.close(); refresh();
    } } });
  function openName(id, from) {
    const companion = (state.companions || []).find(row => row.id === id), before = id === 'leader' ? getSettlementSettings().leaderName : companion?.name; if (before === undefined) return;
    naming = { id, name: id === 'leader' ? getSettlementLeaderName() : before, before, trip: state.id, account: People.me().id || '', error: '', busy: false }; nameEdit.open({ returnFocus: from });
  }

  window.TripLog.register('features.settings.sheets', { openProfile, openCurrency, openConnection, openName, role, leave, logout, colors, say, isOwner, COLORS });
})();
