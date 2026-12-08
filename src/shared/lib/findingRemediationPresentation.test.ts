import { describe, expect, it } from "vitest";
import { getFindingRemediationPresentation } from "@/shared/lib/findingRemediationPresentation";

describe("finding remediation presentation", () => {
  it("keeps active remediation out of human attention", () => {
    expect(getFindingRemediationPresentation({ status: "fixing" })).toMatchObject({ state: "working", label: "Wordt opgelost", requiresHumanAttention: false });
    expect(getFindingRemediationPresentation({ status: "triaged" })).toMatchObject({ state: "triage", requiresHumanAttention: false });
  });

  it("only surfaces a finding when its delivery needs a decision", () => {
    expect(getFindingRemediationPresentation({ status: "planned", deliveryStatus: "awaiting_approval", approvalState: "pending" })).toMatchObject({ state: "needs_decision", requiresHumanAttention: true });
  });
});
