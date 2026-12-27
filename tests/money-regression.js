// Money marks and receipt lines, without a browser.
const assert = require('node:assert/strict');
const Marks = require('../src/app/features/settlement/marks'), Items = require('../src/app/features/expenses/receipt-items');
const members = ['leader', 'companion:a', 'companion:b'].map(key => ({ key })), summaries = [{ key: 'leader', balance: 50000 }, { key: 'companion:a', balance: -30000 }, { key: 'companion:b', balance: -20000 }];
let trip = { settlement: { itemSplits: { keep: 1 }, customShares: { old: 7 } } };
trip = { settlement: Marks.send(trip, { fromKey: 'companion:a', toKey: 'leader', amount: 10000 }, { at: '2026-10-24', by: 'leader' }) }; trip = { settlement: Marks.send(trip, { fromKey: 'companion:a', toKey: 'leader', amount: 20000 }, { at: '2026-10-25' }) };
assert.equal(trip.settlement.customShares.old, 7); assert.equal(trip.settlement.itemSplits.keep, 1); assert.equal(Marks.transfers(trip, members)[0].amount, 30000, 'money sent twice adds up');
assert.deepEqual(Marks.balances(summaries, Marks.transfers(trip, members)).map(row => row.balance), [20000, 0, -20000]); assert.deepEqual(Marks.transfers(trip, members.slice(0, 1)), [], 'a person who left is not counted');
trip = { settlement: Marks.clear(trip, Marks.transfers(trip)) }; assert.deepEqual(Marks.transfers(trip), []);
trip = { settlement: Marks.setBudgets(trip, { 식비: 300000.4, 교통: -5 }) }; assert.deepEqual(Marks.budgets(trip), { 식비: 300000 }); trip = { settlement: Marks.setAccount(trip, 'leader', ' 은행 1 ') }; assert.equal(Marks.account(trip, 'leader'), '은행 1');
assert.equal(Marks.alert({}), true); assert.equal(Marks.alert({ settlement: Marks.setAlert({}, false) }), false); assert.deepEqual(Marks.transfers({ settlement: { customShares: { 'transfer:a>b': { amount: 'x' }, 'transfer:': 1 } } }), []);
const rows = Items.read('식당\n2026/11/03 13:05\n天丼 × 2 ¥3,300\nざるそば ¥1,100\nお茶 ¥250\n合計 ¥4,650', { total: 4650 }).rows ?? Items.read('天丼 × 2 ¥3,300\nざるそば ¥1,100\nお茶 ¥250\n合計 ¥4,650', { total: 4650 });
assert.deepEqual(rows.map(row => [row.name, row.count, row.amount]), [['天丼', 2, 3300], ['ざるそば', 1, 1100], ['お茶', 1, 250]]);
const keys = members.map(member => member.key), shares = Items.divide(44175, rows.map((row, i) => ({ ...row, who: i ? keys : ['leader'] })), keys), given = shares.shares || shares;
assert.equal(Object.values(given).reduce((sum, value) => sum + value, 0), 44175, 'every won is given to someone'); assert(given.leader > given['companion:a']);
console.log('PASS money: transfers, balances after sending, budgets, accounts and receipt lines divided to the won.');
