(() => {
  'use strict';
  // Places to visit some day of the trip, and bringing them in from a post, a
  // picture of one, or map links.
  const S = window.TripLog.ui.sketch, P = window.TripLog.features.itinerary.parts, G = window.TripLog.features.glance.model, T = window.TripLog.shared.placeText;
  const { C, ic, esc, act, B, ib, big, bd, hard } = S, toast = options => window.TripLog.ui.toast.show(options);
  const wideQuery = matchMedia('(min-width: 1180px)');
  let list = null, bring = null, planner = null, ui = {}, take = null, plan = null, job = 0;
  const canEdit = () => canWriteItinerary();
  const reset = () => { ui = { trip: state.id, query: '', kind: '' }; take = blank(); };
  const blank = (tab = 'link') => ({ tab, link: '', text: '', name: '', rows: [], busy: '', error: '' });
  const KINDS = [['cafe', '카페', 'cup', 'orange'], ['sightseeing', '명소', 'camera', 'mint'], ['food', '맛집', 'fork', 'orange'], ['shopping', '쇼핑', 'shop', 'pink'], ['lodging', '숙소', 'bed', 'lilac'], ['transport', '이동', 'train', 'sky'], ['etc', '기타', 'dots', 'gray']];
  const kindOf = item => G.look(item, state).art === 'cafe' ? 'cafe' : KINDS.some(([id]) => id === item.theme) ? item.theme : 'etc';
  const dayOf = date => P.describe().days.find(day => day.date === date);

  /* ---- Kept places ---- */
  const banner = w => `<button type="button" class="btn rel hid b bg-sky" ${act('import')} style="width:${w}px;height:84px;border-radius:18px;${hard};justify-content:flex-start;padding:0 16px"><span><span class="f17 w8 lh24" style="display:block">링크로 가져오기</span><span class="row g6 mt6">${[['link', 'yellow'], ['photo', 'pink'], ['edit', 'mint']].map(([icon, fill]) => `<span class="row ctr bg-white b" style="width:28px;height:28px;border-radius:9px">${ic(icon, 18, fill)}</span>`).join('')}</span></span><span class="abs" style="right:12px;top:4px">${S.img('./src/assets/glance/add-wish.webp', 76, 76)}</span></button>`;
  const search = () => `<label class="row g8 px14 bg-white b grow" style="height:50px;border-radius:15px">${ic('search', 21)}<input class="sk-input grow f16" type="search" data-in="query" data-enter="look" value="${esc(ui.query)}" placeholder="장소 이름" aria-label="장소 이름" maxlength="80" autocomplete="off"></label>`;
  const filters = items => { const has = KINDS.map(row => [...row, items.filter(item => kindOf(item) === row[0]).length]).filter(row => row[4]); return items.length ? `<div class="row g8" data-scroll="filters" role="group" aria-label="종류" style="overflow:auto hidden;margin:0 -2px;padding:0 2px">${[['', '전체', 'heart', 'white', items.length], ...has.sort((a, b) => b[4] - a[4])].map(([id, label, icon, fill, n]) => { const on = ui.kind === id; return `<button type="button" class="btn g6 no ${on ? 'bg-yellow b' : 'bg-wash'}" aria-pressed="${on}" aria-label="${label} ${n}곳" ${act('kind', { value: id })} style="height:42px;border-radius:21px;padding:0 14px 0 11px">${ic(icon, 21, fill)}${big(String(n), 17)}</button>`; }).join('')}</div>` : ''; };
  const placedCard = (w, item, small) => { const day = dayOf(item.date), look = G.look(item, state); return P.card(w, { name: G.place(item), art: look.art, tone: look.tone, h: 62, at: act('placed', { id: item.id }), r: day ? `<span class="no row g6" style="padding-right:12px">${P.seal(day, 28, 14)}${small ? '' : big(P.shortDate(day), 17)}</span>` : '' }); };
  function page({ w, desk, pad, full }) {
    const split = full, side = split ? 400 : 0, room = w - side - (split ? 64 : pad * 2), items = P.wishes(), text = T.same(ui.query), shown = items.filter(item => (!ui.kind || kindOf(item) === ui.kind) && (!text || T.same(`${item.place}${item.location}`).includes(text)));
    // Dates may have moved; plans outside them wait here too.
    const dates = getTripDays().map(day => day.date), outside = (state.itineraryItems || []).filter(item => item.date && !dates.includes(item.date) && !item.reservationStayDate), placed = (state.itineraryItems || []).filter(item => item.date && dates.includes(item.date) && P.people().some(person => item[person.key] === true));
    const cols = split || desk ? Math.max(2, Math.floor((room + 20) / 252)) : 2, gap = desk ? 20 : 12, cw = Math.floor((room - gap * (cols - 1)) / cols), cell = desk ? 232 : cw;
    const empty = items.length ? `<div class="col ctr" style="align-items:center;padding:22px 0">${S.picture('travel', 130)}<p class="m0 mt8 f16 c-sub">찾는 곳 없음</p>${ui.query && canEdit() ? `<div class="mt12">${B(`‘${ui.query.slice(0, 14)}’ 찾기`, { icon: 'search', h: 46, fs: 15, at: act('look') })}</div>` : ''}</div>` : `<div class="col ctr" style="align-items:center;padding:26px 0 8px">${S.picture('travel', 170)}<p class="m0 mt8 f17 w8">담아 둔 곳 없음</p></div>`;
    const grid = shown.length ? `<div style="display:grid;grid-template-columns:repeat(${cols},${cell}px);justify-content:${desk ? 'space-between' : 'start'};gap:${desk ? '20px 0' : '14px 12px'}">${shown.map(item => P.wish(cell, item, desk ? { p: 172, z: 176, big: true, edit: canEdit() } : { edit: canEdit() })).join('')}</div>` : empty;
    const block = (name, rows) => rows.length ? `<section style="padding-top:${desk ? 28 : 24}px"><h2 class="m0 row g8 f18 w8 lh26">${name}${S.count(rows.length)}</h2><div class="mt12" style="${desk ? `display:grid;grid-template-columns:repeat(${cols},${cell}px);justify-content:space-between;gap:12px 0` : 'display:flex;flex-direction:column;gap:10px'}">${rows.map(item => placedCard(desk ? cell : room, item, desk)).join('')}</div></section>` : '';
    const main = `<section style="${split ? 'flex:1 1 0;min-width:0;padding:24px 32px 32px' : `padding:4px ${pad}px 28px`}">${split ? '' : `<div class="row g10">${search()}${canEdit() ? ib('plus', '장소 담기', { cls: 'bg-yellow b', s: 50, st: `border-radius:15px;box-shadow:0 2.5px 0 ${C.ink}`, at: act('new') }) : ''}</div>${canEdit() ? `<div class="mt12">${banner(room)}</div>` : ''}`}<div style="margin-top:${split ? 0 : 18}px">${filters(items)}</div><div style="margin-top:${desk ? 18 : 16}px">${grid}</div>${block('기간 밖 일정', outside)}${block('일정에 넣은 곳', placed)}</section>`;
    return split ? `<div class="row str" style="border-top:${bd};margin-bottom:-32px;min-height:calc(100dvh - 88px)">${main}${canEdit() ? `<aside class="no" style="width:${side}px;border-left:${bd};background:#CDEBFB;padding:24px 22px 28px"><h2 class="m0 f20 w8 lh28 mb12">링크로 가져오기</h2><div class="bg-white b" style="border-radius:18px;padding:12px;${hard}">${source()}</div>${found(353, true)}</aside>` : ''}</div>` : main;
  }

  /* ---- Bringing places in ---- */
  const identity = row => {
    const name = T.same(row.name || row.place || '');
    if (Number.isFinite(row.lat) && Number.isFinite(row.lon)) return [name, row.lat.toFixed(5), row.lon.toFixed(5)].join('|');
    return name || row.url;
  };
  const have = () => {
    const known = new Map();
    for (const item of state.itineraryItems || []) if (item.place && !item.reservationStayDate) {
      known.set(T.same(item.place), item);
      known.set(identity(item), item);
    }
    return known;
  };
  function source() {
    const body = take.tab === 'link' ? `<label class="row g8 pl14 pr4 bg-white b mt12" style="height:52px;border-radius:15px">${ic('link', 21, 'yellow')}<input class="sk-input grow f15 w6" type="url" inputmode="url" data-in="link" data-enter="read" value="${esc(take.link)}" placeholder="지도 링크" aria-label="지도 링크" maxlength="4000" autocomplete="off">${take.link ? ib('x', '링크 지우기', { i: 18, at: act('wipe') }) : `<button type="button" class="btn f14 w7 px10" style="height:44px" ${act('paste')}>붙여넣기</button>`}</label>`
      : take.tab === 'shot' ? `<label class="btn rel g8 mt12 w100" style="height:52px;border-radius:15px;border:2px dashed ${C.edge};cursor:pointer">${ic('photo', 22, 'pink')}<span class="f15 w7 cut">${esc(take.name || '캡처 고르기')}</span><input type="file" accept="image/*" data-in="shot" aria-label="캡처 고르기" style="position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer"></label>`
      : `<label class="row bg-white b mt12 px14" style="border-radius:15px;padding-top:13px;padding-bottom:11px"><textarea class="sk-input sk-grow f15 w6" rows="4" data-in="text" placeholder="글이나 목록 붙여넣기" aria-label="글" maxlength="20000">${esc(take.text)}</textarea></label>`;
    return `${S.seg([['링크', act('tab', { value: 'link' }), 'link', 'yellow'], ['캡처', act('tab', { value: 'shot' }), 'photo', 'pink'], ['글', act('tab', { value: 'text' }), 'edit', 'mint']], ['link', 'shot', 'text'].indexOf(take.tab), { h: 44, label: '가져올 곳' })}${body}${take.error ? `<p class="m0 mt8 f14 w7 c-red" role="alert">${esc(take.error)}</p>` : ''}`;
  }
  // The post itself, on a taped note, with the names that were found marked.
  function post() {
    if (take.tab === 'link' || !take.text.trim()) return '';
    const lines = take.text.trim().split(/\r?\n/).filter(row => row.trim()), title = lines.length > 1 && lines[0].length < 40 ? lines.shift() : '', body = lines.join('\n').slice(0, 1200), marks = [];
    for (const row of take.rows) { if (!row.name) continue; const at = body.indexOf(row.name); if (at >= 0 && !marks.some(mark => at < mark[1] && at + row.name.length > mark[0])) marks.push([at, at + row.name.length]); }
    let at = 0, html = ''; for (const [from, to] of marks.sort((a, b) => a[0] - b[0])) { html += `${esc(body.slice(at, from))}<mark style="background:${C.yellow};border-radius:4px;padding:1px 3px;font-weight:700;color:inherit">${esc(body.slice(from, to))}</mark>`; at = to; }
    return `<div class="rel bg-white b" style="border-radius:8px;${hard};padding:20px 16px 16px"><span class="abs bg-pink" style="left:50%;top:-11px;width:84px;height:22px;margin-left:-42px;opacity:.92;transform:rotate(-2deg);border:${bd}"></span>${title ? `<div class="f17 w8 keep">${esc(title)}</div>` : ''}<div class="f15 ${title ? 'mt8' : ''} keep" style="line-height:29px;white-space:pre-line;max-height:232px;overflow:auto;overflow-wrap:anywhere">${html}${esc(body.slice(at))}</div></div>`;
  }
  function found(w, side) {
    const known = have(), fresh = take.rows.filter(row => !known.has(identity(row))), old = take.rows.filter(row => known.has(identity(row))), chosen = fresh.filter(row => row.on !== false), head = (label, n) => `<h2 class="m0 row g8 f18 w8 lh26 mb10">${label}${S.count(n)}</h2>`, note = post(), pages = take.pages || 0;
    const lists = `${take.busy ? `<p class="m0 row g8 f15 w7" role="status">${ic('search', 20, 'yellow')}${esc(take.busy)}</p>` : ''}${fresh.length ? `${head('찾은 곳', fresh.length)}<div class="col g10">${fresh.map(row => { const look = G.look({ place: row.name, theme: T.theme(row.name) }, state), on = row.on !== false; return P.card(w, { name: row.name || '지도에서 고른 위치', art: look.art, tone: look.tone, h: 68, on, at: `${act('pick', { n: take.rows.indexOf(row) })} role="checkbox" aria-checked="${on}"`, time: row.area || row.busy ? `<span class="row g4 f14 c-sub">${ic('pin', 16, 'pink')}<span class="cut">${esc(row.area || '찾는 중')}</span></span>` : '', r: `<span class="no row" style="padding-right:12px;pointer-events:none">${S.ck(on, 30)}</span>` }); }).join('')}</div>` : ''}${old.length ? `<div style="margin-top:${fresh.length ? 22 : 0}px">${head('이미 있는 곳', old.length)}<div class="col g10">${old.map(row => { const item = known.get(identity(row)), look = G.look(item, state), day = item.date && dayOf(item.date); return P.card(w, { name: G.place(item), art: look.art, tone: look.tone, h: 56, done: true, r: `<span class="no row g6" style="padding-right:13px">${day ? `${P.seal(day, 28, 14)}${big(P.shortDate(day), 17)}` : ic('heart', 25, 'pink')}</span>` }); }).join('')}</div></div>` : ''}${fresh.length ? `<div class="mt22">${B(chosen.length ? `${chosen.length}곳 담기` : '담을 곳 선택', { icon: 'heart', ifill: 'pink', cls: 'w100', at: act('take'), off: !chosen.length || take.saving })}</div>` : ''}`;
    const none = !take.busy && !take.rows.length && (take.text.trim() || pages) ? `<div class="row g12">${S.picture('travel', 84)}<div class="grow"><div class="f16 w8">찾은 곳 없음</div><div class="f14 c-sub">${pages ? '웹 글은 내용을 복사해 글 탭에' : '장소 이름을 한 줄에 하나씩'}</div>${pages ? `<div class="mt8">${B('글 붙여넣기', { k: 'w', h: 44, fs: 14, icon: 'edit', ifill: 'mint', at: act('tab', { value: 'text' }) })}</div>` : ''}</div></div>` : '';
    return side ? `${note ? `<div class="mt28">${note}</div>` : ''}<div class="mt24">${lists}${none}</div>` : `${note ? `<section class="mt18" style="background:#CDEBFB;border-top:${bd};border-bottom:${bd};padding:28px 16px 24px">${note}</section>` : ''}<section class="px16 pt20">${lists}${none}</section>`;
  }
  const Finder = () => window.TripLog.services.maps.placeFinder;
  // Names first, then where they are, one lookup at a time.
  async function read() {
    const run = ++job, trip = state.id, text = take.tab === 'link' ? take.link : take.text, before = new Map(take.rows.map(row => [row.url || identity(row), row]));
    take.pages = T.links(text).filter(row => row.kind === 'page' || !row.name && !Number.isFinite(row.lat) && !Finder().isShort(row.url)).length;
    take.rows = (take.tab === 'link' ? T.links(text).filter(row => row.kind === 'map' && (row.name || Number.isFinite(row.lat) || Finder().isShort(row.url))) : T.find(text)).map(({ kind, ...row }) => before.get(row.url || identity(row)) || { ...row, on: true });
    draw();
    const known = have();
    const links = take.rows.filter(row => !row.name && !Number.isFinite(row.lat) && Finder().isShort(row.url));
    await Finder().resolveLinks(links.map(row => ({ row, link: row.url })), { onLink({ row }, at) {
      if (run !== job || state.id !== trip) return;
      if (at && (at.name || Number.isFinite(at.lat))) Object.assign(row, { name: at.name, ...(Number.isFinite(at.lat) ? { lat: at.lat, lon: at.lon } : {}) });
      else { take.rows.splice(take.rows.indexOf(row), 1); take.pages++; }
      draw();
    } });
    if (run !== job || state.id !== trip) return;
    for (const row of take.rows) {
      if (row.asked || Number.isFinite(row.lat) || !row.name || known.has(identity(row))) continue;
      row.busy = true; if (run === job) draw();
      const results = await window.TripLog.features.itinerary.placeSearch.lookUpPlaces(row.name, new AbortController()), [place] = results;
      row.busy = false; row.asked = true; if (place && !place.rough && place.source !== 'knowledge-search' && (place.source === 'coordinate-text' || T.same(place.place) === T.same(row.name) && results.length === 1)) { row.place = place; row.area = P.area({ place: row.name, location: place.location }); }
      if (run !== job || state.id !== trip) return; draw();
    }
  }
  let typing = 0;
  const later = () => { clearTimeout(typing); typing = setTimeout(read, 500); };
  async function readShot(file) {
    if (!file) return; const run = ++job, trip = state.id, ocr = window.TripLog.features.expenses.receiptOcr;
    take.name = file.name; take.text = ''; take.rows = []; take.error = ''; take.busy = '글자 읽는 중'; draw();
    try {
      const { canvas } = await ocr.prepareImage(file), result = await ocr.recognize(canvas, 'kor+eng');
      if (run !== job || state.id !== trip) return;
      take.text = typeof result === 'string' ? result : result?.text || (result?.lines || []).map(row => row.text || row).join('\n'); take.busy = ''; await read();
    } catch (error) { if (run !== job) return; take.busy = ''; take.error = error?.name === 'AbortError' ? '' : '캡처를 읽지 못함'; draw(); }
  }
  async function save() {
    if (!canEdit() || take.saving) return;
    const known = have(), rows = take.rows.filter(row => row.on !== false && !known.has(identity(row))); if (!rows.length) return;
    const now = Date.now(), items = rows.map((row, i) => {
      const at = row.place || {}, lat = Number.isFinite(row.lat) ? row.lat : at.lat, lon = Number.isFinite(row.lon) ? row.lon : at.lon, name = row.name || '지도에서 고른 위치', location = at.location || (Number.isFinite(lat) && !row.name ? `위도 ${lat}, 경도 ${lon}` : name);
      const item = { id: createId(), date: '', time: '', endTime: '', place: name, location, mapQuery: row.url || at.mapQuery || '', memo: '', theme: T.theme(name), trans: 'none', transits: [{ trans: 'none', duration: 0, cost: 0, memo: '' }], duration: 0, cost: 0, syncExpense: true, expenseId: null, voucherName: '', voucherCode: '', voucherFile: null, voucherFileName: null, coordinateSource: '', coordinateSignature: '', coordinatePrecision: '', coordinateAddress: '', googlePlaceId: at.placeId || '', createdAt: now + i };
      if (isValidLatLng(parseFloat(lat), parseFloat(lon))) Object.assign(item, { lat, lon, coordinateSource: Number.isFinite(row.lat) ? 'coordinate-text' : at.source || '', coordinatePrecision: Number.isFinite(row.lat) ? 'exact' : at.precision || '', coordinateAddress: location, coordinateSignature: buildItemCoordinateSignature(item) });
      return item;
    });
    take.saving = true; draw(); let saved = false;
    try { saved = await window.TripLog.persistence.changes.save({ itineraryItems: [...state.itineraryItems, ...items] }, { title: `${items.length}곳 담음`, icon: 'heart', tone: 'pink' }); } finally { take.saving = false; }
    if (!saved) { draw(); return; }
    take = blank(take.tab); if (bring?.isOpen()) { bring.close(); if (!list?.isOpen()) open(); } draw();
  }
  const takeActs = {
    tab: target => { take = { ...blank(target.dataset.value), link: target.dataset.value === 'link' ? take.link : '' }; job++; draw(); },
    wipe: () => { take = blank(take.tab); job++; draw(); }, read, pick: target => { const row = take.rows[Number(target.dataset.n)]; row.on = row.on === false; draw(); }, take: save,
    paste: async () => { try { take.link = (await navigator.clipboard.readText()).trim(); await read(); } catch (_) { toast({ title: '붙여넣기 권한 없음', note: '칸을 길게 눌러 붙여넣기', icon: 'alert', tone: 'yellow' }); } },
  };
  const takeInputs = { link: target => { const had = Boolean(take.link); take.link = target.value; if (had !== Boolean(take.link)) draw(); later(); }, text: target => { take.text = target.value; later(); }, shot: target => { const file = target.files?.[0]; target.value = ''; readShot(file); } };

  /* ---- A day for a kept place ---- */
  function openPlan(id, from) {
    const item = findItineraryItem(id); if (!item) return; const dates = getTripDays().map(day => day.date);
    plan = { id, date: dates.includes(state.selectedItineraryDate) ? state.selectedItineraryDate : dates[0] || '' };
    planner ||= S.screen({ id: 'itineraryWishPlan', width: 440, title: '일정에 넣기', draw: ({ w }) => {
      const row = findItineraryItem(plan?.id); if (!row) return ''; const view = P.describe(), look = G.look(row, state), day = view.days.find(entry => entry.date === plan.date);
      return `${P.card(w, { name: G.place(row), art: look.art, tone: look.tone, h: 72, time: P.area(row) ? `<span class="row g4 f14 c-sub">${ic('pin', 16, 'pink')}<span class="cut">${esc(P.area(row))}</span></span>` : '' })}<div class="mt12" style="margin-left:-6px;margin-right:-6px">${view.days.length ? P.days(view, plan.date, w + 12, { pad: 6, role: 'radio', at: null, label: '날짜' }) : '<p class="m0 f15 c-sub">여행 날짜 미정</p>'}</div>${day?.items.length ? `<div class="row g6 wrap mb12">${day.items.filter(entry => !entry.reservationStayDate).slice(0, 6).map(entry => { const own = G.look(entry, state); return P.pill(own.icon, own.tone, `${G.short(entry.time) ? `${G.short(entry.time)} ` : ''}${G.place(entry)}`); }).join('')}</div>` : ''}<div class="row g10 mt8"><div class="no" style="width:132px">${B('시간 정하기', { icon: 'clock', k: 'w', cls: 'w100', fs: 15, ifill: 'yellow', at: act('timed') })}</div><div class="grow">${B('넣기', { cls: 'w100', at: act('put'), off: !plan.date })}</div></div>`;
    }, onClose: () => { plan = null; }, acts: {
      day: target => { plan.date = target.dataset.date; planner.draw(); },
      timed: () => { const { id: at, date } = plan, row = findItineraryItem(at); planner.close(); if (row) window.TripLog.features.itinerary.editor.open({ ...draftOfItem(row), date, touched: true }); },
      put: async () => { const { id: at, date } = plan, row = findItineraryItem(at), day = dayOf(date); if (!row) return; const saved = await window.TripLog.persistence.changes.save({ itineraryItems: state.itineraryItems.map(entry => entry.id === at ? { ...entry, date } : entry) }, { title: G.place(row), note: day ? `${P.shortDate(day)} ${day.weekday}에 넣음` : '일정에 넣음', icon: 'cal' }); if (saved) planner.close(); },
    } });
    planner.open({ returnFocus: from });
  }
  async function like(id) {
    const item = findItineraryItem(id), mine = P.people().find(person => person.me); if (!item || !mine || !canEdit()) return;
    const on = item[mine.key] === true; await window.TripLog.persistence.changes.save({ itineraryItems: state.itineraryItems.map(row => { if (row.id !== id) return row; const next = { ...row, [mine.key]: true }; if (on) next[mine.key] = false; return next; }) }, null);
  }
  function setup() {
    if (list) return;
    list = S.screen({ id: 'itineraryIdeas', kind: 'page', full: true, width: () => wideQuery.matches ? Math.min(1280, innerWidth - 48) : 860, title: '가고 싶은 곳', right: ({ page: phone, full }) => phone ? ib('map', '지도로 보기', { fill: 'mint', at: act('map') }) : `${full ? `<div class="row" style="width:250px">${search()}</div>` : ''}${B('일정', { icon: 'cal', k: 'w', h: 50, fs: 15, ifill: 'yellow', at: act('close') })}${full && canEdit() ? B('장소 담기', { icon: 'plus', h: 50, fs: 15, at: act('new') }) : ''}`,
      draw: page, onClose: () => { job++; clearTimeout(typing); }, inputs: { ...takeInputs, query: target => { ui.query = target.value; list.draw(); } },
      acts: { ...takeActs, import: () => openImport(), kind: target => { ui.kind = ui.kind === target.dataset.value ? '' : target.dataset.value; list.draw(); }, new: () => window.TripLog.features.itinerary.editor.show({ wish: true, date: 'none' }), look: () => { if (ui.query.trim() && canEdit()) window.TripLog.features.itinerary.editor.show({ wish: true, date: 'none', query: ui.query.trim() }); },
        like: target => like(target.dataset.id), 'wish-edit': target => { if (canEdit()) startItineraryEdit(findItineraryItem(target.dataset.id)); }, 'wish-plan': target => openPlan(target.dataset.id, target), placed: target => { const item = findItineraryItem(target.dataset.id); if (item && canEdit()) startItineraryEdit(item); },
        map: () => { list.close(); window.TripLog.features.itinerary.dayView.openMap('', { wish: true }); } } });
    bring = S.screen({ id: 'itineraryImport', kind: 'page', width: 560, title: '링크로 가져오기', draw: ({ w, page: phone, pad }) => `<section style="padding:4px ${pad}px 0">${source()}</section><div style="${phone ? '' : 'margin:0 -16px'}">${found(phone ? w - 32 : w, false)}</div>`, onClose: () => { job++; clearTimeout(typing); }, acts: takeActs, inputs: takeInputs });
    wideQuery.addEventListener('change', draw);
  }
  function draw() { if (list?.isOpen()) list.draw(); if (bring?.isOpen()) bring.draw(); if (planner?.isOpen()) planner.draw(); }
  function open() { setup(); if (ui.trip !== state.id) reset(); list.open(); }
  function openImport() { setup(); if (ui.trip !== state.id) reset(); if (list.isOpen() && list.dialog.classList.contains('is-full')) return; bring.open(); }
  function close() { planner?.close(); bring?.close(); list?.close(); if (ui.trip !== state.id) reset(); }
  window.TripLog.register('features.itinerary.ideas', { open, openImport, openPlan, close, draw });
})();
