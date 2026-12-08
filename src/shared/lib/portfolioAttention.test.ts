import { describe, expect, it } from "vitest";
import type { PortfolioAction } from "@/shared/api/portfolioTypes";
import { getPortfolioHumanAttention } from "@/shared/lib/portfolioAttention";

const action = (overrides: Partial<PortfolioAction>): PortfolioAction => ({
  id: "priority",
  severity: "warning",
  requiresHumanAttention: false,
  count: 1,
  label: "Prioriteit",
  description: "Beschrijving",
  actionLabel: "Openen",
  route: "/projects",
  ...overrides,
});

describe("portfolio human attention", () => {
  it("keeps technical findings outside the human inbox", () => {
    const result = getPortfolioHumanAttention([
      action({ id: "regressions", severity: "critical", count: 3 }),
      action({ id: "critical-findings", severity: "critical", count: 19 }),
    ]);

    expect(result).toEqual({ actions: [], total: 0 });
  });

  it("counts actual approvals and onboarding choices, not priority categories", () => {
    const result = getPortfolioHumanAttention([
      action({ id: "approvals", requiresHumanAttention: true, count: 2 }),
      action({ id: "onboard-repositories", requiresHumanAttention: true, count: 4 }),
      action({ id: "critical-findings", severity: "critical", count: 19 }),
    ]);

    expect(result.actions.map((item) => item.id)).toEqual(["approvals", "onboard-repositories"]);
    expect(result.total).toBe(6);
  });
});
