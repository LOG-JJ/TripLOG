# TripLOG 보안 관리

## 점검 명령

`npm run security:check`는 Git 추적 파일과 Git에서 제외되지 않은 새 파일을 검사합니다. 인식하는 비공개 키·서비스 역할 JWT·토큰 형식과 민감한 파일명, 배포 파일 경계, 앱 HTML·JavaScript의 인라인 이벤트 속성을 검사하며 비밀 값은 출력하지 않습니다. 모든 비밀·개인정보·로직 취약점을 탐지하는 검사는 아닙니다. 소스 검사에도 포함됩니다.

`npm run security:audit`는 위 검사 뒤 잠금 파일의 npm 취약점 감사를 실행합니다. 레지스트리 연결이 필요하며 감사 당시 알려진 의존성 취약점만 확인합니다. 직접 보관한 OCR·폰트·지도 라이브러리의 라이선스·SHA256과 공급망 검토는 별도로 유지합니다.

`npm run build`도 보안 검사를 먼저 실행합니다. Git 추적 여부와 관계없이 실제 배포 목록의 텍스트도 검사하므로, 무시된 로컬 파일이 배포 목록에 들어와 검사를 우회하지 않게 합니다.

## 인증과 데이터 경계

- `src/app/data/service-config.js`의 Supabase publishable 키는 공개 클라이언트 설정입니다. `service_role`·secret 키는 브라우저나 Git에 넣지 않습니다.
- Edge는 사용자 bearer 토큰을 검증한 뒤 서비스 역할 클라이언트를 만들고, 여행·작업별 권한과 입력 크기·타입을 검사합니다. DB의 서비스 역할 전용 함수와 RLS도 함께 유지합니다.
- CLI 프로필은 HTTPS 또는 loopback 테스트 주소를 사용합니다. Windows 저장형 세션은 DPAPI로 보호하고, 토큰·비밀번호를 프로세스 인자나 로그에 넣지 않습니다.
- 테스트에는 격리 fixture와 `TRIPLOG_CLI_HOME`을 사용합니다. 운영 인증·DB·저장소를 초기화하지 않습니다.

## 브라우저 실행 정책

`_headers`의 CSP는 같은 출처의 스크립트와 필요한 Google Maps 스크립트 출처만 허용합니다. 인라인 스크립트·이벤트 핸들러와 문자열 JavaScript 평가는 허용하지 않습니다. OCR의 WebAssembly에는 `wasm-unsafe-eval`, 로컬 OCR Worker에는 `worker-src 'self' blob:`을 사용합니다. 이 WebAssembly 허용은 JavaScript `unsafe-eval`과 다릅니다. [MDN script-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src)를 참고합니다.

임베디드 객체는 차단하고, base URL과 폼 제출은 같은 출처로 제한하며, 다른 페이지의 앱 프레이밍은 차단합니다. 리포트 출력은 같은 출처의 base URL을 사용할 수 있습니다. 정책의 목적과 방어 범위는 [OWASP CSP 지침](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html)을 참고합니다. 지도·사용자 설정 서버의 통신까지 제한하는 `connect-src` 정책은 이번 범위에 포함하지 않습니다.

진입·복구 스크립트는 `src/entry/`에서 로드합니다. 로그인 SDK의 재시도도 `/vendor/supabase-js-2.107.0.min.js`를 사용하며 외부 CDN으로 전환하지 않습니다. 새 외부 스크립트가 필요하면 CSP·공급망·브라우저 회귀 검사를 함께 검토합니다.

미리보기 서버는 `_headers`의 전역 보안 헤더를 적용합니다. 합성 데이터 미리보기는 fixture 주입을 위한 자체 정책을 사용할 수 있으며 운영 배포 목록에서 제외됩니다.

## 배포 파일과 로컬 미리보기

`scripts/app-assets.js`가 빌드와 오프라인 캐시의 배포 목록을 소유합니다. `src/app`·`src/entry`는 JavaScript, `src/styles`는 CSS, 자산은 허용한 이미지·폰트·OCR 형식과 라이선스만 포함합니다. 예상하지 않은 파일·숨김 경로·심볼릭 링크가 실행 폴더에 들어오면 빌드를 실패시킵니다.

루트의 공개 주소가 필요한 로더·기본 스타일·복구 HTML·매니페스트·아이콘은 같은 목록에서 소스 경로를 명시합니다. 배포와 미리보기는 원래 공개 주소에 연결하고, 보안 검사는 해당 소스 파일을 읽습니다.

미리보기는 이 배포 목록의 공개 파일만 제공하며, loopback Host·GET/HEAD만 허용합니다. 파일을 읽기 전에 실제 경로도 확인합니다. 임시 파일·QA·문서·테스트·CLI·Supabase 서버 코드는 웹으로 제공하지 않습니다. `.gitignore`는 로컬 `.env`, 개인 키·인증서와 DPAPI 세션 파일을 제외합니다.

## 날씨 자료

기온은 브라우저가 Open-Meteo에서 직접 받습니다(`src/app/services/weather.js`). 키와 계정이 없으며 도시 중심 좌표(소수점 둘째 자리), 지난 날짜 수만 보냅니다. 목록에 없는 도시를 직접 적은 여행은 도시 이름과 국가 코드로 좌표를 한 번 찾습니다. 여행 이름, 일정 장소, 멤버, 계정은 보내지 않고 쿠키와 리퍼러도 뺍니다. 받는 쪽에는 접속 IP와 좌표가 기록될 수 있습니다. 응답은 숫자와 정해진 날씨 종류로만 바꿔 표시하고 이 탭의 세션 저장소에 24시간까지 둡니다. 무료 이용은 광고나 구독이 없는 비상업 서비스에 한하며(하루 10,000회), 자료는 CC BY 4.0이라 기온에 출처 링크를 붙입니다. 조건은 2026-12-27에 https://open-meteo.com/en/terms 와 https://open-meteo.com/en/licence 에서 확인했습니다.

## 동선 지도

요약의 동선 지도는 MapLibre GL JS 5.24.2(`vendor/maplibre-gl-5.24.2/`)로 그리고, 바탕 지도는 OpenFreeMap에서 받습니다. 라이브러리는 버전을 고정한 npm 패키지에서 `npm run prepare:sync`가 복사하며 라이선스와 체크섬을 함께 둡니다. 지도 모양은 `src/app/data/map-style.js`에 있어 외부 스타일을 불러오지 않습니다.

OpenFreeMap에는 지도 조각 번호와 글자 묶음 번호만 보내고 쿠키와 리퍼러는 뺍니다. 여행 이름, 일정, 장소 이름, 정확한 좌표, 계정은 보내지 않습니다. 받는 쪽에는 접속 IP와 보고 있는 지역이 기록될 수 있습니다. 선·이름·그림은 기기에서 그립니다. 위치가 없는 장소는 아래 '장소 위치 찾기'로 지도를 열 때 자동으로 찾고, 찾은 좌표는 그 기기에만 저장합니다. 지도 위에는 OpenFreeMap·OpenMapTiles·OpenStreetMap 출처를 표시합니다.

지도 Worker는 기존 `worker-src 'self' blob:`으로 실행되어 CSP를 넓히지 않았습니다.

## 장소 위치 찾기

좌표가 없는 장소는 지도에서 자동으로 찾습니다(`src/app/services/maps/place-finder.js`). 지도 링크는 한 번에 두 개까지 풀고, 이름 검색은 따로 시작합니다. 먼저 도착한 후보는 메모리에만 두고, 기기에서 국가·주소·업종·앞뒤 일정과 비교합니다. 지도 화면 중심을 장소 좌표로 쓰지 않습니다. 비슷한 지점이 여럿이면 자동 선택을 보류하고, 동네까지만 파악한 경우 추정 위치를 길찾기 목적지로 보내지 않습니다. 이 자동 조회에는 API 키가 필요 없습니다.

기기 자동 조회 캐시 `triplog.routePlaces.v6`는 여행·일정·날짜·장소·주소·지도 링크를 구별합니다. 이전 v2·v3·v4·v5 자동 조회 캐시는 폐기합니다. 찾지 못한 장소는 15분, 대략적인 위치는 1시간, 일반 후보는 하루, 확정한 위치는 30일 뒤 재조회 대상입니다. 저장한 일정과 사용자가 선택한 좌표는 바꾸지 않습니다. 같은 여행의 직접 입력 좌표는 장소 ID 또는 구체적인 주소와 이름이 일치할 때 재사용합니다. 구역이나 입점 건물만 찾은 경우에는 추정으로 표시합니다. 시설명과 동명의 행정구역·교차로를 구분하고, 확인되지 않은 건물 내 매장을 다른 지역의 지점으로 대체하지 않습니다.

일정 장소 검색과 일괄 가져오기, 지도 자동 조회, 국내 경로 조회에서 유료 Google Places·Geocoding API를 호출하지 않습니다. 기기에 기존 키가 남아 있어도 기본 검색은 무료 경로를 사용합니다. 공유 링크에 실제 핀 좌표가 포함돼 있으면 그 좌표를 읽고, 장소 ID가 있으면 Google 길찾기 링크에 전달합니다. [Google 지도 URL](https://developers.google.com/maps/documentation/urls/get-started)은 검색어로 열 수 있지만 그 자체로 좌표 데이터를 반환하지는 않습니다.

- `functions/api/places.js`(Cloudflare Pages Function)는 장소 이름 최대 40개, 도시 이름, 국가 코드, 도시 중심의 대략 좌표만 받아 공개 지도 서버(Overpass 두 곳, Geofabrik Postpass)에 묻고 답을 7일 동안 캐시합니다. 질문은 `place-match.js`가 만들며 호출하는 쪽의 질의문은 받지 않습니다. 이 함수가 없거나 바쁘면 브라우저가 같은 서버에 직접 묻습니다.
- `functions/api/map-link.js`는 `maps.app.goo.gl`·`goo.gl/maps` 링크의 이동 주소만 따라가 최종 주소를 돌려줍니다. 구글 주소 밖으로는 따라가지 않고 페이지 내용은 읽지 않습니다.
- 두 함수 모두 같은 출처의 POST만 받고 크기와 형식을 확인하며, 입력을 로그에 남기지 않습니다.
- 여행 이름, 날짜, 메모, 멤버, 계정은 보내지 않습니다. 받는 쪽에는 장소 이름과 접속 IP(함수를 거치면 Cloudflare의 IP)가 기록될 수 있습니다. 자료는 OpenStreetMap(ODbL)이며 지도에 출처를 표시합니다.

## 점검의 한계

저장소 점검과 격리 테스트로 운영 환경의 실제 RLS·마이그레이션 적용 상태, Edge 설정, HTTPS 응답 헤더까지 확인할 수는 없습니다. 배포 뒤에는 해당 서비스의 결과와 실제 응답을 별도로 확인합니다. 외부 지도·Google API·실제 계정 인증·모든 OCR 언어 조합도 격리 테스트와 별도 통합 확인이 필요합니다.

## 이동 거리 계산

앱의 이동 거리 화면과 `triplog itinerary distance`가 같은 모델(`src/app/services/maps/distance-model.js`, `distance-routes.js`)로 공개 서버에 묻습니다. 키와 계정은 쓰지 않습니다.

- 앱은 여행마다 사용자가 `거리 계산`을 누른 뒤에만 보냅니다. 누르기 전에는 요청이 없고, 화면에 무엇을 어디로 보내는지 표시합니다. `그만두기`를 누르면 동의를 거두고 진행 중인 요청을 멈춥니다. 동의한 여행은 일정이 바뀌면 바뀐 구간만 다시 묻습니다.
- 앱은 구간별 거리와 단순화한 경로를 기기에만 저장합니다(`triplog.legDistances.v1`, 동의는 `triplog.legDistanceTrips.v1`). 노선 결과 180일, 도로 추정 7일, 실패 1시간이 지나면 다시 묻습니다. 서버 동기화와 백업에는 들어가지 않습니다.
- 앱의 요청에는 브라우저가 붙이는 사이트 주소(Origin·Referer)와 접속 IP가 포함됩니다. CLI는 결과를 저장하지 않습니다.

- 경로 서버(FOSSGIS OSRM, Transitous)에는 소수점 넷째 자리(약 10m)로 줄인 좌표를 보냅니다. Transitous에는 출발 시각도 보내며, 지난 날짜는 가까운 같은 요일로 바꿉니다. 숙소를 포함한 일정 위치와 접속 IP가 받는 쪽에 기록될 수 있습니다.
- 좌표가 없는 장소는 이름과 도시 중심 주변 범위를 공개 지도 서버(Overpass, Postpass)에, 남은 이름은 도시·국가 코드와 함께 Nominatim에 최대 25개까지 보냅니다. 여행 이름, 메모, 멤버, 계정은 보내지 않습니다.
- 경로 서버와 Nominatim에는 1초에 한 번 이하로 차례대로 묻고, 경로 서버가 두 번 연속 거부하면 그 실행에서는 더 묻지 않습니다.
- Transitous의 공개 약관은 오픈소스 라이선스, 비상업 이용, 요청마다 연락처를 요구합니다. 저장소에 라이선스가 없고 기본 요청에 연락처가 없는 상태이며, 저장소 소유자가 서비스에 연락한 뒤 사용하기로 결정했습니다(2026-12-31). 조건: https://transitous.org/api/
- 출처는 결과의 `sources`에 표시합니다. 자료는 OpenStreetMap(ODbL)입니다.
