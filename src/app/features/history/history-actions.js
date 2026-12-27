async function restoreSnapshot(snapshot) {
  // Fields this version does not know stay as they were saved.
  const nextState = { ...window.TripLogSyncModel.clone(snapshot), ...normalizeSnapshot(snapshot) };
  if (window.TripLogSyncModel) {
    nextState.id = window.TripLogSyncModel.uuid();
    nextState.tripName = `${nextState.tripName || "여행"} (복원 사본)`;
    nextState.collaboration = normalizeCollaborationSettings({ ownerId: window.TripLog.sync.controller.engine.status().accountId, privacy: snapshot?.collaboration?.privacy });
  }
  editingId = null;
  editingItineraryId = null;
  // A restore creates a separate trip; pending edits on the original remain intact.
  await window.TripLog.persistence.stateStorage.importSharedTripSnapshot(nextState, { makeActive: true });
  state.selectedDate = nextState.selectedDate;
  state.selectedItineraryDate = nextState.selectedItineraryDate;
  state.selectedItineraryId = nextState.selectedItineraryId;
  if (!await saveStateSilently()) return false;
  render();
  return true;
}

function normalizeSnapshot(snapshot) {
  const travelMode = snapshot?.travelMode === "overseas" ? "overseas" : "domestic";
  const preferredCurrency = currencies.find((currency) => currency.code === snapshot?.currencyCode) || currencies[0];
  const snapshotTripName =
    typeof snapshot?.tripName === "string" && !isLegacyDefaultTripName(snapshot.tripName) ? snapshot.tripName : "";
  const restoredTripId = snapshot?.id || state.id || getActiveTripId() || "trip_default";
  return {
    id: restoredTripId,
    tripName: snapshotTripName,
    country: snapshot?.country || (travelMode === "domestic" ? "대한민국" : ""),
    countryCode: String(snapshot?.countryCode || (travelMode === "domestic" ? "KR" : "")).toUpperCase(),
    city: snapshot?.city || "",
    travelMode,
    theme: normalizeThemeName(snapshot?.theme || state.theme),
    currencyCode: preferredCurrency.code,
    currencySymbol: snapshot?.currencySymbol || preferredCurrency.symbol,
    currencyUnit: snapshot?.currencyUnit || preferredCurrency.unit,
    exchangeBase: Number(snapshot?.exchangeBase || preferredCurrency.rateBase || 1),
    exchangeRate: Number(snapshot?.exchangeRate || getDefaultExchangeRateForCurrency(preferredCurrency.code)),
    startDate: snapshot?.startDate || "2026-06-09",
    endDate: snapshot?.endDate || snapshot?.startDate || "2026-06-09",
    selectedDate: snapshot?.selectedDate || snapshot?.startDate || "2026-06-09",
    selectedItineraryDate: snapshot?.selectedItineraryDate || snapshot?.selectedDate || snapshot?.startDate || "2026-06-09",
    selectedItineraryId: snapshot?.selectedItineraryId || "",
    totalBudget: Number(snapshot?.totalBudget || 0),
    entries: Array.isArray(snapshot?.entries) ? snapshot.entries : [],
    itineraryItems: Array.isArray(snapshot?.itineraryItems) ? snapshot.itineraryItems : [],
    travelCompanion: normalizeTravelCompanion(snapshot?.travelCompanion, snapshot?.itineraryItems || []),
    packingList: Array.isArray(snapshot?.packingList) ? snapshot.packingList : getDefaultPackingList(),
    companions: Array.isArray(snapshot?.companions) ? snapshot.companions : [],
    settlement: normalizeSettlementSettings(snapshot?.settlement),
    collaboration: normalizeCollaborationSettings(snapshot?.collaboration),
    ...(snapshot?._syncRecovery ? { _syncRecovery: window.TripLogSyncModel.clone(snapshot._syncRecovery) } : {}),
  };
}

window.TripLog.register("features.history.actions", {
  restoreSnapshot,
  normalizeSnapshot,
});
