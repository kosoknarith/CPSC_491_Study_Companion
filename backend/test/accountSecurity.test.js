import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

const supabase = vi.hoisted(() => ({
  getUser: vi.fn(),
  signInWithPassword: vi.fn(),
  createUserClient: vi.fn(),
}));

vi.mock("../src/config/supabase.js", () => ({
  createSupabaseClient: () => ({
    auth: {
      getUser: supabase.getUser,
      signInWithPassword: supabase.signInWithPassword,
    },
  }),
  createUserSupabaseClient: supabase.createUserClient,
}));

import { createApp } from "../src/app.js";

const app = createApp();
const account = {
  id: "user-a",
  email: "student@example.com",
  user_metadata: { display_name: "Study User" },
};
const accessToken = "test-access-token";
const accountCookie = `asc_access_token=${accessToken}`;
const passwordChange = {
  currentPassword: "oldPassword!123",
  newPassword: "newPassword!456",
  confirmPassword: "newPassword!456",
};
const fetchMock = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  supabase.getUser.mockImplementation(async (token) => {
    if (token === accessToken) return { data: { user: account }, error: null };
    return { data: { user: null }, error: new Error("Invalid access token") };
  });
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "test-key");
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("SCRUM-315 account settings security", () => {
  it("rejects account settings changes without a valid session", async () => {
    await request(app).patch("/api/account/password").send(passwordChange)
      .expect(401, { error: "Authentication required." });
    await request(app).patch("/api/account").set("Cookie", "asc_access_token=invalid")
      .send({ theme: "dark" }).expect(401, { error: "Authentication required." });

    expect(supabase.getUser).toHaveBeenCalledExactlyOnceWith("invalid");
    expect(supabase.signInWithPassword).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not sign or delete an avatar owned by another account", async () => {
    supabase.getUser.mockResolvedValue({
      data: { user: { ...account, user_metadata: { ...account.user_metadata, avatar_path: "user-b/avatar.png" } } },
      error: null,
    });
    const clearedMetadata = { ...account.user_metadata, avatar_path: null };
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ ...account, user_metadata: clearedMetadata }),
    });

    const profile = await request(app).get("/api/account").set("Cookie", accountCookie).expect(200);
    expect(profile.body.user).toMatchObject({ id: account.id, avatarUrl: null });

    const updated = await request(app).delete("/api/account/avatar").set("Cookie", accountCookie).expect(200);
    expect(updated.body.user).toMatchObject({ id: account.id, avatarUrl: null });
    expect(supabase.createUserClient).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, options] = fetchMock.mock.calls[0];
    expect(options.headers.Authorization).toBe(`Bearer ${accessToken}`);
    expect(JSON.parse(options.body)).toEqual({ data: clearedMetadata });
  });

  it("rejects a new password over 128 characters before verifying credentials", async () => {
    const longPassword = "a".repeat(129);
    await request(app).patch("/api/account/password").set("Cookie", accountCookie)
      .send({ ...passwordChange, newPassword: longPassword, confirmPassword: longPassword })
      .expect(400, { error: "New password must contain 8–128 characters." });

    expect(supabase.signInWithPassword).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a malformed new email before verifying credentials", async () => {
    await request(app).post("/api/account/email").set("Cookie", accountCookie)
      .send({ email: "invalid-email", currentPassword: passwordChange.currentPassword })
      .expect(400, { error: "Enter a valid email address." });

    expect(supabase.signInWithPassword).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts a new password on fresh login and rejects the previous password", async () => {
    let storedPassword = passwordChange.currentPassword;
    const session = { access_token: accessToken, refresh_token: "test-refresh-token", expires_in: 3600 };
    supabase.signInWithPassword.mockImplementation(async ({ email, password }) => {
      if (email === account.email && password === storedPassword) {
        return { data: { user: account, session }, error: null };
      }
      return { data: null, error: new Error("Invalid login credentials") };
    });
    fetchMock.mockImplementation(async (_url, { body }) => {
      storedPassword = JSON.parse(body).password;
      return { ok: true };
    });

    const browser = request.agent(app);
    await browser.post("/api/auth/login").send({ email: account.email, password: passwordChange.currentPassword })
      .expect(200);
    await browser.patch("/api/account/password").send(passwordChange)
      .expect(200, { message: "Password updated successfully." });

    await request(app).post("/api/auth/login").send({ email: account.email, password: passwordChange.currentPassword })
      .expect(401, { error: "Invalid email or password." });
    const freshBrowser = request.agent(app);
    await freshBrowser.post("/api/auth/login").send({ email: account.email, password: passwordChange.newPassword })
      .expect(200);
    const profile = await freshBrowser.get("/api/account").expect(200);
    expect(profile.body.user.id).toBe(account.id);
  });
});
