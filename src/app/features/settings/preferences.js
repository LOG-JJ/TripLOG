(() => {
  'use strict';
  // Choices that belong to this device, one set per account.
  const FRESH = Object.freeze({ depart: true, night: true, lockDepart: true, lockTicket: true, lockLocker: false });
  let key = '', own = { ...FRESH };
  const scope = () => `prefs:${window.TripLog.sync.controller.getAccount()?.id || 'device'}`;
  async function load() {
    const at = scope(); if (key === at) return own; key = at; own = { ...FRESH };
    const saved = await window.TripLogSyncRepository?.personal?.(at).catch(() => null);
    if (key === at && saved && typeof saved === 'object') own = { ...own, ...saved };
    return own;
  }
  async function set(name, value) {
    if (!(name in FRESH)) return false;
    await load(); own = { ...own, [name]: Boolean(value) };
    try { await window.TripLogSyncRepository?.personal?.(key, own); return true; } catch (_) { window.TripLog.ui.toast.show({ title: '저장 실패', note: '이 기기 저장 공간 확인', icon: 'alert', tone: 'yellow' }); return false; }
  }
  window.TripLog.register('features.settings.preferences', { load, set, get: name => own[name] });
})();
