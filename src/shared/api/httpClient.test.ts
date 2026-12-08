import { afterEach, describe, expect, it, vi } from "vitest";
import { httpClient } from "./httpClient";

afterEach(() => vi.unstubAllGlobals());

describe("HTTP client error envelopes", () => {
  it("surfaces the canonical login error instead of reading message from undefined", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      error: { code: "INVALID_CREDENTIALS", message: "Invalid username or password" },
      meta: { requestId: "req-login", timestamp: "2026-08-21T19:00:00.000Z" },
    }), { status: 401, headers: { "content-type": "application/json" } })));

    const request = httpClient.post("/api/auth/login", { username: "owner", password: "incorrect-password" });
    await expect(request).rejects.toMatchObject({
      name: "ApiError", code: "INVALID_CREDENTIALS", message: "Invalid username or password", statusCode: 401, requestId: "req-login",
    });
  });

  it("returns a stable contract error for a malformed non-success response", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ unexpected: true }), { status: 502, statusText: "Bad Gateway" })));
    await expect(httpClient.get("/api/test")).rejects.toMatchObject({
      code: "API_CONTRACT_VIOLATION", message: "The API response does not match the canonical envelope contract.", statusCode: 502,
    });
  });
});
