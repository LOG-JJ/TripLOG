(() => {
  'use strict';
  // Drawing kit for the redesigned screens. Screens are written with short
  // layout words in class="" and this file turns them into inline styles, so
  // the old global stylesheets cannot reach them and no word leaks out.
  const K = window.TripLog.ui.kit, C = Object.freeze({ ...K.C, night: '#1B2547', night2: '#28345E' }), { ic, tile, face } = K;
  const esc = value => escapeHtml(String(value ?? ''));
  const bd = `1.5px solid ${C.ink}`, hard = `box-shadow:0 3px 0 ${C.ink}`;
  const mid = c => `#${[1, 3, 5].map(i => Math.round((parseInt(C[c].slice(i, i + 2), 16) + parseInt(C[`${c}L`].slice(i, i + 2), 16)) / 2).toString(16).padStart(2, '0')).join('')}`;
  const U = {
    row: 'display:flex;align-items:center', col: 'display:flex;flex-direction:column', grow: 'flex:1 1 0;min-width:0', no: 'flex:none', btw: 'justify-content:space-between',
    ctr: 'justify-content:center', top: 'align-items:flex-start', end: 'align-items:flex-end', base: 'align-items:baseline', str: 'align-items:stretch', wrap: 'flex-wrap:wrap', tc: 'text-align:center', tr: 'text-align:right',
    rel: 'position:relative', abs: 'position:absolute', nw: 'white-space:nowrap', cut: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap', hid: 'overflow:hidden',
    disp: 'font-family:var(--sk-disp);font-weight:400;letter-spacing:.005em;word-spacing:-.08em;-webkit-text-stroke:.014em currentColor', num: 'font-variant-numeric:tabular-nums',
    b: `border:${bd}`, bs: 'border:1.5px solid #BDC7D6', bl: `border:1px solid ${C.edge}`, bt: `border-top:1px solid ${C.line}`, bb: `border-bottom:1px solid ${C.line}`, dash: `border-top:1.5px dashed ${C.edge}`,
    hard, h100: 'height:100%', w100: 'width:100%', bx: 'box-sizing:border-box', m0: 'margin:0', auto: 'margin-left:auto', strike: 'text-decoration:line-through', keep: 'word-break:keep-all',
    btn: `font-family:inherit;box-sizing:border-box;margin:0;padding:0;border:0;min-width:0;min-height:0;border-radius:0;box-shadow:none;background:none;color:${C.ink};letter-spacing:inherit;line-height:inherit;font-size:inherit;cursor:pointer;display:flex;align-items:center;justify-content:center;text-decoration:none;text-align:left`,
  };
  const words = new Map();
  function word(k) {
    if (words.has(k)) return words.get(k);
    let css = U[k] || '', m;
    if (!css && (m = /^bg-(\w+)$/.exec(k)) && C[m[1]]) css = `background:${C[m[1]]}`;
    else if (!css && (m = /^bm-(\w+)$/.exec(k)) && C[m[1]]) css = `background:${mid(m[1])}`;
    else if (!css && (m = /^c-(\w+)$/.exec(k)) && C[m[1]]) css = `color:${C[m[1]]}`;
    else if (!css && (m = /^([a-zA-Z]+?)(-?\d+(?:\.\d+)?)$/.exec(k))) {
      const v = m[2], x = `${v}px`;
      css = { g: `gap:${x}`, p: `padding:${x}`, px: `padding-left:${x};padding-right:${x}`, py: `padding-top:${x};padding-bottom:${x}`, pt: `padding-top:${x}`, pb: `padding-bottom:${x}`, pl: `padding-left:${x}`, pr: `padding-right:${x}`,
        mt: `margin-top:${x}`, mb: `margin-bottom:${x}`, ml: `margin-left:${x}`, mr: `margin-right:${x}`, mx: `margin-left:${x};margin-right:${x}`, f: `font-size:${x}`, w: `font-weight:${v}00`, lh: `line-height:${x}`, r: `border-radius:${x}`,
        W: `width:${x}`, H: `height:${x}`, mh: `min-height:${x}`, t: `top:${x}`, l: `left:${x}`, rt: `right:${x}`, bo: `bottom:${x}`, z: `z-index:${v}`, cols: `display:grid;grid-template-columns:repeat(${v},minmax(0,1fr))` }[m[1]] || '';
    }
    words.set(k, css);
    return css;
  }
  // Words with a meaning become styles; any other class name stays a class.
  const inline = html => html.replace(/<([a-z][\w-]*)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>/g, (all, name, at, close) => {
    const c = /\sclass="([^"]*)"/.exec(at); if (!c) return all;
    const s = /\sstyle="([^"]*)"/.exec(at), list = c[1].split(/\s+/).filter(Boolean), kept = [], css = [];
    for (const k of list) { if (k === 'num' && list.includes('disp')) continue; const rule = word(k); if (rule) css.push(rule); else kept.push(k); }
    if (list.includes('btn')) kept.push('sk-btn');
    if (s) css.push(s[1]);
    return `<${name}${at.replace(c[0], () => '').replace(s ? s[0] : '\u0000', () => '')}${kept.length ? ` class="${kept.join(' ')}"` : ''}${css.length ? ` style="${css.join(';')}"` : ''}${close ? '/' : ''}>`;
  });

  /* ---- Small parts ---- */
  const act = (name, data = {}) => `data-act="${esc(name)}"${Object.entries(data).map(([key, value]) => value === undefined || value === null || value === false ? '' : ` data-${key}="${esc(value)}"`).join('')}`;
  const go = (action, data = {}) => `data-rd-action="${esc(action)}"${Object.entries(data).map(([key, value]) => value === undefined || value === null ? '' : ` data-${key}="${esc(value)}"`).join('')}`;
  const tagFor = (o, look, inner) => o.link ? `<a href="${esc(o.link)}" target="_blank" rel="noopener noreferrer" ${look} ${o.at || ''}>${inner}</a>` : `<button type="${o.type || 'button'}" ${look} ${o.at || ''}${o.off ? ' disabled' : ''}>${inner}</button>`;
  // One yellow main button per screen; the rest stay white or plain.
  function B(label, o = {}) {
    const { icon, k = 'y', h = 52, cls = '', fs = 16, st = '', ifill = '', right } = o, kind = { y: 'bg-yellow b hard', w: 'bg-white b', s: 'bg-wash', p: '', d: 'bg-white b c-red', i: 'bg-ink c-white' }[k];
    const inner = `${icon ? ic(icon, fs > 14 ? 20 : 17, ifill, k === 'i' ? '#fff' : k === 'd' ? C.red : C.ink) : ''}<span class="cut">${esc(label)}</span>${right ? ic(right, 17) : ''}`;
    return tagFor(o, `class="btn g8 px16 r12 f${fs} w7 nw ${kind} ${cls}" style="height:${h}px;${st}"`, inner);
  }
  const ib = (icon, label, o = {}) => tagFor(o, `class="btn no r12 ${o.cls || ''}" style="width:${o.s || 44}px;height:${o.s || 44}px;${o.st || ''}" aria-label="${esc(label)}"`, ic(icon, o.i || 22, o.fill || '', o.stroke || C.ink));
  const small = (label, icon, fill, at, o = {}) => tagFor({ ...o, at }, `class="btn g6 b bg-white f15 w7 nw no" style="height:${o.h || 44}px;border-radius:14px;padding:0 13px 0 10px"`, `${ic(icon, 20, fill)}${esc(label)}`);
  const chip = (label, on, o = {}) => `<button type="button" class="btn no g6 px14 r20 f14 w6 nw ${on ? 'bg-ink c-white' : 'bg-wash'}" style="height:${o.h || 38}px" aria-pressed="${!!on}" ${o.at || ''}>${o.icon ? ic(o.icon, 17, on ? '' : o.fill, on ? '#fff' : C.ink) : ''}<span>${esc(label)}</span>${o.n != null ? `<span class="f13 w6" style="opacity:.75">${o.n}</span>` : ''}</button>`;
  const tag = (label, c = 'wash', o = '') => `<span class="no nw f12 w7 px8 r6 lh22 bg-${c} ${o}">${esc(label)}</span>`;
  // [label, action attributes]; the selected one is a tab in place.
  const seg = (rows, on, o = {}) => `<div class="row p4 r14 bg-wash g4 ${o.cls || ''}" role="tablist"${o.label ? ` aria-label="${esc(o.label)}"` : ''}>${rows.map(([label, at, icon, fill], i) => `<button type="button" class="btn grow g6 r10 f15 w7 nw ${i === on ? 'bg-white b' : 'c-sub'}" style="height:${o.h || 42}px;padding:0 ${o.px ?? 12}px" role="tab" aria-selected="${i === on}" tabindex="${i === on ? 0 : -1}" ${at || ''}>${icon ? ic(icon, 20, fill) : ''}${esc(label)}</button>`).join('')}</div>`;
  const cat = (name, s = 40) => K.categoryTile(name, s);
  const H = (label, right = '', o = {}) => `<div class="row btw g8 ${o.cls || ''}"><h2 class="m0 f${o.f || 18} w8 lh26 nw">${esc(label)}</h2>${right}</div>`;
  const more = (label, at) => `<button type="button" class="btn g4 f14 w6 c-sub nw" style="height:44px;margin:-6px 0" ${at}><span>${esc(label)}</span>${ic('right', 15, '', 'sub')}</button>`;
  const bar = (v, c = 'yellow', h = 10) => `<div class="w100 hid r6 bg-grayL" style="height:${h}px"><div class="h100 bg-${c}" style="width:${Math.max(0, Math.min(100, v))}%;border-radius:6px"></div></div>`;
  const toggle = on => `<span class="row no r16 ${on ? 'bg-yellow' : 'bg-gray'} b bx" style="width:48px;height:28px;padding:2px;justify-content:${on ? 'flex-end' : 'flex-start'}"><span class="bg-white b r12 bx" style="width:21px;height:21px"></span></span>`;
  const switcher = (label, on, at, body = '') => `<button type="button" class="btn no g8" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" style="min-height:44px" ${at}>${body}${toggle(on)}</button>`;
  const ck = (on, s = 26, c = 'yellow') => `<span class="row ctr no bx r8 ${on ? `bg-${c}` : 'bg-white'}" style="width:${s}px;height:${s}px;border:1.5px solid ${on ? C.ink : C.edge}">${on ? ic('check', s * .68) : ''}</span>`;
  const big = (value, z = 17, c = '') => `<span class="disp num nw ${c}" style="font-size:${z}px;line-height:${Math.round(z * 1.3)}px">${esc(value)}</span>`;
  const count = n => `<span class="disp num bg-yellow b bx" style="font-size:16px;line-height:23px;border-radius:13px;padding:0 9px">${n}</span>`;
  const lab = (label, mt = 20) => `<h3 class="m0 f15 w8 lh22 mb8" style="margin-top:${mt}px">${esc(label)}</h3>`;
  const picture = (art, w, style = '') => window.TripLog.features.glance.timetable.picture(art, w, '', style);
  const img = (src, w, h, style = '', alt = '') => `<img src="${esc(src)}" alt="${esc(alt)}" width="${w}" height="${h}" decoding="async" style="display:block;object-fit:contain;flex:none;width:${w}px;height:${h}px;${style}">`;
  const pm = (label, icon, at, z = 40, off = false) => `<button type="button" class="btn no bg-white b" style="width:${z}px;height:${z}px;border-radius:50%" aria-label="${esc(label)}" ${at}${off ? ' disabled' : ''}>${ic(icon, Math.round(z * .5))}</button>`;
  const now = '<span class="disp bg-yellow b bx nw no" style="font-size:13px;line-height:17px;border-radius:9px;padding:0 7px">Now</span>';

  /* ---- Fields. The real control keeps its own id and name. ---- */
  const input = (o = {}) => `<input class="sk-input grow f${o.fs || 16} w6" type="${o.type || 'text'}"${o.id ? ` id="${esc(o.id)}"` : ''} ${o.at || ''} value="${esc(o.value)}"${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}${o.max ? ` maxlength="${o.max}"` : ''}${o.mode ? ` inputmode="${o.mode}"` : ''}${o.label ? ` aria-label="${esc(o.label)}"` : ''} autocomplete="${o.auto || 'off'}"${o.off ? ' disabled' : ''}${o.ro ? ' readonly' : ''}>`;
  const field = (label, icon, fill, o = {}) => `<label style="display:block"><span class="f14 w8 lh22 mb6" style="display:block">${esc(label)}</span><span class="row g10 bg-white b bx px14" style="height:${o.h || 54}px;border-radius:15px">${icon ? ic(icon, 22, fill) : ''}${o.control || input({ label, ...o })}${o.r || ''}</span></label>`;
  const note = (o = {}) => `<label class="row g10 px14 r14 bg-wash ${o.cls || ''}" style="min-height:52px;align-items:flex-start;padding-top:14px;padding-bottom:12px">${ic(o.icon || 'chat', 22, o.fill || 'yellow')}<textarea class="sk-input sk-grow grow f15 w6" rows="1" ${o.id ? `id="${esc(o.id)}"` : ''} ${o.at || ''} maxlength="${o.max || 2000}" placeholder="${esc(o.ph || '메모')}" aria-label="${esc(o.label || '메모')}">${esc(o.value)}</textarea></label>`;

  /* ---- Paper shapes ---- */
  const N = 9;
  function ticketBg(w, h, nx, fill = '#fff', o = {}) {
    const r = 14, k = o.vertical ? null : nx, st = `stroke="${o.stroke || C.ink}" stroke-width="1.5"`; let d;
    if (o.vertical) d = `M${r} .75H${w - r}Q${w - .75} .75 ${w - .75} ${r}V${nx - N}A${N} ${N} 0 0 0 ${w - .75} ${nx + N}V${h - r}Q${w - .75} ${h - .75} ${w - r} ${h - .75}H${r}Q.75 ${h - .75} .75 ${h - r}V${nx + N}A${N} ${N} 0 0 0 .75 ${nx - N}V${r}Q.75 .75 ${r} .75z`;
    else d = `M${r} .75H${k - N}A${N} ${N} 0 0 0 ${k + N} .75H${w - r}Q${w - .75} .75 ${w - .75} ${r}V${h - r}Q${w - .75} ${h - .75} ${w - r} ${h - .75}H${k + N}A${N} ${N} 0 0 0 ${k - N} ${h - .75}H${r}Q.75 ${h - .75} .75 ${h - r}V${r}Q.75 .75 ${r} .75z`;
    return `<svg class="tk-svg abs t0 l0" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" aria-hidden="true"><path d="${d}" fill="${fill}" ${st}/>${o.side ? (o.vertical ? `<path d="M.75 ${nx}V${r}Q.75 .75 ${r} .75H${w - r}Q${w - .75} .75 ${w - .75} ${r}V${nx - N}A${N} ${N} 0 0 0 ${w - N} ${nx}H${N}A${N} ${N} 0 0 0 .75 ${nx - N}z" fill="${o.side}" ${st}/>` : `<path d="M${r} .75H${k - N}A${N} ${N} 0 0 0 ${k} ${N}V${h - N}A${N} ${N} 0 0 0 ${k - N} ${h - .75}H${r}Q.75 ${h - .75} .75 ${h - r}V${r}Q.75 .75 ${r} .75z" fill="${o.side}" ${st}/>`) : `<path d="${o.vertical ? `M${N + 6} ${nx}H${w - N - 6}` : `M${k} ${N + 5}V${h - N - 5}`}" ${st} stroke-dasharray="3 5" stroke-linecap="round"/>`}</svg>`;
  }
  function zig(w, h, fill = '#fff') { const n = Math.round(w / 13), s = w / n; let d = `M.75 10Q.75 .75 10 .75H${w - 10}Q${w - .75} .75 ${w - .75} 10V${h - 8}`; for (let i = n; i > 0; i--) d += `L${(i * s - s / 2).toFixed(1)} ${h - 1}L${Math.max(.75, (i - 1) * s).toFixed(1)} ${h - 8}`; return `<svg class="tk-svg abs t0 l0" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" aria-hidden="true"><path d="${d}z" fill="${fill}" stroke="${C.ink}" stroke-width="1.5" stroke-linejoin="round"/></svg>`; }
  const mark = value => `<mark style="background:${C.yellow};border-radius:4px;padding:1px 3px;font-weight:700;color:inherit">${esc(value)}</mark>`;

  /* ---- Putting markup on the page: only what changed is touched, so focus,
     typing, scroll positions and live maps survive a redraw. ---- */
  const keyOf = node => node.nodeType === 1 ? node.getAttribute('data-key') || node.id || '' : '';
  // Nodes are matched by data-key or id, the rest in order. A node that stays
  // in place is never moved, because moving drops focus and scroll.
  function sync(from, to) {
    const olds = [...from.childNodes], keyed = new Map(olds.filter(keyOf).map(node => [keyOf(node), node])), used = new Set(), result = []; let at = 0;
    for (const next of [...to.childNodes]) {
      const key = keyOf(next); let old = key ? keyed.get(key) : null;
      if (!key) { while (at < olds.length && keyOf(olds[at])) at++; old = olds[at++]; }
      if (old && !used.has(old) && old.nodeName === next.nodeName) { used.add(old); update(old, next); result.push(old); } else result.push(next);
    }
    for (const old of olds) if (!used.has(old)) old.remove();
    result.forEach((node, i) => { if (from.childNodes[i] !== node) from.insertBefore(node, from.childNodes[i] || null); });
  }
  function update(old, next) {
    if (old.nodeType !== 1) { if (old.data !== next.data) old.data = next.data; return; }
    for (const { name } of [...old.attributes]) if (!next.hasAttribute(name)) old.removeAttribute(name);
    let value = null;
    for (const { name, value: fresh } of [...next.attributes]) if (old.getAttribute(name) !== fresh) { if (name === 'value') value = fresh; old.setAttribute(name, fresh); }
    if (value !== null && 'value' in old && old.value !== value) old.value = value;
    if (old.nodeName === 'INPUT' && /^(?:checkbox|radio)$/.test(old.type)) old.checked = next.hasAttribute('checked');
    if (old.nodeName === 'TEXTAREA') { if (old.defaultValue !== next.defaultValue) { old.defaultValue = next.defaultValue; if (old.value !== next.defaultValue) old.value = next.defaultValue; } return; }
    if (!old.hasAttribute('data-hold')) sync(old, next);
  }
  const template = document.createElement('template');
  function fitNotes(root) { root.querySelectorAll('textarea.sk-grow').forEach(area => { area.style.height = 'auto'; area.style.height = `${Math.min(220, area.scrollHeight)}px`; }); }
  function paint(host, markup) {
    const html = inline(markup);
    if (host.skDrawn === html) return false;
    host.skDrawn = html; host.classList.add('sk');
    template.innerHTML = html;
    const focused = host.contains(document.activeElement) ? document.activeElement : null, path = focused && focusPath(focused);
    sync(host, document.importNode(template.content, true));
    template.innerHTML = '';
    if (path && (!focused.isConnected || document.activeElement === document.body)) host.querySelector(path)?.focus({ preventScroll: true });
    fitNotes(host);
    return true;
  }
  function focusPath(node) {
    if (node.id) return `#${CSS.escape(node.id)}`;
    const parts = [...node.attributes].filter(({ name }) => /^data-/.test(name) && name !== 'data-key').map(({ name, value }) => `[${name}="${CSS.escape(value)}"]`);
    return parts.length ? node.nodeName.toLowerCase() + parts.join('') : '';
  }
  document.addEventListener('input', event => { if (event.target.matches?.('.sk textarea.sk-grow')) { event.target.style.height = 'auto'; event.target.style.height = `${Math.min(220, event.target.scrollHeight)}px`; } });

  // Clicks and typing reach a screen by name: data-act and data-in.
  function listen(root, { acts = {}, inputs = {} } = {}) {
    root.addEventListener('click', event => {
      const target = event.target.closest('[data-act]'); if (!target || !root.contains(target) || target.disabled) return;
      const run = acts[target.dataset.act]; if (!run) return;
      if (target.nodeName !== 'A') event.preventDefault();
      run(target, event);
    });
    const typed = event => { const target = event.target.closest?.('[data-in]'); if (target && root.contains(target)) inputs[target.dataset.in]?.(target, event); };
    root.addEventListener('input', typed);
    root.addEventListener('change', event => { if (/^(?:SELECT)$/.test(event.target.nodeName) || /^(?:file|date|time|checkbox|radio)$/.test(event.target.type)) typed(event); });
    root.addEventListener('keydown', event => {
      const target = event.target;
      if (event.key === 'Enter' && !event.isComposing && target.dataset?.enter && acts[target.dataset.enter]) { event.preventDefault(); acts[target.dataset.enter](target, event); return; }
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
      const group = target.closest?.('[role=tablist],[role=radiogroup]'); if (!group || !target.matches('[role=tab],[role=radio]')) return;
      const rows = [...group.querySelectorAll('[role=tab],[role=radio]')].filter(node => !node.disabled), i = rows.indexOf(target); if (i < 0) return;
      const next = event.key === 'Home' ? rows[0] : event.key === 'End' ? rows.at(-1) : rows[(i + (/Left|Up/.test(event.key) ? -1 : 1) + rows.length) % rows.length];
      event.preventDefault(); next.focus({ preventScroll: true }); next.scrollIntoView({ block: 'nearest', inline: 'nearest' }); next.click();
    });
  }

  /* ---- Sheets, full pages on a phone, windows on a desktop ---- */
  const desk = matchMedia('(min-width: 768px)'), opened = new Set();
  function fit() {
    const view = window.visualViewport, height = view?.height || innerHeight;
    for (const row of opened) { row.dialog.style.setProperty('--sheet-view', `${Math.round(height)}px`); row.dialog.style.setProperty('--sheet-keyboard', `${Math.max(0, Math.round(innerHeight - height - (view?.offsetTop || 0)))}px`); row.draw(); }
  }
  window.addEventListener('resize', fit); window.visualViewport?.addEventListener('resize', fit);
  // Large pages leave the side menu in place; the menu works through the edge.
  const sideMenu = () => matchMedia('(min-width: 1200px) and (min-height: 640px)').matches && document.body.dataset.page !== 'start' && !document.querySelector('html[data-auth=signed-out]');
  function through(event) { const dialog = event.target; if (!dialog.classList?.contains('is-full') || event.clientX >= 236) return; const { clientX: x, clientY: y } = event; dialog.close(); setTimeout(() => document.elementFromPoint(x, y)?.closest('a, button')?.click(), 0); }
  const closeAll = () => [...opened].reverse().forEach(row => row.close());
  // draw({ w, desk }) returns the body. kind: sheet, page or panel.
  function screen({ id, kind = 'sheet', width = 560, title = '', right = null, draw, acts = {}, inputs = {}, onClose, after, back = false, bare = false, plain = false, side = kind === 'panel', full = false }) {
    const make = window.TripLog.ui.dialog, titleId = `${id}Title`; let dialog = null;
    const row = { get dialog() { return dialog; }, draw() {
      if (!dialog?.open) return;
      const wide = desk.matches, whole = full && sideMenu(), page = kind === 'page' && !wide, view = document.documentElement.clientWidth, outer = wide ? Math.min(typeof width === 'function' ? width() : width, view - 48) : view, w = whole ? view - 236 : wide ? outer - (side && matchMedia('(min-width: 1100px)').matches ? 39 : 55) : page ? view : view - 40;
      const at = { w: Math.max(260, w), desk: wide, page, full: whole, pad: whole ? 32 : page ? 16 : 0 }, name = typeof title === 'function' ? title(at) : title, extra = typeof right === 'function' ? right(at) : right || '';
      dialog.style.setProperty('--sk-wide', `${outer}px`);
      dialog.classList.toggle('is-full', whole);
      const head = bare ? '' : whole ? `<header class="row btw g16 px32" style="min-height:88px"><h1 class="m0 disp f32 lh38 cut" id="${titleId}" tabindex="-1">${esc(name)}</h1><div class="row g10 no">${extra}${ib('x', '닫기', { at: act('dismiss') })}</div></header>` : page ? `<header class="row g4 bx sk-page-head" style="min-height:60px;padding:8px 10px 0 6px">${ib('left', '뒤로', { at: act('close') })}<h1 class="m0 f19 w8 grow cut" id="${titleId}" tabindex="-1">${esc(name)}</h1>${extra}</header>`
        : `${wide ? '' : '<div class="row ctr" style="height:20px"><span class="r4 bg-gray" style="width:40px;height:4px"></span></div>'}<div class="row g8 mb12" style="min-height:44px">${back ? ib('left', '뒤로', { at: act('close'), st: 'margin-left:-12px' }) : ''}<h1 class="m0 f${wide ? 22 : 22} w8 grow cut" id="${titleId}" tabindex="-1">${esc(name)}</h1>${extra}${ib('x', '닫기', { at: act('dismiss'), st: 'margin-right:-10px' })}</div>`;
      paint(dialog.firstElementChild, `${head}${draw(at)}`); after?.(at);
    }, open({ returnFocus, focusTitle = true } = {}) {
      if (!dialog) {
        dialog = make.create({ id, className: `sk-dialog is-${kind}${plain ? ' is-plain' : ''}${side ? ' is-side' : ''}`, labelledBy: titleId, dismissOutside: true, markup: '<div class="sk-body"></div>', onClose: () => { opened.delete(row); onClose?.(); } });
        dialog.addEventListener('click', event => { if (event.target === dialog) through(event); });
        listen(dialog, { acts: { close: () => dialog.close(), dismiss: () => dialog.close(), ...acts }, inputs });
      }
      opened.add(row);
      const from = returnFocus || document.activeElement;
      window.TripLog.ui.toast?.hide();
      if (!dialog.open) dialog.showModal();
      fit(); dialog.firstElementChild.scrollTop = 0; dialog.scrollTop = 0;
      make.open(dialog, { focusTitle, returnFocus: from });
      return dialog;
    }, close() { dialog?.close(); }, isOpen: () => Boolean(dialog?.open), find: selector => dialog?.querySelector(selector) };
    return row;
  }
  // A part of a page that redraws when its width changes.
  function mount(host, { draw, acts = {}, inputs = {}, after }) {
    host.classList.add('sk'); listen(host, { acts, inputs });
    let last = 0;
    const row = { host, draw() { const w = host.clientWidth; if (w < 200) return false; last = w; const at = { w, desk: matchMedia('(min-width: 1100px)').matches && w >= 900 }, changed = paint(host, draw(at)); after?.(at); return changed; } };
    new ResizeObserver(() => { if (host.clientWidth && host.clientWidth !== last) row.draw(); }).observe(host);
    return row;
  }

  window.TripLog.register('ui.sketch', { ...K, C, U, bd, hard, mid, esc, inline, act, go, B, ib, small, chip, tag, seg, tile, cat, H, more, bar, toggle, switcher, ck, big, count, lab, picture, img, pm, now, input, field, note, ticketBg, zig, mark, face, paint, listen, screen, closeAll, mount });
})();
