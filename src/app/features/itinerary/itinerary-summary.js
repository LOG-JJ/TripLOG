(() => {
  const preferenceKey = 'triplog.itinerarySummaryView.v1';
  const preferences = new Map();
  const query = selector => document.querySelector(selector);
  const text = value => String(value || '').replace(/\s+/g, ' ').trim();
  const glance = () => window.TripLog.features.glance.workspace;
  const timeMinutes = value => /^([01]\d|2[0-3]):[0-5]\d$/.test(value || '')
    ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : null;
  const minutesLabel = value => value >= 60 ? `${Math.floor(value / 60)}시간${value % 60 ? ` ${value % 60}분` : ''}` : `${value}분`;
  const clockLabel = value => `${value >= 1440 ? '다음날 ' : ''}${String(Math.floor(value / 60) % 24).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
  let displayedTripId = '', viewTransition = 0;

  function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
    const date = parseDate(value);
    return date && toInputDate(date) === value;
  }
  function preference() {
    if (!preferences.has(state.id)) {
      let saved;
      try { saved = JSON.parse(sessionStorage.getItem(preferenceKey) || 'null'); } catch (_) { /* Session preferences are optional. */ }
      preferences.set(state.id, { mode: saved?.tripId === state.id && saved.mode === 'summary' ? 'summary' : 'edit', scroll: { edit: 0, summary: 0 } });
    }
    return preferences.get(state.id);
  }
  function remember() {
    const pref = preference();
    try { sessionStorage.setItem(preferenceKey, JSON.stringify({ tripId: state.id, mode: pref.mode })); }
    catch (_) { /* In-memory switching still works with storage disabled. */ }
  }
  function isActive() { return preference().mode === 'summary'; }

  function buildModel(source = state) {
    const days = getTripDays(source);
    const groups = new Map(days.map(day => [day.date, { ...day, key: day.date, inRange: true, title: `Day ${day.index}`, items: [] }]));
    for (const item of (source.itineraryItems || [])) {
      if (!item || typeof item !== 'object') continue;
      const date = validDate(item.date) ? item.date : '';
      if (!groups.has(date)) groups.set(date, { date, key: date || 'undated', inRange: false,
        title: date ? '기간 외 일정' : '날짜 미정', shortDate: date ? formatShortDate(parseDate(date)) : '',
        weekday: date ? formatWeekday(parseDate(date)) : '', items: [] });
      groups.get(date).items.push(item);
    }
    const ordered = [...groups.values()].sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
    let totalMinutes = 0, missingSegments = 0, totalSegments = 0, count = 0;
    for (const group of ordered) {
      group.items = sortItineraryItems(group.items);
      let recorded = 0, missing = 0, segments = 0, missingTimes = 0;
      const starts = [], ends = [], connections = [], missingRoutes = [], untimed = [];
      group.items.forEach((item, index) => {
        const start = timeMinutes(item.time), end = timeMinutes(item.endTime);
        if (start === null) { missingTimes++; untimed.push(item); }
        else { starts.push(start); ends.push(end === null ? start : end < start ? end + 1440 : end); }
        // Incoming travel belongs only to adjacent stops on the same known date.
        if (!index || !group.date) return;
        const previous = group.items[index - 1], transits = getItineraryTransits(item);
        const connection = { fromId: previous.id, toId: item.id, toIndex: index, minutes: 0, missing: 0, segments: 0, legs: [] };
        for (const [part, segment] of transits.entries()) {
          segments++;
          connection.segments++;
          const duration = Number(segment?.duration);
          connection.legs.push({ ...segment, duration: Number.isFinite(duration) && duration > 0 ? Math.round(duration) : 0 });
          if (Number.isFinite(duration) && duration > 0) { recorded += Math.round(duration); connection.minutes += Math.round(duration); }
          else {
            missing++; connection.missing++;
            missingRoutes.push({ from: itineraryPlaceLabel(previous), to: itineraryPlaceLabel(item),
              fromId: previous.id, toId: item.id, part: part + 1, segmentIndex: part, total: transits.length });
          }
        }
        connections.push(connection);
      });
      const first = starts.length ? Math.min(...starts) : null, last = ends.length ? Math.max(...ends) : null;
      group.range = first === null ? '시간 미정' : first === last ? clockLabel(first) : `${clockLabel(first)}–${clockLabel(last)}`;
      group.minutes = recorded; group.missing = missing; group.segments = segments; group.missingTimes = missingTimes;
      group.travel = !segments ? '' : recorded ? `이동 ${minutesLabel(recorded)}` : '이동 시간 미입력';
      group.metadata = group.items.length ? [group.range, `${group.items.length}개 일정`, group.travel].filter(Boolean).join(' · ') : '등록된 일정 없음';
      group.route = group.items.map(item => itineraryPlaceLabel(item)).join(' → ');
      group.warnings = [missingTimes ? `시각 미입력 ${missingTimes}개` : '', recorded && missing ? `이동 시간 미입력 ${missing}구간` : ''].filter(Boolean).join(' · ');
      group.connections = connections; group.missingRoutes = missingRoutes; group.untimed = untimed;
      // Preview every itinerary type, including each hotel stop, in the same
      // order as the expanded list. Only viewport capacity limits visibility.
      group.preview = group.items.map((item, itemIndex) => ({ item, itemIndex }));
      count += group.items.length; totalMinutes += recorded; missingSegments += missing; totalSegments += segments;
    }
    return { tripId: source.id, tripName: text(source.tripName) || '여행 일정', days, groups: ordered,
      count, totalMinutes, missingSegments, totalSegments,
      travelLabel: totalMinutes ? `기록된 이동 ${minutesLabel(totalMinutes)}` : totalSegments ? '이동 시간 미입력' : '이동 기록 없음' };
  }
  function buildCopyText(model = buildModel()) {
    const dates = model.days.length ? `${model.days[0].shortDate} (${model.days[0].weekday})–${model.days.at(-1).shortDate} (${model.days.at(-1).weekday}) · ${model.days.length}일` : '여행 기간 미정';
    return [model.tripName, dates, `${model.count}개 일정 · ${model.travelLabel}`,
      ...model.groups.map(group => ['', `${group.title}${group.shortDate ? ` · ${group.shortDate} (${group.weekday})` : ''}`,
        group.metadata, ...group.items.map(item => `${timeMinutes(item.time) === null ? '시간 미정' : item.time}  ${text(itineraryPlaceLabel(item))}`),
        ...(group.warnings ? [group.warnings] : [])].join('\n'))].join('\n').trim();
  }
  // The switch and the remembered mode live here; the summary itself is drawn
  // by features/glance.
  function render() {
    const pref = preference(), active = pref.mode === 'summary';
    query('#itineraryPage').dataset.itineraryView = pref.mode;
    query('#itineraryEditView').hidden = active; query('#itinerarySummaryView').hidden = !active;
    if (displayedTripId !== state.id) { displayedTripId = state.id; remember(); }
    if (active) { window.TripLog.features.itinerary.dayView.leave(); glance().render(); } else glance().leave();
  }
  function setMode(mode, { restoreScroll = true } = {}) {
    const pref = preference();
    for (const id of ['#itineraryEditView', '#itinerarySummaryView']) query(id).getAnimations().forEach(animation => animation.cancel());
    const next = mode === 'summary' ? 'summary' : 'edit';
    if (pref.mode === next) { render(); return; }
    pref.scroll[pref.mode] = window.scrollY;
    pref.mode = next; remember();
    if (next === 'edit') renderItineraryPage(); else render();
    const panel = query(next === 'edit' ? '#itineraryEditView' : '#itinerarySummaryView');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) panel.animate([{ opacity: .45 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' });
    const token = ++viewTransition, tripId = state.id;
    if (restoreScroll) requestAnimationFrame(() => {
      if (token === viewTransition && tripId === state.id && pref.mode === next) window.scrollTo({ top: pref.scroll[next], behavior: 'instant' });
    });
  }
  function editDay(key) {
    const group = buildModel().groups.find(day => day.key === key); if (!group) return;
    clearItineraryEditMode(false);
    if (group.inRange) { state.selectedItineraryDate = group.date; state.lastActiveItineraryDate = group.date; }
    state.selectedItineraryId = group.items[0]?.id || '';
    saveStateSilently(); setMode('edit', { restoreScroll: false });
    if (!group.inRange) { window.TripLog.features.itinerary.ideas.open(); return; }
    query('#itinerarySelectedDayTitle')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  window.TripLog.register('features.itinerary.summary', { isActive, render, setMode, buildModel, buildCopyText, editDay });
})();
