import { describe, expect, it } from "vitest";
import { formatMoment } from "./formatMoment";

describe("formatMoment", () => {
  const now = new Date("2026-12-17T12:00:00Z");

  it("leaves out the year within the current year", () => {
    expect(formatMoment("2026-12-16T23:44:00Z", now)).toBe("17 dec, 00:44");
  });

  it("adds the year for an older moment", () => {
    expect(formatMoment("2025-11-21T20:43:00Z", now)).toBe("21 nov 2025, 21:43");
  });

  it("says so when the moment is unknown", () => {
    expect(formatMoment(undefined, now)).toBe("tijdstip onbekend");
    expect(formatMoment("geen datum", now)).toBe("tijdstip onbekend");
  });
});
