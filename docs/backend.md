# 백엔드 책임 명세

## 담당 범위

백엔드는 게임의 진실의 원천이다. 방, 플레이어, 라운드, 점수, 정답, 타이머, 재접속, 권한 검증은 모두 서버 기준으로 처리한다.

## 구현 파일

- `server/index.js`: Express/Socket.IO 서버 시작, CORS, 정적 파일 서빙, socket 연결 등록.
- `server/rooms.js`: 방 상태, 게임 흐름, 점수 계산, 이벤트 핸들러의 핵심 로직.
- `server/words.js`: 한국어 제시어 목록과 랜덤 선택.

## 방과 플레이어 상태

방 상태:

- `roomCode`: 서버가 생성한 대문자 알파벳/숫자 코드.
- `hostId`: 현재 방장 플레이어 id.
- `players`: 플레이어 목록 또는 Map.
- `gameStatus`: `lobby`, `playing`, `round_result`, `finished`.
- `roundIndex`: 0부터 시작하는 현재 라운드 index.
- `totalRounds`: 7.
- `roundEndsAt`: 현재 라운드 종료 시각 timestamp.
- `drawerId`: 현재 출제자 플레이어 id.
- `prompt`: 현재 제시어.
- `correctGuessers`: 현재 라운드 정답자 목록.
- `latestSnapshot`: 최신 캔버스 PNG data URL.
- `ai`: AI 평가 상태.
- `timers`: 라운드 타이머, 결과 대기 타이머, disconnect cleanup 타이머.

플레이어 상태:

- `id`: 서버 내부 플레이어 id.
- `sessionId`: 클라이언트 localStorage 기반 재접속 id.
- `socketId`: 현재 Socket.IO id.
- `nickname`
- `score`
- `connected`
- `joinedAt`
- `disconnectedAt`
- `isHost`

## Socket 이벤트 계약

클라이언트 -> 서버:

- `room:create`: `{ nickname, sessionId }`
- `room:join`: `{ roomCode, nickname, sessionId }`
- `game:start`
- `draw:stroke`: `{ points, color, size, mode }`
- `draw:clear`
- `draw:snapshot`: `{ imageDataUrl }`
- `chat:message`: `{ text }`
- `ai:evaluate`: `{ imageDataUrl }`

서버 -> 클라이언트:

- `round:state`: 정제된 방 상태.
- `draw:stroke`: 검증된 stroke 데이터.
- `draw:clear`
- `draw:snapshot`: 최신 스냅샷 복구용.
- `chat:message`: 일반 채팅 또는 시스템 메시지.
- `round:result`: 라운드 결과.
- `game:finished`: 최종 순위.
- `room:error`: 사용자에게 보여줄 수 있는 오류.

## 권한 규칙

- 방 코드는 서버가 생성하고 충돌을 검사한다.
- 수동 입력 방 코드는 대문자 알파벳/숫자로 정규화한다.
- `game:start`는 방장만 가능하다.
- 게임 시작은 연결된 플레이어가 2명 이상일 때만 가능하다.
- `draw:*`와 `ai:evaluate`는 현재 라운드의 출제자만 가능하다.
- 출제자의 `chat:message`는 정답 시도로 처리하지 않는다.
- 클라이언트가 보낸 점수, 역할, 타이머, 정답 여부는 신뢰하지 않는다.
- 모든 payload는 최소한 타입, 크기, 현재 게임 상태와 일치하는지 검증한다.

## 게임 흐름

1. `room:create` 또는 `room:join`으로 로비에 입장한다.
2. 방장이 `game:start`를 보내면 최소 인원을 확인한다.
3. `startRound()`에서 출제자, 제시어, 종료 시각, AI 상태, 스냅샷을 초기화한다.
4. 라운드 시작 시 `draw:clear`를 먼저 보내고 새 `round:state`를 보낸다.
5. 매초 `round:state`로 남은 시간을 전파한다.
6. 정답이 나오면 즉시 `finishRound("correct")`.
7. 시간이 끝나면 마지막 AI 평가를 최대 3초 기다리고 `finishRound("timeout")`.
8. 결과 화면을 잠시 보여준 뒤 다음 라운드 또는 최종 결과로 넘어간다.

## 재접속과 정리

- 연결 끊김 후 30초 동안 플레이어를 유지한다.
- 같은 `sessionId`가 돌아오면 기존 플레이어 상태를 복구한다.
- 같은 `sessionId`가 중복 접속하면 최신 소켓을 authoritative로 둔다.
- 방장이 나가면 가장 오래 접속해 있던 활성 플레이어에게 방장을 넘긴다.
- 출제자가 나가면 30초 기다리고, 돌아오지 않으면 라운드를 종료한다.
- 연결 중이거나 재접속 가능한 플레이어가 없으면 방을 삭제한다.

## 백엔드 완료 기준

- `roomLogic.test.js`가 통과한다.
- `socketFlow.test.js`가 OpenAI 호출 없이 통과한다.
- 두 브라우저에서 방 생성, 입장, 게임 시작, 정답, 라운드 이동이 동작한다.
