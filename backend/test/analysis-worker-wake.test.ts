import { describe, expect, it } from "vitest";
import { analysisWorkerWakeUrl, nextIdleSleepMs } from "../src/services/analysisWorkerWake.js";

describe("analysis worker idle backoff and wake", () => {
  it("doubles idle sleeps from the poll interval up to the idle maximum", () => {
    const sequence: number[] = [];
    let current = 2_500;
    for (let index = 0; index < 6; index += 1) { current = nextIdleSleepMs(current, 5_000, 20_000); sequence.push(current); }
    expect(sequence).toEqual([5_000, 10_000, 20_000, 20_000, 20_000, 20_000]);
  });

  it("never sleeps longer than the maximum or shorter than the poll interval", () => {
    expect(nextIdleSleepMs(100_000, 5_000, 20_000)).toBe(20_000);
    expect(nextIdleSleepMs(0, 5_000, 20_000)).toBe(5_000);
    expect(nextIdleSleepMs(1_000, 5_000, 3_000)).toBe(5_000);
  });

  it("targets the local worker port unless an explicit wake URL is configured", () => {
    expect(analysisWorkerWakeUrl({ PROJECTBRAIN_ANALYSIS_WORKER_PORT: 4001, PROJECTBRAIN_ANALYSIS_WORKER_WAKE_URL: undefined })).toBe("http://127.0.0.1:4001/wake");
    expect(analysisWorkerWakeUrl({ PROJECTBRAIN_ANALYSIS_WORKER_PORT: 4001, PROJECTBRAIN_ANALYSIS_WORKER_WAKE_URL: "http://analysis-worker:4001/wake" })).toBe("http://analysis-worker:4001/wake");
  });
});
