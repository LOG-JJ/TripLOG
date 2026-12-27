let editingId = null;
const initialPageParams = new URLSearchParams(window.location.search);
const initialPage = initialPageParams.get("page");
const initialAllowedPages = ["start", "overview", "itinerary", "travel", "budget", "settlement", "report", "settings"];
let activePage = initialPageParams.has("itinerary")
  ? "itinerary"
  : (initialPage === "overview" && !initialPageParams.has("trip") ? "start"
    : (initialAllowedPages.includes(initialPage) ? initialPage : "start"));
let pageTransitionTimer = null;
let isPageTransitioning = false;
let editingItineraryId = null;
let selectedPlaceCandidate = null;
const customSelects = new Map();
const customDatePickers = new Map();
const customTimePickers = new Map();

const dayStripScrollAnimations = new WeakMap();

let leafletRenderToken = 0;
let lastNominatimRequestAt = 0;
const geocodeResultCache = new Map();

const els = {
  appShell: document.querySelector("#appShell"),
  authGate: document.querySelector("#authGate"),
  authGateForm: document.querySelector("#authGateForm"),
  authGateTitle: document.querySelector("#authGateTitle"),
  authModeToggle: document.querySelector("#authModeToggle"),
  authModeLogin: document.querySelector("#authModeLogin"),
  authModeSignup: document.querySelector("#authModeSignup"),
  authGateNameField: document.querySelector("#authGateNameField"),
  authGateNameInput: document.querySelector("#authGateNameInput"),
  authGateEmailField: document.querySelector("#authGateEmailField"),
  authGateEmailInput: document.querySelector("#authGateEmailInput"),
  authGatePasswordField: document.querySelector("#authGatePasswordField"),
  authGatePasswordInput: document.querySelector("#authGatePasswordInput"),
  authGatePasswordConfirmField: document.querySelector("#authGatePasswordConfirmField"),
  authGatePasswordConfirmInput: document.querySelector("#authGatePasswordConfirmInput"),
  authGateSubmitButton: document.querySelector("#authGateSubmitButton"),
  authGateForgotButton: document.querySelector("#authGateForgotButton"),
  authGateResetSupabaseButton: document.querySelector("#authGateResetSupabaseButton"),
  authGateStatus: document.querySelector("#authGateStatus"),
  pageStage: document.querySelector("#pageStage"),
  startPage: document.querySelector("#startPage"),
  budgetPage: document.querySelector("#budgetPage"),
  itineraryPage: document.querySelector("#itineraryPage"),
  travelPage: document.querySelector("#travelPage"),
  itineraryPageButton: document.querySelector("#itineraryPageButton"),
  overviewPage: document.querySelector("#overviewPage"),
  settlementPage: document.querySelector("#settlementPage"),
  reportPage: document.querySelector("#reportPage"),
  settingsPage: document.querySelector("#settingsPage"),
  tripNameInput: document.querySelector("#tripNameInput"),
  startDateInput: document.querySelector("#startDateInput"),
  endDateInput: document.querySelector("#endDateInput"),
  sampleButton: document.querySelector("#settingsSampleButton"),
  resetButton: document.querySelector("#settingsResetButton"),
  settingsCurrencyArea: document.querySelector("#settingsCurrencyArea"),
  settingsCurrencySelect: document.querySelector("#settingsCurrencySelect"),
  settingsExchangeRateInput: document.querySelector("#settingsExchangeRateInput"),
  settingsExchangeRateLabel: document.querySelector("#settingsExchangeRateLabel"),
  settingsTravelModeBadge: document.querySelector("#settingsTravelModeBadge"),
  settingsCurrencySummary: document.querySelector("#settingsCurrencySummary"),
  settingsExchangeSummary: document.querySelector("#settingsExchangeSummary"),
  settingsCurrencyAutoStatus: document.querySelector("#settingsCurrencyAutoStatus"),
  settingsImportJsonInput: document.querySelector("#settingsImportJsonInput"),
  settingsGoogleGeocodingKeyInput: document.querySelector("#settingsGoogleGeocodingKeyInput"),
  settingsGoogleGeocodingKeySaveButton: document.querySelector("#settingsGoogleGeocodingKeySaveButton"),
  settingsGoogleGeocodingKeyClearButton: document.querySelector("#settingsGoogleGeocodingKeyClearButton"),
  settingsGoogleGeocodingStatus: document.querySelector("#settingsGoogleGeocodingStatus"),
  printReport: document.querySelector("#printReport"),

  // Design Theme additions

  // Multi-Trip Management additions

  // Account, privacy, and trip invite additions
  settingsAccountStatus: document.querySelector("#settingsAccountStatus"),
  settingsAccountNameInput: document.querySelector("#settingsAccountNameInput"),
  settingsAccountEmailInput: document.querySelector("#settingsAccountEmailInput"),
  settingsMagicLinkButton: document.querySelector("#settingsMagicLinkButton"),
  settingsLocalLoginButton: document.querySelector("#settingsLocalLoginButton"),
  settingsLogoutButton: document.querySelector("#settingsLogoutButton"),
  settingsSupabaseUrlInput: document.querySelector("#settingsSupabaseUrlInput"),
  settingsSupabaseKeyInput: document.querySelector("#settingsSupabaseKeyInput"),
  settingsSupabaseSaveButton: document.querySelector("#settingsSupabaseSaveButton"),
  settingsSupabaseClearButton: document.querySelector("#settingsSupabaseClearButton"),
  settingsSupabaseStatus: document.querySelector("#settingsSupabaseStatus"),
  privacyShareItineraryInput: document.querySelector("#privacyShareItineraryInput"),
  privacyShareExpensesInput: document.querySelector("#privacyShareExpensesInput"),
  privacyShowEmailInput: document.querySelector("#privacyShowEmailInput"),
  privacyAllowInviteInput: document.querySelector("#privacyAllowInviteInput"),
  tripInviteLinkInput: document.querySelector("#tripInviteLinkInput"),
  tripInviteStatus: document.querySelector("#tripInviteStatus"),
  tripInviteAcceptModal: document.querySelector("#tripInviteAcceptModal"),
  tripInviteAcceptCloseButton: document.querySelector("#tripInviteAcceptCloseButton"),
  tripInviteAcceptForm: document.querySelector("#tripInviteAcceptForm"),
  tripInviteAcceptTripName: document.querySelector("#tripInviteAcceptTripName"),
  tripInviteAcceptButton: document.querySelector("#tripInviteAcceptButton"),
  tripInviteAcceptStatus: document.querySelector("#tripInviteAcceptStatus"),

};

window.TripLog.register("core.runtime", {
  els,
  customSelects,
  customDatePickers,
  customTimePickers,
  dayStripScrollAnimations,
  geocodeResultCache,
  get editingId() { return editingId; },
  set editingId(value) { editingId = value; },
  get activePage() { return activePage; },
  set activePage(value) { activePage = value; },
  get pageTransitionTimer() { return pageTransitionTimer; },
  set pageTransitionTimer(value) { pageTransitionTimer = value; },
  get isPageTransitioning() { return isPageTransitioning; },
  set isPageTransitioning(value) { isPageTransitioning = value; },
  get editingItineraryId() { return editingItineraryId; },
  set editingItineraryId(value) { editingItineraryId = value; },
  get selectedPlaceCandidate() { return selectedPlaceCandidate; },
  set selectedPlaceCandidate(value) { selectedPlaceCandidate = value; },
  get leafletRenderToken() { return leafletRenderToken; },
  set leafletRenderToken(value) { leafletRenderToken = value; },
  get lastNominatimRequestAt() { return lastNominatimRequestAt; },
  set lastNominatimRequestAt(value) { lastNominatimRequestAt = value; },
});
