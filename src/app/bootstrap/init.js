function setupMoneyNumberInputs() {
  setupCommaNumberInputs([els.settingsExchangeRateInput], { allowDecimal: true, maxFractionDigits: 4 });
}

function init() {
  els.tripNameInput.value = state.tripName;
  els.startDateInput.value = state.startDate;
  els.endDateInput.value = state.endDate;
  setupMoneyNumberInputs();

  els.tripNameInput.addEventListener("input", () => {
    if (window.TripLog.features.redesign?.workspace?.isTripEditing?.()) return;
    state.tripName = els.tripNameInput.value;
    saveAndRender();
  });

  els.startDateInput.addEventListener("change", () => {
    if (!window.TripLog.features.redesign?.workspace?.isTripEditing?.()) updateTripDate("startDate", els.startDateInput.value);
  });
  els.endDateInput.addEventListener("change", () => {
    if (!window.TripLog.features.redesign?.workspace?.isTripEditing?.()) updateTripDate("endDate", els.endDateInput.value);
  });
  els.settingsCurrencySelect.addEventListener("change", () => {
    syncExpenseCurrencyFromSettings();
    syncCustomSelect(els.settingsCurrencySelect);
    saveAndRender();
  });
  els.settingsExchangeRateInput.addEventListener("input", () => {
    syncExpenseExchangeRateFromSettings();
    renderCurrencySettingsSummary();
    saveStateSilently();
  });
  if (typeof setupMapGeocodingSettings === "function") {
    setupMapGeocodingSettings();
  }
  window.TripLog.features?.collaboration?.tripCollaboration?.setupTripCollaboration?.();
  els.settingsImportJsonInput?.addEventListener("change", handleImportHistoryJson);
  initNavigationEvents();

  els.sampleButton.addEventListener("click", loadSampleData);
  els.resetButton.addEventListener("click", resetAll);
  setupCustomDatePicker(els.startDateInput);
  setupCustomDatePicker(els.endDateInput);
  setupCustomSelect(els.settingsCurrencySelect);
  window.TripLog.features.itinerary.workspace.setup();
  window.TripLog.features.redesign.workspace.setup();
  window.TripLog.features.travelCompanion.workspace.setup();
  window.TripLog.ui.formControls.setup();
  refreshHistoryRecordsFromDb();
  window.TripLog.features.settings.departure.start();
  render();
  window.TripLog.features.settings.widgets.start();
}

window.TripLog.register("bootstrap.init", {
  init,
});
