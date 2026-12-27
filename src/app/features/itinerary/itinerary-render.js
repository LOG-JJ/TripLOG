const itineraryThemes = window.TripLog.data.itineraryArt.themes;
const itineraryTransitModes = {
  none: { label: "이동", icon: "path" }, walk: { label: "도보", icon: "person-simple-walk" },
  car: { label: "차량", icon: "car" }, train: { label: "기차", icon: "train" },
  bus: { label: "버스", icon: "bus" }, flight: { label: "비행", icon: "airplane" },
};

function itineraryIcon(name) { return `<i class="ph ph-${name}" aria-hidden="true"></i>`; }
function itineraryPlaceLabel(item) {
  const name = String(item.place || '').trim();
  return name && !/^[-–—]+$/.test(name) ? name : item.theme === 'food' ? '식사 장소 미정' : item.theme === 'lodging' ? '숙소 미정' : '장소 미정';
}
function getItineraryTransits(item) {
  return item.transits?.length ? item.transits : [{ trans: item.trans || "none", duration: item.duration || 0, cost: item.cost || 0, memo: "" }];
}

function renderItineraryPage() {
  backfillReservationStays();
  window.TripLog.features.itinerary.summary.render();
  window.TripLog.features.itinerary.dayView.render();
  window.TripLog.features.itinerary.workspace.render();
  window.TripLog.features.itinerary.ideas.draw();
}

window.TripLog.register("features.itinerary.render", { renderItineraryPage });
