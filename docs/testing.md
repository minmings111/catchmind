# 테스트와 검증 계획

## 목표

구현 중간마다 잘못된 부분을 빨리 잡는다. 수동 확인만 믿지 않고, 서버 로직, AI fallback, socket 흐름, 브라우저 동작을 각각 검증한다.

## 테스트 도구

- `vitest`: 단위 테스트와 socket 통합 테스트.
- `socket.io-client`: 테스트에서 실제 socket client 역할.
- `playwright`: 브라우저 스모크 테스트.

## 스크립트

```json
{
  "test": "vitest run",
  "test:watch": "vitest",
  "test:e2e": "playwright test",
  "check": "npm run test && npm run build"
}
```

## 단위 테스트

`tests/roomLogic.test.js`:

- 방 생성.
- 방 코드 충돌 재시도.
- 최소 인원 미달 시작 거부.
- 방장 승계.
- 중복 `sessionId` 교체.
- 정답 정규화.
- 점수 계산.
- AI 점수에 따른 출제자 보너스 보류.
- 빈 방 삭제.

`tests/aiJudge.test.js`:

- API 키 없음 fallback.
- 잘못된 payload 거부.
- 1.5MB 초과 이미지 거부.
- schema 파싱 성공.
- score clamp.
- API 실패 처리.
- 늦은 결과 guard.

## Socket 통합 테스트

`tests/socketFlow.test.js`:

- 임시 포트에서 서버 시작.
- 두 client가 같은 방 입장.
- 한 명일 때 시작 거부.
- 두 명일 때 시작 성공.
- 출제자만 `draw:stroke` 가능.
- 출제자가 아닌 사람의 draw 이벤트 무시.
- 오답은 일반 채팅.
- 정답은 라운드 종료.
- 30초 안 재접속 복구.
- 중복 세션은 최신 socket만 유지.

AI judge는 mock 처리해 OpenAI를 실제 호출하지 않는다.

## 브라우저 스모크 테스트

`tests/smoke.spec.js`:

- 입장 화면 렌더링.
- 두 브라우저 context로 같은 방 참가.
- 게임 시작.
- 출제자 canvas stroke가 다른 브라우저에 표시.
- 오답 채팅 표시.
- 정답 입력 후 라운드 결과 표시.
- 빌드된 앱이 `npm start`에서 로드됨.

## 구현 중간 체크포인트

- 스캐폴딩 후: `npm run build`.
- 방/로비 구현 후: `npm run test -- roomLogic`.
- socket 이벤트 구현 후: `npm run test -- socketFlow`.
- AI judge 구현 후: `npm run test -- aiJudge`.
- UI 통합 후: `npm run build`와 Playwright smoke 1회.
- 최종 전달 전: `npm run check`.
- 로컬 서버가 준비되어 있으면 최종 전달 전 `npm run test:e2e`.

## 수동 확인

- 두 브라우저에서 같은 방 입장.
- 방장 표시와 방장 승계.
- 그림 동기화.
- 새로고침 후 스냅샷 복구.
- 정답 시 점수 반영.
- API 키 없음 상태에서 게임 계속 진행.
- 모바일 viewport에서 UI 겹침 없음.
