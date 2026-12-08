import { describe, expect, it } from "vitest";
import { classifySnapshotFreshness, formatRunnerBytes, formatRunnerDuration, isLatestSnapshotRequest, runnerStatisticsCoverageLabel, runnerStatisticsFreshnessLabel, runnerStatisticsSparklinePath } from "@/shared/lib/runnerStatisticsPresentation";

describe("runner statistics presentation", () => {
  it("classifies initial failure, current data, failed refresh, stale source time, and clock skew", () => {
    const now = Date.parse("2026-10-19T10:00:00.000Z");
    expect(classifySnapshotFreshness({ failed: true }, now)).toBe("unknown");
    expect(classifySnapshotFreshness({ generatedAt: "2026-10-19T09:59:00.000Z", receivedAt: now }, now)).toBe("current");
    expect(classifySnapshotFreshness({ generatedAt: "2026-10-19T09:59:00.000Z", receivedAt: now, failed: true }, now)).toBe("last-known");
    expect(classifySnapshotFreshness({ generatedAt: "2026-10-19T09:57:59.000Z", receivedAt: now }, now)).toBe("last-known");
    expect(classifySnapshotFreshness({ generatedAt: "2026-10-19T10:01:00.000Z", receivedAt: now }, now)).toBe("unknown");
    expect(classifySnapshotFreshness({ generatedAt: "2026-10-19T10:00:00.000Z", receivedAt: now, unavailable: true }, now)).toBe("unknown");
    expect(classifySnapshotFreshness({ generatedAt: "2026-10-19T10:00:00.000Z", receivedAt: now, stale: true }, now)).toBe("last-known");
    expect(classifySnapshotFreshness({ generatedAt: "2026-10-19T10:01:00.001Z", receivedAt: now, stale: true }, now)).toBe("unknown");
    expect(classifySnapshotFreshness({ generatedAt: "invalid", receivedAt: now, failed: true }, now)).toBe("unknown");
    expect(classifySnapshotFreshness({ generatedAt: "2026-10-19T10:00:00.000Z", receivedAt: now, notConfigured: true }, now)).toBe("unknown");
    expect(isLatestSnapshotRequest(2, 3)).toBe(false);
    expect(isLatestSnapshotRequest(3, 3)).toBe(true);
  });
  it("keeps unknown measurements distinct from zero and formats observed units", () => {
    expect(formatRunnerDuration(null)).toBe("?");
    expect(formatRunnerDuration(0)).toBe("0 s");
    expect(formatRunnerDuration(3_661)).toBe("1 u 1 min");
    expect(formatRunnerBytes(null)).toBe("?");
    expect(formatRunnerBytes(0)).toBe("0 B");
    expect(formatRunnerBytes(1_073_741_824)).toBe("1.0 GiB");
  });

  it("explains sample coverage and freshness instead of implying current complete data", () => {
    const now = Date.parse("2026-10-01T09:00:00.000Z");
    expect(runnerStatisticsFreshnessLabel("healthy", "2026-10-01T08:58:00.000Z", now)).toBe("120 s geleden");
    expect(runnerStatisticsFreshnessLabel("healthy", "2026-10-01T08:57:59.000Z", now)).toBe("Verouderd");
    expect(runnerStatisticsFreshnessLabel("not_configured", "2026-10-01T09:00:00.000Z", now)).toBe("Niet geconfigureerd");
    expect(runnerStatisticsFreshnessLabel("healthy", "2026-10-01T09:01:00.000Z", now)).toBe("Tijdstip onbekend");
    expect(runnerStatisticsCoverageLabel("bounded")).toBe("Begrensde steekproef");
    expect(runnerStatisticsCoverageLabel("unavailable")).toBe("Geen bruikbare steekproef");
  });

  it("plots only finite observed samples and leaves an empty chart unknown", () => {
    const history = [
      { at: "2026-10-01T08:00:00.000Z", activeJobs: null, queuedJobs: 0, cpuUsed: 0, memoryUsedBytes: null },
      { at: "2026-10-01T08:01:00.000Z", activeJobs: 2, queuedJobs: null, cpuUsed: Number.NaN, memoryUsedBytes: 1_024 },
    ];
    expect(runnerStatisticsSparklinePath(history, "activeJobs")).toBe("M320.0,2.0");
    expect(runnerStatisticsSparklinePath(history, "queuedJobs")).toBe("M0.0,46.0");
    expect(runnerStatisticsSparklinePath(history.map((point) => ({ ...point, cpuUsed: null })), "cpuUsed")).toBeNull();
  });

  it("uses elapsed time on the x-axis and breaks a long stale gap", () => {
    const history = [
      { at: "2026-10-01T08:00:00.000Z", activeJobs: 0, queuedJobs: 0, cpuUsed: null, memoryUsedBytes: null },
      { at: "2026-10-01T08:10:00.000Z", activeJobs: 2, queuedJobs: 1, cpuUsed: null, memoryUsedBytes: null },
    ];
    expect(runnerStatisticsSparklinePath(history, "activeJobs")).toBe("M0.0,46.0 M320.0,2.0");
  });
});
