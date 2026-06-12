# 마일스톤과 작업 분해

## M0. 문서와 스캐폴딩

완료 조건:

- `package.json`, Vite, Express/Socket.IO 기본 구조 생성.
- `.env.example`, `README.md` 생성.
- `npm run build` 통과.

담당:

- 백엔드: 서버 진입점.
- 프론트엔드: React 진입점.
- QA/릴리즈: 기본 스크립트 확인.

## M1. 방과 로비

완료 조건:

- 방 생성/참가.
- 방장 표시.
- 최소 2명 시작 제한.
- 방장 승계.
- `roomLogic.test.js` 일부 통과.

담당:

- 백엔드: room state, create/join/start.
- 프론트엔드: 입장 화면, 로비 UI.

## M2. 라운드와 점수

완료 조건:

- 45초 라운드.
- 7라운드 진행.
- 출제자 순환.
- 정답 판정.
- 점수 반영.

담당:

- 백엔드: 타이머, 정답, 점수.
- 프론트엔드: 타이머/점수/결과 표시.

## M3. 캔버스 실시간 동기화

완료 조건:

- 출제자 stroke 실시간 전파.
- 전체 지우기.
- 스냅샷 저장/복구.
- 모바일 pointer 입력.

담당:

- 백엔드: draw 이벤트 권한 검증과 브로드캐스트.
- 프론트엔드: canvas, toolbar, snapshot.

## M4. 재접속과 중복 세션

완료 조건:

- 30초 재접속 복구.
- 중복 `sessionId` 최신 소켓 유지.
- 출제자 이탈 처리.
- 빈 방 삭제.

담당:

- 백엔드: reconnect/disconnect cleanup.
- 프론트엔드: 연결 상태 표시.
- QA: socket 통합 테스트.

## M5. AI 일치율

완료 조건:

- 10초마다 AI 평가 요청.
- 빈 캔버스 skip.
- API 키 없음 fallback.
- Structured Outputs 파싱.
- 3초 final 평가 timeout.
- 늦은 AI 응답 무시.

담당:

- AI: `aiJudge.js`.
- 백엔드: 평가 요청 권한/라운드 상태 반영.
- 프론트엔드: AI 게이지.

## M6. 테스트와 UI polish

완료 조건:

- `npm run check` 통과.
- Playwright smoke 통과.
- 모바일 UI 겹침 없음.
- README 실행 방법 확인.

담당:

- 프론트엔드: 스타일/반응형.
- QA/릴리즈: 자동/수동 테스트.

## M7. 무료 배포

완료 조건:

- Render Free 기준 배포 완료.
- 배포 URL에서 방 생성/참가/그림/채팅 확인.
- 환경변수 설정 완료.
- 무료 티어 sleep/cold start 주의사항 README에 기재.

담당:

- QA/릴리즈: 배포.
- 백엔드: production serving 이슈 대응.
