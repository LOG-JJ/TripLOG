// The plan being written. It lives here, not in form controls, so the screens
// can redraw freely and a half-written plan can be put away and taken up again.
let itineraryDraft = null;
let itinerarySubmissionPending = false;
const itineraryDeletionsPending = new Set();
const itineraryDraftFields = { place: 'itineraryPlaceInput', location: 'itineraryLocationInput', date: 'itineraryDaySelect', time: 'itineraryTimeInput', endTime: 'itineraryEndTimeInput',
  theme: 'itineraryThemeSelect', themeSubtype: 'itinerarySubtypeSelect', memo: 'itineraryMemoInput', voucherName: 'itineraryVoucherName', voucherCode: 'itineraryVoucherCode' };
const placeCandidateKeys = ['id', 'place', 'location', 'mapQuery', 'lat', 'lon', 'source', 'precision', 'placeId', 'coordinateSource', 'coordinateSignature', 'coordinatePrecision', 'coordinateAddress', 'googlePlaceId'];

function newItineraryDraft(values = {}) {
  return { tripId: state.id, id: null, copying: false, wish: false, date: '', time: '', endTime: '', theme: 'sightseeing', themeSubtype: '', place: '', location: '', memo: '',
    voucherName: '', voucherCode: '', voucherFile: null, voucherFileName: null, candidate: null, initialCandidate: null, touched: false, ...values };
}
function draftOfItem(item, { copy = false } = {}) {
  const candidate = item.place ? { ...item, source: item.coordinateSource || '' } : null;
  return newItineraryDraft({ id: copy ? null : item.id, copying: copy, wish: !item.date, date: item.date || '', time: item.time || '', endTime: item.endTime || '', theme: item.theme || 'sightseeing', themeSubtype: item.themeSubtype || '',
    place: item.place || '', location: item.location || '', memo: item.memo || '', voucherName: item.voucherName || '', voucherCode: item.voucherCode || '', voucherFile: item.voucherFile || null, voucherFileName: item.voucherFileName || null, candidate, initialCandidate: candidate });
}
// What is kept for later: the same shape older versions wrote.
function itineraryDraftSnapshot() {
  const draft = itineraryDraft; if (!draft) return null;
  return { fields: Object.fromEntries(Object.entries(itineraryDraftFields).map(([key, id]) => [id, { value: draft[key], checked: false }])), voucherFile: draft.voucherFile, voucherFileName: draft.voucherFileName, wish: draft.wish,
    placeCandidate: draft.candidate && Object.fromEntries(placeCandidateKeys.filter(key => Object.hasOwn(draft.candidate, key)).map(key => [key, draft.candidate[key]])) };
}
function draftFromSnapshot(saved) {
  const values = Object.fromEntries(Object.entries(itineraryDraftFields).map(([key, id]) => [key, String((typeof saved.fields?.[id] === 'object' ? saved.fields[id]?.value : saved.fields?.[id]) ?? '')]));
  const days = getTripDays().map(day => day.date);
  return newItineraryDraft({ ...values, theme: window.TripLog.shared.itineraryArt.subtypes(values.theme).length ? values.theme : 'sightseeing', date: days.includes(values.date) ? values.date : '', wish: Boolean(saved.wish),
    voucherFile: saved.voucherFile || null, voucherFileName: saved.voucherFileName || null, candidate: saved.placeCandidate?.place === values.place ? saved.placeCandidate : null, touched: true });
}

async function saveItineraryDraft(draft = itineraryDraft) {
  if (!draft || itinerarySubmissionPending || draft.tripId !== state.id) return false;
  const place = draft.place.trim(), location = draft.location.trim() || place;
  if (!place) return false;
  if (draft.date ? !getTripDays().some(day => day.date === draft.date) : !draft.wish) return false;
  itinerarySubmissionPending = true;
  try {
    const submittedTrip = state.id, id = draft.id || createId(), existingItem = draft.id ? findItineraryItem(draft.id) : null;
    // Someone else removed it while it was being edited: keep the writing as a new plan.
    const theme = draft.theme || 'sightseeing', candidate = draft.candidate;
    // A place edit must preserve the incoming travel recorded in its own editor.
    const trans = existingItem?.transits?.[0]?.trans || existingItem?.trans || 'none';
    const transits = Array.isArray(existingItem?.transits) ? existingItem.transits
      : [{ trans, duration: Number(existingItem?.duration) || 0, cost: Number(existingItem?.cost) || 0, memo: '' }];
    const sum = key => transits.reduce((acc, segment) => acc + (Number(segment[key]) || 0), 0);
    const candidateSelected = candidate && candidate.place === place, candidateHasCoords = candidateSelected && Boolean(getItemLatLng(candidate));
    const existingPlaceUnchanged = existingItem?.place === place && (existingItem.location || existingItem.place) === location;
    const existingCoordsStillValid = existingItem && !candidateSelected && existingPlaceUnchanged && hasMatchingCoordinateSignature(existingItem);
    const item = {
      ...existingItem, id, date: draft.date, time: draft.time, endTime: draft.endTime, place, location,
      mapQuery: candidateSelected ? (candidate.mapQuery || '') : (existingPlaceUnchanged ? existingItem.mapQuery || '' : ''),
      memo: draft.memo.trim(), theme, themeSubtype: draft.themeSubtype, trans, transits,
      voucherName: draft.voucherName.trim(), voucherCode: draft.voucherCode.trim(), voucherFile: draft.voucherFile, voucherFileName: draft.voucherFileName,
      duration: sum('duration'), cost: sum('cost'), syncExpense: existingItem ? existingItem.syncExpense !== false : true, expenseId: existingItem ? existingItem.expenseId : null,
      lat: candidateHasCoords ? candidate.lat : (existingCoordsStillValid ? existingItem.lat : undefined), lon: candidateHasCoords ? candidate.lon : (existingCoordsStillValid ? existingItem.lon : undefined),
      coordinateSource: '', coordinateSignature: '', coordinatePrecision: '', coordinateAddress: '', googlePlaceId: '', createdAt: existingItem ? existingItem.createdAt : Date.now(),
    };
    if (!window.TripLog.shared.itineraryArt.subtype(item)) delete item.themeSubtype;
    // Transport bookings belong to the reservation wallet. A generic schedule
    // edit preserves existing booking metadata and never creates a new booking.
    if (existingItem?.reservationStayDate && (item.date !== existingItem.date || theme !== 'lodging')) { delete item.reservationStayDate; delete item.linkedReservationId; }
    if (candidateSelected) {
      item.coordinateSource = candidate.source || '';
      item.coordinatePrecision = candidate.precision || '';
      item.coordinateAddress = candidate.location || '';
      item.googlePlaceId = isGoogleSearchOnlyItem(candidate) ? '' : candidate.placeId || candidate.googlePlaceId || '';
    }
    if (isValidLatLng(parseFloat(item.lat), parseFloat(item.lon))) {
      const from = candidateHasCoords ? { source: candidate.source, precision: candidate.precision, address: candidate.location, place: candidate.placeId || candidate.googlePlaceId } : { source: existingItem.coordinateSource, precision: existingItem.coordinatePrecision, address: existingItem.coordinateAddress, place: existingItem.googlePlaceId };
      item.coordinateSignature = buildItemCoordinateSignature(item);
      item.coordinateSource = from.source || ''; item.coordinatePrecision = from.precision || ''; item.coordinateAddress = from.address || ''; item.googlePlaceId = from.place || '';
    }
    if (existingItem) {
      // Opening the editor or saving an unrelated field must not turn display
      // defaults into new writes.
      const unchanged = ['time', 'endTime', 'memo', 'themeSubtype', 'voucherName', 'voucherCode', 'voucherFile', 'voucherFileName'].filter(key => String(item[key] ?? '') === String(existingItem[key] ?? ''));
      if (theme === (existingItem.theme || 'sightseeing')) unchanged.push('theme');
      if (existingPlaceUnchanged && (!candidateSelected || candidate === draft.initialCandidate)) unchanged.push('place', 'location', 'lat', 'lon', 'mapQuery', 'coordinateSource', 'coordinateSignature', 'coordinatePrecision', 'coordinateAddress', 'googlePlaceId');
      unchanged.push('trans', 'transits', 'duration', 'cost', 'syncExpense', 'expenseId');
      for (const key of unchanged) if (Object.hasOwn(existingItem, key)) item[key] = existingItem[key]; else delete item[key];
    }
    const patch = {};
    // Place edits update the linked description/date, never the money or the
    // incoming transit settings owned by the separate movement editor.
    const latestItem = existingItem && (window.TripLogSyncRepository?.cached(submittedTrip)?.snapshot.itineraryItems.find(entry => entry.id === id) || existingItem);
    if (latestItem?.expenseId && (place !== existingItem.place || item.date !== existingItem.date)) {
      const labels = { walk: '도보', car: '차량', train: '기차', bus: '버스', flight: '비행', etc: '비행', none: '이동' };
      const description = `${item.place} 이동 경비 (${getItineraryTransits(latestItem).map(segment => labels[segment.trans] || '이동').join('+')})`;
      patch.entries = state.entries.map(entry => entry.id === latestItem.expenseId ? { ...entry, ...(item.date !== existingItem.date ? { date: item.date } : {}), ...(place !== existingItem.place ? { description } : {}) } : entry);
    }
    patch.itineraryItems = existingItem ? state.itineraryItems.map(entry => entry.id === id ? item : entry) : [...state.itineraryItems, item];
    if (item.date) { state.selectedItineraryDate = item.date; state.lastActiveItineraryDate = item.date; }
    state.selectedItineraryId = item.id;
    const saved = await window.TripLog.persistence.changes.save(patch, { title: place, note: existingItem ? (item.date ? '일정 저장' : '담아 둔 곳 저장') : draft.copying ? '일정 복사' : item.date ? '일정 추가' : '담아 둠' });
    if (!saved || state.id !== submittedTrip) return false;
    await window.TripLog.sync.drafts?.clear('itineraryForm', submittedTrip, draft.id);
    return item;
  } finally { itinerarySubmissionPending = false; }
}

function startItineraryEdit(item, { copy = false } = {}) {
  if (!item) return;
  if (item.date) { state.selectedItineraryDate = item.date; state.lastActiveItineraryDate = item.date; }
  state.selectedItineraryId = item.id;
  window.TripLog.features.itinerary.editor.open(draftOfItem(item, { copy }));
}
function clearItineraryEditMode() { itineraryDraft = null; editingItineraryId = null; }

async function deleteItineraryItem(id) {
  const tripId = state.id, operation = `${tripId}:${id}`, item = findItineraryItem(id);
  if (!item || itineraryDeletionsPending.has(operation)) return false;
  itineraryDeletionsPending.add(operation);
  try {
    const patch = { itineraryItems: state.itineraryItems.filter(row => row.id !== id) };
    if (item.expenseId) patch.entries = state.entries.filter(entry => entry.id !== item.expenseId);
    if (state.selectedItineraryId === id) state.selectedItineraryId = patch.itineraryItems[0]?.id || '';
    if (!await window.TripLog.persistence.changes.save(patch, { title: itineraryPlaceLabel(item), note: item.date ? '일정 삭제' : '담아 둔 곳 삭제', icon: 'trash', tone: 'pink' })) return false;
    if (window.TripLogSyncRepository?.cached(tripId)?.snapshot.itineraryItems.some(row => row.id === id)) return false;
    await window.TripLog.sync.drafts?.clear('itineraryForm', tripId, id);
    return true;
  } finally { itineraryDeletionsPending.delete(operation); }
}

function findItineraryItem(id) {
  return state.itineraryItems.find((item) => item.id === id);
}

window.TripLog.register("features.itinerary.form", {
  newItineraryDraft,
  draftOfItem,
  itineraryDraftSnapshot,
  draftFromSnapshot,
  saveItineraryDraft,
  startItineraryEdit,
  clearItineraryEditMode,
  deleteItineraryItem,
  findItineraryItem,
});
