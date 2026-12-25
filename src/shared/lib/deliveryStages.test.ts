import { describe, expect, it } from "vitest";
import { portfolioDeliveryStages, singleDeliveryStages } from "./deliveryStages";

describe("delivery line stages", () => {
  it("accounts for every delivery status exactly once", () => {
    const byStatus = { draft: 1, awaiting_approval: 2, approved: 1, executing: 3, validating: 1, pull_request_open: 2, merged: 1, verified: 4, released: 2, blocked: 1, failed: 1, cancelled: 2, superseded: 1 };
    const result = portfolioDeliveryStages(byStatus);
    const onLine = result.stages.reduce((sum, stage) => sum + (stage.count ?? 0), 0);
    expect(onLine + result.stuck + result.closed).toBe(result.total);
    expect(result.stages.find((stage) => stage.id === "execution")).toMatchObject({ count: 4, live: true });
    expect(result.stages.find((stage) => stage.id === "proven")).toMatchObject({ count: 6, live: false });
  });

  it("marks the current position of a single delivery", () => {
    const stages = singleDeliveryStages("validating");
    expect(stages.filter((stage) => stage.current).map((stage) => stage.id)).toEqual(["validation"]);
    expect(stages.slice(0, 2).every((stage) => stage.tone === "done")).toBe(true);
    expect(singleDeliveryStages("failed").find((stage) => stage.current)?.tone).toBe("signal");
  });

  it("marks only real execution as live; queue, merge and proof are waiting time", () => {
    const live = (status: Parameters<typeof singleDeliveryStages>[0]) => singleDeliveryStages(status).some((stage) => stage.live);
    expect((["executing", "validating"] as const).every(live)).toBe(true);
    expect((["draft", "awaiting_approval", "approved", "pull_request_open", "merged", "verified", "failed"] as const).some(live)).toBe(false);
    expect(portfolioDeliveryStages({ approved: 3, pull_request_open: 2 }).stages.some((stage) => stage.live)).toBe(false);
  });

  it("is not red while ProjectBrain recovers by itself", () => {
    expect(singleDeliveryStages("failed", "validation", true).find((stage) => stage.current)).toMatchObject({ id: "validation", tone: "system", live: false, marker: "herstelt" });
  });

  it("asks for a person only when the policy did", () => {
    const tone = (status: Parameters<typeof singleDeliveryStages>[0]) => singleDeliveryStages(status).find((stage) => stage.current)?.tone;
    expect(tone("awaiting_approval")).toBe("human");
    expect(tone("draft")).not.toBe("human");
  });
});
