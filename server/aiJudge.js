import OpenAI from "openai";
import { z } from "zod";

export const AI_STATUSES = {
  IDLE: "idle",
  TOO_EMPTY: "drawing_too_empty",
  EVALUATING: "evaluating",
  SCORED: "scored",
  FAILED: "failed",
  NOT_CONFIGURED: "not_configured",
};

const resultSchema = z.object({
  score: z.number().min(0).max(100),
  reason: z.string().min(1).max(80),
});

export function clampScore(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function validateImageDataUrl(imageDataUrl) {
  if (!imageDataUrl || typeof imageDataUrl !== "string") {
    return { ok: false, reason: "이미지가 없습니다." };
  }
  if (imageDataUrl.length > 1_500_000) {
    return { ok: false, reason: "이미지가 너무 큽니다." };
  }
  if (!imageDataUrl.startsWith("data:image/png;base64,")) {
    return { ok: false, reason: "PNG data URL만 사용할 수 있습니다." };
  }
  return { ok: true };
}

export function parseAiResult(raw) {
  const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
  const validated = resultSchema.parse(parsed);
  return {
    status: AI_STATUSES.SCORED,
    score: clampScore(validated.score),
    reason: validated.reason,
  };
}

function extractOutputText(response) {
  if (typeof response.output_text === "string") return response.output_text;
  const message = response.output?.find((item) => item.type === "message");
  const content = message?.content?.find((item) => item.type === "output_text");
  return content?.text ?? "";
}

export async function evaluateDrawing({
  prompt,
  imageDataUrl,
  apiKey = process.env.OPENAI_API_KEY,
  model = process.env.OPENAI_MODEL || "gpt-5.4-mini",
  client,
  timeoutMs = 12000,
} = {}) {
  const validation = validateImageDataUrl(imageDataUrl);
  if (!validation.ok) {
    return { status: AI_STATUSES.FAILED, score: null, reason: validation.reason };
  }
  if (!apiKey && !client) {
    return {
      status: AI_STATUSES.NOT_CONFIGURED,
      score: null,
      reason: "AI 키가 설정되지 않았습니다.",
    };
  }

  const openai = client ?? new OpenAI({ apiKey });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await openai.responses.create(
      {
        model,
        input: [
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text:
                  "너는 그림 맞히기 게임의 보조 심판이다. " +
                  `제시어는 "${prompt}"이다. ` +
                  "그림이 제시어와 시각적으로 얼마나 관련 있는지 평가하라. " +
                  "그림 실력보다 제시어를 알아볼 단서가 있는지를 본다. " +
                  "텍스트를 직접 쓴 경우에는 낮게 평가한다.",
              },
              { type: "input_image", image_url: imageDataUrl, detail: "low" },
            ],
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "drawing_similarity",
            strict: true,
            schema: {
              type: "object",
              additionalProperties: false,
              properties: {
                score: {
                  type: "number",
                  minimum: 0,
                  maximum: 100,
                },
                reason: {
                  type: "string",
                  maxLength: 80,
                },
              },
              required: ["score", "reason"],
            },
          },
        },
      },
      { signal: controller.signal },
    );

    return parseAiResult(extractOutputText(response));
  } catch {
    return {
      status: AI_STATUSES.FAILED,
      score: null,
      reason: "AI 평가에 실패했습니다.",
    };
  } finally {
    clearTimeout(timeout);
  }
}
