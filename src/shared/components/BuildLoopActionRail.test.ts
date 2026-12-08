import { describe, expect, it } from "vitest";
import { resolveBuildLoopRailStepStatus } from "@/shared/lib/buildLoopActionRailStatus";

describe("BuildLoopActionRail status derivation", () => {
  it("does not mark an earlier step ready just because a later page is active", () => {
    expect(resolveBuildLoopRailStepStatus({
      id: "current-state",
      activeStep: "build-loop",
      completed: false,
    })).toBe("blocked");
  });

  it("shows pending review work as next instead of ready", () => {
    expect(resolveBuildLoopRailStepStatus({
      id: "review-queue",
      activeStep: "build-loop",
      completed: false,
      hasPendingReview: true,
    })).toBe("next");
  });

  it("marks review ready only after accepted truth exists", () => {
    expect(resolveBuildLoopRailStepStatus({
      id: "review-queue",
      activeStep: "build-loop",
      completed: true,
      hasPendingReview: true,
    })).toBe("done");
  });
});
