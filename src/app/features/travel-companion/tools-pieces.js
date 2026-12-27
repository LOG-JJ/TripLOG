(() => {
  'use strict';
  // Parts every tool shares: the place button, cards, dashed rows, yellow pills.
  const S = window.TripLog.ui.sketch, { C, ic, esc, act, big, bd, hard, B } = S, { obj } = window.TripLog.ui.objects, A = window.TripLog.features.travelCompanion.toolsArt, K = window.TripLog.ui.kit;
  const card = (inner, o = {}) => `<${o.act ? `button type="button" ${o.act}` : 'section'} class="${o.act ? 'btn w100 ' : ''}b bx bg-${o.bg || 'white'} ${o.cls || ''}" style="border-radius:${o.r || 18}px;${hard};${o.act ? 'display:block;' : ''}${o.st || ''}">${inner}</${o.act ? 'button' : 'section'}>`;
  const lines = (rows, h = 62) => rows.map((row, i) => `<div class="row g12" style="min-height:${h}px;${i ? `border-top:1.5px dashed ${C.edge}` : ''}">${row}</div>`).join('');
  const h2 = (label, right = '') => `<div class="row btw g8" style="min-height:30px"><h2 class="m0 f18 w8 nw">${esc(label)}</h2>${right}</div>`;
  // rows: [markup, attributes]; the picked one is yellow with a heavy line.
  const pill = (inner, on, at, o = {}) => `<button type="button" class="btn ${o.grow ? 'grow' : 'no'} g6 bx f15 ${on ? 'w8 bg-yellow' : 'w7 bg-white'} nw" style="height:${o.h || 44}px;border-radius:22px;padding:0 ${o.px ?? 14}px;border:${on ? 2.5 : 1.5}px solid ${C.ink};${on ? `box-shadow:0 2.5px 0 ${C.ink}` : ''}" aria-pressed="${Boolean(on)}" ${at}>${inner}</button>`;
  const pills = (rows, on = 0, o = {}) => `<div class="row g8" role="group"${o.label ? ` aria-label="${esc(o.label)}"` : ''}>${rows.map(([inner, at], i) => pill(inner, i === on, at, { grow: 1, px: 4, ...o })).join('')}</div>`;
  const icons = (rows, on) => `<div class="row g8" role="group" aria-label="단위 종류">${rows.map(([name, label, at], i) => `<button type="button" class="btn grow col g2 bx ${i === on ? 'bg-yellow' : 'bg-white'}" style="height:78px;border-radius:16px;border:${i === on ? 2.5 : 1.5}px solid ${C.ink};${i === on ? `box-shadow:0 2.5px 0 ${C.ink}` : ''}" aria-pressed="${i === on}" ${at}>${obj(name, 42)}<span class="f14 lh18 ${i === on ? 'w8' : 'w7'}">${label}</span></button>`).join('')}</div>`;
  const foot = text => `<p class="m0 mt12 f13 c-sub tc">${esc(text)}</p>`;
  const flag = A.flag, pic = (name, z) => name[0] === '@' ? S.img(A.asset(name.slice(1)), z, z) : obj(name, z);
  const spot = (place, wide) => `<button type="button" class="btn no g${wide ? 8 : 6} bg-white b f${wide ? 16 : 15} w8 nw" ${act('place')} style="height:${wide ? 48 : 44}px;border-radius:24px;padding:0 ${wide ? 14 : 10}px 0 ${wide ? 8 : 6}px;${wide ? '' : 'margin-right:4px;'}max-width:${wide ? 240 : 170}px" aria-label="여행지 바꾸기, ${esc(place.name)}">${flag(place.country, wide ? 32 : 28)}<span class="cut">${esc(place.name)}</span>${ic('down', wide ? 15 : 14)}</button>`;
  const round = (icon, label, at, o = {}) => S.ib(icon, label, { cls: `${o.bg || 'bg-white'} b`, s: o.s || 44, i: o.i, fill: o.fill || '', st: `border-radius:50%;${o.st || ''}`, at });
  const cell = (icon, fill, label, value, i) => `<div class="grow col" style="align-items:center;gap:2px;${i ? `border-left:1.5px dashed ${C.edge}` : ''}"><span class="row g4 f13 w7 c-sub nw">${ic(icon, 18, fill)}${label}</span>${value}</div>`;
  const members = () => getSettlementMembers(), faceOf = (key, z = 32) => { const i = members().findIndex(row => row.key === key); return i < 0 ? `<span class="row ctr no bg-lilacL" style="width:${z}px;height:${z}px;border-radius:50%">${ic('users', z * .6)}</span>` : K.face(i, z); };
  const facesOf = (keys, z = 30) => { const list = keys?.length ? keys : members().map(row => row.key); return `<span class="row no" aria-hidden="true">${list.slice(0, 4).map((key, i) => `<span style="${i ? `margin-left:${-Math.round(z * .22)}px` : ''}">${faceOf(key, z)}</span>`).join('')}</span>`; };
  // A picture drawn for 390 pixels, made to fit.
  const fit = (w, inner, st = '') => `<div class="rel" style="width:390px;zoom:${(w / 390).toFixed(4)};${st}">${inner}</div>`;
  // Large numbers step down before they are cut.
  const size = (text, room, z, floor = 18) => { let at = z; while (at > floor && S.advance(String(text), at) > room) at--; return at; };
  const paid = (label, value, right = '') => `<span class="grow f16 w8">${label}</span>${big(value, 20)}${right}`;
  const nothing = (name, title, note, button) => `<div class="tc" style="padding:26px 12px 18px"><span class="row ctr">${pic(name, 92)}</span><div class="f18 w8 mt10">${esc(title)}</div>${note ? `<div class="f14 c-sub mt4">${esc(note)}</div>` : ''}${button ? `<div class="mt16 row ctr">${button}</div>` : ''}</div>`;
  const pictureOf = place => { const scene = window.TripLog.shared.destinationScenes.resolve({ city: place.whole ? '' : place.name, countryCode: place.country }); return scene.mobileSrc || scene.src || scene.fallbackSrc; };

  /* ---- A short form in a sheet. fields: { key, label, icon, tone, kind, … } ---- */
  let sheet = null, f = null;
  const control = (row, w) => {
    const value = f.value[row.key];
    if (row.when && !row.when(f.value)) return '';
    if (row.kind === 'pills') return `<div><div class="f14 w8 lh22 mb6">${esc(row.label)}</div><div class="row g8 wrap">${row.options.map(([id, label, icon, tone]) => pill(`${icon ? ic(icon, 20, tone) : ''}${esc(label)}`, value === id, act('set', { key: row.key, value: id }), { px: 14 })).join('')}</div></div>`;
    if (row.kind === 'people') { const on = value?.length ? value : members().map(member => member.key); return `<div><div class="f14 w8 lh22 mb6">${esc(row.label)}</div><div class="row g8 wrap">${members().map((member, i) => pill(`${K.face(i, 28)}${esc(member.name)}`, on.includes(member.key), act('who', { key: row.key, value: member.key }), { px: 12 })).join('')}</div></div>`; }
    if (row.kind === 'time' || row.kind === 'date') return `<div><div class="f14 w8 lh22 mb6">${esc(row.label)}</div><button type="button" class="btn w100 g10 bg-white b px14 f16 w7 num" ${act(row.kind, { key: row.key })} style="height:54px;border-radius:15px;justify-content:flex-start" aria-label="${esc(row.label)}, ${esc(value || '미정')}">${ic(row.icon, 22, row.tone)}<span class="grow">${esc((row.kind === 'date' ? K.shortDate(value, String(state.startDate || '').slice(0, 4)) : value) || row.ph || '미정')}</span>${ic('down', 15)}</button></div>`;
    if (row.kind === 'photo') return `<div><div class="f14 w8 lh22 mb6">${esc(row.label)}</div><label class="row g10 bg-white b px14 f16 w7" style="height:54px;border-radius:15px;cursor:pointer">${ic(row.icon, 22, row.tone)}<span class="grow">${value ? '사진 있음' : '사진 추가'}</span><input type="file" accept="image/*" data-in="photo" data-key-name="${row.key}" aria-label="${esc(row.label)}" class="sk-hidden"></label></div>`;
    return S.field(row.label, row.icon, row.tone, { id: `toolForm-${row.key}`, at: `data-in="text" data-name="${row.key}" data-enter="save"`, value: value ?? '', ph: row.ph || '', max: row.max || 60, mode: row.kind === 'number' ? 'decimal' : '', r: row.unit ? `<span class="f15 w7 c-sub no">${esc(typeof row.unit === 'function' ? row.unit(f.value) : row.unit)}</span>` : '' });
  };
  async function shrink(file) {
    const url = URL.createObjectURL(file); try { const img = new Image(); img.src = url; await img.decode(); const k = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight)), canvas = document.createElement('canvas'); canvas.width = Math.round(img.naturalWidth * k); canvas.height = Math.round(img.naturalHeight * k); canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height); return canvas.toDataURL('image/jpeg', .78); } finally { URL.revokeObjectURL(url); }
  }
  // o: { title, fields, value, check(value) → problem, save(value), remove }
  function form(o, from) {
    f = { ...o, value: { ...o.value }, error: '' };
    sheet ||= S.screen({ id: 'toolForm', width: 480, title: () => f?.title || '', draw: ({ w }) => !f ? '' : `<div class="col g16">${f.fields.map(row => control(row, w)).join('')}</div>${f.error ? `<p class="m0 mt12 row g6 f15 w7 c-red" role="alert">${ic('alert', 20, '', 'red')}${esc(f.error)}</p>` : ''}<div class="row g10 mt24">${f.remove ? B('삭제', { k: 'd', icon: 'trash', at: act('remove') }) : ''}${B(f.label || '저장', { icon: 'check', cls: 'grow', at: act('save'), off: f.busy })}</div>`, onClose: () => { f = null; },
      inputs: { text: target => { f.value[target.dataset.name] = target.value; }, photo: async target => { const file = target.files?.[0], now = f; if (!file) return; try { const value = await shrink(file); if (f !== now) return; f.value[target.dataset.keyName] = value; } catch (_) { if (f === now) f.error = '사진 열기 실패'; } sheet.draw(); } },
      acts: { set: target => { f.value[target.dataset.key] = target.dataset.value; sheet.draw(); }, who: target => { const { key, value } = target.dataset, on = f.value[key]?.length ? f.value[key] : members().map(row => row.key), next = on.includes(value) ? on.filter(id => id !== value) : [...on, value]; if (next.length) f.value[key] = next; sheet.draw(); },
        time: target => { const { key } = target.dataset, now = f; window.TripLog.ui.pick.time({ title: f.fields.find(row => row.key === key).label, value: f.value[key], start: '10:00', onPick: value => { if (f !== now) return; f.value[key] = value; sheet.draw(); } }, target); },
        date: target => { const { key } = target.dataset, now = f; window.TripLog.ui.pick.date({ title: f.fields.find(row => row.key === key).label, value: f.value[key], near: state.startDate, days: getTripDays().map(day => day.date), onPick: value => { if (f !== now) return; f.value[key] = value; sheet.draw(); } }, target); },
        save: async () => { const now = f; if (!f || f.busy) return; f.error = f.check?.(f.value) || ''; if (f.error) { sheet.draw(); return; } f.busy = true; sheet.draw(); const done = await f.save(f.value); if (f !== now) return; f.busy = false; if (done === false) sheet.draw(); else sheet.close(); },
        remove: async () => { const run = f.remove; sheet.close(); await run(); } } });
    if (sheet.isOpen()) sheet.draw(); else sheet.open({ returnFocus: from });
  }
  window.TripLog.register('features.travelCompanion.toolsPieces', { card, lines, h2, pill, pills, icons, foot, flag, pic, spot, round, cell, members, faceOf, facesOf, fit, size, paid, nothing, pictureOf, form });
})();
