import type { PortfolioAction } from "@/shared/api/portfolioTypes";

export const getPortfolioHumanAttention = (priorities: PortfolioAction[]) => {
  const actions = priorities.filter((priority) => priority.requiresHumanAttention && priority.count > 0);

  return {
    actions,
    total: actions.reduce((sum, action) => sum + action.count, 0),
  };
};
