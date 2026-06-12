# AI 평가 책임 명세

## 담당 범위

AI 담당은 그림과 제시어의 관련성을 0~100점으로 평가하는 서버 기능을 만든다. AI는 정답 판정자가 아니라 보조 심판이다.

## 구현 파일

- `server/aiJudge.js`: OpenAI 호출, payload 검증, structured output 파싱, fallback 처리.
- `tests/aiJudge.test.js`: AI 평가 로직 단위 테스트.

## 입력 계약

`evaluateDrawing({ prompt, imageDataUrl, roundId })` 형태의 내부 함수를 둔다.

- `prompt`: 현재 제시어.
- `imageDataUrl`: `data:image/png;base64,...` 형식.
- `roundId`: 늦은 응답을 무시하기 위한 라운드 식별자.

거부 조건:

- 이미지가 없음.
- data URL 문자열이 1.5MB 초과.
- `data:image/png;base64,...` 형식이 아님.
- 현재 출제자가 보낸 요청이 아님.
- 활성 라운드가 아님.
- 마지막 성공/시도 평가로부터 10초가 지나지 않음.

## OpenAI 호출

- 환경변수 `OPENAI_API_KEY`가 없으면 OpenAI를 호출하지 않고 `not_configured`를 반환한다.
- 모델은 `OPENAI_MODEL || "gpt-5.4-mini"`를 사용한다.
- Responses API에 `input_text`와 `input_image`를 함께 보낸다.
- `text.format`의 `json_schema` Structured Outputs를 사용한다.

## JSON Schema

모델 응답은 다음 구조여야 한다.

```json
{
  "score": 0,
  "reason": "짧은 한국어 설명"
}
```

규칙:

- `score`는 정수 0~100.
- `reason`은 짧은 한국어 문장.
- 서버는 `zod`로 검증한다.
- score는 서버에서 다시 0~100으로 clamp한다.
- schema formatting을 사용할 수 없으면 JSON 텍스트 파싱 fallback을 사용한다.

## 프롬프트 기준

모델에는 다음 기준을 준다.

- 그림 실력이나 미완성 정도가 아니라 제시어와의 시각적 관련성을 평가한다.
- 추상적인 그림이라도 제시어를 알아볼 단서가 있으면 점수를 준다.
- 전혀 관련 없는 그림은 낮은 점수를 준다.
- 텍스트를 직접 쓴 경우에는 그림 단서보다 낮게 평가한다.
- 확신이 낮으면 중간 점수를 준다.

## 상태 값

AI 상태는 다음 중 하나다.

- `idle`: 아직 평가 전.
- `drawing_too_empty`: 그림이 너무 적음.
- `evaluating`: 평가 중.
- `scored`: 평가 성공.
- `failed`: 평가 실패.
- `not_configured`: API 키 없음.

## 라운드 종료와 늦은 응답

- 라운드 종료 직전 final 평가를 시도할 수 있다.
- final 평가는 최대 3초까지만 기다린다.
- 평가 응답이 도착했을 때 현재 방의 `roundId`와 요청 당시 `roundId`가 다르면 무시한다.
- AI 평가 성공이 1회 이상 있었고 `bestScore < 30`이면 출제자 보너스 5점을 지급하지 않는다.
- AI 평가 성공이 없으면 출제자 보너스 페널티를 적용하지 않는다.

## 테스트 기준

- API 키가 없으면 예외 없이 `not_configured`.
- 잘못된 data URL은 거부.
- 1.5MB 초과 payload는 거부.
- score가 범위를 벗어나면 clamp.
- JSON 파싱 실패 시 이전 점수 유지.
- OpenAI 오류가 게임 흐름을 막지 않음.
- 늦은 응답이 다음 라운드 상태를 바꾸지 않음.
