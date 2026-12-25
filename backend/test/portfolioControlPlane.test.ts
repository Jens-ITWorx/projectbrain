import { describe, expect, it } from "vitest";
import type { AutonomyProjectRuntime } from "../src/services/autonomyRuntime.js";
import { buildAutoHumanAttentionPriority, isAutomaticRetryDue, isPortfolioRepositoryUnchanged, PORTFOLIO_CATALOG_CACHE_MS, recordAutomaticRetryFailure, recordAutomaticRetrySuccess, resetAutomaticRetryState, shouldRefreshPortfolioCatalog, summarizeDeliveryActivity, summarizeUnderwayDeliveries, summarizeLiveExecution } from "../src/services/portfolioControlPlane.js";

const autoProject = (patch: Partial<AutonomyProjectRuntime> = {}): AutonomyProjectRuntime => ({
  projectId: "project-db-id",
  projectSlug: "demo",
  projectName: "Demo",
  enabled: true,
  status: "running",
  lifecycle: "ready",
  pendingWorkCount: 3,
  completedWorkCount: 1,
  maxWorkItemsPerRun: 5,
  maxRunMinutes: 30,
  stalled: false,
  ...patch,
});

describe("portfolio delivery activity semantics", () => {
  it("counts stored delivery phases separately from executor liveness", () => {
    expect(summarizeDeliveryActivity({
      draft: 2,
      approved: 3,
      executing: 4,
      validating: 5,
      pull_request_open: 6,
      merged: 7,
      verified: 8,
      released: 9,
    })).toEqual({
      active: 9,
      queued: 5,
      waitingExternal: 6,
      mergedAwaitingVerification: 7,
      completed: 17,
    });
  });

  it("defaults missing delivery buckets to zero", () => {
    expect(summarizeDeliveryActivity({})).toEqual({
      active: 0,
      queued: 0,
      waitingExternal: 0,
      mergedAwaitingVerification: 0,
      completed: 0,
    });
  });
});

describe("confirmed execution", () => {
  const now = Date.parse("2026-09-09T12:00:00Z");
  const working = autoProject({ activeWorkKind: "implement", activeRunId: "run-1", executorRunId: "run-1", executorStatus: "working", executorLastSeenAt: new Date(now - 1000).toISOString(), leaseExpiresAt: new Date(now + 60000).toISOString() });
  it("requires enabled state, valid lease and fresh working heartbeat together", () => {
    expect(summarizeLiveExecution([working], 120, now).verifiedActiveProjects).toBe(1);
    for (const patch of [{ enabled: false }, { executorStatus: "stale" as const }, { executorStatus: "idle" as const }, { activeWorkKind: undefined }, { leaseExpiresAt: new Date(now).toISOString() }, { executorLastSeenAt: new Date(now - 121000).toISOString() }, { executorLastSeenAt: "invalid" }, { executorLastSeenAt: new Date(now + 1000).toISOString() }]) {
      expect(summarizeLiveExecution([{ ...working, ...patch }], 120, now).verifiedActiveProjects).toBe(0);
    }
  });
  it("distinguishes paused automation from orphaned claims", () => {
    expect(summarizeLiveExecution([{ ...working, executorRunId: "different-run" }], 120, now).verifiedActiveProjects).toBe(0);
    expect(summarizeLiveExecution([{ ...working, activeRunId: undefined }], 120, now).verifiedActiveProjects).toBe(0);
    expect(summarizeLiveExecution([{ ...working, enabled: false }], 120, now)).toMatchObject({ verifiedActiveProjects: 0, enabledProjects: 0, unconfirmedLeaseProjects: 0 });
    expect(summarizeLiveExecution([{ ...working, executorStatus: "offline" }], 120, now).unconfirmedLeaseProjects).toBe(1);
  });
});

describe("portfolio Auto human attention", () => {
  it("surfaces true human Auto blockers as portfolio attention", () => {
    const priority = buildAutoHumanAttentionPriority([
      autoProject({ status: "blocked", blockerKind: "human", blockerReason: "Owner decision required" }),
      autoProject({ projectId: "retry-db", projectSlug: "retry", projectName: "Retry", status: "blocked", blockerKind: "retryable", blockerReason: "Runner timeout" }),
    ]);

    expect(priority).toMatchObject({
      id: "auto-human-blockers",
      projectId: "project-db-id",
      requiresHumanAttention: true,
      count: 1,
      route: "/projects/demo/attention",
    });
  });

  it("does not turn retryable or disabled Auto state into human attention", () => {
    expect(buildAutoHumanAttentionPriority([
      autoProject({ status: "blocked", blockerKind: "retryable" }),
      autoProject({ enabled: false, status: "blocked", blockerKind: "human" }),
    ])).toBeUndefined();
  });
});

describe("portfolio catalog freshness", () => {
  it("serves a recent durable catalog before asking Gitea for another inventory", () => {
    const now = Date.parse("2026-09-13T12:00:00.000Z");
    expect(shouldRefreshPortfolioCatalog(new Date(now - PORTFOLIO_CATALOG_CACHE_MS), now)).toBe(false);
    expect(shouldRefreshPortfolioCatalog(new Date(now - PORTFOLIO_CATALOG_CACHE_MS - 1), now)).toBe(true);
    expect(shouldRefreshPortfolioCatalog(undefined, now)).toBe(true);
  });
});

describe("portfolio reconcile resource discipline", () => {
  const stored = {
    description: "Demo", defaultBranch: "main", htmlUrl: "https://gitea.example/demo", private: true, archived: false, canPush: true,
    status: "onboarded" as const, projectId: "p1", onboardedAt: new Date(0), exclusionReason: null, excludedAt: null,
  };
  const { projectId: _projectId, onboardedAt: _onboardedAt, exclusionReason: _reason, excludedAt: _excludedAt, ...fields } = stored;

  it("skips rewriting a repository row when nothing changed", () => {
    expect(isPortfolioRepositoryUnchanged(stored, fields, "p1", true)).toBe(true);
    expect(isPortfolioRepositoryUnchanged(stored, { ...fields, description: undefined }, "p1", true)).toBe(true);
  });

  it("rewrites the row when metadata, link or onboarding state changes", () => {
    expect(isPortfolioRepositoryUnchanged(stored, { ...fields, archived: true }, "p1", true)).toBe(false);
    expect(isPortfolioRepositoryUnchanged(stored, fields, "p2", true)).toBe(false);
    expect(isPortfolioRepositoryUnchanged({ ...stored, onboardedAt: null }, fields, "p1", true)).toBe(false);
    expect(isPortfolioRepositoryUnchanged({ ...stored, excludedAt: new Date(0) }, fields, "p1", true)).toBe(false);
  });

  it("backs off failed automatic retries exponentially and resets on success", () => {
    resetAutomaticRetryState();
    const now = 1_000_000;
    expect(isAutomaticRetryDue("onboard:a/b", now)).toBe(true);
    expect(recordAutomaticRetryFailure("onboard:a/b", now)).toBe(60_000);
    expect(isAutomaticRetryDue("onboard:a/b", now + 59_999)).toBe(false);
    expect(isAutomaticRetryDue("onboard:a/b", now + 60_000)).toBe(true);
    expect(recordAutomaticRetryFailure("onboard:a/b", now)).toBe(120_000);
    for (let index = 0; index < 20; index += 1) recordAutomaticRetryFailure("onboard:a/b", now);
    expect(recordAutomaticRetryFailure("onboard:a/b", now)).toBe(24 * 60 * 60_000);
    recordAutomaticRetrySuccess("onboard:a/b");
    expect(isAutomaticRetryDue("onboard:a/b", now)).toBe(true);
  });
});

describe("projects under way", () => {
  const row = (patch: Partial<Parameters<typeof summarizeUnderwayDeliveries>[0][number]> = {}) => ({ slug: "plan", title: "Plan", status: "executing", updatedAt: new Date("2026-12-01T10:00:00Z"), project: { slug: "demo", name: "Demo" }, runs: [], ...patch });

  it("keeps one line per project and prefers the plan that waits for the owner", () => {
    const lines = summarizeUnderwayDeliveries([
      row({ slug: "newest", updatedAt: new Date("2026-12-03T10:00:00Z") }),
      row({ slug: "waiting", status: "awaiting_approval" }),
      row({ slug: "other", project: { slug: "other", name: "Other" } }),
    ]);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ projectId: "demo", status: "awaiting_approval", total: 2, route: "/projects/demo/initiatives/waiting" });
  });

  it("ranks like the project pages and ignores approvals the policy already gave", () => {
    const [line] = summarizeUnderwayDeliveries([
      row({ slug: "failed", status: "failed", updatedAt: new Date("2026-12-05T10:00:00Z") }),
      row({ slug: "authorized", status: "awaiting_approval", approvalState: "approved", updatedAt: new Date("2026-12-04T10:00:00Z") }),
      row({ slug: "building", status: "executing" }),
    ]);
    expect(line).toMatchObject({ status: "executing", total: 3 });
    expect(summarizeUnderwayDeliveries([row({ status: "awaiting_approval", approvalState: "approved" })])[0].status).toBe("approved");
  });

  it("derives where halted work stopped from its last run", () => {
    const stoppedAt = (runs: ReturnType<typeof row>["runs"]) => summarizeUnderwayDeliveries([row({ status: "failed", runs })])[0].stoppedAt;
    expect(stoppedAt([])).toBe("approval");
    expect(stoppedAt([{ pullRequestNumber: null, _count: { validations: 0 } }])).toBe("execution");
    expect(stoppedAt([{ pullRequestNumber: null, _count: { validations: 2 } }])).toBe("validation");
    expect(stoppedAt([{ pullRequestNumber: 12, _count: { validations: 2 } }])).toBe("review");
    expect(summarizeUnderwayDeliveries([row()])[0]).not.toHaveProperty("stoppedAt");
  });
});
