// Synthetic trips matching the approved "my trips" mockups; never real records.
// Reference day: 2026-11-03.
const [tokyo] = require('./app-redesign');
const plain = (id, tripName, city, country, countryCode, startDate, endDate, coverColor, extra = {}) => ({
  id, tripName, city, country, countryCode, travelMode: countryCode === 'KR' ? 'domestic' : 'overseas', startDate, endDate, coverColor, selectedDate: startDate,
  currencyCode: countryCode === 'KR' ? 'KRW' : countryCode === 'JP' ? 'JPY' : countryCode === 'FR' ? 'EUR' : 'THB', totalBudget: 0, entries: [], itineraryItems: [], packingList: [], companions: [], ...extra,
});
const people = names => names.map((name, index) => ({ id: `friend-${index}`, name }));
module.exports = [
  { ...structuredClone(tokyo), coverColor: 'pink' },
  plain('my-jeju', '제주 겨울 여행', '제주', '대한민국', 'KR', '2026-12-19', '2026-12-26', 'mint', { companions: people(['지민', '도현', '서연']) }),
  plain('my-paris', '첫 유럽', '파리', '프랑스', 'FR', '2027-04-03', '2027-04-11', 'lilac', { companions: people(['지민']) }),
  plain('my-osaka', '추석 가족여행', '오사카·교토', '일본', 'JP', '2026-09-25', '2026-09-28', 'orange', { companions: people(['지민', '도현', '서연', '하준']), packingList: Array.from({ length: 16 }, (_, index) => ({ id: `pack-${index}`, name: `준비물 ${index + 1}`, checked: true })) }),
  plain('my-gangneung', '강릉 주말여행', '강릉', '대한민국', 'KR', '2026-06-13', '2026-06-14', 'sky'),
  plain('my-gyeongju', '경주 벚꽃', '경주', '대한민국', 'KR', '2026-04-04', '2026-04-05', 'mint', { companions: people(['지민']) }),
  plain('my-bangkok', '방콕 새해', '방콕', '태국', 'TH', '2025-12-30', '2026-01-03', 'yellow'),
];
