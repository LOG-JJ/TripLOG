(() => {
  'use strict';
  // Saving a report: the pages exactly as they come out, what goes on them,
  // and a file made on this device.
  const S = window.TripLog.ui.sketch, { C, ic, esc, act, B, lab, bd, hard } = S, F = window.TripLog.features.reports.figures, D = window.TripLog.features.reports.parts, M = window.TripLog.features.travelCompanion.model, tray = window.TripLog.features.glance.tray, Make = window.TripLog.features.reports.pdfSheets;
  const glance = () => window.TripLog.features.glance, Trip = () => window.TripLog.features.home.tripSummary, STAGE = { cost: '#E4DCFB', full: '#CDEBFB' };
  const PICK = { cost: [['charts', 'chart', 'lilac', '차트'], ['pre', 'ticket', 'yellow', '사전 결제'], ['memo', 'chat', 'mint', '메모']], full: [['address', 'pin', 'pink', '주소'], ['memo', 'chat', 'mint', '메모'], ['way', 'train', 'sky', '이동'], ['charts', 'chart', 'lilac', '차트'], ['code', 'ticket', 'yellow', '예약번호']] };
  const fresh = kind => ({ kind, period: 'all', page: 0, wide: false, gray: false, want: { charts: true, pre: true, memo: kind === 'full', address: false, way: false, code: false } });
  let screen = null, ui = fresh('cost'), pages = [], busy = '';
  const secret = () => { const record = window.TripLogSyncRepository.cached(state.id); return Boolean(record?.role && record.role !== 'owner' && state.collaboration?.privacy?.shareExpenses === false); };
  function refresh() { pages = Make.build({ ...ui, money: !secret() }); ui.page = Math.max(0, Math.min(ui.page, pages.length - 1)); screen?.draw(); }

  function periods() {
    const count = value => Make.entriesFor(value).length, view = F.describe(), all = ui.kind === 'cost' ? { id: 'all', label: '전체 지출', note: `${count('all')}건`, icon: 'receipt', tone: 'pink' } : { id: 'all', label: Trip().periodText(state), note: '전체', icon: 'cal', tone: 'pink' };
    const known = new Set(view.dates), other = [...new Set((state.entries || []).map(entry => entry?.date || '').filter(date => date !== F.PRE && !known.has(date)))].sort();
    const day = (date, i) => ({ id: date || '-', label: date ? Make.periodText(date) : '날짜 미정', note: ui.kind === 'cost' ? `${count(date)}건` : i >= 0 ? `DAY ${i + 1}` : '', icon: 'cal', tone: 'yellow' });
    return [all, ...(ui.kind === 'cost' && count(F.PRE) ? [{ id: F.PRE, label: '사전 결제', note: `${count(F.PRE)}건`, icon: 'ticket', tone: 'lilac' }] : []), ...view.dates.map(day), ...(ui.kind === 'cost' ? other.map(date => day(date, -1)) : [])];
  }
  const periodRow = () => { const row = periods().find(own => own.id === (ui.period || '-')); return !row ? Make.periodText(ui.period) : ui.kind === 'cost' ? `${row.label}, ${row.note}` : row.label; };
  const paper = (sheet, w) => `<div class="b hid bg-white no" style="width:${w}px;border-radius:6px;box-shadow:4px 5px 0 ${C.ink}"><div class="gl">${glance().sheets.scaled(sheet, w - 3)}</div></div>`;
  const thumbs = (w, column) => `<div class="${column ? 'col no' : 'row'} g${column ? 16 : 12}" role="tablist" aria-label="쪽" data-scroll="pages" style="${column ? `width:${w + 8}px;max-height:min(760px, calc(100vh - 170px));overflow:hidden auto;padding:2px 4px` : 'max-width:100%;overflow:auto hidden;padding:2px 16px 4px'}">${pages.map(({ label, sheet }, i) => { const on = i === ui.page, width = sheet.W > sheet.H ? Math.round(w * (column ? 1 : 1.5)) : w; return `<button type="button" role="tab" aria-selected="${on}" tabindex="${on ? 0 : -1}" ${act('page', { value: i })} class="btn col g${column ? 6 : 4} no" style="align-items:center"><span class="hid" style="display:block;width:${width}px;border-radius:${column ? 8 : 6}px;border:${on ? 2.5 : 1.5}px solid ${on ? C.ink : C.edge};${on ? hard : ''}"><span class="gl" style="display:block">${glance().sheets.scaled(sheet, width - (on ? 5 : 3))}</span></span><span class="f${column ? 14 : 13} lh18 ${on ? 'w8' : 'w6 c-sub'}">${esc(label)}</span></button>`; }).join('')}</div>`;
  const picks = w => tray.slip(w, 92, PICK[ui.kind].filter(([id]) => id !== 'charts' && id !== 'pre' || !secret()).map(([id, icon, tone, label]) => { const on = ui.want[id]; return `<button type="button" class="btn col ctr w100" role="switch" aria-checked="${on}" aria-label="${label}" ${act('want', { value: id })} style="height:100%;gap:5px;align-items:center"><span class="row ctr no rel" style="width:44px;height:44px;border-radius:50%;${on ? `background:${C[tone]};border:${bd}` : `background:#fff;border:1.5px dashed ${C.faint}`}">${ic(icon, 24, on ? 'white' : '', on ? 'ink' : 'sub')}${on ? `<span class="abs row ctr bg-yellow b" style="right:-6px;top:-4px;width:19px;height:19px;border-radius:50%">${ic('check', 12)}</span>` : ''}</span><span class="${w < 330 ? 'f12' : 'f14'} nw lh18 ${on ? 'w8' : 'w6 c-sub'}">${label}</span></button>`; }));
  const period = h => `<button type="button" class="btn w100 bx b bg-white g10 f16 w8 num" ${act('period')} aria-haspopup="dialog" style="height:${h}px;border-radius:15px;padding:0 14px;box-shadow:0 2.5px 0 ${C.ink}">${ic('cal', 23, 'pink')}<span class="grow cut">${esc(periodRow())}</span>${ic('down', 17)}</button>`;
  const save = o => B(busy === 'save' ? '만드는 중' : `PDF ${pages.length}장 저장`, { icon: 'down2', ifill: 'white', cls: 'w100', off: Boolean(busy) || !pages.length, at: act('save'), ...o });
  const print = () => B('인쇄', { icon: 'file', k: 'w', ifill: 'lilac', cls: 'w100', off: Boolean(busy) || !pages.length, at: act('print') }), share = () => B(busy === 'share' ? '만드는 중' : '공유', { icon: 'share', k: 'w', ifill: 'sky', cls: 'w100', off: Boolean(busy) || !pages.length, at: act('share') });
  const tabs = o => { const rows = [...(secret() ? [] : [['지출', 'cost']]), ['일정', 'plan'], ['전체', 'full']]; return S.seg(rows.map(([label, id]) => [label, act('kind', { value: id })]), rows.findIndex(row => row[1] === ui.kind), { label: '저장할 내용', ...o }); };
  const none = `<div class="col g12" style="align-items:center;padding:80px 0">${ic('file', 40, 'white')}<p class="m0 f16 w8">저장할 내용 없음</p></div>`;
  function body({ w, desk, full, pad }) {
    const now = pages[ui.page]?.sheet;
    if (w >= 900) {
      const side = 392, room = w - side - 34 * 3 - 112, width = Math.min(540, room), min = full ? 'calc(100vh - 88px)' : '720px';
      return `<div class="row str" style="border-top:${bd};min-height:${min}"><section class="grow row top" style="background:${STAGE[ui.kind]};padding:32px 34px 36px;gap:34px">${now ? `${thumbs(104, true)}<div class="grow row ctr" role="img" aria-label="미리보기">${paper(now, now.W > now.H ? Math.min(room, 640) : width)}</div>` : `<div class="grow">${none}</div>`}</section><aside class="no bx col" style="width:${side}px;border-left:${bd};padding:26px 21px 30px">${lab('기간', 0)}${period(56)}${lab('포함 항목', 26)}${picks(350)}${lab('용지', 26)}${S.seg([['A4 세로', act('wide', { value: '' })], ['A4 가로', act('wide', { value: 1 })]], ui.wide ? 1 : 0, { label: '용지' })}${lab('색', 26)}${S.seg([['컬러', act('gray', { value: '' })], ['흑백', act('gray', { value: 1 })]], ui.gray ? 1 : 0, { label: '색' })}<div class="mt32 col g10">${save({ h: 56, fs: 17 })}<div class="cols2 g10">${print()}${share()}</div></div></aside></div>`;
    }
    const c = Math.min(w - pad * 2, 560), size = Math.min(308, c);
    return `${desk ? '' : `<div class="px16">${tabs()}</div>`}<div class="mt16 col rel hid" style="align-items:center;padding:22px 0 18px;border-top:${bd};border-bottom:${bd};background:${STAGE[ui.kind]}">${now ? `<div role="img" aria-label="미리보기">${paper(now, desk ? Math.min(440, c) : size)}</div><div class="mt20" style="max-width:100%">${thumbs(60, false)}</div>` : none}</div><section style="width:${c}px;margin:20px auto 0"><h2 class="m0 f16 w8 lh24 mb10">기간</h2>${period(54)}<h2 class="m0 f16 w8 lh24 mb10 mt20">포함 항목</h2>${picks(c)}<div class="mt20 col g10">${save()}${desk ? `<div class="cols2 g10">${print()}${share()}</div>` : print()}</div></section>`;
  }
  const title = () => window.TripLog.features.glance.image.name(`${Trip().name(state)} ${ui.kind === 'cost' ? '지출 리포트' : '여행 리포트'}`);
  async function run(kind, work, done) {
    if (busy || !pages.length) return; busy = kind; refresh();
    try { const result = await work(pages.map(row => row.sheet), title()); if (result !== 'canceled') window.TripLog.ui.toast.show(result === 'shared' ? '공유 완료' : done); }
    catch (error) { console.error('TripLOG report failed', error); window.TripLog.ui.toast.show('만들지 못함. 다시 시도'); }
    finally { busy = ''; refresh(); }
  }
  const acts = {
    kind: node => { const { value } = node.dataset; if (value === 'plan') { screen.close(); glance().workspace.openShare('sheet'); return; } ui = { ...fresh(value), wide: ui.wide, gray: ui.gray }; refresh(); screen.find('[data-act=kind][aria-selected=true]')?.focus({ preventScroll: true }); },
    page: node => { ui.page = Number(node.dataset.value); screen.draw(); }, want: node => { const { value } = node.dataset; ui.want[value] = !ui.want[value]; refresh(); }, wide: node => { ui.wide = Boolean(node.dataset.value); ui.page = 0; refresh(); }, gray: node => { ui.gray = Boolean(node.dataset.value); refresh(); },
    period: node => window.TripLog.ui.pick.list({ title: '기간', value: ui.period || '-', rows: periods(), onPick: id => { ui.period = id === '-' ? '' : id; ui.page = 0; refresh(); } }, node),
    save: () => run('save', async (sheets, name) => { const { image } = glance(); image.save(await image.pdf(sheets, name), `${name}.pdf`); return 'saved'; }, 'PDF 저장 완료'),
    share: () => run('share', async (sheets, name) => { const { image } = glance(); return image.share([{ blob: await image.pdf(sheets, name), file: `${name}.pdf` }], name); }, 'PDF 저장 완료'),
    print: () => run('print', async (sheets, name) => { await glance().image.print(sheets, name); return 'canceled'; }, ''),
  };
  // type: expense, itinerary or full
  function open(type = 'expense', { from } = {}) {
    if (type === 'itinerary') { glance().workspace.openShare('sheet'); return; }
    ui = fresh(type === 'full' || secret() ? 'full' : 'cost'); busy = '';
    screen ||= S.screen({ id: 'reportPdf', kind: 'page', full: true, width: 760, title: 'PDF 저장', right: at => at.page ? S.ib('share', '공유', { fill: 'sky', off: Boolean(busy) || !pages.length, at: act('share') }) : tabs({ cls: 'no', px: 18 }), draw: body, acts, onClose: () => { pages = []; } });
    pages = Make.build({ ...ui, money: !secret() }); screen.open({ returnFocus: from });
    document.fonts?.ready.then(() => { if (screen.isOpen()) refresh(); });
  }
  window.TripLog.register('features.reports.pdf', { open, isOpen: () => Boolean(screen?.isOpen()), pages: () => pages });
})();
