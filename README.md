# TripLOG

TripLOG는 여행 일정, 지출, 정산, 저장 기록, 리포트를 관리하는 한국어 여행 앱입니다. 프런트엔드는 `Travel.html`, `src/entry/`, `src/styles/`, `src/app/`의 브라우저 전역 구조를 사용하며, 협업 버전은 IndexedDB 저장소와 Supabase 명령 API를 사용합니다. npm은 버전이 고정된 공동 메모·일정 드래그 라이브러리, 테스트, 배포 자산 생성에 사용합니다.

자동 저장·공동 편집 구현과 실제 검증 범위, 운영 전환 순서는 [협업 구현 및 배포 기록](docs/collaboration-implementation.md)을 확인하세요. 저장 상태 버튼은 상태·충돌·복구 화면을 엽니다. 변경 전송을 시작하는 수동 동기화 버튼은 없습니다.

앱 갱신도 자동입니다. 새 앱을 백그라운드에서 준비하고 작성 중인 입력과 기기 저장이 끝난 뒤 적용합니다. 사용자가 버전을 고르거나 갱신 버튼을 누를 필요가 없으며, 미전송 변경과 초안은 유지합니다. 빌드 지문은 소스 내용에서 자동 생성됩니다.

## 실행

접속 주소: [TripLOG 내 여행](https://triplog-5qs.pages.dev/Travel?page=start). 이 주소의 도메인을 근거로 배포 도구를 선택하지 않습니다.

앱은 여권 모양의 **내 여행 보관함**에서 시작합니다. 여행 이름·여행지 검색과 예정/진행/지난 여행 필터를 사용하고, 표지를 눌러 해당 여행의 개요를 엽니다. 기존 `page=overview` 홈 북마크도 여행 ID가 없으면 보관함으로 연결됩니다. 선택한 여행의 URL에는 `trip`이 포함되어 새로고침·뒤로가기에서도 선택을 유지합니다. 상단 로고로 보관함에 돌아갈 수 있으며, 여행 메뉴에서 정보 수정과 기존 여행 바꾸기/삭제 흐름을 사용할 수 있습니다. 설치형 앱의 시작 주소도 보관함입니다.

여행 목록의 **삭제**는 보관과 구분합니다. 동행 계정이 남아 있으면 내 참여와 내 목록만 삭제하고 공유 여행은 유지하며, 여행장이 나가면 남은 멤버에게 소유권을 이전합니다. 마지막 멤버가 삭제하면 서버 여행·일정·지출·예약·공유 기록과 첨부파일을 삭제합니다. 초대 대기자와 정산용 이름은 참여 계정 수에 포함하지 않습니다. 내 목록의 마지막 여행도 삭제할 수 있고, 통신 실패 시 같은 요청 ID로 결과를 재확인합니다. 이 기능의 운영 반영에는 `supabase/migrations/20261026065147_trip_removal_lifecycle.sql`, `triplog-sync` Edge Function, 프런트엔드가 함께 필요합니다. Git 프런트엔드 자동 배포만으로 DB·함수 반영이 완료되지는 않습니다. 격리 검증은 `node tests/trip-removal-browser-regression.js`와 동기화·Edge 회귀 테스트에서 실행합니다.

격리된 시각 미리보기는 `node scripts/preview-trip-library.js`, 기능 검증은 `node tests/trip-library-browser-regression.js`로 실행합니다. 목업의 예시 여행은 운영 데이터로 넣지 않습니다.

검색·기간 필터 아래의 **여권 / 목록** 버튼으로 보기 방식을 바꿀 수 있습니다. 목록은 작은 목적지 그림과 여행명·여행지·날짜·상태를 간결하게 표시하고, 여행 열기·제거·새 여행 만들기는 두 보기에서 동일하게 동작합니다. 보기 전환 중에도 검색어와 필터가 유지되며, 마지막 선택은 기기의 `triplog.tripLibraryView.v1` 설정으로 기억합니다. 이 설정은 여행 데이터나 동기화 명령을 변경하지 않습니다. [목업](artifacts/design/20261017-trip-library-views/passport-list-toggle.png), [검증 자료](artifacts/qa/20261017-trip-library-views)를 보관하며, `node tests/trip-library-views-browser-regression.js`로 전환·설정 복원·목록 동작·접근성·반응형을 검증합니다.

일반 앱 진입에는 [선택한 스플래시 목업](artifacts/design/20261017-main-splash/triplog-splash-to-trip-selection-v2-brand.png)을 바탕으로 로고·여권 등장과 내 여행 전환이 이어집니다. Motion 14.3.0을 앱 내부에 고정 버전으로 포함해 외부 CDN 없이 재생하며, 기존 로고와 여권 자산을 재사용합니다. 준비된 화면은 보통 약 3초 안에 열리고, 동작 줄이기 설정에서는 장식 애니메이션과 최소 대기를 생략합니다. 로그인이 필요하면 로그인 화면을 표시하고, 여행 직접 링크·초대·비밀번호 복구·브라우저 뒤로가기는 원래 목적지를 유지합니다. 메뉴 이동으로는 재생하지 않습니다. 로딩이 길면 이동 버튼을 제공하며 최대 8초 후에는 스플래시를 해제합니다. 격리 검증은 `node tests/entry-splash-browser-regression.js`, 대표 근거는 `artifacts/qa/20261017-main-splash/`에 보관합니다.

하단 탐색은 **개요 / 일정 / 여행 / 지출 / 리포트**이며 PC에서는 왼쪽 기둥으로 바뀝니다. 여행은 **오늘 / 지갑 / 도구**, 지출은 **지출 / 정산**, 리포트는 **지출 / 일정 / 돌아보기**를 화면 안 탭으로 전환합니다. 설정은 여행 화면 위의 톱니바퀴에서 엽니다. 주소의 `page`, `travelTab`, `travelTool`, `reportTab`으로 보던 곳을 복원합니다. 지난 여행을 누르면 돌아보기로 열립니다.

## 배포 절차

iPhone·iPad의 홈 화면 아이콘은 기존 승인 이미지를 그대로 사용합니다. iOS 27.2에서 설치 화면의 별도 이미지 요청이 실패하는 경우에 대비해 180px 아이콘은 빌드 시 HTML에 PNG 데이터로 한 번 포함합니다. 작은 외부 파일이 먼저 선택되지 않도록 Apple 아이콘 링크를 하나로 통일하며, 같은 180px 이미지가 iPad의 152·167px 크기도 지원합니다. 기존 PNG 파일은 이전 클라이언트와 기본 경로 탐색을 위해 유지합니다. 루트 주소와 여행 화면은 같은 설치 정보를 제공합니다. `npm run prepare:sync`가 파일과 링크를 생성하고, 아이콘 회귀 검증은 원본 바이트 일치·반복 빌드 안정성·네트워크 차단 상태의 내장 이미지 디코딩을 확인합니다. 실제 iPhone의 홈 화면 추가 결과는 별도 확인이 필요합니다.

2026-09-29 사용자 확인 기준으로 **Git 커밋·푸시 → 연결된 자동 배포**를 사용합니다. 사용자는 Supabase 연동을 사용한다고 확인했습니다. 작업 절차는 [AGENTS.md](AGENTS.md)를 따릅니다.

원격 `main`의 변경을 반영하고 관련 테스트와 `npm run build`를 완료한 뒤 변경을 커밋·푸시합니다. 과거 문서의 Cloudflare Pages·Wrangler 직접 업로드는 이력이며 현재 기본 절차가 아닙니다. Git 푸시 성공과 자동 배포 완료는 별도로 확인·보고합니다.

### 로컬 실행

Windows에서는 [로컬실행.bat](scripts/windows/로컬실행.bat)을 더블클릭하면 로컬 서버를 켜고 일정 화면을 브라우저에서 자동으로 엽니다. 서버 창에서 `Ctrl+C`를 누르거나 창을 닫으면 종료합니다. 이미 로컬 서버가 실행 중이면 브라우저만 엽니다.

```powershell
npm ci
npm run prepare:sync
npm run preview
```

브라우저에서 `http://127.0.0.1:18080/Travel.html`을 엽니다. 특정 화면은 `Travel.html?page=itinerary`, `Travel.html?page=budget`처럼 `page` 쿼리로 열 수 있습니다. 프런트엔드만 실행해도 실제 운영 서버에 연결될 수 있으므로, 자동 테스트는 별도 계정·브라우저·가상 서버 응답을 사용합니다.

## 주요 기능

- **내 여행**: 여권·목록 보기, 검색, 기간 필터, 여행 만들기·수정·삭제를 제공합니다. 국내/해외 모드와 국가·도시·기간을 여행별로 저장합니다.
- **개요**: 여행 머리, 예약 티켓, 대표 일정, 경비 구성, 준비물을 한 화면에 모읍니다. 가운데 추가 버튼은 지출 한 줄 입력(`라멘 3400엔 지민이 냄`), 일정, 예약, 영수증, 준비물로 이어지고, 검색은 일정·예약·지출을 이 여행 또는 모든 여행에서 찾습니다.
- **일정**: 하루 일정에서 장소·시간·이동·메모·티켓·지출을 한 줄기로 봅니다. 장소는 검색하거나 이름과 주소·지도 링크로 직접 입력하고, 가고 싶은 곳은 날짜 없이 모아 둡니다. 도착이 출발보다 이른 시각은 다음 날로 계산합니다.
- **기본 일정 날짜**: 개요와 메뉴의 일정표 보기는 여행지 시간대를 기준으로 여행 전에는 첫날, 여행 중에는 오늘, 여행 후에는 마지막 날을 보여줍니다. 오늘 일정이 비어 있어도 다른 날로 대체하지 않습니다. 화면 안에서 고른 날짜와 특정 날짜·전체 일정 링크는 해당 선택을 유지합니다.
- **일정 세부 분류**: 명소·맛집·숙소·쇼핑·이동·기타 아래에서 PDF와 같은 74개 유형을 선택할 수 있습니다. 선택한 카페·박물관·해변 등의 라벨과 아이콘을 일정표·개요·PDF에 반영하고, PDF 그림도 직접 고른 유형을 우선 사용합니다. 세부 분류의 기본값은 `자동`이며 기존 일정의 테마와 자동 그림 판별을 유지합니다. 테마를 바꾸면 세부 분류를 초기화하고, 저장·복사·초안 복원과 CLI에서도 선택값을 보존합니다.
- **일정 복사**: 일정 이름 옆 복사 아이콘을 누르면 장소·날짜·시간·메모·티켓을 독립적인 새 일정으로 즉시 저장합니다. 편집창은 열리지 않으며, 수동 정렬한 날에는 원본 바로 다음에 놓습니다. 저장 중 이중 클릭은 하나만 처리하고, 이전 장소에서 오는 이동 정보와 연결 지출은 복제하지 않습니다.
- **일정 요약**: 일정 화면의 `요약`에서 `시간표 / 동선 / 말판`을 고릅니다. 시간표는 날짜마다 한 칸에 일정·교통·예약·숙박·날씨·일출과 일몰을 시각대로 놓고, 시각이 없는 일정은 위쪽에 따로 모읍니다. 일정은 끌거나 버튼·키보드로 옮기고 두 날짜를 통째로 바꿀 수 있습니다. 연결된 예약과 교통비 날짜가 함께 바뀌며 바로 취소할 수 있습니다. 숙소와 이미 산 항공편은 예약에서만 바꿉니다. 동선은 장소 위치를 지도에 잇고, 지도를 받지 못하면 선과 이름만 보여 줍니다. 저장·공유에서 일정표(PDF·인쇄), 잠금화면, 포스터 그림을 만듭니다. 코드는 `src/app/features/glance/`, 격리 미리보기는 `node scripts/preview-itinerary-summary.js`, 검증은 `node tests/glance-regression.js`와 `node tests/itinerary-summary-browser-regression.js`입니다.
- **일정 사이 지도와 길찾기**: 국내는 앱 안의 OpenStreetMap 지도에 출발지·도착지 핀을 표시하고 확대·축소·이동할 수 있습니다. 별도 가입·결제 등록·API 키가 필요하지 않습니다. 상세 자동차·대중교통·도보 길찾기는 네이버지도로 연결합니다. 이름만 저장된 장소도 여행 지역과 함께 자동 조회합니다. 기록된 이동 수단이 없으면 국내는 자동차를 기본으로 사용합니다. 조회 결과는 원본 일정·시간·좌표 선택을 덮어쓰지 않으며, 통신 실패는 다시 시도할 수 있습니다. 해외는 기존 Google 미리보기를 유지하고, 모바일 외부 지도에서 돌아오면 작성 중인 기록을 복원합니다.
- **지도와 동선**: 국내는 일정 장소와 전체 동선을 앱 안 지도에서 확인하고, 번호 핀 아래에 구간별 네이버 링크를 표시합니다. 지도에는 확인된 장소 위치를 표시하며 실제 이동 경로는 네이버에서 확인합니다. Leaflet 1.9.4는 앱에 포함하고, 지도 타일은 현재 보이는 영역만 요청하며 OpenStreetMap 출처와 정상 HTTP 캐시를 유지합니다. 지도 오프라인 다운로드나 영역 사전 수집은 하지 않습니다. 해외는 Google 미리보기와 전체 경로를 사용합니다.
- **모바일 지도 열기**: 지도 아래 버튼은 선택된 지도 서비스로 직접 연결합니다. 돌아오면 세션에 임시 보관한 일정 입력값을 복원하고, 저장하거나 닫으면 임시 입력값을 삭제합니다.
- **오늘**: 다음 장소, 출발 시각, 완료·건너뛰기, 오늘 쓴 금액을 확인합니다. 방문 완료는 공유하고 건너뛰기와 진행 위치는 이 기기에만 보관합니다.
- **지갑**: 항공·교통·숙소·입장권을 티켓 모양으로 모읍니다. 왕복편, 사람별 좌석과 QR·바코드, 예약 메일 붙여넣기 정리, 티켓을 크게 보기, 예약번호 복사, 일정·지출 연결을 지원합니다. 예약 금액만 입력하면 지출은 만들지 않습니다.
- **숙소 일정 자동 추가**: 숙소 예약을 저장하면 여행 기간 안에서 체크인일부터 체크아웃 전날까지 하루에 하나씩 숙소 일정을 만듭니다. 사전구매와 직접 등록한 예약 모두 적용되며, 재저장 시 기존 일정을 재사용합니다. 기간을 줄이면 제외된 자동 일정을 정리하고, 날짜별로 수정한 도착 시각·메모는 유지합니다. 예전 예약의 빠진 숙박일도 일정 화면을 열면 자동으로 보충·저장합니다. 같은 호텔의 수동 일정은 그대로 재사용하며, 보기 전용 여행에는 자동으로 쓰지 않습니다.
- **도구**: 준비물(담당자·살 것), 알람, 시차, 환율, 팁, 일출·일몰, 크기·무게·거리·온도 변환, 국가별 전압·교통 방향, 동전, 교통카드 잔액, 맡긴 짐, 보관함, 사진, Wi-Fi QR, 캘린더 파일을 제공합니다. 코드는 `tools-*.js`이며 외부 API를 호출하지 않습니다. 알림은 앱이 열려 있을 때만 울리고, 닫혀 있을 때는 캘린더 파일을 사용합니다. 보관함·사진·동전·치수는 이 기기에만 보관하고, Wi-Fi 정보는 저장하지 않습니다.
- **지출**: 금액부터 입력하고 분류·결제자·나누기·날짜를 고릅니다. 날짜별 장부와 예산(전체·하루·분류별)을 보며 검색·필터·정렬을 지원합니다. 사전구매·날짜 미정·기간 밖 기록도 합계에 포함하고 환불은 차감합니다.
- **국내/해외 통화**: 해외 모드에서 통화, 환율, 외화 금액을 원화 지출로 환산합니다.
- **항목별 분담 설정**: 지출 입력·수정 화면의 `나누기`에서 균등·금액·비율을 고릅니다. 합계가 결제 금액이나 100%와 다르면 저장되지 않습니다. 외화는 원화 환산액을 기준으로 나누고 원 단위 나머지를 배분해 총액을 보존합니다. 영수증은 품목마다 먹은 사람을 골라 나눌 수 있습니다. 동행이나 원본 지출이 다른 곳에서 바뀌면 덮어쓰지 않고 다시 열도록 안내합니다.
- **지출 순서 변경**: 기본순에서 각 항목의 점 여섯 개 손잡이를 잡아 위아래로 이동합니다. 일정과 같은 `dnd-kit`·공통 목록 컴포넌트·44px 손잡이를 사용하며, 손잡이에 포커스를 두고 `Alt+↑/↓`로도 바꿀 수 있습니다. 변경한 순서는 자동 저장되며 새로고침 후 유지됩니다. 금액순·최신순을 선택해도 수동 순서는 보존됩니다. 검색·필터 상태에서는 보이는 항목을 기준으로 이동하며 새 지출은 수동 목록 뒤에 표시합니다.
- 영수증 OCR은 기기 안의 Tesseract.js로 실행합니다. 넓게 떨어진 글자를 읽는 모드를 사용하며, 모호한 금액은 직접 확인합니다. 날짜·통화·금액을 확인한 뒤 지출 입력창에 반영하고 저장합니다.
- **정산**: 멤버별 낸 돈과 쓴 돈, 최소 횟수의 송금 안내, 계좌 글, 보냄 표시, 서버 정산 확정을 제공합니다. 정산에만 쓰는 이름은 계정과 별도로 보관합니다. 보기 전용 멤버도 분담은 수정할 수 있으며, 서버에는 `20261103090000_member_expense_splits.sql`이 필요합니다.
- **리포트**: 분류·날짜·결제자별 지출, 계획 기준 체류·이동 시간과 순위, 여행을 마친 뒤의 돌아보기(지도·숫자·많이 간 곳·정산 그림)를 보여 줍니다.
- **PDF 저장**: 일정·지출·전체를 A4로 미리 보고 브라우저 인쇄 창의 `PDF로 저장`으로 저장합니다. 용지 방향과 넣을 내용(주소·메모·이동·예약번호 등)을 고르며, 지출은 첫 장 요약 뒤에 모든 내역을 담습니다. 표가 길면 제목을 반복해 다음 장으로 이어집니다. 옵션은 원본 여행을 바꾸지 않습니다. 검증은 `npm run test:print`입니다.
- **설정과 공동 작업**: 프로필과 여행별 내 색, 멤버 권한과 초대, 환율, 야간 모드, 바로가기·알림, 저장 기록과 복원, 서버 연결을 관리합니다. 저장 상태에서 공동 메모·댓글·담당자·변경 기록·보관함을 열고, 충돌은 항목별로 내 것과 상대 것을 골라 합칩니다.
- **저장과 백업**: 이 기기에 먼저 저장하고 연결되면 전송합니다. 저장 기록은 별도 여행으로 복원해 지금 여행을 덮어쓰지 않으며, JSON으로 내보내고 가져올 수 있습니다.

## 화면 구성과 자산

화면은 폭 320px부터 1440px까지 같은 부품으로 그립니다. 공통 부품은 `src/app/ui/`의 `sketch.js`(카드·버튼·창), `wheel.js`(시간), `pick.js`(시간·날짜·목록 고르기), `objects.js`·`start-art.js`(작은 그림), `toast.js`(알림)이고 색과 간격은 `src/styles/sketch.css`에 있습니다. 창은 `ui.sketch.screen`이 만들며 휴대폰에서는 아래에서 올라오거나 전체 화면으로, PC에서는 가운데나 옆에 뜹니다. 화면 문구는 짧은 개조식으로 씁니다.

- 이동과 화면 연결: `src/app/features/redesign/design-workspace.js`
- 일정: `features/itinerary/`(`day-view`, `editor`, `transit-editor`, `ideas`), 요약은 `features/glance/`
- 여행: `features/travel-companion/`(`today`, `wallet`, `reservation-form`, `tools-*`)
- 지출·정산: `features/expenses/`(`entry-form`, `ledger`, `budget`, `split`, `receipt-screen`), `features/settlement/board.js`
- 리포트·PDF: `features/reports/`
- 설정·로그인·저장 상태: `features/settings/`, `features/collaboration/sign-in.js`, `features/overview/arrival.js`

일정 내보내기에는 국가 목록에 의존하지 않는 **장소·활동 유형 삽화 74종**을 사용합니다. 한국어·영어·일본어·중국어 등 다국어 장소명, 일정 분류, 명시된 교통 예약 종류와 가져온 장소 유형을 참고합니다. 불명확한 장소는 일정 분류별 공통 그림을 표시하므로 어느 국가의 여행도 빠지지 않습니다. 그림은 유형을 표현하며 실제 건물의 외관을 재현한다고 가정하지 않습니다. 저장된 이동 구간은 도착 장소의 종류를 결정하지 않습니다. 이미지 파일을 앱에 포함해 실행 중 AI 호출이나 별도 비용 없이 사용하며, 이미지 로딩 실패 시 분류별 그림과 공통 여행 그림으로 순차 대체합니다. [제작 원본·검증 기록](artifacts/design/itinerary-art-world-20261012/README.md)과 `src/app/data/itinerary-art.js`, `src/app/shared/itinerary-art.js`에서 목록과 규칙을 확인할 수 있습니다.

여행 헤더는 **모바일·PC 모두 왼쪽 정보 / 오른쪽 삽화**를 유지합니다. 해외 600곳과 국내 120곳의 전용 그림, 공통 풍경 10종은 승인된 순천 그림의 손그림 스타일을 기준으로 제작하고, 가로·세로 구도를 각각 준비해 화면에 맞춰 선택합니다. 활성 이미지 파일은 총 1,460개입니다. 국내 목록은 2026년 공식 명부의 시 단위 85곳과 종전 광주 도시권, 기존 군·섬·제주도 권역을 포함하며, 기존 그림 15쌍에 80쌍을 추가했습니다. 2026년 12월에는 예약이 늘어난 군 25곳과 해외 60곳을 더했습니다. 그림 영역은 카드 아래까지 연결되며, 제목·날짜·인원과 겹치지 않습니다. 좁은 화면의 날짜는 별도 줄로 배치하고, 제목은 모바일 20–24px·PC 24–40px를 유지합니다. [모바일 개선 목업](artifacts/design/20261004/triplog-trip-header-mobile-postcard-20261004.png), [화면 크기별 비교·검증](artifacts/design/trip-header-mobile-20261004/design-qa.md), [도시·공통 풍경 재제작 기록](artifacts/design/trip-scenes-redraw-20261004/design-qa.md), [해외 300곳 제작·검증 기록](artifacts/design/trip-scenes-world-300-20261004/README.md), [국내 전수 보강 기록](artifacts/design/20261017-domestic-city-expansion/README.md), [해외 540곳 확장·국가별 보완 기록](artifacts/design/20261017-world-city-expansion-500/README.md)에 구현 근거를 기록했습니다.

여행 개요 상단은 선택한 [포스트카드 목업](artifacts/design/20261004/triplog-trip-header-postcard-20261004.png)을 기준으로 여행명·D-day·날짜·인원과 목적지 일러스트를 함께 표시합니다. 국내 120곳·해외 600곳의 국가/도시/별칭을 구분하며, 모든 등록 목적지는 각각의 PC·모바일 전용 그림을 사용합니다. [국가별 540곳 목록](artifacts/design/20261017-world-city-expansion-500/catalog-index.md)은 방문객 순위가 아닌 관광 목적지 편집 목록이며 도시·소도시·섬·지역을 구분합니다. 기존 300곳에 주요 관광도시 200곳을 추가한 다음 국가·지역별 누락 40곳을 보완했습니다. 한국을 제외한 UN 회원국·옵서버 194개국과 별도 선택 지역을 합친 242개 해외 코드에 최소 한 도시·정착지를 연결하며, 기존 섬 그림과 도시 그림을 별도로 유지합니다. 삿포로의 눈축제와 오사카 도톤보리의 글리코 간판 풍경은 유지합니다. 저장된 목적지만 사용하고 여행 제목으로 도시를 추측하지 않습니다. 국내에서는 도·시 전체 이름, 특례시 및 영문 별칭을 인식하며, 경기 광주·종전 광주 도시권·전남광주통합특별시와 제주도·제주시·서귀포시를 각각 구분합니다. `광주`처럼 동명이거나 여러 곳을 함께 입력하면 공통 그림을 표시합니다. 호놀룰루·오아후·하와이는 서로 구분하고, 워싱턴은 D.C.가 명시된 이름에만 전용 그림을 연결합니다. 긴 여행명은 두 줄로 줄이고 전체 이름은 접근성 이름·도움말과 기존 여행 선택 창에서 확인할 수 있습니다.

도시 그림은 현재 화면에 필요한 가로 또는 세로 한 장만 내려받아 최대 48개 이미지 파일을 별도 캐시에 보관합니다. 공통 테마의 가로·세로 20장은 앱에 포함되어, 오프라인에서 아직 받지 않은 도시 그림도 대체 표시됩니다. 여행 데이터나 인증 응답을 그림 캐시에 넣지 않습니다. 도시·별칭·테마의 기준은 `src/app/data/destination-scenes.js`, 선택 규칙은 `src/app/shared/destination-scenes.js`입니다. 격리 미리보기는 `node scripts/preview-trip-header.js`, 검증은 `node tests/destination-scenes-regression.js`, `node tests/trip-header-browser-regression.js`, `node tests/trip-scene-art-browser-regression.js`, `npm run prepare:sync && node tests/trip-scene-cache-browser-regression.js`입니다.

## 파일 구조

```text
TripLOG/
├─ index.html                 # Travel.html로 이동
├─ Travel.html                # 페이지 마운트, 재사용할 폼, 모달, 지도 연결
├─ sw.js                      # 생성된 루트 범위 서비스 워커
├─ _headers, _redirects       # 정적 호스트 설정
├─ src/app/
│  ├─ core/                   # 네임스페이스, 설정, DOM 캐시, runtime 전역
│  ├─ data/                   # 국가·목적지·카테고리 정보와 화면별 표현
│  ├─ bootstrap/              # 초기화, 이벤트 연결, 앱 시작
│  ├─ persistence/            # localStorage/IndexedDB 상태와 스냅샷 저장
│  ├─ sync/                   # 기기 간 동기화, 충돌·초안·복구
│  ├─ domain/                 # 웹과 CLI가 공유하는 데이터 명령
│  ├─ navigation/             # 페이지 라우팅, 여행 날짜 계산
│  ├─ ui/                     # 공통 화면 부품·창·고르기·그림·경비 요약·날짜/시간/셀렉트
│  ├─ shared/                 # 공통 경비 집계, 날짜, 포맷, 데이터 생성
│  ├─ services/maps/          # 지도 쿼리, 지오코딩, 좌표·거리 계산
│  └─ features/               # 개요·지출·정산·리포트·준비물별 화면과 동작
├─ src/entry/                # 앱 로더·접속 복구·설치 매니페스트
├─ src/styles/               # 기본 및 기능별 스타일
├─ icons/                    # 설치 아이콘·파비콘
├─ bin/triplog.js             # CLI 진입점
├─ cli/                      # 명령 디스패치, 저장 어댑터, 개발 명령, TUI
├─ supabase/                 # DB 마이그레이션과 Edge Function
├─ tests/                    # 회귀 테스트와 실행 목록
│  ├─ browser-suites.js       # 브라우저 회귀 테스트 등록
│  ├─ fixtures/              # 합성 여행·UI 시나리오
│  └─ helpers/               # 격리 서버·브라우저·테스트 인증 준비
├─ scripts/                  # 빌드·미리보기·자산 제작·저장소 검사
├─ scripts/windows/          # Windows 더블클릭 실행 파일
├─ scripts/helpers/          # 공통 산출물·아이콘·브라우저 실행 도구
├─ scripts/app-assets.js      # 빌드·오프라인 캐시가 공유하는 자산 목록
├─ scripts/helpers/artifact-output.js # 테스트 산출물 공통 경로
└─ artifacts/                # 목업·원본·검증·임시 파일의 공통 보관 위치
   ├─ design/                # 필요한 원본·프롬프트·제작 기록
   ├─ qa/                    # 완료된 검증 요약과 대표 화면
   └─ tmp/                   # Git에서 제외하는 작업·테스트 임시 출력
```

## 상태와 저장소

TripLOG의 런타임 상태는 전역 `state` 객체입니다. `await saveAndRender()` 또는 `await saveStateSilently()`의 `true`는 기기 저장 완료를 의미합니다. 서버 확인은 별도 저장 상태로 표시합니다. 폼을 닫거나 완료를 알리기 전에 기기 저장 결과를 확인해야 합니다.

- IndexedDB `triplog-collaboration-v2`: 여행 확정본·기기 변경·전송 큐·충돌·복구 사본·입력 초안·첨부 캐시
- `domesticTravelExpensePlanner.trips.v2`: 기존 여행 이관 원본. 협업 버전의 실시간 상태를 기록하는 저장소가 아닙니다.
- sessionStorage `domesticTravelExpensePlanner.activeTripId.v2`: 탭별 현재 여행 ID
- `domesticTravelExpensePlanner.theme.v3`: 선택한 테마
- `domesticTravelExpensePlanner.googleGeocodingApiKey.v1`: 선택적으로 저장한 Google 지오코딩 API 키
- `domesticTravelExpensePlanner.v1`: 기존 단일 여행 이관 원본
- `domesticTravelExpensePlanner.history.v1`: 저장 스냅샷의 localStorage 미러
- IndexedDB `triplog-local-archive` / `travelSnapshots`: 저장 스냅샷의 주 저장소

변경은 기기에 먼저 기록하고 연결이 가능하면 자동 전송합니다. 서버 확인을 받지 못한 변경은 큐에 보존합니다. 새 JSON 백업은 여행·공동 메모·댓글·충돌·전송 대기 명령을 포함합니다. 접근할 수 있는 첨부는 파일 내용으로 포함하며, 불러오지 못한 첨부가 있으면 불완전 백업임을 표시합니다. 복원한 공동 작업 사본은 검토 후 새 공유 여행으로 저장할 수 있습니다.

여행별 `travelCompanion`에는 완료·잠금 일정 ID, 직접 등록한 예약, 시간대를 저장합니다. 정산의 `settlement.customShares`에는 계좌 글·송금 표시(`transfer`, `account`), 예산과 알림(`budget`, `alert`), 함께 쓰는 도구 값(`tool`)도 들어 있어 동행에게 공유됩니다. 기존 백업에 이 필드가 없어도 빈 기본값으로 복원합니다. 일정 공유를 끄면 예약 지갑과 진행 상태도 서버 공유 스냅샷에서 제외하며, 시간 조정 되돌리기 기록은 공유하지 않습니다.

로그인 세션은 Supabase SDK의 저장·자동 갱신을 사용합니다. 현재 고정된 auth-js 2.107.0은 갱신 요청의 HTTP 429 및 일부 5xx를 세션 삭제로 처리하므로, `trip-collaboration.js`의 전용 fetch가 **토큰 갱신 요청에 한해** 재시도 가능한 오류로 전달합니다. `Retry-After` 동안 실제 재요청을 제한하고, 별도 토큰 사본이나 수동 저장소 삭제를 사용하지 않습니다. 인증 이벤트 밖에서 여행 동기화를 수행하며, 동일한 세션 확인 요청을 합치고 이전 클라이언트·로그인의 늦은 결과를 무시합니다. 서버가 실제로 인증을 취소하면 재로그인을 요구하고, 기존 계정의 여행·전송 대기 기록·초안은 보관합니다. SDK 버전 변경 시 이 호환 처리와 인증 회귀 테스트를 함께 검토해야 합니다.

## 개발 규칙

- 작업 위치·의존성 경계·검증 명령은 [개발 구조 안내](docs/development.md), 인증·배포 파일·보안 검사 기준은 [보안 관리](docs/security.md)를 참고합니다. 회귀 테스트는 `tests/`, 실행 도구는 `scripts/`, 테스트 데이터는 `tests/fixtures/`에 추가합니다.
- 생성 산출물은 [artifacts 보관 기준](artifacts/README.md)에 따라 한 곳에서 관리합니다. 루트·`docs/`에 새 목업이나 임시 파일을 만들지 않습니다. `npm run artifacts:check`로 배치를 확인하며, 같은 검사를 소스 회귀 테스트에서도 실행합니다.
- UI는 브라우저 전역 구조를 유지합니다. Yjs 번들과 서버용 공통 모델, 오프라인 앱 자산은 `npm run prepare:sync`로 생성합니다.
- `src/entry/app.js`의 `scriptFiles` 순서가 의존성 순서입니다. 새 모듈은 필요한 전역 함수보다 뒤에, 호출 지점보다 앞에 넣습니다. 브라우저에는 기존 `/app.js` 주소로 제공됩니다.
- 화면은 해당 기능의 `*-workspace.js`가 소유합니다. 중앙 렌더러는 공통 상태와 현재 페이지를 갱신하고, 정산·준비물 편집은 열린 대화상자를 갱신합니다. 기존 페이지 전체를 숨겨 두고 새 페이지를 덧붙이지 않습니다. `Travel.html`의 `triplogFormSources`는 시작 시 실제 폼을 한 번 옮기는 임시 마운트이며 초기화 후 제거됩니다.
- 경비 계산은 `shared/travel-costs.js`를 사용합니다. 누적 금액과 날짜별 합계는 환불을 차감하고, 항목별 구성은 환불 전 지출과 그 합계를 사용합니다. 환불이 있으면 화면에 구성 기준을 표시합니다. 화면 리포트는 결제일, PDF의 일별 내역은 저장된 여행 일자를 기준으로 묶습니다.
- 카테고리 이름·기본 아이콘·화면별 색상은 `data/expense-categories.js`, 다이얼로그 열기·닫기·포커스 복원은 `ui/dialog.js`, 경비 요약 표시는 `ui/cost-summary.js`에서 관리합니다. 화면별 표현 차이는 명시된 옵션으로 유지합니다.
- 삭제·초기화 확인창은 `ui/confirmation.js`를 사용합니다. `ask({ kind, subject, message })`로 대상과 필요한 영향만 전달하며, 입력 폼의 전체 화면 레이아웃을 재사용하지 않습니다. [18가지 삭제·제거 경로](artifacts/design/20261017-delete-dialogs/README.md)에 [앱 색상과 맞춘 목업](artifacts/design/20261017-confirmation-polish/README.md)을 적용했습니다. 48px 버튼, 동작 아이콘, 취소 기본 포커스와 긴 파일명 반응형을 제공하며, `node tests/delete-dialogs-browser-regression.js`로 크기·문구·취소·저장 결과를 검증합니다.
- 목적지 그림은 `scripts/app-assets.js`가 현재 카탈로그의 파일만 배포 목록에 포함합니다. 도시 그림은 필요할 때 받고 공통 테마만 앱 캐시에 포함합니다. 과거 원본과 목업은 현재 실행 자산으로 추가하지 않습니다.
- 모듈은 `window.TripLog.register("영역.이름", { ... })`로 등록합니다. DevTools에서 `window.TripLog.registry`와 `document.documentElement.dataset.triplogLastModule`로 로드 상태를 확인할 수 있습니다.
- DOM 요소를 추가하면 `Travel.html`의 ID, `src/app/core/runtime.js`의 `els`, 이벤트 연결 위치, 렌더 함수 위치를 함께 맞춥니다.
- 상태 스키마를 바꾸면 `getFallbackState()`, 기존 저장값 정규화/마이그레이션, 샘플 데이터, 저장/복원, 관련 렌더링을 같이 확인합니다.
- 지도 서비스는 `shared/map-links.js`에서 여행 유형으로 선택합니다. 해외는 Google 프레임, 국내는 `services/maps/domestic-map.js`의 OpenStreetMap 지도와 네이버 길찾기 링크를 사용합니다. 주소 후보 조회는 별도로 진행하며 기존 좌표 출처 검증을 유지합니다. 국내 지도 표시에 네이버 클라우드 키나 유료 API는 사용하지 않습니다.
- 빌드 지문과 캐시는 `npm run build`가 생성합니다. 수동 버전 값을 추가하지 않고 생성된 `Travel.html`·`sw.js`와 실제 배포 빌드가 일치하는지 확인합니다.

## 터미널 메뉴와 CLI

터미널 화면은 [TripLOG.cmd](scripts/windows/TripLOG.cmd)를 더블클릭하거나 `npm run terminal`로 실행합니다. Windows Terminal·PowerShell에서 방향키로 여행을 고르고 일정·지출·예약 등을 입력할 수 있습니다. 첫 화면에서 로그인, JSON 파일 열기, 새 파일 만들기, 예시 체험을 선택합니다.

```powershell
npm run terminal
npm run terminal:demo
```

`terminal:demo`는 `artifacts/tmp/`의 별도 예시 파일만 사용합니다. 120열 × 38행에서 전체 화면이 가장 잘 보이며 80열 × 24행과 60열 × 20행에서도 축약해 표시합니다. `Tab`은 패널 전환, `Enter`는 선택, `Esc`는 뒤로, `Q`는 종료입니다. 입력 폼은 `Ctrl+S` 또는 `F10`으로 변경 내용을 확인한 뒤 저장합니다. [이미지 생성 목업](artifacts/design/20261018-terminal/triplog-terminal-concept.png), [구현 화면·검증 기록](artifacts/qa/20261018-terminal/README.md), [터미널 상세 사용법](docs/cli.md#대화형-터미널)을 확인하세요.

Node.js 24 이상에서 `npm run cli -- --help`로 앱 데이터와 개발 명령을 확인할 수 있습니다. `npm link`를 실행하면 `triplog` 명령으로도 사용할 수 있습니다. 연결·로그인·명령별 예제와 데이터 범위는 [CLI 사용법](docs/cli.md)에 정리했습니다.

```powershell
npm run cli -- dev doctor
npm run cli -- auth login
npm run cli -- trip list
npm run cli -- itinerary list --trip TRIP_ID
npm run cli -- expense summary --trip TRIP_ID
npm run cli -- dev test --suite cli
```

여행·일정·지출·예약·준비물·동행인·정산·공동 메모·댓글·첨부파일·백업·이력을 관리합니다. `--source cloud`는 기존 사용자 인증과 명령 API를 사용하고, `--store backup.json`은 파일 모드입니다. 파일 변경은 `--out` 또는 `--in-place`를 지정합니다. 변경 명령의 `--dry-run`, 자동화용 `--json`, 응답 유실 후 `operation retry`를 제공합니다. 서버 모드는 브라우저의 미전송 변경이나 비공개 데이터를 읽지 않습니다.

`dev serve/test/build/doctor/artifacts`는 기존 프로젝트 작업에 연결합니다. `dev deploy plan/run/status`는 명시한 파일을 검증·커밋·푸시하고 운영 빌드 일치를 별도로 확인합니다. 관련 없는 변경과 기존 미푸시 커밋이 있으면 배포를 중단합니다. Supabase DB·Edge Function 자체 배포는 포함하지 않습니다.

`node bin/triplog.js dev test --help`에 현재 스위트가 표시됩니다. `--suite <이름>`은 `package.json`의 `test:<이름>`을 실행하고, `all`은 `npm test`를 실행합니다.

CLI 회귀 검증은 `npm run test:cli`, 터미널 동작 검증은 `npm run test:terminal`이며 모두 `npm test`에 포함됩니다. 실제 SQL 함수와 격리 HTTP 서버로 변경·충돌·재시도·권한·백업 왕복을 확인합니다. `npm run test:terminal:visual`은 실제 ANSI 출력을 xterm에서 렌더링해 화면을 검증합니다. `node tests/cli-browser-regression.js`는 CLI↔웹앱 편집과 PDF/HTML 내보내기를 검증하며 전체 브라우저 실행 목록에도 등록되어 있습니다.

## 검증

`npm test`는 PostgreSQL(PGlite)·IndexedDB·독립 기기 동기화 및 기존 기능 회귀 테스트를 실행합니다. `npm run test:browser`는 별도 로컬 서버와 격리된 브라우저 두 개로 화면·오프라인 앱·초안을 확인합니다. Windows에서는 설치된 Edge, 다른 OS에서는 `npx playwright install chromium`으로 설치한 Chromium을 사용합니다.

`npm run test:source`는 앱 모듈 로드 대상, JavaScript·CSS 문법, 브라우저 테스트 등록 누락과 현재 그림의 배포 포함 여부를 검사하며 `npm test`에도 포함됩니다. 새 브라우저 테스트는 `tests/browser-suites.js`에 등록하고 `tests/helpers/browser-fixture.js`의 브라우저 실행·서버·테스트 토큰·요청 차단 도우미를 사용합니다. 일반 테스트는 실행기의 로컬 서버를 재사용하며, 별도 응답이 필요한 인증·동기화 시나리오는 자체 목 서버를 유지합니다. 환불 리포트 검증은 `node tests/report-refund-browser-regression.js`, 수동 환율 검증은 `node tests/manual-exchange-rate-browser-regression.js`이며 둘 다 전체 브라우저 실행 목록에 포함됩니다.

로그인만 검증하려면 `node tests/auth-session-browser-regression.js`를 실행합니다. 배포용 Supabase SDK와 가상 인증 서버로 429/5xx/통신 실패, 동시 확인, 오래된 응답, 실제 만료 후 초안 보존, 이메일 복구 링크, 연결 초기화와 여러 탭의 로그아웃을 검사합니다. 실제 계정과 서버 데이터는 사용하지 않습니다.

Edge Function 경계 검증: Deno가 설치된 환경에서 `npm run test:edge`를 실행합니다. CI는 Deno 2.9.6을 사용합니다. 이 실행기는 서버 코드에 명시된 고정 버전 의존성만 해석하고 프런트엔드의 `package.json`·`node_modules`와 분리합니다. Deno의 기본 신규 의존성 대기 정책은 유지합니다. 별도 실행 파일은 `DENO_BINARY`로 지정할 수 있습니다. 배포 파일 생성: `npm run build`.

1. 콘솔 오류 없이 앱이 열리는지 확인합니다.
2. 변경한 페이지와 연동 페이지를 함께 확인합니다. 예를 들어 일정 변경은 지도, 지출 연동, 리포트, 저장 복원을 같이 봅니다.
3. 새로고침 후 여행, 지출, 일정, 정산 설정이 유지되는지 확인합니다.
4. 모바일 폭과 데스크톱 폭에서 탭, 폼, 표, 지도, 모달이 겹치지 않는지 확인합니다.

저장 상태는 상단 버튼에서 확인하고, 지원용 진단 파일을 내려받을 수 있습니다. 개발 중 읽기 전용 확인 예시는 다음과 같습니다. 저장소를 지워 문제를 해결하려 하지 말고 먼저 JSON 백업을 생성하세요.

```javascript
TripLog.sync.controller.status()
TripLog.sync.controller.engine.status()
await TripLogSyncRepository.read(TripLog.persistence.stateStorage.getActiveTripId())
```

## 영수증으로 지출 입력

지출 기록의 **영수증으로 입력**에서 촬영하거나 사진을 선택합니다. 한국어+영어, 일본어+영어, 영어 인식을 지원하며, 회전·영역 자르기 후 상호, 결제일, 최종 금액, 통화, 항목, 결제 방식을 검토할 수 있습니다. 인식이 어려우면 사진에서 복사한 글자를 붙여넣을 수도 있습니다.

**지출 폼에 채우기**는 입력값만 반영합니다. 기존 지출 폼에서 **추가/저장**을 눌러야 지출로 저장됩니다. 여행 기간 밖의 결제일은 기록할 여행 일자 또는 사전구매를 직접 선택합니다. 외화는 해외 모드에서 기존 환율로 환산하며, 환불/취소·모호한 총액/통화는 직접 확인합니다.

- OCR은 Tesseract.js 6.0.1 / Tesseract.js-core 6.1.2의 LSTM 엔진과 tessdata_fast 4.1.0으로 브라우저에서 실행합니다. 유료 API나 OCR 서버가 필요하지 않습니다.
- 실행 파일과 한국어·영어·일본어 모델은 `vendor/receipt-ocr/`에서 필요할 때만 로드합니다. 언어 모델은 브라우저에 캐시하고, 인식 창을 닫으면 엔진 메모리를 해제합니다.
- HEIC는 브라우저에서 먼저 열고, 필요할 때만 heic2any 0.0.4로 기기 내 변환합니다. 변환 실패 시 JPG/PNG 안내를 표시합니다.
- 사진과 원문 전체는 저장/업로드하지 않습니다. 저장한 지출에는 중복 확인용 파일 해시와 확인한 결제일만 `receipt` 메타데이터로 추가됩니다. 기존 지출 수정·JSON 내보내기·여행 동기화 시 함께 유지됩니다.
- iPhone 14 Pro의 393×852 화면을 기준으로 구성했습니다. 데스크톱 브라우저의 모바일 크기 검증과 실제 iOS Safari의 성능 검증은 구분해야 합니다.

추출 로직 회귀 검증: `node tests/receipt-parser-regression.js`. 배포 파일 생성: `npm run build`.

## Codex Skill

이 프로젝트는 개인 Codex skill `triplog`를 사용합니다. Windows 기준 `%USERPROFILE%\.codex\skills\triplog\SKILL.md`에 프로젝트 구조, 작업 규칙, 디버깅 절차가 들어 있으며, Codex 작업에서 `$triplog`로 불러올 수 있습니다.
