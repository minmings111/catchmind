# AI 캐치마인드 MVP 구현 가이드

## 책임 분리

## 상세 문서 맵

- [백엔드 책임 명세](./backend.md): 서버 상태, Socket.IO 이벤트, 게임 흐름, 재접속.
- [프론트엔드 책임 명세](./frontend.md): 화면, 캔버스, 로컬 상태, UI 기준.
- [AI 평가 책임 명세](./ai.md): OpenAI 호출, Structured Outputs, fallback, 점수 규칙.
- [테스트와 검증 계획](./testing.md): 단위/통합/e2e 테스트와 중간 체크포인트.
- [무료 배포 계획](./deployment.md): Render Free 기준 배포와 환경변수.
- [마일스톤과 작업 분해](./milestones.md): 단계별 완료 조건과 담당.

### 백엔드 담당

Express 서버, Socket.IO 이벤트, 방 상태, 점수 계산, 타이머, 재접속, 프로덕션 서빙을 담당한다.

### 프론트엔드 담당

React 화면, 캔버스 드로잉, socket 연동, 게임 상태 렌더링, 반응형 UI, 로컬 세션 저장을 담당한다.

### AI 담당

OpenAI Responses API 연동, 이미지 payload 처리, Structured Outputs 스키마, 평가 호출 제한, fallback 상태를 담당한다.

### QA/릴리즈 담당

로컬 멀티 브라우저 테스트, 프로덕션 빌드 확인, 환경변수 문서화, 배포 준비 상태를 담당한다.

## 권장 프로젝트 구조

```text
C:\workspace\new-project
  package.json
  vite.config.js
  index.html
  README.md
  .env.example
  server/
    index.js
    rooms.js
    aiJudge.js
    words.js
  src/
    main.jsx
    App.jsx
    socket.js
    styles.css
    components/
      EntryScreen.jsx
      GameRoom.jsx
      DrawingCanvas.jsx
      ToolBar.jsx
      ChatPanel.jsx
      PlayerList.jsx
      ScoreBoard.jsx
      AiGauge.jsx
      RoundResult.jsx
      FinalResult.jsx
  tests/
    roomLogic.test.js
    aiJudge.test.js
    socketFlow.test.js
    smoke.spec.js
  docs/
    plan.md
    impl.md
```

## 백엔드 구현

### 런타임

- Node.js ESM을 사용한다.
- 일반 의존성: `@vitejs/plugin-react`, `vite`, `react`, `react-dom`, `express`, `socket.io`, `socket.io-client`, `dotenv`, `openai`, `zod`.
- 개발 의존성: `concurrently`, `nodemon`, `vitest`, `playwright`.

### 서버 상태

각 방은 다음 상태를 가진다.

- `roomCode`
- `hostId`
- `players`
- `gameStatus`: `lobby`, `playing`, `round_result`, `finished`
- `roundIndex`
- `totalRounds`: `7`
- `roundEndsAt`
- `drawerId`
- `prompt`
- `scores`
- `correctGuessers`
- `latestSnapshot`
- `ai`: `status`, `score`, `reason`, `bestScore`, `lastEvaluatedAt`, `successfulEvaluations`
- 라운드 진행 타이머와 연결 끊김 정리 타이머

각 플레이어는 다음 상태를 가진다.

- `id`
- `sessionId`
- `socketId`
- `nickname`
- `score`
- `connected`
- `joinedAt`
- `disconnectedAt`
- `isHost`

### Socket 이벤트

클라이언트에서 서버로 보내는 이벤트:

- `room:join`: `{ roomCode, nickname, sessionId }`
- `room:create`: `{ nickname, sessionId }`
- `game:start`
- `draw:stroke`: stroke segment 데이터
- `draw:clear`
- `draw:snapshot`: `{ imageDataUrl }`
- `chat:message`: `{ text }`
- `ai:evaluate`: `{ imageDataUrl }`

서버에서 클라이언트로 보내는 이벤트:

- `round:state`: 정제된 방 상태
- `draw:stroke`
- `draw:clear`
- `draw:snapshot`
- `chat:message`
- `round:result`
- `game:finished`
- `room:error`

### 서버 권한 규칙

- `room:create`의 방 코드는 서버가 생성한다.
- 사용자가 직접 입력한 방 코드는 대문자 알파벳/숫자 형태로 정규화한다.
- 방 생성 전 서버에서 방 코드 충돌을 검사한다.
- 중복 `sessionId`가 접속하면 기존 소켓을 끊거나 교체하고 새 소켓을 authoritative로 둔다.
- 연결 중이거나 30초 안에 재접속 가능한 플레이어가 더 이상 없으면 방을 삭제한다.
- `game:start`는 현재 방장이 보낸 경우만 처리한다.
- 연결된 플레이어가 2명 미만이면 게임 시작을 거부한다.
- 그리기 이벤트와 AI 이벤트는 활성 라운드의 현재 출제자가 보낸 경우만 처리한다.
- 출제자의 채팅 정답 시도는 무시한다.
- 정답 비교는 앞뒤 공백 제거, 모든 공백 제거, 라틴 문자 소문자화를 적용한다.
- 정답 메시지는 일반 채팅에 원문으로 노출하지 않는다.
- 클라이언트에는 정제된 플레이어/방 상태만 전파한다.

### 타이머 흐름

- `startRound()`는 출제자와 제시어를 정하고, AI 상태와 스냅샷을 초기화하며, `roundEndsAt`을 설정한다.
- 라운드 시작 시 새 `round:state`보다 먼저 `draw:clear`를 브로드캐스트해 모든 클라이언트가 이전 캔버스를 지운다.
- 1초 간격 타이머 또는 timeout loop로 남은 시간을 `round:state`에 포함해 전파한다.
- 정답이 나오면 `finishRound("correct")`를 호출한다.
- 시간이 끝나면 가능한 경우 마지막 AI 평가를 시도하되, 최대 3초만 기다린 뒤 `finishRound("timeout")`을 호출한다.
- 방이 다음 라운드로 넘어간 뒤 도착한 늦은 AI 응답은 무시한다.
- 짧은 결과 표시 시간이 지난 뒤 다음 라운드로 넘어가거나 게임을 종료한다.

## AI 구현

### 모델과 환경변수

- `.env`에서 `OPENAI_API_KEY`를 읽는다.
- 모델은 `OPENAI_MODEL || "gpt-5.4-mini"`를 사용한다.
- API 키가 없으면 예외를 던지지 않고 `{ status: "not_configured" }`를 반환한다.
- `.env.example`에는 `OPENAI_API_KEY=`, `OPENAI_MODEL=gpt-5.4-mini`, `PORT=3000`, `CLIENT_ORIGIN=http://localhost:5173`를 넣는다.

### 입력

- 출제자 캔버스에서 PNG data URL을 받는다.
- 이미지가 없거나, data URL 문자열 기준 1.5MB를 넘거나, `data:image/png;base64,...` 형식이 아니면 거부한다.
- 클라이언트는 샘플링한 픽셀 중 흰색이 아니거나 투명하지 않은 픽셀이 1% 미만이면 평가를 건너뛴다.
- 서버는 payload 존재 여부, 형식, 크기, 출제자 신원, 활성 라운드, 호출 간격을 다시 검증한다.

### 프롬프트 동작

모델에는 그림 실력이 아니라 제시어와 시각적으로 얼마나 관련 있는지만 판단하라고 요청한다.

응답은 다음 필드만 포함해야 한다.

- `score`: 0~100 사이의 정수.
- `reason`: 짧은 한국어 설명.

Responses API Structured Outputs의 `text.format` `json_schema` 응답 형식을 사용한다.
파싱된 결과는 `zod`로 검증하고, score는 서버에서 다시 0~100으로 보정한다.
SDK 호출에서 schema formatting을 사용할 수 없으면 JSON 텍스트 파싱 fallback을 쓰되 같은 검증 규칙을 적용한다.

### 실패 처리

- API 오류, timeout, 잘못된 JSON, 스키마 검증 실패가 발생하면 이전 점수를 유지한다.
- `ai.status = "failed"`와 사용자에게 보여줄 짧은 안전한 메시지를 전파한다.
- AI 평가가 1회 이상 성공한 경우에만 출제자 보너스 페널티를 적용한다.

## 프론트엔드 구현

### 앱 상태

- `sessionId`는 `localStorage`에 저장한다.
- 닉네임과 마지막 방 코드는 편의를 위해 로컬에 저장한다.
- 개발 환경에서는 Socket.IO를 `VITE_SOCKET_URL || "http://localhost:3000"`에 연결한다.
- 프로덕션에서는 기본적으로 same-origin Socket.IO를 사용한다.
- 서버의 `round:state`를 진실의 원천으로 취급한다.
- 클라이언트에서 점수나 역할을 직접 계산하지 않는다.
- 중복 탭/세션 사용 시 서버의 최신 소켓 상태를 따른다. 서버가 거부한 탭은 연결 끊김 상태로 보여준다.

### 화면

- `EntryScreen`: 닉네임과 방 코드 입력 폼. 방 코드는 클라이언트가 단독 생성하지 않고 서버에 생성 요청한다.
- `GameRoom`: 방 정보, 캔버스, 채팅, 플레이어, AI 게이지, 모달을 포함하는 상위 레이아웃.
- `RoundResult`: 서버가 라운드 결과를 보낼 때 표시한다.
- `FinalResult`: 게임 상태가 finished일 때 표시한다.

### 캔버스

- 마우스/터치 입력 모두 pointer events를 사용한다.
- 좌표는 캔버스 bounding box 기준으로 정규화한다.
- 출제자 반응성을 위해 로컬 stroke는 즉시 그린다.
- stroke segment를 서버에 전송한다.
- 출제자가 아닌 플레이어는 서버에서 받은 stroke를 렌더링한다.
- 그림을 그리는 동안 2~3초마다 `draw:snapshot`을 보낸다.
- 출제자이고 활성 라운드일 때 10초마다 `ai:evaluate`를 보낸다.
- 펜, 지우개, 색상, 굵기, 전체 지우기를 제공한다.

### UI 스타일

- 입장 후 첫 화면은 설명용 랜딩 페이지가 아니라 실제 게임룸이어야 한다.
- 컨트롤은 작고 익숙한 형태로 유지한다.
- 명확한 대비가 있는 절제된 게임풍 팔레트를 사용한다.
- 카드 안에 카드를 중첩하는 레이아웃은 피한다.
- 모바일 폭에서도 캔버스와 사이드 패널이 겹치지 않아야 한다.

## 스크립트

권장 `package.json` scripts:

```json
{
  "dev": "concurrently \"npm:dev:server\" \"npm:dev:client\"",
  "dev:server": "nodemon server/index.js",
  "dev:client": "vite --host 0.0.0.0",
  "test": "vitest run",
  "test:watch": "vitest",
  "test:e2e": "playwright test",
  "check": "npm run test && npm run build",
  "build": "vite build",
  "start": "node server/index.js"
}
```

## 자동 테스트 전략

### 단위 테스트

- `roomLogic.test.js`: 방 생성, 방 코드 충돌 재시도, 방장 승계, 중복 `sessionId` 교체, 정답 정규화, 점수 계산, 출제자 보너스 보류, 빈 방 삭제를 검증한다.
- `aiJudge.test.js`: API 키 없음 fallback, 잘못된 payload 거부, 과도하게 큰 이미지 거부, 스키마 파싱, 점수 보정, API 실패 처리, 늦은 결과 guard helper를 검증한다.

### Socket 통합 테스트

- `socketFlow.test.js`는 임시 포트에서 Socket.IO 서버를 시작하고 `socket.io-client`로 접속한다.
- 방 참가, 방 생성, 최소 인원 미달 시작 거부, 정상 게임 시작, 그리기 이벤트 권한, 채팅 정답 흐름, 30초 안 재접속, 중복 세션 교체를 검증한다.
- OpenAI를 실제 호출하지 않도록 AI judge 함수는 mock 처리한다.

### 브라우저 스모크 테스트

- `smoke.spec.js`는 실행 중인 로컬 서버를 대상으로 Playwright를 사용한다.
- 입장 화면 렌더링, 두 브라우저 방 참가, 게임 시작, 그림 stroke 표시, 오답 채팅, 정답 후 라운드 결과, 최종 빌드 서빙을 확인한다.
- 테스트는 짧고 결정적으로 유지한다. 실제 OpenAI API 키에 의존하지 않는다.

### 구현 중간 체크포인트

- 스캐폴딩 후: `npm run build`.
- 방/로비 구현 후: `npm run test -- roomLogic`.
- socket 이벤트 구현 후: `npm run test -- socketFlow`.
- AI judge 구현 후: `npm run test -- aiJudge`.
- UI 통합 후: `npm run build`와 Playwright smoke 1회.
- 최종 전달 전: `npm run check`; 로컬 서버가 준비되어 있으면 `npm run test:e2e`.

## 수동 인수 테스트

### 멀티플레이

- 브라우저 두 개를 열고 같은 방에 참가한다.
- 방장 표시와 플레이어 목록을 확인한다.
- 플레이어 1명일 때 게임 시작이 거부되는지 확인한다.
- 플레이어 2명일 때 게임을 시작한다.
- 출제자는 제시어와 도구를 보고, 맞히는 사람은 마스킹된 제시어와 채팅을 보는지 확인한다.

### 그림

- 출제자가 그림을 그렸을 때 두 번째 브라우저에 stroke가 보이는지 확인한다.
- 전체 지우기를 했을 때 모든 클라이언트 캔버스가 지워지는지 확인한다.
- 브라우저를 새로고침했을 때 최신 스냅샷이 복구되는지 확인한다.

### 채팅과 점수

- 오답을 보내면 일반 채팅으로 보이는지 확인한다.
- 정확한 정답을 보내면 라운드가 끝나는지 확인한다.
- 정답자가 10점을 받는지 확인한다.
- AI 최고 점수 페널티 조건이 아니면 출제자가 5점을 받는지 확인한다.
- 정답 원문이 일반 채팅 메시지로 노출되지 않는지 확인한다.

### AI

- `OPENAI_API_KEY` 없이 실행해도 게임이 동작하고 AI 미설정 상태가 보이는지 확인한다.
- `OPENAI_API_KEY`가 있을 때 AI 상태가 대기, 평가 중, 점수 표시로 바뀌는지 확인한다.
- AI 호출이 대략 10초 간격으로 제한되는지 확인한다.
- API 실패가 게임을 멈추거나 라운드를 종료하지 않는지 확인한다.

### 프로덕션

- `.env.example`에 필수/선택 환경변수가 문서화되어 있고 실제 비밀값이 없는지 확인한다.
- `npm run check`를 실행한다.
- `npm run build`를 실행한다.
- `npm start`를 실행한다.
- `http://localhost:3000`을 열어 빌드된 클라이언트가 로드되고 Socket.IO가 연결되는지 확인한다.

### 재접속과 권한

- 방장이 나갔을 때 방장 역할이 승계되는지 확인한다.
- 중복 `sessionId` 접속 시 최신 소켓만 활성 상태로 남는지 확인한다.
- 출제자가 연결이 끊긴 뒤 최대 30초 기다리고, 돌아오지 않으면 라운드가 끝나는지 확인한다.
- 이전 라운드에서 늦게 돌아온 AI 응답이 현재 라운드 점수를 바꾸지 않는지 확인한다.

### 모바일 입력

- 터치 viewport에서 pointer drawing이 동작하는지 확인한다.
- 좁은 화면에서 캔버스, 도구바, 채팅, 점수 패널이 겹치지 않는지 확인한다.

## 구현 순서

1. package, Vite React entry, Express/Socket.IO 서버를 스캐폴딩한다.
2. 방 참가, 방장, 플레이어 상태, 로비 UI를 구현한다.
3. 게임 타이머, 라운드, 제시어 선택, 점수 계산을 구현한다.
4. 캔버스 도구와 실시간 stroke 동기화를 구현한다.
5. 채팅과 서버 기준 정답 판정을 구현한다.
6. 스냅샷 복구와 30초 재접속 동작을 구현한다.
7. AI judge와 fallback 상태를 구현한다.
8. UI polish, 빌드 스크립트, 프로덕션 서빙을 정리한다.
9. 로컬 멀티플레이와 프로덕션 빌드 검증을 실행한다.
