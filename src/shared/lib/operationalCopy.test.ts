import { describe, expect, it } from "vitest";
import { summarizeHumanBlocker, summarizeTechnicalBlocker } from "./operationalCopy";

describe("operational copy", () => {
  it("keeps a human blocker actionable without leaking raw repository internals", () => {
    const raw = "Owner authorization is required to apply plan 5a686de6160eb342ffb8b41da6a3ef9dcd4389b37f251ec4c6ca94d832382a77 to .gitea/workflows/managed-validation.yml and update default branch protection.";
    const summary = summarizeHumanBlocker(raw);
    expect(summary).toContain("repositorywijziging");
    expect(summary).not.toContain("5a686de");
    expect(summary).not.toContain("managed-validation");
  });

  it("keeps recovery language human-readable when an executor payload is technical", () => {
    expect(summarizeTechnicalBlocker("executor lease run 9103 timed out")).toContain("technische blokkade");
  });
});
