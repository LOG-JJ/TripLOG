(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('../../shared/expense-allocation') : root.TripLog.shared.expenseAllocation);
  if (node) module.exports = api;
  root.TripLog?.register('features.expenses.receiptItems', api);
})(typeof window === 'undefined' ? globalThis : window, function (Allocation) {
  'use strict';
  // Reads the priced lines of a receipt and turns "who had what" into shares.
  const clean = value => String(value || '').normalize('NFKC').replace(/[\t\u00a0]/g, ' ').replace(/\s+/g, ' ').trim();
  const money = '[¥₩$€£฿]?\\s*(\\d{1,3}(?:[,.]\\d{3})+(?:\\.\\d{1,2})?|\\d+(?:\\.\\d{1,2})?)\\s*(?:원|円|엔|元|€|฿|₩)?\\s*(?:[*※軽]|[A-Z])?';
  const priced = new RegExp(`^(.*\\S)\\s+${money}$`), alone = new RegExp(`^${money}$`);
  // Words that end the list of goods or describe the paper, not the goods.
  const ends = /합\s*계|총\s*(?:액|금액|결제)|결제\s*금액|받을\s*금액|청구|小計|合\s*計|お会計|支払|\b(?:sub\s*)?total\b|amount\s*due|balance/i;
  const skip = /(?:tel|phone|fax|date|time|invoice|receipt|table|cashier|order)\b|전화|사업자|승인|카드|현금|거스름|부가세|공급가|면세|과세|할인|쿠폰|봉사료|주소|대표|번호|일시|税|割引|お釣|お預|現金|カード|電話|登録|番号|日時|\btax\b|\bvat\b|\btip\b|discount|change|cash|visa|master|\d{4}[./-]\d{1,2}[./-]\d{1,2}|\d{1,2}:\d{2}/i;
  const number = value => { const text = String(value), dots = text.split('.'); return Number((dots.length > 1 && dots.at(-1).length === 3 ? text.replace(/[.,]/g, '') : text.replaceAll(',', ''))); };
  function goods(name) {
    let count = 1, label = name.replace(/^[\d\s.*#-]{0,6}(?=[^\d\s])/, '').trim();
    // Quantities print as "x 2", "2 개", or as a column before the price.
    const before = /^(.*?)\s*(?:[x×*]\s*(\d{1,3})|(\d{1,3})\s*(?:개|잔|병|점|点|個|ea|pcs?))\s*(?:[¥₩$€£@]?\s*[\d,.]+)?$/i.exec(label), column = !before && /^(.*[^\d\s])\s+(?:[¥₩$€£@]?\s*[\d,.]{2,}\s+)?(\d{1,2})$/.exec(label);
    if (before) { label = before[1]; count = Number(before[2] || before[3]); } else if (column) { label = column[1]; count = Number(column[2]); }
    label = label.replace(/\s+[¥₩$€£@]?\s*[\d,.]{3,}$/, '').replace(/[\s.:·*_-]+$/, '').trim();
    return { name: label.slice(0, 60), count: count > 0 && count < 1000 ? count : 1 };
  }
  function read(input, { total = 0 } = {}) {
    const lines = (Array.isArray(input) ? input : String(input || '').split(/\r?\n/)).map(line => clean(line?.text ?? line)).filter(Boolean), rows = [];
    let waiting = '';
    for (const line of lines) {
      if (ends.test(line)) { if (rows.length) break; waiting = ''; continue; }
      if (skip.test(line)) { waiting = ''; continue; }
      const same = priced.exec(line), only = !same && alone.exec(line), amount = number(same ? same[2] : only ? only[1] : NaN), name = same ? same[1] : only ? waiting : '';
      if (Number.isFinite(amount) && amount > 0 && /\p{L}{2}|[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(name) && (!total || amount <= total * 1.5)) { const row = goods(name); if (row.name) rows.push({ ...row, amount }); waiting = ''; }
      else waiting = same || only ? '' : line;
    }
    return rows.slice(0, 60);
  }
  // Tax and discounts follow what everyone had. rows: [{ amount, who }]
  function divide(won, rows, keys) {
    const weights = keys.map(() => 0);
    for (const row of rows) { const who = keys.filter(key => row.who.includes(key)); if (!who.length || !(row.amount > 0)) continue; for (const key of who) weights[keys.indexOf(key)] += Math.round(row.amount * 10000 / who.length); }
    if (!(won > 0) || !weights.some(Boolean)) return null;
    return Object.fromEntries(Allocation.distribute(won, weights).map((value, i) => [keys[i], value]));
  }
  // Which printed line each result came from, for marking the photo.
  function locate(input, result) {
    const lines = (Array.isArray(input) ? input : []).filter(line => line?.box), has = (line, value) => value && clean(line.text).toLowerCase().includes(clean(value).toLowerCase()), digits = line => (clean(line.text).match(/\d[\d.,]*/g) || []).map(number);
    const total = result.amount ? lines.filter(line => digits(line).includes(result.amount)) : [], day = (result.date || '').split('-');
    return { merchant: lines.find(line => has(line, result.merchant))?.box || null, date: day.length === 3 ? lines.find(line => { const all = digits({ text: line.text.replace(/[./-]/g, ' ') }); return all.includes(Number(day[0])) && all.includes(Number(day[1])) && all.includes(Number(day[2])); })?.box || null : null, total: (total.find(line => ends.test(clean(line.text))) || total.at(-1))?.box || null };
  }
  return Object.freeze({ read, divide, locate });
});
