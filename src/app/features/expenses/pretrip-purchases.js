// The note a person wrote on a prepaid booking, without the details that older
// versions added to it.
function getPretripMemo(entry) {
  if (typeof entry?.pretripMemo === "string") return entry.pretripMemo;
  if (!entry) return "";
  const automatic = new Set([
    `출발 ${entry.flightDepartDate}${entry.flightDepartTime ? ` ${entry.flightDepartTime}` : ""}`,
    `복귀 출발 ${entry.flightReturnDate}${entry.flightReturnDepartTime ? ` ${entry.flightReturnDepartTime}` : ""}`,
    `체크인 ${entry.hotelCheckIn}`, `체크아웃 ${entry.hotelCheckOut}`,
    `${getPretripHotelNights(entry.hotelCheckIn, entry.hotelCheckOut)}박`,
    `객실 ${entry.hotelRoomType}`, `${entry.hotelGuests}명`, `예약번호 ${entry.bookingCode}`,
  ]);
  return String(entry.note || "").split(" · ").filter(part => !automatic.has(part)).join(" · ");
}

function getPretripHotelNights(checkIn, checkOut) {
  const valid = window.TripLog.features.travelCompanion.model.validDate;
  if (!valid(checkIn) || !valid(checkOut)) return 0;
  return Math.max(0, Math.round((Date.parse(`${checkOut}T12:00:00Z`) - Date.parse(`${checkIn}T12:00:00Z`)) / 86400000));
}

window.TripLog.register("features.expenses.pretripPurchases", { getPretripMemo, getPretripHotelNights });
