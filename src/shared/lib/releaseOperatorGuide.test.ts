import { describe, expect, it } from "vitest";
import { operatorGuideLinks, operatorReleaseSteps } from "./releaseOperatorGuide";

const releaseContract = operatorReleaseSteps
  .flatMap((step) => [step.label, step.purpose, step.command, step.expectedSignal])
  .join("\n");

describe("release operator guide", () => {
  it("uses protected-main runnerless delivery and verified receipts", () => {
    expect(releaseContract).toContain("beschermde main");
    expect(releaseContract).toContain("Managed validation / full (push)");
    expect(releaseContract).toContain("Deployment Controller");
    expect(releaseContract).toContain("receiptStatus verified");
    expect(releaseContract).toContain("exacte SHA");
  });

  it("never exposes the retired direct production path", () => {
    expect(releaseContract).not.toMatch(/git push gitea main/i);
    expect(releaseContract).not.toMatch(/deploy-unraid-single\.sh/i);
    expect(releaseContract).not.toMatch(/runs-on:\s*unraid-deploy/i);
    expect(releaseContract).not.toMatch(/git pull --ff-only gitea main/i);
  });

  it("keeps generic operator navigation free of project-specific hardcoding", () => {
    expect(operatorGuideLinks.map((link) => link.route)).toEqual(["/portfolio", "/projects", "/platform"]);
    expect(JSON.stringify(operatorGuideLinks)).not.toContain("widefrog");
  });
});
