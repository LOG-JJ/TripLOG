(() => {
  'use strict';
  // Who is on the trip, who is looking now and what changed last. The roster
  // and the change log come from the server only when a screen asks for them;
  // everything else is already on the device.
  const S = window.TripLog.ui.sketch, K = window.TripLog.ui.kit;
  const collaboration = () => window.TripLog.features.collaboration.tripCollaboration, sync = () => window.TripLog.sync.controller, record = () => window.TripLogSyncRepository.cached(state.id);
  const FRESH = (id = state.id) => ({ id, roster: null, changes: null, at: 0, failed: false });
  let data = FRESH(''), loading = null;
  const presence = new Map(), watchers = new Set();
  const tell = () => { for (const run of watchers) run(); };
  window.addEventListener('triplog:presence', event => { presence.set(event.detail.tripId, Object.values(event.detail.members).flat()); tell(); });

  async function load(force = false) {
    if (data.id !== state.id) data = FRESH();
    if (!record()?.serverId || navigator.onLine === false || loading || !force && Date.now() - data.at < 30000) return;
    const own = data; own.at = Date.now();
    loading = Promise.all([sync().request('members', state.id).then(result => { own.roster = result.members || []; }), sync().request('history', state.id).then(result => { own.changes = result.history || []; })].map(job => job.catch(() => { own.failed = true; })));
    await loading; loading = null;
    if (own === data && own.id === state.id) tell();
  }
  const account = () => collaboration().getCurrentAccount();
  const two = value => String(value).padStart(2, '0');
  // Today's times stand alone; older ones carry their date.
  function stamp(value) {
    const date = new Date(value), now = new Date(); if (!Number.isFinite(date.getTime())) return '';
    const clock = `${two(date.getHours())}:${two(date.getMinutes())}`;
    if (date.toDateString() === now.toDateString()) return clock;
    return `${date.getFullYear() === now.getFullYear() ? '' : `${String(date.getFullYear()).slice(2)}.`}${date.getMonth() + 1}.${date.getDate()} ${clock}`;
  }
  const ago = value => { const minutes = Math.floor((Date.now() - Date.parse(value)) / 60000); return minutes < 1 ? '방금' : minutes < 60 ? `${minutes}분 전` : stamp(value).replace(/^(\d+\.\d+) .*/, '$1'); };
  const toneOf = index => K.toneAt(index);

  // Everyone with an account on this trip, in the order the header counts them.
  function team() {
    if (data.id !== state.id) data = FRESH();
    const all = collaboration().getTripMembers(), saved = state.collaboration?.members || [], me = account()?.id, here = online();
    const people = all.map((person, index) => ({ ...person, face: index, tone: toneOf(index) })).filter((person, index) => index === 0 || saved.some(row => row.id && row.id === person.id));
    return people.map(person => {
      const row = data.roster?.find(entry => entry.user_id === person.id), mine = Boolean(me && person.id === me), last = data.changes?.find(entry => entry.actor_id === person.id);
      const role = person.role === 'owner' ? 'owner' : (row?.role || person.role) === 'viewer' ? 'viewer' : 'editor', active = mine && navigator.onLine !== false && Boolean(record()?.serverId) || here.has(person.id);
      return { ...person, me: mine, role, online: active, state: active ? '접속 중' : last ? ago(last.created_at) : mine ? '나' : '', editable: record()?.role === 'owner' && role !== 'owner' };
    });
  }
  // Names that only take part in the money.
  function names() {
    const members = team();
    return (state.companions || []).map((person, index) => ({ id: person.id, name: person.name, index, spent: Number(person.individualSpent || 0), linked: members.some(member => member.id === (person.userId || person.accountId) || member.email && member.email === person.email) })).filter(row => !row.linked).map(row => ({ ...row, face: Math.max(0, collaboration().getTripMembers().findIndex(member => member.name === row.name && !members.some(known => known.id === member.id))) }));
  }
  const rows = () => (presence.get(state.id) || []).filter(row => row.tripId === state.id);
  const online = () => new Map(rows().map(row => [row.userId, row]));
  const PAGES = { overview: '여행 요약', itinerary: '일정', travel: '여행 중', budget: '지출', settlement: '정산', report: '리포트', settings: '설정' };
  // Companions looking at the trip right now, with what they are doing.
  const looking = () => { const me = account()?.id, people = team(); return [...online().values()].filter(row => row.userId !== me).map(row => ({ id: row.userId, person: people.find(member => member.id === row.userId), note: row.editing ? { itinerary: '일정 편집 중', expense: '지출 편집 중', notes: '메모 작성 중' }[row.editing] || '편집 중' : `${PAGES[row.page] || '여행'} 보는 중`, icon: row.editing ? 'edit' : { budget: 'receipt', settlement: 'coin' }[row.page] || 'cal' })); };

  const KIND = { itinerary: ['일정', 'cal', 'pink'], expense: ['지출', 'receipt', 'yellow'], packing: ['준비물', 'check', 'mint'], participant: ['정산 멤버', 'users', 'sky'], reservation: ['예약', 'ticket', 'sky'], trip: ['여행 정보', 'edit', 'pink'], settings: ['설정', 'gear', 'lilac'], split: ['분담', 'users', 'lilac'], share: ['정산', 'coin', 'lilac'], progress: ['완료 표시', 'check', 'mint'], note_update: ['공동 메모', 'edit', 'yellow'], comment: ['댓글', 'edit', 'sky'] };
  const PART = { 'g:schedule': ['시간', 'clock', 'sky'], 'g:place': ['장소', 'pin', 'pink'], 'g:transit': ['이동', 'train', 'orange'], 'g:voucher': ['티켓', 'ticket', 'mint'], 'g:money': ['금액', 'coin', 'yellow'], 'g:payment': ['결제', 'coin', 'yellow'], 'g:dates': ['기간', 'cal', 'pink'], 'g:destination': ['여행지', 'pin', 'pink'], 'g:currency': ['환율', 'coin', 'yellow'], 'p:memo': ['메모', 'edit', 'yellow'], 'p:description': ['이름', 'edit', 'yellow'], 'p:tripName': ['이름', 'edit', 'yellow'], 'p:category': ['분류', 'edit', 'yellow'], 'p:theme': ['종류', 'edit', 'yellow'], 'p:itineraryOrder': ['순서', 'list', 'sky'] };
  const nameOf = row => { const fields = row?.data || {}; return String(fields['g:place']?.place || fields['p:place'] || fields['p:description'] || fields['p:name'] || fields['p:label'] || fields['p:title'] || '').trim(); };
  const hidden = new Set(['p:createdAt', 'p:updatedAt', 'p:updatedBy', 'p:createdBy']);
  function told(entry, row) {
    const before = (entry.before_changes || []).find(old => old && old.kind === row.kind && old.entity_id === row.entity_id && !old.deleted_at), [kind, icon, tone] = KIND[row.kind] || ['여행', 'edit', 'yellow'], name = nameOf(row) || nameOf(before), what = name || kind;
    if (row.deleted_at) return { title: `${what} 삭제`, name, gone: true, icon: 'trash', tone: 'pink', kind: row.kind, id: row.entity_id };
    if (!before && !['trip', 'settings', 'progress'].includes(row.kind)) return { title: `${what} 추가`, name, icon, tone, kind: row.kind, id: row.entity_id };
    const now = row.data || {}, old = before?.data || {}, changed = [...new Set([...Object.keys(now), ...Object.keys(old)])].filter(key => !hidden.has(key) && JSON.stringify(now[key]) !== JSON.stringify(old[key]));
    const part = before && changed.length === 1 ? PART[changed[0]] : null;
    return { title: `${what}${part ? ` ${part[0]}` : ''} 변경`, name, part: part?.[0] || '', icon: part?.[1] || icon, tone: part?.[2] || tone, kind: row.kind, id: row.entity_id };
  }
  function summary(entry) {
    const list = (entry.changes || []).filter(Boolean), order = ['itinerary', 'expense', 'reservation', 'packing', 'trip'], first = [...list].sort((a, b) => (order.indexOf(a.kind) + 9) % 9 - (order.indexOf(b.kind) + 9) % 9)[0];
    if (!first) return null;
    const said = told(entry, first), people = team(), who = people.find(person => person.id === entry.actor_id);
    return { ...said, title: list.length > 1 && !/삭제$/.test(said.title) ? said.title : `${said.title}${list.length > 1 ? ` 외 ${list.length - 1}` : ''}`, who: who?.name || '동행', face: who?.face, at: stamp(entry.created_at), created: Date.parse(entry.created_at) || 0, actor: entry.actor_id, sequence: entry.sequence };
  }
  const recent = count => (data.id === state.id && data.changes || []).slice(0, count).map(summary).filter(Boolean);
  const me = () => { const list = team(), found = list.find(person => person.me), person = found || { ...list[0], face: 0, tone: toneOf(0) }; return { ...person, name: account()?.displayName || person?.name || '나', email: account()?.email || '' }; };
  window.TripLog.register('features.settings.people', { load, team, names, me, looking, recent, summary, stamp, ago, watch: run => { watchers.add(run); return () => watchers.delete(run); }, ready: () => data.id === state.id && Boolean(data.changes), online: () => navigator.onLine !== false });
})();
