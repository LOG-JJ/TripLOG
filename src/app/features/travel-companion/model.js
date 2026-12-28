(() => {
  const node = typeof module === 'object' && module.exports;
  const sharedCosts = node ? require('../../shared/travel-costs') : window.TripLog.shared.travelCosts;
  const orderItems = items => node ? require('../../shared/itinerary-order').sort(items) : sortItineraryItems(items);
  const types = {
    transport: { label: '교통', icon: 'train', color: 'blue' },
    stay: { label: '숙소', icon: 'bed', color: 'pink' },
    activity: { label: '입장권', icon: 'ticket', color: 'green' },
    other: { label: '기타', icon: 'bookmark-simple', color: 'yellow' },
  };
  const transportKinds = {
    train: { label: '기차', icon: 'train', emoji: '🚆' },
    flight: { label: '항공', icon: 'airplane-tilt', emoji: '✈️' },
    bus: { label: '버스', icon: 'bus', emoji: '🚌' },
    subway: { label: '지하철', icon: 'subway', emoji: '🚇' },
    ferry: { label: '배 · 페리', icon: 'boat', emoji: '🚢' },
    car: { label: '차량 · 렌터카', icon: 'car', emoji: '🚗' },
    taxi: { label: '택시', icon: 'taxi', emoji: '🚕' },
    other: { label: '기타 교통', icon: 'ticket', emoji: '🎫' },
  };
  function transportInfo(row) {
    return Object.hasOwn(transportKinds, row.transportKind) ? transportKinds[row.transportKind] : transportKinds[/KTX|SRT|기차|열차|철도/i.test(row.title || '') ? 'train' : 'other'];
  }
  function transportFromItinerary(item) {
    const route = item.transportReservation || {};
    return { type: 'transport', title: item.voucherName || item.place || '교통 예약', date: item.date, time: item.time || '', endTime: item.endTime || '', arrivalDate: route.arrivalDate || '', transportKind: route.kind || '', from: route.from || '', to: route.to || '', reference: item.voucherCode || '', location: item.location || '', note: item.memo || '' };
  }
  function itineraryForReservation(row, item = {}) {
    const transport = row.type === 'transport';
    const result = { ...item, date: row.date, time: row.time || '', endTime: row.type !== 'stay' && row.source !== 'entry' ? row.endTime || '' : '', place: row.title, location: row.location || '', memo: row.note || '', theme: row.type === 'stay' ? 'lodging' : transport ? 'transport' : 'sightseeing', voucherName: row.title, voucherCode: row.reference || '' };
    if (transport) result.transportReservation = { kind: row.transportKind || '', from: row.from || '', to: row.to || '', arrivalDate: row.source === 'entry' ? '' : row.arrivalDate || '' };
    else delete result.transportReservation;
    if (transport && (row.source === 'entry' || row.returnDate)) result.reservationJourney = row.returnJourney ? 'return' : 'outbound';
    else if (transport) delete result.reservationJourney;
    if (result.place !== item.place || result.location !== item.location) {
      for (const key of ['lat', 'lon', 'mapQuery', 'coordinateSource', 'coordinateSignature', 'coordinatePrecision', 'coordinateAddress', 'googlePlaceId']) delete result[key];
    }
    return result;
  }
  function arrivalDay(item) {
    if (item.theme === 'transport' && item.transportReservation?.arrivalDate) return item.transportReservation.arrivalDate;
    if (item.theme === 'lodging' && validDate(item.date) && minutes(item.time) !== null && minutes(item.endTime) !== null && minutes(item.endTime) < minutes(item.time)) return addDay(item.date);
    return item.date;
  }
  function endMinutes(item) {
    const end = minutes(item.endTime), arrival = arrivalDay(item);
    if (end === null || !validDate(item.date) || !validDate(arrival)) return null;
    return end + Math.round((Date.parse(arrival) - Date.parse(item.date)) / 86400000) * 1440;
  }
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const asList = value => Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : [];
  function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
    const time = Date.parse(`${value}T12:00:00Z`);
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
  }
  function minutes(value) {
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value || '')) return null;
    return Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  }
  const clock = value => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
  const addDay = (value, count = 1) => new Date(Date.parse(`${value}T12:00:00Z`) + count * 86400000).toISOString().slice(0, 10);
  function days(trip) {
    if (!validDate(trip.startDate) || !validDate(trip.endDate) || trip.endDate < trip.startDate) return [];
    const count = Math.round((Date.parse(trip.endDate) - Date.parse(trip.startDate)) / 86400000) + 1;
    if (count > 3660) return [];
    return Array.from({ length: count }, (_, index) => addDay(trip.startDate, index));
  }
  function stayFromEntry(entry) {
    return { id: `entry:${entry.id}`, source: 'entry', type: 'stay', title: entry.hotelName || '숙소 예약', date: entry.hotelCheckIn || '', endDate: entry.hotelCheckOut || '', location: entry.hotelAddress || '', reference: entry.bookingCode || '', note: typeof entry.pretripMemo === 'string' ? entry.pretripMemo : entry.note || '' };
  }
  function stayItinerary(trip, row, previousRow = null, newId = () => typeof createId === 'function' ? createId() : globalThis.crypto.randomUUID()) {
    const items = asList(trip.itineraryItems), removedIds = [];
    if (row.type !== 'stay' || !validDate(row.date) || !validDate(row.endDate) || row.endDate <= row.date) return { itineraryItems: items, removedIds };
    const dates = days(trip).filter(date => date >= row.date && date < row.endDate);
    const linked = items.filter(item => item.linkedReservationId === row.id), used = new Set();
    const fields = { place: 'title', voucherName: 'title', location: 'location', memo: 'note', voucherCode: 'reference' };
    const nights = dates.map(date => {
      const current = linked.find(item => item.date === date && !used.has(item.id));
      if (current) used.add(current.id);
      const item = current || { id: newId(date), time: '', endTime: '', trans: 'none', transits: [], duration: 0, cost: 0, createdAt: Date.now() };
      const next = { ...item, date, theme: 'lodging', linkedReservationId: row.id, reservationStayDate: date };
      for (const [field, source] of Object.entries(fields)) {
        // Keep a day's own notes/place edits when the reservation changes.
        if (!current || !previousRow || String(item[field] || '') === String(previousRow[source] || '')) next[field] = row[source] || '';
      }
      if (next.place !== item.place || next.location !== item.location) {
        for (const key of ['lat', 'lon', 'mapQuery', 'coordinateSource', 'coordinateSignature', 'coordinatePrecision', 'coordinateAddress', 'googlePlaceId']) delete next[key];
      }
      delete next.transportReservation;
      return next;
    });
    const replacements = new Map(nights.map(item => [item.id, item]));
    const itineraryItems = items.flatMap(item => {
      if (replacements.has(item.id)) return [replacements.get(item.id)];
      if (item.linkedReservationId !== row.id) return [item];
      if (item.reservationStayDate) { removedIds.push(item.id); return []; }
      // Preserve older manually linked stops outside the new stay period.
      const detached = { ...item }; delete detached.linkedReservationId;
      return [detached];
    });
    itineraryItems.push(...nights.filter(item => !used.has(item.id)));
    return { itineraryItems, removedIds };
  }
  function defaultStayItinerary(trip) {
    const items = asList(trip.itineraryItems), added = [], used = new Set(items.map(item => item.id)), tripDates = days(trip);
    for (const row of reservations(trip).filter(row => row.type === 'stay' && row.source !== 'itinerary')) {
      const same = (left, right) => String(left || '').trim() === String(right || '').trim();
      const dates = new Set([...items, ...added].filter(item => item.linkedReservationId === row.id || (
        item.theme === 'lodging' && !item.linkedReservationId && same(item.place, row.title)
        && (!item.location || !row.location || same(item.location, row.location))
        && (!item.voucherCode || !row.reference || same(item.voucherCode, row.reference))
      )).map(item => item.date));
      if (!tripDates.some(date => date >= row.date && date < row.endDate && !dates.has(date))) continue;
      const defaults = stayItinerary({ ...trip, itineraryItems: [] }, row, row, date => {
        // Reservation IDs are shared across devices; a trip's local ID may not be.
        const base = `stay:${encodeURIComponent(row.id)}:${date}`;
        let id = base, suffix = 0;
        while (used.has(id)) id = `${base}:${++suffix}`;
        used.add(id); return id;
      });
      for (const item of defaults.itineraryItems) {
        if (dates.has(item.date)) continue;
        added.push({ ...item, createdAt: Date.parse(`${item.date}T00:00:00Z`) });
        dates.add(item.date);
      }
    }
    return { itineraryItems: [...items, ...added], addedIds: added.map(item => item.id) };
  }
  function dayItems(trip, date) {
    return orderItems(asList(trip.itineraryItems).filter(item => item.date === date));
  }
  function flags(trip) {
    const source = trip.travelCompanion || {};
    return { completed: new Set(source.completedItineraryIds || []), locked: new Set(source.lockedItineraryIds || []) };
  }
  function transitMinutes(item, fallback = 10) {
    const segments = asList(item.transits);
    const total = segments.length ? segments.reduce((sum, segment) => sum + Math.max(0, Number(segment.duration) || 0), 0) : Math.max(0, Number(item.duration) || 0);
    return total > 0 ? Math.ceil(total) : Math.max(0, Math.round(Number(fallback) || 0));
  }
  function dateInZone(timeZone, now = new Date()) {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
      const part = name => parts.find(p => p.type === name)?.value;
      return `${part('year')}-${part('month')}-${part('day')}`;
    } catch { return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-'); }
  }
  function defaultZone(trip) {
    if (trip.travelCompanion?.timeZone) return trip.travelCompanion.timeZone;
    return ({ KR: 'Asia/Seoul', JP: 'Asia/Tokyo', CN: 'Asia/Shanghai', TW: 'Asia/Taipei', HK: 'Asia/Hong_Kong', SG: 'Asia/Singapore', TH: 'Asia/Bangkok', VN: 'Asia/Ho_Chi_Minh', PH: 'Asia/Manila', GB: 'Europe/London', DE: 'Europe/Berlin', IT: 'Europe/Rome', AE: 'Asia/Dubai' })[trip.countryCode] || (trip.travelMode === 'domestic' ? 'Asia/Seoul' : '');
  }
  function today(trip, date, now = new Date()) {
    const items = dayItems(trip, date), status = flags(trip);
    const completed = items.filter(item => status.completed.has(item.id)).length;
    return { items, completed, next: items.find(item => !status.completed.has(item.id)), percent: items.length ? Math.round(completed / items.length * 100) : 0, preview: date !== dateInZone(defaultZone(trip) || undefined, now) };
  }
  function defaultItineraryDate(trip, now = new Date()) {
    const dates = days(trip);
    if (!dates.length) return '';
    const current = dateInZone(defaultZone(trip) || undefined, now);
    return current < dates[0] ? dates[0] : current > dates.at(-1) ? dates.at(-1) : current;
  }
  function dailySpending(trip, date) {
    return sharedCosts.summarize(trip, { date });
  }
  function reviewDay(trip, date, fallback = 10) {
    const items = dayItems(trip, date), issues = [];
    let latestEnd = null;
    items.forEach((item, index) => {
      const start = minutes(item.time), end = endMinutes(item), previous = items[index - 1];
      if (start === null || end === null) issues.push({ id: item.id, type: 'missing', title: '시작·종료 시간을 확인해 주세요', detail: item.place });
      else if (end <= start) issues.push({ id: item.id, type: 'invalid', title: '종료 시간이 시작보다 빨라요', detail: item.place });
      if (start !== null && latestEnd !== null) {
        const gap = start - latestEnd, needed = transitMinutes(item, fallback);
        if (gap < 0) issues.push({ id: item.id, type: 'overlap', title: `일정이 ${-gap}분 겹쳐요`, detail: item.place });
        else if (gap < needed) issues.push({ id: item.id, type: 'transit', title: `이동 시간 ${needed - gap}분 부족`, detail: `${previous.place} → ${item.place}` });
      }
      if (start !== null && end !== null && end > start) latestEnd = Math.max(latestEnd ?? 0, end);
    });
    return issues;
  }
  function outsideItems(trip) {
    return asList(trip.itineraryItems).filter(item => !validDate(item.date) || item.date < trip.startDate || item.date > trip.endDate);
  }
  function signature(trip, date) {
    const status = flags(trip);
    return JSON.stringify([trip.id, trip.startDate, trip.endDate, dayItems(trip, date), [...status.completed].sort(), [...status.locked].sort()]);
  }
  function planAdjustment(trip, date, delay = 0, fallback = 10) {
    const items = dayItems(trip, date), status = flags(trip), errors = [], changes = [];
    delay = Number(delay); fallback = Number(fallback);
    if (!Number.isInteger(delay) || delay < 0 || delay > 720 || !Number.isInteger(fallback) || fallback < 0 || fallback > 180) errors.push('지연은 0~720분, 기본 이동은 0~180분으로 입력해 주세요.');
    if (!days(trip).includes(date)) errors.push('여행 기간 안의 일자를 선택해 주세요.');
    if (!items.length) errors.push('조정할 일정이 없어요.');
    let cursor = null, firstPending = true;
    for (const item of items) {
      const start = minutes(item.time), end = endMinutes(item);
      if (start === null || end === null || end <= start) { errors.push(`${item.place}: 시작·종료 시간을 먼저 입력해 주세요.`); continue; }
      const fixed = status.completed.has(item.id) || status.locked.has(item.id);
      const earliest = cursor === null ? 0 : cursor + transitMinutes(item, fallback);
      let nextStart = start;
      if (fixed) {
        if (start < earliest) errors.push(`${item.place}: 완료·잠금 시간과 충돌해요. 지연을 줄이거나 잠금을 해제해 주세요.`);
      } else {
        nextStart = Math.max(start + (firstPending ? delay : 0), earliest);
        firstPending = false;
      }
      const nextEnd = nextStart + end - start;
      if (nextEnd > 1439) errors.push(`${item.place}: 조정하면 날짜가 넘어가요. 일정을 직접 나눠 주세요.`);
      if (nextStart !== start && nextEnd <= 1439) changes.push({ id: item.id, place: item.place, beforeTime: item.time, beforeEndTime: item.endTime, originalEndTime: item.endTime, time: clock(nextStart), endTime: clock(nextEnd) });
      cursor = nextEnd;
    }
    return { tripId: trip.id, date, delay, fallback, sourceSignature: signature(trip, date), changes, errors: [...new Set(errors)] };
  }
  function applyAdjustment(trip, plan) {
    if (!plan || plan.tripId !== trip.id || plan.sourceSignature !== signature(trip, plan.date)) throw new Error('일정이 바뀌었어요. 미리보기를 다시 열기.');
    if (plan.errors.length || !plan.changes.length) throw new Error(plan.errors[0] || '변경할 시간이 없어요.');
    const changes = new Map(plan.changes.map(change => [change.id, change]));
    const itineraryItems = asList(trip.itineraryItems).map(item => changes.has(item.id) ? { ...item, time: changes.get(item.id).time, endTime: changes.get(item.id).endTime } : item);
    const lastAdjustment = { tripId: trip.id, date: plan.date, before: plan.changes.map(change => ({ id: change.id, time: change.beforeTime, endTime: 'originalEndTime' in change ? change.originalEndTime : change.beforeEndTime })), afterSignature: signature({ ...trip, itineraryItems }, plan.date) };
    return { itineraryItems, travelCompanion: { ...trip.travelCompanion, lastAdjustment } };
  }
  function undoAdjustment(trip) {
    const record = trip.travelCompanion?.lastAdjustment;
    if (!record || record.tripId !== trip.id || record.afterSignature !== signature(trip, record.date)) throw new Error('조정 후 일정이나 완료·잠금 상태가 바뀌어 되돌릴 수 없어요.');
    const before = new Map(record.before.map(item => [item.id, item]));
    return { itineraryItems: asList(trip.itineraryItems).map(item => before.has(item.id) ? { ...item, time: before.get(item.id).time, endTime: before.get(item.id).endTime } : item), travelCompanion: { ...trip.travelCompanion, lastAdjustment: null } };
  }
  function safeUrl(value) {
    try { const url = new URL(String(value || '')); return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : ''; } catch { return ''; }
  }
  function reservations(trip) {
    const rows = asList(trip.travelCompanion?.reservations).map(row => {
      const linked = row.type === 'transport' && asList(trip.itineraryItems).find(item => item.linkedReservationId === `manual:${row.id}` && item.reservationJourney !== 'return' && item.theme === 'transport' && item.transportReservation);
      return { ...row, ...(linked ? transportFromItinerary(linked) : {}), id: `manual:${row.id}`, sourceId: row.id, source: 'manual', type: types[row.type] ? row.type : 'other' };
    });
    const linkedExpenses = new Map(rows.filter(row => row.linkedExpenseId).map(row => [row.linkedExpenseId, row]));
    asList(trip.entries).forEach(entry => {
      const stay = entry.pretripType === 'hotel' || !!entry.hotelName;
      const transport = entry.pretripType === 'flight' || !!entry.flightNumber;
      if (!stay && !transport) return;
      const linked = linkedExpenses.get(entry.id);
      if (linked && linked.type === (stay ? 'stay' : 'transport')) return;
      rows.push({ id: `entry:${entry.id}`, sourceId: entry.id, source: 'entry', type: stay ? 'stay' : 'transport', title: (stay ? entry.hotelName : entry.description) || (stay ? '숙소 예약' : '교통 예약'), date: (stay ? entry.hotelCheckIn : entry.flightDepartDate) || '', endDate: (stay ? entry.hotelCheckOut : entry.flightReturnDate) || '', time: stay ? '' : entry.flightDepartTime || '', endTime: stay ? '' : entry.flightReturnDepartTime || '', reference: entry.bookingCode || '', location: stay ? entry.hotelAddress || '' : [entry.flightFrom, entry.flightTo].filter(Boolean).join(' → '), note: typeof entry.pretripMemo === 'string' ? entry.pretripMemo : entry.note || '', url: '', amount: entry.amount,
        // Presentation metadata only; historical transport purchases also used the flight form.
        transportKind: !stay && (entry.flightAirline || entry.flightNumber || /^항공권(?:\s|·)/.test(entry.description || '')) ? 'flight' : '',
        operator: stay ? '' : entry.flightAirline || '', serviceNumber: stay ? '' : entry.flightNumber || '',
        from: stay ? '' : entry.flightFrom || '', to: stay ? '' : entry.flightTo || '' });
    });
    asList(trip.itineraryItems).forEach(item => {
      if (item.linkedReservationId && rows.some(row => row.id === item.linkedReservationId)) return;
      if (!item.voucherName && !item.voucherCode && !item.voucherFileName) return;
      rows.push({ id: `plan:${item.id}`, sourceId: item.id, source: 'itinerary', type: 'activity', title: item.voucherName || item.place || '입장권', date: item.date, time: item.time || '', reference: item.voucherCode || '', location: item.location || item.place || '', note: item.memo || '', ...(item.theme === 'transport' ? transportFromItinerary(item) : {}), attachment: !!item.voucherFile });
    });
    const order = { transport: 0, stay: 1, activity: 2, other: 3 };
    return rows.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || order[a.type] - order[b.type] || (a.time || '99:99').localeCompare(b.time || '99:99') || a.title.localeCompare(b.title));
  }
  function validateReservation(row) {
    if (!String(row.title || '').trim()) return '예약 이름 입력';
    if (!Object.hasOwn(types, row.type)) return '예약 종류 선택';
    if (!validDate(row.date)) return '올바른 예약 일자 입력';
    if (row.type === 'stay' && (!validDate(row.endDate) || row.endDate <= row.date)) return '체크아웃은 체크인 다음 날 이후로 선택';
    if (row.time && minutes(row.time) === null) return '시간 확인';
    if (row.type === 'transport') {
      if (row.transportKind && !Object.hasOwn(transportKinds, row.transportKind)) return '교통수단 선택';
      if (row.arrivalDate && (!validDate(row.arrivalDate) || row.arrivalDate < row.date)) return '도착일은 출발일 이후로 선택';
      if (row.endTime && minutes(row.endTime) === null) return '도착 시간 확인';
      if (row.endTime && !row.time) return '출발 시간을 함께 입력';
      if (row.endTime && (!row.arrivalDate || row.arrivalDate === row.date) && minutes(row.endTime) <= minutes(row.time)) return '도착 시간이 출발보다 늦어야 함. 다음 날 도착하면 도착일 변경';
      if (row.returnDate && (!validDate(row.returnDate) || row.returnDate < row.date)) return '오는 날은 가는 날 이후로 선택';
      if ([row.returnTime, row.returnEndTime].some(value => value && minutes(value) === null)) return '오는 편 시간 확인';
    }
    if ([row.url, row.ticketUrl].some(url => url && !safeUrl(url))) return '예약 링크는 http:// 또는 https:// 주소로 입력';
    if (row.quotedAmount !== undefined && (!Number.isFinite(row.quotedAmount) || row.quotedAmount < 0 || row.quotedAmount > Number.MAX_SAFE_INTEGER)) return '예약 금액 확인';
    if (row.quotedCurrency && !/^[A-Z]{3}$/.test(row.quotedCurrency)) return '예약 통화 확인';
    if (row.guests && (!/^\d{1,3}$/.test(String(row.guests)) || Number(row.guests) < 1)) return '인원은 1~999명으로 입력';
    return '';
  }
  // Display occurrences share their original reservation/expense identity.
  function reservationOccurrences(trip) {
    return reservations(trip).flatMap(row => {
      const first = { ...row, occurrenceId: `${row.id}:outbound`, reservationId: row.id };
      if (row.source === 'manual' && row.type === 'transport' && validDate(row.returnDate)) return [first, { ...first, occurrenceId: `${row.id}:return`,
        date: row.returnDate, time: row.returnTime || '', endTime: row.returnEndTime || '', arrivalDate: '', serviceNumber: row.returnNumber || row.serviceNumber || '', from: row.to, to: row.from,
        title: row.from && row.to ? `${row.to} → ${row.from}` : `${row.title} · 오는 편`, returnJourney: true }];
      if (row.source !== 'entry' || row.type !== 'transport' || !validDate(row.endDate)) return [first];
      return [{ ...first, endDate: '', endTime: '' }, { ...row, id: row.id, occurrenceId: `${row.id}:return`, reservationId: row.id,
        date: row.endDate, time: row.endTime, endDate: '', endTime: '', from: row.to, to: row.from,
        title: row.from && row.to ? `${row.to} → ${row.from}` : `${row.title} · 오는 편`, returnJourney: true }];
    }).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || (a.time || '99:99').localeCompare(b.time || '99:99'));
  }
  function walletGroups(trip, date = dateInZone(defaultZone(trip) || undefined)) {
    const rows = reservationOccurrences(trip);
    const past = row => (row.type === 'stay' ? row.endDate || row.date : row.date) < date;
    return { date, today: rows.filter(row => row.type !== 'stay' && row.date === date),
      upcoming: rows.filter(row => !past(row) && (row.type === 'stay' || row.date !== date)), past: rows.filter(past) };
  }
  function progress(trip, date, personal = {}) {
    const items = dayItems(trip, date), completed = flags(trip).completed;
    const skipped = new Set((personal.skipped || []).filter(id => items.some(item => item.id === id) && !completed.has(id)));
    const cursor = items.findIndex(item => item.id === personal.cursor);
    const available = items.filter(item => !completed.has(item.id) && !skipped.has(item.id));
    const next = cursor >= 0 ? items.slice(cursor).find(item => !completed.has(item.id) && !skipped.has(item.id)) : available[0];
    return { items, next, completed: items.filter(item => completed.has(item.id)), skipped: items.filter(item => skipped.has(item.id)),
      remaining: available.filter(item => item.id !== next?.id), earlier: next ? available.filter(item => items.indexOf(item) < items.indexOf(next)) : available,
      allDone: items.length > 0 && items.every(item => completed.has(item.id)) };
  }
  // Who a booking is for. Nobody named means everybody.
  const people = row => String(row?.people || '').split(',').map(key => key.trim()).filter(Boolean);
  // What each ticket's code says, one line a ticket.
  const ticketCodes = row => String(row?.ticketCodes || '').split('\n').map(value => value.trim()).filter(Boolean);
  // Rows an edited trip on both ways owns: each way follows its own schedule.
  function updateManualItinerary(items, row) {
    const id = `manual:${row.id}`, ways = reservationOccurrences({ travelCompanion: { reservations: [row] } });
    return asList(items).map(item => {
      if (item.linkedReservationId !== id) return item;
      const way = ways.find(other => Boolean(other.returnJourney) === (item.reservationJourney === 'return'));
      if (way) return itineraryForReservation(way, item);
      const copy = { ...item }; delete copy.linkedReservationId; delete copy.reservationJourney; return copy;
    });
  }
  function activeStays(trip, date) { return reservations(trip).filter(row => row.type === 'stay' && row.date <= date && row.endDate > date); }
  function reservationForItem(trip, item) {
    if (!item) return null;
    const occurrence = reservationOccurrences(trip).find(row => row.id === item.linkedReservationId && row.date === item.date);
    if (occurrence) return occurrence;
    const all = reservations(trip);
    return all.find(row => row.id === item.linkedReservationId || row.id === `plan:${item.id}` || row.linkedItineraryId === item.id) || null;
  }
  function itemDuration(item) {
    const start = minutes(item.time), end = endMinutes(item);
    return start !== null && end !== null && end > start ? end - start : null;
  }
  function updateEntryItinerary(trip, entry, previous) {
    const id = `entry:${entry.id}`, occurrences = reservationOccurrences({ ...trip, travelCompanion: { reservations: [] }, entries: [entry], itineraryItems: [] });
    const oldReturnDate = previous?.flightReturnDate;
    return asList(trip.itineraryItems).map(item => {
      if (item.linkedReservationId !== id) return item;
      const returning = item.reservationJourney === 'return' || !item.reservationJourney && oldReturnDate && oldReturnDate !== previous.flightDepartDate && item.date === oldReturnDate;
      const row = occurrences.find(row => Boolean(row.returnJourney) === Boolean(returning));
      if (row) return itineraryForReservation(row, item);
      const copy = { ...item }; delete copy.linkedReservationId; delete copy.reservationJourney; return copy;
    });
  }
  function analysis(trip, date = 'all', sort = 'schedule') {
    const all = orderItems(asList(trip.itineraryItems));
    const groups = days(trip).map(day => {
      const items = all.filter(item => item.date === day), missing = [], connections = [];
      const stays = items.filter(item => !['lodging', 'transport'].includes(item.theme)).map(item => ({ ...item, minutes: itemDuration(item) }));
      stays.filter(item => item.minutes === null).forEach(item => missing.push({ kind: 'stay', itemId: item.id, title: item.place }));
      items.forEach((item, index) => {
        if (!index) return;
        const legs = asList(item.transits).length ? item.transits : [{ trans: item.trans || 'none', duration: item.duration || 0 }];
        legs.forEach((leg, segmentIndex) => {
          const value = Number(leg.duration), duration = Number.isFinite(value) && value > 0 ? Math.round(value) : null;
          const row = { kind: 'transit', itemId: item.id, previousId: items[index - 1].id, from: items[index - 1].place, title: item.place, segmentIndex, leg, minutes: duration };
          connections.push(row); if (duration === null) missing.push(row);
        });
      });
      return { date: day, items, stays, connections, missing, stayMinutes: stays.reduce((n, row) => n + (row.minutes || 0), 0), transitMinutes: connections.reduce((n, row) => n + (row.minutes || 0), 0) };
    });
    const selected = date === 'all' ? groups : groups.filter(row => row.date === date);
    const stays = selected.flatMap(row => row.stays);
    if (sort !== 'schedule') stays.sort((a, b) => Number(a.minutes === null) - Number(b.minutes === null) || (sort === 'shortest' ? 1 : -1) * ((a.minutes || 0) - (b.minutes || 0)));
    return { groups, selected, stays, count: selected.reduce((n, row) => n + row.items.length, 0),
      stayMinutes: selected.reduce((n, row) => n + row.stayMinutes, 0), transitMinutes: selected.reduce((n, row) => n + row.transitMinutes, 0), missing: selected.flatMap(row => row.missing) };
  }
  function directions(item, trip) {
    if (isDomesticMapTrip(trip)) {
      const coords = typeof getBestRouteCoordinates === 'function' ? getBestRouteCoordinates(item, { requireSignature: true }) : getNaverRouteCoordinates(item);
      const stop = { place: [...new Set([item.place, item.location, trip.city].filter(Boolean))].join(' '), ...coords };
      return stop.place || coords ? buildNaverDirectionsLink([stop]).external : '';
    }
    const validCoord = item.lat !== null && item.lat !== undefined && item.lat !== '' && item.lon !== null && item.lon !== undefined && item.lon !== '' && Number.isFinite(Number(item.lat)) && Number.isFinite(Number(item.lon)) && Math.abs(Number(item.lat)) <= 90 && Math.abs(Number(item.lon)) <= 180;
    const coords = typeof getBestRouteCoordinates === 'function' ? getBestRouteCoordinates(item) : validCoord ? item : null;
    const destination = coords ? [Number(coords.lat), Number(coords.lon)].join(',') : [...new Set([item.place, item.location, trip.city, trip.country].filter(value => value && !/^https?:/i.test(value)))].join(' ');
    const placeId = typeof getRouteGooglePlaceId === 'function' && getRouteGooglePlaceId(item);
    return destination ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(destination) + (placeId ? '&destination_place_id=' + encodeURIComponent(placeId) : '') : '';
  }
  function utcTime(date, time, timeZone) {
    if (!validDate(date) || minutes(time) === null) throw new Error('날짜 또는 시간이 올바르지 않아요.');
    let format;
    try { format = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); } catch { throw new Error('일정 시간대를 선택해 주세요.'); }
    if (!timeZone) throw new Error('일정 시간대를 선택해 주세요.');
    const wall = Date.parse(`${date}T${time}:00Z`);
    const wallAt = instant => { const parts = format.formatToParts(new Date(instant)); const p = name => parts.find(part => part.type === name).value; return Date.parse(`${p('year')}-${p('month')}-${p('day')}T${p('hour')}:${p('minute')}:00Z`); };
    const offsets = new Set([-36, 0, 36].map(hour => { const sample = wall + hour * 3600000; return wallAt(sample) - sample; }));
    const matches = [...offsets].map(offset => wall - offset).filter(instant => wallAt(instant) === wall);
    if (matches.length !== 1) throw new Error(`${date} ${time}: 서머타임으로 ${matches.length ? '두 번 있는' : '존재하지 않는'} 시각이에요. 시간을 변경해 주세요.`);
    return new Date(matches[0]).toISOString().replace(/[-:]/g, '').replace('.000', '');
  }
  const icsText = value => String(value ?? '').replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');
  function foldLine(line) {
    const encoder = new TextEncoder(); let current = '', bytes = 0, result = [];
    for (const character of line) { const size = encoder.encode(character).length; if (bytes + size > 75) { result.push(current); current = ' '; bytes = 1; } current += character; bytes += size; }
    result.push(current); return result.join('\r\n');
  }
  function createCalendar(trip, timeZone, now = new Date()) {
    // Saved places have no day yet, so they are not part of the calendar.
    const items = asList(trip.itineraryItems).filter(item => item.date);
    if (!items.length) throw new Error('내보낼 일정이 없어요.');
    const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TripLOG//Travel Planner//KO', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${icsText(trip.tripName || 'TripLOG 여행')}`];
    for (const item of items) {
      if (!validDate(item.date)) throw new Error(`${item.place}: 날짜를 확인해 주세요.`);
      lines.push('BEGIN:VEVENT', `UID:${encodeURIComponent(trip.id)}-${encodeURIComponent(item.id)}@triplog.local`, `DTSTAMP:${stamp}`, 'CLASS:PRIVATE', `SUMMARY:${icsText(item.place || '여행 일정')}`);
      if (item.time) {
        const start = utcTime(item.date, item.time, timeZone);
        lines.push(`DTSTART:${start}`);
        if (item.endTime) {
          if (endMinutes(item) === null || endMinutes(item) <= minutes(item.time)) throw new Error(`${item.place}: 종료 시간을 확인해 주세요.`);
          lines.push(`DTEND:${utcTime(arrivalDay(item), item.endTime, timeZone)}`);
        }
      } else {
        if (item.endTime) throw new Error(`${item.place}: 시작 시간을 입력해 주세요.`);
        lines.push(`DTSTART;VALUE=DATE:${item.date.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${addDay(item.date).replace(/-/g, '')}`);
      }
      if (item.location) lines.push(`LOCATION:${icsText(item.location)}`);
      if (item.memo) lines.push(`DESCRIPTION:${icsText(item.memo)}`);
      lines.push('END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    return lines.map(foldLine).join('\r\n') + '\r\n';
  }
  function createPocketNote(trip, { itinerary = true, references = true, reservations: includeReservations = true, costs = false, budget = false, logo = '' } = {}) {
    const cost = sharedCosts.summarize(trip);
    const items = orderItems(asList(trip.itineraryItems));
    const wallet = includeReservations ? reservations(trip) : [], money = value => `${Math.round(Number(value) || 0).toLocaleString('ko-KR')}원`;
    const line = (label, content) => content ? `<p><b>${esc(label)}</b> ${esc(content)}</p>` : '';
    const header = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(logo) ? `<img width="108" alt="TripLOG" src="${logo}">` : '<strong class="logo">TRIP<span>LOG</span></strong>';
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>${esc(trip.tripName)} · 포켓노트</title><style>*{box-sizing:border-box}body{margin:0;background:#fff;color:#0b1020;font:16px/1.6 system-ui,sans-serif}main{max-width:760px;margin:auto;padding:24px 18px}h1{font-size:32px;line-height:1.2;margin:28px 0 8px}h2{font-size:23px;margin-top:30px}h3{margin:0 0 6px;font-size:19px}p{margin:6px 0;overflow-wrap:anywhere}article{border:2px solid #0b1020;border-radius:10px;padding:16px;margin:12px 0;break-inside:avoid}.muted{color:#686b75}.badge{background:#fff05a;border:1px solid;border-radius:6px;padding:2px 8px;display:inline-block}.logo{font-size:24px}.logo span{background:#f7afc7;border:2px solid;border-radius:7px}.summary{background:#bce6fb}code{font:inherit;font-weight:700;overflow-wrap:anywhere}footer{margin-top:32px;border-top:1px solid #e4e5e9;padding-top:14px}@media print{main{max-width:none}article{box-shadow:none}}</style></head><body><main>${header}<h1>${esc(trip.tripName || '나의 여행')}</h1><p class="muted">${esc(trip.startDate)} – ${esc(trip.endDate)} · ${esc([trip.city, trip.country].filter(Boolean).join(' · '))}</p><span class="badge">오프라인 포켓노트</span><p class="muted">저장한 시점의 기록입니다. 변경한 일정은 다시 저장해 주세요.</p>${itinerary ? `<h2>여행 일정</h2>${items.length ? items.map(item => `<article><small>${esc(item.date)} · ${esc(item.time || '시간 미정')}${item.endTime ? ' – ' + esc(item.endTime) : ''}</small><h3>${esc(item.place)}</h3>${line('장소', item.location)}${line('메모', item.memo)}</article>`).join('') : '<p>등록된 일정이 없어요.</p>'}` : ''}${includeReservations ? `<h2>예약 지갑</h2>${wallet.length ? wallet.map(row => `<article><span class="badge">${types[row.type].label}</span><h3>${esc(row.title)}</h3>${line('일자', [row.date, row.endDate ? '– ' + row.endDate : '', row.time].filter(Boolean).join(' '))}${line('장소', row.location)}${references ? line('예약번호', row.reference) : ''}${references ? line('메모', row.note) : ''}</article>`).join('') : '<p>등록된 예약이 없어요.</p>'}` : ''}${costs || budget ? `<article class="summary"><h2>여행 경비</h2>${line('누적 지출', money(cost.total))}${line('기록한 지출', cost.count + '건')}</article>` : ''}<footer class="muted">TripLOG · 이 문서는 인터넷 연결 없이 열 수 있습니다. ${references ? '예약번호가 포함되어 있으니 개인 기기에 보관하세요.' : '예약번호와 예약 메모는 제외했습니다.'}</footer></main></body></html>`;
  }
  const api = { types, transportKinds, transportInfo, transportFromItinerary, itineraryForReservation, stayFromEntry, stayItinerary, defaultStayItinerary, arrivalDay, endMinutes, defaultItineraryDate, esc, validDate, minutes, clock, days, dayItems, flags, transitMinutes, dateInZone, defaultZone, today, dailySpending, reviewDay, outsideItems, signature, planAdjustment, applyAdjustment, undoAdjustment, safeUrl, reservations, validateReservation, directions, utcTime, foldLine, createCalendar, createPocketNote };
  Object.assign(api, { reservationOccurrences, walletGroups, progress, activeStays, reservationForItem, itemDuration, analysis, updateEntryItinerary, updateManualItinerary, people, ticketCodes });
  if (node) module.exports = api;
  else window.TripLog.register('features.travelCompanion.model', api);
})();
