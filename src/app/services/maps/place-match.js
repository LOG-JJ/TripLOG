(function (root, factory) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const api = factory();
  if (node) module.exports = api;
  root.TripLog?.register('services.maps.placeMatch', api);
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  // Finds places written in Korean on a map that names them in their own
  // language: the sound of each name is spelled out as patterns (romaji, kana,
  // loanword letters), asked for in one go, and the answers are ranked here.
  // Pure, and shared with the server function in functions/api/places.js.
  const LIMIT = 40, LENGTH = 60;
  const INITIAL = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'], VOWEL = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'], FINAL = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
  const split = char => { const at = char.charCodeAt(0) - 0xac00; return at < 0 || at > 11171 ? null : [INITIAL[Math.floor(at / 588)], VOWEL[Math.floor(at % 588 / 28)], FINAL[at % 28]]; };
  const any = list => list.length > 1 ? `(${list.join('|')})` : list[0];
  // Every map server must read these alike, so brackets hold plain ASCII only.
  const GAP = "( |'|’|&|-|·|・)*", START = '(^|[^a-z])', END = '([^a-z]|$)', DOT = '( |・|·|-)?';

  /* ---- Hangul as Japanese sounds, in Latin letters ---- */
  const J_IN = { ㄱ: ['g', 'k'], ㄲ: ['k', 'kk'], ㄴ: ['n'], ㄷ: ['d', 't'], ㄸ: ['t', 'd'], ㄹ: ['r', 'l'], ㅁ: ['m'], ㅂ: ['b'], ㅃ: ['p'], ㅅ: ['s', 'sh'], ㅆ: ['ts', 's'], ㅇ: [''], ㅈ: ['j', 'z', 'ch'], ㅉ: ['ts', 'z', 'ch'], ㅊ: ['ch', 'ts'], ㅋ: ['k', 'c'], ㅌ: ['t'], ㅍ: ['p', 'f'], ㅎ: ['h', 'f'] };
  const O = '(o|ō|ô|ou|oo|oh)', U = '(u|ū|û|uu)', A = '(a|ā|aa)', E = '(e|ē|ei|ee)', I = '(i|ī|ii|y)';
  const J_V = { ㅏ: A, ㅐ: '(e|ai|ae|a)', ㅑ: '(ya|a)', ㅒ: '(ya|e)', ㅓ: '(o|a|e)', ㅔ: E, ㅕ: '(yo|yu|ya)', ㅖ: '(ye|ei|e)', ㅗ: O, ㅘ: '(wa|oa)', ㅙ: '(we|e)', ㅚ: '(oi|we|e)', ㅛ: `(y?${O})`, ㅜ: U, ㅝ: '(wo|o)', ㅞ: '(we|ue)', ㅟ: '(wi|ui)', ㅠ: `(y?${U})`, ㅡ: '(u|)', ㅢ: '(ui|i)', ㅣ: I };
  const J_END = { '': '', ㄴ: '[nm]', ㅁ: '[mn]', ㅇ: '[nm]g?', ㅅ: '[tkspc]', ㄱ: '(k|kk|ku)', ㄹ: '(ru|l|r)', ㅂ: '(p|pp|pu)', ㄷ: 't', ㅌ: 't', ㅋ: '(k|ku)', ㅍ: '(p|pu)' };
  const romaji = word => [...word].map(char => { const part = split(char); if (!part) return escape(char); const [a, b, c] = part; return `${any(J_IN[a])}${J_V[b]}${J_END[c] ?? ''}`; }).join(GAP);

  /* ---- Hangul as a loanword: firm consonants, loose vowels ---- */
  const L_IN = { ㄱ: '[gkc]', ㄲ: '[gkc]', ㄴ: '(n|kn)', ㄷ: '(d|th)', ㄸ: '[dt]', ㄹ: '[lr]', ㅁ: 'm', ㅂ: '[bv]', ㅃ: '[bp]', ㅅ: '(s|sh|c)', ㅆ: '(s|ts)', ㅇ: '', ㅈ: '(j|z|g|s|ch)', ㅉ: '(z|ts|ch)', ㅊ: '(ch|ts|t|c|z)', ㅋ: '(c|k|q|ch)', ㅌ: '(t|th)', ㅍ: '(p|f|ph)', ㅎ: '(h|f|wh|j)' };
  const L_END = { '': '', ㄱ: '(c|k|ck|g|x)e?', ㄴ: 'ne?', ㄷ: '[dt]e?', ㄹ: '(l|r|ll|le|re)', ㅁ: 'me?', ㅂ: '(b|p|pp|v)e?', ㅅ: '(t|s|tt|d|te|ss)', ㅇ: 'ng?', ㅋ: 'c?k?e?', ㅌ: 'te?', ㅍ: 'p?p?e?' };
  const L_V = { ㅏ: '([aou]|á|à|â)', ㅐ: '[aei]', ㅑ: '[yia]{1,2}', ㅒ: '[yea]{1,2}', ㅓ: '([aeou]|é|è|ö){1,2}', ㅔ: '([aeiy]|é|è|ê){1,3}', ㅕ: '[yeo]{1,2}', ㅖ: '[ye]{1,2}', ㅗ: '([oau]|ô|ö|ó){1,2}w?', ㅘ: '(wa|ua|oi|oa)', ㅙ: '(we|wa)', ㅚ: '(oe|oi|we)', ㅛ: '[yeo]{1,2}', ㅜ: '[uow]{1,2}', ㅝ: '(wo|wa|ua)', ㅞ: '(we|ue)', ㅟ: '(wi|ui|ew)', ㅠ: '[yeu]{1,2}', ㅡ: '[aeiou]?', ㅢ: '(ui|i)', ㅣ: '([iye]|í|î){1,2}' };
  const loan = word => { const chars = [...word]; let skip = false; return chars.map((char, i) => { if (skip) { skip = false; return null; } const part = split(char); if (!part) return escape(char); const [a, b, c] = part, body = L_IN[a], next = chars[i + 1], glide = next === '이' && !c && /[ㅏㅔㅐㅗ]/.test(b); skip = glide; return `${body}${body && body.length < 6 ? `${body}?` : ''}${glide ? '[aeioy]{1,3}' : `${L_V[b]}${c || b === 'ㅡ' ? '' : 'r?'}`}${L_END[c] ?? ''}`; }).filter(row => row !== null).join(GAP); };
  // Sounds Japanese never has, so the word came from somewhere else.
  const foreign = word => [...word].some(char => { const part = split(char); return part && (/[ㅓㅕㅝㅟㅙㅚㅢㅞㅖㅒ]/.test(part[1]) || /[ㄹㅂㅋㅌㅍㄷㅁㄱ]/.test(part[2]) || part[0] === 'ㅍ' || part[1] === 'ㅡ' && !/[ㅅㅆㅈㅉㅊ]/.test(part[0]) || part[1] === 'ㅐ'); });

  /* ---- Hangul as kana ---- */
  const KANA = { '': 'アイウエオ', k: 'カキクケコ', g: 'ガギグゲゴ', s: 'サシスセソ', z: 'ザジズゼゾ', t: 'タチツテト', d: 'ダヂヅデド', n: 'ナニヌネノ', h: 'ハヒフヘホ', b: 'バビブベボ', p: 'パピプペポ', m: 'マミムメモ', r: 'ラリルレロ' };
  const K_IN = { ㄱ: ['g', 'k'], ㄲ: ['k'], ㄴ: ['n'], ㄷ: ['d', 't'], ㄸ: ['t'], ㄹ: ['r'], ㅁ: ['m'], ㅂ: ['b'], ㅃ: ['p'], ㅅ: ['s'], ㅆ: ['s', 't'], ㅇ: [''], ㅈ: ['z', 't'], ㅉ: ['t', 'z'], ㅊ: ['t'], ㅋ: ['k'], ㅌ: ['t'], ㅍ: ['p', 'h'], ㅎ: ['h'] };
  const K_V = { ㅏ: 0, ㅣ: 1, ㅜ: 2, ㅡ: 2, ㅔ: 3, ㅐ: 3, ㅗ: 4, ㅓ: 4 }, K_Y = { ㅑ: 'ャ', ㅠ: 'ュ', ㅛ: 'ョ', ㅕ: 'ョ' }, K_YY = { ㅑ: 'ヤ', ㅠ: 'ユ', ㅛ: 'ヨ', ㅕ: 'ヨ', ㅘ: 'ワ' };
  const K_END = { '': '', ㄴ: 'ン', ㅁ: 'ン', ㅇ: 'ン', ㅅ: 'ッ', ㄹ: 'ル', ㄱ: '(ッ?ク)', ㅂ: '(ッ?プ)', ㅋ: 'ク', ㅌ: 'ト', ㅍ: 'プ' };
  function kana(word) {
    const out = []; for (const char of word) {
      const part = split(char); if (!part) return ''; const [a, b, c] = part, end = K_END[c]; if (end === undefined) return '';
      let head; if (a === 'ㅇ' && K_YY[b]) head = [K_YY[b]];
      else if (K_Y[b]) head = K_IN[a].map(row => `${KANA[row][1]}${K_Y[b]}`);
      else if (/[ㅈㅊㅉ]/.test(a) && /[ㅏㅜㅗㅡ]/.test(b)) { const small = { ㅏ: 'ャ', ㅜ: 'ュ', ㅗ: 'ョ', ㅡ: 'ュ' }[b]; head = [`チ${small}`, `ジ${small}`, ...K_IN[a].map(row => KANA[row][K_V[b]])]; }
      else if (K_V[b] !== undefined) head = K_IN[a].map(row => KANA[row][K_V[b]]);
      else return '';
      out.push(`${any(head)}(ー|ウ|イ)?${end}`);
    }
    const kata = out.join('( |・)?');
    return `(^| |・)${kata}`;
  }

  /* ---- Words that say what a place is, not which one ---- */
  const escape = value => /[a-z0-9]/i.test(value) ? value.toLowerCase() : '';
  const KINDS = [
    [/(국제)?공항$/, '(international )?airport', '空港'], [/역$/, '(sta|station|eki)', '駅'], [/신궁$/, 'jing(u|ū|uu)', '神宮'], [/신사$/, '(jinja|shrine)', '神社'], [/(도리|거리|스트리트)$/, "(d(o|ō|oo)ri|street|st)", '通り'], [/시장$/, '(ichiba|market|shij(o|ō|ou))', '市場'],
    [/공원$/, '(park|k(o|ō|ou)en)', '公園'], [/미술관$/, '(mus(e|é)e|museum( of .*)?|museo|bijutsukan|galler(y|ia))', '美術館'], [/박물관$/, '(mus(e|é)e|museum|museo|hakubutsukan)', '博物館'], [/수족관$/, '(aquarium|suizokukan)', '水族館'], [/동물원$/, '(zoo|d(o|ō)butsuen)', '動物園'], [/호텔$/, 'hotel', 'ホテル'], [/타워$/, 'tower', 'タワー'],
    [/백화점$/, '(department store|hyakkaten)?', ''], [/전망대$/, '(observatory|observation deck|tenb(o|ō)dai)', '展望'], [/다리$/, '(bridge|bashi|hashi)', '橋'], [/(로드|로)$/, '(road|rd)', '路'], [/온천$/, 'onsen', '温泉'], [/성당$/, '(cathedral|church|basilica)', '教会'], [/궁전?$/, '(palace|gung)', '宮'],
  ];
  const DROP = /^(본점|본관|별관|신관|지점|매장|점|일본|the|main|store|shop|branch|honten|of|and|at|in)$/i;
  const PLAIN = /^(카페|커피|커피팜|식당|레스토랑|호텔|라멘|라면|스시|초밥|우동|소바|카레|이자카야|야키토리|베이커리|빵집|텐동|텐푸라|창고|문화센터|관광문화센터|센터|쇼핑몰|백화점|시장|공원|신사|미술관|박물관|역|공항|cafe|café|coffee|restaurant|hotel|bar|ramen|sushi|udon|soba|curry|tempura|bakery|izakaya|station|market|museum|park|shrine|temple|center|centre|house|kitchen|dining|roastery|store)$/i;
  // Names whose sound does not lead back to the sign on the door.
  const SIGNS = [
    [/^돈키(호테)?$/, '(don.?quijote|ドン.?キホーテ)'], [/^(칼디|칼디커피|칼디커피팜)$/, '(kaldi|カルディ)'], [/^키디랜드$/, '(kiddy ?land|キデ(ィ|イ)ランド)'], [/^산리오/, '(sanrio|サンリオ)'], [/^유니클로$/, '(uniqlo|ユニクロ)'], [/^(무인양품|무지)$/, '(muji|無印良品)'], [/^스타벅스/, '(starbucks|スターバックス)'], [/^블루보틀/, '(blue ?bottle|ブルーボトル)'],
    [/^(빅카메라)$/, '(bic ?camera|ビックカメラ)'], [/^요도바시(카메라)?$/, '(yodobashi|ヨドバシ)'], [/^애니메이트$/, '(animate|アニメイト)'], [/^만다라케$/, '(mandarake|まんだらけ)'], [/^다이소$/, '(daiso|ダイソー)'], [/^(세븐일레븐)$/, '(7.?eleven|seven.?eleven|セブン.?イレブン)'], [/^패밀리마트$/, '(family ?mart|ファミリーマート)'], [/^로손$/, '(lawson|ローソン)'],
    [/^이치란/, '(ichiran|一蘭)'], [/^잇푸도/, '(ippudo|一風堂)'], [/^(규카츠)?모토무라$/, '(motomura|もと村)'], [/^스시로$/, '(sushiro|スシロー)'], [/^쿠라스시$/, '(kura ?sushi|くら寿司)'], [/^마츠야$/, '(matsuya|松屋)'], [/^요시노야$/, '(yoshinoya|吉野家)'], [/^스키야$/, '(sukiya|すき家)'], [/^츠타야/, '(tsutaya|蔦屋)'], [/^로프트$/, '(loft|ロフト)'], [/^도큐핸즈|^핸즈$/, '(hands|ハンズ)'], [/^맥도날드$/, "(mcdonald.?s|マクドナルド)"],
    [/^아카렌가/, '(aka.?renga|red ?brick|赤レンガ)'], [/^관광문화센터$/, '(culture (tourist )?(information )?cent(er|re)|tourist information cent(er|re)|文化観光センター|観光文化センター)'], [/^국립서양미술관$/, '(national museum of western art|国立西洋美術館)'], [/^도쿄도청$/, '(tokyo metropolitan government( building)?|東京都庁|都庁)'], [/^국립박물관$/, '(national museum|国立博物館)'], [/^디즈니랜드$/, '(disneyland|ディズニーランド)'], [/^디즈니시$/, '(disney ?sea|ディズニーシー)'], [/^디즈니스토어$/, '(disney store|ディズニーストア)'], [/^포켓몬(센터|스토어)$/, '(pok(e|é)mon|ポケモン)'], [/^지브리/, '(ghibli|ジブリ)'], [/^닌텐도/, '(nintendo|任天堂)'],
  ];
  const hangul = word => /[가-힣]/.test(word), size = word => [...word].reduce((sum, char) => sum + (split(char) ? 1 : /[a-z]/i.test(char) ? .4 : .7), 0);
  const spaced = word => [...word].map(char => /[ㄱ-힣a-z0-9ぁ-んァ-ヶ一-龠ー]/i.test(char) ? char : '').filter(Boolean).join(DOT);

  // The word as a full name, which is how districts and stations are written.
  function sole(value, country) { const text = String(value).toLowerCase().replace(/역$/, ''); if (!hangul(text) || size(text) < 2) return ''; return `^(${country === 'JP' && !foreign(text) ? romaji(text) : loan(text)})( ?(sta|station))?$`; }
  const isSign = text => SIGNS.some(([test]) => test.test(text));

  /* One word → a pattern for its sound or its sign. */
  function word(value, country) {
    const text = String(value).toLowerCase(); let list = [];
    if (!hangul(text)) { const safe = text.replace(/[^a-z0-9à-žぁ-んァ-ヶ一-龠ー]/gi, ''); return safe ? `${/^[a-z]/i.test(safe) ? START : ''}${[...safe].map(char => ({ o: '(o|ō|ou)', u: '(u|ū)' }[char] || char)).join("('|’|-)?")}` : ''; }
    const own = SIGNS.find(([test]) => test.test(text)); if (own) list.push(own[1]);
    const kind = KINDS.find(([test]) => test.test(text) && text.replace(test, '').length > 1), stem = kind ? text.replace(kind[0], '') : text, tail = kind ? `${GAP}${kind[1]}` : '';
    if (!own && size(stem) >= 2) {
      const japan = country === 'JP', far = japan && foreign(stem);
      if (japan && !far) { list.push(`${START}${romaji(stem)}${tail}${END}`); if (kind) list.push(`${START}${romaji(text)}${END}`); }
      if (!japan || far) { if (size(stem) >= 2) list.push(`${START}${loan(stem)}${tail}${END}`); }
      if (japan && !kind && size(stem) >= 3) { const sound = kana(stem); if (sound) list.push(sound); }
    }
    if (!own && !kind) { const sort = KINDS.find(([test]) => test.test(text)); if (sort && !/\)\?$/.test(sort[1])) list.unshift(`${START}${sort[1]}${END}`); }
    list.push(`(^| |·)${spaced(text)}`);
    return any(list.filter(Boolean));
  }

  const tidy = value => String(value || '').normalize('NFKC').replace(/https?:\S+/g, ' ').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, LENGTH);
  /* A name → its words, with the branch or district told apart. */
  function read(name, { country = '', city = '' } = {}) {
    const words = [], areas = [];
    for (const raw of tidy(name).split(' ').filter(Boolean)) {
      if (DROP.test(raw) || raw === city) continue;
      const branch = raw.length > 2 && hangul(raw) ? raw.match(/^(.{2,})(?:지점|본점|점)$/)?.[1] : '';
      if (branch && words.length) { areas.push(branch); continue; }
      const text = branch || raw, plain = PLAIN.test(text), pattern = word(text, country); if (pattern) words.push({ text, pattern, weight: size(text) * (plain ? .2 : 1), plain, sign: isSign(text), loose: hangul(text) && !isSign(text) && (country !== 'JP' || foreign(KINDS.reduce((rest, [test]) => rest === text ? text.replace(test, '') || text : rest, text))), sole: sole(text, country), bare: /역$/.test(text) ? word(text.replace(/역$/, ''), country) : '' });
    }
    if (words.length && words.every(row => row.plain)) words.forEach(row => { row.weight = size(row.text); });
    return { name: String(name || ''), words, areas: areas.map(text => ({ text, pattern: word(text, country), sole: sole(text, country) })), whole: spaced(tidy(name).replace(/ /g, '')) };
  }

  const box = (near, reach) => { const dLat = reach / 111, dLon = reach / (111 * Math.max(.2, Math.cos(near.lat * Math.PI / 180))); return [near.lat - dLat, near.lon - dLon, near.lat + dLat, near.lon + dLon].map(value => Number(value.toFixed(3))); };
  /* One pattern for every name. Nothing the traveler typed reaches it raw. */
  function patterns(names, { country = '', city = '' } = {}) {
    const rows = names.slice(0, LIMIT).map(name => read(name, { country, city })), strong = new Set(), full = new Set();
    for (const row of rows) {
      const firm = row.words.filter(item => !item.plain && size(item.text) >= 2), signs = firm.some(item => item.sign), list = firm.length ? firm : row.words;
      list.forEach((item, i) => {
        const station = /역$/.test(item.text), side = list.length > 1 && !item.sign && (signs || i === 0) || station;
        if (item.sole && (list.length > 1 || station)) full.add(item.sole);
        if (!side || !item.sole) strong.add(item.pattern);
      });
      if (list.length > 1) strong.add(`${list[0].pattern.split(END).join('')}.*${(list[1].bare || list[1].pattern).split(END).join('')}`);
      row.areas.forEach(item => full.add(item.sole || item.pattern));
    }
    full.forEach(item => strong.add(item));
    if (!strong.size) return null;
    const whole = rows.map(row => row.whole).filter(value => value.length > 3);
    return { sign: [...strong].join('|'), own: [...new Set([...whole, ...strong])].join('|') };
  }
  /* The same question for each open map server that can answer it. */
  const NAMED = ['name', 'name:en', 'name:ko', 'name:ja_rm', 'name:ja-Latn'], quote = value => `'${value.replace(/'/g, "''")}'`;
  function requests(names, { near, country = '', city = '', reach = 65 } = {}) {
    const ask = patterns(names, { country, city }); if (!ask) return [];
    const [south, west, north, east] = box(near, reach), area = [south, west, north, east].join(','), row = (key, value) => `nwr["${key}"~"${value}",i](${area});`;
    const overpass = `[out:json][timeout:25][maxsize:134217728];(${NAMED.map(key => row(key, key === 'name:ko' ? ask.own : ask.sign)).join('')});out tags center 3000;`;
    const sql = `SELECT osm_id, tags, ST_Y(ST_PointOnSurface(geom)) lat, ST_X(ST_PointOnSurface(geom)) lon FROM postpass_pointlinepolygon WHERE geom && ST_MakeEnvelope(${west},${south},${east},${north},4326) AND tags ? 'name' AND concat_ws(chr(10), ${NAMED.map(key => `tags->>${quote(key)}`).join(', ')}) ~* ${quote(`(?n)${ask.own}`)} LIMIT 3000`;
    return [
      { url: 'https://overpass.private.coffee/api/interpreter', body: `data=${encodeURIComponent(overpass)}` },
      { url: 'https://overpass-api.de/api/interpreter', body: `data=${encodeURIComponent(overpass)}` },
      { url: 'https://postpass.geofabrik.de/api/0.2/interpreter', body: `options[geojson]=false&data=${encodeURIComponent(sql)}` },
    ];
  }
  /* These servers are free and often busy: the next one starts when the last
     one refuses, or has said nothing for a while. The first answer wins. */
  function first(list, ask, { stagger = 3000, signal } = {}) {
    return new Promise((resolve, reject) => {
      const stop = new AbortController(); let next = 0, open = 0, done = false, timer = 0;
      const end = (settle, value) => { if (done) return; done = true; clearTimeout(timer); signal?.removeEventListener('abort', quit); stop.abort(); settle(value); };
      const quit = () => end(reject, new Error('aborted'));
      const start = () => {
        clearTimeout(timer); if (done) return; if (next >= list.length) { if (!open) end(reject, new Error('no map server answered')); return; }
        const item = list[next++]; open++; timer = next < list.length ? setTimeout(start, stagger) : 0;
        Promise.resolve().then(() => ask(item, stop.signal)).then(value => { open--; if (value === null || value === undefined) start(); else end(resolve, value); }, () => { open--; start(); });
      };
      if (signal?.aborted) { quit(); return; } signal?.addEventListener('abort', quit, { once: true }); start();
    });
  }
  // Overpass answers with elements, Postpass with rows; null means neither. An
  // answer cut short by a time limit is not an answer.
  const elementsOf = data => Array.isArray(data?.elements) ? (data.remark && !data.elements.length ? null : data.elements) : Array.isArray(data?.result) ? data.result : null;

  const RAD = Math.PI / 180;
  function distance(a, b) { const dLat = (b.lat - a.lat) * RAD, dLon = (b.lon - a.lon) * RAD, h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(h))); }
  const NAMES = ['name', 'name:en', 'name:ko', 'name:ja_rm', 'name:ja-Latn', 'name:ja-Hira', 'name:ja_kana', 'alt_name', 'brand', 'brand:en', 'branch'];
  function spots(elements) {
    return (elements || []).map(row => { const lat = Number(row.lat ?? row.center?.lat), lon = Number(row.lon ?? row.center?.lon), tags = row.tags || {}; return { lat, lon, tags, names: NAMES.map(key => tags[key]).filter(Boolean).map(value => String(value).normalize('NFKC')) }; }).filter(row => Number.isFinite(row.lat) && Number.isFinite(row.lon) && row.names.length);
  }
  const district = tags => tags.place || tags.railway === 'station' || tags.station || tags.boundary === 'administrative';
  function standing(tags) {
    if (tags.highway === 'bus_stop' || tags.public_transport === 'platform' || tags.public_transport === 'stop_position' || tags.railway === 'stop' || tags.type === 'route' || tags.route) return -22;
    if (tags.highway === 'traffic_signals' || tags.railway === 'subway_entrance' || tags.amenity === 'parking' || tags.amenity === 'bicycle_parking' || tags.power || tags.waterway) return -18;
    const known = tags.wikidata || tags.wikipedia ? 9 : 0;
    if (tags.tourism || tags.railway === 'station' || tags.aeroway === 'aerodrome' || tags.historic) return 8 + known;
    if (tags.shop || tags.amenity || tags.leisure || tags.place || tags.man_made) return 5 + known;
    return known;
  }

  /* Ranks what came back for each place. A branch or a district narrows a
     chain down; the other places of the same day settle what is left. */
  function choose(places, elements, { near, country = '', city = '' } = {}) {
    const all = spots(elements), cache = new Map(), regex = pattern => { if (!cache.has(pattern)) cache.set(pattern, new RegExp(pattern, 'i')); return cache.get(pattern); };
    const rows = places.map(place => ({ place, plan: read(place.name, { country, city }), list: [], anchor: null }));
    const sounds = item => [item.pattern, item.bare].filter(Boolean).map(regex);
    const hit = (spot, pattern) => { const test = regex(pattern); return spot.names.some(name => test.test(name)); };
    const anchorOf = item => { const found = all.filter(spot => district(spot.tags) && spot.names.some(name => { const got = name.match(regex(item.sole || item.pattern)) || name.match(regex(item.pattern)); return got && name.replace(got[0], '').replace(/[ (].*|station|駅|역|[町区市]/gi, '').trim().length < 1; })); return found.sort((a, b) => distance(near, a) - distance(near, b))[0] || null; };
    for (const row of rows) {
      const { words, areas, whole } = row.plan, total = words.reduce((sum, item) => sum + item.weight, 0) || 1, same = whole.length > 3 ? new RegExp(`^${whole}$`, 'i') : null;
      row.anchor = areas.map(anchorOf).find(Boolean) || null; row.wants = areas.length > 0;
      const first = words.length > 1 ? words.map(item => ({ item, at: item.plain ? null : anchorOf(item) })) : [];
      for (const spot of all) {
        const exact = same && spot.names.some(name => same.test(name)), got = exact ? words : words.filter(item => hit(spot, item.pattern) || item.bare && district(spot.tags) && hit(spot, item.bare)); if (!got.length) continue;
        let cover = exact ? 1 : got.reduce((sum, item) => sum + item.weight, 0) / total;
        const rest = words.filter(item => !got.includes(item)), helped = rest.find(item => { const at = first.find(other => other.item === item)?.at; return at && distance(at, spot) < 2.5; });
        const onlyDistrict = !exact && words.length > 1 && got.every(item => item.plain || first.find(other => other.item === item)?.at) && rest.some(item => !item.plain);
        if (helped && !onlyDistrict) cover = Math.max(cover, .86);
        if (cover < .62 || onlyDistrict) continue;
        // "오르세 미술관" is not the town of Orsay.
        if (!exact && spot.tags.place && rest.some(item => item.plain)) continue;
        const extra = Math.max(0, Math.min(...spot.names.filter(name => got.some(item => sounds(item).some(test => test.test(name)))).map(name => { let left = name; got.forEach(item => { left = left.replace(sounds(item).find(test => test.test(left)) || '', ''); }); return left.replace(/[\s()・-]|station|駅|店|本店|honten|coffee|farm|\b(the|la|le|les|de|du|el|il|restaurant|cafe|café)\b|コーヒー|ファーム|building|japan/gi, '').length; }), 30));
        // A loanword only sounds alike: it counts when little else is in the name.
        const korean = spot.names.some(name => hangul(name) && got.some(item => !item.plain && new RegExp(spaced(item.text), 'i').test(name))), firm = got.filter(item => !item.plain);
        if (!exact && !korean && firm.length < 2 && firm.every(item => item.loose) && extra > 2) continue;
        const kind = words.length === 1 && (/역$/.test(words[0].text) ? spot.tags.railway === 'station' || spot.tags.railway === 'halt' ? 12 : -45 : /공항$/.test(words[0].text) ? spot.tags.aeroway ? 12 : -45 : 0);
        row.list.push({ spot, base: cover * 100 + standing(spot.tags) + kind - Math.min(24, extra * 1.6) + (exact ? 14 : 0) });
      }
      row.first = first.find(other => other.at)?.at || null;
    }
    const answer = new Map(), settle = (row, friends) => {
      if (!row.list.length) return null; const from = row.anchor ? [row.anchor] : row.first ? [row.first] : friends;
      const ranked = row.list.map(item => { const away = from.length ? Math.min(...from.map(at => distance(at, item.spot))) : distance(near, item.spot) / 9; return { ...item, away, score: item.base - Math.min(34, away * (row.anchor || row.first ? 5 : 1.6)) }; }).sort((a, b) => b.score - a.score), best = ranked[0];
      if (row.wants && row.anchor && best.away > 3) return null;
      const rival = ranked.find(item => distance(item.spot, best.spot) > 1.2 && best.score - item.score < 6);
      return { lat: best.spot.lat, lon: best.spot.lon, title: best.spot.tags['name:ko'] || best.spot.tags.name || best.spot.names[0], address: ['addr:province', 'addr:city', 'addr:suburb', 'addr:quarter', 'addr:street', 'addr:block_number', 'addr:housenumber'].map(key => best.spot.tags[key]).filter(Boolean).join(' '), score: Math.round(best.score), sure: !rival, rough: row.wants && !row.anchor && Boolean(rival) };
    };
    // Certain ones first, so they can vouch for the rest of their day.
    for (const row of rows) { const got = settle(row, []); if (got?.sure) answer.set(row, got); }
    for (const row of rows) { if (answer.has(row)) continue; const friends = rows.filter(other => other !== row && other.place.group === row.place.group && answer.get(other)?.sure).map(other => answer.get(other)), got = settle(row, friends.length ? friends : (row.place.friends || [])); if (got) answer.set(row, { ...got, rough: got.rough || !got.sure && !friends.length }); }
    // Only the district is known: near enough to draw, and said so.
    for (const row of rows) { if (answer.has(row)) continue; const at = row.anchor || row.first; if (at) answer.set(row, { lat: at.lat, lon: at.lon, title: at.tags['name:ko'] || at.tags.name || '', rough: true, area: true, score: 0 }); }
    return rows.map(row => answer.get(row) || null);
  }
  /* Everything that fits one name, best first, for the person to pick from. */
  function list(name, elements, { near, country = '', city = '', limit = 6 } = {}) {
    const out = [], rest = [...(elements || [])];
    while (out.length < limit) {
      const [got] = choose([{ name, group: '' }], rest, { near, country, city }); if (!got || got.area) break; out.push(got);
      for (let i = rest.length - 1; i >= 0; i--) { const at = { lat: Number(rest[i].lat ?? rest[i].center?.lat), lon: Number(rest[i].lon ?? rest[i].center?.lon) }; if (distance(at, got) < .15) rest.splice(i, 1); }
    }
    return out;
  }
  return Object.freeze({ LIMIT, LENGTH, read, requests, first, elementsOf, choose, list, distance });
});
