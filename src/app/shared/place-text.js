(function (root, factory) {
  const data = typeof module === 'object' && module.exports ? require('../data/itinerary-art') : root.TripLog.data.itineraryArt;
  const art = typeof module === 'object' && module.exports ? require('./itinerary-art') : root.TripLog.shared.itineraryArt;
  const codes = typeof module === 'object' && module.exports ? require('./plus-code') : root.TripLog.shared.plusCode;
  const api = factory(data, art, codes);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TripLog?.register('shared.placeText', api);
})(typeof window === 'undefined' ? globalThis : window, function (data, art, codes) {
  'use strict';
  // Finds place names in text a traveler pastes: a list, a post, a map link.
  // Words that name a moment or a way of moving are not places.
  const COMMON = new Set('비행기 항공편 기차 철도 열차 기차역 역 전철 신칸센 KTX SRT 버스 고속버스 페리 여객선 렌터카 렌트카 드라이브 자전거 사이클링 도보 산책 걷기 커피 맥주 칵테일 식사 아침 점심 저녁 브런치 맛집 쇼핑 여행 관광 숙소 호텔 캠핑 야영 공항 카페 식당 공원 시장 바다 해변 산 섬 온천 기념품 휴식 수영 체크인 체크아웃 전망 야경'.split(' ').map(art.normalize));
  const MORE = '신궁 문구점 서점 책방 편집숍 소품샵 전망대 타워 거리 골목 광장 대성당 스퀘어 브리지 다리 정원 궁전 고궁 성당 사원 절 신사 미술관 박물관 테마파크 아쿠아리움 수족관 동물원 식물원 백화점 아울렛 면세점 야시장 라운지 스파 폭포 호수 계곡 협곡 국립공원 등대 부두 운하 station tower street square bridge garden palace temple market museum'.split(' ');
  const words = [...MORE.map(art.normalize), ...Object.entries(data.keywords).filter(([id]) => !['walk', 'bus', 'car', 'bicycle'].includes(id)).flatMap(([, list]) => list.split('|')).map(word => art.normalize(word.replace(/^=|\$$/g, '')))].filter(word => word.length > 1 && !'아침 점심 저녁 식사 브런치 비행기 항공편 기차 철도 열차 전철 신칸센 맛집 숙소'.split(' ').includes(word)).sort((a, b) => b.length - a.length);
  const particle = /(?:에서는|에서|으로는|으로|까지|부터|이랑|랑|하고|에는|에도|에|의|와|과|은|는|을|를|이|가|도|로|만)$/u;
  const stop = /^(?:그리고|그다음|다음|첫날|마지막|마지막날|날|날은|오전|오후|아침|아침엔|점심|점심엔|저녁|저녁엔|밤|밤엔|근처|주변|앞|뒤|옆|안|유명한|예쁜|좋은|가까운|작은|큰|또는|혹은|여기|거기|이곳|추천|꼭|잠깐|잠시|그|이|저|및|the|a|an|to|at|in|and|then|day|from|of|our|my)$/iu;
  const clean = value => String(value || '').replace(/^[\s"'“”‘’「」『』<>《》()[\]{}·•▪️\-–—*#>:,.]+|[\s"'“”‘’「」『』<>《》()[\]{}·•\-–—*#:,.!?…~]+$/gu, '').replace(/\s+/g, ' ');
  const bare = word => { const text = clean(word), cut = text.replace(particle, ''); return cut.length > 1 && cut !== text && !words.some(key => art.normalize(text).endsWith(key)) ? cut : text; };
  const same = value => art.normalize(value).replace(/\s+/g, '');

  function mapLink(url) {
    let decoded = url; try { decoded = decodeURIComponent(url.replace(/\+/g, ' ')); } catch (_) { /* Broken escapes stay as they are. */ }
    const google = /(?:google\.[a-z.]+\/maps|maps\.google\.|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(url), naver = /(?:map\.naver\.com|naver\.me)/i.test(url), kakao = /(?:map\.kakao\.com|kko\.to)/i.test(url), apple = /maps\.apple\.com/i.test(url);
    if (!google && !naver && !kakao && !apple) return null;
    const pick = pattern => decoded.match(pattern)?.[1]?.replace(/\s+/g, ' ').trim() || '';
    const coordinate = decoded.match(/[?&](?:destination|daddr)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/i)
      || (!/\/maps\/dir\//i.test(decoded) && decoded.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/))
      || decoded.match(/[?&](?:q|query)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/i)
      || (apple && decoded.match(/[?&]ll=(-?\d+\.\d+),\s*(-?\d+\.\d+)/i));
    const plus = google && !coordinate && codes.read(url);
    if (plus) return { kind: 'map', url, name: plus.label, ...plus.point, plus };
    let name = pick(/\/maps\/place\/([^/@?&]+)/i) || pick(/\/maps\/search\/([^/@?&]+)/i) || pick(/map\.naver\.com\/(?:p|v5)\/search\/([^/?#]+)/i) || pick(/\/link\/(?:map|to)\/([^,/?]+)/i) || pick(/[?&](?:query|q|address|daddr|destination)=([^&]+)/i);
    if (/^-?\d+\.\d+,\s*-?\d+/.test(name)) name = '';
    return { kind: 'map', url, name: clean(name.split(',')[0]), ...(coordinate ? { lat: Number(coordinate[1]), lon: Number(coordinate[2]) } : {}) };
  }
  function links(text) { return [...new Set(String(text || '').match(/(?:https?:\/\/|(?:www\.|maps\.app\.goo\.gl\/|naver\.me\/))[^\s<>"'“”]+/gi) || [])].map(row => { const url = row.replace(/[.,!?;，。！？)\]}]+$/u, ''), full = /^https?:/i.test(url) ? url : `https://${url}`; return mapLink(full) || { kind: 'page', url: full, name: '' }; }); }

  // One line that is only a name: "10:00 메이지 신궁", "3. 기요스미 커피 (도쿄)".
  function lineName(line) {
    const text = clean(line.replace(/\p{Extended_Pictographic}|\uFE0F/gu, ' ').replace(/^\s*(?:\d{1,2}[.)]\s+|(?:오전|오후|AM|PM)?\s*\d{1,2}:\d{2}(?:\s*[-~–]\s*\d{1,2}:\d{2})?\s*)/iu, '').split(/\s+[-–—|/:]\s+|\s*[|(（→>]\s*/u)[0]);
    if (text.length < 2 || text.length > 32 || text.split(' ').length > 5 || !/\p{L}/u.test(text)) return '';
    if (/^(?:day\s*\d+|\d+\s*일\s*차.*|\d+월\s*\d+일.*|(?:월|화|수|목|금|토|일)요일.*|\d+박\s*\d+일.*|준비물|경비|예산|메모|주의.*|총.*원)$/iu.test(text)) return '';
    if (/(?:다|요|죠|네|음|함|기|까|서|고|며|면|박 \d+일)$/u.test(text) && !words.some(key => art.normalize(text).endsWith(key)) && text.includes(' ')) return '';
    return COMMON.has(art.normalize(text)) || stop.test(text) ? '' : text;
  }
  function inSentence(line) {
    const found = [];
    for (const match of line.matchAll(/["'“”‘’「『<《]([^"'“”‘’」』>》]{2,30})["'“”‘’」』>》]/gu)) { const name = clean(match[1]); if (name && !stop.test(name)) found.push(name); }
    for (const part of line.split(/[,，、·/|→>+&\n.!?…~()]+/u)) {
      const tokens = part.trim().split(/\s+/).filter(Boolean);
      tokens.forEach((token, i) => {
        const text = clean(token), plain = [text, text.replace(particle, '')].find(value => value.length > 1 && words.some(key => art.normalize(value).endsWith(key))) || (/(?:마을|마치|초메|야마|가와|바시|자카|지마|섬|산|강|호수|해변|해안|폭포|온천|시장|역)$/u.test(text.replace(particle, '')) && text.replace(particle, '').length > 3 ? text.replace(particle, '') : ''); if (!plain) return;
        const before = i ? clean(tokens[i - 1]) : '', whole = art.normalize(plain), alone = words.includes(whole) || COMMON.has(whole);
        const joins = before && !stop.test(before) && !stop.test(before.replace(particle, '')) && !/^\d/.test(before) && !(particle.test(before) && before.length > 2 && /(?:에서|까지|부터|은|는|을|를|와|과|엔)$/u.test(before)) && !words.some(key => art.normalize(before).endsWith(key));
        if (alone && !joins) return;
        found.push(joins && (alone || whole.length < 6) ? `${before} ${plain}` : plain);
      });
    }
    return found;
  }
  // Every place named in the text, in the order it is written.
  function find(text) {
    const source = String(text || '').slice(0, 20000), rows = [], seen = new Set();
    const push = (name, more = {}) => { const key = more.url || same(name); if (!key || seen.has(key)) return; seen.add(key); rows.push({ name, ...more }); };
    const known = links(source);
    for (const { kind, ...row } of known) {
      if (kind !== 'map' || !row.name && !Number.isFinite(row.lat) && !/^https:\/\/(?:maps\.app\.goo\.gl\/|goo\.gl\/maps\/)/i.test(row.url)) continue;
      push(row.name, row);
      if (row.name) seen.add(same(row.name));
    }
    const lines = source.replace(/(?:https?:\/\/|www\.|maps\.app\.goo\.gl\/|naver\.me\/)[^\s<>"'“”]+/gi, ' ').split(/\r?\n/).map(row => row.trim()).filter(Boolean), listed = lines.length > 1;
    lines.forEach((line, i) => {
      const plus = codes.read(line);
      if (plus) { push(plus.label, { ...plus.point }); return; }
      const parts = line.split(/\s*[,，、→]\s*/u).filter(Boolean), names = (parts.length > 1 ? parts : [line]).map(lineName), whole = parts.length > 1 ? names.filter(Boolean).length === parts.length : Boolean(names[0]) && !/\s(?:여행|코스|일정|산책|투어|후기|추천|정리)$/u.test(names[0]);
      if (whole && (listed || line.length < 40) && !(i === 0 && lines.length > 1 && parts.length === 1 && lines[1].length > 40)) names.forEach(name => push(name)); else inSentence(line).forEach(name => push(name));
    });
    return rows.slice(0, 40);
  }
  // The kind of place its name tells, else a sight.
  function theme(name) { const id = art.resolve({ place: name, theme: 'etc' })?.id, group = id && data.catalog[id]?.group; return ['sightseeing', 'food', 'lodging', 'shopping', 'transport'].includes(group) && id !== 'travel' && id !== 'etc' ? group : 'sightseeing'; }
  return Object.freeze({ find, links, mapLink, theme, same });
});
