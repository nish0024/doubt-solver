import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockGenerateContent = vi.fn();

vi.mock("@google/generative-ai", () => ({
  GoogleGenerativeAI: class {
    getGenerativeModel() {
      return { generateContent: mockGenerateContent };
    }
  },
}));

import handler from "./solve.js";

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe("POST /api/solve", () => {
  const originalKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    mockGenerateContent.mockReset();
    process.env.GEMINI_API_KEY = "test-key";
  });

  afterEach(() => {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  });

  it("returns 405 for non-POST requests", async () => {
    const res = createMockRes();
    await handler({ method: "GET", body: {} }, res);
    expect(res.statusCode).toBe(405);
  });

  it("returns 500 when GEMINI_API_KEY is missing", async () => {
    delete process.env.GEMINI_API_KEY;
    const res = createMockRes();
    await handler({ method: "POST", body: { image: "data:image/png;base64,abc" } }, res);
    expect(res.statusCode).toBe(500);
    expect(res.body.error).toContain("Missing API Key");
  });

  it("returns 400 when image is missing", async () => {
    const res = createMockRes();
    await handler({ method: "POST", body: {} }, res);
    expect(res.statusCode).toBe(400);
  });

  it("returns 500 when image is not a valid base64 data URL", async () => {
    const res = createMockRes();
    await handler({ method: "POST", body: { image: "not-a-data-url" } }, res);
    expect(res.statusCode).toBe(500);
  });

  it("returns 200 with parsed JSON solution when Gemini succeeds", async () => {
    const payload = {
      summaryHindi: "2 + 2 का जोड़ निकालें।",
      summaryEnglish: "Find the sum of 2 + 2.",
      steps: [
        {
          hindiText: "2 और 2 को जोड़ने पर 4 मिलता है।",
          englishText: "Adding 2 and 2 gives 4.",
          visualType: "math",
          visualData: { equation: "2 + 2 = 4" },
        },
      ],
    };
    mockGenerateContent.mockResolvedValue({
      response: { text: () => JSON.stringify(payload) },
    });

    const res = createMockRes();
    await handler(
      { method: "POST", body: { image: "data:image/png;base64,iVBORw0KGgo=" } },
      res
    );
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual(payload);
  });
});
