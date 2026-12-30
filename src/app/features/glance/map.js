(() => {
  'use strict';
  // The street map under a route. It is loaded only when a route is opened and
  // everything still works when it never arrives: the caller draws first.
  const MAP = window.TripLog.data.mapStyle, base = new URL('.', document.currentScript?.src || location.href);
  const file = name => { const url = new URL(`../../../../vendor/maplibre-gl-5.24.2/${name}`, base), build = document.querySelector('meta[name="triplog-build"]')?.content; if (build) url.searchParams.set('v', build); return url.href; };
  const LINE = { 'line-cap': 'round', 'line-join': 'round' }, WAIT = 20000;
  let library = null;
  function load() {
    if (window.maplibregl) return Promise.resolve(window.maplibregl);
    library ||= new Promise((resolve, reject) => {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = file('maplibre-gl.css'); document.head.append(css);
      const script = document.createElement('script'); script.src = file('maplibre-gl.js');
      script.onload = () => window.maplibregl ? resolve(window.maplibregl) : reject(new Error('Map library is missing'));
      script.onerror = () => { css.remove(); script.remove(); reject(new Error('Map library did not load')); };
      document.head.append(script);
    }).catch(error => { library = null; throw error; });
    return library;
  }
  const blank = { type: 'FeatureCollection', features: [] };
  function style({ width = 4.5, land = '', hide = [], lines = blank } = {}) {
    const next = JSON.parse(JSON.stringify(MAP.style)), dotted = { 'line-dasharray': [.1, 1.9] }, layer = (id, rest, paint) => ({ id, type: 'line', source: 'trip', layout: LINE, filter: ['==', ['get', 'next'], rest], paint: { ...paint, 'line-offset': ['*', ['coalesce', ['get', 'shift'], 0], width * .5] } });
    next.layers = next.layers.filter(row => !hide.includes(row.id));
    if (land) next.layers[0].paint['background-color'] = land;
    next.sources.trip = { type: 'geojson', data: lines, tolerance: 0, buffer: 512 };
    const at = next.layers.findIndex(row => row.id === 'ward');
    next.layers.splice(at < 0 ? next.layers.length : at, 0, layer('trip-case', 0, { 'line-color': '#fff', 'line-width': width + 3.5 }), layer('trip-line', 0, { 'line-color': ['get', 'color'], 'line-width': width }),
      layer('trip-next-case', 1, { 'line-color': '#fff', 'line-width': width + 3.5 }), layer('trip-next', 1, { 'line-color': ['get', 'color'], 'line-width': width, ...dotted }));
    return next;
  }
  // Only map data may be asked for, and only from the one map service.
  const request = url => ({ url: url.startsWith(MAP.source) || url.startsWith('blob:') || url.startsWith('data:') ? url : 'data:,', credentials: 'same-origin', referrerPolicy: 'no-referrer' });
  const options = (container, camera, look) => ({ container, style: style(look), center: [camera.center.lon, camera.center.lat], zoom: camera.zoom, attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, maxPitch: 0, renderWorldCopies: true, transformRequest: request, localIdeographFontFamily: "'TripLOG Collaboration', Pretendard, sans-serif" });

  // A live map in `container`. Resolves once it has really been drawn.
  async function open(container, camera, look, { touch = false, signal } = {}) {
    if (navigator.onLine === false) throw new Error('offline');
    const lib = await load();
    signal?.throwIfAborted();
    const map = new lib.Map({ ...options(container, camera, look), cooperativeGestures: touch, fadeDuration: 150, locale: { 'CooperativeGesturesHandler.WindowsHelpText': 'Ctrl + 휠로 확대', 'CooperativeGesturesHandler.MacHelpText': '⌘ + 스크롤로 확대', 'CooperativeGesturesHandler.MobileHelpText': '두 손가락으로 지도 이동', 'Map.Title': '동선 지도' } });
    map.touchZoomRotate.disableRotation(); map.keyboard.disableRotation();
    try { await drawn(map, 'load', signal); } catch (error) { map.remove(); throw error; }
    return map;
  }
  function drawn(map, event, signal) {
    return new Promise((resolve, reject) => {
      const finish = error => {
        clearTimeout(timer); signal?.removeEventListener('abort', abort);
        map.off('error', fail); map.off(event, ready);
        if (error) reject(error); else resolve(map);
      };
      const ready = () => finish(), abort = () => finish(signal.reason);
      // Without the tile index there is nothing to wait for. One lost tile is fine.
      const fail = error => { if (error?.sourceId === 'omt' && !error.tile || /WebGL/i.test(error?.error?.message || '')) finish(error.error || new Error('Map failed')); };
      const timer = setTimeout(() => finish(new Error('Map timed out')), WAIT);
      map.on(event, ready); map.on('error', fail);
      signal?.addEventListener('abort', abort, { once: true });
    });
  }

  // A still picture of a map, for the small overview and for posters.
  const pictures = new Map(); let queue = Promise.resolve();
  function picture(camera, look, { ratio = 2 } = {}) {
    const key = JSON.stringify([camera, look, ratio]);
    if (pictures.has(key)) return pictures.get(key);
    const job = queue.then(async () => {
      if (navigator.onLine === false) throw new Error('offline');
      const lib = await load(), box = document.createElement('div');
      box.setAttribute('aria-hidden', 'true'); box.inert = true;
      box.style.cssText = `position:fixed;left:-9999px;top:0;width:${camera.w}px;height:${camera.h}px;visibility:hidden`;
      document.body.append(box);
      let map;
      try {
        map = new lib.Map({ ...options(box, camera, look), interactive: false, fadeDuration: 0, pixelRatio: ratio, canvasContextAttributes: { preserveDrawingBuffer: true } });
        await drawn(map, 'idle');
        return map.getCanvas().toDataURL('image/png');
      } finally { map?.remove(); box.remove(); }
    });
    queue = job.catch(() => {});
    pictures.set(key, job); job.catch(() => pictures.delete(key));
    if (pictures.size > 12) pictures.delete(pictures.keys().next().value);
    return job;
  }
  window.TripLog.register('features.glance.map', { open, picture, load });
})();
