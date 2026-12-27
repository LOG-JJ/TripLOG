(() => {
  'use strict';
  // Deleting a trip: what goes, what stays, and a backup file first.
  const S = window.TripLog.ui.sketch, K = window.TripLog.ui.kit, { C, ic, esc, act, B } = S, Trip = () => window.TripLog.features.home.tripSummary;
  let screen = null, now = null;
  const row = (icon, tone, title, text) => `<div class="row g12" style="min-height:64px"><span class="row ctr no b bx bg-${tone}" style="width:36px;height:36px;border-radius:50%">${ic(icon, 20)}</span><span class="grow"><span class="f13 w7 c-sub lh18" style="display:block">${title}</span><span class="f16 w8 lh22" style="display:block">${esc(text)}</span></span></div>`;
  function draw({ w }) {
    const { trip, others, kept, server } = now, summary = Trip(), small = w < 300, width = small ? 92 : 118;
    const stays = others.length ? row('check', 'mint', '유지', '지출, 티켓') : kept ? row('check', 'mint', '유지', `저장 기록 ${kept}개`) : row('undo', 'yellow', '복구', '백업 파일로만 가능');
    return `<div class="row g${small ? 14 : 20}"><span class="no">${K.passportCover({ color: K.tone(trip), width, city: summary.coverCity(trip), name: summary.shortName(trip), date: summary.startText(trip), art: summary.scene(trip) })}</span><div class="grow"><div class="cut f15 w7" id="tripDeleteName">${esc(trip.tripName || '새 여행')}</div>${row('trash', 'pink', '삭제', others.length ? '내 여행 목록' : server ? '이 기기와 서버' : '이 기기의 여행')}<div style="border-top:1.5px dashed ${C.edge}"></div>${stays}${others.length ? `<div class="row g8" style="padding-left:${small ? 0 : 48}px"><span class="row">${others.slice(0, 3).map((face, i) => `<span style="${i ? 'margin-left:-8px' : ''}">${S.face(face, 32, true)}</span>`).join('')}</span><span class="f14 w7 nw">계속 이용</span></div>` : ''}</div></div>
<button type="button" role="checkbox" aria-checked="${now.backup}" class="btn w100 g12 mt24 px14 b bx bg-white" ${act('backup')} style="height:58px;border-radius:16px">${ic('down2', 24, 'sky')}<span class="grow f16 w7" style="text-align:left">백업 파일 먼저 저장</span>${S.ck(now.backup)}</button>${now.error ? `<p class="m0 mt12 row g6 f14 w7 c-red" role="alert">${ic('alert', 18, 'yellow')}${esc(now.error)}</p>` : ''}
<div class="cols2 g10 mt14">${B('취소', { cls: 'px8', at: act('cancel') })}${B(now.busy ? '저장 중' : '삭제', { k: 'd', icon: 'trash', cls: 'px8', at: act('accept'), off: now.busy })}</div>`;
  }
  const acts = {
    backup: () => { now.backup = !now.backup; screen.draw(); }, cancel: () => screen.close(),
    accept: async () => {
      const own = now; if (own.busy) return;
      if (own.backup) { own.busy = true; own.error = ''; screen.draw(); const saved = await exportHistoryJson({ quiet: true }); own.busy = false; if (own !== now) return; if (saved === false) { own.error = '백업 실패. 여행은 그대로 유지'; screen.draw(); return; } }
      own.yes = true; screen.close();
    },
  };
  function ask(trip, { server = false } = {}) {
    if (now) return Promise.resolve(false);
    const me = window.TripLog.features.collaboration.tripCollaboration.getCurrentAccount()?.id, members = server ? (trip.collaboration?.members || []).filter(row => row.id && row.id !== me) : [];
    return new Promise(resolve => {
      now = { trip, server, others: members.map((_, i) => i + 1), kept: historyRecords.filter(row => row.state?.id === trip.id).length, backup: true, busy: false, error: '', yes: false, resolve };
      screen ||= S.screen({ id: 'tripDelete', width: 520, title: '여행 삭제', draw, acts, onClose: () => { const done = now; now = null; done?.resolve(done.yes); } });
      screen.open({ returnFocus: document.activeElement });
    });
  }
  window.TripLog.register('features.settings.removal', { ask });
})();
