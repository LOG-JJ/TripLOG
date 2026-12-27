(() => {
  'use strict';
  // Opening a trip by its link before this device has it: the shape of the page
  // while the list is on its way, and a way on when it does not arrive.
  const S = window.TripLog.ui.sketch, E = window.TripLog.ui.empty, A = window.TripLog.ui.startArt, { C, ic, act, B, bd } = S;
  const WAIT = 12000;
  let since = 0, timer = 0, failed = false, host = null;
  const collaboration = () => window.TripLog.features.collaboration.tripCollaboration, library = () => window.TripLog.features.home.tripLibrary;
  const bone = (w, h, r = 8, fill = '#E9EDF3') => `<span class="no" style="display:block;width:${w}px;height:${h}px;border-radius:${r}px;background:${fill}"></span>`, white = 'rgba(255,255,255,.6)';
  function savedAt() {
    const rows = library().trips(), at = Math.max(0, ...rows.map(trip => Number(window.TripLogSyncRepository?.cached?.(trip.id)?.updatedAt) || 0));
    if (!rows.length) return null;
    return { time: at ? new Date(at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).replace(/\.\s*/, '.').replace('. ', ' ') : '' };
  }
  function loading(w, desk) {
    const hero = `<section class="rel hid bg-pink" style="height:${desk ? 330 : 258}px;border-bottom:${bd}"><div class="abs" style="left:${desk ? 32 : 20}px;top:${desk ? 32 : 8}px">${bone(desk ? 250 : 168, desk ? 72 : 44, 14, white)}<div class="${desk ? 'mt20' : 'mt14'}">${bone(desk ? 170 : 128, 24, 8, white)}</div><div class="row g6 mt28">${[0, 1, 2].map(() => bone(desk ? 38 : 34, desk ? 38 : 34, 19, white)).join('')}</div><div class="row g8 mt20">${bone(desk ? 74 : 62, 22, 8, white)}${bone(desk ? 118 : 74, 22, 8, white)}</div></div></section>`;
    if (!desk) return `${hero}<section class="px20 pt12 pb28" aria-busy="true">${E.flight(w - 40)}<div class="mt16">${E.shapes(w - 40)}</div></section>`;
    const inner = w - 64, right = Math.round((inner - 40) * .425);
    return `${hero}<div class="px32 pt20 pb32" aria-busy="true">${E.flight(inner)}<div class="row g40 mt20" style="align-items:flex-start"><div class="grow">${bone(104, 24)}<div class="mt12">${[190, 150, 220, 170, 140].map((wide, i) => `<div class="row g16" style="height:76px;${i ? `border-top:1px solid ${C.line}` : ''}">${bone(52, 20)}${bone(82, 50, 12)}${bone(wide, 20)}</div>`).join('')}</div></div><div class="no" style="width:${right}px">${bone(104, 24)}<div class="mt16">${bone(right, 128, 18)}</div><div class="mt28">${bone(64, 24)}</div><div class="mt16">${bone(right, 148, 18)}</div></div></div></div>`;
  }
  function broken(w, desk) {
    const kept = savedAt(), box = { w, h: desk ? 600 : 390 }, wideSky = { planet: [312, 120, 580], jet: [900, 84, 168], path: 'M-10 300C120 330 250 270 330 180C400 100 340 40 280 84C230 122 290 190 400 176C560 156 720 110 890 150', trail: 6, sun: [150, 96, 40], clouds: [[110, 200, 1.4], [1010, 300, 1.4], [690, 60, 1]], front: [[-40, 480, 2], [960, 500, 1.9]] };
    const art = desk ? A.place(box, 1204, 600, A.sky(1204, 600, wideSky)) : A.place(box, 390, 390, A.sky(390, 390, { planet: [63, 130, 264], jet: [232, 40, 112], path: 'M-8 128C40 128 96 126 128 104C156 84 136 52 112 64C90 76 108 112 146 108C176 104 198 94 220 84', trail: 5, clouds: [[-22, 176, .8], [308, 158, .8]], front: [[-26, 316, 1.1], [300, 324, 1]] }));
    const note = `<div class="row ctr g6 ${desk ? 'f17 mt8' : 'f15 mt6'} w6 c-sub num">${kept ? `${ic('clock', desk ? 22 : 19, 'yellow')}기기 저장본${kept.time ? ` ${kept.time}` : ''}` : '연결 확인 후 다시 시도'}</div>`;
    const again = o => B('다시 시도', { icon: 'refresh', at: act('retry'), ...o }), open = o => kept ? B('저장본 열기', { icon: 'file', k: 'w', ifill: 'lilac', at: act('saved'), ...o }) : '';
    return `<section class="rel hid" style="height:${box.h}px;border-bottom:${bd};background:${A.SKY}">${art}</section><section class="tc ${desk ? '' : 'px20 pt28'}" ${desk ? 'style="padding:36px 0 44px"' : ''} role="alert"><h1 class="m0 disp" style="font-size:${desk ? 44 : 30}px;line-height:${desk ? 54 : 38}px">불러오기 실패</h1>${note}${desk ? `<div class="row ctr g12 mt28">${open({ h: 56, fs: 17, cls: 'px24' })}${again({ h: 56, fs: 17, st: 'width:240px' })}</div>` : `<div class="pt24 pb28">${again({ cls: 'w100' })}${kept ? `<div class="mt10">${open({ cls: 'w100' })}</div>` : ''}</div>`}</section>`;
  }
  function draw() {
    const root = document.querySelector('#rdOverview'); if (!root) return;
    if (!since) since = Date.now();
    const status = window.TripLog.sync.controller.status(), late = Date.now() - since > WAIT;
    failed = late || navigator.onLine === false || status.tone === 'error';
    clearTimeout(timer); if (!failed) timer = setTimeout(() => { if (since) window.TripLog.features.render.main.render({ pageOnly: true }); }, WAIT + 200);
    if (!host?.isConnected) { host = document.createElement('div'); host.className = 'sk'; root.replaceChildren(host); S.listen(host, { acts: { retry, saved: () => library().openSaved() } }); }
    const w = root.clientWidth || document.documentElement.clientWidth, desk = w >= 900;
    S.paint(host, failed ? broken(w, desk) : loading(w, desk));
  }
  function retry() {
    since = Date.now(); failed = false;
    collaboration().syncSupabaseSession(); draw();
  }
  // Called when the trip is there, or when there is nothing left to wait for.
  function done() { if (!since) return; since = 0; failed = false; clearTimeout(timer); host = null; }
  window.addEventListener('online', () => { if (since && failed) retry(); });
  window.addEventListener('resize', () => { if (since && activePage === 'overview') draw(); });
  window.TripLog.register('features.overview.arrival', { draw, done, waiting: () => Boolean(since) });
})();
