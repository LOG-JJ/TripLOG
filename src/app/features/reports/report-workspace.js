(() => {
  'use strict';
  // The report: where the money went, where the time went, and a look back.
  // Nothing here is stored; the choices live as long as the page.
  const S = window.TripLog.ui.sketch, K = window.TripLog.ui.kit, P = window.TripLog.features.expenses.money, D = window.TripLog.features.reports.parts, F = window.TripLog.features.reports.figures, tray = window.TripLog.features.glance.tray, E = window.TripLog.ui.empty;
  const { C, ic, esc, act, B, H, big, more, seg, bd, hard } = S, M = window.TripLog.features.travelCompanion.model, Trip = () => window.TripLog.features.home.tripSummary, design = () => window.TripLog.features.redesign.workspace, glance = () => window.TripLog.features.glance;
  const TABS = [['지출', 'expenses'], ['일정', 'itinerary'], ['돌아보기', 'recap']], SORTS = { longest: '긴 시간순', shortest: '짧은 시간순', schedule: '일정순' };
  const fresh = () => ({ tab: 'expenses', scope: 'all', day: 'all', sort: '', all: false, from: '', busy: false });
  let ui = fresh(), page = null, trip = '', owner = '';
  const active = () => activePage === 'report', account = () => window.TripLog.sync.controller.getAccount()?.id || 'device', canEdit = () => design().canEditTripSettings();
  const hidden = () => { const record = window.TripLogSyncRepository.cached(state.id); return Boolean(record?.role && record.role !== 'owner' && state.collaboration?.privacy?.shareExpenses === false); };
  const sortOf = () => ui.sort || (ui.day === 'all' ? 'longest' : 'schedule');
  const locked = () => `<div class="col g12" style="align-items:center;padding:56px 20px">${ic('lock', 40, 'lilac')}<p class="m0 f16 w8">비공개 지출</p></div>`;
  const tabs = wide => seg(TABS.map(([label, id]) => [label, act('tab', { value: id })]), TABS.findIndex(row => row[1] === ui.tab), { label: '리포트', cls: wide ? 'no' : '', px: wide ? 20 : 12 });

  /* ---- Expenses ---- */
  const sums = view => ({ all: view.all, trip: view.during, pre: view.pretrip });
  const facts = view => [view.people > 1 || view.scope !== 'trip' ? ['user', 'pink', '1인', view.each] : null, view.average !== null && view.scope !== 'pre' ? ['sun', 'yellow', '여행 중 하루 평균', view.average] : null, view.scope === 'all' && view.pretrip ? ['ticket', 'white', '사전 결제', view.pretrip] : null].filter(Boolean);
  const averageOf = view => view.average === null || view.scope === 'pre' ? '' : `<span class="row g5 f14 w7 num nw">${ic('sun', 19, 'yellow')}평균 ${D.won(view.average)}</span>`;
  const dayTitle = view => view.scope === 'pre' ? '결제일별 지출' : '일자별 지출';
  const bagsOf = (w, view, o) => D.bags(w, view.days, { perDay: view.perDay, dates: view.scope === 'pre', ...o });
  function emptyCost(w, wide) {
    const view = F.costs('all'), names = view.days.length ? view.days.slice(0, 7).map(day => day.weekday) : ['월', '화', '수', '목', '금'], c = wide ? 680 : w;
    return `${E.bag(c, wide ? 238 : 160)}<div class="mt24">${H('일자별 지출', '', { f: wide ? 20 : 18 })}<div class="mt10">${E.bagDays(c, names, wide ? 150 : 104)}</div></div>${canEdit() ? `<div class="row g10 mt24"><div class="grow">${B('지출 추가', { icon: 'plus', cls: 'w100', at: act('add') })}</div><div class="grow">${B('영수증', { icon: 'receipt', k: 'w', ifill: 'yellow', cls: 'w100', at: act('scan') })}</div></div>` : ''}`;
  }
  function band(view, c, px) {
    const size = D.fit(D.won(view.total), c - 104, c < 330 ? 33 : 38, 22), side = view.scope === 'trip' && view.average !== null ? ['sun', 'yellow', `하루 평균 ${D.won(view.average)}`] : ['user', 'pink', `1인 ${D.won(view.each)}`];
    return P.band(view.scope === 'trip' ? 'mint' : 'lilac', `<div style="padding:14px ${px}px 18px">${D.scope(view.scope, sums(view))}<div class="row btw g8" style="margin-top:14px"><div><div class="disp num nw" style="font-size:${size}px;line-height:${Math.round(size * 1.21)}px">${D.won(view.total)}</div><div class="row g6 f14 w7 num nw">${ic(side[0], 19, side[1])}${side[2]}</div></div>${D.pdf(act('pdf'))}</div>${view.kinds.length ? `<div class="mt12" data-key="case">${K.suitcase(c, view.kinds, { height: c < 330 ? 144 : 164, bare: true, share: true })}</div>` : ''}</div>`);
  }
  function costPhone(w) {
    const view = F.costs(ui.scope), c = Math.min(w - (w < 360 ? 32 : 40), 560), px = (w - c) / 2, part = (html, top = 28) => html ? `<section style="width:${c}px;margin:${top}px auto 0">${html}</section>` : '';
    if (!view.all && !(state.entries || []).length) return `${P.band('lilac', `<div class="row btw" style="padding:14px ${px}px 18px"><div><div class="disp num" style="font-size:38px;line-height:46px">0원</div><div class="row g6 f14 w7">${ic('user', 19, 'pink')}1인 0원</div></div></div>`)}${part(emptyCost(c), 22)}`;
    return `${band(view, c, px)}${view.count ? `${part(D.kinds(c, view, { rh: 60 }), 20)}${part(view.days.length ? `${H(dayTitle(view), averageOf(view), { cls: 'wrap' })}<div class="mt10">${bagsOf(c, view, {})}</div>${view.scope === 'all' && view.pretrip ? `<div class="mt12">${D.prepaid(c, view)}</div>` : ''}` : '')}${view.people > 1 ? part(`${H('사람별 결제', more('정산', act('settle')))}<div class="mt10">${D.podium(c, view.paid)}</div>`) : ''}${view.top.length ? part(`${H('상위 지출', more(`전체 ${view.count}`, act('expenses')))}<div class="mt4">${D.top3(c, view.top.slice(0, 3))}</div>`) : ''}` : part(P.note('ticket', 'lilac', view.scope === 'pre' ? '사전 결제 없음' : '여행 중 지출 없음'), 20)}`;
  }
  function costDesk(w) {
    const view = F.costs(ui.scope), left = 360, right = w - 64 - 40 - left, col = Math.floor((w - 64 - 2 * 28) / 3), all = view.scope === 'all';
    if (!(state.entries || []).length) return `${P.band('lilac', `<div class="px32" style="padding-top:26px;padding-bottom:26px"><div class="disp num" style="font-size:52px;line-height:62px">0원</div></div>`)}<div style="width:680px;margin:28px auto 40px">${emptyCost(680, true)}</div>`;
    const size = D.fit(D.won(view.total), left, 52, 30);
    return `${P.band(view.scope === 'trip' ? 'mint' : 'lilac', `<div class="row g40 px32" style="padding-top:26px;padding-bottom:26px;min-height:314px"><div class="no" style="width:${left}px">${D.scope(view.scope, sums(view))}<div class="disp num nw" style="font-size:${size}px;line-height:62px;margin-top:20px">${D.won(view.total)}</div><div class="col g8 mt12">${facts(view).map(([icon, tone, label, value]) => `<div class="row g8 f16 w7">${ic(icon, 22, tone)}<span class="grow">${label}</span>${big(D.won(value), 20)}</div>`).join('')}</div></div><div class="grow" data-key="case">${view.kinds.length ? K.suitcase(right, view.kinds, { height: 238, bare: true, share: true }) : ''}</div></div>`)}
<div class="px32 pt24 pb32 row top btw" style="gap:28px"><section class="no" style="width:${col}px">${H('분류별 지출', more('예산', act('budget')), { f: 20 })}<div class="mt12">${view.count ? D.kinds(col, view, { rh: 58, title: { all: '전체', trip: '여행 중', pre: '사전 결제' }[view.scope] }) : P.note('ticket', 'lilac', '지출 없음')}</div></section><section class="no" style="width:${col}px">${H(dayTitle(view), more('지출', act('expenses')), { f: 20 })}<div class="mt12">${view.days.length ? bagsOf(col, view, { max: 228, bw: 54 }) : P.note('cal', 'pink', '날짜별 지출 없음')}</div>${all && view.pretrip ? `<div class="mt16">${D.prepaid(col, view)}</div>` : ''}</section><section class="no" style="width:${col}px">${view.people > 1 && all ? `${H('사람별 결제', more('정산', act('settle')), { f: 20 })}<div class="mt12">${D.podium(col, view.paid, { cw: 108, max: 84 })}</div><div class="mt20">` : '<div>'}${view.top.length ? `${H('상위 지출', all && view.people > 1 ? '' : more(`전체 ${view.count}`, act('expenses')), { f: 20 })}<div class="mt4">${D.top3(col, view.top.slice(0, all ? 3 : 6), { h: 62 })}</div>` : ''}</div></section></div>`;
  }

  /* ---- Plan ---- */
  const sortButton = () => { const label = SORTS[sortOf()]; return `<button type="button" class="btn g4 f14 w7 bg-wash nw" ${act('sort')} style="height:44px;border-radius:22px;padding:0 11px 0 13px" aria-label="정렬 바꾸기, ${label}">${ic('sort', 18)}${label}</button>`; };
  const legend = z => `<span class="row g12 f13 w7"><span class="row g4">${ic('pin', z, 'mint')}관광</span><span class="row g4">${ic('train', z, 'sky')}이동</span></span>`;
  const caption = view => view.day ? `${view.day.month}.${view.day.day}${view.day.title ? ` ${esc(view.day.title)}` : ''}` : '계획 시간';
  function placesOf(w, view, most) {
    const sort = sortOf(), days = new Map(view.view.days.map(day => [day.date, day]));
    if (view.day && sort === 'schedule') { const items = view.selected[0]?.items || []; return items.map((item, i) => `${i ? D.legs(item, items[i - 1].id) : ''}${['lodging', 'transport'].includes(item.theme) ? D.waypoint(w, item) : D.place(w, view.stays.find(row => row.id === item.id) || item, view, 0)}`).join(''); }
    const rows = ui.all ? view.stays : view.stays.slice(0, most);
    return `${rows.map((item, i) => D.place(w, item, view, i, { rank: sort !== 'schedule', day: view.day ? null : days.get(item.date) })).join('')}${view.stays.length > most ? `<button type="button" class="btn g6 w100 f15 w7 bg-wash mt8" ${act('all')} aria-expanded="${ui.all}" style="height:48px;border-radius:24px">${ui.all ? '접기' : `${view.stays.length - most}곳 더 보기`}${ic(ui.all ? 'up' : 'down', 16)}</button>` : ''}`;
  }
  const places = (w, view, most, f = 18) => `<div class="row btw g8" style="min-height:44px"><h2 class="m0 f${f} w8 lh26 nw">체류 장소 <span class="disp num" style="font-size:19px">${view.stays.length}</span></h2>${view.stays.length > 1 ? sortButton() : ''}</div><div class="mt4">${view.stays.length || view.selected[0]?.items.length && view.day ? placesOf(w, view, most) : `<p class="m0 tc f15 c-sub" style="padding:26px 0">체류 장소 없음</p>`}</div>`;
  const emptyPlan = w => `<div class="col g12" style="align-items:center;padding:36px 0">${S.picture('sightseeing', 130)}<p class="m0 f16 w8">일정 없음</p>${canEdit() ? B('일정 추가', { icon: 'plus', cls: 'px24', at: act('plan') }) : ''}</div>`;
  function planPhone(w) {
    const view = F.plan(ui.day, sortOf()), c = Math.min(w - (w < 360 ? 32 : 40), 560), px = (w - c) / 2, slim = c < 330, part = (html, top = 24) => html ? `<section style="width:${c}px;margin:${top}px auto 0">${html}</section>` : '', gap = view.ways.length + view.open.length;
    if (!view.view.days.length) return part(`<div class="mt16">${window.TripLog.ui.kit.dashed('여행 날짜 정하기', 'trip-edit-current')}</div>`, 0);
    const all = view.stayMinutes + view.transitMinutes, head = `${D.days(view.view, ui.day, { cls: 'px16 pb12' })}${P.band('mint', `<div style="padding:14px ${px}px 18px"><div class="row btw g8"><div style="min-width:0"><div class="f15 w8 cut">${caption(view)}</div>${tray.hours(all, slim ? 33 : 38)}</div>${D.pdf(act('pdf', { value: 'full' }))}</div><div class="mt12">${D.strip(c, view.stayMinutes, view.transitMinutes, view.arts, { z: slim ? 62 : 74 })}</div>${D.two(view.stayMinutes, view.transitMinutes, slim ? 22 : 25)}</div>`)}`;
    if (!view.count) return `${head}${part(emptyPlan(c))}`;
    return `${head}${gap && canEdit() ? part(D.missing(c, view), 16) : ''}${view.day ? part(D.clockBar(c, view.selected[0]), 20) : part(`${H('일자별 시간', legend(17))}<div class="mt4">${D.dayRows(c, view, { r: slim ? 66 : 78 })}</div>`)}${view.day ? '' : part(`${H('활동별 시간')}<div class="mt10">${D.kindRow(c, view)}</div>`)}${part(places(c, view, 5))}`;
  }
  function planDesk(w) {
    const view = F.plan(ui.day, sortOf()), left = 360, right = w - 64 - 40 - left, a = Math.round((w - 104) * .51), b = w - 104 - a, gap = view.ways.length + view.open.length, all = view.stayMinutes + view.transitMinutes;
    if (!view.view.days.length) return `<div class="px32" style="max-width:560px">${window.TripLog.ui.kit.dashed('여행 날짜 정하기', 'trip-edit-current')}</div>`;
    const head = P.band('mint', `<div class="row g40 px32" style="padding-top:24px;padding-bottom:26px"><div class="no" style="width:${left}px"><div style="margin:0 0 18px">${D.days(view.view, ui.day, { cls: '' })}</div><div class="f16 w8 cut">${caption(view)}</div>${tray.hours(all, 50)}</div><div class="grow">${D.strip(right, view.stayMinutes, view.transitMinutes, view.arts, { h: 128, z: 82, tz: 116 })}${D.two(view.stayMinutes, view.transitMinutes, 27)}</div></div>`);
    if (!view.count) return `${head}${emptyPlan(w)}`;
    const missing = gap && canEdit() ? `<div class="mt16">${D.missing(b, view)}</div>` : '', kinds = `${H('활동별 시간', '', { f: 20 })}<div class="mt10">${D.kindRow(a, view)}</div>`;
    if (!view.day) return `${head}<div class="px32 pt24 pb32 row g40 top"><section class="no" style="width:${a}px">${H('일자별 시간', legend(19), { f: 20 })}<div class="mt4">${D.dayRows(a, view, { rh: 64 })}</div><div class="mt20">${kinds}</div></section><section class="grow">${places(b, view, 6, 20)}${missing}</section></div>`;
    const spots = glance().routes.points(view.view, view.day.index), bar = D.clockBar(w - 64, view.selected[0]);
    return `${head}${bar ? `<div class="px32 pt28 pb32">${bar}</div>` : '<div style="height:28px"></div>'}<div class="px32 pb32 row g40 top"><section class="no" style="width:${a}px">${kinds}${spots ? `<div class="mt28">${H('동선', more('일정', act('plan')), { f: 20 })}<div class="b bx hid rel mt12" style="width:${a}px;height:560px;border-radius:18px;${hard}"><div class="abs gl" data-hold data-key="report-map" data-report-map style="inset:0"></div></div></div>` : ''}</section><section class="grow">${places(b, view, 99, 20)}${missing}</section></div>`;
  }
  function afterPlan() {
    const slot = page.host.querySelector('[data-report-map]'); if (!slot) { glance().routes.release(page.host); return; }
    const view = F.describe(), day = view.days.find(row => row.date === ui.day); if (day) glance().routes.attach(slot, view, { only: day.index, hot: null, big: true });
  }

  /* ---- Looking back ---- */
  const rideName = ride => `${window.TripLog.features.glance.model.place({ place: ride.from })} → ${window.TripLog.features.glance.model.place({ place: ride.title })}`;
  function cardsOf(info) {
    const rows = [], rideArt = info.ride && { train: 'train', bus: 'bus', car: 'car', flight: 'airport', etc: 'airport', walk: 'street' }[info.ride.ways.slice().sort((a, b) => (Number(b?.duration) || 0) - (Number(a?.duration) || 0))[0]?.trans];
    if (info.longest) rows.push([info.longest.art, info.longest.tone, '최장 체류', window.TripLog.features.glance.model.place(info.longest), tray.hours(info.longest.minutes, 20), act('place', { id: info.longest.id })]);
    const ride = info.ride && [window.TripLog.shared.itineraryArt.catalog[rideArt] ? rideArt : 'transport', 'sky', '최장 이동', rideName(info.ride), tray.hours(info.ride.minutes, 20), act('place', { id: info.ride.id })];
    const most = info.most && [info.most.art, info.most.tone, '최다 방문', info.most.label, `${info.most.count}회`, act('tab', { value: 'itinerary' })];
    const early = info.early && [info.early.art, info.early.tone, '가장 이른 일정', window.TripLog.features.glance.model.place(info.early.item), window.TripLog.features.glance.model.short(info.early.item.time), act('place', { id: info.early.id })];
    const top = info.top && !hidden() && [{ 식비: 'restaurant', 교통: /항공|비행|flight/i.test(info.top.name) ? 'airport' : 'train', 관광: 'sightseeing', 쇼핑: 'shopping', 숙소: 'hotel' }[info.top.cat] || 'travel', info.top.kind.tone, '최대 지출', info.top.name, D.won(info.top.won), act('expense', { id: info.top.id })];
    // The three that suit the moment come first; the others fill a gap.
    return rows.concat((info.past ? [most, early, ride, top] : [ride, top, early, most]).filter(Boolean)).slice(0, 3);
  }
  function recapParts(w, wide) {
    const info = F.records(), T = Trip(), people = T.people(state), nights = T.nights(state), tone = K.tone(state), progress = info.now ? `DAY ${info.view.dates.indexOf(info.view.today) + 1} / ${info.view.dates.length}` : '';
    const who = people.length <= 5 && !info.past ? `<div class="row g6">${K.faces(people.length, wide ? 44 : 36, 6)}</div>` : `<span class="row g6 f${wide ? 18 : 15} w8">${ic('user', wide ? 27 : 22, 'white')}${people.length}명</span>`;
    const stats = info.past ? [['cal', 'yellow', '기간', null, K.nightsDays(nights, w < 330 ? 17 : 22, w < 330 ? 17 : 20)], ['pin', 'pink', '방문 장소', String(info.places)], ['walk', 'mint', '도보', info.walk]] : [['pin', 'pink', info.now ? '방문 장소' : '갈 곳', String(info.places)], ['ticket', 'mint', '예약', String(info.bookings)], hidden() ? ['cal', 'yellow', '기간', null, K.nightsDays(nights, 20, 18)] : ['coin', 'yellow', '지출', tray.man(info.spent)]];
    return { info, cover: { tone, city: T.coverCity(state), name: T.shortName(state), date: T.periodText(state), who, tag: progress, scene: T.scene(state) }, stats };
  }
  const statRow = (w, rows) => tray.slip(w, 92, rows.map(([icon, tone, label, value, html]) => `<div class="col ctr" style="height:100%;align-items:center;gap:5px"><span class="row g5 f14 w7 nw">${ic(icon, 21, tone)}<span>${label}</span></span>${html || (typeof value === 'number' ? tray.hours(value, w < 330 ? 19 : 23) : `<span class="disp num" style="font-size:${w < 330 ? 19 : 23}px;line-height:29px">${esc(value)}</span>`)}</div>`));
  const poster = o => B('포스터', { icon: 'photo', at: act('poster'), ...o }), copy = o => B('일정 복사', { icon: 'copy', at: act('copy'), ...o }), send = o => B(ui.busy ? '만드는 중' : '공유', { icon: 'share', at: act('share'), off: ui.busy, ...o });
  function recapPhone(w) {
    const { info, cover, stats } = recapParts(w, false), c = Math.min(w - (w < 360 ? 32 : 40), 560), px = (w - c) / 2, cards = cardsOf(info);
    const buttons = info.past ? `<div class="grow">${copy({ cls: 'w100', ifill: 'white' })}</div><div class="no" style="width:124px">${poster({ k: 'w', cls: 'w100', ifill: 'yellow' })}</div>` : `<div class="grow">${poster({ cls: 'w100', ifill: 'white' })}</div><div class="no" style="width:124px">${send({ k: 'w', cls: 'w100', ifill: 'sky' })}</div>`;
    return `${D.cover({ ...cover, w, h: info.past ? 392 : 372, a: w < 360 ? 210 : info.past ? 262 : 246, x: px })}<div class="rel" style="margin:-44px ${px}px 0;z-index:2">${statRow(c, stats)}</div>${cards.length ? `<section style="width:${c}px;margin:24px auto 0">${H('주요 기록')}<div class="col g12 mt10">${D.best(c, cards, w < 360 ? { p: 96, a: 82 } : {})}</div></section>` : ''}<div class="row g10 pt24" style="width:${c}px;margin:0 auto">${buttons}</div>`;
  }
  function recapDesk(w) {
    const { info, cover, stats } = recapParts(w, true), cards = cardsOf(info), col = Math.floor((w - 64 - 2 * 24) / 3);
    return `${D.cover({ ...cover, w, h: 560, a: info.past ? 440 : 424, f: 128, x: 32 })}<div class="rel px32" style="margin-top:-46px;z-index:2">${statRow(Math.min(720, w - 64), stats)}</div>${cards.length ? `<div class="px32 pt28 pb32">${H('주요 기록', '', { f: 20 })}<div class="mt12 row g24">${D.best(col, cards, { h: 112, p: 132, a: 116 })}</div></div>` : '<div style="height:32px"></div>'}`;
  }

  /* ---- The page ---- */
  const past = () => window.TripLog.features.home.tripLibrary.status(state) === 'past';
  function body({ w, desk: wide }) {
    const money = ui.tab === 'expenses', recap = ui.tab === 'recap', hide = money && hidden();
    const main = `<div role="tabpanel" aria-label="${TABS.find(row => row[1] === ui.tab)[0]}" data-key="report-${ui.tab}">${hide ? locked() : money ? wide ? costDesk(w) : costPhone(w) : recap ? wide ? recapDesk(w) : recapPhone(w) : wide ? planDesk(w) : planPhone(w)}</div>`;
    if (wide) { const buttons = recap ? past() ? `${poster({ k: 'w', h: 48, fs: 15, ifill: 'yellow' })}${copy({ h: 48, fs: 15, ifill: 'white' })}` : poster({ h: 48, fs: 15, ifill: 'white' }) : hide ? '' : B('PDF 저장', { icon: 'file', h: 48, fs: 15, ifill: 'white', at: act('pdf', { value: money ? 'expense' : 'full' }) }); return `<header class="row btw g16 px32 wrap" style="min-height:88px"><h1 class="m0 disp f32 lh38 nw" tabindex="-1" id="reportTitle">리포트</h1><div class="row g12">${tabs(true)}${buttons}</div></header>${main}`; }
    if (ui.from && recap) return `<header class="row g4 bx" style="min-height:60px;padding:8px 10px 0 6px">${S.ib('left', '뒤로', { at: act('back') })}<h1 class="m0 disp f24 lh30 grow cut" id="reportTitle" tabindex="-1">돌아보기</h1>${S.ib('share', '공유', { fill: 'sky', at: act('share'), off: ui.busy })}</header>${main}`;
    return `<h1 id="reportTitle" tabindex="-1" style="position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%)">리포트</h1><div class="px16 pb12">${tabs(false)}</div>${main}`;
  }
  function after() {
    if (ui.tab === 'itinerary') afterPlan(); else glance().routes.release(page.host);
    const line = page.host.querySelector('[data-scroll="bags"]'); if (line && line.dataset.seen !== line.dataset.near) { line.dataset.seen = line.dataset.near; line.scrollLeft = Math.max(0, Number(line.dataset.near) - line.clientWidth / 2); }
    if (active()) { if (ui.from && ui.tab === 'recap' && !matchMedia('(min-width: 1200px) and (min-height: 640px)').matches) document.body.dataset.recap = 'back'; else delete document.body.dataset.recap; }
  }
  const draw = () => { if (page && active()) { page.draw(); } };
  const top = () => window.scrollTo({ top: 0, behavior: 'auto' });
  async function share() {
    if (ui.busy) return; ui.busy = true; draw();
    const { sheets, image } = glance();
    try { const view = F.describe(), file = image.name(`${Trip().name(state)} 돌아보기`), result = await image.share([{ blob: await image.png(sheets.poster(view, 'city', glance().share.start('poster').show)), file: `${file}.png` }], file); if (result !== 'canceled') window.TripLog.ui.toast.show(result === 'shared' ? '공유 완료' : '그림 저장 완료'); }
    catch (error) { console.error('TripLOG picture failed', error); window.TripLog.ui.toast.show('만들지 못함. 다시 시도'); }
    finally { ui.busy = false; draw(); }
  }
  const acts = {
    tab: node => { setTab(node.dataset.value); }, scope: node => { ui.scope = node.dataset.value; draw(); if (!node.matches('[role=tab]')) { top(); page.host.querySelector('[role=tab][data-act=scope][aria-selected=true]')?.focus({ preventScroll: true }); } },
    kind: node => window.TripLog.features.expenses.ledger.only(node.dataset.value), settle: () => design().navigate('settlement'), budget: () => window.TripLog.features.expenses.ledger.open('budget'), expenses: () => window.TripLog.features.expenses.ledger.only(''),
    expense: node => window.TripLog.features.expenses.sheet.open({ id: node.dataset.id, from: node }), add: node => window.TripLog.features.expenses.sheet.open({ from: node }), scan: node => window.TripLog.features.expenses.receipt.open(node),
    day: node => { const row = !node.matches('[role=tab]'); setDay(node.dataset.value); if (row) { top(); page.host.querySelector('[role=tab][data-act=day][aria-selected=true]')?.focus({ preventScroll: true }); } }, sort: () => { const order = Object.keys(SORTS); ui.sort = order[(order.indexOf(sortOf()) + 1) % order.length]; draw(); }, all: () => { ui.all = !ui.all; draw(); },
    place: node => { const item = findItineraryItem(node.dataset.id); if (item) startItineraryEdit(item); }, way: node => { if (canEdit()) window.TripLog.features.itinerary.transitEditor.open(node.dataset.id, node.dataset.from, undefined, { returnFocus: node }); }, plan: () => design().navigate('itinerary', { date: ui.day }),
    missing: () => window.TripLog.features.reports.missing.open(ui.day, { onClose: draw }), pdf: node => window.TripLog.features.reports.pdf.open(node.dataset.value || 'expense', { from: node }),
    poster: () => glance().workspace.openShare('poster'), share, copy: () => window.TripLog.features.home.tripForm.create({ copyDays: true }), back: () => { const { from } = ui; ui.from = ''; design().navigate(from); },
  };
  function setTab(tab, { from = '' } = {}) { ui.tab = TABS.some(row => row[1] === tab) ? tab : 'expenses'; ui.from = from; address(); draw(); top(); }
  function setDay(day) { ui.day = day === 'all' || M.days(state).includes(day) ? day : 'all'; ui.all = false; draw(); }
  function address() { if (!active()) return; const url = new URL(location.href); url.searchParams.set('reportTab', ui.tab); if (url.href !== location.href) history.replaceState({ ...history.state, page: 'report' }, '', url); }
  function setup() { if (page) return; const host = document.createElement('div'); host.id = 'reportPageBody'; document.querySelector('#reportPage').replaceChildren(host); const wanted = new URL(location.href).searchParams.get('reportTab'); if (TABS.some(row => row[1] === wanted)) ui.tab = wanted; page = S.mount(host, { draw: body, acts, after }); }
  function render() {
    if (!page) { trip = state.id; owner = account(); setup(); }
    if (trip !== state.id || owner !== account()) { ui = { ...fresh(), tab: ui.tab, from: ui.from }; trip = state.id; owner = account(); }
    if (ui.day !== 'all' && !M.days(state).includes(ui.day)) ui.day = 'all';
    if (!active()) { delete document.body.dataset.recap; return; }
    address(); page.draw(); window.TripLog.features.reports.missing.draw();
  }
  function leave() { delete document.body.dataset.recap; ui.from = ''; if (page) glance().routes.release(page.host); }
  window.TripLog.register('features.reports.workspace', { render, setTab, setDay, leave, tab: () => ui.tab });
})();
