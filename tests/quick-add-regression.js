const assert = require('node:assert/strict');
const { parse, category } = require('../src/app/features/quick-add/line-parser');
const { find, mark } = require('../src/app/features/search/model');

const members = [{ key: 'leader', name: '서윤' }, { key: 'companion:jm', name: '지민' }, { key: 'companion:ms', name: '김민수' }];
const read = (line, currency = 'JPY') => parse(line, { currency, members, self: 'leader' });
const expect = (line, values, currency) => {
  const result = read(line, currency);
  for (const [key, value] of Object.entries(values)) assert.equal(result[key], value, `${line}: ${key}`);
};

expect('라멘 3400엔 지민이 냄', { description: '라멘', amount: 3400, currency: 'JPY', payerKey: 'companion:jm', category: '식비' });
expect('택시 1만2천원 카드', { description: '택시', amount: 12000, currency: 'KRW', paymentMethod: 'card', category: '교통' });
expect('점심 3만 5천원 내가 냄', { description: '점심', amount: 35000, payerKey: 'leader' });
expect('입장권 1.5만원 민수가 냄', { description: '입장권', amount: 15000, payerKey: 'companion:ms', category: '관광' });
expect('커피 2잔 1,200엔 현금', { description: '커피 2잔', amount: 1200, paymentMethod: 'cash' });
expect('¥980 물', { description: '물', amount: 980, currency: 'JPY' });
expect('기념품 25', { description: '기념품', amount: 25, currency: 'USD', category: '쇼핑' }, 'USD');
expect('커피 2잔', { description: '커피 2잔', amount: 0 });
expect('지민이랑 저녁 8000엔', { description: '지민이랑 저녁', payerKey: '', amount: 8000 });
expect('<b>빵</b> 300엔', { description: '<b>빵</b>', amount: 300 });
expect('', { description: '', amount: 0, currency: 'JPY' });
assert.equal(parse('라멘 900엔').payerKey, '', 'No roster means no guessed payer');
assert.equal(category('모르는 말', '기타'), '기타', 'Unknown words keep the given category');

const trips = [{ id: 'a',
  itineraryItems: [{ id: 'late', place: '시부야 스카이', date: '2026-11-04', time: '10:00' }, { id: 'early', place: '시부야 스카이', date: '2026-11-03', time: '16:10' }, null],
  entries: [{ id: 'e1', description: '시부야 스카이 입장권', category: '관광', date: '2026-11-03' }] }, { id: 'b', entries: [{ id: 'e2', description: 'ＳＫＹ 카페', note: '창가' }] }];
const bookings = trip => trip.id === 'a' ? [{ id: 'r1', title: '시부야 스카이', reference: 'K82M7N' }] : [];
const before = JSON.stringify(trips);
const ids = rows => rows.map(({ row }) => row.id);
let result = find(trips, '스카이 시부야', bookings);
assert.deepEqual([ids(result.plans), ids(result.bookings), ids(result.expenses)], [['early', 'late'], ['r1'], ['e1']], 'Words match in any order and plans follow time');
assert.deepEqual(ids(find(trips, 'k82m', bookings).bookings), ['r1'], 'Booking references are searchable');
result = find(trips, 'sky 창가', bookings);
assert.deepEqual([ids(result.expenses), result.expenses[0].trip.id], [['e2'], 'b'], 'Widths and case are ignored and the owning trip is kept');
assert.deepEqual(ids(find(trips, '  ', bookings).plans), [], 'A blank query finds nothing');
assert.equal(JSON.stringify(trips), before, 'Searching never changes trips');
assert.deepEqual(mark('시부야 스카이', '스카이'), ['시부야 ', '스카이', '']);
assert.deepEqual(mark('<img>', 'zz'), ['<img>', '', '']);
console.log('PASS quick add and search: one-line amounts, currencies, payer, payment method and category; word search, ordering, trip ownership and unchanged input.');
