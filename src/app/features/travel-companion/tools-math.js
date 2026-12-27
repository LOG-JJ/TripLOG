(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.TripLog.register('features.travelCompanion.toolsMath', api);
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  const minutes = value => /^\d{2}:\d{2}$/.test(value || '') ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : null;
  const clock = value => { const m = ((Math.round(value) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  const span = value => { const m = Math.max(0, Math.round(value)); return m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}` : `${m}분`; };

  /* ---- Money ---- */
  // "42÷3" and the like; anything unfinished counts as what is there so far.
  function sum(text) {
    const parts = String(text || '').replaceAll(',', '').split('÷').filter((part, i) => part !== '' || i === 0).map(Number); if (!parts.length || parts.some(value => !Number.isFinite(value))) return null;
    return parts.slice(1).reduce((value, by) => by ? value / by : value, parts[0]);
  }
  function type(text, key) {
    const last = String(text).split('÷').at(-1);
    if (key === 'del') return text.slice(0, -1);
    if (key === '÷') return !text || text.endsWith('÷') || text.split('÷').length > 3 ? text : `${text}÷`;
    if (key === '.') return last.includes('.') ? text : `${text}${last ? '.' : '0.'}`;
    if (last.replace('.', '').length + key.length > 12 || /\.\d{2}$/.test(last)) return text;
    if (/^0$/.test(last)) return /^0+$/.test(key) ? text : text.slice(0, -1) + key;
    return !last && /^0+$/.test(key) ? `${text}0` : text + key;
  }
  // Paper and coins for an amount, large first.
  function notes(value, list) {
    let left = Math.round(value * 100); const rows = [];
    for (const unit of [...list].sort((a, b) => b - a)) { const count = Math.floor(left / Math.round(unit * 100)); if (count) { rows.push([unit, count]); left -= count * Math.round(unit * 100); } }
    return { rows, rest: left / 100 };
  }
  // Which coins to hand over: the exact amount when it can be made, heavy coins
  // first; otherwise as much as fits, and the rest is paid with paper.
  function purse(price, coins) {
    const list = coins.map(([value, count]) => [Math.round(value * 100), Math.max(0, Math.floor(count))]).filter(row => row[0] > 0).sort((a, b) => b[0] - a[0]), cents = Math.round(price * 100), div = (a, b) => b ? div(b, a % b) : a, unit = list.reduce((a, row) => div(a, row[0]), 0) || 1;
    const all = list.reduce((a, [value, count]) => a + value * count, 0), goal = Math.floor(Math.min(cents, all) / unit); if (goal <= 0 || goal > 400000) return { use: [], paid: 0, rest: Math.max(0, cents) / 100, exact: cents === 0 };
    const reach = [new Uint8Array(goal + 1)]; reach[0][0] = 1;
    for (let i = list.length - 1; i >= 0; i--) { const before = reach[0], next = Uint8Array.from(before), value = list[i][0] / unit; for (let k = 0, step = 1, left = list[i][1]; left > 0; k++, step *= 2) { const take = Math.min(step, left) * value; left -= Math.min(step, left); for (let s = goal; s >= take; s--) if (next[s - take]) next[s] = 1; } reach.unshift(next); }
    let at = goal; while (at > 0 && !reach[0][at]) at--;
    const use = [], paid = at * unit; list.forEach(([value, count], i) => { const step = value / unit; let n = Math.min(count, Math.floor(at / step)); while (n > 0 && !reach[i + 1][at - n * step]) n--; if (n) use.push([value / 100, n]); at -= n * step; });
    return { use, paid: paid / 100, rest: (cents - paid) / 100, exact: paid === cents };
  }
  // The smallest usual top-up that covers what is missing.
  function topUp(missing, steps) { if (missing <= 0) return 0; const step = [...steps].sort((a, b) => a - b).find(value => value >= missing); if (step) return step; const most = Math.max(...steps, 1); return Math.ceil(missing / most) * most; }

  /* ---- Sizes ---- */
  const EU = [35.5, 36, 36.5, 37.5, 38, 39, 40, 40.5, 41, 42, 42.5, 43, 44, 44.5, 45, 45.5, 46];
  function shoe(mm) { const at = Math.max(220, Math.min(300, Math.round(mm / 5) * 5)), men = (at - 180) / 10; return { mm: at, UK: at >= 250 ? men - 1 : men - .5, EU: EU[(at - 220) / 5], women: men + 1, men, JP: at / 10 }; }
  const CLOTHES = { women: [['44', 'XS', 34, 2, 6, 7], ['55', 'S', 36, 4, 8, 9], ['66', 'M', 38, 6, 10, 11], ['77', 'L', 40, 8, 12, 13], ['88', 'XL', 42, 10, 14, 15]], men: [['90', 'S', 46, 36, 36, 'S'], ['95', 'M', 48, 38, 38, 'M'], ['100', 'L', 50, 40, 40, 'L'], ['105', 'XL', 52, 42, 42, 'LL'], ['110', '2XL', 54, 44, 44, '3L']] };
  const wear = c => c >= 28 ? ['반팔, 얇은 옷', 'glasses'] : c >= 23 ? ['반팔, 얇은 긴팔', 'glasses'] : c >= 17 ? ['긴팔, 얇은 겉옷', 'coat'] : c >= 10 ? ['니트, 겉옷', 'knit'] : c >= 4 ? ['코트, 니트', 'coat'] : ['패딩, 목도리', 'knit'];

  /* ---- On the way ---- */
  // From the take-off backwards. Bag drop closes an hour ahead.
  function airport(takeoff, { spare = 105, ride = 60, walk = 0, tax = false } = {}) {
    const at = takeoff - spare, rows = [], bags = takeoff - 60;
    rows.push({ key: 'leave', at: at - ride - walk, note: walk }); if (walk) rows.push({ key: 'ride', at: at - ride, note: ride });
    rows.push({ key: 'arrive', at }); let next = at + Math.min(10, spare / 10);
    if (tax && spare >= 90) { rows.push({ key: 'tax', at: next }); next += 15; }
    if (next < bags) rows.push({ key: 'bags', at: next, note: bags });
    rows.push({ key: 'gate', at: Math.max(at, bags), note: 30 }, { key: 'board', at: takeoff - 30 }); return { rows, leave: rows[0].at, spare, late: spare < 60 };
  }
  // Batteries: watt hours decide where they go. 100 and 160 are the usual limits.
  function battery(text) {
    const wh = /(\d+(?:\.\d+)?)\s*wh/i.exec(text), mah = /(\d[\d,]{3,6})\s*(?:mah|밀리|$)/i.exec(String(text).trim()), value = wh ? Number(wh[1]) : mah ? Math.round(Number(mah[1].replaceAll(',', '')) * 3.7 / 100) / 10 : null;
    return value === null || value <= 0 || value > 5000 ? null : { wh: Math.round(value * 10) / 10, state: value <= 100 ? 'ok' : value <= 160 ? 'ask' : 'no' };
  }
  const awake = time => { const m = minutes(time); return m !== null && m >= 480 && m < 1320; };
  // A room card or notice: the lines that name a network and its password.
  function wifiText(text) {
    const lines = String(text || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean), out = { ssid: '', password: '' }, name = /^.*?(?:ssid|network(?:\s*name)?|wi-?\s?fi(?:\s*(?:name|id))?|와이파이(?:\s*이름)?|네트워크(?:\s*이름)?|아이디|\bid\b)\s*[:：=\-]?\s*/i, key = /^.*?(?:pass\s?word|passwort|mot de passe|contrase\S+|\bpw\b|\bp\/w\b|비밀\s?번호|비번|암호|\bkey\b)\s*[:：=\-]?\s*/i;
    lines.forEach((line, i) => { for (const [field, word] of [['password', key], ['ssid', name]]) { if (out[field] || !word.test(line)) continue; const rest = line.replace(word, '').trim(), value = rest || (lines[i + 1] && !key.test(lines[i + 1]) && !name.test(lines[i + 1]) ? lines[i + 1] : ''); if (value) out[field] = field === 'password' ? value.split(/\s+/)[0] : value.slice(0, 32); break; } });
    return out;
  }
  return Object.freeze({ wifiText, minutes, clock, span, sum, type, notes, purse, topUp, shoe, CLOTHES, wear, airport, battery, awake });
});
