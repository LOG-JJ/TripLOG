const expenseDeletionsPending = new Set();
async function deleteEntry(id) {
  const tripId = state.id, operation = `${tripId}:${id}`;
  if (!findEntry(id) || expenseDeletionsPending.has(operation)) return false;
  expenseDeletionsPending.add(operation);
  const previous = { entries: state.entries, items: state.itineraryItems };
  try {
    window.TripLog.persistence.stateStorage.markDeletedEntity("expense", id);
    state.entries = state.entries.filter((entry) => entry.id !== id);
    state.itineraryItems = state.itineraryItems.map(item => item.expenseId === id ? { ...item, expenseId: null, syncExpense: false } : item);
    if (!await saveAndRender()) {
      if (state.id === tripId) { state.entries = previous.entries; state.itineraryItems = previous.items; render(); }
      showToast({ title: '삭제 실패', note: '지출 유지, 다시 시도', icon: 'alert', tone: 'yellow' }); return false;
    }
    if (window.TripLogSyncRepository?.cached(tripId)?.snapshot.entries.some(entry => entry.id === id)) {
      showToast({ title: '삭제 안 됨', note: '다른 변경과 겹침', icon: 'alert', tone: 'yellow' }); return false;
    }
    await window.TripLog.sync.drafts?.clear('expenseForm', tripId, id);
    if (state.id === tripId && editingId === id) window.TripLog.features.expenses.sheet.reset();
    return true;
  } finally { expenseDeletionsPending.delete(operation); }
}

function findEntry(id) {
  return state.entries.find((entry) => entry.id === id);
}

function calculateTotals() { return window.TripLog.shared.travelCosts.summarize(state); }

window.TripLog.register("features.expenses.entryActions", {
  deleteEntry,
  findEntry,
  calculateTotals,
});
