(() => {
  'use strict';
  // One notice at a time, drawn as a slip. A dialog in front keeps it inside.
  const S = window.TripLog.ui.sketch, E = window.TripLog.ui.empty;
  let node = null, timer = 0, run = null, serial = 0;
  function guess(message) {
    if (/못했|못 찾음|실패|확인해|올바르|없어|없음|다시 |않았|먼저|불가|초과|변경됨|(?:입력|선택|확인|정하기)$/.test(message)) return { icon: 'alert', tone: 'yellow' };
    if (/보관|대기|오프라인|연결/.test(message)) return { icon: 'cloudoff', tone: 'orange' };
    if (/삭제|지웠|비웠/.test(message)) return { icon: 'trash', tone: 'pink' };
    return { icon: 'check', tone: 'mint' };
  }
  function element() {
    if (node) return node;
    node = document.createElement('div'); node.className = 'toss-toast sk sk-toast'; node.setAttribute('role', 'status'); node.setAttribute('aria-live', 'polite');
    node.addEventListener('click', event => { if (!event.target.closest('[data-toast-act]')) return; const action = run; hide(); action?.(); });
    return node;
  }
  const follow = () => [...document.querySelectorAll('dialog[open]')].pop();
  function hide() { clearTimeout(timer); run = null; node?.classList.remove('show'); }
  // { title, note, icon, tone, face, act: { label, icon, fill, run }, undo, time }
  function show(options) {
    const row = typeof options === 'string' ? { title: options } : options, box = element(), dialogs = document.querySelectorAll('dialog[open]'), host = dialogs[dialogs.length - 1] || document.body, time = row.time || (row.undo ? 8000 : row.act ? 6000 : 2600);
    host.append(box); clearTimeout(timer);
    // A notice outlives the dialog it was shown over.
    if (host !== document.body) host.addEventListener('close', () => { if (box.parentNode === host) (follow() || document.body).append(box); }, { once: true });
    const act = row.undo ? { label: row.undoLabel || '취소', at: 'data-toast-act' } : row.act ? { ...row.act, at: 'data-toast-act' } : null, w = Math.min(380, document.documentElement.clientWidth - 32), key = ++serial;
    run = row.undo || row.act?.run || null;
    box.skDrawn = ''; S.paint(box, E.toast(w, { ...guess(row.title), ...row, act, left: row.undo ? 1 : 0 }));
    box.style.setProperty('--toast-time', `${time}ms`);
    box.classList.remove('show'); void box.offsetWidth; box.classList.add('show');
    timer = setTimeout(() => { if (key === serial) hide(); }, time);
  }
  window.TripLog.register('ui.toast', { show, hide });
})();
function showToast(message) { window.TripLog.ui.toast.show(message); }
