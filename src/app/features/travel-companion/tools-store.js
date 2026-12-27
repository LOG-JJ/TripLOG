(() => {
  'use strict';
  // What the tools remember. Pins, sizes, coins and passwords stay on this
  // device; luggage, travel cards and shared alarms are rows of
  // settlement.customShares ("tool:…"), so members see the same ones. Rows are
  // emptied, never removed.
  const M = window.TripLog.features.travelCompanion.model, Model = window.TripLog.features.travelCompanion.toolsModel, F = window.TripLog.features.travelCompanion.toolsFacts, S = window.TripLog.ui.sketch, { esc, act, ic, B } = S;
  const sheet = () => window.TripLog.features.expenses.sheet, changes = () => window.TripLog.persistence.changes, design = () => window.TripLog.features.redesign.workspace;
  const account = () => window.TripLog.sync.controller.getAccount()?.id || 'device', scope = () => `today:${account()}:${state.id}:tools`;
  const FRESH = () => ({ pins: ['ToolCurrency', 'ToolSun', 'Packing'], auto: false, place: 'trip', rates: {}, purse: {}, alarms: {}, rung: {}, secrets: {}, sizes: {}, cities: ['방콕', '런던', '뉴욕'], money: ['USD', 'JPY', 'GBP', 'THB'] });
  let key = '', own = FRESH(), redraw = () => {}, screen = null, sound = null;

  async function load() {
    const at = scope(); if (key === at) return own; key = at; own = FRESH();
    const saved = await window.TripLogSyncRepository?.personal?.(at).catch(() => null);
    if (key === at && saved && typeof saved === 'object') { own = { ...own, ...saved }; }
    return own;
  }
  async function keep(patch) {
    if (key !== scope()) await load();
    own = { ...own, ...patch }; redraw();
    try { await window.TripLogSyncRepository?.personal?.(key, own); } catch (_) { window.TripLog.ui.toast.show({ title: '저장 실패', note: '이 기기 저장 공간 확인', icon: 'alert', tone: 'yellow' }); }
  }

  /* ---- Shared rows ---- */
  const shares = () => state.settlement?.customShares && typeof state.settlement.customShares === 'object' ? state.settlement.customShares : {};
  const canShare = () => design().canEditExpenseSplits(), canEdit = () => design().canEditTripSettings();
  const shared = kind => Object.entries(shares()).flatMap(([name, value]) => name.startsWith(`tool:${kind}:`) && value && typeof value === 'object' && !value.gone ? [{ ...value, id: name.slice(kind.length + 6) }] : []);
  const share = (kind, id, value, notice = null) => changes().save({ settlement: { ...(state.settlement || {}), customShares: { ...shares(), [`tool:${kind}:${id}`]: value || { gone: true } } } }, notice);

  /* ---- Where the tools look, and money there ---- */
  const place = () => F.find(own.place, state) || F.here(state);
  const zone = () => M.defaultZone(state) || place().zone || 'Asia/Seoul';
  const GUESS = { HKD: 185, MOP: 180, SGD: 1080, PHP: 25, IDR: .09, MYR: 330, CAD: 1050, MXN: 75, CHF: 1700, CZK: 66, HUF: 4, PLN: 380, SEK: 140, DKK: 215, NOK: 135, ISK: 11, TRY: 35, AED: 395, AUD: 940, NZD: 850, INR: 17, KHR: .35, LAK: .065, MNT: .42, MVR: 94, EGP: 29, MAD: 145, ZAR: 80 };
  // Won for one unit. A rate typed here wins; the trip's own currency follows the trip.
  function rate(code) {
    if (code === 'KRW') return 1; if (code !== state.currencyCode && Number(own.rates[code]) > 0) return Number(own.rates[code]);
    if (sheet().CODES.includes(code)) { const row = sheet().rateOf(code), value = Number(row.rate) / (row.base || 1); if (value > 0) return value; }
    return GUESS[code] || 0;
  }
  const mine = code => code === state.currencyCode ? state.exchangeRateSource === '수동 입력' : Number(own.rates[code]) > 0;
  async function setRate(code, won) {
    if (code === state.currencyCode && canEdit()) { const base = getCurrencyMeta(code).rateBase || 1; return changes().save({ exchangeRate: Math.round(won * base * 1e6) / 1e6, exchangeRateSource: '수동 입력', exchangeRateUpdatedAt: '' }, { title: '환율 저장', note: `${F.cash(code, 1)} = ${won.toLocaleString('ko-KR', { maximumFractionDigits: 4 })}원`, icon: 'coin', tone: 'yellow' }); }
    await keep({ rates: { ...own.rates, [code]: won } }); return true;
  }
  const won = (code, value) => formatWon(Math.round(value * rate(code)));
  // Expenses know fewer currencies than the tools do; the rest go in as won.
  function spend({ code, amount, category = '기타', name = '' }, from) {
    if (!canEdit()) return;
    const known = sheet().CODES.includes(code), value = known ? amount : Math.round(amount * rate(code));
    sheet().open({ prefill: { code: known ? code : 'KRW', amount: String(Math.round(value * 100) / 100), category, name, ...(known && code !== 'KRW' && mine(code) && code !== state.currencyCode ? { rate: rate(code) * (sheet().rateOf(code).base || 1) } : {}) }, from });
  }

  /* ---- Alarms ring while the app is open. A calendar file carries the same
     alarm to the phone, which also rings when the app is closed. ---- */
  const alarms = () => [...Object.entries(own.alarms).map(([id, row]) => ({ ...row, id })), ...shared('alarm').filter(row => row.by !== account() && !own.alarms[row.id]).map(row => ({ ...row, guest: true }))].filter(row => Number(row.at) > 0);
  const alarmOf = id => alarms().find(row => row.id === id);
  async function setAlarm(id, value, { together = false } = {}) {
    if (value && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    if (value) wakeSound();
    const list = { ...own.alarms }, before = shared('alarm').find(row => row.id === id); if (value) list[id] = value; else delete list[id];
    await keep({ alarms: list });
    if (together && value && canShare()) await share('alarm', id, { at: value.at, title: value.title, note: value.note, again: Boolean(value.again), by: account() }); else if (before && canShare()) await share('alarm', id, null);
  }
  function wakeSound() { try { sound ||= new (window.AudioContext || window.webkitAudioContext)(); sound.resume(); } catch (_) { sound = null; } }
  function beep() { if (!sound) return; for (let i = 0; i < 6; i++) { const at = sound.currentTime + i * .42, tone = sound.createOscillator(), gain = sound.createGain(); tone.frequency.value = i % 2 ? 988 : 784; gain.gain.setValueAtTime(.0001, at); gain.gain.exponentialRampToValueAtTime(.22, at + .03); gain.gain.exponentialRampToValueAtTime(.0001, at + .34); tone.connect(gain).connect(sound.destination); tone.start(at); tone.stop(at + .36); } }
  function ring(row) {
    beep(); navigator.vibrate?.([400, 180, 400, 180, 600]);
    if ('Notification' in window && Notification.permission === 'granted') { try { new Notification(row.title, { body: row.note || '', tag: `tool-${row.id}`, icon: 'icons/triplog-icon-152.png' }); } catch (_) { navigator.serviceWorker?.ready.then(worker => worker.showNotification?.(row.title, { body: row.note || '' })).catch(() => {}); } }
    ring.row = row;
    screen ||= S.screen({ id: 'toolAlarm', width: 380, title: '알림', draw: () => { const now = ring.row; return now ? `<div class="tc" role="alert"><span class="row ctr">${window.TripLog.ui.objects.obj('bell', 104)}</span><div class="f22 w8 mt12">${esc(now.title)}</div>${now.note ? `<div class="f16 w7 c-sub mt4">${esc(now.note)}</div>` : ''}</div><div class="mt20">${B('확인', { icon: 'check', cls: 'w100', at: act('close') })}</div>` : ''; } });
    screen.open(); screen.draw();
  }
  function tick() {
    if (key !== scope()) return; const now = Date.now(), rung = { ...own.rung }; let hit = null;
    for (const row of alarms()) for (const [name, at] of [[row.id, row.at], ...(row.again ? [[`${row.id}+`, row.at + 120000]] : [])]) if (now >= at && now < at + 600000 && rung[name] !== at) { rung[name] = at; hit = row; }
    if (hit) { keep({ rung }); ring(hit); }
  }
  setInterval(tick, 10000); document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

  const stamp = at => new Date(at).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''), plain = value => String(value || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
  function download(name, text) { const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' })), link = document.createElement('a'); link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  function toPhone({ at, title, note }) {
    download('triplog-alarm.ics', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TripLOG//Travel Tools//KO', 'BEGIN:VEVENT', `UID:alarm-${at}@triplog.local`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(at)}`, `DTEND:${stamp(at + 300000)}`, `SUMMARY:${plain(title)}`, ...(note ? [`DESCRIPTION:${plain(note)}`] : []), 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${plain(title)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n');
    window.TripLog.ui.toast.show({ title: '캘린더 파일 저장', note: '파일을 열면 폰 알림에 추가', icon: 'cal', tone: 'mint' });
  }
  const when = (date, time, at = zone()) => Model.instant(date, time, at).getTime();

  window.TripLog.register('features.travelCompanion.toolsStore', { load, keep, get: () => own, scope, ready: () => key === scope(), watch: run => { redraw = run; }, shared, share, canShare, canEdit, place, zone, rate, mine, setRate, won, spend, alarmOf, setAlarm, toPhone, download, when, account });
})();
