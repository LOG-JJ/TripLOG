(() => {
  'use strict';

  // Keep destructive copy together so every entry point describes the same effect.
  const presets = {
    itinerary: { title: '일정 삭제' },
    'itinerary-linked': { title: '일정 삭제', message: '연결된 지출도 함께 삭제' },
    expense: { title: '지출 삭제' },
    reservation: { title: '예약 삭제', message: '연결된 일정과 지출은 유지' },
    history: { title: '저장 기록 삭제', message: '현재 여행은 유지' },
    draft: { title: '초안 삭제', message: '저장하지 않은 내용 삭제' },
    packing: { title: '준비물 삭제' },
    'packing-reset': { title: '기본 목록으로 변경', message: '추가한 준비물과 체크 상태 삭제', confirmLabel: '초기화', icon: 'arrow-clockwise' },
    comment: { title: '댓글 삭제', message: '동행에게도 삭제' },
    companion: { title: '정산 멤버 삭제', message: '추가 지출과 분담 설정도 삭제', icon: 'user-minus' },
    member: { title: '멤버 내보내기', message: '여행 접근 권한 해제, 이미 받은 사본은 유지', confirmLabel: '내보내기', icon: 'user-minus' },
    leave: { title: '여행 나가기', message: '미전송 내용과 복구 사본은 기기에 유지', confirmLabel: '나가기', icon: 'sign-out' },
    'map-key': { title: '지도 API 키 삭제', subject: 'Google 지도', message: 'Google 좌표 검색 꺼짐' },
    reset: { title: '저장 기록 초기화', message: '저장 기록 모두 삭제, 기존 여행을 남기고 새 여행 생성', confirmLabel: '초기화', icon: 'arrow-clockwise' },
  };
  let dialog, pending;

  function setup() {
    if (dialog) return;
    dialog = window.TripLog.ui.dialog.create({
      id: 'rdConfirm', className: 'rd-dialog tl-confirm', dismissOutside: true,
      fallbackFocus: () => document.getElementById('rdMenuButton'),
      markup: `<div class="tl-confirm-main"><span class="tl-confirm-symbol" aria-hidden="true"><i id="rdConfirmIcon" class="ph ph-trash"></i></span><div class="tl-confirm-content"><h2 id="rdConfirmTitle"></h2><div id="rdConfirmMessage"><p id="rdConfirmSubject" hidden></p><p id="rdConfirmDescription" hidden></p></div></div></div><div class="tl-confirm-actions"><button type="button" id="rdConfirmCancel">취소</button><button type="button" id="rdConfirmAccept" data-rd-action="confirm-accept">삭제</button></div>`,
      onClose: () => {
        if (dialog.open) return; // Already asking the next question.
        const resolve = pending; pending = null;
        resolve?.(dialog.returnValue === 'confirm');
      },
    });
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.querySelector('#rdConfirmCancel').addEventListener('click', () => dialog.close('cancel'));
    dialog.querySelector('#rdConfirmAccept').addEventListener('click', () => dialog.close('confirm'));
    // Escape dismisses only this confirmation, including over older overlay editors.
    dialog.addEventListener('keydown', event => { if (event.key === 'Escape') event.stopPropagation(); });
    dialog.addEventListener('cancel', event => { event.preventDefault(); event.stopPropagation(); dialog.close('cancel'); });
  }

  function ask(options = {}) {
    setup();
    if (dialog.open) return Promise.resolve(false);
    if (pending) { const answered = pending; pending = null; answered(dialog.returnValue === 'confirm'); }
    if (typeof options === 'string') options = { message: options };
    const preset = presets[options.kind];
    const values = { title: '확인', subject: '', message: '', confirmLabel: preset ? '삭제' : '확인', tone: preset ? 'danger' : 'neutral', ...preset, ...options };
    dialog.querySelector('#rdConfirmTitle').textContent = values.title;
    for (const [id, value] of [['rdConfirmSubject', values.subject], ['rdConfirmDescription', values.message]]) {
      const node = dialog.querySelector(`#${id}`);
      node.textContent = String(value || ''); node.hidden = !value;
    }
    const subject = dialog.querySelector('#rdConfirmSubject');
    subject.removeAttribute('tabindex');
    const message = dialog.querySelector('#rdConfirmMessage');
    message.hidden = !values.subject && !values.message;
    if (message.hidden) dialog.removeAttribute('aria-describedby');
    else dialog.setAttribute('aria-describedby', 'rdConfirmMessage');
    dialog.dataset.tone = values.tone;
    dialog.dataset.kind = values.kind || 'confirmation';
    dialog.querySelector('#rdConfirmIcon').className = `ph ph-${preset?.icon || (values.tone === 'danger' ? 'trash' : 'question')}`;
    dialog.querySelector('#rdConfirmAccept').textContent = values.confirmLabel;
    dialog.returnValue = '';
    return new Promise(resolve => {
      pending = resolve;
      window.TripLog.ui.dialog.open(dialog, { focusTitle: false });
      if (subject.scrollHeight > subject.clientHeight + 1) subject.tabIndex = 0;
      dialog.querySelector('#rdConfirmCancel').focus({ preventScroll: true });
    });
  }

  window.TripLog.register('ui.confirmation', { setup, ask, kinds: () => Object.keys(presets) });
})();
