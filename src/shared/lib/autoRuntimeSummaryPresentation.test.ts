import { describe, expect, it } from "vitest";
import type { AutonomyProjectRuntime, PortfolioRuntime } from "@/shared/api/portfolioTypes";
import { isAutoProjectExecutionConfirmed, isAutoRuntimeSnapshotCurrent, presentAutoRuntimeProject } from "./autoRuntimeSummaryPresentation";

const now = Date.parse("2026-09-09T12:00:00Z");
const project: AutonomyProjectRuntime = {
  projectId: "p", projectSlug: "p", projectName: "P", enabled: true, status: "running",
  lifecycle: "running",
  pendingWorkCount: 3, completedWorkCount: 0, maxWorkItemsPerRun: 5, maxRunMinutes: 45,
  activeWorkKind: "implement", activeRunId: "run-1", executorRunId: "run-1", executorStatus: "working",
  executorLastSeenAt: "2026-09-09T11:59:00Z", leaseExpiresAt: "2026-09-09T12:20:00Z", stalled: false,
};
const runtime = { availability: "live", generatedAt: "2026-09-09T12:00:00Z" } as PortfolioRuntime;

describe("Auto runtime truthfulness", () => {
  it("confirms only a fresh live snapshot with matching working executor and valid claim", () => {
    expect(isAutoProjectExecutionConfirmed(project, runtime, now)).toBe(true);
    expect(presentAutoRuntimeProject(project, true).label).toBe("Uitvoering bevestigd");
  });
  it.each([
    { enabled: false }, { status: "off" }, { executorStatus: "idle" }, { executorStatus: "stale" },
    { executorStatus: "degraded" }, { activeRunId: undefined }, { executorRunId: "different" },
    { activeWorkKind: undefined }, { leaseExpiresAt: "2026-09-09T12:00:00Z" },
    { leaseExpiresAt: "invalid" }, { executorLastSeenAt: undefined }, { executorLastSeenAt: "2026-09-09T13:00:00Z" },
  ] as Partial<AutonomyProjectRuntime>[])("does not count unconfirmed execution: %o", (change) => {
    expect(isAutoProjectExecutionConfirmed({ ...project, ...change }, runtime, now)).toBe(false);
  });
  it.each([
    { availability: "unavailable" }, { availability: "stale" }, { generatedAt: "2026-09-09T11:57:59Z" },
    { generatedAt: "invalid" }, { generatedAt: "2026-09-09T12:01:00Z" },
  ] as Partial<PortfolioRuntime>[])("does not claim live execution on unknown or old snapshots: %o", (change) => {
    expect(isAutoRuntimeSnapshotCurrent({ ...runtime, ...change }, now)).toBe(false);
    expect(isAutoProjectExecutionConfirmed(project, { ...runtime, ...change }, now)).toBe(false);
  });
  it("presents an unconfirmed claim as unconfirmed instead of busy", () => {
    expect(presentAutoRuntimeProject(project, false).label).toBe("Werkclaim, niet bevestigd");
  });
  it("does not promise retry execution or restart disabled projects", () => {
    expect(presentAutoRuntimeProject({ ...project, blockerKind: "retryable" }, false).label).toBe("Wacht op herstel");
    expect(presentAutoRuntimeProject({ ...project, enabled: false, blockerKind: "retryable" }, false).label).toBe("Uitgeschakeld");
  });

  it("does not expose raw governance payloads in the ordinary Auto summary", () => {
    const result = presentAutoRuntimeProject({ ...project, blockerKind: "human", blockerReason: "Owner approval is required for plan 5a686de6160eb342ffb8b41da6a3ef9dcd4389b37f251ec4c6ca94d832382a77 to update default branch protection." }, false);
    expect(result.description).toContain("repositorywijziging");
    expect(result.description).not.toContain("5a686de");
  });
});
