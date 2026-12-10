import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";

import express from "express";
import request from "supertest";

import { requireAuth } from "../src/middleware/requireAuth.js";
import { createUserSupabaseClient } from "../src/config/supabase.js";
import savedVisualRoutes from "../src/routes/savedVisualRoutes.js";

vi.mock("../src/middleware/requireAuth.js", () => ({
  requireAuth: vi.fn(),
}));

vi.mock("../src/config/supabase.js", () => ({
  createUserSupabaseClient: vi.fn(),
}));

const app = express();

app.use(express.json());
app.use("/api/visuals", savedVisualRoutes);

app.use((_error, _req, res, _next) => {
  res.status(500).json({
    error: "Unexpected server error.",
  });
});

const ENDPOINT = "/api/visuals";
const USER_ID = "test-user-123";
const ACCESS_TOKEN = "mock-access-token";

const visual = {
  title: "The Water Cycle",
  description: "Water moves through a continuous cycle.",
  nodes: [
    { id: "n1", label: "Evaporation" },
    { id: "n2", label: "Condensation" },
  ],
  edges: [
    { from: "n1", to: "n2" },
  ],
};

const payload = {
  prompt: "Explain the water cycle.",
  visual,
};

const savedRecord = {
  id: "visual-test-123",
  created_at: "2026-12-09T12:00:00Z",
};

let fromMock;
let insertMock;
let singleMock;
let selectMock;
let eqMock;
let orderMock;
let limitMock;

beforeEach(() => {
  vi.resetAllMocks();

  requireAuth.mockImplementation((req, _res, next) => {
    req.user = { id: USER_ID };
    req.accessToken = ACCESS_TOKEN;
    next();
  });

  singleMock = vi.fn().mockResolvedValue({
    data: savedRecord,
    error: null,
  });

  insertMock = vi.fn().mockReturnValue({
    select: vi.fn().mockReturnValue({
      single: singleMock,
    }),
  });

  limitMock = vi.fn().mockResolvedValue({
    data: [
      {
        ...savedRecord,
        prompt: payload.prompt,
        visual_data: visual,
      },
    ],
    error: null,
  });

  orderMock = vi.fn().mockReturnValue({
    limit: limitMock,
  });

  eqMock = vi.fn().mockReturnValue({
    order: orderMock,
  });

  selectMock = vi.fn().mockReturnValue({
    eq: eqMock,
  });

  fromMock = vi.fn().mockReturnValue({
    insert: insertMock,
    select: selectMock,
  });

  createUserSupabaseClient.mockReturnValue({
    from: fromMock,
  });
});

describe("SCRUM-249: Saved Visual API", () => {
  it("VIS-21: saves a valid visual", async () => {
    const response = await request(app)
      .post(ENDPOINT)
      .send(payload);

    expect(response.status).toBe(201);

    expect(response.body).toEqual({
      id: savedRecord.id,
      createdAt: savedRecord.created_at,
      message: "Visual saved successfully.",
    });
  });

  it("VIS-22: rejects an empty prompt", async () => {
    const response = await request(app)
      .post(ENDPOINT)
      .send({ ...payload, prompt: "   " });

    expect(response.status).toBe(400);
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("VIS-23: rejects an invalid visual", async () => {
    const response = await request(app)
      .post(ENDPOINT)
      .send({
        ...payload,
        visual: { title: "Invalid diagram" },
      });

    expect(response.status).toBe(400);
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("VIS-24: uses the authenticated owner", async () => {
    const response = await request(app)
      .post(ENDPOINT)
      .send({
        ...payload,
        user_id: "another-user",
      });

    expect(response.status).toBe(201);

    expect(createUserSupabaseClient)
      .toHaveBeenCalledWith(ACCESS_TOKEN);

    expect(fromMock)
      .toHaveBeenCalledWith("generated_visuals");

    expect(insertMock).toHaveBeenCalledWith({
      user_id: USER_ID,
      prompt: payload.prompt,
      visual_data: visual,
    });
  });

  it("VIS-25: rejects unauthenticated saving", async () => {
    requireAuth.mockImplementationOnce((_req, res) => {
      res.status(401).json({
        error: "Authentication required.",
      });
    });

    const response = await request(app)
      .post(ENDPOINT)
      .send(payload);

    expect(response.status).toBe(401);
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("VIS-26: handles database insert failures", async () => {
    singleMock.mockResolvedValueOnce({
      data: null,
      error: { message: "Database unavailable" },
    });

    const response = await request(app)
      .post(ENDPOINT)
      .send(payload);

    expect(response.status).toBe(500);

    expect(response.body.error).toBe(
      "Unable to save visual."
    );
  });

  it("VIS-27: retrieves saved visuals", async () => {
    const response = await request(app)
      .get(ENDPOINT);

    expect(response.status).toBe(200);

    expect(response.body.visuals).toEqual([
      {
        id: savedRecord.id,
        prompt: payload.prompt,
        visual,
        createdAt: savedRecord.created_at,
      },
    ]);

    expect(response.headers["cache-control"])
      .toBe("no-store");
  });

  it("VIS-28: filters retrieval by authenticated owner", async () => {
    const response = await request(app)
      .get(ENDPOINT);

    expect(response.status).toBe(200);

    expect(eqMock).toHaveBeenCalledWith(
      "user_id",
      USER_ID
    );

    expect(orderMock).toHaveBeenCalledWith(
      "created_at",
      { ascending: false }
    );

    expect(limitMock).toHaveBeenCalledWith(15);
  });

  it("VIS-29: returns an empty history", async () => {
    limitMock.mockResolvedValueOnce({
      data: [],
      error: null,
    });

    const response = await request(app)
      .get(ENDPOINT);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ visuals: [] });
  });

  it("VIS-30: rejects unauthenticated retrieval", async () => {
    requireAuth.mockImplementationOnce((_req, res) => {
      res.status(401).json({
        error: "Authentication required.",
      });
    });

    const response = await request(app)
      .get(ENDPOINT);

    expect(response.status).toBe(401);
    expect(fromMock).not.toHaveBeenCalled();
  });

  it("VIS-31: handles database retrieval failures", async () => {
    limitMock.mockResolvedValueOnce({
      data: null,
      error: { message: "Database unavailable" },
    });

    const response = await request(app)
      .get(ENDPOINT);

    expect(response.status).toBe(500);

    expect(response.body.error).toBe(
      "Unable to retrieve visuals."
    );
  });
});