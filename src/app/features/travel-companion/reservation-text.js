(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TripLog.register('features.travelCompanion.reservationText', api);
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  // Reads a pasted booking mail. Only what is really written comes back, so
  // the form shows blanks where the mail said nothing.
  const pad = value => String(value).padStart(2, '0');
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const real = (y, m, d) => { const time = new Date(Date.UTC(y, m - 1, d)); return time.getUTCFullYear() === y && time.getUTCMonth() === m - 1 && time.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : ''; };
  function yearOf(month, near) {
    if (!/^\d{4}-\d{2}/.test(near || '')) return new Date().getFullYear();
    const [y, m] = near.split('-').map(Number);
    return month - m > 6 ? y - 1 : m - month > 6 ? y + 1 : y;
  }
  function dates(text, near) {
    const found = [], add = (index, value, length) => { if (value && !found.some(row => index < row.index + row.length && row.index < index + length)) found.push({ index, value, length }); };
    const name = `(${MONTHS.join('|')})[a-z]*\\.?`;
    for (const m of text.matchAll(/(20\d{2})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/g)) add(m.index, real(+m[1], +m[2], +m[3]), m[0].length);
    for (const m of text.matchAll(new RegExp(`\\b${name}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(20\\d{2}))?\\b`, 'gi'))) { const month = MONTHS.indexOf(m[1].toLowerCase()) + 1; add(m.index, real(+(m[3] || yearOf(month, near)), month, +m[2]), m[0].length); }
    for (const m of text.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${name}(?:,?\\s+(20\\d{2}))?\\b`, 'gi'))) { const month = MONTHS.indexOf(m[2].toLowerCase()) + 1; add(m.index, real(+(m[3] || yearOf(month, near)), month, +m[1]), m[0].length); }
    for (const m of text.matchAll(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/g)) add(m.index, real(yearOf(+m[1], near), +m[1], +m[2]), m[0].length);
    return found.sort((a, b) => a.index - b.index);
  }
  function times(text) {
    return [...text.matchAll(/(오전|오후|am|pm)?\s*(\d{1,2})\s*(?::|시\s*)(\d{2})\s*분?(?!\d)\s*(am|pm|a\.m\.|p\.m\.)?/gi)].map(m => {
      let hour = +m[2]; const half = (m[1] || m[4] || '').toLowerCase().replace(/\./g, '');
      if (/오후|pm/.test(half) && hour < 12) hour += 12; if (/오전|am/.test(half) && hour === 12) hour = 0;
      return hour < 24 && +m[3] < 60 ? { index: m.index, value: `${pad(hour)}:${m[3]}` } : null;
    }).filter(Boolean);
  }
  const line = (text, pattern) => { const m = pattern.exec(text); return m ? m[1].replace(/\s+/g, ' ').trim().slice(0, 120) : ''; };
  function money(text) {
    const rules = [['KRW', /(?:₩|KRW)\s*([\d,]{3,})|([\d,]{3,})\s*원/i], ['JPY', /(?:¥|JPY|￥)\s*([\d,]{2,})|([\d,]{2,})\s*(?:엔|円)/i], ['USD', /(?:US\$|USD|\$)\s*([\d,]+(?:\.\d{1,2})?)/i], ['EUR', /(?:€|EUR)\s*([\d,]+(?:\.\d{1,2})?)|([\d,]+(?:\.\d{1,2})?)\s*(?:€|EUR)/i], ['GBP', /(?:£|GBP)\s*([\d,]+(?:\.\d{1,2})?)/i], ['TWD', /(?:NT\$|TWD)\s*([\d,]+)/i], ['CNY', /(?:CNY|RMB)\s*([\d,]+(?:\.\d{1,2})?)/i], ['THB', /(?:฿|THB)\s*([\d,]+)/i], ['HKD', /(?:HK\$|HKD)\s*([\d,]+(?:\.\d{1,2})?)/i], ['SGD', /(?:S\$|SGD)\s*([\d,]+(?:\.\d{1,2})?)/i]];
    const total = text.split('\n').filter(row => /합계|총|결제|요금|금액|total|amount|price|paid/i.test(row)).join('\n');
    for (const part of [total, text]) for (const [code, rule] of rules) {
      const own = code === 'USD' ? part.replace(/(?:NT|HK|S|A|C)\$/g, '#') : part, m = rule.exec(own), value = m && Number((m[1] || m[2]).replaceAll(',', ''));
      if (value > 0) return { quotedAmount: value, quotedCurrency: code };
    }
    return {};
  }
  function parse(source, { near = '' } = {}) {
    const text = String(source || '').replace(/\r/g, '').replace(/[\u00a0\u200b]/g, ' ').slice(0, 20000), days = dates(text, near);
    const flights = [...text.matchAll(/(?<![A-Z0-9])([A-Z]{2}|[A-Z]\d|\d[A-Z])\s?(\d{2,4})(?![\dA-Z:/-])/g)].filter(m => !/^(?:PM|AM|NO|ID)$/.test(m[1]) && !/^20\d{2}$/.test(m[2])).map(m => `${m[1]} ${m[2]}`), codes = [];
    for (const m of text.matchAll(/(?:^|[^A-Za-z])([A-Z]{3})\s*(?:→|->|–>|>|—|–|-|to|~|⇒|✈)\s*([A-Z]{3})(?![A-Za-z])/g)) codes.push([m[1], m[2]]);
    if (!codes.length) { const own = [...text.matchAll(/\(([A-Z]{3})\)/g)].map(m => m[1]); if (own.length > 1) codes.push([own[0], own[1]], ...(own.length > 3 ? [[own[2], own[3]]] : [])); }
    const stay = /체크\s*인|check[\s-]?in|숙박|투숙|객실|hotel|호텔|\bnights?\b/i.test(text), air = /항공|탑승|flight|boarding|airline|air\b/i.test(text), rail = /KTX|SRT|열차|기차|train|rail|신칸센|shinkansen|승차권/i.test(text);
    const type = air && (codes.length || flights.length) || codes.length && flights.length ? 'flight' : stay && days.length ? 'stay' : rail ? 'train' : air ? 'flight' : stay ? 'stay' : 'activity';
    const result = { type: type === 'stay' ? 'stay' : type === 'activity' ? 'activity' : 'transport', ...(['flight', 'train'].includes(type) ? { transportKind: type } : {}) };
    const reference = /(?:예약\s*(?:번호|코드)|확인\s*(?:번호|코드)|예매\s*번호|confirmation(?:\s*(?:number|no\.?|code|#))?|booking\s*(?:reference|number|no\.?|id|code|ref\.?)|reservation\s*(?:number|no\.?|code|id)|PNR|order\s*(?:number|no\.?|id))\s*[:：#]?\s*\n?\s*([A-Z0-9][A-Z0-9-]{4,24})/i.exec(text);
    if (reference && /\d|^[A-Z]{6}$/.test(reference[1])) result.reference = reference[1];
    const after = (rule, list) => { const m = rule.exec(text); return m ? list.find(row => row.index >= m.index && row.index < m.index + 160)?.value || '' : ''; };
    const hours = times(text);
    if (type === 'stay') {
      const inn = /체크\s*인|check[\s-]?in|arrival/i, out = /체크\s*아웃|check[\s-]?out|departure/i;
      result.date = after(inn, days) || days[0]?.value || ''; result.endDate = after(out, days) || days.find(row => row.value > result.date)?.value || '';
      if (result.endDate <= result.date) result.endDate = days.find(row => row.value > result.date)?.value || '';
      const a = after(inn, hours), b = after(out, hours); if (a) result.time = a; if (b && b !== a) result.endTime = b;
      result.title = line(text, /(?:숙소(?:명| 이름)?|호텔(?:명| 이름)?|property(?: name)?|hotel(?: name)?|accommodation)\s*[:：]\s*([^\n]+)/i) || line(text, /^\s*([^\n:：]{2,50}(?:호텔|리조트|게스트하우스|펜션|호스텔|료칸|hotel|resort|hostel|inn|ryokan|apartments?))\s*$/im);
    } else {
      result.date = days[0]?.value || ''; if (hours[0]) result.time = hours[0].value;
      if (result.type === 'transport') {
        if (codes[0]) [result.from, result.to] = codes[0];
        else { const m = /([가-힣A-Za-z]{2,12}(?:역|공항|터미널)?)\s*(?:→|->|▶|⇒|~)\s*([가-힣A-Za-z]{2,12}(?:역|공항|터미널)?)/.exec(text); if (m) { result.from = m[1]; result.to = m[2]; } }
        const number = type === 'flight' ? flights[0] : line(text, /((?:KTX|SRT|ITX|무궁화|새마을|신칸센)[^\n,]{0,12}?\d{2,4})/i); if (number) result.serviceNumber = number;
        const back = days.find(row => row.value > result.date);
        if (hours[1] && (!back || hours[1].index < back.index) && hours[1].value > hours[0].value) result.endTime = hours[1].value;
        if (back && (codes[1] && codes[1][0] === result.to || /왕복|오는\s*편|round\s*trip|return/i.test(text))) {
          result.returnDate = back.value; const own = hours.filter(row => row.index > back.index); if (own[0]) result.returnTime = own[0].value; if (own[1]?.value > own[0]?.value) result.returnEndTime = own[1].value; const other = flights.find(value => value !== flights[0]); if (type === 'flight' && other) result.returnNumber = other;
        }
        const seat = line(text, /(?:좌석|seat)s?\s*(?:번호|number|no\.?)?\s*[:：]?\s*(\d{1,3}\s?[A-Z](?:\s*[,/]\s*\d{1,3}\s?[A-Z])*)/i); if (seat) result.seats = seat;
      } else {
        if (hours[1] && hours[1].value > hours[0].value) result.endTime = hours[1].value;
        result.title = line(text, /(?:상품명|상품|티켓명|공연명|이용권|activity|ticket|product|event)\s*[:：]\s*([^\n]+)/i);
      }
    }
    const guests = /(?:성인|인원|매수|수량|adults?|tickets?|guests?|qty)\s*[:：]?\s*(\d{1,2})\s*(?:명|매|장|인)?|(\d{1,2})\s*(?:(?:명|매|장)(?!소)|(?:adults?|guests?|people|tickets?)\b)/i.exec(text), count = guests && Number(guests[1] || guests[2]);
    if (count > 0 && count < 100) result.guests = String(count);
    const address = line(text, /(?:주소|장소|위치|address|location|venue)\s*[:：]\s*([^\n]+)/i); if (address) result.location = address;
    const link = /https:\/\/[^\s<>"')]+/.exec(text); if (link) result.url = link[0];
    Object.assign(result, money(text));
    for (const key of Object.keys(result)) if (result[key] === '') delete result[key];
    return result;
  }
  return { parse, dates, times };
});
