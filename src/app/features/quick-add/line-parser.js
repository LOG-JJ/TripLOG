(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TripLog.register('features.quickAdd.lineParser', api);
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  // "라멘 3400엔 지민이 냄" -> an expense draft. Rules only: nothing leaves the
  // device, and whatever is not recognized stays in the description.
  const units = { 원: 'KRW', won: 'KRW', krw: 'KRW', 엔: 'JPY', 円: 'JPY', yen: 'JPY', jpy: 'JPY', 달러: 'USD', 불: 'USD', usd: 'USD', 유로: 'EUR', eur: 'EUR',
    파운드: 'GBP', gbp: 'GBP', 위안: 'CNY', 위엔: 'CNY', cny: 'CNY', rmb: 'CNY', 바트: 'THB', thb: 'THB', 동: 'VND', vnd: 'VND', 대만달러: 'TWD', twd: 'TWD' };
  const symbols = { '₩': 'KRW', '￦': 'KRW', '¥': 'JPY', '￥': 'JPY', '€': 'EUR', '£': 'GBP', '฿': 'THB', '₫': 'VND', 'NT$': 'TWD', '$': 'USD' };
  const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const byLength = keys => keys.sort((a, b) => b.length - a.length).map(escape).join('|');
  const number = '\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?';
  // 3만 5천, 3만5000, 1.5만, 5천, 3,400
  const quantity = `(?:(?:${number})\\s*만(?:\\s*(?:${number})\\s*천?)?|(?:${number})\\s*천|(?:${number}))`;
  const money = new RegExp(`(NT\\$|[₩￦¥￥€£฿₫$])\\s*(${quantity})(?!\\d)|(?<![\\d.,])(${quantity})\\s*(${byLength(Object.keys(units))})(?![A-Za-z가-힣])`, 'gi');
  const counters = '잔|개|명|인분|인|매|장|박|일|시간|시|분|번|층|호|회|병|세트|그릇|접시|대|권|월|년|km|kg|g|ml|l';
  const bare = new RegExp(`(?<![\\d.,A-Za-z가-힣])(${quantity})(?!\\s*(?:${counters})(?![가-힣]))(?![\\d.,]*[A-Za-z가-힣\\d])`, 'gi');
  function amountOf(value) {
    const text = value.replace(/[,\s]/g, ''), tenThousand = text.match(/^([\d.]+)만(?:([\d.]+)(천)?)?$/);
    if (tenThousand) return Number(tenThousand[1]) * 10000 + (tenThousand[2] ? Number(tenThousand[2]) * (tenThousand[3] ? 1000 : 1) : 0);
    return text.endsWith('천') ? Number(text.slice(0, -1)) * 1000 : Number(text);
  }
  const categoryRules = [
    ['숙소', /호텔|숙소|숙박|게스트\s?하우스|펜션|리조트|에어비앤비|료칸|호스텔|모텔/],
    ['교통', /택시|지하철|버스|기차|열차|전철|철도|KTX|SRT|신칸센|항공|비행기|공항\s?(?:철도|버스|리무진)|주유|기름값|톨비|톨게이트|통행료|주차|렌터카|렌트카|우버|그랩|교통|익스프레스|페리|트램|스이카|파스모|티머니/i],
    ['기타', /유심|이심|eSIM|보험|환전|수수료|세탁|빨래|짐\s?보관|코인\s?락커|로커|약국|병원|우체국/i],
    ['쇼핑', /쇼핑|기념품|선물|면세|옷|신발|가방|화장품|드러그|드럭|올리브영|돈키|굿즈|인형|부적|마트|백화점|서점|책/],
    ['식비', /밥|식사|점심|저녁|아침|브런치|라멘|라면|우동|국수|스시|초밥|고기|치킨|피자|버거|카페|커피|차\b|빵|디저트|아이스크림|맥주|술|이자카야|간식|편의점|식당|음료|물\b/],
    ['관광', /입장|티켓|관람|박물관|미술관|전망대|투어|체험|공연|테마파크|놀이공원|수족관|동물원|유람선|온천|스파|크루즈/],
  ];
  function category(description, fallback = '식비') { return categoryRules.find(([, rule]) => rule.test(description))?.[0] || fallback; }

  function parse(value, { currency = 'KRW', members = [], self = '', fallbackCategory = '식비' } = {}) {
    const source = String(value || '').normalize('NFC').replace(/\s+/g, ' ').trim();
    const result = { source, description: '', amount: 0, currency, payerKey: '', paymentMethod: '', category: fallbackCategory };
    if (!source) return result;
    let rest = ` ${source} `;
    const priced = [...rest.matchAll(money)].filter(match => (match[4] || '').toLowerCase() !== '동' || currency === 'VND');
    const match = priced.at(-1) || [...rest.matchAll(bare)].at(-1);
    if (match) {
      const symbol = match[1] && priced.length ? match[1].toUpperCase() : '', unit = priced.length ? match[4] : '';
      const raw = priced.length ? match[2] || match[3] : match[1];
      result.amount = amountOf(raw);
      if (symbol) result.currency = symbols[symbol] === 'JPY' && currency === 'CNY' ? 'CNY' : symbol === '$' && currency === 'TWD' ? 'TWD' : symbols[symbol];
      else if (unit) result.currency = unit === '달러' && currency === 'TWD' ? 'TWD' : units[unit.toLowerCase()];
      rest = `${rest.slice(0, match.index)} ${rest.slice(match.index + match[0].length)}`;
    }
    const verb = '(?:냄|냈음|냈다|냈어|낸\\s?것?|내줌|결제함?|계산함?|지불함?|지출|샀음|삼|쏨)';
    const names = members.flatMap(member => {
      const name = String(member.name || '').trim();
      const short = /^[가-힣]{3}$/.test(name) ? name.slice(1) : '';
      return [name, short].filter(text => text.length > 1 || name === text && text).map(text => ({ key: member.key, text }));
    }).concat(self ? ['내', '나', '저', '제'].map(text => ({ key: self, text, pronoun: true })) : []).sort((a, b) => b.text.length - a.text.length);
    for (const { key, text, pronoun } of names) {
      const particle = pronoun ? '(?:가|는)?' : '(?:\\s?님)?(?:이가|이|가|은|는)?';
      const paid = rest.match(new RegExp(`\\s${escape(text)}${particle}\\s*${verb}(?=\\s)`, 'i')) || !pronoun && rest.match(new RegExp(`\\s${escape(text)}(?:\\s?님)?(?:이|가)?\\s*$`, 'i'));
      if (!paid) continue;
      result.payerKey = key;
      rest = `${rest.slice(0, paid.index)} ${rest.slice(paid.index + paid[0].length)}`;
      break;
    }
    const method = rest.match(/\s(현금|카드|신용카드|체크카드)(?:로)?(?:\s*(?:결제|계산|냄))?(?=\s)/);
    if (method) { result.paymentMethod = method[1] === '현금' ? 'cash' : 'card'; rest = rest.replace(method[0], ' '); }
    result.description = rest.replace(/\s+/g, ' ').replace(/^[\s,·:/-]+|[\s,·:/-]+$/g, '').trim();
    result.category = category(result.description, fallbackCategory);
    return result;
  }
  return Object.freeze({ parse, category });
});
