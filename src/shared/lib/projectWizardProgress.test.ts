import { describe, expect, it } from "vitest";
import {
  defaultFirstRunWizardDraft,
  getFirstRunWizardCompletion,
  isFirstRunWizardStepValid,
} from "./projectWizard";

describe("first-run wizard progress", () => {
  it("reports empty required input as zero percent, independently of the visible step", () => {
    expect(getFirstRunWizardCompletion(defaultFirstRunWizardDraft)).toEqual({
      completedRequiredFields: 0,
      requiredFieldCount: 3,
      percentage: 0,
      canCreate: false,
    });
    expect(isFirstRunWizardStepValid(defaultFirstRunWizardDraft, "launch")).toBe(false);
  });

  it("counts required fields instead of optional repository details", () => {
    const draft = {
      ...defaultFirstRunWizardDraft,
      name: "ProjectBrain",
      description: "Een duidelijke projectbeschrijving.",
      preferredStack: "React",
      repoPath: "projectbrain",
    };

    expect(getFirstRunWizardCompletion(draft)).toMatchObject({
      completedRequiredFields: 2,
      percentage: 67,
      canCreate: false,
    });
    expect(isFirstRunWizardStepValid(draft, "basics")).toBe(true);
    expect(isFirstRunWizardStepValid(draft, "goals")).toBe(false);
  });

  it("reaches one hundred percent only when creation validation passes", () => {
    const draft = {
      ...defaultFirstRunWizardDraft,
      name: "ProjectBrain",
      description: "Een duidelijke projectbeschrijving.",
      primaryGoal: "Een bruikbaar platform opleveren.",
    };

    expect(getFirstRunWizardCompletion(draft)).toEqual({
      completedRequiredFields: 3,
      requiredFieldCount: 3,
      percentage: 100,
      canCreate: true,
    });
    expect(isFirstRunWizardStepValid(draft, "launch")).toBe(true);
  });
});
