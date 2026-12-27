(function (root, factory) {
  'use strict';
  const node = typeof module === 'object' && module.exports, api = factory(node ? require('./tools-model') : root.TripLog.features.travelCompanion.toolsModel);
  if (node) module.exports = api; else root.TripLog.register('features.travelCompanion.toolsFacts', api);
})(typeof window === 'undefined' ? globalThis : window, function (Model) {
  'use strict';
  // What changes with the country: money, sockets, numbers, customs. A field
  // left out is not known for certain and is shown as something to check.
  // name | language | currency | plugs | volts | first number to call | tip | smallest purchase for a tax refund | rough refund share
  const T = {
    KR: '대한민국|한국어|KRW|C·F|220|119|없음|15000|.07', JP: '일본|일본어|JPY|A|100|119|없음|5000|.09', TW: '대만|중국어|TWD|A·B|110|119|없음|2000|.04', HK: '홍콩|광둥어|HKD|G|220|999|선택|x', MO: '마카오|광둥어|MOP|G|220|999|선택|x',
    CN: '중국|중국어|CNY|A·C·I|220|110|없음|200|.09', TH: '태국|태국어|THB|A·C·O|230|191|선택|2000|.05', SG: '싱가포르|영어|SGD|G|230|999|없음|100|.07', VN: '베트남|베트남어|VND|A·C·F|220|113|선택|2000000|.07', PH: '필리핀|영어|PHP|A·B·C|220|911|10%|',
    ID: '인도네시아|인도네시아어|IDR|C·F|230|112|선택|', MY: '말레이시아|말레이어|MYR|G|240|999|선택|x', GU: '괌|영어|USD|A·B|110|911|10 – 15%|x', US: '미국|영어|USD|A·B|120|911|15 – 20%|x', CA: '캐나다|영어|CAD|A·B|120|911|15 – 20%|x', MX: '멕시코|스페인어|MXN|A·B|127|911|10 – 15%|',
    GB: '영국|영어|GBP|G|230|999|10 – 12.5%|x', IE: '아일랜드|영어|EUR|G|230|112|10 – 12%|', FR: '프랑스|프랑스어|EUR|C·E|230|112|선택|100.01|.12', IT: '이탈리아|이탈리아어|EUR|C·F·L|230|112|선택|70.01|.12', ES: '스페인|스페인어|EUR|C·F|230|112|선택|0|.12', PT: '포르투갈|포르투갈어|EUR|C·F|230|112|선택|61.5|.12',
    DE: '독일|독일어|EUR|C·F|230|112|5 – 10%|50.01|.11', AT: '오스트리아|독일어|EUR|C·F|230|112|5 – 10%|75.01|.12', CH: '스위스|독일어|CHF|C·J|230|112|선택|300|.05', NL: '네덜란드|네덜란드어|EUR|C·F|230|112|선택|50|.12', BE: '벨기에|네덜란드어|EUR|C·E|230|112|선택|125.01|.12', CZ: '체코|체코어|CZK|C·E|230|112|10%|2001|.13',
    HU: '헝가리|헝가리어|HUF|C·F|230|112|10%|', PL: '폴란드|폴란드어|PLN|C·E|230|112|10%|200|.13', GR: '그리스|그리스어|EUR|C·F|230|112|5 – 10%|50.01|.13', HR: '크로아티아|크로아티아어|EUR|C·F|230|112|10%|', SE: '스웨덴|스웨덴어|SEK|C·F|230|112|선택|200|.13', DK: '덴마크|덴마크어|DKK|C·E·K|230|112|선택|',
    NO: '노르웨이|노르웨이어|NOK|C·F|230|112|선택|', FI: '핀란드|핀란드어|EUR|C·F|230|112|선택|40|.12', IS: '아이슬란드|아이슬란드어|ISK|C·F|230|112|없음|', TR: '튀르키예|튀르키예어|TRY|C·F|230|112|5 – 10%|', AE: '아랍에미리트|아랍어|AED|G|230|999|10%|250|.04', AU: '호주|영어|AUD|I|230|000|선택|300|.09', NZ: '뉴질랜드|영어|NZD|I|230|111|없음|x',
    IN: '인도|힌디어|INR|C·D·M|230|112|10%|', KH: '캄보디아|크메르어|KHR|A·C·G|230|117|선택|', LA: '라오스|라오어|LAK|A·B·C|230|191|선택|', MN: '몽골|몽골어|MNT|C·E|230|102|10%|', MV: '몰디브|디베히어|MVR|D·G|230|119|10%|', EG: '이집트|아랍어|EGP|C·F|220|122|10%|', MA: '모로코|아랍어|MAD|C·E|220|19|10%|', ZA: '남아프리카공화국|영어|ZAR|C·M·N|230|112|10 – 15%|' };
  // Signs, small money and paper. Smallest unit is worked out from the coins.
  const M = {
    KRW: ['₩', [500, 100, 50, 10], [50000, 10000, 5000, 1000]], JPY: ['¥', [500, 100, 50, 10, 5, 1], [10000, 5000, 1000]], TWD: ['NT$', [50, 10, 5, 1], [1000, 500, 100]], HKD: ['HK$', [10, 5, 2, 1, .5, .2, .1], [1000, 500, 100, 50, 20]], MOP: ['MOP$', [10, 5, 1, .5], [1000, 500, 100, 50, 20]],
    CNY: ['¥', [1, .5, .1], [100, 50, 20, 10, 5]], THB: ['฿', [10, 5, 2, 1], [1000, 500, 100, 50, 20]], SGD: ['S$', [1, .5, .2, .1, .05], [100, 50, 10, 5, 2]], VND: ['₫', [], [500000, 200000, 100000, 50000, 20000, 10000, 5000, 2000, 1000]], PHP: ['₱', [20, 10, 5, 1], [1000, 500, 200, 100, 50]], IDR: ['Rp', [1000, 500, 200, 100], [100000, 50000, 20000, 10000, 5000, 2000]],
    MYR: ['RM', [.5, .2, .1, .05], [100, 50, 20, 10, 5, 1]], USD: ['$', [.25, .1, .05, .01], [100, 50, 20, 10, 5, 1]], CAD: ['C$', [2, 1, .25, .1, .05], [100, 50, 20, 10, 5]], MXN: ['MX$', [10, 5, 2, 1, .5], [1000, 500, 200, 100, 50, 20]], GBP: ['£', [2, 1, .5, .2, .1, .05, .02, .01], [50, 20, 10, 5]], EUR: ['€', [2, 1, .5, .2, .1, .05, .02, .01], [200, 100, 50, 20, 10, 5]],
    CHF: ['CHF', [5, 2, 1, .5, .2, .1, .05], [200, 100, 50, 20, 10]], CZK: ['Kč', [50, 20, 10, 5, 2, 1], [5000, 2000, 1000, 500, 200, 100]], HUF: ['Ft', [200, 100, 50, 20, 10, 5], [20000, 10000, 5000, 2000, 1000, 500]], PLN: ['zł', [5, 2, 1, .5, .2, .1, .05, .02, .01], [500, 200, 100, 50, 20, 10]], SEK: ['kr', [10, 5, 2, 1], [1000, 500, 200, 100, 50, 20]], DKK: ['kr', [20, 10, 5, 2, 1, .5], [1000, 500, 200, 100, 50]],
    NOK: ['kr', [20, 10, 5, 1], [1000, 500, 200, 100, 50]], ISK: ['kr', [100, 50, 10, 5, 1], [10000, 5000, 1000, 500]], TRY: ['₺', [5, 1, .5, .25], [200, 100, 50, 20, 10]], AED: ['AED', [1, .5, .25], [1000, 500, 200, 100, 50, 20, 10, 5]], AUD: ['A$', [2, 1, .5, .2, .1, .05], [100, 50, 20, 10, 5]], NZD: ['NZ$', [2, 1, .5, .2, .1], [100, 50, 20, 10, 5]],
    INR: ['₹', [10, 5, 2, 1], [500, 200, 100, 50, 20]], KHR: ['៛', [], [100000, 50000, 20000, 10000, 5000, 2000, 1000]], LAK: ['₭', [], [100000, 50000, 20000, 10000, 5000, 2000, 1000]], MNT: ['₮', [], [20000, 10000, 5000, 1000, 500, 100]], MVR: ['Rf', [2, 1, .5], [1000, 500, 100, 50, 20, 10]], EGP: ['E£', [1, .5], [200, 100, 50, 20, 10, 5]], MAD: ['DH', [10, 5, 2, 1, .5], [200, 100, 50, 20]], ZAR: ['R', [5, 2, 1, .5], [200, 100, 50, 20, 10]] };
  const facts = Object.fromEntries(Object.entries(T).map(([code, line]) => { const [name, language, currency, plug, volt, call, tip, least, share] = line.split('|'); return [code, Object.freeze({ code, name, language, currency, plug, volt: Number(volt), call, tip, tax: least === 'x' ? null : least === '' || least === undefined ? undefined : Number(least), share: Number(share) || 0 })]; }));
  const money = code => { const row = M[code] || [code, [], []], smallest = Math.min(...row[1], ...row[2], 1), places = smallest >= 1 && !['CNY', 'MYR', 'USD', 'CAD'].includes(code) ? 0 : 2; return { code, sign: row[0], coins: row[1], notes: row[2], places: ['THB', 'PHP'].includes(code) ? 2 : places }; };
  // Money the way it is written on a bill there.
  function cash(code, value, places) { const own = money(code), d = places ?? (own.places && !Number.isInteger(Math.round(value * 100) / 100) ? 2 : 0); return `${value < 0 ? '−' : ''}${own.sign}${own.sign.length > 2 ? ' ' : ''}${Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`; }

  /* A place is a city of the offline list, or only a country. */
  function find(id, trip) {
    if (!id || id === 'trip') return trip ? here(trip) : null;
    const city = Model.cities.find(row => row.name === id); if (city) return { ...city, id, facts: facts[city.country] || null };
    if (/^[A-Z]{2}$/.test(id) && facts[id]) { const first = Model.cities.find(row => row.country === id); return { id, name: facts[id].name, country: id, lat: first?.lat, lon: first?.lon, zone: first?.zone || '', facts: facts[id], whole: true }; }
    return null;
  }
  function here(trip) {
    const city = Model.cityList(trip).find(row => row.id === 'destination') || Model.destination(trip), code = trip.countryCode || city?.country || '';
    if (city) return { ...city, id: 'trip', name: trip.city || city.name, facts: facts[code] || null };
    const known = facts[code], first = Model.cities.find(row => row.country === code);
    return { id: 'trip', name: trip.city || known?.name || trip.country || '여행지', country: code, lat: undefined, lon: undefined, zone: trip.travelCompanion?.timeZone || first?.zone || '', facts: known || null };
  }
  const usual = ['런던', '뉴욕', '방콕', '이스탄불', '로마', '도쿄', '파리', '타이베이', '싱가포르', '다낭'].map(name => find(name)).filter(Boolean);
  const places = () => [...Model.cities.map(city => find(city.name)), ...Object.keys(facts).filter(code => !Model.cities.some(city => city.country === code)).map(code => find(code))];
  return Object.freeze({ facts, money, cash, find, here, places, usual, codes: Object.keys(M) });
});
