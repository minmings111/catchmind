# 무료 배포 계획

## 목표

완성된 MVP를 무료 티어에서 직접 배포한다. 단일 Node 서버가 Express API, Socket.IO, 빌드된 React 정적 파일을 모두 서빙한다.

## 1차 배포 대상

1차 목표는 Render Free Web Service다.

이유:

- Node 서버와 Socket.IO 장시간 연결을 한 서비스에서 처리하기 쉽다.
- GitHub 연동 또는 수동 배포 흐름이 단순하다.
- 환경변수 설정을 지원한다.
- 무료 티어에서 테스트용 MVP 운영이 가능하다.

주의:

- 무료 티어는 sleep 또는 cold start가 있을 수 있다.
- 무료 정책은 바뀔 수 있으므로 배포 직전에 확인한다.
- 계정 인증이나 배포 권한 UI는 사용자의 확인이 필요할 수 있다.

## 대안

- Railway: 무료/크레딧 정책이 맞으면 사용 가능.
- Fly.io: 가능하지만 설정이 더 복잡하므로 1차 대상은 아니다.
- Vercel 단독: Socket.IO 서버에 적합하지 않아 프론트 단독 배포용으로만 고려한다.

## 배포 환경변수

필수:

- `OPENAI_API_KEY`

선택:

- `OPENAI_MODEL=gpt-5.4-mini`
- `PORT=3000`
- `CLIENT_ORIGIN`

주의:

- `.env`는 배포하지 않는다.
- 실제 키는 배포 플랫폼의 환경변수 UI에만 입력한다.
- `.env.example`에는 실제 비밀값을 넣지 않는다.

## 빌드와 실행 명령

Build command:

```bash
npm install && npm run build
```

Start command:

```bash
npm start
```

서버는 `process.env.PORT`를 우선 사용해야 한다.

## 배포 전 확인

- `npm run check`
- `npm run build`
- `npm start`
- `http://localhost:3000`에서 빌드된 앱 로드 확인.
- 두 브라우저로 Socket.IO 연결 확인.
- API 키가 없어도 게임이 멈추지 않는지 확인.

## 배포 후 확인

- 배포 URL 접속.
- 두 브라우저 또는 시크릿 창으로 같은 방 참가.
- 게임 시작.
- 그림 동기화.
- 채팅 정답 처리.
- AI 상태 표시.
- 새로고침 후 재접속.

## 배포 담당

배포 작업은 Codex가 진행한다.
다만 Render/Railway/GitHub 등 외부 계정 인증이나 권한 승인 UI가 필요하면 사용자의 확인을 받아 진행한다.
