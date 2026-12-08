import { describe, expect, it } from "vitest";
import { postRcChecks, rollbackSteps } from "./postRcOperations";

const operationsContract = [...postRcChecks, ...rollbackSteps]
  .flatMap((step) => [step.label, step.command, step.expectedSignal, "purpose" in step ? step.purpose : ""])
  .join("\n");

describe("post-release operations", () => {
  it("keeps monitoring and rollback evidence-first", () => {
    expect(operationsContract).toContain("Deployment Controller receipt");
    expect(operationsContract).toContain("root-owned Deployment Controller");
    expect(operationsContract).toContain("protected main");
    expect(operationsContract).toContain("verified");
  });

  it("does not restore host-shell deployment ownership", () => {
    expect(operationsContract).not.toMatch(/PROJECTBRAIN_DEPLOY_REF/);
    expect(operationsContract).not.toMatch(/deploy-unraid-single\.sh/);
    expect(operationsContract).not.toMatch(/git checkout/);
    expect(operationsContract).not.toMatch(/git pull --ff-only/);
  });
});
