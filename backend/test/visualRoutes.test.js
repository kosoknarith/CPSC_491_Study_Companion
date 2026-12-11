import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";
import request from "supertest";
import express from "express";

import { generateClaudeResponse } from "../src/providers/claudeProvider.js";
import aiRoutes from "../src/routes/aiRoutes.js";
import { createVisualRouter } from "../src/routes/visualRoutes.js";

// SCRUM-249: Never call the live Claude API during automated tests.
vi.mock("../src/providers/claudeProvider.js", () => ({
  generateClaudeResponse: vi.fn(),
}));

const app = express();
app.use(express.json());
app.use("/api/ai", aiRoutes);

const ENDPOINT = "/api/ai/visual";
const VALID_PROMPT = "Explain the stages of the water cycle.";

function validVisual() {
  return {
    title: "The Water Cycle",
    description: "Water moves through four main stages.",
    nodes: [
      { id: "n1", label: "Evaporation" },
      { id: "n2", label: "Condensation" },
      { id: "n3", label: "Precipitation" },
      { id: "n4", label: "Collection" },
    ],
    edges: [
      { from: "n1", to: "n2" },
      { from: "n2", to: "n3" },
      { from: "n3", to: "n4" },
      { from: "n4", to: "n1" },
    ],
  };
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe("SCRUM-249: Visual Generation API", () => {
  // ========================================
  // SUCCESSFUL GENERATION
  // ========================================

  it("VIS-01: generates a valid educational diagram", async () => {
    const visual = validVisual();

    generateClaudeResponse.mockResolvedValue(
      JSON.stringify(visual)
    );

    const response = await request(app)
      .post(ENDPOINT)
      .send({ prompt: VALID_PROMPT });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ visual });

    expect(generateClaudeResponse).toHaveBeenCalledOnce();

    expect(generateClaudeResponse).toHaveBeenCalledWith(
      expect.stringContaining(VALID_PROMPT),
      2048,
      expect.objectContaining({
        timeout: 30000,
        maxRetries: 0,
        signal: expect.any(AbortSignal),
      })
    );
  });

  // ========================================
  // INPUT VALIDATION
  // ========================================

  it("VIS-02: rejects an empty prompt", async () => {
    const response = await request(app)
      .post(ENDPOINT)
      .send({ prompt: "" });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe(
      "A visual generation prompt is required."
    );

    expect(generateClaudeResponse).not.toHaveBeenCalled();
  });

  it("VIS-03: rejects a whitespace-only prompt", async () => {
    const response = await request(app)
      .post(ENDPOINT)
      .send({ prompt: "   " });

    expect(response.status).toBe(400);
    expect(generateClaudeResponse).not.toHaveBeenCalled();
  });

  it("VIS-04: rejects a missing prompt", async () => {
    const response = await request(app)
      .post(ENDPOINT)
      .send({});

    expect(response.status).toBe(400);
    expect(generateClaudeResponse).not.toHaveBeenCalled();
  });

  it("VIS-05: rejects a non-string prompt", async () => {
    const response = await request(app)
      .post(ENDPOINT)
      .send({ prompt: 12345 });

    expect(response.status).toBe(400);
    expect(generateClaudeResponse).not.toHaveBeenCalled();
  });

  it("VIS-06: rejects an oversized prompt", async () => {
    const response = await request(app)
      .post(ENDPOINT)
      .send({ prompt: "a".repeat(2001) });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe(
      "Prompt cannot exceed 2,000 characters."
    );

    expect(generateClaudeResponse).not.toHaveBeenCalled();
  });

  // ========================================
  // PROVIDER FAILURES AND TIMEOUTS
  // ========================================

  it("VIS-07: handles an AI provider failure", async () => {
    generateClaudeResponse.mockRejectedValue(
      new Error("Claude provider unavailable")
    );

    const response = await request(app)
      .post(ENDPOINT)
      .send({ prompt: VALID_PROMPT });

    expect(response.status).toBe(502);
    expect(response.body).toEqual({
      error: "Visual generation failed.",
    });

    expect(generateClaudeResponse).toHaveBeenCalledOnce();
  });

  it("VIS-08: enforces the generation deadline", async () => {
    const timeoutApp = express();

    timeoutApp.use(express.json());

    // Use a short deadline for repeatable automated testing.
    timeoutApp.use(
      ENDPOINT,
      createVisualRouter({ timeoutMs: 25 })
    );

    let providerSignal;

    generateClaudeResponse.mockImplementation(
      (_prompt, _maxTokens, options) => {
        providerSignal = options.signal;

        // Simulate a provider that never completes.
        return new Promise(() => {});
      }
    );

    const response = await request(timeoutApp)
      .post(ENDPOINT)
      .send({ prompt: VALID_PROMPT });

    expect(response.status).toBe(504);
    expect(response.body).toEqual({
      error: "Visual generation timed out.",
    });

    expect(generateClaudeResponse).toHaveBeenCalledOnce();
    expect(providerSignal.aborted).toBe(true);
  });

  // ========================================
  // MALFORMED PROVIDER RESPONSES
  // ========================================

  it("VIS-09: rejects malformed provider JSON", async () => {
    generateClaudeResponse.mockResolvedValue(
      "This is not valid JSON"
    );

    const response = await request(app)
      .post(ENDPOINT)
      .send({ prompt: VALID_PROMPT });

    expect(response.status).toBe(502);
    expect(response.body).toEqual({
      error: "AI returned an invalid visual.",
    });
  });

  it("VIS-10: rejects an empty provider response", async () => {
    generateClaudeResponse.mockResolvedValue("");

    const response = await request(app)
      .post(ENDPOINT)
      .send({ prompt: VALID_PROMPT });

    expect(response.status).toBe(502);
    expect(response.body.error).toBe(
      "AI returned an invalid visual."
    );
  });

  it("VIS-11: rejects missing required diagram fields", async () => {
    generateClaudeResponse.mockResolvedValue(
      JSON.stringify({
        title: "Incomplete diagram",
      })
    );

    const response = await request(app)
      .post(ENDPOINT)
      .send({ prompt: VALID_PROMPT });

    expect(response.status).toBe(502);
    expect(response.body.error).toBe(
      "AI returned an invalid visual."
    );
  });

  it("VIS-12: rejects duplicate node IDs", async () => {
    const visual = validVisual();

    visual.nodes[1].id = "n1";

    generateClaudeResponse.mockResolvedValue(
      JSON.stringify(visual)
    );

    const response = await request(app)
      .post(ENDPOINT)
      .send({ prompt: VALID_PROMPT });

    expect(response.status).toBe(502);
    expect(response.body.error).toBe(
      "AI returned an invalid visual."
    );
  });

  it("VIS-13: rejects invalid edge references", async () => {
    const visual = validVisual();

    visual.edges[0].to = "unknown-node";

    generateClaudeResponse.mockResolvedValue(
      JSON.stringify(visual)
    );

    const response = await request(app)
      .post(ENDPOINT)
      .send({ prompt: VALID_PROMPT });

    expect(response.status).toBe(502);
    expect(response.body.error).toBe(
      "AI returned an invalid visual."
    );
  });

  it("VIS-14: accepts valid Markdown-fenced JSON", async () => {
    const visual = validVisual();

    generateClaudeResponse.mockResolvedValue(
      "```json\n" + JSON.stringify(visual) + "\n```"
    );

    const response = await request(app)
      .post(ENDPOINT)
      .send({ prompt: VALID_PROMPT });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ visual });
  });

  it("VIS-15: handles an SDK timeout error", async () => {
    const timeoutError = new Error("Provider timed out");
    timeoutError.name = "APIConnectionTimeoutError";

    generateClaudeResponse.mockRejectedValue(timeoutError);

    const response = await request(app)
      .post(ENDPOINT)
      .send({ prompt: VALID_PROMPT });

    expect(response.status).toBe(504);
    expect(response.body).toEqual({
      error: "Visual generation timed out.",
    });
  });
});