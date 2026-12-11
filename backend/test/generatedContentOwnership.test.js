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
  userClientMock,
  generateMock,
} = vi.hoisted(() => ({
  getUserMock: vi.fn(),
  refreshSessionMock: vi.fn(),
  userClientMock: vi.fn(),
  generateMock: vi.fn(),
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

const USER_A = {
  id: "student-a",
  token: "token-a",
};

const USER_B = {
  id: "student-b",
  token: "token-b",
};

const CREATED_AT = "2026-12-10T12:00:00Z";

const VISUAL_A = {
  title: "Binary Search",
  description: "Divide a sorted search interval.",
  nodes: [
    { id: "n1", label: "Sorted array" },
    { id: "n2", label: "Divide interval" },
  ],
  edges: [
    { from: "n1", to: "n2" },
  ],
};

const VISUAL_B = {
  title: "Water Cycle",
  description: "Water moves through a cycle.",
  nodes: [
    { id: "n1", label: "Evaporation" },
    { id: "n2", label: "Condensation" },
  ],
  edges: [
    { from: "n1", to: "n2" },
  ],
};

const SUMMARY_PAYLOAD = {
  sourceText: "Binary search divides a sorted array.",
  summary: "Binary search runs in logarithmic time.",
};

const VISUAL_PAYLOAD = {
  prompt: "Explain binary search.",
  visual: VISUAL_A,
};

// Simulated database containing records from both users.
const SUMMARY_ROWS = [
  {
    id: "summary-a",
    user_id: USER_A.id,
    source_text: "User A study notes.",
    summary_text: "User A private summary.",
    created_at: CREATED_AT,
  },
  {
    id: "summary-b",
    user_id: USER_B.id,
    source_text: "User B study notes.",
    summary_text: "User B private summary.",
    created_at: CREATED_AT,
  },
];

const VISUAL_ROWS = [
  {
    id: "visual-a",
    user_id: USER_A.id,
    prompt: "User A visual prompt.",
    visual_data: VISUAL_A,
    created_at: CREATED_AT,
  },
  {
    id: "visual-b",
    user_id: USER_B.id,
    prompt: "User B visual prompt.",
    visual_data: VISUAL_B,
    created_at: CREATED_AT,
  },
];

const fromMock = vi.fn();
const insertMock = vi.fn();
const selectMock = vi.fn();
const eqMock = vi.fn();
const orderMock = vi.fn();
const limitMock = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();

  // Simulate Supabase Auth validating access tokens.
  getUserMock.mockImplementation(async (token) => {
    const user = [USER_A, USER_B].find(
      (item) => item.token === token
    );

    if (!user) {
      return {
        data: { user: null },
        error: new Error("Invalid access token"),
      };
    }

    return {
      data: {
        user: { id: user.id },
      },
      error: null,
    };
  });

  refreshSessionMock.mockResolvedValue({
    data: {
      user: null,
      session: null,
    },
    error: new Error("Invalid refresh token"),
  });

  // Simulate successful database insertion.
  insertMock.mockImplementation(() => ({
    select: () => ({
      single: async () => ({
        data: {
          id: "saved-record",
          created_at: CREATED_AT,
        },
        error: null,
      }),
    }),
  }));

  // Simulate database filtering based on the actual
  // ownership filter supplied by the application.
  fromMock.mockImplementation((table) => {
    const rows =
      table === "generated_summaries"
        ? SUMMARY_ROWS
        : table === "generated_visuals"
          ? VISUAL_ROWS
          : null;

    if (!rows) {
      throw new Error(`Unexpected table: ${table}`);
    }

    return {
      insert: insertMock,

      select: (columns) => {
        selectMock(columns);

        return {
          eq: (column, value) => {
            eqMock(column, value);

            const filtered = rows.filter(
              (row) => row[column] === value
            );

            return {
              order: (...args) => {
                orderMock(...args);

                return {
                  limit: async (count) => {
                    limitMock(count);

                    return {
                      data: filtered.slice(0, count),
                      error: null,
                    };
                  },
                };
              },
            };
          },
        };
      },
    };
  });

  userClientMock.mockReturnValue({
    from: fromMock,
  });
});

describe("SCRUM-256: Generated content ownership", () => {
  it("OWN-09A: ignores forged summary owner IDs", async () => {
    const response = await request(app)
      .post("/api/summaries")
      .set(
        "Cookie",
        `asc_access_token=${USER_A.token}`
      )
      .send({
        ...SUMMARY_PAYLOAD,
        user_id: USER_B.id,
        userId: USER_B.id,
      });

    expect(response.status).toBe(201);

    expect(response.headers["cache-control"])
      .toBe("no-store");

    expect(userClientMock)
      .toHaveBeenCalledWith(USER_A.token);

    expect(fromMock)
      .toHaveBeenCalledWith("generated_summaries");

    expect(insertMock).toHaveBeenCalledWith({
      user_id: USER_A.id,
      source_text: SUMMARY_PAYLOAD.sourceText,
      summary_text: SUMMARY_PAYLOAD.summary,
    });
  });

  it("OWN-09B: assigns summaries to authenticated user B", async () => {
    const response = await request(app)
      .post("/api/summaries")
      .set(
        "Cookie",
        `asc_access_token=${USER_B.token}`
      )
      .send(SUMMARY_PAYLOAD);

    expect(response.status).toBe(201);

    expect(response.headers["cache-control"])
      .toBe("no-store");

    expect(userClientMock)
      .toHaveBeenCalledWith(USER_B.token);

    expect(insertMock).toHaveBeenCalledWith({
      user_id: USER_B.id,
      source_text: SUMMARY_PAYLOAD.sourceText,
      summary_text: SUMMARY_PAYLOAD.summary,
    });
  });

  it("OWN-10A: ignores forged visual owner IDs", async () => {
    const response = await request(app)
      .post("/api/visuals")
      .set(
        "Cookie",
        `asc_access_token=${USER_A.token}`
      )
      .send({
        ...VISUAL_PAYLOAD,
        user_id: USER_B.id,
        userId: USER_B.id,
      });

    expect(response.status).toBe(201);

    expect(userClientMock)
      .toHaveBeenCalledWith(USER_A.token);

    expect(fromMock)
      .toHaveBeenCalledWith("generated_visuals");

    expect(insertMock).toHaveBeenCalledWith({
      user_id: USER_A.id,
      prompt: VISUAL_PAYLOAD.prompt,
      visual_data: VISUAL_A,
    });
  });

  it("OWN-10B: assigns visuals to authenticated user B", async () => {
    const response = await request(app)
      .post("/api/visuals")
      .set(
        "Cookie",
        `asc_access_token=${USER_B.token}`
      )
      .send(VISUAL_PAYLOAD);

    expect(response.status).toBe(201);

    expect(userClientMock)
      .toHaveBeenCalledWith(USER_B.token);

    expect(insertMock).toHaveBeenCalledWith({
      user_id: USER_B.id,
      prompt: VISUAL_PAYLOAD.prompt,
      visual_data: VISUAL_A,
    });
  });

  it.each([
    ["OWN-11A", USER_A, USER_B, "summary-a"],
    ["OWN-11B", USER_B, USER_A, "summary-b"],
  ])(
    "%s: retrieves only the authenticated user's summaries",
    async (_id, owner, otherUser, expectedId) => {
      const response = await request(app)
        .get("/api/summaries")
        .query({
          user_id: otherUser.id,
          userId: otherUser.id,
        })
        .set(
          "Cookie",
          `asc_access_token=${owner.token}`
        );

      expect(response.status).toBe(200);

      expect(response.headers["cache-control"])
        .toBe("no-store");

      expect(userClientMock)
        .toHaveBeenCalledWith(owner.token);

      expect(fromMock)
        .toHaveBeenCalledWith("generated_summaries");

      expect(eqMock).toHaveBeenCalledWith(
        "user_id",
        owner.id
      );

      const expectedRow = SUMMARY_ROWS.find(
        (row) => row.id === expectedId
      );

      expect(response.body.summaries).toEqual([
        {
          id: expectedRow.id,
          sourceText: expectedRow.source_text,
          summary: expectedRow.summary_text,
          createdAt: expectedRow.created_at,
        },
      ]);

      expect(orderMock).toHaveBeenCalledWith(
        "created_at",
        { ascending: false }
      );

      expect(limitMock).toHaveBeenCalledWith(15);
    }
  );

  it.each([
    ["OWN-12A", USER_A, USER_B, "visual-a"],
    ["OWN-12B", USER_B, USER_A, "visual-b"],
  ])(
    "%s: retrieves only the authenticated user's visuals",
    async (_id, owner, otherUser, expectedId) => {
      const response = await request(app)
        .get("/api/visuals")
        .query({
          user_id: otherUser.id,
          userId: otherUser.id,
        })
        .set(
          "Cookie",
          `asc_access_token=${owner.token}`
        );

      expect(response.status).toBe(200);

      expect(userClientMock)
        .toHaveBeenCalledWith(owner.token);

      expect(fromMock)
        .toHaveBeenCalledWith("generated_visuals");

      expect(eqMock).toHaveBeenCalledWith(
        "user_id",
        owner.id
      );

      const expectedRow = VISUAL_ROWS.find(
        (row) => row.id === expectedId
      );

      expect(response.body.visuals).toEqual([
        {
          id: expectedRow.id,
          prompt: expectedRow.prompt,
          visual: expectedRow.visual_data,
          createdAt: expectedRow.created_at,
        },
      ]);

      expect(response.headers["cache-control"])
        .toBe("no-store");
    }
  );

  it("OWN-12C: uses refreshed identity and access token", async () => {
    refreshSessionMock.mockResolvedValue({
      data: {
        user: {
          id: USER_B.id,
        },
        session: {
          access_token: "refreshed-token-b",
          refresh_token: "new-refresh-token-b",
          expires_in: 3600,
        },
      },
      error: null,
    });

    const response = await request(app)
      .get("/api/visuals")
      .set(
        "Cookie",
        "asc_access_token=expired; asc_refresh_token=valid-refresh-b"
      );

    expect(response.status).toBe(200);

    expect(getUserMock)
      .toHaveBeenCalledWith("expired");

    expect(refreshSessionMock)
      .toHaveBeenCalledWith({
        refresh_token: "valid-refresh-b",
      });

    expect(userClientMock)
      .toHaveBeenCalledWith("refreshed-token-b");

    expect(userClientMock)
      .not.toHaveBeenCalledWith("expired");

    expect(eqMock).toHaveBeenCalledWith(
      "user_id",
      USER_B.id
    );

    expect(response.body.visuals).toEqual([
      {
        id: "visual-b",
        prompt: "User B visual prompt.",
        visual: VISUAL_B,
        createdAt: CREATED_AT,
      },
    ]);
  });
});