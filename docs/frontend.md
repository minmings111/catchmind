# 프론트엔드 책임 명세

## 담당 범위

프론트엔드는 게임 상태를 보기 좋게 보여주고, 사용자의 입력을 서버에 전달한다. 점수, 정답, 역할, 타이머 같은 중요한 판단은 클라이언트에서 결정하지 않는다.

## 구현 파일

- `src/main.jsx`: React 앱 진입점.
- `src/App.jsx`: 화면 상태와 socket 연결의 최상위 조립.
- `src/socket.js`: Socket.IO client 생성과 환경별 서버 URL 처리.
- `src/styles.css`: 전체 레이아웃과 반응형 스타일.
- `src/components/EntryScreen.jsx`: 닉네임/방 입장 화면.
- `src/components/GameRoom.jsx`: 게임 화면 조립.
- `src/components/DrawingCanvas.jsx`: 캔버스 입력/렌더링.
- `src/components/ToolBar.jsx`: 펜, 지우개, 색상, 굵기, 전체 지우기.
- `src/components/ChatPanel.jsx`: 채팅/정답 입력.
- `src/components/PlayerList.jsx`: 플레이어/방장/접속 상태.
- `src/components/ScoreBoard.jsx`: 점수판.
- `src/components/AiGauge.jsx`: AI 일치율 상태 표시.
- `src/components/RoundResult.jsx`: 라운드 결과.
- `src/components/FinalResult.jsx`: 최종 결과.

## 앱 상태

- `sessionId`는 `localStorage`에 저장한다.
- 닉네임과 마지막 방 코드는 편의를 위해 로컬에 저장한다.
- 서버의 `round:state`를 진실의 원천으로 사용한다.
- 개발 환경에서는 `VITE_SOCKET_URL || "http://localhost:3000"`에 연결한다.
- 프로덕션에서는 same-origin Socket.IO를 사용한다.
- 연결 끊김, 재접속 중, 중복 세션으로 거부됨 상태를 UI에 표시한다.

## 화면 흐름

1. `EntryScreen`
   - 닉네임 입력.
   - 방 만들기 버튼은 `room:create`를 보낸다.
   - 방 참가 버튼은 입력된 roomCode로 `room:join`을 보낸다.
2. `GameRoom`
   - 로비 상태에서는 플레이어 목록과 시작 버튼을 보여준다.
   - 게임 중에는 캔버스, 채팅, 타이머, AI 게이지, 점수판을 보여준다.
3. `RoundResult`
   - 제시어, 정답자, 최고 AI 점수, 점수 변화를 보여준다.
4. `FinalResult`
   - 최종 순위와 방장용 새 게임 시작 버튼을 보여준다.

## 캔버스

- pointer events로 마우스와 터치를 모두 처리한다.
- 캔버스 내부 좌표는 bounding box 기준으로 정규화한다.
- 출제자만 그릴 수 있다.
- 출제자는 로컬에 즉시 stroke를 그린 뒤 `draw:stroke`를 보낸다.
- 맞히는 사람은 서버에서 받은 stroke만 렌더링한다.
- 전체 지우기는 `draw:clear`를 보내고, 서버 브로드캐스트 후 모든 클라이언트가 지운다.
- 출제 중 2~3초마다 `draw:snapshot`을 보낸다.
- 출제 중 10초마다 캔버스가 비어 있지 않으면 `ai:evaluate`를 보낸다.

## 빈 캔버스 판정

- 캔버스 픽셀을 샘플링한다.
- 흰색이 아니고 투명하지 않은 픽셀이 샘플의 1% 미만이면 비어 있다고 본다.
- 비어 있으면 AI 평가를 요청하지 않고 UI에 `그림 부족` 상태를 유지한다.

## UI 원칙

- 입장 후 첫 화면은 실제 게임 플레이 화면이어야 한다.
- 게임 정보는 한눈에 읽히게 배치한다.
- 모바일 폭에서는 캔버스, 도구바, 채팅, 점수판이 겹치지 않아야 한다.
- 컨트롤은 익숙한 버튼/슬라이더/색상 입력을 사용한다.
- 카드 안에 카드를 중첩하지 않는다.

## 프론트엔드 완료 기준

- 두 브라우저에서 동일 방 상태가 일관되게 보인다.
- 출제자와 맞히는 사람 UI가 명확히 다르다.
- 모바일 viewport에서 주요 UI가 겹치지 않는다.
- Playwright smoke 테스트가 통과한다.
