let exchangeRateFetchToken = 0;

function syncExpenseCurrencyFromSettings() {
  if (!els.settingsCurrencySelect) return;
  if (els.settingsCurrencySelect.value === state.currencyCode) {
    syncExchangeRateInputsFromState();
    return;
  }
  exchangeRateFetchToken++;
  const currency = setPreferredCurrency(els.settingsCurrencySelect.value);
  state.exchangeRate = getDefaultExchangeRateForCurrency(currency.code);
  state.exchangeRateSource = "기본값";
  state.exchangeRateUpdatedAt = "";
  state.currencyAutoMatchedCountryCode = getCurrentCurrencyMatchCountryKey();
  syncExchangeRateInputsFromState();
  requestLatestExchangeRateForCurrency(currency, { reason: "manual" });
}

function syncCurrencyControlsFromPreferred() {
  if (!els.settingsCurrencySelect) return;
  const currency = setPreferredCurrency(getPreferredCurrencyMeta().code);
  if (!state.exchangeRate) {
    state.exchangeRate = getDefaultExchangeRateForCurrency(currency.code);
    state.exchangeRateSource = "기본값";
  }
  if (els.settingsCurrencySelect.querySelector(`option[value="${currency.code}"]`)) {
    els.settingsCurrencySelect.value = currency.code;
    syncCustomSelect(els.settingsCurrencySelect);
  }
  syncExchangeRateInputsFromState();
}

function syncExpenseExchangeRateFromSettings() {
  if (!els.settingsExchangeRateInput) return;
  if (isWonCurrency(state.currencyCode)) return;
  const rate = parseFormattedNumber(els.settingsExchangeRateInput.value);
  if (!Number.isFinite(rate) || rate <= 0) {
    els.settingsExchangeRateInput.setCustomValidity("환율을 0보다 크게 입력");
    return;
  }
  els.settingsExchangeRateInput.setCustomValidity("");
  exchangeRateFetchToken++;
  state.exchangeRate = rate;
  state.exchangeRateSource = "수동 입력";
  state.exchangeRateUpdatedAt = "";
  state.currencyAutoMatchedCountryCode = getCurrentCurrencyMatchCountryKey();
}

// Keeps the trip's currency in step with where the trip goes.
function syncTripCurrency() {
  if (state.travelMode === "overseas") {
    autoMatchCurrencyFromCountry();
    syncCurrencyControlsFromPreferred();
  } else {
    setPreferredCurrency("KRW");
    state.exchangeRate = 1;
    state.exchangeRateSource = "국내 원화";
    state.currencyAutoMatchedCountryCode = "KR";
    if (els.settingsCurrencySelect?.querySelector('option[value="KRW"]')) els.settingsCurrencySelect.value = "KRW";
    syncExchangeRateInputsFromState();
  }
  renderCurrencySettingsSummary();
  syncCustomSelect(els.settingsCurrencySelect, { rebuild: true });
}

function getCurrentCurrencyMatchCountryKey() {
  return state.travelMode === "overseas"
    ? String(state.countryCode || state.country || "").trim().toUpperCase()
    : "KR";
}

function autoMatchCurrencyFromCountry({ force = false } = {}) {
  const countryKey = getCurrentCurrencyMatchCountryKey();
  if (!force && state.currencyAutoMatchedCountryCode === countryKey && state.currencyCode) {
    const currency = getCurrencyMeta(state.currencyCode);
    if (state.travelMode === "overseas" && !isWonCurrency(currency) && !state.exchangeRateUpdatedAt) {
      requestLatestExchangeRateForCurrency(currency, { reason: "auto" });
    }
    return getCurrencyMeta(state.currencyCode);
  }

  const currency = getCurrencyMeta(getCurrencyCodeForCountry(state.countryCode, state.travelMode));
  setPreferredCurrency(currency.code);
  state.exchangeRate = getDefaultExchangeRateForCurrency(currency.code);
  state.exchangeRateSource = state.travelMode === "overseas" ? "국가 기본값" : "국내 원화";
  state.exchangeRateUpdatedAt = "";
  state.currencyAutoMatchedCountryCode = countryKey;
  syncCurrencyControlsFromPreferred();
  if (state.travelMode === "overseas") requestLatestExchangeRateForCurrency(currency, { reason: "auto" });
  return currency;
}

function syncExchangeRateInputsFromState() {
  const currency = getCurrencyMeta(state.currencyCode || els.settingsCurrencySelect?.value || "JPY");
  const rate = isWonCurrency(currency) ? 1 : Number(state.exchangeRate || getDefaultExchangeRateForCurrency(currency.code));
  if (els.settingsExchangeRateInput) setCommaNumberInputValue(els.settingsExchangeRateInput, rate);
}

function requestLatestExchangeRateForCurrency(currency = getCurrencyMeta(state.currencyCode), { reason = "auto" } = {}) {
  if (state.exchangeRateSource === "수동 입력" || state.travelMode !== "overseas" || isWonCurrency(currency)) {
    renderCurrencySettingsSummary();
    return;
  }

  const token = ++exchangeRateFetchToken;
  if (els.settingsCurrencyAutoStatus) {
    const countryName = [state.country, state.city].filter(Boolean).join(" · ") || "설정 국가";
    els.settingsCurrencyAutoStatus.textContent = `${countryName} 기준 ${currency.label} 환율 불러오는 중`;
  }

  fetchLatestExchangeRateToKrw(currency.code)
    .then((result) => {
      if (token !== exchangeRateFetchToken || state.currencyCode !== currency.code) return;
      state.exchangeRate = result.rate;
      state.exchangeRateSource = result.source;
      state.exchangeRateUpdatedAt = result.date || new Date().toISOString().slice(0, 10);
      syncExchangeRateInputsFromState();
      renderCurrencySettingsSummary();
      saveStateSilently();
    })
    .catch((error) => {
      if (token !== exchangeRateFetchToken) return;
      console.warn("Exchange rate fetch failed:", error);
      state.exchangeRate = Number(state.exchangeRate || getDefaultExchangeRateForCurrency(currency.code));
      state.exchangeRateSource = "기본값";
      syncExchangeRateInputsFromState();
      renderCurrencySettingsSummary();
      if (els.settingsCurrencyAutoStatus) {
        els.settingsCurrencyAutoStatus.textContent = "실시간 환율 불러오기 실패, 기본 환율 사용. 필요하면 직접 수정";
      }
      if (reason === "manual") saveStateSilently();
    });
}

function renderCurrencySettingsSummary(currency = getCurrencyMeta(state.currencyCode), rateValue = Number(state.exchangeRate || 0)) {
  const isOverseas = state.travelMode === "overseas";
  const rate = isWonCurrency(currency) ? 1 : Number(rateValue || state.exchangeRate || getDefaultExchangeRateForCurrency(currency.code));
  if (els.settingsExchangeRateInput) {
    els.settingsExchangeRateInput.disabled = isWonCurrency(currency);
    els.settingsExchangeRateInput.setAttribute("aria-label", `적용 환율 (${formatRateBase(currency)}당 원화)`);
  }
  if (els.settingsExchangeRateLabel) {
    els.settingsExchangeRateLabel.textContent = `${formatRateBase(currency)} = ${rate.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}원`;
  }
  const destination = [state.country, state.city].filter(Boolean).join(" · ");
  if (els.settingsTravelModeBadge) {
    els.settingsTravelModeBadge.textContent = `${isOverseas ? "해외 여행" : "국내 여행"}${destination ? ` · ${destination}` : ""}`;
  }
  if (els.settingsCurrencySummary) {
    els.settingsCurrencySummary.textContent = `${currency.code} · ${currency.label}`;
  }
  if (els.settingsExchangeSummary) {
    els.settingsExchangeSummary.textContent = isWonCurrency(currency)
      ? "1원 = 1원"
      : `${formatRateBase(currency)} = ${rate.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}원`;
  }
  if (els.settingsCurrencyAutoStatus) {
    const source = state.exchangeRateSource || (isOverseas ? "국가 기본값" : "국내 원화");
    const updatedAt = state.exchangeRateUpdatedAt ? ` · ${state.exchangeRateUpdatedAt}` : "";
    els.settingsCurrencyAutoStatus.textContent = source === "수동 입력"
      ? "직접 입력한 환율 · 변경 후 새 지출부터 적용됨"
      : `${state.country || "설정 국가"} 기준 자동 매칭 · ${source}${updatedAt}`;
  }
}

window.TripLog.register("features.expenses.currencyControls", {
  syncExpenseCurrencyFromSettings,
  syncCurrencyControlsFromPreferred,
  syncExpenseExchangeRateFromSettings,
  syncTripCurrency,
  autoMatchCurrencyFromCountry,
  requestLatestExchangeRateForCurrency,
  renderCurrencySettingsSummary,
});
