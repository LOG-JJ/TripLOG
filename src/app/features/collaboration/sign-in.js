(() => {
  'use strict';
  // The look of the account screens. trip-collaboration.js owns the session and
  // every request; this file only shows its state and reports what was pressed.
  const S = window.TripLog.ui.sketch, K = window.TripLog.ui.kit, A = window.TripLog.ui.startArt, { ic, C, esc, act } = S;
  const $ = selector => document.querySelector(selector), wide = matchMedia('(min-width: 1000px) and (min-height: 600px)');
  const TONES = [['pink', '분홍'], ['sky', '하늘'], ['mint', '민트'], ['lilac', '보라'], ['orange', '주황'], ['yellow', '노랑']];
  const PROVIDERS = {
    google: ['Google', '<svg class="tk-svg" width="21" height="21" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.500c3.540 0 6.710 1.220 9.210 3.600l6.850-6.850C35.900 2.380 30.470 0 24 0 14.620 0 6.510 5.380 2.560 13.220l7.980 6.190C12.430 13.720 17.740 9.500 24 9.500z"/><path fill="#4285F4" d="M46.980 24.550c0-1.570-.15-3.090-.38-4.550H24v9.020h12.940c-.58 2.960-2.260 5.480-4.780 7.180l7.730 6c4.510-4.180 7.090-10.360 7.090-17.650z"/><path fill="#FBBC05" d="M10.530 28.590c-.48-1.450-.76-2.990-.76-4.590s.27-3.140.76-4.590l-7.980-6.190C.92 16.460 0 20.120 0 24s.92 7.540 2.560 10.780l7.970-6.190z"/><path fill="#34A853" d="M24 48c6.480 0 11.930-2.130 15.890-5.810l-7.730-6c-2.150 1.450-4.920 2.300-8.160 2.300-6.260 0-11.570-4.220-13.470-9.910l-7.980 6.190C6.510 42.620 14.620 48 24 48z"/></svg>'],
    naver: ['네이버', '<svg class="tk-svg" width="21" height="21" viewBox="0 0 21 21" aria-hidden="true"><rect width="21" height="21" rx="5" fill="#03C75A"/><path d="M6 5.500h3.300l2.700 4V5.500h3v10h-3.200L9 11.400v4.100H6z" fill="#fff"/></svg>'],
    kakao: ['카카오', '<svg class="tk-svg" width="21" height="21" viewBox="0 0 21 21" aria-hidden="true"><rect width="21" height="21" rx="5" fill="#FEE500"/><path d="M10.500 5.200c-3.500 0-6.200 2.200-6.200 4.900 0 1.700 1.100 3.200 2.800 4.100l-.6 2.300 2.700-1.700c.4.100.9.100 1.300.1 3.500 0 6.200-2.200 6.200-4.800 0-2.700-2.700-4.900-6.200-4.900z" fill="#191600"/></svg>'],
    apple: ['Apple', '<svg class="tk-svg" width="21" height="21" viewBox="0 0 21 21" aria-hidden="true"><path d="M14.800 11c0-1.900 1.500-2.700 1.600-2.800-.9-1.300-2.200-1.400-2.700-1.500-1.100-.1-2.200.7-2.800.7s-1.500-.7-2.400-.6c-1.200 0-2.400.7-3 1.800-1.300 2.200-.3 5.500.9 7.300.6.900 1.300 1.900 2.300 1.800.9 0 1.300-.6 2.400-.6s1.500.6 2.400.6c1 0 1.700-.9 2.300-1.800.7-1 1-2 1-2.100 0 0-2-.8-2-2.800zM13 5.500c.5-.6.900-1.500.8-2.300-.8 0-1.700.5-2.200 1.100-.5.600-.9 1.400-.8 2.300.8 0 1.700-.5 2.200-1.100z" fill="#17203a"/></svg>'],
  };
  const MAILBOX = { 'gmail.com': 'https://mail.google.com/', 'googlemail.com': 'https://mail.google.com/', 'naver.com': 'https://mail.naver.com/', 'daum.net': 'https://mail.daum.net/', 'hanmail.net': 'https://mail.daum.net/', 'kakao.com': 'https://mail.kakao.com/', 'outlook.com': 'https://outlook.live.com/mail/', 'hotmail.com': 'https://outlook.live.com/mail/', 'live.com': 'https://outlook.live.com/mail/', 'icloud.com': 'https://www.icloud.com/mail/', 'yahoo.com': 'https://mail.yahoo.com/' };
  const mailbox = email => MAILBOX[String(email).split('@')[1]?.toLowerCase()] || (/iPhone|iPad/.test(navigator.userAgent) ? 'message://' : /Android/.test(navigator.userAgent) ? 'intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.APP_EMAIL;end' : 'mailto:');
  let ready = false, view = null, on = {}, tone = 'pink', drawn = '', timer = 0, invited = null, drawnInvite = '';
  const value = id => $(`#${id}`).value.trim(), valid = email => /^\S+@\S+\.\S+$/.test(email);

  const icons = root => { for (const spot of root.querySelectorAll('[data-icon]')) if (!spot.firstChild) spot.innerHTML = ic(spot.dataset.icon, spot.classList.contains('au-ok') ? 21 : spot.dataset.icon === 'eye' ? 21 : 24, spot.dataset.fill, spot.classList.contains('au-ok') ? C.green : undefined); };
  const box = () => { const w = document.documentElement.clientWidth, h = window.innerHeight; return wide.matches ? { wide: true, w: Math.round(w * .5486), h } : { w, h }; };
  function paint(host, art, extra = '') {
    host.style.background = art.tone ? S.mid(art.tone) : A.SKY; host.style.height = art.h ? `${art.h}px` : '';
    S.paint(host, `${art.html}${extra}`);
  }
  function art() {
    if (!view || $('#authGate').hidden) return;
    const at = box(), kind = view.mail ? 'mail' : view.mode === 'recovery' ? 'recovery' : view.mode === 'signup' ? 'signup' : 'login';
    const info = { invite: view.invite, tone, name: value('authGateNameInput'), email: view.mail ? view.mail.email : value('authGateEmailInput'), time: view.mail ? new Date(view.mail.sentAt).toTimeString().slice(0, 5) : '' };
    const key = JSON.stringify([kind, at, kind === 'signup' || kind === 'mail' ? info : info.invite]);
    if (key === drawn) return; drawn = key;
    const logo = at.wide || ['login', 'signup'].includes(kind) ? `<span class="rd-logo au-logo">${K.wordmark(at.wide ? 176 : at.w < 360 ? 116 : 128)}</span>` : '';
    paint($('#authGateArt'), A.scene(kind, at, info), logo);
  }
  function checks() {
    const n = $('#authGatePasswordInput').value.length, second = $('#authGatePasswordConfirmInput'), making = view.mode !== 'login';
    $('#authGateNameField .au-ok').hidden = !value('authGateNameInput'); $('#authGateEmailField .au-ok').hidden = !(making && valid(value('authGateEmailInput')));
    $('#authGatePasswordConfirmField .au-ok').hidden = !(second.value && second.value === $('#authGatePasswordInput').value);
    const show = making && (n >= 8 || Boolean(second.value)); $('#authGatePasswordConfirmField').hidden = !show;
    const eight = $('#authGateEight'); eight.hidden = !making;
    if (making) { eight.setAttribute('role', 'img'); eight.setAttribute('aria-label', `비밀번호 8자 이상, ${Math.min(n, 8)}자 입력`); eight.innerHTML = `<span>${Array.from({ length: 8 }, (_, i) => `<i${i < n ? ' class="is-on"' : ''}></i>`).join('')}</span><b${n > 7 ? ' class="is-on"' : ''}>${n > 7 ? ic('check', 17, '', C.green) : ''}8자 이상</b>`; }
  }
  function colors() {
    $('#authGateColors').innerHTML = `<span>내 색</span>${TONES.map(([name, label]) => `<button type="button" role="radio" aria-checked="${name === tone}" aria-label="${label}" tabindex="${name === tone ? 0 : -1}" data-tone="${name}"><i style="background:${C[name]}">${name === tone ? ic('check', 22) : ''}</i></button>`).join('')}`;
  }
  const left = () => Math.max(0, Math.ceil((view.mail.sentAt + 60000 - Date.now()) / 1000));
  function mail() {
    const host = $('#authGateMail'), step = view.mail, signup = step.kind === 'signup', marks = [['check', '메일 발송', 2], ['link', '링크 열기', 1], signup ? ['plane', '여행 시작', 0] : ['lock', '새 비밀번호', 0]], wait = left();
    S.paint(host, `<ol class="row m0" style="list-style:none;padding:0">${marks.map(([icon, label, state], n) => `<li class="grow col rel" style="align-items:center">${n ? `<span class="abs" style="left:-50%;top:20px;width:100%;border-top:3px ${state ? 'solid' : 'dotted'} ${state ? C.ink : C.faint}"></span>` : ''}<span class="rel z1 row ctr bx ${state === 2 ? 'bg-mint b' : state ? 'bg-yellow b' : 'bg-white'}" style="width:42px;height:42px;border-radius:50%;${state ? '' : `border:1.5px dashed ${C.sub}`}">${ic(icon, 22, state === 1 ? 'white' : '')}</span><span class="f14 lh20 mt6 nw ${state ? 'w8' : 'w6 c-sub'}">${label}</span></li>`).join('')}</ol>
<div class="mt24"><a class="btn w100 g8 bg-yellow b f17 w8" href="${esc(mailbox(step.email))}" ${/^http/.test(mailbox(step.email)) ? 'target="_blank" rel="noopener noreferrer"' : ''} style="height:54px;border-radius:14px;box-shadow:0 4px 0 ${C.ink}">${ic('mail', 23, 'white')}메일 앱 열기</a></div>
<div class="row g10 mt14"><button type="button" class="btn grow g6 bg-wash f15 w7" ${act('resend')} style="height:52px;border-radius:14px" ${wait || view.busy ? 'disabled' : ''}>${view.busy ? '보내는 중' : '다시 보내기'}${wait ? ` <span class="num c-sub">${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, '0')}</span>` : ''}</button><button type="button" class="btn grow g6 bg-wash f15 w7" ${act('edit')} style="height:52px;border-radius:14px">${ic('edit', 21, 'yellow')}주소 수정</button></div>
${view.status?.message ? `<p class="mt14 f15 w7 tc c-red" role="alert">${esc(view.status.message)}</p>` : ''}<div class="row ctr g16 mt16 f14 w6 c-sub"><span class="row g6">${ic('clock', 18, 'yellow')}1시간 유효</span><span class="row g6">${ic('search', 17)}스팸함 확인</span></div>`);
    clearInterval(timer); if (wait) timer = setInterval(() => { if (!view?.mail || $('#authGate').hidden) { clearInterval(timer); return; } mail(); }, 1000);
  }
  async function providers() {
    const rows = await on.providers().catch(() => []), host = $('#authGateSocial');
    host.dataset.found = String(rows.length);
    const names = rows.map(name => [name, name.replace('custom:', '')]).filter(([, name]) => PROVIDERS[name]).slice(0, 4);
    host.innerHTML = names.length ? `<p><span>또는</span></p><div${names.length === 1 ? ' class="is-one"' : ''}>${names.map(([id, name]) => `<button type="button" data-provider="${esc(id)}" aria-label="${PROVIDERS[name][0]}로 계속">${PROVIDERS[name][1]}${PROVIDERS[name][0]}</button>`).join('')}</div>` : '';
    if (view) draw(view);
  }
  function setup(handlers) {
    if (ready) return; ready = true; on = handlers;
    const gate = $('#authGate'); icons(gate); $('#authGateBack').innerHTML = ic('left', 22); $('#tripInviteAcceptCloseButton').innerHTML = ic('x', 22); colors();
    gate.addEventListener('input', () => { checks(); art(); });
    $('.rd-password-eye').addEventListener('click', event => { const input = $('#authGatePasswordInput'), shown = input.type === 'password', eye = event.currentTarget; input.type = shown ? 'text' : 'password'; $('#authGatePasswordConfirmInput').type = input.type; eye.setAttribute('aria-pressed', String(shown)); eye.setAttribute('aria-label', shown ? '비밀번호 숨기기' : '비밀번호 표시'); input.focus(); });
    const pick = name => { tone = name; colors(); art(); $(`#authGateColors [data-tone="${name}"]`).focus(); };
    $('#authGateColors').addEventListener('click', event => { const button = event.target.closest('[data-tone]'); if (button) pick(button.dataset.tone); });
    $('#authGateColors').addEventListener('keydown', event => { const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]; if (!step) return; event.preventDefault(); const at = TONES.findIndex(([name]) => name === tone); pick(TONES[(at + step + TONES.length) % TONES.length][0]); });
    $('#authGateBack').addEventListener('click', () => on.back());
    $('#authGateMail').addEventListener('click', event => { const name = event.target.closest('[data-act]')?.dataset.act; if (name === 'resend') on.resend(); if (name === 'edit') on.edit(); });
    $('#authGateSocial').addEventListener('click', event => { const button = event.target.closest('[data-provider]'); if (button) on.provider(button.dataset.provider); });
    $('#tripInviteLaterButton').addEventListener('click', () => on.closeInvite());
    $('#tripInviteAcceptModal').addEventListener('cancel', event => { event.preventDefault(); on.closeInvite(); });
    $('#tripInviteJoiner').addEventListener('click', event => { if (event.target.closest('button')) on.switchAccount(); });
    const again = () => { art(); if (invited) invite(invited); };
    addEventListener('resize', again); wide.addEventListener('change', again);
  }
  // next: { mode, mail, status: { message, tone, wrong }, busy, invite, account, repair, checking }
  function draw(next) {
    if (!ready) return;
    const asked = view?.asked || $('#authGateSocial').dataset.found; view = next; if (asked) view.asked = true;
    const { mode, mail: step, status } = next, making = mode === 'signup', recovery = mode === 'recovery', gate = $('#authGate');
    gate.dataset.screen = step ? 'mail' : mode; gate.classList.toggle('is-checking', Boolean(next.checking)); gate.classList.toggle('is-wrong', Boolean(status?.wrong) && !step);
    $('#authGateTitle').textContent = step ? (step.kind === 'signup' ? '가입 메일' : '재설정 메일') : recovery ? '새 비밀번호 설정' : making ? '회원가입' : '로그인';
    $('#authGateBack').hidden = !(step || recovery); $('#authGateForm').hidden = Boolean(step); $('#authGateMail').hidden = !step;
    $('#authModeToggle').hidden = recovery; $('#authGateAccountField').hidden = !(recovery && next.account); $('#authGateAccount').textContent = next.account || '';
    $('#authGatePasswordLabel').textContent = recovery ? '새 비밀번호' : '비밀번호'; $('#authGateColors').hidden = !making;
    const line = $('#authGateStatus'), text = status?.message || ''; line.dataset.tone = status?.tone || 'neutral'; line.hidden = !text;
    const shown = text ? `${ic(status.tone === 'success' ? 'check' : status.tone === 'warning' ? 'alert' : 'clock', 21, status.tone === 'neutral' ? 'yellow' : '', status.tone === 'warning' ? C.red : status.tone === 'success' ? C.green : undefined)}<span>${esc(text)}</span>` : ''; if (line.innerHTML !== shown) line.innerHTML = shown;
    const forgot = $('#authGateForgotButton'), wrong = Boolean(status?.wrong); forgot.hidden = mode !== 'login'; forgot.className = wrong ? 'au-second' : 'au-link'; forgot.innerHTML = wrong ? `${ic('mail', 22, 'pink')}비밀번호 재설정` : '비밀번호 찾기';
    $('#authGateSubmitButton').textContent = next.busy ? '확인 중' : recovery ? '저장하고 로그인' : making ? '계정 만들기' : '로그인';
    $('#authGateResetSupabaseButton').hidden = !next.repair;
    $('#authGateSocial').hidden = recovery || !Number($('#authGateSocial').dataset.found || 0);
    checks(); if (step) mail(); art();
    if (!view.asked && !next.checking && !gate.hidden) { view.asked = true; $('#authGateSocial').dataset.found = '0'; providers(); }
  }

  // next: { state: 'loading|open|expired|error', name, until, role, me, email, tone, face, message, busy }
  function invite(next) {
    invited = next; const dialog = $('#tripInviteAcceptModal'); if (!next) { drawnInvite = ''; if (dialog.open) dialog.close(); return; }
    if (!dialog.open) { dialog.showModal(); $('#tripInviteAcceptTitle').focus({ preventScroll: true }); }
    const off = next.state === 'expired' || next.state === 'error', trip = { tripName: next.name || '', city: next.name || '' }, Trip = window.TripLog.features.home.tripSummary;
    let title = '여행 초대', scene = null;
    // The link only carries the name of the trip; a city in it picks the picture.
    try {
      const scenes = window.TripLog.shared.destinationScenes, codes = [...new Set(scenes.catalog.flatMap(row => row.countryCodes))];
      for (const part of [trip.city, ...trip.city.split(/[\s,·&/+(){}[\]-]+/)].filter(Boolean)) {
        const found = codes.map(countryCode => ({ ...trip, city: part, countryCode })).filter(row => scenes.resolve(row).destinationId);
        if (found.length && new Set(found.map(row => scenes.resolve(row).destinationId)).size === 1) { scene = Trip.scene(found[0]); title = Trip.coverCity(found[0]); break; }
      }
      scene ||= Trip.scene(trip);
    } catch (_) { /* The pass is only plainer without a picture. */ }
    if (title.length > 14) title = '여행 초대';
    const at = box(), info = { title, name: next.name, until: next.state === 'loading' ? '확인 중' : off ? '링크 14일 유효' : next.until, role: next.state === 'open' ? next.role : '', scene, me: next.me || '나', off: next.state === 'expired' ? '기간 만료' : next.state === 'error' ? '연결 실패' : '' }, key = JSON.stringify([at, info]);
    if (key !== drawnInvite) { drawnInvite = key; paint($('#tripInviteArt'), A.invitation(at, info), `<span class="rd-logo au-logo">${K.wordmark(at.wide ? 176 : 116)}</span>`); }
    $('#tripInviteAcceptTitle').textContent = next.state === 'expired' ? '초대 만료' : next.state === 'error' ? '초대 확인 실패' : '초대'; $('#tripInviteAcceptTripName').textContent = next.name || '';
    S.paint($('#tripInviteJoiner'), off ? '' : `<div class="row g12" style="height:60px">${S.face(next.face || 0, 42)}<span class="grow"><span class="f16 w8 lh22 cut" style="display:block">${esc(next.me || '나')}</span><span class="f14 w6 c-sub lh18 cut" style="display:block">${esc(next.email || '')}</span></span><button type="button" class="btn f15 w7 nw c-sub" style="height:44px">계정 변경</button></div>`);
    const status = $('#tripInviteAcceptStatus'); status.hidden = !next.message; status.dataset.tone = 'warning'; status.innerHTML = next.message ? `${ic('alert', 21, '', C.red)}<span>${esc(next.message)}</span>` : '';
    const main = $('#tripInviteAcceptButton'), later = $('#tripInviteLaterButton'); main.disabled = Boolean(next.busy) || next.state === 'loading';
    main.innerHTML = next.state === 'expired' ? `${ic('share', 23, 'white')}새 초대 요청` : next.state === 'error' ? `${ic('refresh', 23)}다시 시도` : `${ic('ticket', 23, 'white')}${next.busy ? '참여하는 중' : next.state === 'loading' ? '확인 중' : '함께 가기'}`;
    later.className = off ? 'au-second' : 'au-link'; later.textContent = off ? '내 여행' : '나중에';
  }
  window.TripLog.register('features.collaboration.signIn', { setup, draw, invite, tone: () => tone, setTone: name => { if (TONES.some(row => row[0] === name)) { tone = name; if (ready) colors(); } } });
})();
