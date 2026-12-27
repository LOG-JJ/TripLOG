(() => {
  'use strict';
  // Save and share: choose a shape, see exactly what comes out, take it along.
  const K = window.TripLog.ui.kit, { C, ic } = K, { text } = window.TripLog.ui.markup;
  const glance = window.TripLog.features.glance, { model: G, tray, sheets: Draw, image: Picture } = glance;
  const bd = `1.5px solid ${C.ink}`, TABS = [['sheet', '일정표', 'list', 'pink'], ['lock', '잠금화면', 'lock', 'sky'], ['poster', '포스터', 'photo', 'yellow']];
  const SHEETS = [['pic', '그림'], ['time', '시간표'], ['text', '글']], WALLS = [['day', '낮'], ['dusk', '노을'], ['night', '밤']], POSTERS = [['board', '말판'], ['map', '지도'], ['city', '도시']];
  const STAGE = { sheet: '#CDEBFB', lock: '#E4DCFB', poster: '#C8F0DC' };
  // Addresses and booking numbers stay out until they are asked for.
  const start = tab => ({ tab: TABS.some(([id]) => id === tab) ? tab : 'sheet', sheet: 'pic', wall: 'dusk', day: '', poster: 'board', page: 0, want: { address: false, code: false, stay: true }, show: { faces: true, dates: true, times: true, names: true }, busy: '', map: undefined, mapKey: '' });

  const button = (label, options) => glance.workspace.button(label, options);
  const paper = (sheet, w) => `<div class="b hid bg-white no" style="width:${w}px;border-radius:6px;box-shadow:4px 5px 0 ${C.ink}">${Draw.scaled(sheet, w - 3)}</div>`;
  const mini = (sheet, w, h, r = 4) => `<span class="no hid" style="display:block;width:${w}px;border:1.5px solid ${C.ink};border-radius:${r}px;background:#fff">${Draw.scaled(sheet, w - 3, h)}</span>`;
  const title = label => `<h2 class="gl-h is-small">${label}</h2>`;
  const styles = (rows, on, action, label, { h = 104 } = {}) => `<div class="gl-cols g10" style="--n:3" role="radiogroup" aria-label="${label}">${rows.map(([id, name, html]) => `<button type="button" class="btn col b hid bg-white" role="radio" data-gl="${action}" data-value="${id}" aria-checked="${id === on}" tabindex="${id === on ? 0 : -1}" style="align-items:stretch;border-radius:16px;${id === on ? `border-width:2.5px;box-shadow:0 3px 0 ${C.ink}` : `border-color:${C.edge}`}"><span class="hid row rel top" aria-hidden="true" style="height:${h}px;justify-content:center;background:${C.wash};padding-top:9px">${html}${id === on ? `<span class="abs row ctr bg-yellow b" style="right:6px;top:6px;width:24px;height:24px;border-radius:50%">${ic('check', 15)}</span>` : ''}</span><span class="tc f14 w8 ${id === on ? 'bg-yellow' : ''}" style="line-height:36px;border-top:${id === on ? bd : `1.5px solid ${C.edge}`}">${name}</span></button>`).join('')}</div>`;
  const picks = (w, rows, group) => tray.slip(w, 88, rows.map(([id, icon, tone, label, on]) => `<button type="button" class="btn col ctr w100" role="switch" data-gl="want" data-value="${group}.${id}" aria-checked="${on}" style="height:100%;gap:5px"><span class="row ctr no rel" style="width:44px;height:44px;border-radius:50%;${on ? `background:${C[tone]};border:${bd}` : `background:#fff;border:1.5px dashed ${C.faint}`}">${ic(icon, 24, on ? 'white' : '', on ? 'ink' : 'sub')}${on ? `<span class="abs row ctr bg-yellow b" style="right:-6px;top:-4px;width:19px;height:19px;border-radius:50%">${ic('check', 12)}</span>` : ''}</span><span class="f14 nw lh18 ${on ? 'w8' : 'w6 c-sub'}">${label}</span></button>`));

  const dayOf = (view, share) => view.days.find(day => day.date === share.day) || view.days.find(day => day.today) || view.days[0];
  const clock = view => view.now === null ? new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }).replace(/^0/, '') : G.clock(view.now);
  const lockPhone = (view, share, w, small = false) => Draw.frame(Draw.scaled(Draw.lock(view, dayOf(view, share).date, share.wall, { clock: clock(view), phone: true }), w), w, Math.round(w * 640 / 300), small);
  const poster = (view, share, kind = share.poster) => Draw.poster(view, kind, share.show, share.map);
  const label = (view, share) => `${window.TripLog.features.home.tripSummary.name(state)} ${share.tab === 'lock' ? `${dayOf(view, share).month}.${dayOf(view, share).day} 잠금화면` : share.tab === 'poster' ? '포스터' : '일정표'}`;

  /* The controls under or beside the preview. */
  function options(view, share, w) {
    if (share.tab === 'sheet') return `${title('모양')}${styles(SHEETS.map(([id, name]) => [id, name, mini(Draw.sheets(view, id, share.want)[0], 88, 130)]), share.sheet, 'share-sheet', '일정표 모양')}<div class="mt24">${title('담을 내용')}${picks(w, [['address', 'pin', 'pink', '주소', share.want.address], ['code', 'ticket', 'yellow', '예약번호', share.want.code], ['stay', 'bed', 'lilac', '숙소', share.want.stay]], 'want')}</div>`;
    if (share.tab === 'poster') return `${title('모양')}${styles(POSTERS.map(([id, name]) => [id, name, mini(poster(view, share, id), 88, 130)]), share.poster, 'share-poster', '포스터 모양')}<div class="mt24">${title('담을 내용')}${picks(w, [['faces', 'user', 'pink', '얼굴', share.show.faces], ['dates', 'cal', 'sky', '날짜', share.show.dates], ['times', 'clock', 'yellow', '시간', share.show.times], ['names', 'pin', 'mint', '장소 이름', share.show.names]], 'show')}</div>`;
    const day = dayOf(view, share), few = view.days.length <= 5;
    return `${title('날짜')}<div class="row ${few ? 'btw' : 'gl-swipe-x'}" role="radiogroup" aria-label="잠금화면 날짜" style="gap:${few ? 0 : 8}px;padding-bottom:4px">${view.days.map(row => { const on = row === day; return `<button type="button" class="btn col ctr no ${on ? 'bg-yellow b' : 'bg-white'}" role="radio" data-gl="share-day" data-date="${row.date}" aria-checked="${on}" tabindex="${on ? 0 : -1}" aria-label="${row.month}월 ${row.day}일 ${row.weekday}요일" style="width:${few && w / view.days.length < 66 ? Math.floor(w / view.days.length) - 6 : 64}px;height:62px;border-radius:14px;gap:1px;${on ? `border-width:2.5px;box-shadow:0 3px 0 ${C.ink}` : `border:1.5px solid ${C.edge}`}"><span class="f13 w8 lh18">${row.weekday}</span><span class="disp" style="font-size:20px;line-height:24px">${row.day}</span></button>`; }).join('')}</div><div class="mt24">${title('배경')}${styles(WALLS.map(([id, name]) => [id, name, `<span class="no hid" style="display:block;width:66px;border:2px solid ${C.ink};border-radius:12px;background:#fff">${Draw.scaled(Draw.lock(view, day.date, id, { clock: clock(view) }), 62)}</span>`]), share.wall, 'share-wall', '잠금화면 배경', { h: 160 })}</div>`;
  }
  const waiting = share => share.busy ? ' disabled' : '';
  const main = (view, share) => share.busy === 'main' ? '만드는 중' : share.tab === 'sheet' ? 'PDF 저장' : share.tab === 'lock' ? `${dayOf(view, share).weekday}요일 저장` : '그림 저장';
  const saveButton = (view, share) => button(main(view, share), { icon: 'down2', fill: 'white', attributes: `data-gl="share-save"${waiting(share)}` });
  const shareButton = (share, action = 'share-send') => button(share.busy === 'send' ? '만드는 중' : '공유', { icon: 'share', fill: 'sky', kind: 'white', attributes: `data-gl="${action}"${waiting(share)}` });
  const allButton = (view, share) => button(share.busy === 'all' ? '만드는 중' : `${view.days.length}일 모두`, { icon: 'copy', fill: 'sky', kind: 'white', attributes: `data-gl="share-all"${waiting(share)}` });
  function pager(count, share) {
    if (count < 2) return '';
    const step = (delta, icon, name, off) => `<button type="button" class="btn no gl-step" data-gl="share-page" data-delta="${delta}" aria-label="${name}"${off ? ' disabled' : ''}>${ic(icon, 20)}</button>`;
    return `<div class="row ctr g12 w100" style="margin-top:22px">${step(-1, 'left', '앞 장', share.page <= 0)}<span class="disp" style="font-size:18px" aria-live="polite">${share.page + 1} / ${count}</span>${step(1, 'right', '다음 장', share.page >= count - 1)}</div>`;
  }

  function page(view, layout, share) {
    if (!view.days.length) { return `<div class="gl-head"><h1 class="gl-title" tabindex="-1">저장·공유</h1></div><div class="px16">${K.dashed('여행 날짜 정하기', 'trip-edit-current')}</div>`; }
    const pages = share.tab === 'sheet' ? Draw.sheets(view, share.sheet, share.want) : []; share.page = Math.min(share.page, Math.max(0, pages.length - 1));
    if (layout.desk) return deskPage(view, layout, share, pages);
    const center = Math.min(layout.width, 560), w = center - 32, tabs = `<div class="px16"><div class="gl-seg is-wide" role="tablist" aria-label="저장할 것">${TABS.map(([id, name]) => `<button type="button" class="btn grow" role="tab" data-gl="share-tab" data-value="${id}" aria-selected="${id === share.tab}" tabindex="${id === share.tab ? 0 : -1}">${name}</button>`).join('')}</div></div>`;
    const preview = share.tab === 'sheet' ? paper(pages[share.page], Math.min(334, w - 24)) : share.tab === 'lock' ? lockPhone(view, share, Math.min(272, w - 60)) : paper(poster(view, share), Math.min(244, w - 60));
    const buttons = `<div class="row g10 mt20"><div class="grow">${saveButton(view, share)}</div><div class="no" style="width:${share.tab === 'lock' ? 134 : 124}px">${share.tab === 'lock' ? allButton(view, share) : shareButton(share)}</div></div>${share.tab === 'sheet' ? `<div class="mt12">${button('인쇄', { icon: 'file', fill: 'lilac', kind: 'white', attributes: `data-gl="share-print"${waiting(share)}` })}</div>` : ''}`;
    return `<header class="row g4 gl-back"><button type="button" class="btn no" data-gl="share-close" aria-label="요약으로">${ic('left', 22)}</button><h1 class="gl-page-title grow" tabindex="-1">저장·공유</h1></header>${tabs}<div class="mt16 col rel hid" role="img" aria-label="미리보기" style="align-items:center;padding:24px 0 29px;border-top:${bd};border-bottom:${bd};background:${STAGE[share.tab]}">${preview}</div>${pages.length > 1 ? pager(pages.length, share).replace('margin-top:22px', 'margin-top:12px') : ''}<section class="px16 pt20" style="width:${center}px;margin:0 auto">${options(view, share, w)}${buttons}</section>`;
  }
  // All three side by side on a desk; the chosen one gets the options.
  function deskPage(view, layout, share, pages) {
    const stage = layout.width - 404, k = Math.min(1, (stage - 60 - 34) / 708), first = Draw.sheets(view, share.sheet, share.want), board = poster(view, share), art = {
      sheet: paper(pages[share.page] || first[0], Math.round(372 * k)), lock: lockPhone(view, share, Math.round(158 * k), true), poster: `<div class="no hid" style="max-height:${Math.round(560 * k)}px;padding:0 5px 6px 0">${paper(board, Math.round(Math.min(142, 500 / board.H * 390) * k))}</div>`,
    };
    const choice = ([id, name, icon]) => `<button type="button" class="btn no col" role="radio" data-gl="share-tab" data-value="${id}" aria-checked="${id === share.tab}" tabindex="${id === share.tab ? 0 : -1}" aria-label="${name}" style="align-items:center;gap:20px;${id === share.tab ? '' : 'opacity:.9'}">${art[id]}<span class="row g6 b f17 w8 ${id === share.tab ? 'bg-yellow' : 'bg-white'}" style="height:44px;border-radius:22px;padding:0 18px;${id === share.tab ? `box-shadow:0 3px 0 ${C.ink}` : ''}">${ic(icon, 21, id === share.tab ? 'white' : 'sky')}${name}</span></button>`;
    const w = 355, buttons = `<div class="mt24">${saveButton(view, share)}</div><div class="gl-cols g10 mt12">${share.tab === 'lock' ? allButton(view, share) : button('인쇄', { icon: 'file', fill: 'lilac', kind: 'white', attributes: `data-gl="share-print"${waiting(share)}` })}${shareButton(share)}</div>`;
    return `<div class="gl-head is-desk"><h1 class="gl-title" tabindex="-1">저장·공유</h1><button type="button" class="btn gl-main is-white" data-gl="share-close">${ic('left', 20)}<span>요약</span></button></div><div class="gl-split"><section class="no col" style="width:${stage}px;background:${STAGE.sheet};padding:40px 30px;justify-content:center"><div class="row btw" role="radiogroup" aria-label="저장할 것" style="align-items:flex-end">${TABS.map(choice).join('')}</div>${pager(pages.length, share)}</section><aside class="grow gl-aside" style="padding:28px 24px">${options(view, share, w)}${buttons}</aside></div>`;
  }

  /* The street map for the poster arrives after the page is shown. */
  function mounted(root, view, share) {
    if (share.tab !== 'poster' && !root.querySelector('[data-gl="share-poster"]')) return;
    const key = JSON.stringify([view.id, glance.routes.routesOf(view).points.map(row => [row.lat, row.lon])]);
    if (share.mapKey === key) return; share.mapKey = key;
    glance.routes.still(view, Draw.mapSize).then(map => { if (glance.workspace.ui().share !== share || share.mapKey !== key) return; share.map = map; glance.workspace.render(true); }).catch(() => {});
  }
  // Pictures are made from fresh data, not from what the preview was drawn with.
  async function run(kind, work, done) {
    const share = glance.workspace.ui().share; if (!share || share.busy) return;
    share.busy = kind; glance.workspace.render(true);
    try { const result = await work(glance.workspace.describe(), share); if (result !== 'canceled') showToast(result === 'shared' ? '공유 완료' : done); }
    catch (error) { console.error('TripLOG picture failed', error); showToast('만들지 못함. 다시 시도'); }
    finally { share.busy = ''; if (glance.workspace.ui().share === share) glance.workspace.render(true); }
  }
  const parcel = async (view, share) => {
    const name = Picture.name(label(view, share));
    if (share.tab === 'sheet') return Promise.all(Draw.sheets(view, share.sheet, share.want).map(async (sheet, i, all) => ({ blob: await Picture.png(sheet, 3), file: `${name}${all.length > 1 ? ` ${i + 1}` : ''}.png` })));
    return [{ blob: await Picture.png(share.tab === 'lock' ? Draw.lock(view, dayOf(view, share).date, share.wall) : poster(view, share), share.tab === 'lock' ? 4 : 3), file: `${name}.png` }];
  };
  const files = {
    save: () => run('main', async (view, share) => { const name = Picture.name(label(view, share)); if (share.tab === 'sheet') Picture.save(await Picture.pdf(Draw.sheets(view, share.sheet, share.want), name), `${name}.pdf`); else for (const row of await parcel(view, share)) Picture.save(row.blob, row.file); return 'saved'; }, '저장 완료'),
    send: () => run('send', async (view, share) => {
      // Words travel best as words.
      if (share.tab === 'sheet' && share.sheet === 'text' && navigator.share) { try { await navigator.share({ title: label(view, share), text: words(view, share.want) }); return 'shared'; } catch (error) { if (error?.name === 'AbortError') return 'canceled'; } }
      return Picture.share(await parcel(view, share), label(view, share));
    }, '저장 완료'),
    all: () => run('all', async (view, share) => { const list = []; for (const day of view.days) list.push({ blob: await Picture.png(Draw.lock(view, day.date, share.wall), 4), file: `${Picture.name(`${window.TripLog.features.home.tripSummary.name(state)} ${day.month}.${day.day} 잠금화면`)}.png` }); return Picture.share(list, '잠금화면'); }, '저장 완료'),
    print: () => run('print', async (view, share) => { const sheet = share.tab === 'poster' ? [paged(poster(view, share))] : Draw.sheets(view, share.sheet, share.want); await Picture.print(sheet, label(view, share)); return 'canceled'; }, ''),
  };
  // A poster is taller or shorter than paper, so it is centered on one page.
  const paged = sheet => { const k = Math.min(440 / sheet.W, 622 / sheet.H); return { W: 440, H: 622, html: `<div class="row ctr" style="width:440px;height:622px">${Draw.scaled(sheet, Math.floor(sheet.W * k))}</div>` }; };
  function words(view, want) {
    const base = window.TripLog.features.itinerary.summary.buildCopyText();
    const extra = view.days.flatMap(day => G.marks(day).flatMap(row => { const notes = [want.address && row.item?.location !== row.name ? row.item?.location : '', want.code && row.booking?.reference ? `예약 ${row.booking.reference}` : ''].filter(Boolean); return notes.length ? [`${day.month}.${day.day} ${row.name}: ${notes.join(' · ')}`] : []; }));
    return [base, want.stay && view.stays.length ? view.stays.map(row => `숙소: ${row.title} ${row.nights}박`).join('\n') : '', extra.join('\n')].filter(Boolean).join('\n\n');
  }
  async function sendBoard() {
    const ui = glance.workspace.ui(); if (ui.sending) return;
    ui.sending = true; glance.workspace.render(true);
    try { const view = glance.workspace.describe(), name = Picture.name(`${window.TripLog.features.home.tripSummary.name(state)} 말판`), result = await Picture.share([{ blob: await Picture.png(Draw.poster(view, 'board', start('poster').show)), file: `${name}.png` }], name); if (result !== 'canceled') showToast(result === 'shared' ? '공유 완료' : '그림 저장 완료'); }
    catch (error) { console.error('TripLOG picture failed', error); showToast('만들지 못함. 다시 시도'); }
    finally { ui.sending = false; glance.workspace.render(true); }
  }
  function act(gl, target, ui) {
    const share = ui.share; if (!share || !gl.startsWith('share-') && gl !== 'want') return false;
    const { value, date, delta } = target.dataset;
    switch (gl) {
      case 'share-close': ui.share = null; break;
      case 'share-tab': share.tab = value; share.page = 0; break;
      case 'share-sheet': share.sheet = value; share.page = 0; break;
      case 'share-poster': share.poster = value; break;
      case 'share-wall': share.wall = value; break;
      case 'share-day': share.day = date; break;
      case 'share-page': share.page = Math.max(0, share.page + Number(delta)); break;
      case 'want': { const [group, key] = value.split('.'); share[group][key] = !share[group][key]; share.page = 0; break; }
      case 'share-save': files.save(); return true;
      case 'share-send': files.send(); return true;
      case 'share-all': files.all(); return true;
      case 'share-print': files.print(); return true;
      default: return false;
    }
    glance.workspace.render(true);
    if (gl === 'share-close') document.querySelector('#itinerarySummaryView h1')?.focus({ preventScroll: true });
    return true;
  }
  window.TripLog.register('features.glance.share', { start, page, mounted, act, sendBoard, words });
})();
