(() => {
  const entrySplash = window.TripLogEntrySplash;
  entrySplash?.mount();
  const scriptVersion = document.querySelector('meta[name="triplog-build"]')?.content || "development";
  const scriptFiles = [
    { path: "../../vendor/motion-14.3.0.min.js", optional: true, independent: true },
    { path: "../../vendor/supabase-js-2.107.0.min.js", optional: true },
    { path: "../../vendor/yjs-13.6.32.min.js", optional: true },
    { path: "../../vendor/leaflet-1.9.4/leaflet.js", optional: true },
    { path: "../../vendor/dnd-kit-dom-0.5.1.min.js", optional: true },
    { path: "../../vendor/open-location-code-1.0.3.min.js", optional: true },
    "core/namespace.js",
    "data/service-config.js",
    "data/expense-categories.js",
    "data/itinerary-art.js",
    "shared/itinerary-art.js",
    "core/config.js",
    "core/runtime.js",
    "shared/itinerary-order.js",
    "shared/expense-allocation.js",
    "shared/map-links.js",
    "sync/model.js",
    "sync/repository.js",
    "sync/engine.js",
    "sync/controller.js",
    "sync/presentation.js",
    "sync/status-ui.js",
    "sync/notes.js",
    "sync/comments.js",
    "sync/drafts.js",
    "sync/lifecycle.js",
    "sync/backup.js",
    "data/countries.js",
    "data/destination-scenes.js",
    "shared/destination-scenes.js",
    "data/destination-coordinates.js",
    "shared/plus-code.js",
    "services/weather.js",
    "bootstrap/init.js",
    "persistence/state-storage.js",
    "persistence/archive-db.js",
    "features/settings/theme-toggle.js",
    "features/history/history-store.js",
    "navigation/page-router.js",
    "navigation/trip-dates.js",
    "features/expenses/expense-form.js",
    "features/expenses/receipt-parser.js",
    "features/expenses/receipt-json.js",
    "features/expenses/receipt-ocr.js",
    "features/expenses/currency-controls.js",
    "features/expenses/lodging.js",
    "features/expenses/pretrip-purchases.js",
    "ui/dialog.js",
    "ui/confirmation.js",
    "ui/date-picker.js",
    "ui/time-wheel.js",
    "ui/time-picker.js",
    "ui/custom-select.js",
    "ui/form-controls.js",
    "features/render/main-render.js",
    "features/itinerary/itinerary-render.js",
    "ui/sortable-list.js",
    "features/itinerary/itinerary-summary.js",
    "features/itinerary/list-actions.js",
    "features/itinerary/place-search.js",
    "features/itinerary/itinerary-form.js",
    "features/itinerary/map-preview.js",
    "features/history/history-actions.js",
    "ui/day-strip.js",
    "features/expenses/entry-actions.js",
    "features/dev/sample-data.js",
    "shared/travel-costs.js",
    "shared/expense-order.js",
    "features/print/report-model.js",
    "shared/factories.js",
    "shared/currency.js",
    "shared/totals.js",
    "shared/date-time.js",
    "shared/formatters.js",
    "features/collaboration/trip-collaboration.js",
    "features/packing/packing-defaults.js",
    "features/packing/packing-list.js",
    "services/maps/query-utils.js",
    "shared/time-utils.js",
    "services/maps/geocoding.js",
    "services/maps/place-match.js",
    "services/maps/place-finder.js",
    "services/maps/domestic-route.js",
    "services/maps/domestic-map.js",
    "features/settings/map-geocoding-settings.js",
    "features/overview/overview-card.js",
    "features/overview/trip-hero.js",
    "features/settlement/settlement-formatting.js",
    "features/settlement/settlement-sources.js",
    "features/settlement/settlement-model.js",
    "features/settlement/settlement-render.js",
    "features/settlement/companions.js",
    "features/redesign/design-model.js",
    "ui/markup.js",
    "ui/icons.js",
    "ui/kit.js",
    "ui/sketch.js",
    "ui/empty.js",
    "ui/toast.js",
    "ui/wheel.js",
    "ui/pick.js",
    "ui/objects.js",
    "ui/start-art.js",
    "features/collaboration/sign-in.js",
    "features/overview/arrival.js",
    "persistence/changes.js",
    "shared/place-text.js",
    "navigation/app-header.js",
    "ui/trip-context.js",
    "navigation/trip-navigation.js",
    "features/overview/overview-workspace.js",
    "features/redesign/design-workspace.js",
    "features/home/trip-library.js",
    "features/home/trip-summary.js",
    "features/home/trip-route.js",
    "features/home/trip-chooser.js",
    "features/home/trip-places.js",
    "features/home/trip-form.js",
    "features/travel-companion/model.js",
    "domain/commands.js",
    "features/travel-companion/tools-model.js",
    "features/travel-companion/tools-facts.js",
    "features/travel-companion/tools-math.js",
    "features/travel-companion/tools-art.js",
    "features/travel-companion/tools-store.js",
    "features/travel-companion/tools-pieces.js",
    "features/travel-companion/tools-bag.js",
    "features/travel-companion/tools-move.js",
    "features/travel-companion/tools-money.js",
    "features/travel-companion/tools-pack.js",
    "features/travel-companion/tools-know.js",
    "features/travel-companion/tools-workspace.js",
    "features/travel-companion/reservation-text.js",
    "data/map-style.js",
    "features/glance/model.js",
    "features/glance/moves.js",
    "features/glance/timetable.js",
    "features/glance/tray.js",
    "features/glance/board.js",
    "features/glance/route-model.js",
    "features/glance/map.js",
    "features/glance/routes.js",
    "features/glance/sheets.js",
    "features/glance/image.js",
    "features/glance/share.js",
    "features/glance/workspace.js",
    "features/itinerary/parts.js",
    "features/itinerary/day-view.js",
    "features/itinerary/editor.js",
    "features/itinerary/transit-editor.js",
    "features/itinerary/ideas.js",
    "features/travel-companion/pieces.js",
    "features/travel-companion/today.js",
    "features/travel-companion/wallet.js",
    "features/travel-companion/reservation-form.js",
    "features/travel-companion/workspace.js",
    "features/settlement/marks.js",
    "features/expenses/money.js",
    "features/expenses/split.js",
    "features/expenses/entry-form.js",
    "features/expenses/receipt-items.js",
    "features/expenses/receipt-screen.js",
    "features/expenses/budget.js",
    "features/expenses/ledger.js",
    "features/settlement/board.js",
    "features/reports/figures.js",
    "features/reports/parts.js",
    "features/reports/missing.js",
    "features/reports/pdf-sheets.js",
    "features/reports/pdf-screen.js",
    "features/reports/report-workspace.js",
    "features/settings/pieces.js",
    "features/settings/people.js",
    "features/settings/preferences.js",
    "features/settings/sheets.js",
    "features/settings/history.js",
    "features/settings/departure.js",
    "features/settings/widgets.js",
    "features/settings/removal.js",
    "features/settings/saving.js",
    "features/settings/peers.js",
    "features/settings/workspace.js",
    "features/quick-add/line-parser.js",
    "features/quick-add/workspace.js",
    "features/search/model.js",
    "features/search/workspace.js",
    "bootstrap/navigation-events.js",
    "bootstrap/start.js",
  ];

  const currentScript = document.currentScript;
  const baseUrl = new URL("./src/app/", currentScript?.src || window.location.href);
  // Download together; classic scripts with async=false still execute in order.
  const loading = scriptFiles.map((entry) => {
    const file = typeof entry === "string" ? entry : entry.path;
    const optional = typeof entry === "object" && entry.optional;
    const independent = typeof entry === "object" && entry.independent;
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.async = Boolean(independent);
      script.src = `${new URL(file, baseUrl).toString()}?v=${scriptVersion}`;
      script.onload = () => { if (independent) entrySplash?.motionReady(); resolve(); };
      script.onerror = () => {
        if (optional) {
          resolve();
          return;
        }
        reject(new Error(`TripLOG script load failed: ${file}`));
      };
      document.head.appendChild(script);
      // Optional visual enhancements must never hold the app's ordered loader.
      if (independent) resolve();
    });
  });

  Promise.all(loading).then(() => {
    document.documentElement.dataset.appReady = "true";
    entrySplash?.connect();
  }).catch((error) => {
    document.documentElement.dataset.appReady = "error";
    const status = document.querySelector("#authGateStatus");
    if (status) status.textContent = "화면을 불러오지 못함, 연결 확인";
    const title = document.querySelector("#authGateTitle"), again = document.querySelector("#authGateSubmitButton");
    if (title) title.textContent = "불러오기 실패";
    if (again) { again.type = "button"; again.disabled = false; again.textContent = "다시 시도"; again.addEventListener("click", () => location.reload()); }
    entrySplash?.fail();
    console.error(error);
  });
})();
