(() => {
  'use strict';
  const { text: t, icon } = window.TripLog.ui.markup;
  const model = () => window.TripLog.features.travelCompanion.toolsModel;
  const companion = () => window.TripLog.features.travelCompanion.model;
  const action = (label, value, style = '', extra = '') => `<button type="button" class="ex-button ${style}" data-tool-action="${value}" ${extra}>${label}</button>`;
  const option = (value, label, selected) => `<option value="${t(value)}"${value === selected ? ' selected' : ''}>${t(label)}</option>`;
  const dateLabel = value => companion().validDate(value)
    ? `${Number(value.slice(5, 7))}.${Number(value.slice(8))} (${'일월화수목금토'[new Date(value + 'T12:00:00Z').getUTCDay()]})`
    : '날짜 미정';
  const calendarFilename = trip => (trip.tripName || '여행일정').replace(/[\\/:*?"<>|]/g, '_') + '.ics';

  function zoneOptions(selected, destination) {
    let zones = [];
    try { zones = Intl.supportedValuesOf('timeZone'); } catch (_) { /* Offline popular choices remain. */ }
    const labels = new Map(model().cities.map(city => [city.zone, city.name]));
    labels.set('Asia/Seoul', '서울'); labels.set('Asia/Tokyo', '도쿄');
    if (destination) labels.set(destination.zone, destination.name);
    return option('', '시간대 선택', selected) + [...new Set([selected, ...labels.keys(), ...zones].filter(Boolean))]
      .map(zone => option(zone, `${labels.get(zone) || zone.split('/').at(-1).replaceAll('_', ' ')} · ${zone}`, selected)).join('');
  }

  function progress(done, count) {
    return `<progress class="ct-progress" max="${count || 1}" value="${done}" aria-label="준비물 ${done} / ${count} 완료"></progress>`;
  }

  function toolRow(key, glyph, title, summary, extra = '') {
    return `<button type="button" class="ct-tool" data-tool-action="${key}">
      ${icon(glyph)}<span class="ct-tool-copy"><strong>${title}</strong><small>${t(summary)}</small>${extra}</span>${icon('caret-right')}
    </button>`;
  }

  function main(trip) {
    const list = trip.packingList || [], done = list.filter(row => row.checked).length;
    const city = model().destination(trip), zone = companion().defaultZone(trip);
    const { render, header } = window.TripLog.features.overview.card;
    const group = (id, title, iconName, rows) => render({
      className: 'ct-tool-group', labelledBy: id,
      header: header({ title, titleId: id, iconName }),
      content: `<div class="ct-tool-rows">${rows.join('')}</div>`,
    });
    return `<div class="ct-context">${window.TripLog.ui.tripContext.render(trip)}</div>
      <div class="ct-tools-grid">
        ${group('ctPrepareTitle', '여행 준비', 'suitcase', [
          toolRow('packing', 'clipboard-text', '준비물', `${done} / ${list.length} 완료`, progress(done, list.length)),
          toolRow('timezone', 'globe', '여행지 시간대', zone ? `${city?.zone === zone ? city.name + ' · ' : ''}${zone}` : '시간대를 선택하세요'),
          toolRow('calendar', 'calendar-check', '캘린더 파일', '.ics로 저장'),
        ])}
        ${group('ctLocalTitle', '현지에서', 'map-pin', [
          toolRow('sun', 'sun-horizon', '일출·일몰', city?.name || '도시·날짜로 확인'),
          toolRow('time', 'arrows-left-right', '한국 ↔ 현지 시간', '날짜와 시간 변환'),
          toolRow('wifi', 'wifi-high', 'Wi-Fi 공유 QR', '연결 정보 공유'),
          toolRow('units', 'scales', '단위 변환', '온도 · 거리 · 무게'),
        ])}
      </div>`;
  }

  function packing(trip, filter) {
    const list = trip.packingList || [], done = list.filter(item => item.checked).length;
    const rows = filter === 'remaining' ? list.filter(item => !item.checked) : list;
    return `<div class="ct-packing-progress">
        <div><strong>${done} / ${list.length} 완료</strong><span>${list.length - done}개 남음</span></div>
        ${progress(done, list.length)}
      </div>
      <form id="ttPackingAdd" class="ct-inline-add">
        <input name="name" aria-label="새 준비물" placeholder="새 준비물 추가" maxlength="200" required autocomplete="off">
        <button type="submit" class="ex-button ex-primary ct-accent-button" aria-label="준비물 추가">${icon('plus')}</button>
      </form>
      <div class="ct-segments" role="group" aria-label="준비물 필터">
        ${action('전체', 'packing-filter', '', `data-filter="all" aria-pressed="${filter === 'all'}"`)}
        ${action('남은 항목', 'packing-filter', '', `data-filter="remaining" aria-pressed="${filter === 'remaining'}"`)}
      </div>
      <ul class="ct-packing-list">${rows.map(item => `<li class="cx-packing-row">
        <label><input type="checkbox" data-tt-packing="${t(item.id)}"${item.checked ? ' checked' : ''}><span>${t(item.name)}</span></label>
        <button type="button" class="ct-icon" data-tt-action="packing-rename" data-id="${t(item.id)}" aria-label="${t(item.name)} 이름 수정">${icon('pencil-simple')}</button>
        <button type="button" class="ct-icon" data-tt-action="packing-delete" data-id="${t(item.id)}" aria-label="${t(item.name)} 삭제">${icon('trash')}</button>
      </li>`).join('') || `<li class="ct-muted">${list.length ? '모두 챙겼어요!' : '필요한 준비물을 추가해 보세요.'}</li>`}</ul>`;
  }

  function timezone(trip) {
    return `<form id="ctZoneForm" class="ct-form">
      <label>도시 / 시간대<select id="ctZone" required>${zoneOptions(companion().defaultZone(trip), model().destination(trip))}</select></label>
      <div id="ctZonePreview" class="ct-panel ct-zone-preview"></div>
      <p class="ct-note ct-tinted ct-tinted--yellow">${icon('calendar-blank')}오늘의 여행과 캘린더에 적용돼요.</p>
    </form>`;
  }

  function calendar(trip) {
    return `<div class="ct-calendar-context">
      ${window.TripLog.ui.tripContext.render(trip)}
      <span class="ct-muted ct-ics-zone">${icon('globe')}${t(companion().defaultZone(trip) || '시간대를 먼저 선택해 주세요')}</span>
    </div>
    <fieldset class="ct-segments ct-calendar-range"><legend>내보낼 일정</legend>
      <label><input type="radio" name="ctCalendarRange" value="all" checked> 전체 일정</label>
      <label><input type="radio" name="ctCalendarRange" value="day"> 날짜 선택</label>
    </fieldset>
    <label id="ctCalendarDateField" class="ct-field" hidden>날짜<input id="ctCalendarDate" type="date" data-compact-date="true" value="${t(companion().defaultItineraryDate(trip))}"></label>
    <div id="ctCalendarPreview"></div>
    <div class="ct-file-info"><h2>파일명</h2><div class="ct-file ct-tinted ct-tinted--blue">${icon('file-text')}<span>${t(calendarFilename(trip))}</span></div></div>
    <p class="ct-muted">저장한 파일을 캘린더 앱으로 가져오세요.</p>`;
  }

  function sun(trip) {
    const cities = model().cityList(trip), city = model().destination(trip) || cities.find(row => row.id === 'destination');
    return `<div class="ct-form ct-input-pair">
      <label>도시<select id="ctSunCity">${option('', '도시 선택', city?.id)}${cities.map(row => option(row.id, row.name, city?.id)).join('')}</select></label>
      <label>날짜<input type="date" id="ctSunDate" data-compact-date="true" value="${t(companion().defaultItineraryDate(trip))}"></label>
    </div><div id="ctSunResult" aria-live="polite"></div>`;
  }

  function sunChart(sun, date, localTime) {
    const width = 360, height = 183, horizon = 147, left = 25, right = 335;
    const minutesFrom = (day, time) => (Date.parse(`${day}T${time}Z`) - Date.parse(date)) / 60000;
    const sunrise = minutesFrom(sun.sunriseDate, sun.sunrise);
    // Keep the drawing defined when both events round to the same minute.
    const sunset = Math.max(sunrise + 1, minutesFrom(sun.sunsetDate, sun.sunset));
    const daylight = sunset - sunrise;
    const step = daylight <= 360 ? 60 : daylight <= 960 ? 180 : 360;
    const start = Math.floor(sunrise / step) * step;
    const end = Math.ceil(sunset / step) * step;
    const position = minute => left + (right - left) * (minute - start) / (end - start);
    const riseX = position(sunrise), setX = position(sunset);
    const arcHeight = Math.min(73, (setX - riseX) * .58);
    const arc = `M${riseX} ${horizon} Q${(riseX + setX) / 2} ${horizon - 2 * arcHeight} ${setX} ${horizon}`;
    const limit = (value, min, max) => Math.min(max, Math.max(min, value));
    const hourLabel = minute => `${String((minute / 60 % 24 + 24) % 24).padStart(2, '0')}:00`;
    const ticks = Array.from({ length: (end - start) / step + 1 }, (_, index) => {
      const minute = start + index * step, x = position(minute);
      return `<path class="ct-arc-axis" d="M${x} ${horizon}v8"/>
        <text class="ct-arc-tick" x="${x}" y="174">${hourLabel(minute)}</text>`;
    }).join('');

    function eventLabel(label, time, point, isSunset) {
      const badgeWidth = 96, badgeTop = 65, badgeHeight = 27, half = badgeWidth / 2;
      const center = isSunset ? limit(point + 8, width / 2 + half + 4, width - half - 2)
        : limit(point - 8, half + 2, width / 2 - half - 4);
      const iconX = limit(point + (isSunset ? 5 : -29), 1, width - 25);
      return `<g class="ct-arc-event">
        <path class="ct-arc-leader" d="M${center} ${badgeTop + badgeHeight}L${point} ${horizon}"/>
        <foreignObject x="${iconX}" y="${horizon - 29}" width="24" height="27"><span class="ct-arc-symbol">${icon('sun-horizon')}</span></foreignObject>
        <circle class="ct-arc-point" cx="${point}" cy="${horizon}" r="4.5"/>
        <rect class="ct-arc-callout" x="${center - half}" y="${badgeTop}" width="${badgeWidth}" height="${badgeHeight}" rx="8"/>
        <text class="ct-arc-event-label" x="${center}" y="${badgeTop + 18}">${label} <tspan>${t(time)}</tspan></text>
      </g>`;
    }

    let current = '';
    if (localTime) {
      const minute = limit(minutesFrom(date, localTime), sunrise, sunset);
      const progress = (minute - sunrise) / daylight;
      const x = position(minute), y = horizon - 4 * arcHeight * progress * (1 - progress);
      const labelX = limit(x, 32, width - 32);
      current = `<path class="ct-arc-guide" d="M${x} ${y}V${horizon}"/>
        <path class="ct-arc-current-leader" d="M${labelX} 37L${x} ${y - 9}"/>
        <circle class="ct-arc-marker" cx="${x}" cy="${y}" r="8"/>
        <rect class="ct-arc-badge" x="${labelX - 29}" y="9" width="58" height="29" rx="9"/>
        <text class="ct-arc-label" x="${labelX}" y="29">${t(localTime)}</text>`;
    }

    return `<svg class="ct-sun-arc" viewBox="0 0 ${width} ${height}" role="img"
      aria-label="일출 ${t(sun.sunrise)}, 일몰 ${t(sun.sunset)}${localTime ? `, 현재 시각 ${t(localTime)}` : ''}">
      <defs><linearGradient id="ctSunDayFill" x2="0%" y2="100%"><stop/><stop offset="100%"/></linearGradient></defs>
      <path class="ct-arc-fill" d="${arc}Z" fill="url(#ctSunDayFill)"/>
      <path class="ct-arc-line" d="${arc}"/>
      <path class="ct-arc-axis" d="M7 ${horizon}H353"/>
      ${ticks}
      ${current}
      ${eventLabel('일출', sun.sunrise, riseX, false)}
      ${eventLabel('일몰', sun.sunset, setX, true)}
    </svg>`;
  }

  function time(trip) {
    const zone = companion().defaultZone(trip) || 'Asia/Tokyo', now = model().parts(new Date(), 'Asia/Seoul');
    const city = model().destination(trip);
    return `<div class="ct-zone-pair">
      <label>기준 시간대<select id="ctTimeFrom">${zoneOptions('Asia/Seoul', city)}</select></label>
      <div class="ct-swap-line">${action(icon('arrows-down-up'), 'time-swap', 'ex-primary ct-accent-button', 'aria-label="시간대 서로 바꾸기"')}</div>
      <label>변환할 시간대<select id="ctTimeTo">${zoneOptions(zone, city)}</select></label>
    </div>
    <div class="ct-form ct-input-pair ct-time-input">
      <label>날짜<input id="ctTimeDate" type="date" data-compact-date="true" value="${now.date}"></label>
      <label>시간<input id="ctTimeClock" type="time" value="${now.time}"></label>
    </div><div id="ctTimeResult" aria-live="polite"></div>`;
  }

  function wifi() {
    return `<form id="ctWifiForm" class="ct-form" autocomplete="off">
      <div id="ctWifiQr" class="ct-qr ct-panel" aria-live="polite">${icon('qr-code')}<span>연결 정보를 입력해 주세요</span></div>
      <label>네트워크 이름 (SSID)<input name="ssid" id="ctWifiSsid" required maxlength="32" autocomplete="off" spellcheck="false" placeholder="Wi-Fi 이름"></label>
      <label>비밀번호<span class="ct-password"><input name="password" id="ctWifiPassword" type="password" maxlength="64" autocomplete="off" spellcheck="false">${action(icon('eye'), 'wifi-reveal', '', 'aria-label="비밀번호 표시" aria-pressed="false"')}</span></label>
      <label>보안 방식<select name="security" id="ctWifiSecurity"><option value="WPA">WPA / WPA2 / WPA3</option><option value="WEP">WEP</option><option value="nopass">비밀번호 없음</option></select></label>
      <p class="ct-note">${icon('lock-key')}이 기기에서만 생성 · 닫으면 입력 정보가 지워져요.</p>
    </form>`;
  }

  function units(trip) {
    const countries = [['US', '미국'], ['GB', '영국'], ['SI', trip.countryCode && !['US', 'GB'].includes(trip.countryCode) ? `${trip.country || '여행지'} · 미터법` : '그 외 · 미터법']];
    return `<label class="ct-field">여행지<select id="ctUnitCountry">${countries.map(([code, name]) => option(code, name, ['US', 'GB'].includes(trip.countryCode) ? trip.countryCode : 'SI')).join('')}</select></label>
      <div class="ct-segments" role="group" aria-label="변환 종류">
        ${[['temperature', '온도'], ['distance', '거리'], ['weight', '무게']].map(([key, label]) => action(label, 'unit-category', '', `data-category="${key}" aria-pressed="${key === 'temperature'}"`)).join('')}
      </div>
      <div class="ct-panel ct-unit-panel">
        <div class="ct-form ct-unit-source">
          <label>변환할 값<input id="ctUnitValue" type="text" inputmode="decimal" autocomplete="off" value="20" maxlength="20"></label>
          <label>단위<select id="ctUnitFrom"></select></label>
        </div>
        <div class="ct-swap-line">${action(icon('arrows-down-up'), 'unit-swap', 'ex-primary ct-accent-button', 'aria-label="단위 변환 방향 바꾸기"')}</div>
        <div id="ctUnitResult" class="ct-unit-result ct-tinted ct-tinted--yellow" aria-live="polite"></div>
      </div><p id="ctUnitReference" class="ct-muted ct-unit-reference"></p>`;
  }

  window.TripLog.register('features.travelCompanion.toolsView', { main, packing, timezone, calendar, sun, sunChart, time, wifi, units, action, dateLabel, calendarFilename });
})();
