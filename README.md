# 걷고 뭐 먹지?

서울에서 만날 동네와 걷는 시간을 고르면 만나는 곳 → 산책 동선 → 산책 끝나고 먹을 곳(잇플)까지 한 화면에서 정하는 모바일 웹앱. BC카드 잇플(eat.pl) 공모전 출품용.

## 구조

| 경로 | 역할 |
|---|---|
| `data/courses.json` | 코스 데이터 (이 파일 하나만 고치면 됨). 검수 상태·잇플 검색어·검증된 잇플 링크 포함 |
| `src/app.js`, `src/styles.css` | 화면 (홈 `/`, 코스 `/course/[slug]`, 없는 주소, 개발 미리보기 `/dev`) |
| `build.mjs` | `dist/site`(정식 배포용, 코스별 링크 미리보기 메타) + `dist/artifact`(Claude 아티팩트용 단일 파일) 생성 |
| `server/server.mjs` | 의존성 없는 Node 서버: 정적 파일, `/api/eatpl/*`, `/api/events` |
| `server/eatpl.mjs` | 잇플 스킬 호출·응답 변환 전용 모듈 |
| `tests/e2e.py` | 수락 테스트 (Playwright + Chrome, 가짜 프록시 포함) |

## 실행

```bash
node build.mjs --share-base=https://배포도메인     # og:url·공유 링크 기준 주소
PORT=8080 node server/server.mjs                    # 기본: 잇플 임시 링크 모드
python3 tests/e2e.py                                # 수락 테스트
```

Node 18 이상. 빌드에만 `leaflet` npm 패키지가 필요하고(`npm install`), 서버 실행에는 의존성 없음. `dist/`에는 Leaflet이 이미 들어 있다. 정적 호스팅만 쓰면 잇플은 임시 링크 모드로만 동작하고 이벤트 수집은 안 됨(`/api/*` 필요).

## 잇플 정식 연동 켜기

연동 허용 범위·권한이 확인된 뒤에만 서버 환경 변수로 켠다. 값은 저장소·클라이언트에 두지 않는다.

```
EATPL_ENABLED=true
KSKILL_PROXY_BASE_URL=<운영팀이 승인한 스킬 프록시 주소>
EATPL_TIMEOUT_MS=8000      # 선택
EATPL_CACHE_SEC=300        # 선택, 같은 검색어 짧은 캐시
```

- 스킬 문서상 프록시 뒤에서 필요한 값: `BCCARD_EATPL_INST_NM`(기관코드), `BCCARD_EATPL_API_BASE_URL`, 선택 `BCCARD_EATPL_RELAY_URL`/`BCCARD_EATPL_RELAY_TOKEN`. BC카드 제휴 승인·기관코드 발급·IP 등록·표기 문구 검토가 선행돼야 함.
- 검색 기준은 산책 **종점**(`eatplQuery.location`), 업종은 `eatplQuery.keyword`→`merTpbuzNm`.
- 응답에서 `merUrl`이 `https://web.paybooc.ai/`로 시작하는 행만, 지역 매출 순위 순 최대 3개. 링크는 만들지 않음.
- 표기: 출처 "eat.pl 잇플 · BC카드 결제 데이터 기반", 지역 매출 상위 N%, 카카오 평점은 미연동이라 "미확인", 추정 영업시간은 공식 아님 표기, 거리는 "거리 미확인/종점 주변 검색 결과".
- 꺼져 있거나 실패·빈 결과면 코스 화면은 그대로, 대체 링크 버튼만 노출.

## 임시 링크 모드

`verifiedEatplUrl`이 있으면 "잇플에서 직접 검색", 없으면 공모전 안내 예시 URL 형식(`/place/eatpl-home/search?location=&keyword=`)에 코스별 종점 지역·업종을 넣은 "잇플에서 동네로 검색하기". 이 URL 형식은 예시에서 가져온 것으로 운영팀 확인 전이며, 공모전 집계 인정 여부도 미확인.

## 측정

`course_view`(source: direct|shared), `shared_course_view`, `share_completed`(button: native_share|copy_link), `eatpl_click`(button: area_search|verified_search|candidate_detail) 네 개만. 서버는 날짜(일 단위)·이벤트·코스 ID·출처/버튼만 `var/events.ndjson`에 저장, IP·UA·위치·이름 저장 안 함. 공유창을 닫으면 집계 안 함. `copy_link`는 "링크 복사 완료"이지 실제 전송 확인은 아님. 자체 `eatpl_click`은 공모전 공식 순 방문자 수와 다름.

## 아티팩트 배포본의 제약

Claude 아티팩트는 해시 주소(`#course-slug`, 공유는 `#shared-slug`)를 쓰고, 서버가 없어 잇플은 임시 링크 모드 고정, 이벤트는 브라우저 안에서만 기록된다. 코스별 링크 미리보기도 적용되지 않는다. 공모전 제출·도메인 귀속에는 `dist/site` + `server`를 자체 도메인에 올려야 한다.

## 지도

- Leaflet 1.9.4(BSD-2-Clause)를 npm으로 받아 빌드 때 페이지 안에 함께 넣는다(외부 CDN 불필요). 처음 받았으면 `npm install` 후 `node build.mjs`.
- `src/map.js`: Leaflet 어댑터(+ 선택적 구글 어댑터). 끌기·핀치·휠·버튼 확대, 서울 범위 밖 이동 제한.
- 홈 지도: 원하는 곳을 누르면 그 위치에서 가까운 동네의 코스부터 보여준다(거리 숫자는 표시하지 않음, 코스 좌표가 미검수라서). 출발지 핀을 눌러도 된다.
- 상세 지도: 경유 순서대로 번호 점과 점선. 실제 걷는 길이 아니라 순서를 이은 선.
- 타일 주소: `TILE_URL`(빌드). 기본 `https://tile.openstreetmap.org/{z}/{x}/{y}.png`. OSM 공식 타일은 출처 표기 필수, 대량 트래픽 금지 → 운영은 자체/상용 타일 서버 권장. 서버 CSP는 `dist/site/runtime.json`을 보고 타일 도메인을 허용.
- 타일을 3장 이상 못 불러오면 자동으로 개략 지도(도로·청계천 선)로 전환. Claude 아티팩트 배포본은 외부 이미지가 막혀 처음부터 개략 지도.
- 코스 좌표는 `data/courses.json`의 `places`(대략 좌표, 미검수).

## 서울 한정 · 코스 소개 · 사진

- 검색과 지도는 서울로 한정(`data/courses.json`의 `region`). 서울 밖 지명(부산, 경기 등)을 검색하면 "지금은 서울 코스만 있어요" 안내. 지도는 서울 범위 밖으로 중심이 나가지 않음.
- 코스마다 `about`(코스 소개), `cover`(일러스트 종류: stonewall/palace/stream/alley/hanok), `photos`(사진). 사진이 없으면 일러스트를 보여주고 "일러스트"라고 표시.
- 사진은 `photos/` 폴더에 넣고 `photos`에 등록(형식은 `photos/README.txt`). 출처·라이선스가 화면에 함께 표시된다.

## 구글 지도(선택)

- `GOOGLE_MAPS_API_KEY=키 node build.mjs` 로 빌드하면 홈·상세 지도가 구글 지도로 바뀐다(탭으로 근처 코스 찾기, 핀, 경로 동일).
- 키 로드 실패·인증 실패·8초 시간 초과면 자동으로 OpenStreetMap 지도로 대체.
- 키는 브라우저에 노출되는 값이다. Google Cloud 콘솔에서 Maps JavaScript API만 허용하고 HTTP 리퍼러를 배포 도메인으로 제한할 것. 결제 계정 등록이 필요.
- 서버 CSP는 `dist/site/runtime.json`을 보고 구글 도메인을 자동 허용.
- 실제 구글 API 동작은 이 저장소 테스트에서 검증하지 않았다(테스트는 `tests/google-maps-stub.js` 스텁으로 연결만 확인).
- Claude 아티팩트 배포본에서는 외부 스크립트가 막혀 구글 지도를 쓸 수 없다.

## Render 배포

- `render.yaml`(Blueprint): 무료 플랜, 싱가포르 지역, `npm ci && node build.mjs` → `node server/server.mjs`.
- 공유 링크 기준 주소는 `SITE_URL`이 비어 있으면 Render가 주는 `RENDER_EXTERNAL_URL`(onrender.com 주소)을 자동으로 쓴다.
- 무료 플랜: 15분 무접속 시 잠들고 다음 접속에 1분 안팎 걸림. 디스크가 재시작·잠들 때 지워져 `var/events.ndjson` 이벤트 기록은 보관되지 않음(영구 보관하려면 DB 연결 필요).
