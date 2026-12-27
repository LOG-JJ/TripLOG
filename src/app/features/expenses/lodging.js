function createLodgingEntries({ checkIn, checkOut, nights, description, amount, note, paymentMethod, isOverseas, currency, foreignAmount, exchangeRate }) {
  const groupId = createId();
  const wonParts = splitWholeAmount(amount, nights);
  const foreignParts = isOverseas ? splitDecimalAmount(foreignAmount, nights) : [];
  const createdAt = Date.now();

  return wonParts.map((nightAmount, index) => {
    const date = toInputDate(addDays(parseDate(checkIn), index));
    return {
      id: createId(),
      date,
      category: "숙소",
      description,
      amount: nightAmount,
      note: formatLodgingNote(note, checkIn, checkOut, index + 1, nights),
      paymentMethod,
      mode: isOverseas ? "overseas" : "domestic",
      currency: isOverseas ? currency.code : "",
      currencySymbol: isOverseas ? currency.symbol : "",
      currencyUnit: isOverseas ? currency.unit : "",
      exchangeBase: isOverseas ? currency.rateBase : 1,
      foreignAmount: isOverseas ? foreignParts[index] || 0 : 0,
      exchangeRate: isOverseas ? exchangeRate : 0,
      lodgingGroupId: groupId,
      lodgingCheckIn: checkIn,
      lodgingCheckOut: checkOut,
      lodgingNightIndex: index + 1,
      lodgingNights: nights,
      createdAt: createdAt + index,
    };
  });
}

function formatLodgingNote(note, checkIn, checkOut, nightIndex, nights) {
  const autoNote = `${formatShortDate(parseDate(checkIn))} 체크인 · ${formatShortDate(parseDate(checkOut))} 체크아웃 · ${nightIndex}/${nights}박`;
  return note ? `${note} · ${autoNote}` : autoNote;
}

function splitWholeAmount(total, count) {
  const safeTotal = Math.max(0, Math.round(Number(total || 0)));
  const base = Math.floor(safeTotal / count);
  let remainder = safeTotal - base * count;
  return Array.from({ length: count }, () => base + (remainder-- > 0 ? 1 : 0));
}

function splitDecimalAmount(total, count) {
  const cents = Math.round(Math.max(0, Number(total || 0)) * 100);
  return splitWholeAmount(cents, count).map((value) => Number((value / 100).toFixed(2)));
}

function getDateDiffDays(start, end) {
  const startDate = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const endDate = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  return Math.round((endDate - startDate) / 86400000);
}

window.TripLog.register("features.expenses.lodging", {
  createLodgingEntries,
  formatLodgingNote,
  splitWholeAmount,
  splitDecimalAmount,
  getDateDiffDays,
});
