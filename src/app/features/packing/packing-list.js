// Checking an item goes through the shared command, and is undone when it cannot be stored.
window.TripLog.register("features.packing.list", {
  async setChecked(id, checked) {
    const tripId = state.id, previous = state.packingList;
    const next = window.TripLog.domain.commands.mutate(state, 'packing', 'check', { id, checked });
    state.packingList = next.packingList;
    if (!await saveAndRender()) {
      if (state.id === tripId) { state.packingList = window.TripLogSyncRepository.cached(tripId)?.snapshot.packingList || previous; render(); }
      throw new Error('준비물 저장 실패. 다시 시도');
    }
  },
});
