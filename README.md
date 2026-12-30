# 오늘의 개그

하루 2문제의 아재개그를 맞히는 앱인토스(Apps in Toss) 미니앱의 프론트엔드예요.
"하루에 가볍게 풀 수 있는 아재개그 문제가 있으면 좋아하지 않을까"라는 생각으로 만들었어요.

- 출시: 2026년 8월 7일 (서비스 중)
- 인원: 2명
  - 기획·디자인·프론트엔드 1명 (이 저장소)
  - 백엔드 1명
  - 문제 콘텐츠는 함께 작성

## 주요 기능

- **타일로 정답 완성:** 12개의 글자 타일에서 골라 정답을 만들어요. 제출 기회는 한 번이에요.
- **힌트:** 문제당 한 번, 정답이 아닌 타일을 지워줘요.
- **이어 풀기:** 중간에 나갔다 와도 오늘 푼 결과와 힌트 상태가 남아 있어요.
- **결과와 연속 정답:** 정답, 해설, 연속 정답 수를 보여줘요.
- **공유와 보너스 문제:** 결과를 공유하면 보너스 문제가 열려요. 공유 문구에는 정답을 넣지 않아요.

## 기술 스택

- JavaScript (프레임워크 없이 DOM 렌더링), CSS
- Vite
- `@apps-in-toss/web-framework` 3.x: 사용자 식별키, 저장소, 공유, 리뷰 요청, 분석 로그
- ESLint

## 구조

```mermaid
flowchart LR
  subgraph toss[토스 앱]
    app[미니앱 프론트]
    sdk[앱인토스 SDK]
  end
  app <--> sdk
  app <-->|REST API| api[API 서버]
  sdk -.->|지표 전송| console[앱인토스 콘솔]
```

채점, 힌트 횟수, 통계는 서버가 관리해요. 프론트의 저장소 값은 화면을 복원하기 위한 캐시예요.

```
src/
├── css/style.css
└── js/
    ├── app.js                    # 상태 관리와 화면 전환
    ├── screens.js                # 화면 렌더링
    ├── api.js, hint.js           # 백엔드 API 호출
    ├── anonymous_key_service.js  # 사용자 식별키 발급과 등록
    ├── storage.js                # 오늘의 풀이 상태 저장
    ├── share.js                  # 결과 공유
    ├── review.js                 # 리뷰 요청 (앱 실행당 한 번)
    ├── analytics.js              # 이벤트 로그
    ├── exit_confirm.js           # 뒤로가기 종료 확인
    ├── effects.js, icons.js      # 햅틱·컨페티, SVG 아이콘
    ├── ads.js                    # 배너 광고 (현재 서비스에서는 사용하지 않음)
    ├── ui_test_mode.js           # 백엔드 없이 화면을 확인하는 모드
    └── utils.js, hangul.js
```

## 공유 확인 방식

보너스 문제를 열려면 실제로 공유했는지 구분해야 했어요. 토스 SDK의 `share()`는 공유 시트가 열리기만 해도 성공으로 끝나서 취소와 구분되지 않았어요.

1. `navigator.share`를 쓸 수 있으면 사용해요. 시트를 닫으면 `AbortError`가 와서 취소로 처리해요.
2. 쓸 수 없으면(주로 Android 웹뷰) 토스 `share()`를 열고, `visibilitychange`로 앱이 숨겨졌다가 다시 보이면 공유한 것으로 판단해요.
3. 둘 다 실패하면 공유 문구를 클립보드에 복사해요.

메시지가 실제로 전송됐는지까지는 알 수 없어요.

## 실행

```bash
npm install
```

### 백엔드 없이 화면 확인

`src/js/ui_test_mode.js`의 `UI_TEST_MODE_ENABLED`를 `true`로 바꾼 뒤 실행하고, `http://localhost:5173/?uitest=1`에 접속해요.

```bash
npm run dev
```

### 백엔드 연결

루트에 `.env.stg`(개발)와 `.env.prod`(빌드)를 만들어요. 값은 저장소에 포함하지 않았어요.

| 변수 | 설명 |
|---|---|
| `VITE_BACKEND_BASE_URL` | 백엔드 주소 |
| `VITE_API_PATH_USER_LOGIN` | 사용자 식별키 등록 경로 |
| `VITE_API_PATH_QUIZ_HINT` | 힌트 조회 경로 |
| `VITE_QUIZ_BANNER_AD_GROUP_ID` | 선택. 비워 두면 배너를 요청하지 않아요 |
| `VITE_RESULT_BANNER_AD_GROUP_ID` | 선택. 비워 두면 배너를 요청하지 않아요 |

## 빌드와 배포

```bash
npm run build
```

```bash
npm run deploy
```

배포에는 [앱인토스 콘솔](https://apps-in-toss.toss.im/)에서 발급한 API 키가 필요해요.
