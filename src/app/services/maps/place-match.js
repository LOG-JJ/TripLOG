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
  const LIMIT = 40, BATCH = 20, LENGTH = 60;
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
  const L_END = { '': '', ㄱ: '(c|k|ck|g|x)e?', ㄴ: 'ne?', ㄷ: '[dt]e?', ㄹ: '(l|r|rl|ll|le|re)', ㅁ: 'me?', ㅂ: '(b|p|pp|v)e?', ㅅ: '(t|s|tt|d|te|ss)', ㅇ: 'ng?', ㅋ: 'c?k?e?', ㅌ: 'te?', ㅍ: 'p?p?e?' };
  const L_V = { ㅏ: '([aou]|á|à|â)', ㅐ: '[aei]', ㅑ: '[yia]{1,2}', ㅒ: '[yea]{1,2}', ㅓ: '([aeou]|é|è|ö){1,2}', ㅔ: '([aeiy]|é|è|ê){1,3}', ㅕ: '[yeo]{1,2}', ㅖ: '[ye]{1,2}', ㅗ: '([oau]|ô|ö|ó){1,2}w?', ㅘ: '(wa|ua|oi|oa)', ㅙ: '(we|wa)', ㅚ: '(oe|oi|we)', ㅛ: '[yeo]{1,2}', ㅜ: '[uow]{1,2}', ㅝ: '(wo|wa|ua)', ㅞ: '(we|ue)', ㅟ: '(wi|ui|ew)', ㅠ: '[yeu]{1,2}', ㅡ: '[aeiou]?', ㅢ: '(ui|i)', ㅣ: '([iye]|í|î){1,2}' };
  const loan = word => { const chars = [...word]; let skip = false; return chars.map((char, i) => { if (skip) { skip = false; return null; } const part = split(char); if (!part) return escape(char); const [a, b, c] = part, box = char === '스' && split(chars[i - 1] || ' ')?.[2] === 'ㄱ', body = box ? `${L_IN[a]}?` : L_IN[a], next = chars[i + 1], glide = next === '이' && !c && /[ㅏㅔㅐㅗ]/.test(b); skip = glide; return `${body}${body && body.length < 6 ? `${body}?` : ''}${glide ? '[aeioy]{1,3}' : `${L_V[b]}${c || b === 'ㅡ' ? '' : 'r?'}`}${L_END[c] ?? ''}`; }).filter(row => row !== null).join(GAP); };
  // Sounds Japanese never has, so the word came from somewhere else.
  const foreign = word => [...word].some(char => { const part = split(char); return part && (/[ㅓㅕㅝㅟㅙㅚㅢㅞㅖㅒ]/.test(part[1]) || /[ㄹㅂㅋㅌㅍㄷㅁㄱ]/.test(part[2]) || part[1] === 'ㅡ' && !/[ㅅㅆㅈㅉㅊ]/.test(part[0]) || part[1] === 'ㅐ'); });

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
    const hira = kata.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
    return `(^| |・)(${kata}|${hira})`;
  }

  /* ---- Words that say what a place is, not which one ---- */
  const escape = value => /[a-z0-9]/i.test(value) ? value.toLowerCase() : '';
  const KINDS = [
    [/(국제)?공항$/, '(international )?airport', '空港'], [/역$/, '(sta|station|eki)', '駅'], [/신궁$/, 'jing(u|ū|uu)', '神宮'], [/신사$/, '(jinja|shrine)', '神社'], [/(도리|거리|스트리트)$/, "(d(o|ō|oo)ri|street|st)", '通り'], [/시장$/, '(ichiba|market|shij(o|ō|ou))', '市場'],
    [/공원$/, '(park|k(o|ō|ou)en)', '公園'], [/미술관$/, '(mus(e|é)e|museum( of .*)?|museo|bijutsukan|galler(y|ia))', '美術館'], [/박물관$/, '(mus(e|é)e|museum|museo|hakubutsukan)', '博物館'], [/수족관$/, '(aquarium|suizokukan)', '水族館'], [/동물원$/, '(zoo|d(o|ō)butsuen)', '動物園'], [/호텔$/, 'hotel', 'ホテル'], [/타워$/, 'tower', 'タワー'],
    [/백화점$/, '(department store|hyakkaten)?', ''], [/전망대$/, '(observatory|observation deck|tenb(o|ō)dai)', '展望'], [/다리$/, '(bridge|bashi|hashi)', '橋'], [/(로드|로)$/, '(road|rd)', '路'], [/온천$/, 'onsen', '温泉'], [/성당$/, '(cathedral|church|basilica)', '教会'], [/궁전?$/, '(palace|gung)', '宮'],
    [/육교$/, '((pedestrian |foot ?)?(bridge|overpass)|hodoky(o|ō|ou)|rikky(o|ō|ou)|viaduct)', '(歩道橋|陸橋)'], [/대교$/, '((o|ō|oo|oh)?(hashi|bashi)|(grand |great )?bridge)', '大橋'], [/교차로$/, '(crossing|intersection|k(o|ō|ou)saten)', '交差点'], [/광장$/, '(square|plaza|hiroba|piazza|place)', '広場'],
  ];
  const DROP = /^(본점|본관|별관|신관|지점|매장|점|일본|the|main|store|shop|branch|honten|of|and|at|in)$/i;
  const PLAIN = /^(카페|커피|커피팜|식당|레스토랑|호텔|라멘|라면|스시|초밥|우동|소바|카레|이자카야|야키토리|베이커리|빵집|텐동|텐푸라|창고|문화센터|관광문화센터|센터|쇼핑몰|백화점|시장|공원|신사|미술관|박물관|역|공항|cafe|café|coffee|restaurant|hotel|bar|ramen|sushi|udon|soba|curry|tempura|bakery|izakaya|station|market|museum|park|shrine|temple|center|centre|house|kitchen|dining|roastery|store)$/i;
  // Names whose sound does not lead back to the sign on the door.
  const SIGNS = [
    [/^차이나타운$/, '(china ?town|中華街|唐人街)'],
    [/^터미널$/, '(terminal|ターミナル)'],
    [/^돈키(호테)?$/, '(don.?quijote|ドン.?キホーテ)'], [/^(칼디|칼디커피|칼디커피팜)$/, '(kaldi|カルディ)'], [/^키디랜드$/, '(kiddy ?land|キデ(ィ|イ)ランド)'], [/^산리오/, '(sanrio|サンリオ)'], [/^유니클로$/, '(uniqlo|ユニクロ)'], [/^(무인양품|무지)$/, '(muji|無印良品)'], [/^스타벅스/, '(starbucks|スターバックス)'], [/^블루보틀/, '(blue ?bottle|ブルーボトル)'],
    [/^(빅카메라)$/, '(bic ?camera|ビックカメラ)'], [/^요도바시(카메라)?$/, '(yodobashi|ヨドバシ)'], [/^애니메이트$/, '(animate|アニメイト)'], [/^만다라케$/, '(mandarake|まんだらけ)'], [/^다이소$/, '(daiso|ダイソー)'], [/^(세븐일레븐)$/, '(7.?eleven|seven.?eleven|セブン.?イレブン)'], [/^패밀리마트$/, '(family ?mart|ファミリーマート)'], [/^로손$/, '(lawson|ローソン)'],
    [/^이치란/, '(ichiran|一蘭)'], [/^잇푸도/, '(ippudo|一風堂)'], [/^(규카츠)?모토무라$/, '(motomura|もと村)'], [/^스시로$/, '(sushiro|スシロー)'], [/^쿠라스시$/, '(kura ?sushi|くら寿司)'], [/^마츠야$/, '(matsuya|松屋)'], [/^요시노야$/, '(yoshinoya|吉野家)'], [/^스키야$/, '(sukiya|すき家)'], [/^츠타야/, '(tsutaya|蔦屋)'], [/^로프트$/, '(loft|ロフト)'], [/^도큐핸즈|^핸즈$/, '(hands|ハンズ)'], [/^맥도날드$/, "(mcdonald.?s|マクドナルド)"],
    [/^아카렌가/, '(aka.?renga|red ?brick|赤レンガ)'], [/^관광문화센터$/, '(culture (tourist )?(information )?cent(er|re)|tourist information cent(er|re)|文化観光センター|観光文化センター)'], [/^국립서양미술관$/, '(national museum of western art|国立西洋美術館)'], [/^도쿄도청$/, '(tokyo metropolitan government( building)?|東京都庁|都庁)'], [/^국립박물관$/, '(national museum|国立博物館)'], [/^디즈니랜드$/, '(disneyland|ディズニーランド)'], [/^디즈니시$/, '(disney ?sea|ディズニーシー)'], [/^디즈니스토어$/, '(disney store|ディズニーストア)'], [/^포켓몬(센터|스토어)$/, '(pok(e|é)mon|ポケモン)'], [/^지브리/, '(ghibli|ジブリ)'], [/^닌텐도/, '(nintendo|任天堂)'],
  ];
  const hangul = word => /[가-힣]/.test(word), size = word => [...word].reduce((sum, char) => sum + (split(char) ? 1 : /[a-z]/i.test(char) ? .4 : .7), 0);
  const spaced = word => [...word].map(char => /[\p{L}\p{N}\p{M}]/u.test(char) ? char : '').filter(Boolean).join(DOT);

  // The word as a full name, which is how districts and stations are written.
  function sole(value, country) { const text = String(value).toLowerCase().replace(/역$/, ''); if (!hangul(text) || size(text) < 2) return ''; return `^(${country === 'JP' && !foreign(text) ? romaji(text) : loan(text)})( ?(sta|station))?$`; }
  const isSign = text => SIGNS.some(([test]) => test.test(text));

  /* One word → a pattern for its sound or its sign. */
  function word(value, country) {
    const text = String(value).toLowerCase(); let list = [];
    const terminal = text.match(/^(.+?공항)?제?(\d{1,2})터미널$/);
    if (terminal) {
      const airport = terminal[1] ? word(terminal[1], country) : '';
      const number = terminal[2];
      return `${airport.split(END).join('')}${GAP}((terminal ?${number}|t${number})([^a-z0-9]|$)|제?${number} ?터미널|第?${number}ターミナル)`;
    }
    if (/^(footbridge|overpass)$/.test(text)) return '(^|[^a-z])(foot ?bridge|pedestrian (bridge|overpass)|overpass)([^a-z]|$)';
    if (!hangul(text)) { const safe = text.replace(/[^\p{L}\p{N}\p{M}]/gu, ''); return safe ? `${/^[a-z]/i.test(safe) ? START : ''}${[...safe].map(char => ({ o: '(o|ō|ou)', u: '(u|ū)' }[char] || char)).join("('|’|-)?")}` : ''; }
    const own = SIGNS.find(([test]) => test.test(text)); if (own) list.push(own[1]);
    const kind = KINDS.find(([test]) => test.test(text) && text.replace(test, '').length > 1), stem = kind ? text.replace(kind[0], '') : text, tail = kind ? `${GAP}${kind[1]}` : '';
    if (!own && size(stem) >= 2) {
      const japan = country === 'JP', far = japan && foreign(stem);
      if (japan && !far) {
        list.push(`${START}${romaji(stem)}${tail}${END}`);
        if (kind) list.push(`${START}${romaji(text)}${END}`);
        if (kind && /궁$/.test(text)) list.push(`${START}${romaji(stem)}${GAP}g(u|ū|uu)${END}`);
      }
      if (!japan || far || /[파-핗]/.test(stem)) { if (size(stem) >= 2) list.push(`${START}${loan(stem)}${tail}${!kind && /[터트드크]$/.test(stem) ? "s?" : ""}${END}`); }
      if (japan && !kind && size(stem) >= 3) { const sound = kana(stem); if (sound) list.push(sound); }
    }
    if (!own && !kind) { const sort = KINDS.find(([test]) => test.test(text)); if (sort && !/\)\?$/.test(sort[1])) { list = [`${START}${sort[1]}${END}`]; if (sort[2]) list.push(sort[2]); } }
    list.push(`(^| |·)${spaced(text)}`);
    return any(list.filter(Boolean));
  }

  // A word that is only a kind ("육교") tells nothing by itself.
  const generic = text => KINDS.some(([test]) => text.replace(test, '') === '');
  const tidy = value => String(value || '').normalize('NFKC').replace(/https?:\S+/g, ' ').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, LENGTH);
  /* A name → its words, with the branch or district told apart. */
  function read(name, { country = '', city = '' } = {}) {
    const words = [], areas = [];
    for (const raw of tidy(name).split(' ').filter(Boolean)) {
      if (DROP.test(raw) || raw === city) continue;
      const branch = raw.match(/^(.{2,}?)(?:지점|본점|점|支店|分店|店)$/u)?.[1];
      if (branch && words.length) { areas.push(branch); continue; }
      const text = branch || raw, plain = PLAIN.test(text), pattern = word(text, country); if (pattern) words.push({ text, pattern, weight: size(text) * (plain ? .2 : 1), plain, sign: isSign(text), loose: hangul(text) && !isSign(text) && (country !== 'JP' || foreign(KINDS.reduce((rest, [test]) => rest === text ? text.replace(test, '') || text : rest, text))), sole: sole(text, country), bare: /역$/.test(text) ? word(text.replace(/역$/, ''), country) : '' });
    }
    if (words.length && words.every(row => row.plain)) words.forEach(row => { row.weight = size(row.text); });
    return { name: String(name || ''), words, areas: areas.map(text => ({ text, pattern: word(text, country), sole: sole(text, country) })), whole: spaced(tidy(name).replace(/ /g, '')) };
  }

  const box = (near, reach) => { const dLat = reach / 111, dLon = reach / (111 * Math.max(.2, Math.cos(near.lat * Math.PI / 180))); return [near.lat - dLat, near.lon - dLon, near.lat + dLat, near.lon + dLon].map(value => Number(value.toFixed(3))); };
  /* What to look for, name by name. Nothing the traveler typed reaches it raw.
     any = every sign that could be it, best = the ones saying all of it. */
  function patterns(names, { country = '', city = '' } = {}) {
    return names.slice(0, LIMIT).map(name => {
      const row = read(name, { country, city }), some = new Set(), best = new Set();
      const firm = row.words.filter(item => (!item.plain || item.sign) && size(item.text) >= 2), signs = firm.some(item => item.sign), list = firm.length ? firm : row.words;
      list.forEach((item, i) => {
        if (list.length > 1 && generic(item.text)) return;
        const alone = country !== 'JP' && list.every(other => other === item || generic(other.text)), station = /역$/.test(item.text), side = list.length > 1 && !alone && !item.sign && (signs || i === 0) || station;
        if (item.sole && (list.length > 1 || station)) (list.length > 1 ? some : best).add(item.sole);
        if (!side || !item.sole) some.add(item.pattern);
      });
      // The building or branch often comes last. Give it the same server-side
      // priority as the first pair so a common city name cannot crowd it out.
      for (const i of new Set([0, list.length - 2])) if (list[i] && list[i + 1]) {
        best.add(`${list[i].pattern.split(END).join('')}.*${(list[i + 1].bare || list[i + 1].pattern).split(END).join('')}`);
      }
      row.areas.forEach(item => some.add(item.sole || item.pattern));
      if (row.whole.length > 3) best.add(`^${row.whole}$`);
      best.forEach(item => some.add(item));
      return some.size ? { any: [...some].join('|'), best: [...best].join('|') || [...some][0] } : null;
    }).filter(Boolean);
  }
  /* The same question for each open map server that can answer it. Things
     nobody travels to (traffic lights, bus stops, car parks) are left out, and
     each name has its own share of the answer: a common word in one name must
     not push the others out. */
  const NAMED = ['name', 'name:en', 'name:ko', 'alt_name', 'int_name'], quote = value => `'${value.replace(/'/g, "''")}'`, SHARE = 200, MOST = 8000;
  const DULL = { highway: 'traffic_signals|bus_stop|motorway_junction|street_lamp|elevator', railway: 'stop|subway_entrance|switch|signal|platform', amenity: 'parking|parking_space|parking_entrance|bicycle_parking|bicycle_rental|motorcycle_parking|toilets|vending_machine|atm|bench|charging_station|post_box', public_transport: 'platform|stop_position|stop_area', type: 'route|route_master|restriction', information: 'board|guidepost|map|route_marker' };
  function requests(names, { near, country = '', city = '', reach = 65 } = {}) {
    const asks = patterns(names, { country, city }); if (!asks.length) return [];
    const [south, west, north, east] = box(near, reach), all = [...new Set(asks.flatMap(row => row.any))].join('|');
    const fields = country === 'JP' ? [...NAMED, 'name:ja_rm', 'name:ja-Latn', 'name:ja-Hira'] : NAMED;
    const skip = Object.entries(DULL).map(([key, value]) => `["${key}"!~"^(${value})$"]`).join('');
    const overpass = `[out:json][timeout:25][maxsize:134217728][bbox:${south},${west},${north},${east}];(${fields.map(key => `nwr["${key}"~"${all}",i]${skip};`).join('')})->.a;.a out count;.a out tags center ${MOST};`;
    const words = `concat_ws(chr(10), ${fields.map(key => `tags->>${quote(key)}`).join(', ')})`;
    const sql = `WITH c AS MATERIALIZED (SELECT row_number() OVER () k, osm_id, tags, geom, ${words} n FROM postpass_pointlinepolygon WHERE geom && ST_MakeEnvelope(${west},${south},${east},${north},4326) AND tags ? 'name' AND CASE WHEN ${Object.entries(DULL).map(([key, value]) => `tags->>'${key}' IN (${value.split('|').map(quote).join(', ')})`).join(' OR ')} THEN false ELSE ${words} ~* ${quote(`(?n)${all}`)} END), `
      + `p(a, b) AS (VALUES ${asks.map(row => `(${quote(`(?n)${row.any}`)}, ${quote(`(?n)${row.best}`)})`).join(', ')}), pick AS (SELECT DISTINCT x.k FROM p CROSS JOIN LATERAL (SELECT c.k FROM c WHERE c.n ~* p.a ORDER BY c.n ~* p.b DESC, c.tags ? 'wikidata' DESC, length(c.tags->>'name'), c.geom <-> ST_SetSRID(ST_MakePoint(${near.lon}, ${near.lat}), 4326) LIMIT ${SHARE}) x) `
      + `SELECT c.osm_id, c.tags, ST_Y(ST_PointOnSurface(c.geom)) lat, ST_X(ST_PointOnSurface(c.geom)) lon FROM c JOIN pick USING (k)`;
    return [
      { url: 'https://overpass.private.coffee/api/interpreter', body: `data=${encodeURIComponent(overpass)}` },
      { url: 'https://overpass-api.de/api/interpreter', body: `data=${encodeURIComponent(overpass)}` },
      { url: 'https://postpass.geofabrik.de/api/0.2/interpreter', body: `options[geojson]=false&data=${encodeURIComponent(sql)}` },
    ];
  }
  // Whether the start of an answer says that more was found than was sent.
  const cut = head => Number(/"total"\s*:\s*"?(\d+)/.exec(head)?.[1] || 0) > MOST;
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
  const elementsOf = data => Array.isArray(data?.elements) ? (data.remark || cut(JSON.stringify(data.elements[0] || '')) ? null : data.elements.filter(row => row.type !== 'count')) : Array.isArray(data?.result) ? data.result : null;

  const RAD = Math.PI / 180;
  function distance(a, b) { const dLat = (b.lat - a.lat) * RAD, dLon = (b.lon - a.lon) * RAD, h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(h))); }
  const NAMES = [...NAMED, 'alt_name:en', 'alt_name:ko', 'name:ja', 'name:ja_rm', 'name:ja-Latn', 'name:ja-Hira', 'name:ja_kana', 'official_name', 'short_name', 'brand', 'brand:en', 'branch', 'branch:en', 'branch:ko'];
  function spots(elements) {
    return (elements || []).map(row => {
      const lat = Number(row.lat ?? row.center?.lat), lon = Number(row.lon ?? row.center?.lon), tags = row.tags || {};
      const names = [...new Set(NAMES.map(key => tags[key]).filter(Boolean).map(value => String(value).normalize('NFKC')))];
      const identities = new Set(NAMES.filter(key => !/^(brand|branch)/.test(key)).map(key => tags[key]).filter(Boolean).map(compact));
      return { lat, lon, tags, names, identities };
    }).filter(row => Math.abs(row.lat) <= 85 && Math.abs(row.lon) <= 180 && (row.lat || row.lon) && row.names.length);
  }
  const district = tags => tags.place || tags.railway === 'station' || tags.station || tags.boundary === 'administrative';
  const mainBranch = /본점|本店|總店|总店|\b(?:honten|flagship|main (?:store|branch))\b/i;
  function standing(tags) {
    if (tags.highway === 'bus_stop' || tags.public_transport === 'platform' || tags.public_transport === 'stop_position' || tags.railway === 'stop' || tags.type === 'route' || tags.route) return -22;
    if (tags.highway === 'traffic_signals' || tags.railway === 'subway_entrance' || tags.amenity === 'parking' || tags.amenity === 'bicycle_parking' || tags.power || tags.waterway) return -18;
    const known = tags.wikidata || tags.wikipedia ? 9 : 0;
    if (tags.tourism || tags.railway === 'station' || tags.aeroway === 'aerodrome' || tags.historic) return 8 + known;
    if (tags.shop || tags.amenity || tags.leisure || tags.place || tags.man_made) return 5 + known;
    return known;
  }

  const addressFields = ['addr:province', 'addr:city', 'addr:suburb', 'addr:quarter', 'addr:neighbourhood', 'addr:street', 'addr:block_number', 'addr:housenumber'];
  const addressOf = tags => addressFields.map(key => tags[key]).filter(Boolean).join(' ');
  const compact = value => String(value || '').normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').normalize('NFC').replace(/[^\p{L}\p{N}]/gu, '');
  // Do not equate 12 and 120 on the same street.
  function conflictingNumber(place, address) {
    if (!place.location || /^https?:/i.test(place.location) || compact(place.location) === compact(place.name)) return false;
    const numbers = value => String(value).normalize('NFKC').match(/\d+/g) || [];
    const input = numbers(place.location), actual = numbers(address);
    return input.length > 0 && actual.length > 0 && !input.some(n => actual.includes(n));
  }
  function plausible(place, point, friends = [], address = '') {
    if (conflictingNumber(place, address)) return false;
    if (friends.length < 2 || addressScore(place, address) >= 24 || /공항|airport|aéroport|空港|flughafen|aeropuerto/i.test(place.name)) return true;
    // A lone name well outside two nearby trusted stops needs corroboration.
    if (friends.some(other => distance(friends[0], other) > 12)) {
      // On a multi-city day, a stop between the two cities is plausible.
      // A large side trip beyond both still needs independent evidence.
      const gaps = friends.map(other => distance(other, point));
      return gaps.some(km => km < 15) || friends.some((a, i) => friends.some((b, j) =>
        i < j && gaps[i] + gaps[j] - distance(a, b) < 25));
    }
    return friends.some(other => distance(other, point) < 25);
  }
  function addressScore(place, address) {
    const text = compact(place.location), actual = compact(address);
    if (conflictingNumber(place, address)) return -60;
    if (!actual || text.length < 2 || text === compact(place.name) || /^https?:/i.test(place.location)) return 0;
    if (actual.includes(text) || text.includes(actual) && actual.length >= 4) return 36;
    const parts = String(address).split(/[\s,]+/).map(compact).filter(s => s.length >= 2);
    return Math.min(24, parts.filter(s => text.includes(s)).length * 8);
  }

  // A type is a constraint on the destination, not a location cue. A road
  // junction under a bridge can even have the very same English name.
  const facilities = [
    [/(?:육교|대교|다리|歩道橋|陸橋|\b(?:footbridge|bridge|overpass|viaduct))$/i, 'bridge'],
    [/(?:공항|空港|\bairport)$/i, 'airport'],
    [/(?:공원|公園|\bpark)$/i, 'park'],
    [/(?:미술관|박물관|美術館|博物館|\bmuseum)$/i, 'museum'],
    [/(?:관광문화센터|관광안내소|観光センター|\b(?:tourist|visitor) (?:information )?cent(?:er|re))$/i, 'visitor'],
    [/(?:교차로|交差点|\bintersection)$/i, 'junction'],
  ];
  const facility = name => facilities.find(([test]) => test.test(tidy(name)))?.[1];
  function compatible(kind, tags) {
    if (!kind) return true;
    if (tags.boundary === 'administrative' || tags.place && !/^(square|island|islet)$/.test(tags.place) || tags.railway === 'station') return false;
    if (kind !== 'junction' && (tags.junction || /^(traffic_signals|crossing|motorway_junction)$/.test(tags.highway))) return false;
    if (kind === 'visitor' && (tags.shop || tags.amenity || tags.highway) && tags.tourism !== 'information' && tags.amenity !== 'community_centre') return false;
    if (kind === 'bridge') return (tags.bridge && tags.bridge !== 'no') || tags.man_made === 'bridge'
      || /^(footway|pedestrian|path|steps)$/.test(tags.highway) || tags.type === 'bridge';
    return true;
  }
  function compatibleResult(name, type) {
    const kind = facility(name);
    if (!kind) return true;
    if (/^(administrative|city|town|village|quarter|suburb|neighbourhood|station|postcode)$/i.test(type)) return false;
    return kind !== 'bridge' || /^(bridge|footway|pedestrian|path|steps)$/i.test(type);
  }

  // Match an entire venue label to a contiguous part of the query. One word
  // in a shop name is not enough to declare a town to be its location.
  const isVenue = tags => /^(mall|department_store)$/.test(tags.shop) ||
    /^(retail|commercial|shopping_centre|train_station|airport|hotel)$/.test(tags.building) ||
    tags.amenity === 'marketplace' || tags.aeroway === 'terminal' || tags.tourism === 'hotel';
  function venueFor(row, venues, regex, context) {
    const plan = row.plan;
    if (plan.words.length + plan.areas.length < 3 || row.kind) return null;
    const terms = [...plan.words, ...plan.areas], hits = [];
    const cityPattern = context.city && word(context.city, context.country);
    for (const spot of venues) {
      if (spot.identities.has(compact(row.place.name))) continue;
      for (const label of spot.names) {
        let rest = label, start = -1, end = -1;
        // A city already specified by the trip can be missing from the query.
        if (cityPattern && regex(cityPattern).exec(rest)?.index === 0 && !terms.some(item => regex(item.pattern).exec(rest)?.index === 0)) rest = rest.replace(regex(cityPattern), '').trim();
        for (let i = 0; i < terms.length && rest; i++) {
          const test = regex(terms[i].pattern), match = test.exec(rest);
          if (!match || match.index !== 0) {
            if (start >= 0) break;
            continue;
          }
          if (start < 0) start = i;
          end = i;
          rest = rest.slice(match[0].length).replace(/^[\s.,·・-]+/u, '');
        }
        if (start < 0 || end <= start || compact(rest)) continue;
        const tenant = terms.filter((_, i) => i < start || i > end);
        if (!tenant.some(item => !item.plain && !generic(item.text))) continue;
        hits.push({ spot, tenant, count: end - start + 1 });
      }
    }
    const best = hits.sort((a, b) => b.count - a.count)[0];
    if (!best) return null;
    if (hits.some(hit => hit.count === best.count && distance(hit.spot, best.spot) > .15)) {
      // Multiple buildings of the same chain describe the retailer itself.
      if (best.tenant.every(item => !item.sign) && plan.words.some(item => item.sign && !best.tenant.includes(item))) return null;
      return { ambiguous: true };
    }
    return best;
  }

  /* Ranks what came back for each place. A branch or a district narrows a
     chain down; the other places of the same day settle what is left. */
  function choose(places, elements, { near, country = '', city = '' } = {}) {
    const all = spots(elements).filter(spot => {
      const code = spot.tags['addr:country'] || spot.tags['ISO3166-1:alpha2'];
      return !country || !/^[A-Z]{2}$/i.test(code) || code.toUpperCase() === country;
    }), cache = new Map(), regex = pattern => { if (!cache.has(pattern)) cache.set(pattern, new RegExp(pattern, 'i')); return cache.get(pattern); };
    const venues = all.filter(spot => isVenue(spot.tags));
    const rows = places.map(place => ({ place, plan: read(place.name, { country, city }), kind: facility(place.name), list: [], anchor: null }));
    const sounds = item => [item.pattern, item.bare].filter(Boolean).map(regex);
    const hit = (spot, pattern) => { const test = regex(pattern); return spot.names.some(name => test.test(name)); };
    const districts = all.filter(spot => district(spot.tags));
    function anchorOf(item, friends) {
      const found = districts.filter(spot => (!item.bare || spot.tags.railway === 'station' || spot.tags.station) && spot.names.some(name => {
        const got = name.match(regex(item.sole || item.pattern)) || name.match(regex(item.pattern));
        return got && !name.replace(got[0], '').replace(/station|駅|역|[町区市]/gi, '').trim();
      }));
      // A day trip can be well outside the trip's main city. Prefer a nearby
      // trusted stop or a town/station over a distant homonymous subdivision.
      const score = spot => (friends.length ? Math.min(...friends.map(p => distance(p, spot))) : distance(near, spot) / 8)
        - (/^(city|town)$/.test(spot.tags.place) ? 8 : spot.tags.railway === 'station' ? 4 : 0);
      return found.sort((a, b) => score(a) - score(b))[0] || null;
    }
    for (const row of rows) {
      row.venue = venueFor(row, venues, regex, { city, country });
      if (row.venue?.ambiguous) continue;
      const { words, areas } = row.venue ? { words: row.venue.tenant, areas: [] } : row.plan;
      const normalized = compact(row.place.name), total = words.reduce((sum, item) => sum + item.weight, 0) || 1;
      const locate = item => anchorOf(item, row.place.friends || []);
      const main = mainBranch.test(row.place.name);
      row.anchor = row.venue?.spot || areas.map(locate).find(Boolean) || null; row.wants = areas.length > 0;
      const first = !row.kind && !row.anchor && words.length > 1 ? words.map(item => ({ item, at: item.plain ? null : locate(item) })) : [];
      const station = first.find(other => other.item.bare && other.at);
      row.first = station?.at || first.find(other => other.at)?.at || null;
      row.terms = words.filter(item => !item.plain && !first.some(other => other.item === item && other.at)).map(item => item.text);
      for (const spot of all) {
        if (!compatible(row.kind, spot.tags)) continue;
        if (row.venue && (isVenue(spot.tags) || district(spot.tags) || distance(row.anchor, spot) > .35)) continue;
        if (words.length === 1 && /[역駅]$/.test(words[0].text) && !spot.tags.railway && !spot.tags.station) continue;
        const exact = normalized.length >= 2 && spot.identities.has(normalized), got = exact ? words : words.filter(item => hit(spot, item.pattern) || item.bare && district(spot.tags) && hit(spot, item.bare)); if (!got.length) continue;
        if (row.kind === 'bridge' && !exact && !got.some(item => !generic(item.text) && !/^(bridge|footbridge|overpass|viaduct)$/i.test(item.text))) continue;
        if (row.venue && !exact && words.some(item => !item.plain && !got.includes(item))) continue;
        let cover = exact ? 1 : got.reduce((sum, item) => sum + item.weight, 0) / total;
        const rest = words.filter(item => !got.includes(item)), helped = rest.find(item => { const at = first.find(other => other.item === item)?.at; return at && distance(at, spot) < 2.5; });
        // A generic "district + hotel" label does not identify a property.
        // Keep the district fallback separate from real lodging candidates.
        if (!exact && row.place.theme === 'lodging' && rest.some(item => item.plain)
          && (district(spot.tags) || row.first && !row.terms.length)) continue;
        const onlyDistrict = !exact && words.length > 1 && got.every(item => item.plain || first.find(other => other.item === item)?.at) && rest.some(item => !item.plain);
        // A neighbourhood can account for its own part of a name, never
        // for missing words in the business name.
        if (helped && !onlyDistrict && rest.every(item => item.plain || first.some(other => other.item === item && other.at))) cover = Math.max(cover, .86);
        if (cover < .62 || onlyDistrict || row.kind === 'visitor' && rest.some(item => item.sign)) continue;
        // "오르세 미술관" is not the town of Orsay.
        if (!exact && spot.tags.place && rest.some(item => item.plain)) continue;
        const over = spot.names.filter(name => got.some(item => sounds(item).some(test => test.test(name)))).map(name => { let left = name; got.forEach(item => { left = left.replace(sounds(item).find(test => test.test(left)) || '', ''); }); return left.replace(/[\s()・-]|station|駅|店|本店|honten|coffee|farm|\b(the|la|le|les|de|du|el|il|restaurant|cafe|café)\b|コーヒー|ファーム|building|japan/gi, ''); }), extra = Math.min(30, ...over.map(left => left.length)), more = Math.min(12, ...over.map(size));
        // A loanword only sounds alike: it counts when little else is in the name.
        const korean = spot.names.some(name => hangul(name) && got.some(item => !item.plain && new RegExp(spaced(item.text), 'i').test(name))), firm = got.filter(item => !item.plain);
        if (!exact && !korean && firm.length < 2 && firm.every(item => item.loose) && extra > 2) continue;
        const plainStop = !words.some(item => /역$/.test(item.text)) && spot.tags.railway ? -20 : 0;
        const kind = plainStop + (words.length === 1 && (/역$/.test(words[0].text) ? spot.tags.railway === 'station' || spot.tags.railway === 'halt' ? 12 : -45 : /공항$/.test(words[0].text) ? spot.tags.aeroway ? 12 : -45 : 0));
        // "도요스 시장" is a market: another thing of that name is only near it.
        const other = !exact && rest.some(item => generic(item.text)) && !(rest.some(item => item.text === '공항') && spot.tags.aeroway === 'aerodrome');
        const address = addressOf(spot.tags), match = addressScore(row.place, address);
        if (match < 0) continue;
        if (main && !exact && !match && !spot.names.some(name => mainBranch.test(name))) continue;
        const branchName = compact(spot.tags.branch).replace(/(?:本店|支店|店|지점|점)$/, '');
        const branch = areas.some(item => hit(spot, item.pattern) || regex(item.pattern).test(address))
          || branchName.length >= 2 && (row.anchor || row.first)?.names.some(label => compact(label).replace(/[駅역区市]$/, '') === branchName);
        if (!exact && row.wants && !row.anchor && branchName && !branch && !match) continue;
        if (!exact && station && !got.includes(station.item) && distance(spot, station.at) > .8) continue;
        const food = /^(restaurant|cafe|fast_food|bar|pub|food_court|ice_cream)$/.test(spot.tags.amenity) || /^(bakery|pastry|confectionery)$/.test(spot.tags.shop);
        const category = row.place.theme === 'food' ? food ? 12 : district(spot.tags) || spot.tags.tourism === 'hotel' ? -30 : 0
          : row.place.theme === 'lodging' && /^(hotel|hostel|guest_house|apartment|motel)$/.test(spot.tags.tourism) ? 12
          : row.place.theme === 'shopping' && spot.tags.shop ? 10 : 0;
        if (row.first && (rest.length || spot.tags.shop || spot.tags.amenity) && !match && !branch && !/공항|airport/i.test(row.place.name)
          && !/^(city|town|state|province)$/.test(row.first.tags.place || '') && distance(row.first, spot) > 3) continue;
        const island = /^(island|islet)$/.test(spot.tags.place) && !row.place.name.endsWith('역');
        const street = spot.tags.highway && /(?:거리|도리|street|road)$/i.test(row.place.name);
        const structure = row.kind === 'bridge' && (spot.tags.bridge === 'yes' || spot.tags.man_made === 'bridge');
        const base = match + category + cover * 100 + standing(spot.tags) + kind - Math.min(24, extra * 1.6)
          + (exact ? 14 : 0) + (branch ? 24 : 0) + (other ? -14 : 0) + (structure ? 18 : 0) + (island || street ? 14 : 0);
        const districtOnly = !exact && district(spot.tags) && rest.some(item => item.plain);
        row.list.push({ spot, address, exact, more: other || districtOnly ? 12 : more, base });
      }
    }
    const answer = new Map(), settle = (row, friends) => {
      if (!row.list.length) return null; const from = row.anchor ? [row.anchor] : row.first ? [row.first] : friends;
      const ranked = row.list.map(item => {
        const away = from.length ? Math.min(...from.map(at => distance(at, item.spot))) : distance(near, item.spot) / 9;
        const detour = from.length === 2 ? distance(from[0], item.spot) + distance(item.spot, from[1]) - distance(from[0], from[1]) : 0;
        const cost = !from.length ? Math.min(5, away) : row.anchor || row.first ? away * 5 : Math.min(away, 1) * 10 + away * 1.6 + Math.max(0, detour) * 2;
        return { ...item, away, score: item.base - Math.min(34, cost) };
      }).sort((a, b) => b.score - a.score), best = ranked[0];
      if ((row.wants && row.anchor && best.away > 3) || (!row.venue && !plausible(row.place, best.spot, friends, best.address))) return null;
      const rough = !best.exact && best.more > 3.2 || row.wants && !row.anchor && !row.plan.areas.some(item => hit(best.spot, item.pattern)) && !best.exact;
      const structure = row.kind === 'bridge' && (best.spot.tags.bridge === 'yes' || best.spot.tags.man_made === 'bridge')
        && row.plan.words.every(item => hit(best.spot, item.pattern));
      const rivals = ranked.filter(item => {
        if (item === best || best.score - item.score >= 6) return false;
        const gap = distance(item.spot, best.spot);
        if (gap < 1 && item.spot.tags.wikidata && item.spot.tags.wikidata === best.spot.tags.wikidata) return false;
        return gap > .025 || item.address && best.address && item.address !== best.address;
      });
      const rival = rivals.length > 0;
      const tags = best.spot.tags;
      const street = tags.highway && /(?:거리|도리|street|road)$/i.test(row.place.name);
      const viewpoint = tags.tourism === 'viewpoint';
      if (rival && (street || viewpoint) && rivals.every(({ spot }) => street
        ? spot.tags.highway && spot.tags.name === tags.name && distance(spot, best.spot) < .65
        : spot.tags.tourism === 'viewpoint' && distance(spot, best.spot) < .15)) {
        // Adjacent entrances or sections of a street: retain an approximate
        // position on the map, without choosing a navigable branch.
        return { lat: best.spot.lat, lon: best.spot.lon, title: best.spot.names[0], rough: true, cluster: true, sure: false };
      }

      return { lat: best.spot.lat, lon: best.spot.lon, title: best.spot.tags['name:ko'] || best.spot.tags.name || best.spot.names[0], address: best.address, score: Math.round(best.score), sure: !rival, exact: best.exact, structure, rough: rough || Boolean(rival) };
    };
    const known = row => (row.place.friends || []).filter(at => Number.isFinite(at?.lat) && Number.isFinite(at?.lon));
    // Certain ones first, so they can vouch for the rest of their day.
    for (const row of rows) { const got = settle(row, known(row)); if (got?.sure && !got.rough) answer.set(row, got); }
    const anchors = new Map(answer);
    for (const row of rows) {
      const day = rows.filter(other => other !== row && other.place.group === row.place.group && anchors.has(other)).sort((a, b) => a.place.order - b.place.order);
      const before = day.filter(other => other.place.order < row.place.order).at(-1);
      const after = day.find(other => other.place.order > row.place.order);
      if (answer.has(row) && !(before && after)) continue;
      const adjacent = [before, after].filter(Boolean);
      const got = settle(row, [...known(row), ...(adjacent.length ? adjacent : day).map(other => anchors.get(other))]);
      if (got) answer.set(row, got);
      else answer.delete(row);
    }
    // Only the district is known: near enough to draw, and said so.
    for (const row of rows) {
      const at = row.anchor || row.first;
      if (!at || answer.get(row)?.sure || answer.get(row)?.cluster) continue;
      // A small district far from the rest of the day is another of that name.
      const small = !row.anchor && !/^(city|town)$/.test(at.tags.place || '') && at.tags.railway !== 'station', day = [...known(row), ...rows.filter(other => other !== row && other.place.group === row.place.group && answer.get(other)?.sure && !answer.get(other).rough).map(other => answer.get(other))];
      const local = /^(quarter|neighbourhood|suburb|locality)$/.test(at.tags.place) || at.tags.railway === 'station';
      if (row.kind || !row.venue && !row.wants && (!local && row.plan.words.length > 2 || !row.terms.length && row.place.theme !== 'lodging')) continue;
      if (!row.venue && !plausible(row.place, at, known(row))) continue;
      if (small && Math.min(...(day.length ? day : [near]).map(from => distance(from, at))) > (day.length ? 10 : 20)) continue;
      answer.set(row, { lat: at.lat, lon: at.lon, title: at.tags['name:ko'] || at.tags.name || '', rough: true, area: true, venue: Boolean(row.venue), terms: row.terms, score: 0 }); }
    return rows.map(row => answer.get(row) || null);
  }
  /* Everything that fits one name, best first, for the person to pick from. */
  function list(name, elements, { near, country = '', city = '', limit = 6 } = {}) {
    const out = [], rest = [...(elements || [])];
    while (out.length < limit) {
      const [got] = choose([{ name, group: '' }], rest, { near, country, city }); if (!got || got.area) break; out.push(got);
      for (let i = rest.length - 1; i >= 0; i--) { const at = { lat: Number(rest[i].lat ?? rest[i].center?.lat), lon: Number(rest[i].lon ?? rest[i].center?.lon) }; if (distance(at, got) < .015) rest.splice(i, 1); }
    }
    return out;
  }
  return Object.freeze({ LIMIT, BATCH, LENGTH, read, requests, first, cut, elementsOf, choose, list, distance, addressScore, plausible, facility, compatibleResult });
});
