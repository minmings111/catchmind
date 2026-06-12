# AI 캐치마인드

실시간 그림 맞히기 게임 MVP입니다. 방 코드로 접속하고, 출제자가 그림을 그리면 OpenAI 비전 평가가 제시어와의 일치율을 표시합니다.

## 실행

```bash
npm install
npm run dev
```

- 클라이언트: http://localhost:5173
- 서버: http://localhost:3000

같은 네트워크의 다른 사람이 접속해야 하면 `npm run dev` 출력에 표시되는 `Dev client network` 주소를 공유합니다.
프론트는 자동으로 같은 LAN IP의 API 서버에 연결합니다.

## 환경변수

`.env.example`을 참고해 `.env`를 만듭니다. 실제 키는 커밋하지 않습니다.

```bash
OPENAI_API_KEY=
OPENAI_MODEL=gpt-5.4-mini
PORT=3000
CLIENT_ORIGIN=http://localhost:5173
```

`OPENAI_API_KEY`가 없어도 게임은 동작하며 AI 게이지만 미설정 상태로 표시됩니다.

## 프로덕션

```bash
npm run check
npm run build
npm start
```

프로덕션 서버는 `dist/`의 빌드 결과를 정적 파일로 서빙합니다.
