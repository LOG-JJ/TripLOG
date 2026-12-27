// Synthetic Tokyo trip matching the approved redesign mockups; never a real record.
const day = n => `2026-11-0${n + 1}`, rate = 950;
const entry = (id, date, category, description, value, payerKey, extra = {}) => ({
  id, date, category, description, note: '', paymentMethod: 'card', payerKey, createdAt: 1, paymentDate: date === '__pretrip__' ? '2026-10-20' : date,
  ...(value.jpy ? { mode: 'overseas', currency: 'JPY', currencySymbol: '¥', currencyUnit: '엔', exchangeBase: 100, exchangeRate: rate, foreignAmount: value.jpy, amount: Math.round(value.jpy * rate / 100) }
    : { mode: 'overseas', currency: 'KRW', currencySymbol: '₩', currencyUnit: '원', exchangeBase: 1, exchangeRate: 1, foreignAmount: value.krw, amount: value.krw }), ...extra,
});
const plan = (id, date, time, endTime, place, theme, extra = {}) => ({ id, date, time, endTime, place, location: `도쿄 ${place}`, theme, createdAt: 1, ...extra });
const tokyo = {
  id: 'redesign-tokyo', tripName: '도쿄, 느긋한 가을 여행', travelMode: 'overseas', country: '일본', countryCode: 'JP', city: '도쿄',
  startDate: day(1), endDate: day(5), selectedDate: day(2), currencyCode: 'JPY', currencySymbol: '¥', currencyUnit: '엔', exchangeRate: rate, exchangeBase: 100, totalBudget: 2700000,
  companions: [{ id: 'jm', name: '지민' }, { id: 'dh', name: '도현' }],
  entries: [
    entry('air', '__pretrip__', '교통', '인천–나리타 왕복 3인', { krw: 960000 }, 'leader', { pretripType: 'flight', flightAirline: 'ZIPAIR', flightNumber: 'ZG 042', flightFrom: 'ICN 인천', flightTo: 'NRT 나리타', flightDepartDate: day(1), flightDepartTime: '10:20', flightReturnDate: day(5), flightReturnDepartTime: '13:10' }),
    entry('hotel', '__pretrip__', '숙소', '니시스가모 호텔 4박', { krw: 612000 }, 'companion:jm', { pretripType: 'hotel', hotelName: '니시스가모 호텔', hotelCheckIn: day(1), hotelCheckOut: day(5) }),
    entry('sky-pay', '__pretrip__', '관광', '시부야 스카이 입장권 3매', { jpy: 8100 }, 'leader'),
    entry('esim', '__pretrip__', '기타', 'eSIM 5일권 3개', { krw: 29700 }, 'companion:dh'),
    entry('nex', day(1), '교통', '나리타 익스프레스 3매', { jpy: 9210 }, 'leader'),
    entry('cvs', day(1), '식비', '편의점 간식', { jpy: 3240 }, 'companion:dh', { paymentMethod: 'cash' }),
    entry('iza', day(1), '식비', '스가모 이자카야', { jpy: 11400 }, 'companion:jm'),
    entry('coffee', day(2), '식비', '아침 커피와 토스트', { jpy: 1860 }, 'companion:dh'),
    entry('omamori', day(2), '쇼핑', '메이지신궁 부적', { jpy: 1500 }, 'leader', { paymentMethod: 'cash' }),
    entry('lunch-pay', day(2), '식비', '하라주쿠 점심', { jpy: 4650 }, 'leader'),
  ],
  packingList: ['여권', 'eSIM', '충전기', '보조배터리', '상비약', '접이식 우산', '엔화 현금'].map((name, i) => ({ id: `pack-${i}`, name, checked: i < 3 })),
  travelCompanion: { timeZone: 'Asia/Tokyo', completedItineraryIds: ['shrine', 'lunch'], lockedItineraryIds: [], reservations: [
    { id: 'sky', type: 'activity', title: '시부야 스카이 입장권', date: day(2), time: '16:10', reference: 'K82M7N', guests: '3', location: '도쿄 시부야구 시부야 2-24-12' },
    { id: 'museum', type: 'activity', title: '도쿄국립박물관', date: day(3), time: '14:10', reference: 'TNM-20418' },
    { id: 'nex', type: 'transport', transportKind: 'train', title: '나리타 익스프레스', from: '나리타공항', to: '신주쿠역', date: day(1), time: '13:40', endTime: '15:00', reference: 'NEX-5678' },
  ] },
  itineraryItems: [
    plan('airport', day(1), '12:55', '13:30', '나리타공항 도착', 'transport'), plan('train', day(1), '13:40', '15:30', '나리타 익스프레스', 'transport'),
    plan('checkin', day(1), '16:30', '17:00', '니시스가모 호텔 체크인', 'lodging'), plan('izakaya', day(1), '19:00', '20:30', '스가모 이자카야', 'food'),
    plan('shrine', day(2), '10:00', '11:20', '메이지신궁', 'sightseeing', { themeSubtype: 'shrine' }), plan('lunch', day(2), '11:50', '13:10', '하라주쿠 점심', 'food', { themeSubtype: 'restaurant' }),
    plan('omotesando', day(2), '13:30', '15:40', '오모테산도', 'shopping'),
    plan('sky', day(2), '16:10', '17:40', '시부야 스카이', 'sightseeing', { themeSubtype: 'tower', linkedReservationId: 'manual:sky', transits: [{ trans: 'walk', duration: 6 }, { trans: 'train', duration: 2 }, { trans: 'walk', duration: 9 }] }),
    plan('bar', day(2), '18:10', '20:00', '신주쿠 이자카야', 'food', { themeSubtype: 'bar', trans: 'train', duration: 12 }), plan('return', day(2), '20:30', '', '니시스가모 호텔', 'lodging', { themeSubtype: 'hotel' }),
    plan('ueno', day(3), '12:10', '13:30', '우에노 시장', 'shopping'), plan('museum', day(3), '14:10', '16:00', '도쿄국립박물관', 'sightseeing'),
  ],
};
const empty = { ...structuredClone(tokyo), id: 'redesign-empty', tripName: '새 여행', totalBudget: 0, companions: [], entries: [], itineraryItems: [], packingList: [], travelCompanion: { timeZone: 'Asia/Tokyo', reservations: [] } };
const long = { ...structuredClone(tokyo), id: 'redesign-long', tripName: '도쿄에서 시작해 가마쿠라와 하코네까지 천천히 돌아보는 우리 가족 가을 여행' };
const domestic = { ...structuredClone(empty), id: 'redesign-jeju', tripName: '제주 주말', travelMode: 'domestic', country: '대한민국', countryCode: 'KR', city: '제주', currencyCode: 'KRW', startDate: '2026-11-20', endDate: '2026-11-22', travelCompanion: { reservations: [] },
  itineraryItems: [plan('jeju-sky', '2026-11-20', '11:00', '12:00', '하늘 카페', 'food')] };
module.exports = [tokyo, empty, long, domestic];
