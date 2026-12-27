const itineraryCopiesPending = new Set();
const stayBackfillsPending = new Set();
const stayBackfillFailures = new Map();

function canWriteItinerary() {
  if (document.documentElement.dataset.auth !== 'signed-in') return false;
  const record = window.TripLogSyncRepository?.cached(state.id);
  return record?.role !== 'viewer' && !record?.archivedAt;
}

async function copyItineraryImmediately(id) {
  if (itineraryCopiesPending.has(id) || !canWriteItinerary()) return;
  const source = findItineraryItem(id);
  if (!source) return;
  const tripId = state.id, previous = state.itineraryItems;
  const copy = { ...JSON.parse(JSON.stringify(source)), id: createId(), createdAt: Math.max(Date.now(), (Number(source.createdAt) || 0) + 1),
    trans: 'none', transits: [], duration: 0, cost: 0, syncExpense: false };
  for (const key of ['_syncPosition', 'itineraryOrder', 'expenseId', 'linkedReservationId', 'reservationStayDate']) delete copy[key];
  let items = [...previous, copy];
  if (window.TripLogItineraryOrder.rank(source) !== null) items = window.TripLogItineraryOrder.move(items, copy.id, source.id, 'after').items;
  itineraryCopiesPending.add(id);
  try {
    if (!await window.TripLog.persistence.changes.save({ itineraryItems: items }, { title: itineraryPlaceLabel(copy), note: '일정 복사', icon: 'copy', tone: 'sky' }) || state.id !== tripId) return;
    document.querySelector(`#itineraryPage [data-focus="${CSS.escape(copy.id)}"]`)?.focus({ preventScroll: true });
  } finally { itineraryCopiesPending.delete(id); }
}

function backfillReservationStays() {
  const tripId = state.id;
  if (stayBackfillsPending.has(tripId) || !canWriteItinerary() || editingItineraryId) return;
  const model = window.TripLog.features.travelCompanion.model;
  const plan = model.defaultStayItinerary(state);
  if (!plan.addedIds.length) return;
  const signature = window.TripLogSyncModel.signature(plan.itineraryItems.filter(item => plan.addedIds.includes(item.id)));
  if (stayBackfillFailures.get(tripId) === signature) return;
  stayBackfillsPending.add(tripId);
  queueMicrotask(async () => {
    try {
      if (state.id !== tripId || !canWriteItinerary() || editingItineraryId) return;
      const latest = model.defaultStayItinerary(state);
      if (!latest.addedIds.length) return;
      state.itineraryItems = latest.itineraryItems;
      if (!await saveAndRender() && state.id === tripId) {
        const added = new Set(latest.addedIds);
        state.itineraryItems = state.itineraryItems.filter(item => !added.has(item.id));
        stayBackfillFailures.set(tripId, signature);
        render(); window.TripLog.ui.toast.show({ title: '숙소 일정 저장 실패', note: '저장 상태 확인', icon: 'alert', tone: 'yellow' });
      }
    } finally { stayBackfillsPending.delete(tripId); }
  });
}

function syncTransitTotals(item) {
  Object.assign(item, window.TripLog.domain.commands.transitTotals(item));
}

function syncSegmentExpense(item) {
  const result = window.TripLog.domain.commands.transitExpense(state, item, createId);
  Object.assign(item, result.item);
  state.entries = result.entries;
  result.deleted.forEach(id => window.TripLog.persistence.stateStorage.markDeletedEntity("expense", id));
}

window.TripLog.register("features.itinerary.listActions", {
  copyItineraryImmediately,
  backfillReservationStays,
  syncTransitTotals,
});
