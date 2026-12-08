import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PortfolioRunnerStatistics } from "@/shared/api/portfolioTypes";
import { RunnerStatisticsPanel } from "@/features/portfolio/components/RunnerStatisticsPanel";

const statistics = (configured: boolean): PortfolioRunnerStatistics => {
  const generatedAt = new Date().toISOString();
  return ({
  appOpsSource: configured ? "appops" : "not_configured",
  appOpsWarning: configured ? undefined : "AppOps runner statistics are not configured.",
  appOps: {
    schemaVersion: 1,
    status: configured ? "healthy" : "not_configured",
    generatedAt,
    scope: "ci-fleet",
    budget: { cpuLimit: configured ? 8 : null, memoryLimitBytes: configured ? 17_179_869_184 : null, activeJobLimit: configured ? 2 : null, heavyJobLimit: configured ? 1 : null, reservedCpu: null, reservedMemoryBytes: null, activeJobs: configured ? 1 : null, heavyJobs: null },
    host: { cpuBusyPercent: configured ? 24.5 : null, loadRatio: null, availableMemoryBytes: null, cacheFreeBytes: null },
    profiles: configured ? [{
      id: "backend", displayName: "ITWorx CI · Backend", labels: ["itworx-ci-backend"], runnerName: "backend-small", status: "ready",
      queueDepth: 3, activeJobs: 1, oldestQueuedSeconds: 90, reason: "Wacht op een capaciteitsslot", cpuLimit: 2, memoryLimitBytes: 4_294_967_296,
      cpuUsed: null, memoryUsedBytes: null, completedJobs: 12, p50WaitSeconds: 35, p95WaitSeconds: 120,
      p50DurationSeconds: 180, p95DurationSeconds: 510, lastDurationSeconds: 205,
    }] : [],
    window: { startAt: null, endAt: null, completedJobs: configured ? 12 : 0, samples: configured ? 60 : 0, coverage: configured ? "complete" : "unavailable" },
    history: configured ? [{ at: generatedAt, activeJobs: 1, queuedJobs: 3, cpuUsed: 2, memoryUsedBytes: 2_147_483_648 }] : [],
  },
  giteaFallback: {
    source: "gitea", availability: "live", generatedAt: "2026-10-01T09:00:00.000Z",
    runners: { observed: 4, busyObserved: 2, disabledObserved: 0, inventoryComplete: true },
    jobs: { runningObserved: 2, queuedObserved: 3, dependencyBlockedObserved: 1, queuedTotal: 3, queuedCoverage: "complete", unattributedObserved: { running: 0, queued: 2, dependencyBlocked: 0, completed: 0, total: 2 }, unattributedCoverage: "bounded" },
    profiles: [{
      id: "backend", displayName: "ITWorx CI · Backend", labels: ["itworx-ci-backend"], queueDepth: 3, queueObserved: 3,
      activeJobsObserved: 1, oldestQueuedSeconds: 90, completedJobs: 2, samples: 2,
      p50WaitSeconds: 60, p95WaitSeconds: 120, p50DurationSeconds: 180, p95DurationSeconds: 300, lastDurationSeconds: 180,
      window: { startAt: "2026-10-01T08:00:00.000Z", endAt: "2026-10-01T08:50:00.000Z", coverage: "bounded" },
    }],
  },
  });
};

describe("runner statistics panel", () => {
  it("states when AppOps is unconfigured and keeps Gitea observations separate", () => {
    const html = renderToStaticMarkup(createElement(RunnerStatisticsPanel, { statistics: statistics(false) }));
    expect(html).toContain("AppOps niet gekoppeld");
    expect(html).toContain("Er zijn geen betrouwbare AppOps-budget- of profielmetingen");
    expect(html).toContain("Gitea-waarneming");
    expect(html).toContain("geen hostbudget of volledige jobhistoriek");
    expect(html).toContain("Niet aan profiel toegewezen: 2 gezien");
    expect(html).not.toContain("0 vCPU");
  });

  it("distinguishes a connected legacy fleet from a missing AppOps connection", () => {
    const snapshot = statistics(false);
    snapshot.appOpsSource = "appops";
    snapshot.appOpsWarning = undefined;
    const html = renderToStaticMarkup(createElement(RunnerStatisticsPanel, { statistics: snapshot }));
    expect(html).toContain("CI-profielen nog niet actief");
    expect(html).not.toContain("AppOps niet gekoppeld");
    expect(html).not.toContain("AppOps live");
    expect(html).toContain("Gitea-waarneming");
    expect(html).not.toContain("CPU-budget");
  });

  it("does not present an old unconfigured snapshot as current or last-known capacity", () => {
    const snapshot = statistics(false);
    snapshot.appOps.generatedAt = "2020-01-01T00:00:00.000Z";
    const html = renderToStaticMarkup(createElement(RunnerStatisticsPanel, { statistics: snapshot }));
    expect(html).toContain("AppOps niet gekoppeld");
    expect(html).not.toContain("AppOps laatst bekend");
    expect(html).not.toContain("AppOps live");
  });

  it("labels unavailable AppOps as unavailable even when its timestamp is unknown", () => {
    const snapshot = statistics(false);
    snapshot.appOps.status = "unavailable";
    snapshot.appOps.generatedAt = "invalid";
    const html = renderToStaticMarkup(createElement(RunnerStatisticsPanel, { statistics: snapshot }));
    expect(html).toContain("AppOps onbeschikbaar");
    expect(html).not.toContain("AppOps tijdstip onbekend");
    expect(html).not.toContain("CPU-budget");
  });

  it("renders named profiles, reasons, percentiles, last duration, and observed host history", () => {
    const html = renderToStaticMarkup(createElement(RunnerStatisticsPanel, { statistics: statistics(true) }));
    expect(html).toContain("ITWorx CI · Backend");
    expect(html).toContain("Wacht op een capaciteitsslot");
    expect(html).toContain("Laatste duur <strong>3 min 25 s</strong>");
    expect(html).toContain("Oudste wachtrijjob sinds aanmaak");
    expect(html).toContain("Jobaanmaak → start p50 / p95");
    expect(html).toContain("oudste waargenomen wachtrijjob sinds aanmaak");
    expect(html).not.toContain("Wacht p50 / p95");
    expect(html).not.toContain("langste waargenomen wacht");
    expect(html).toContain("CPU gebruikt historiek");
    expect(html).toContain("CPU <strong>? / 2 vCPU</strong>");
    expect(html).toContain("Geheugen <strong>? / 4.0 GiB</strong>");
  });
});
