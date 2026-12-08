import { describe, expect, it } from "vitest";
import { getProjectHealthPresentation } from "@/shared/lib/projectPresentation";

describe("project health presentation", () => {
  it("describes technical risk with concrete finding counts", () => {
    const presentation = getProjectHealthPresentation({
      health: 60,
      healthStatus: "risk",
      resourceCounts: {
        repositories: 1,
        readyRepositories: 1,
        sources: 0,
        documentation: 0,
        pendingReviews: 0,
        attentionItems: 0,
        activeFindings: 3,
        criticalFindings: 2,
        warningFindings: 1,
        regressedFindings: 1,
        contextPacks: 0,
        features: 0,
        deliveryPlans: 0,
        knowledge: 0,
        enabledSkills: 0,
      },
    });

    expect(presentation.label).toBe("Technisch risico");
    expect(presentation.detail).toContain("3 actieve technische bevindingen");
    expect(presentation.detail).toContain("2 kritiek");
    expect(presentation.detail).toContain("1 teruggekeerd");
  });
});
