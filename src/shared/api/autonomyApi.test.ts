import { afterEach, describe, expect, it, vi } from "vitest";
import { autonomyApi } from "./autonomyApi";
import { setApiCsrfToken } from "./httpClient";

afterEach(() => { setApiCsrfToken(undefined); vi.unstubAllGlobals(); });

describe("authenticated Auto Mode mutations", () => {
  it.each([
    ["configure", "/api/projects/demo/autonomy", "PATCH", () => autonomyApi.configure("demo", { enabled: true })],
    ["roadmap", "/api/projects/demo/autonomy/roadmap", "POST", () => autonomyApi.importRoadmap("demo", { markdown: "# Plan" })],
    ["tasks", "/api/projects/demo/autonomy/tasks", "POST", () => autonomyApi.enqueueTask("demo", { instruction: "Build the next step" })],
    ["resume", "/api/projects/demo/autonomy/resume", "POST", () => autonomyApi.resume("demo")],
  ] as const)("sends session credentials and CSRF protection for %s", async (_operation, path, method, execute) => {
    setApiCsrfToken("session-csrf-regression");
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ data: { enabled: true }, meta: { requestId: "auto-test", timestamp: new Date().toISOString() } })));
    vi.stubGlobal("fetch", fetcher);
    await execute();
    expect(fetcher).toHaveBeenCalledWith(path, expect.objectContaining({
      method, credentials: "include", headers: expect.objectContaining({ "x-csrf-token": "session-csrf-regression" }),
    }));
  });
});
