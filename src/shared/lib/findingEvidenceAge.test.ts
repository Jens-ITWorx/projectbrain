import { describe, expect, it } from "vitest";
import { formatFindingTimestamp, getFindingEvidenceAge, latestObservedOccurrence } from "./findingEvidenceAge";

const now = Date.parse("2026-09-09T12:00:00Z");

describe("finding evidence age", () => {
  it("marks old source evidence independently of a recent observation", () => {
    const occurrence = latestObservedOccurrence([
      { observed: true, createdAt: "2026-09-08T12:00:00Z", completedAt: "2026-09-01T10:00:00Z" },
      { observed: true, createdAt: "2026-09-09T12:00:00Z", completedAt: "2026-08-30T10:00:00Z" },
      { observed: false, createdAt: "2026-09-09T13:00:00Z", completedAt: "2026-09-09T10:00:00Z" },
    ]);
    expect(getFindingEvidenceAge(occurrence?.completedAt, now)).toMatchObject({ isOld: true, ageLabel: "10 dagen oud" });
  });

  it("uses a strict greater-than-seven-days informational boundary", () => {
    expect(getFindingEvidenceAge("2026-09-02T12:00:00Z", now).isOld).toBe(false);
    expect(getFindingEvidenceAge("2026-09-02T11:59:59Z", now).isOld).toBe(true);
  });

  it.each([undefined, "", "not-a-date", "2026-09-10T12:00:00Z"])("does not infer fresh evidence from missing, invalid or future source time: %s", (value) => {
    expect(getFindingEvidenceAge(value, now)).toEqual({ isOld: false, ageLabel: "Ouderdom onbekend", completedAt: undefined });
  });

  it("labels fresh evidence without implying a new failure", () => {
    expect(getFindingEvidenceAge("2026-09-09T10:00:00Z", now).ageLabel).toBe("Minder dan 1 dag oud");
    expect(getFindingEvidenceAge("2026-09-08T10:00:00Z", now).ageLabel).toBe("1 dag oud");
  });

  it("does not display Invalid Date to users", () => {
    expect(formatFindingTimestamp("bad-date")).toBe("Onbekend");
    expect(formatFindingTimestamp()).toBe("Onbekend");
  });

  it("handles missing observations without using cleared evidence", () => {
    expect(latestObservedOccurrence()).toBeUndefined();
    expect(latestObservedOccurrence([{ observed: false, createdAt: "2026-09-09" }])).toBeUndefined();
    expect(latestObservedOccurrence([{ observed: true, createdAt: "bad-date" }, { observed: true, createdAt: "2026-09-09" }])?.createdAt).toBe("2026-09-09");
  });
});
