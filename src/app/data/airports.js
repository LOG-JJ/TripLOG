(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TripLog?.register('data.airports', api);
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  // Airports people fly to from here: code, short name, position.
  const rows = `ICN 인천 37.4602 126.4407|GMP 김포 37.5583 126.7906|PUS 김해 35.1795 128.9382|CJU 제주 33.5113 126.493|TAE 대구 35.8941 128.6589|CJJ 청주 36.7166 127.4991
NRT 나리타 35.772 140.3929|HND 하네다 35.5494 139.7798|KIX 간사이 34.4347 135.244|ITM 이타미 34.7855 135.438|NGO 나고야 34.8584 136.805|FUK 후쿠오카 33.5859 130.451|CTS 신치토세 42.7752 141.6923|OKA 오키나와 26.1958 127.6459|KOJ 가고시마 31.8034 130.7194
TPE 타이베이 25.0797 121.2342|TSA 쑹산 25.0694 121.5525|KHH 가오슝 22.5771 120.35|HKG 홍콩 22.308 113.9185|MFM 마카오 22.1496 113.5916|PEK 베이징 40.0801 116.5846|PKX 베이징 39.5098 116.4105|PVG 상하이 31.1443 121.8083|SHA 훙차오 31.1979 121.3363
SIN 싱가포르 1.3644 103.9915|BKK 방콕 13.69 100.7501|DMK 방콕 13.9126 100.6068|HKT 푸껫 8.1132 98.3169|CNX 치앙마이 18.7668 98.9626|DAD 다낭 16.0439 108.1994|SGN 호찌민 10.8188 106.6519|HAN 하노이 21.2212 105.8072|CXR 나트랑 11.9982 109.2194|PQC 푸꾸옥 10.1698 103.9931|MNL 마닐라 14.5086 121.0194|CEB 세부 10.3075 123.9794|KUL 쿠알라룸푸르 2.7456 101.7099|DPS 발리 -8.7482 115.1672|GUM 괌 13.4834 144.796|SPN 사이판 15.119 145.7294
HNL 호놀룰루 21.3187 -157.9225|LAX 로스앤젤레스 33.9416 -118.4085|SFO 샌프란시스코 37.6213 -122.379|JFK 뉴욕 40.6413 -73.7781|EWR 뉴어크 40.6895 -74.1745|LHR 런던 51.47 -0.4543|CDG 파리 49.0097 2.5479|FCO 로마 41.8003 12.2389|MXP 밀라노 45.6301 8.7255|BCN 바르셀로나 41.2974 2.0833|MAD 마드리드 40.4983 -3.5676|FRA 프랑크푸르트 50.0379 8.5622|MUC 뮌헨 48.3537 11.775|VIE 빈 48.1103 16.5697|PRG 프라하 50.1008 14.26|ZRH 취리히 47.4582 8.5555|AMS 암스테르담 52.3105 4.7683|IST 이스탄불 41.2753 28.7519|DXB 두바이 25.2532 55.3657|SYD 시드니 -33.9399 151.1753|MEL 멜버른 -37.669 144.841`
    .split(/[|\n]/).map(row => { const [code, name, lat, lon] = row.split(' '); return Object.freeze({ code, name, lat: Number(lat), lon: Number(lon) }); });
  const names = Object.freeze(Object.fromEntries(rows.map(row => [row.code, row.name]))), codes = new Map(rows.map(row => [row.code, row]));
  // "나리타공항", "인천국제공항 T2", "NRT": the airport a traveler means by it.
  function find(value) {
    const text = String(value || '').normalize('NFKC'), code = (text.toUpperCase().match(/(?<![A-Z])[A-Z]{3}(?![A-Z])/g) || []).find(word => codes.has(word));
    return codes.get(code) || rows.find(row => row.name.length > 1 ? text.includes(row.name) : new RegExp(`^${row.name}\\s*(국제)?\\s*(공항|$)`).test(text.trim())) || null;
  }
  return Object.freeze({ names, find });
});
