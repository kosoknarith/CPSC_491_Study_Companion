import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import request from "supertest";

const {
  getUserMock,
  refreshSessionMock,
  generateMock,
  userClientMock,
} = vi.hoisted(() => ({
  getUserMock: vi.fn(),
  refreshSessionMock: vi.fn(),
  generateMock: vi.fn(),
  userClientMock: vi.fn(),
}));

// Mock external services, not authentication middleware.
vi.mock("../src/config/supabase.js", () => ({
  createSupabaseClient: () => ({
    auth: {
      getUser: getUserMock,
      refreshSession: refreshSessionMock,
    },
  }),

  createUserSupabaseClient: userClientMock,
}));

vi.mock("../src/providers/claudeProvider.js", () => ({
  generateClaudeResponse: generateMock,
}));

import { createApp } from "../src/app.js";

const app = createApp();

const USER = {
  id: "student-a",
};

const SUMMARY_PAYLOAD = {
  sourceText: "Binary search divides a sorted array.",
  summary: "Binary search runs in logarithmic time.",
};

const VISUAL = {
  title: "Binary Search",
  description: "Repeatedly divide the search interval.",
  nodes: [
    { id: "n1", label: "Sorted array" },
    { id: "n2", label: "Divide search interval" },
  ],
  edges: [
    { from: "n1", to: "n2" },
  ],
};

const VISUAL_PAYLOAD = {
  prompt: "Explain binary search.",
  visual: VISUAL,
};

beforeEach(() => {
  vi.resetAllMocks();

  getUserMock.mockResolvedValue({
    data: { user: null },
    error: new Error("Invalid access token"),
  });

  refreshSessionMock.mockResolvedValue({
    data: {
      user: null,
      session: null,
    },
    error: new Error("Invalid refresh token"),
  });

  generateMock.mockResolvedValue(
    "Generated summary."
  );
});

describe("SCRUM-256: Generated content authentication", () => {
  it.each([
    [
      "OWN-01",
      "POST",
      "/api/ai/summarize",
      { notes: "Explain binary search." },
    ],
    [
      "OWN-02",
      "POST",
      "/api/ai/visual",
      { prompt: VISUAL_PAYLOAD.prompt },
    ],
    [
      "OWN-03",
      "POST",
      "/api/summaries",
      SUMMARY_PAYLOAD,
    ],
    [
      "OWN-04",
      "GET",
      "/api/summaries",
      null,
    ],
    [
      "OWN-05",
      "POST",
      "/api/visuals",
      VISUAL_PAYLOAD,
    ],
    [
      "OWN-06",
      "GET",
      "/api/visuals",
      null,
    ],
  ])(
    "%s: rejects anonymous %s %s",
    async (_id, method, endpoint, payload) => {
      const call =
        method === "POST"
          ? request(app).post(endpoint).send(payload)
          : request(app).get(endpoint);

      const response = await call;

      expect(response.status).toBe(401);

      expect(response.body.error).toBe(
        "Authentication required."
      );

      expect(generateMock).not.toHaveBeenCalled();

      expect(userClientMock).not.toHaveBeenCalled();

      expect(getUserMock).not.toHaveBeenCalled();

      expect(refreshSessionMock)
        .not.toHaveBeenCalled();
    }
  );

  it("OWN-07A: rejects an invalid access token", async () => {
    const response = await request(app)
      .post("/api/ai/visual")
      .set("Cookie", "asc_access_token=invalid")
      .send({ prompt: VISUAL_PAYLOAD.prompt });

    expect(response.status).toBe(401);

    expect(getUserMock)
      .toHaveBeenCalledWith("invalid");

    expect(generateMock).not.toHaveBeenCalled();

    expect(userClientMock).not.toHaveBeenCalled();
  });

  it("OWN-07B: rejects invalid access and refresh tokens", async () => {
    const response = await request(app)
      .get("/api/summaries")
      .set(
        "Cookie",
        "asc_access_token=expired; asc_refresh_token=invalid"
      );

    expect(response.status).toBe(401);

    expect(getUserMock)
      .toHaveBeenCalledWith("expired");

    expect(refreshSessionMock)
      .toHaveBeenCalledWith({
        refresh_token: "invalid",
      });

    expect(userClientMock).not.toHaveBeenCalled();

    expect(generateMock).not.toHaveBeenCalled();
  });

  it("OWN-08A: allows authenticated summary generation", async () => {
    getUserMock.mockResolvedValue({
      data: { user: USER },
      error: null,
    });

    const response = await request(app)
      .post("/api/ai/summarize")
      .set("Cookie", "asc_access_token=valid")
      .send({ notes: "Explain binary search." });

    expect(response.status).toBe(200);

    expect(response.body.summary).toBe(
      "Generated summary."
    );

    expect(getUserMock)
      .toHaveBeenCalledWith("valid");

    expect(generateMock)
      .toHaveBeenCalledTimes(1);

    expect(refreshSessionMock)
      .not.toHaveBeenCalled();
  });

  it("OWN-08B: allows authenticated visual generation", async () => {
    getUserMock.mockResolvedValue({
      data: { user: USER },
      error: null,
    });

    generateMock.mockResolvedValue(
      JSON.stringify(VISUAL)
    );

    const response = await request(app)
      .post("/api/ai/visual")
      .set("Cookie", "asc_access_token=valid")
      .send({ prompt: VISUAL_PAYLOAD.prompt });

    expect(response.status).toBe(200);

    expect(response.body.visual).toEqual(VISUAL);

    expect(getUserMock)
      .toHaveBeenCalledWith("valid");

    expect(generateMock)
      .toHaveBeenCalledTimes(1);
  });

  it("OWN-08C: allows generation after successful session refresh", async () => {
    refreshSessionMock.mockResolvedValue({
      data: {
        user: USER,
        session: {
          access_token: "refreshed-access-token",
          refresh_token: "refreshed-refresh-token",
          expires_in: 3600,
        },
      },
      error: null,
    });

    generateMock.mockResolvedValue(
      JSON.stringify(VISUAL)
    );

    const response = await request(app)
      .post("/api/ai/visual")
      .set(
        "Cookie",
        "asc_access_token=expired; asc_refresh_token=valid-refresh"
      )
      .send({ prompt: VISUAL_PAYLOAD.prompt });

    expect(response.status).toBe(200);

    expect(response.body.visual).toEqual(VISUAL);

    expect(refreshSessionMock)
      .toHaveBeenCalledWith({
        refresh_token: "valid-refresh",
      });

    expect(generateMock)
      .toHaveBeenCalledTimes(1);

    const cookies =
      response.headers["set-cookie"] || [];

    expect(cookies).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          "asc_access_token=refreshed-access-token"
        ),
        expect.stringContaining(
          "asc_refresh_token=refreshed-refresh-token"
        ),
      ])
    );

    expect(
      cookies.every((cookie) =>
        cookie.includes("HttpOnly")
      )
    ).toBe(true);
  });
});