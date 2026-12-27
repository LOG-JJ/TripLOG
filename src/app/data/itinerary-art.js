(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TripLog?.register('data.itineraryArt', api);
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  const base = 'src/assets/itinerary-art/v1';
  // Types added in December 2026 have their own artwork folder and app icon.
  const addedBase = 'src/assets/itinerary-art/v2';
  const colorEmojis = { travel: '1f9f3', sightseeing: '1f4cd', beach: '1f3d6', island: '1f3dd', mountain: '26f0', forest: '1f332', lake: '1f30a', wetland: '1f33e', desert: '1f3dc', garden: '1f337', waterfall: '1f4a6', cave: '1faa8', snow: '1f3bf', urban: '1f3d9', oldtown: '1f3d8', museum: '1f3db', gallery: '1f3a8', castle: '1f3f0', temple: '1f6d5', shrine: '26e9', church: '26ea', mosque: '1f54c', tower: '1f5fc', monument: '1f5fd', 'theme-park': '1f3a1', aquarium: '1f420', zoo: '1f981', stadium: '1f3df', theater: '1f3ad', wellness: '2668', hiking: '1f97e', restaurant: '1f37d', cafe: '2615', bakery: '1f950', bar: '1f377', hotel: '1f3e8', resort: '1f3dd', camping: '26fa', hostel: '1f3e0', shopping: '1f6cd', market: '1f3ea', mall: '1f3ec', transport: '1f686', airport: '2708', train: '1f686', bus: '1f68c', ferry: '26f4', car: '1f697', bicycle: '1f6b2', walk: '1f6b6' };
  const addedEmojis = { park: '1f333', river: '1f3de', bridge: '1f309', square: '26f2', palace: '1f451', 'oldtown-eu': '1f3d8', 'temple-sea': '1f6d5', spa: '1f486', cablecar: '1f6a0', noodle: '1f35c', grill: '1f969', seafood: '1f990', pizza: '1f355', burger: '1f354', streetfood: '1f362', dessert: '1f370', tea: '1f375', convenience: '1f3ea', supermarket: '1f6d2', drugstore: '1f48a', souvenir: '1f381', subway: '1f687', taxi: '1f695', tram: '1f68b' };
  const themes = Object.freeze(Object.fromEntries([
    ['sightseeing', '명소', 'map-pin'], ['lodging', '숙소', 'bed'], ['food', '맛집', 'fork-knife'],
    ['shopping', '쇼핑', 'shopping-bag'], ['transport', '이동', 'train'], ['etc', '기타', 'map-pin'],
  ].map(([id, label, icon]) => [id, Object.freeze({ label, icon })])));
  const icons = {
    travel: 'suitcase-rolling', sightseeing: 'map-pin', beach: 'umbrella', island: 'island', mountain: 'mountains',
    forest: 'tree', lake: 'waves', wetland: 'plant', desert: 'sun', garden: 'flower', waterfall: 'waves',
    cave: 'mountains', snow: 'snowflake', urban: 'buildings', oldtown: 'house-line', museum: 'bank', gallery: 'palette',
    castle: 'castle-turret', temple: 'buildings', shrine: 'buildings', church: 'church', mosque: 'mosque',
    tower: 'binoculars', monument: 'bank', 'theme-park': 'park', aquarium: 'fish', zoo: 'paw-print',
    stadium: 'soccer-ball', theater: 'mask-happy', wellness: 'bathtub', hiking: 'person-simple-hike',
    restaurant: 'fork-knife', cafe: 'coffee', bakery: 'bread', bar: 'wine', hotel: 'bed', resort: 'swimming-pool',
    camping: 'tent', hostel: 'house', shopping: 'shopping-bag', market: 'storefront', mall: 'buildings',
    transport: 'train', airport: 'airplane', train: 'train', bus: 'bus', ferry: 'boat', car: 'car', bicycle: 'bicycle', walk: 'person-simple-walk',
    park: 'tree', river: 'waves', bridge: 'bridge', square: 'buildings', palace: 'crown', 'oldtown-eu': 'house-line', 'temple-sea': 'flower-lotus', spa: 'flower-lotus',
    cablecar: 'cable-car', noodle: 'bowl-steam', grill: 'fire', seafood: 'shrimp', pizza: 'pizza', burger: 'hamburger', streetfood: 'popcorn', dessert: 'cake',
    tea: 'tea-bag', convenience: 'storefront', supermarket: 'shopping-cart', drugstore: 'pill', souvenir: 'gift', subway: 'subway', taxi: 'taxi', tram: 'tram',
  };
  // Generic type illustrations describe an activity, never claim to depict the
  // exact building or destination. Existing city art remains in the trip header.
  const rows = [
    ['travel', '여행 기록', 'etc'], ['sightseeing', '명소', 'sightseeing'],
    ['beach', '해변', 'sightseeing'], ['island', '섬', 'sightseeing'], ['mountain', '산', 'sightseeing'],
    ['forest', '숲', 'sightseeing'], ['lake', '호수', 'sightseeing'], ['river', '강·운하', 'sightseeing'], ['wetland', '습지', 'sightseeing'],
    ['desert', '사막', 'sightseeing'], ['garden', '정원', 'sightseeing'], ['park', '공원', 'sightseeing'], ['waterfall', '폭포', 'sightseeing'],
    ['cave', '동굴', 'sightseeing'], ['snow', '설원·스키', 'sightseeing'], ['urban', '도심', 'sightseeing'], ['oldtown', '전통 마을', 'sightseeing'], ['oldtown-eu', '유럽 구시가지', 'sightseeing'],
    ['square', '광장', 'sightseeing'], ['bridge', '다리', 'sightseeing'], ['palace', '궁전', 'sightseeing'],
    ['museum', '박물관', 'sightseeing'], ['gallery', '미술관', 'sightseeing'], ['castle', '성·요새', 'sightseeing'],
    ['temple', '사찰', 'sightseeing'], ['temple-sea', '동남아 사원', 'sightseeing'], ['shrine', '신사', 'sightseeing'], ['church', '교회·성당', 'sightseeing'],
    ['mosque', '모스크', 'sightseeing'], ['tower', '전망대·타워', 'sightseeing'], ['monument', '기념물', 'sightseeing'],
    ['theme-park', '테마파크', 'sightseeing'], ['aquarium', '수족관', 'sightseeing'], ['zoo', '동물원', 'sightseeing'],
    ['stadium', '경기장', 'sightseeing'], ['theater', '공연장', 'sightseeing'], ['wellness', '온천·휴식', 'sightseeing'], ['spa', '마사지·스파', 'sightseeing'], ['cablecar', '케이블카', 'sightseeing'], ['hiking', '하이킹', 'sightseeing'],
    ['restaurant', '식당', 'food'], ['cafe', '카페', 'food'], ['bakery', '베이커리', 'food'], ['bar', '바·펍', 'food'],
    ['noodle', '면 요리', 'food'], ['grill', '고깃집', 'food'], ['seafood', '해산물·초밥', 'food'], ['pizza', '피자·파스타', 'food'], ['burger', '햄버거', 'food'],
    ['streetfood', '길거리 음식', 'food'], ['dessert', '디저트', 'food'], ['tea', '찻집', 'food'],
    ['hotel', '호텔', 'lodging'], ['resort', '리조트', 'lodging'], ['camping', '캠핑', 'lodging'], ['hostel', '호스텔·게스트하우스', 'lodging'],
    ['shopping', '쇼핑', 'shopping'], ['market', '시장·야시장', 'shopping'], ['mall', '쇼핑몰·백화점', 'shopping'],
    ['convenience', '편의점', 'shopping'], ['supermarket', '마트', 'shopping'], ['drugstore', '드럭스토어·약국', 'shopping'], ['souvenir', '기념품', 'shopping'],
    ['transport', '이동', 'transport'], ['airport', '공항·항공', 'transport'], ['train', '철도', 'transport'], ['subway', '지하철', 'transport'], ['tram', '트램', 'transport'],
    ['bus', '버스', 'transport'], ['ferry', '배·항구', 'transport'], ['car', '차량', 'transport'], ['taxi', '택시', 'transport'], ['bicycle', '자전거', 'transport'], ['walk', '도보', 'transport'],
  ];
  const catalog = Object.freeze(Object.fromEntries(rows.map(([id, label, group]) => [id, Object.freeze({
    id, label, group, icon: icons[id], emoji: String.fromCodePoint(parseInt(colorEmojis[id] || addedEmojis[id], 16)),
    colorIcon: colorEmojis[id] || id === 'convenience' ? `src/assets/noto-emoji/emoji_u${colorEmojis[id] || addedEmojis[id]}.svg` : `src/assets/place-icons/${id}.svg`,
    src: `${colorEmojis[id] ? base : addedBase}/${id}.webp`,
  })])));
  const fallbacks = Object.freeze({ sightseeing: 'sightseeing', food: 'restaurant', lodging: 'hotel', shopping: 'shopping', transport: 'transport', etc: 'travel' });
  // Human-readable, multilingual local rules. Matching never sends a user's
  // itinerary to an image generator, geocoder, classifier, or search service.
  const keywords = {
    airport: '공항|비행기|항공편|airport|aeroporto|aeropuerto|aeroport|flughaben|flughafen|havaalanı|空港|机场|機場|مطار|аэропорт|สนามบิน|sân bay',
    train: '기차|철도|열차|기차역|역|전철|신칸센|KTX|SRT|train station|railway|railroad|bahnhof|gare|estacion de tren|stazione|新幹線|鉄道|電車|駅|火车|車站|قطار|вокзал|รถไฟ',
    bus: '버스|버스터미널|고속버스|bus|coach station|autobus|otobus|バス|巴士|公交|حافلة|автобус|รถบัส',
    ferry: '페리|여객선|유람선|항구|크루즈|ferry|cruise|harbour|harbor|boat terminal|porto|puerto|フェリー|クルーズ|码头|碼頭|渡轮|ميناء|паром|ท่าเรือ',
    car: '렌터카|렌트카|드라이브|car rental|rent a car|autovermietung|レンタカー|租车|سيارة',
    bicycle: '자전거|사이클링|bicycle|cycling|bike ride|velo|bicicleta|自転車|骑行|自行车|دراجة|велосипед',
    walk: '도보|산책|걷기|walking|walk|promenade|paseo|spaziergang|散歩|徒歩|步行|散步|مشي|прогулка',
    cafe: '카페|커피|cafe|café|coffee|kaffee|cafeteria|カフェ|喫茶|珈琲|咖啡|مقهى|кафе|คาเฟ่|cà phê',
    bakery: '베이커리|빵집|제과|bakery|boulangerie|patisserie|panaderia|bäckerei|pasteleria|ベーカリー|パン屋|面包|麵包|مخبز|пекарня|tiệm bánh',
    bar: '와인바|칵테일|맥주|펍|이자카야|bar|pub|cocktail|wine bar|biergarten|tavern|バー|居酒屋|酒吧|бар',
    restaurant: '식당|맛집|식사|아침|점심|저녁|브런치|국밥|restaurant|breakfast|lunch|dinner|brunch|bistro|ristorante|restaurante|食堂|レストラン|食事|餐厅|餐館|早餐|午餐|晚餐|مطعم|ресторан|ร้านอาหาร|nhà hàng',
    resort: '리조트|resort|village vacances|リゾート|度假村|渡假村|منتجع|รีสอร์ท|khu nghỉ dưỡng',
    camping: '캠핑|야영|글램핑|camping|campsite|campground|glamping|キャンプ|露营|露營|تخييم|кемпинг|แคมป์',
    hostel: '호스텔|게스트하우스|hostel|guesthouse|guest house|auberge|pousada|ホステル|ゲストハウス|青旅|民宿|بيت ضيافة',
    hotel: '호텔|숙소|숙박|체크인|체크아웃|펜션|료칸|hotel|hôtel|lodging|inn|check in|check out|albergo|pension|ホテル|旅館|宿泊|酒店|宾馆|住宿|فندق|отель|โรงแรม|khách sạn',
    market: '시장|야시장|재래시장|market|night market|marche|mercado|bazaar|bazar|markt|市場|夜市|マーケット|集市|سوق|рынок|ตลาด|chợ',
    mall: '쇼핑몰|백화점|아울렛|면세점|mall|shopping centre|shopping center|department store|outlet|duty free|centro comercial|百貨店|デパート|商场|商場|购物中心|متجر متعدد|торговый центр',
    shopping: '쇼핑|shopping|boutique|買い物|购物|購物|تسوق|покупки',
    gallery: '미술관|갤러리|전시장|art museum|art gallery|gallery|galerie|galleria|美術館|ギャラリー|美术馆|画廊|معرض فني|галерея',
    museum: '박물관|뮤지엄|museum|museo|museu|musée|muze|博物館|博物馆|ミュージアム|متحف|музей|พิพิธภัณฑ์|bảo tàng',
    shrine: '신사|神社|神宮|大社|shinto shrine|jinja|taisha|ศาลเจ้า',
    mosque: '모스크|이슬람사원|mosque|masjid|camii|cami|清真寺|مسجد|мечеть|มัสยิด',
    church: '성당|교회|대성당|church|cathedral|basilica|eglise|iglesia|catedral|kirche|domkirche|教会|大聖堂|教堂|كنيسة|собор|โบสถ์|nhà thờ',
    temple: '사찰|불교사원|절 방문|buddhist temple|pagoda|buddhist|寺院|仏閣|寺庙|寺廟|chùa',
    castle: '성곽|읍성|산성|요새|궁궐|고궁|궁|castle|fortress|fort|chateau|castillo|schloss|burg|城堡|城|قلعة|замок',
    tower: '전망대|전망탑|타워|tower|observation deck|viewpoint|mirador|aussichtsturm|torre|展望台|タワー|观景台|觀景台|برج|башня|จุดชมวิว',
    monument: '기념비|기념탑|기념관|유적|유적지|monument|memorial|ruins|archaeological|heritage site|記念碑|遺跡|遗址|紀念碑|نصب|памятник',
    'theme-park': '테마파크|놀이공원|어뮤즈먼트|amusement park|theme park|disneyland|universal studios|parc attraction|遊園地|テーマパーク|迪士尼|游乐园|สวนสนุก',
    aquarium: '수족관|아쿠아리움|aquarium|oceanarium|acuario|acquario|水族館|水族馆|海洋馆|аквариум',
    zoo: '동물원|사파리|zoo|zoologico|safari|wildlife park|動物園|动物园|حديقة حيوان|зоопарк|สวนสัตว์',
    stadium: '경기장|야구장|축구장|스타디움|stadium|arena|ballpark|stade|estadio|スタジアム|競技場|体育场|體育場|ملعب|стадион',
    theater: '공연장|극장|콘서트|오페라|theater|theatre|concert|opera|teatro|劇場|コンサート|剧院|劇院|مسرح|театр',
    wellness: '온천|사우나|hot spring|onsen|sauna|wellness|thermal bath|温泉|溫泉|حمام|термы|온천 스파|스파 온천|온천스파',
    beach: '해변|해수욕장|바닷가|비치|beach|plage|playa|praia|spiaggia|strand|sahil|ビーチ|海水浴場|海滩|海灘|شاطئ|пляж|ชายหาด|bãi biển',
    island: '섬 투어|아일랜드|island|isla|ilha|insel|isola|island hopping|離島|海岛|海島|جزيرة|остров|เกาะ|đảo',
    mountain: '산 정상|산악|설악산|한라산|후지산|mountain|mount|montagne|montana|berg|montagna|富士山|山頂|山岳|山脉|جبل|гора|ภูเขา|núi',
    forest: '숲|삼림|산림|forest|foret|bosque|wald|foresta|森林|森散策|غابة|лес|ป่า|rừng',
    lake: '호수|호숫가|lake|lac|lago|湖|بحيرة|озеро|ทะเลสาบ|hồ',
    wetland: '습지|갈대밭|wetland|marsh|reed field|湿地|湿原|沼泽|مستنقع',
    desert: '사막|모래언덕|desert|dunes|desierto|deserto|wüste|砂漠|沙漠|صحراء|пустыня|ทะเลทราย',
    garden: '정원|수목원|식물원|garden|botanical|arboretum|jardin|jardim|garten|giardino|庭園|植物園|花园|حديقة|сад|สวน',
    waterfall: '폭포|waterfall|cascades|cascada|cachoeira|wasserfall|cascata|滝|瀑布|شلال|водопад|น้ำตก|thác',
    cave: '동굴|석굴|cave|cavern|grotte|cueva|grotta|höhle|洞窟|鍾乳洞|溶洞|كهف|пещера|ถ้ำ|hang động',
    snow: '스키|스노보드|설원|빙하|ski|snowboard|glacier|snow park|スキー|スノーボード|滑雪|冰川|تزلج|лыжи',
    hiking: '하이킹|트레킹|등산|hiking|trekking|trail|randonnée|senderismo|wandern|ハイキング|登山|徒步|เดินป่า',
    urban: '도심|시내|도시투어|city tour|downtown|city centre|city center|市内観光|市中心|وسط المدينة',
    oldtown: '전통마을|한옥마을|historic district|旧市街|古城|古镇|المدينة القديمة|호이안|호이안 올드타운|호이안 구시가지|하노이 구시가지|하노이 올드타운|치앙마이 올드타운|루앙프라방|다리 고성|리장 고성|old quarter|hoi an old town|hoi an ancient town|chiang mai old town',
    subway: '지하철|지하철역|subway|metro|metro station|underground station|u bahn|地下鉄|地铁|地鐵|捷運|метро|รถไฟฟ้า|tàu điện ngầm',
    tram: '트램|노면전차|tram|streetcar|tramway|tranvia|straßenbahn|路面電車|有轨电车|трамвай|รถราง',
    taxi: '택시|taxi|cab ride|タクシー|出租车|計程車|تاكسي|такси|แท็กซี่',
    noodle: '국수|쌀국수|라멘|라면|우동|소바|냉면|칼국수|짬뽕|짜장면|마라탕|팟타이|분짜|noodle|noodles|ramen|udon|soba|pho|pad thai|laksa|ラーメン|うどん|蕎麦|そば|つけ麺|拉面|拉麵|面馆|麵館|牛肉麵|ก๋วยเตี๋ยว',
    grill: '고깃집|고기집|삼겹살|갈비|숯불구이|바비큐|야키니쿠|야끼니꾸|스테이크|스테이크하우스|곱창|bbq|barbecue|grill|steak|steakhouse|yakiniku|churrascaria|asador|parrilla|焼肉|烤肉|หมูกระทะ',
    seafood: '해산물|횟집|초밥|스시|회센터|수산시장|대게|랍스터|조개구이|장어|seafood|sushi|sashimi|oyster|oyster bar|lobster|marisqueria|寿司|鮨|海鮮|海鲜|刺身|อาหารทะเล|hải sản',
    pizza: '피자|파스타|이탈리안|이탈리아 음식|pizza|pizzeria|pasta|italian restaurant|trattoria|osteria|spaghetti|ピザ|パスタ|イタリアン|披萨|意大利面|пицца|พิซซ่า',
    burger: '햄버거|버거|수제버거|맥도날드|버거킹|쉐이크쉑|인앤아웃|패스트푸드|burger|burgers|hamburger|mcdonalds|burger king|shake shack|in n out|fast food|ハンバーガー|汉堡|漢堡|бургер|เบอร์เกอร์',
    streetfood: '길거리 음식|길거리음식|포장마차|노점|푸드트럭|푸드코트|호커센터|호커 센터|떡볶이|타코야키|꼬치|street food|food truck|food stall|hawker|hawker centre|hawker center|food court|屋台|小吃|街头小吃|уличная еда|สตรีทฟู้ด',
    dessert: '디저트|아이스크림|젤라또|젤라토|빙수|와플|케이크|마카롱|도넛|dessert|ice cream|gelato|gelateria|heladeria|waffle|donut|doughnut|スイーツ|アイスクリーム|かき氷|甜品|冰淇淋|мороженое|ไอศกรีม',
    tea: '찻집|티룸|티하우스|전통차|애프터눈티|애프터눈 티|밀크티|말차|tearoom|tea room|tea house|teahouse|afternoon tea|high tea|bubble tea|matcha|salon de the|茶館|茶馆|茶屋|茶室|お茶|奶茶|чайная',
    convenience: '편의점|세븐일레븐|패밀리마트|로손|미니스톱|convenience store|7 eleven|seven eleven|familymart|family mart|lawson|コンビニ|便利店|便利商店|เซเว่น|이마트24|gs25|cu',
    supermarket: '=마트|이마트|홈플러스|롯데마트|하나로마트|대형마트|현지마트|동네마트|슈퍼마켓|수퍼마켓|코스트코|까르푸|까르프|장보기|식료품점|supermarket|supermarche|supermercado|supermercato|supermarkt|grocery|grocery store|hypermarket|costco|walmart|carrefour|big c|スーパー|超市|超級市場|супермаркет|ซูเปอร์มาร์เก็ต|siêu thị',
    drugstore: '드럭스토어|드러그스토어|약국|올리브영|마츠모토키요시|화장품 가게|drugstore|drug store|pharmacy|chemist|farmacia|pharmacie|apotheke|ドラッグストア|薬局|药店|藥局|药妆|аптека|ร้านขายยา|nhà thuốc',
    souvenir: '기념품|기념품점|기념품샵|기념품 가게|선물가게|선물 가게|souvenir|souvenirs|gift shop|recuerdos|お土産|土産物|纪念品|紀念品店|伴手禮|сувениры|ของฝาก|quà lưu niệm',
    spa: '마사지|발마사지|전신마사지|spa|massage|foot massage|thai massage|masaje|スパ|マッサージ|按摩|足浴|массаж|สปา|นวด|mát xa|스파$|스파랜드',
    cablecar: '케이블카|곤돌라|로프웨이|푸니쿨라|푸니쿨라르|cable car|cablecar|ropeway|gondola lift|funicular|teleferico|seilbahn|aerial tramway|ロープウェイ|ケーブルカー|缆车|纜車|索道|канатная дорога|กระเช้า|cáp treo',
    river: '강|강변|강가|한강|세느강|센강|템스강|메콩강|도나우강|다뉴브강|라인강|운하|청계천|river|riverside|riverwalk|canal|fluss|fiume|riviere|kanal|川沿い|河畔|運河|运河|نهر|река|แม่น้ำ',
    bridge: '=다리|대교|출렁다리|흔들다리|구름다리|돌다리|타워브리지|타워 브리지|하버브리지|하버 브리지|브루클린브리지|브루클린 브리지|금문교|카를교|bridge|suspension bridge|pont|puente|ponte|brucke|橋|大橋|桥|大桥|جسر|мост|สะพาน|=브리지|=브릿지|골든게이트브리지|골든게이트 브리지',
    square: 'square|piazza|plaza mayor|plaza de|platz|place de la|広場|广场|廣場|ميدان|площадь|จัตุรัส|quảng trường|광장$',
    palace: '궁전|왕궁|베르사유|버킹엄|쇤브룬|알함브라|palace|palacio|palais|palazzo|宫殿|宮殿|王宮|قصر|дворец|พระราชวัง|cung điện',
    park: '공원|한강공원|센트럴파크|센트럴 파크|하이드파크|하이드 파크|park|parque|parc|stadtpark|公園|公园|парк|công viên',
    'oldtown-eu': '구시가지|구시가|올드타운|올드 타운|old town|oldtown|old town square|altstadt|centro storico|centro historico|vieille ville|casco antiguo|casco viejo|stare miasto|старый город',
    'temple-sea': '왓포|왓 포|왓아룬|왓 아룬|왓프라|왓 프라|왓체디|왓 체디|도이수텝|도이 수텝|에메랄드 사원|새벽 사원|백색사원|백색 사원|태국 사원|쉐다곤|파고다|wat|stupa|chedi|shwedagon|วัด|wat pho|wat arun|wat phra',
  };
  const providerTypes = Object.freeze({ airport: 'airport', train_station: 'train', subway_station: 'subway', light_rail_station: 'tram', taxi_stand: 'taxi', transit_station: 'transport', bus_station: 'bus', ferry_terminal: 'ferry', car_rental: 'car', restaurant: 'restaurant', cafe: 'cafe', coffee_shop: 'cafe', bakery: 'bakery', bar: 'bar', ramen_restaurant: 'noodle', noodle_shop: 'noodle', barbecue_restaurant: 'grill', korean_barbecue_restaurant: 'grill', yakiniku_restaurant: 'grill', steak_house: 'grill', seafood_restaurant: 'seafood', sushi_restaurant: 'seafood', pizza_restaurant: 'pizza', italian_restaurant: 'pizza', hamburger_restaurant: 'burger', fast_food_restaurant: 'burger', food_court: 'streetfood', dessert_shop: 'dessert', dessert_restaurant: 'dessert', ice_cream_shop: 'dessert', donut_shop: 'dessert', tea_house: 'tea', lodging: 'hotel', hotel: 'hotel', resort_hotel: 'resort', hostel: 'hostel', campground: 'camping', shopping_mall: 'mall', department_store: 'mall', market: 'market', convenience_store: 'convenience', supermarket: 'supermarket', grocery_store: 'supermarket', drugstore: 'drugstore', pharmacy: 'drugstore', gift_shop: 'souvenir', store: 'shopping', art_gallery: 'gallery', museum: 'museum', mosque: 'mosque', church: 'church', hindu_temple: 'sightseeing', buddhist_temple: 'temple', place_of_worship: 'sightseeing', tourist_attraction: 'sightseeing', park: 'park', city_park: 'park', plaza: 'square', bridge: 'bridge', river: 'river', palace: 'palace', botanical_garden: 'garden', beach: 'beach', national_park: 'sightseeing', aquarium: 'aquarium', zoo: 'zoo', amusement_park: 'theme-park', stadium: 'stadium', performing_arts_theater: 'theater', spa: 'spa', massage: 'spa', sauna: 'wellness', hiking_area: 'hiking', ski_resort: 'snow' });
  // When a specific dish and a general meal word both match, the dish wins;
  // a riverside walk is likewise shown as the river.
  const broader = Object.freeze(Object.fromEntries(['noodle', 'grill', 'seafood', 'pizza', 'burger', 'streetfood', 'dessert', 'tea'].map(id => [id, Object.freeze(['restaurant', 'cafe'])]).concat([['river', Object.freeze(['walk'])]])));
  return Object.freeze({ version: 2, themes, catalog, fallbacks, broader, keywords: Object.freeze(keywords), providerTypes });
});
