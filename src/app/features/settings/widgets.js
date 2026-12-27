(() => {
  'use strict';
  // What the lock screen can show. A web app cannot place a real widget, so the
  // switches keep one notification up to date and the picture can be saved.
  const S = window.TripLog.ui.sketch, P = window.TripLog.features.settings.pieces, Prefs = window.TripLog.features.settings.preferences, Departure = window.TripLog.features.settings.departure, { C, ic, esc, act, B, bd, hard } = S;
  const Trip = () => window.TripLog.features.home.tripSummary, toast = row => window.TripLog.ui.toast.show(row), man = value => window.TripLog.features.glance.tray.man(value);
  const HEX = { pink: C.pink, sky: C.sky, mint: C.mint, yellow: C.yellow, lilac: C.lilac, orange: C.orange };
  const budget = () => { const M = window.TripLog.features.travelCompanion.model; return window.TripLog.features.overview.workspace.budget({ today: M.dateInZone(M.defaultZone(state) || undefined), dates: M.days(state) }); };
  let screen = null, sending = null, installer = null, timer = 0;
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installer = event; screen?.draw(); });
  window.addEventListener('appinstalled', () => { installer = null; screen?.draw(); });
  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  function lock() {
    const { view, info, next } = Departure.read(), date = new Date(), day = view.days.find(row => row.date === info?.date), scene = Trip().scene(state), tone = window.TripLog.ui.kit.tone(state), cost = budget(), sun = day && window.TripLog.features.glance.workspace.sunOn(day.date), live = Boolean(info?.live);
    const head = live && view.now !== null ? [`${day.month}월 ${day.day}일 ${day.weekday}요일`, window.TripLog.features.glance.model.clock(view.now)] : [`${date.getMonth() + 1}월 ${date.getDate()}일 ${'일월화수목금토'[date.getDay()]}요일`, `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`];
    const legs = next?.way?.legs || [], icons = { walk: 'walk', bus: 'bus', car: 'car', etc: 'route' }, wait = next?.left !== null && next?.left > 0 ? next.left : null, share = wait === null ? live && next?.left !== null ? 1 : 0 : Math.max(.08, 1 - Math.min(60, wait) / 60), pic = next && window.TripLog.features.glance.model.look(next.item, state).art;
    const card = next ? `<div class="abs bg-white b bx" style="left:12px;right:12px;top:166px;height:132px;border-radius:22px;padding:12px 14px"><div class="row g10">${S.picture(pic, 66)}<div class="grow"><div class="f13 w7 lh18 cut">${esc(next.name)}</div><div class="disp num nw" style="font-size:23px;line-height:28px">${next.leave ? `${next.leave} ${next.way ? '출발' : '시작'}` : '시간 미정'}</div></div>${wait !== null ? `<span class="disp num bg-yellow b no" style="font-size:15px;line-height:24px;border-radius:13px;padding:0 9px">${wait < 60 ? `${wait}분` : `${Math.floor(wait / 60)}시간`}</span>` : ''}</div><div class="rel" style="height:24px;margin-top:9px"><div class="abs b bx bg-grayL" style="left:0;right:0;top:7px;height:10px;border-radius:5px"></div><div class="abs b bx bg-yellow" style="left:0;width:${Math.round(share * 90)}%;top:7px;height:10px;border-radius:5px;${share ? '' : 'display:none'}"></div><span class="abs" style="left:${Math.round(share * 90)}%;top:-1px;margin-left:${share ? -13 : 0}px">${S.face(window.TripLog.features.settings.people.me().face, 26, true)}</span><span class="abs" style="right:-2px;top:-1px">${ic('flag', 23, 'pink')}</span></div><div class="row g10 f13 w7 num" style="margin-top:4px;height:18px;overflow:hidden">${legs.map(leg => `<span class="row g2">${ic(icons[leg.trans] || 'train', 17, icons[leg.trans] === 'walk' ? undefined : 'orange')}${leg.duration}분</span>`).join('') || `<span>${next.begin && next.way ? `도착 ${next.begin}` : day ? `${day.month}.${day.day}` : ''}</span>`}</div></div>` : `<div class="abs bg-white b bx row ctr f15 w7" style="left:12px;right:12px;top:166px;height:132px;border-radius:22px">일정 없음</div>`;
    const cells = [['mint', live ? '남은 예산' : '예산', cost ? man(live ? cost.today : cost.total) : '없음', 'coin'], ['orange', '일몰', sun?.sunset || '--:--', 'sunset']];
    return `<div class="rel hid bx" role="img" aria-label="잠금화면 예시" style="width:300px;height:520px;border:3px solid ${C.ink};border-radius:42px;box-shadow:0 6px 0 ${C.ink};background:${HEX[tone] || C.pink}">${P.rays(150, 92)}<div class="abs" style="left:-8px;bottom:-16px">${P.sceneImage(scene, 310, 186)}</div><span class="abs bg-ink" style="left:108px;top:11px;width:78px;height:21px;border-radius:11px"></span><div class="abs tc" style="left:0;right:0;top:44px"><div class="f14 w8">${head[0]}</div><div class="disp num" style="font-size:64px;line-height:68px">${head[1]}</div></div>${card}<div class="abs row g10" style="left:12px;right:12px;top:308px">${cells.map(([tone, title, value, icon]) => `<div class="grow b bx bg-${tone}" style="height:82px;border-radius:20px;padding:10px 12px"><div class="row btw f13 w7">${title}${ic(icon, 24, 'yellow')}</div><div class="disp num nw" style="font-size:25px;line-height:32px;margin-top:3px">${value}</div></div>`).join('')}</div></div>`;
  }
  const obj = (name, z) => window.TripLog.ui.objects.obj(name, z);
  const ROWS = [['lockDepart', 'bell', '출발 시각', '30분 전부터'], ['lockTicket', 'plane', '항공편, 기차', '편명, 시각'], ['lockLocker', 'locker', '보관한 짐', '보관함 번호']];
  const switches = (z, h, wide) => ROWS.map(([id, icon, title, note], k) => `<button type="button" role="switch" aria-checked="${Prefs.get(id)}" ${act('pref', { value: id })} class="btn w100 g${wide ? 16 : 12}" style="text-align:left;min-height:${h}px;${k ? `border-top:${wide ? `1.5px dashed ${C.edge}` : `1px solid ${C.line}`}` : ''}">${obj(icon, z)}<span class="grow"><span class="f${wide ? 17 : 16} w7 lh22" style="display:block">${title}</span><span class="f${wide ? 14 : 13} c-sub lh18" style="display:block">${note}</span></span>${S.toggle(Prefs.get(id))}</button>`).join('');
  // Shortcuts that a home screen icon offers once the app is installed.
  function shortcuts() {
    const { next } = Departure.read(), today = Trip(), spent = budget(), on = installed(), pips = ['pink', 'yellow', 'mint', 'sky', 'lilac'].map((tone, i) => `<span class="abs b bx bg-${tone}" style="left:${10 + i * 17.5}px;top:${[44, 24, 34, 20, 52][i]}px;width:14px;height:${[46, 66, 56, 70, 38][i]}px;border-radius:5px"></span>`).join('');
    const tile = (tone, body, label) => `<button type="button" class="btn grow col" ${act('install')} style="align-items:stretch;gap:9px" aria-label="${label} 바로가기"><span class="rel hid bg-${tone}" style="display:block;height:110px;border-radius:24px;padding:12px;box-sizing:border-box;text-align:left;${on ? `border:${bd};${hard}` : `border:1.5px dashed ${C.sub}`}">${body}</span><span class="row ctr g6 f14 w7 nw">${on ? `<span class="row ctr bg-yellow b bx" style="width:20px;height:20px;border-radius:50%">${ic('check', 13)}</span>` : ic('plus', 18)}${label}</span></button>`;
    return `<div class="row g12">${tile('pink', `<span class="disp num" style="display:block;font-size:24px;line-height:28px">${next?.begin || '--:--'}</span><span class="f13 w7 cut" style="display:block">${esc(next?.name || '일정')}</span><span class="abs" style="right:4px;bottom:5px">${S.picture(next ? window.TripLog.features.glance.model.look(next.item, state).art : 'travel', 66)}</span>`, '일정')}${tile('yellow', `<span class="f13 w7" style="display:block">오늘</span><span class="disp num nw" style="display:block;font-size:24px;line-height:28px">${man(spent?.spent || 0)}</span><span class="abs row ctr bg-white b bx" style="right:10px;bottom:10px;width:34px;height:34px;border-radius:50%">${ic('plus', 20)}</span>`, '지출')}${tile('white', pips, '요약')}</div>`;
  }
  const need = () => `<span class="f13 w6 c-sub">${installed() ? '앱 아이콘 길게 누르기' : '앱 설치 필요'}</span>`, state_ = () => 'Notification' in window ? Notification.permission : 'none';
  const hint = () => { const now = state_(); return now === 'granted' ? '앱이 열려 있을 때 갱신' : now === 'denied' ? '브라우저 설정에서 알림 허용 필요' : now === 'none' ? '알림을 지원하지 않는 브라우저' : ''; };
  const picture = `${B('이 화면 그림으로 저장', { icon: 'down2', k: 'w', ifill: 'sky', cls: 'w100', at: act('picture') })}`;
  function draw({ w, full }) {
    if (full) {
      const left = Math.max(420, Math.min(660, w - 500)), k = left >= 560 ? 1.32 : 1.1, right = Math.min(460, w - left - 80);
      return `<div class="row str" style="border-top:${bd};min-height:calc(100vh - 88px)"><section class="rel hid bg-lilac row ctr no" style="width:${left}px;border-right:${bd};min-height:${Math.round(520 * k + 90)}px">${P.rays(left / 2, 400)}<div class="rel" style="width:${Math.round(300 * k)}px;height:${Math.round(526 * k)}px"><div style="transform:scale(${k});transform-origin:0 0;width:300px">${lock()}</div></div></section><section style="padding:32px 40px"><div style="width:${right}px">${S.H('잠금화면', '', { f: 20 })}<div class="mt12 bg-white" style="${P.card};padding:2px 20px">${switches(52, 82, true)}</div>${hint() ? `<p class="m0 mt12 f14 w6 c-sub">${hint()}</p>` : ''}<div class="mt12">${picture}</div><div class="mt28">${S.H('홈 화면', need(), { f: 20 })}<div class="mt12">${shortcuts()}</div></div><div class="mt28">${B('휴대폰으로 보내기', { icon: 'phone', h: 56, fs: 17, cls: 'w100', at: act('phone') })}</div></div></section></div>`;
    }
    const x = w < 330 ? 16 : 20;
    return `<section class="rel hid bg-lilac row ctr" style="border-top:${bd};border-bottom:${bd};padding:24px 0 32px">${P.rays(w / 2, 260)}<div class="rel">${lock()}</div></section><section style="padding:24px ${x}px 0">${S.H('잠금화면')}<div class="mt4">${switches(44, 68)}</div>${hint() ? `<p class="m0 mt4 f14 w6 c-sub">${hint()}</p>` : ''}<div class="mt12">${picture}</div></section><section style="padding:28px ${x}px 32px">${S.H('홈 화면', need())}<div class="mt12">${shortcuts()}</div></section>`;
  }
  async function install(from) {
    if (installed()) { toast({ title: '홈 화면 바로가기', note: '앱 아이콘 길게 눌러 일정·지출·요약', icon: 'phone', tone: 'sky' }); return; }
    if (installer) { const asked = installer; installer = null; asked.prompt(); const choice = await asked.userChoice.catch(() => null); if (choice?.outcome === 'accepted') toast({ title: '앱 설치 중', note: '설치 후 아이콘 길게 누르기', icon: 'phone', tone: 'mint' }); screen.draw(); return; }
    const phone = /iPhone|iPad|iPod/.test(navigator.userAgent), steps = phone ? [['share', '공유 단추'], ['plus', '홈 화면에 추가']] : [['dots', '브라우저 메뉴'], ['down2', '앱 설치 또는 홈 화면에 추가'], ['pin', '설치한 아이콘 길게 누르기']];
    const guide = S.screen({ id: 'settingsInstall', width: 440, title: '앱 설치', draw: () => `<ol class="m0" style="padding:0;list-style:none">${steps.map(([icon, label], i) => `<li class="row g12" style="min-height:62px;${i ? `border-top:1px solid ${C.line}` : ''}"><span class="disp row ctr no b bg-yellow" style="width:34px;height:34px;border-radius:50%;font-size:17px">${i + 1}</span><span class="grow f16 w7">${label}</span>${ic(icon, 25, 'sky')}</li>`).join('')}</ol>` });
    guide.open({ returnFocus: from });
  }
  function toPhone(from) {
    const url = new URL('./', location.href); url.search = ''; url.hash = '';
    sending ||= S.screen({ id: 'settingsPhone', width: 440, title: '휴대폰으로 보내기', draw: ({ w }) => `<div class="row ctr" style="padding:8px 0 4px"><div class="bg-white b" style="border-radius:18px;padding:16px;${hard}">${window.TripLog.features.travelCompanion.pieces.qr(url.href, Math.min(230, w - 40), false, '앱 주소 QR')}</div></div><p class="m0 mt12 tc f15 w6 c-sub">카메라로 찍고 같은 계정으로 로그인</p><div class="mt16">${B(navigator.share ? '주소 보내기' : '주소 복사', { icon: navigator.share ? 'share' : 'link', cls: 'w100', at: act('send') })}</div>`,
      acts: { send: async () => { if (navigator.share) { try { await navigator.share({ title: 'TripLOG', url: url.href }); return; } catch (error) { if (error.name === 'AbortError') return; } } toast(await window.TripLog.features.settings.workspace.copy(url.href) ? '주소 복사' : '복사하지 못함. 다시 시도'); } } });
    sending.open({ returnFocus: from });
  }
  const acts = {
    pref: async node => { const name = node.dataset.value, on = !Prefs.get(name); await Prefs.set(name, on); if (on) await Departure.allow(); else Departure.tick(); screen.draw(); window.TripLog.features.settings.workspace.draw(); },
    install: node => install(node), phone: node => toPhone(node), picture: () => { screen.close(); window.TripLog.features.glance.workspace.openShare('lock'); }, back: () => screen.close(),
  };
  function open(from) {
    screen ||= S.screen({ id: 'settingsWidgets', kind: 'page', width: 520, full: true, title: '위젯, 잠금화면', right: ({ full }) => full ? B('설정', { icon: 'left', k: 'w', h: 48, fs: 15, at: act('back') }) : '', draw, acts, onClose: () => clearInterval(timer) });
    screen.open({ returnFocus: from }); clearInterval(timer); timer = setInterval(() => { if (!document.hidden) screen.draw(); }, 30000); Prefs.load().then(() => screen.draw());
  }
  window.addEventListener('triplog:weather', () => { if (screen?.isOpen()) screen.draw(); });
  // The home screen shortcut '지출 추가' opens the entry sheet once signed in.
  function start() {
    if (initialPageParams.get('add') !== 'expense') return;
    const url = new URL(location.href); url.searchParams.delete('add'); history.replaceState(history.state, '', url);
    const go = () => { if (document.documentElement.dataset.auth !== 'signed-in') return false; window.TripLog.features.redesign.workspace.navigate('budget', { replace: true }); window.TripLog.features.expenses.sheet.open(); return true; };
    if (go()) return;
    const watch = new MutationObserver(() => { if (go()) watch.disconnect(); }); watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-auth'] });
  }
  window.TripLog.register('features.settings.widgets', { start, open });
})();
