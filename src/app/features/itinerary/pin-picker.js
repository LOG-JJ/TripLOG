(() => {
  'use strict';
  const { C, B, ib, ic, act, esc, bd } = window.TripLog.ui.sketch;
  const { map: street, routeModel: R, routes, workspace } = window.TripLog.features.glance;
  const valid = p => R.valid(p) && !p.preview;
  const coordinates = p => `${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}`;
  const centerOf = map => {
    const { lat, lng } = map.getCenter().wrap();
    return { lat: +lat.toFixed(7), lon: +lng.toFixed(7) };
  };

  // Positions here are camera hints only. An estimate, a city centre or the
  // midpoint between two visits must never become a pin just by opening it.
  function context(row) {
    const day = routes.routesOf(workspace.describe()).days.find(d => d.day.date === row.date);
    const marks = day?.marks || [], index = marks.findIndex(mark => mark.id === row.id);
    const usable = mark => valid(mark.at) && !mark.at.rough;
    const nearby = index < 0 ? [] : [marks.slice(0, index).findLast(usable), marks.slice(index + 1).find(usable)].filter(Boolean);
    const direct = row.candidate && getBestRouteCoordinates(row.candidate, { requireSignature: false });
    const current = valid(direct) ? direct : row.candidate === row.initialCandidate ? marks[index]?.at : null;
    return { nearby, current: valid(current) ? current : null };
  }

  async function startCamera(current, nearby, host) {
    if (current) return { center: current, zoom: current.rough ? 15 : 17 };
    if (nearby.length) {
      const points = nearby.map(mark => mark.at);
      if (points.length === 2 && Math.abs(points[1].lon - points[0].lon) > 180) {
        points[1] = { ...points[1], lon: points[1].lon + (points[0].lon > 0 ? 360 : -360) };
      }
      return R.fit(points, { w: host.clientWidth, h: host.clientHeight, pad: 56, maxZoom: 15 });
    }
    const place = await window.TripLog.services.maps.placeFinder.around().catch(() => null);
    return valid(place?.near) ? { center: place.near, zoom: 12 } : { center: { lat: 20, lon: 0 }, zoom: 1 };
  }

  // Show street and building-level landmarks only on the editing map.
  function addLabels(map) {
    const text = {
      'text-field': ['coalesce', ['get', 'name:ko'], ['get', 'name'], ['get', 'name:latin']],
      'text-font': ['Noto Sans Bold'], 'text-padding': 7, 'text-size': 12,
    };
    const paint = { 'text-color': '#465772', 'text-halo-color': '#fff', 'text-halo-width': 1.6 };
    map.addLayer({ id: 'picker-poi', type: 'symbol', source: 'omt', 'source-layer': 'poi', minzoom: 14,
      filter: ['has', 'name'], layout: { ...text, 'text-max-width': 8, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] }, paint });
    map.addLayer({ id: 'picker-streets', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 14,
      layout: { ...text, 'symbol-placement': 'line', 'text-size': 11, 'symbol-spacing': 200 }, paint: { ...paint, 'text-color': '#657696' } });
  }

  const marker = `<svg class="tk-svg" width="44" height="56" viewBox="0 0 44 56" aria-hidden="true" style="display:block;overflow:visible">
    <ellipse cx="22" cy="54" rx="10" ry="3" fill="#17203a" opacity=".17"/>
    <circle cx="22" cy="53" r="4" fill="#17203a"/>
    <path d="M22 52C18 40 3 31 3 20a19 19 0 0 1 38 0c0 11-15 20-19 32Z" fill="#ff675b" stroke="#17203a" stroke-width="2.5"/>
    <circle cx="22" cy="20" r="7.5" fill="white" stroke="#17203a" stroke-width="1.7"/>
    <path d="M9 17q1-6 7-9" fill="none" stroke="#ffe5c7" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
  const credit = `<div class="abs bo0 rt0 px5 f11 nw lh18" style="background:#fffffff0;border-radius:6px 0 0 0">
    <a href="https://openfreemap.org/" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> <a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">© OpenMapTiles</a> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a></div>`;

  function create(row, draw) {
    const { current, nearby } = context(row);
    let first, camera, map, host, controller, resize, failed = false, selected = null, moving = false;
    let query = '', results = null, searchJob = null;
    const point = () => map && !moving && selected;
    function cancelSearch() {
      searchJob?.abort(); searchJob = null; results = null;
    }
    const paintNearby = () => {
      if (!map) return;
      for (const [i, mark] of nearby.entries()) {
        const node = host.querySelector(`[data-neighbor="${i}"]`);
        const { lat, lon } = mark.at, center = map.getCenter().lng;
        const { x, y } = map.project([lon + Math.round((center - lon) / 360) * 360, lat]);
        node.hidden = x < 15 || y < 15 || x > host.clientWidth - 15 || y > host.clientHeight - 33 ||
          (Math.abs(x - host.clientWidth / 2) < 32 && Math.abs(y - host.clientHeight / 2 + 20) < 48);
        node.style.transform = `translate(${x - 14}px,${y - 14}px)`;
      }
    };
    function choose(p, zoom) {
      if (!map || !valid(p)) return;
      cancelSearch(); map.stop();
      map.jumpTo({ center: [p.lon, p.lat], zoom: zoom ?? map.getZoom() });
      selected = centerOf(map); moving = false;
      draw();
    }
    function reset() {
      if (!map) return;
      cancelSearch(); query = '';
      map.stop(); map.jumpTo({ center: [first.center.lon, first.center.lat], zoom: first.zoom });
      selected = null; moving = false; draw();
    }
    function detach() {
      controller?.abort(); controller = null;
      resize?.disconnect(); resize = null;
      if (map) {
        camera = { center: centerOf(map), zoom: map.getZoom() };
        if (moving) selected = null;
        const old = map; map = null; old.remove();
      }
      host = null; moving = false; failed = false;
      cancelSearch();
    }
    async function mount(slot) {
      if (host === slot) return;
      detach(); host = slot;
      const job = controller = new AbortController();
      const canvas = document.createElement('div');
      canvas.style.cssText = 'position:absolute;inset:0';
      host.replaceChildren(canvas);
      try {
        const initial = first || await startCamera(current, nearby, slot);
        if (job.signal.aborted) return;
        first = initial;
        const live = await street.open(canvas, camera || first, {}, { signal: job.signal });
        if (job.signal.aborted) { live.remove(); return; }
        map = live;
        addLabels(live);
        live.getCanvas().setAttribute('aria-label', '핀 위치 지도. 방향키로 이동하고 Enter로 선택');
        nearby.forEach((mark, i) => {
          const badge = document.createElement('span');
          badge.dataset.neighbor = i;
          badge.style.cssText = `position:absolute;left:0;top:0;pointer-events:none;text-align:center;background:white;color:${C.ink};font-weight:800;font-size:14px;border:2px solid ${C.blue};border-radius:50%;width:28px;height:28px;line-height:24px;box-sizing:border-box`;
          badge.textContent = mark.no; badge.setAttribute('aria-label', `${mark.no}번 ${mark.name}`);
          slot.append(badge);
        });
        live.on('move', paintNearby);
        live.on('click', event => {
          const { lat, lng } = event.lngLat.wrap();
          choose({ lat, lon: lng });
        });
        live.on('dragstart', () => { moving = true; draw(); });
        live.on('moveend', event => {
          if (!map) return;
          if (moving || event.originalEvent?.key?.startsWith('Arrow')) {
            moving = false;
            selected = centerOf(live);
            cancelSearch(); draw();
          } else if (selected) {
            // Wheel and pinch zoom can change the centre without a drag.
            const next = centerOf(live);
            if (next.lat !== selected.lat || next.lon !== selected.lon) { selected = next; draw(); }
          }
        });
        live.getCanvas().addEventListener('keydown', event => {
          if (event.key === 'Enter') choose(centerOf(live));
        }, { signal: job.signal });
        resize = new ResizeObserver(() => { if (map === live) { live.resize(); paintNearby(); } });
        resize.observe(slot); paintNearby();
      } catch (_) {
        if (job.signal.aborted) return;
        if (map) { const old = map; map = null; old.remove(); }
        failed = true;
      }
      draw();
    }

    function type(value) {
      query = value; cancelSearch(); draw();
    }
    async function search() {
      if (!query.trim()) return;
      searchJob?.abort();
      const job = searchJob = new AbortController();
      results = null; selected = null; draw();
      const hits = await window.TripLog.features.itinerary.placeSearch.lookUpPlaces(query.trim(), job);
      if (job !== searchJob) return;
      searchJob = null;
      results = hits.filter(valid).slice(0, 4); draw();
    }
    function result(index) {
      const hit = results?.[index];
      if (!hit || !map) return;
      query = hit.place; choose(hit, 17);
    }
    function action(key, target) {
      if (key === 'search') { target.closest('dialog')?.querySelector('#pinSearch')?.blur(); search(); }
      if (key === 'result') result(Number(target.dataset.n));
      if (key === 'wipe') { const input = target.closest('dialog')?.querySelector('#pinSearch'); type(''); input?.focus(); }
      if (key === 'reset') reset();
      if (key === 'zoom') map?.zoomTo(map.getZoom() + Number(target.dataset.delta), { duration: 180 });
      if (key === 'retry') { detach(); draw(); }
    }
    function view({ w, pad }) {
      const small = w - 2 * pad < 330;
      const hitList = results?.map((hit, i) => `<button type="button" class="btn row w100 g8 p10 mt6 r12 bl bg-white" ${act('pick-result', { n: i })} ${map ? '' : 'disabled'}>
        ${ic('pin', 18, 'sky')}<span class="grow"><span class="cut f15 w8 lh20" style="display:block">${esc(hit.place)}</span><span class="cut f13 w6 c-sub lh18" style="display:block">${esc(hit.location)}</span></span>${ic('right', 17)}</button>`).join('');
      const searchBox = `<div class="row bg-white b r14 pl12 pr4 mt12 H48">
        <input id="pinSearch" class="sk-input grow f16 w6" data-in="pin-query" data-enter="pick-search" placeholder="장소명 또는 주소 검색" value="${esc(query)}" aria-label="장소명 또는 주소 검색" enterkeyhint="search" autocomplete="off" maxlength="200">
        ${query ? ib('x', '지우기', { at: act('pick-wipe'), i: 16, s: 38 }) : ''}
        ${ib('search', '검색', { at: act('pick-search'), s: 40, fill: 'yellow', off: !query.trim() })}</div>
        <div role="status" aria-live="polite">${searchJob || results?.length === 0 ? `<div class="row p10 mt8 bg-skyL r12 f14 w6">${searchJob ? '장소 찾는 중' : '검색 결과 없음'}</div>` : hitList || ''}</div>`;
      const loading = failed ? `<div class="col g12 tc"><span class="f15 w7 c-red">지도를 불러오지 못했어요</span>${B('다시 시도', { k: 'w', icon: 'refresh', h: 44, at: act('pick-retry') })}</div>` : '지도 불러오는 중';
      const center = point() ? marker : ic('target', 38, 'white');
      const controls = `<div class="abs" style="left:50%;top:50%;transform:translate(-50%,${point() ? '-53px' : '-50%'});pointer-events:none;filter:drop-shadow(0 2px 2px #17203a33)">${center}</div>
        <div class="abs col b bg-white r12 hid" style="right:10px;bottom:27px;box-shadow:0 2px 0 ${C.ink}">
        ${ib('plus', '확대', { s: 40, at: act('pick-zoom', { delta: 1 }) })}${ib('minus', '축소', { s: 40, st: 'border-top:' + bd, at: act('pick-zoom', { delta: -1 }) })}</div>
        <button type="button" class="btn abs bg-white b r12 f13 g4 px10 w7" style="bottom:27px;left:10px;height:40px;box-shadow:0 2px 0 ${C.ink}" ${act('pick-reset')}>${ic('refresh', 16)}처음 위치</button>${credit}`;
      const box = `<div class="rel hid r16 bl mt12 bg-wash" data-key="picker" style="height:clamp(220px,calc(100dvh - ${results?.length ? 564 : 436}px),474px)">
        <div data-picker-map data-hold data-key="street" class="abs" style="inset:0"></div>
        ${map ? controls : `<div class="abs row ctr f14 w7 c-sub bg-wash" style="inset:0" role="status">${loading}</div>`}</div>`;
      const status = point() ? `<span class="row no g4 px8 py6 r10 bg-mintL c-green w8">${ic('check', 16, '', C.green)}위치 선택됨</span>
        <span class="num w6 nw">${coordinates(selected)}</span>`
        : `<span class="row g6 c-blue w7 lh20 bg-skyL px10 py6 r10 keep">${current?.rough ? '추정 위치 · ' : ''}지도를 움직이거나 원하는 곳을 눌러 주세요.</span>`;
      return `${searchBox}${box}<div class="row btw g6 mt10 f${small ? 12 : 14} mh34" role="status" data-pin-selection>${map ? status : ''}</div>`;
    }
    return { view, mount, detach, type, action, point: () => valid(point()) ? selected : null };
  }
  window.TripLog.register('features.itinerary.pinPicker', { create });
})();
