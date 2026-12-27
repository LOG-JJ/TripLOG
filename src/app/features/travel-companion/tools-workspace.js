(() => {
  'use strict';
  // The tools tab: the bag, arranging the bag, and one tool at a time. A phone
  // shows a tool as its own page; a wide page keeps the list beside it.
  const S = window.TripLog.ui.sketch, { C, ic, esc, act, B, bd } = S, F = () => window.TripLog.features.travelCompanion, G = F().toolsBag, P = F().toolsPieces, D = F().toolsStore;
  const PARTS = [F().toolsMove, F().toolsMoney, F().toolsPack, F().toolsKnow], screens = Object.assign({}, ...PARTS.map(part => part.screens)), widgets = { ToolCurrency: F().toolsMoney.widget, Packing: F().toolsPack.widget, ...F().toolsKnow.widgets };
  // Names kept from the earlier dialogs, still used by shortcuts and links.
  const OLD = { currency: 'ToolCurrency', alarm: 'StopAlarm', packing: 'Packing', calendar: 'ToolCalendar', sun: 'ToolSun', time: 'ToolTime', timezone: 'ToolTime', wifi: 'ToolWifi', units: 'ToolUnits', size: 'ToolUnits' };
  let tool = '', host = null, vendors = null;
  const source = new URL(document.currentScript.src), vendorUrl = new URL('../../../../vendor/travel-tools.min.js', source); vendorUrl.search = source.search;
  function libraries() {
    if (window.TripLogToolsVendor) return Promise.resolve(window.TripLogToolsVendor);
    vendors ||= new Promise((resolve, reject) => {
      const script = document.createElement('script'), fail = () => { script.remove(); vendors = null; reject(new Error('도구 불러오기 실패. 연결 확인')); };
      script.src = vendorUrl.href; script.onload = () => window.TripLogToolsVendor ? resolve(window.TripLogToolsVendor) : fail(); script.onerror = fail; document.head.append(script);
    });
    return vendors;
  }
  const W = () => F().workspace, refresh = () => W().draw(), known = id => { const name = OLD[id] || id; return screens[name] ? name : ''; }, active = () => activePage === 'travel' && W().tab() === 'tools', value = id => { try { return screens[id].value?.() || ''; } catch (_) { return ''; } };

  function leave(next = '') { if (tool && tool !== next) screens[tool].close?.(); tool = next; }
  function address(push) {
    const url = new URL(location.href); url.searchParams.set('travelTab', 'tools'); if (tool) url.searchParams.set('travelTool', tool); else url.searchParams.delete('travelTool');
    if (url.href !== location.href) history[push ? 'pushState' : 'replaceState']({ page: 'travel', ...(push ? { tool: true } : {}) }, '', url);
  }
  // Opens a tool from anywhere. Back returns to where it was opened.
  async function open(id = '') {
    const next = known(id); if (id === 'size') F().toolsKnow.kind('shoe'); else if (id === 'units') F().toolsKnow.kind('temp');
    if (!active()) { await W().open('tools', 'all', { tool: next }); focus(); return; }
    G.cancel(); leave(next); address(Boolean(next)); refresh(); window.scrollTo({ top: 0, behavior: 'auto' }); focus();
  }
  const focus = () => document.querySelector('#travelTitle')?.focus({ preventScroll: true });
  function back() { if (history.state?.tool) { history.back(); return; } leave(''); address(false); refresh(); window.scrollTo({ top: 0, behavior: 'auto' }); focus(); }
  // The address is the truth after Back, Forward and a reload.
  function adopt(id) { G.cancel(); leave(known(id)); }

  /* ---- Drawing ---- */
  const title = (label, wide) => `<h1 class="m0 ${wide ? 'disp f32 lh38 nw' : 'f19 w8 grow cut'}" tabindex="-1" id="travelTitle">${esc(label)}</h1>`;
  const rail = on => `<nav class="no bx" aria-label="도구" style="width:204px;border-right:${bd};padding:16px 12px 24px">${G.GROUPS.map(([label, tone, rows], g) => `<h2 class="m0 row g6 f13 w8 lh18" style="padding:${g ? 14 : 2}px 8px 5px"><span class="b bx bg-${tone}" style="width:12px;height:12px;border-radius:4px"></span>${label}</h2>${rows.map(([id, art, name]) => `<button type="button" ${act('tool', { id })} ${id === on ? 'aria-current="page"' : ''} class="btn w100 g10 bx f15 ${id === on ? 'w8 bg-yellow b' : 'w7'}" style="height:42px;border-radius:13px;padding:0 10px;justify-content:flex-start;${id === on ? `box-shadow:0 2.5px 0 ${C.ink}` : ''}">${P.pic(art, 28)}${name}</button>`).join('')}`).join('')}</nav>`;
  const tint = tone => tone[0] === '#' ? tone : C[tone] || tone;
  function page({ w, desk, tabs }) {
    const def = screens[tool], split = w >= 720, own = { edit: D.canEdit(), share: D.canShare() }, place = def.place ? P.spot(D.place(), desk) : '';
    const front = split ? desk ? Math.min(582, Math.round((w - 204) * .55)) : Math.round(w / 2) : w, x = { w, desk, split, hw: front, fw: split ? 390 : w, bw: split ? w - (desk ? 204 : 0) - front - (desk ? 56 : 40) : w - 32, ...own };
    const bar = def.bar?.(x) || '', art = def.art?.(x) || '', k = split ? Math.min(def.k || 9, front / 390) : Math.min(1.25, w / 390), zoomed = inner => `<div class="hid"><div style="width:${Math.round(390 * k)}px;margin:0 auto">${P.fit(390 * k, inner)}</div></div>`;
    if (!split) {
      const head = `<header class="row g4 bx ${def.over ? 'abs t0 l0' : ''}" style="height:60px;padding:8px 10px 0 6px;${def.over ? 'right:0;z-index:2' : ''}">${S.ib('left', '뒤로', { at: act('tool-back') })}${title(def.title)}${def.head?.(x) || ''}${place}</header>`;
      return `<div class="rel" style="background:${tint(def.tone)};border-bottom:${bd}">${head}${bar}${art ? zoomed(art) : ''}</div><div class="px16 pb28 rel" style="${def.lift ? `margin-top:-${def.lift}px` : 'padding-top:18px'}">${def.body(x)}</div>`;
    }
    const picture = `${def.gap && desk ? `<div style="height:${def.gap}px"></div>` : ''}${zoomed(`${bar ? `<div style="padding-top:${desk && !def.gap ? 16 : 0}px">${bar}</div>` : ''}${art}`)}`, left = def.left?.(x);
    const head = desk ? `<header class="row btw g16 px32 wrap" style="min-height:88px">${title(def.title, true)}<div class="row g12">${def.btn?.(x) || ''}${place}${tabs}</div></header>` : `<header class="row g4 bx" style="height:64px;padding:8px 16px 8px 6px">${S.ib('left', '뒤로', { at: act('tool-back') })}${title(def.title)}${def.btn?.(x) || def.head?.(x) || ''}${place}</header>`;
    return `${head}<div class="row str" style="border-top:${bd};min-height:max(${desk ? 872 : 720}px, calc(100vh - ${desk ? 90 : 66}px))">${desk ? rail(tool) : ''}<section class="no col hid bx" style="width:${front}px;border-right:${bd};background:${left ? '#fff' : tint(def.tone)}">${left ? `<div class="hid" style="background:${tint(def.tone)};border-bottom:${bd}">${picture}</div><div style="padding:${desk ? '24px 28px 28px' : '20px'}">${left}</div>` : `<div style="${def.end ? 'margin-top:auto' : def.mid ? 'margin:auto 0' : ''}">${picture}</div>`}</section><section class="grow bx" style="min-width:0;padding:${desk ? '26px 28px 30px' : '20px'}">${def.side ? def.side(x) : def.body(x)}</section></div>`;
  }
  function body(x) {
    const { w, desk, tabs } = x, edit = G.editing(); if (tool) return `<div data-key="tool-${tool}">${page(x)}</div>`;
    if (desk) return `<div data-key="tool-bag"><header class="row btw g16 px32 wrap" style="min-height:88px">${title(edit ? '가방 정리' : '여행', true)}<div class="row g12">${edit ? `${B('취소', { k: 'w', h: 48, fs: 15, at: act('arrange-cancel') })}${B('완료', { icon: 'check', h: 48, fs: 15, ifill: 'white', at: act('arrange-done') })}` : `${tabs}<label class="row g8 px14 bg-wash" style="width:250px;height:48px;border-radius:24px">${ic('search', 20, 'yellow')}${S.input({ type: 'search', id: 'toolFind', at: 'data-in="tool-find"', value: G.query(), ph: `도구 ${G.ALL.length}개`, label: '도구 찾기', max: 20, fs: 15 })}</label>${B('가방 정리', { icon: 'grip', k: 'w', h: 48, fs: 15, at: act('arrange') })}`}</div></header>${G.desk(w, value, widgets)}</div>`;
    return `<div data-key="tool-bag">${edit ? `<header class="row g4 bx" style="height:64px;padding:8px 12px 4px 6px">${S.ib('left', '취소', { at: act('arrange-cancel') })}${title('가방 정리')}${B('완료', { icon: 'check', h: 44, fs: 15, ifill: 'white', at: act('arrange-done') })}</header>` : `${title('여행').replace('f19 w8 grow cut', 'sk-hidden')}<div class="px16 pb12">${tabs}</div>`}${w > 560 ? `<div style="max-width:520px;margin:0 auto">${G.phone(520, value)}</div>` : G.phone(w, value)}</div>`;
  }
  // A phone hides the app bars while one tool fills the page.
  function after() {
    const whole = active() && (tool ? screens[tool].nav ? 'menu' : 'page' : G.editing() ? 'page' : ''); if (whole) document.body.dataset.tool = whole; else delete document.body.dataset.tool;
    if (active() && tool) screens[tool].after?.(host);
  }

  const acts = Object.assign({}, ...PARTS.map(part => part.acts), {
    'tool-back': back, place: target => G.choose(target), goto: target => D.keep({ place: target.dataset.id }), pin: target => { G.pin(target.dataset.id); refresh(); }, auto: () => { G.auto(); refresh(); },
    arrange: () => { G.search(''); G.arrange(matchMedia('(min-width: 1100px)').matches && host.clientWidth >= 900); refresh(); window.scrollTo({ top: 0, behavior: 'auto' }); focus(); }, 'arrange-cancel': () => { G.cancel(); refresh(); focus(); }, 'arrange-done': async () => { await G.done(); refresh(); focus(); },
  });
  const inputs = Object.assign({}, ...PARTS.map(part => part.inputs), { 'tool-find': target => { G.search(target.value); refresh(); } });
  function setup(at) {
    host = at; G.bind(host, refresh); D.watch(() => { if (active()) refresh(); });
    window.addEventListener('popstate', () => { const url = new URL(location.href); if (url.searchParams.get('page') !== 'travel') return; W().adopt(url.searchParams.get('travelTab') || 'today'); adopt(url.searchParams.get('travelTool') || ''); refresh(); after(); });
  }
  const editItem = id => { const item = findItineraryItem(id); if (!item) return; state.selectedItineraryDate = item.date; window.TripLog.features.redesign.workspace.navigate('itinerary', { date: item.date }); startItineraryEdit(item); };
  window.TripLog.register('features.travelCompanion.tools', { setup, open, body, after, refresh, leave, adopt, acts, inputs, libraries, editItem, current: () => tool });
})();
