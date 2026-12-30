// Checks without a page to open. Each entry is [file, ...node options]; they
// share nothing and may run in any order, side by side.
module.exports = [
  ['source-integrity-regression.js'], ['cli-source-regression.js'], ['security-regression.js'], ['../scripts/security-check.js'],
  ['sync-database-regression.js'], ['sync-client-regression.js'], ['sync-service-regression.js'], ['sync-presentation-regression.js'],
  ['sync-navigation-regression.js'], ['persistence-backup-regression.js'], ['travel-companion-regression.js'], ['travel-tools-regression.js'],
  ['member-splits-regression.js'], ['companion-experience-regression.js'], ['redesign-regression.js'], ['glance-regression.js'],
  ['coordinate-cache-regression.js'], ['place-selection-regression.js'], ['place-match-regression.js', '--no-warnings'],
  ['itinerary-order-regression.js'], ['expense-order-regression.js'],
  ['expense-allocation-regression.js'], ['settlement-ledger-regression.js'], ['money-regression.js'],
  ['country-search-regression.js'], ['destination-scenes-regression.js'], ['weather-regression.js'], ['time-picker-regression.js'],
  ['receipt-parser-regression.js'], ['receipt-json-regression.js'], ['print-report-regression.js'], ['travel-costs-regression.js'],
  ['quick-add-regression.js'], ['itinerary-art-regression.js'], ['app-icons-regression.js'], ['trip-removal-regression.js'], ['trip-removal-client-regression.js'],
  ['distance-regression.js'], ['cli-regression.js'], ['cli-auth-regression.js'], ['cli-http-regression.js'], ['terminal-regression.js'], ['regression-runner-regression.js'],
];
