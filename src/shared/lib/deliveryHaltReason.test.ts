import { describe, expect, it } from "vitest";
import { getDeliveryHaltReason } from "./deliveryHaltReason";

const pullRequest = { number: 13, url: "https://gitea.example/pr/13", title: "ci", state: "closed" };

describe("getDeliveryHaltReason", () => {
  it("says nothing about work that did not stop", () => {
    expect(getDeliveryHaltReason({ status: "executing" })).toBeUndefined();
  });

  it("names a pull request that was closed without merge", () => {
    expect(getDeliveryHaltReason({ status: "failed", pullRequest })).toMatchObject({ reason: "Pull request #13 is in Gitea gesloten zonder merge.", pullRequestUrl: pullRequest.url });
  });

  it("counts failed checks on the latest version", () => {
    const results = [{ command: "pnpm test", status: "failed" as const }, { command: "pnpm lint", status: "passed" as const }];
    expect(getDeliveryHaltReason({ status: "blocked" }, results)?.reason).toBe("1 controle mislukte op de laatste versie.");
  });

  it("admits when no cause was recorded", () => {
    expect(getDeliveryHaltReason({ status: "failed", pullRequest: { ...pullRequest, state: "open" } })?.reason).toBe("ProjectBrain heeft geen oorzaak vastgelegd voor deze stop.");
  });
});
