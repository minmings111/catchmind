import { describe, expect, it } from "vitest";
import { AI_STATUSES, clampScore, evaluateDrawing, parseAiResult, validateImageDataUrl } from "../server/aiJudge.js";

const pngDataUrl = `data:image/png;base64,${Buffer.from("tiny").toString("base64")}`;

describe("ai judge", () => {
  it("validates PNG data URLs", () => {
    expect(validateImageDataUrl(pngDataUrl).ok).toBe(true);
    expect(validateImageDataUrl("data:image/jpeg;base64,abc").ok).toBe(false);
  });

  it("rejects oversized image payloads", () => {
    const large = `data:image/png;base64,${"a".repeat(1_500_001)}`;
    expect(validateImageDataUrl(large).ok).toBe(false);
  });

  it("clamps scores", () => {
    expect(clampScore(-10)).toBe(0);
    expect(clampScore(42.6)).toBe(43);
    expect(clampScore(110)).toBe(100);
  });

  it("parses structured AI results", () => {
    expect(parseAiResult('{"score":72,"reason":"사과처럼 보입니다."}')).toEqual({
      status: AI_STATUSES.SCORED,
      score: 72,
      reason: "사과처럼 보입니다.",
    });
  });

  it("returns not_configured without an API key", async () => {
    const result = await evaluateDrawing({
      prompt: "사과",
      imageDataUrl: pngDataUrl,
      apiKey: "",
    });
    expect(result.status).toBe(AI_STATUSES.NOT_CONFIGURED);
  });

  it("uses an injected client and validates the response", async () => {
    const client = {
      responses: {
        create: async () => ({ output_text: '{"score":88,"reason":"둥근 과일입니다."}' }),
      },
    };
    const result = await evaluateDrawing({
      prompt: "사과",
      imageDataUrl: pngDataUrl,
      client,
    });
    expect(result.status).toBe(AI_STATUSES.SCORED);
    expect(result.score).toBe(88);
  });
});
