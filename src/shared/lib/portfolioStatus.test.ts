import { describe, expect, it } from "vitest";
import type { PortfolioControlPlane } from "@/shared/api/portfolioTypes";
import type { NetworkLine } from "./networkMap";
import { portfolioSystemStatus } from "./portfolioStatus";

const line = (projectId: string, tone: NetworkLine["tone"]): NetworkLine => ({ projectId, name: projectId.toUpperCase(), work: "Werk", station: 1, status: "x", tone, route: `/projects/${projectId}/initiatives/x` });
const plane = (priorities: unknown[] = []) => ({ priorities }) as unknown as PortfolioControlPlane;
const decision = { id: "approvals", requiresHumanAttention: true, count: 2, label: "2 plannen wachten op jouw akkoord", route: "/projects/a/initiatives/p" };

describe("portfolioSystemStatus", () => {
  it("puts a decision for the owner first and leads to it", () => {
    expect(portfolioSystemStatus(plane([decision]), [line("a", "stuck")])).toMatchObject({ tone: "attention", action: { route: decision.route } });
  });

  it("treats a project line that waits for the owner as attention", () => {
    expect(portfolioSystemStatus(plane(), [line("m", "you"), line("a", "moving")])).toMatchObject({ tone: "attention", action: { label: "M wacht op jou" } });
  });

  it("reports halted work as a fault that leads to the blocked projects", () => {
    expect(portfolioSystemStatus(plane(), [line("a", "stuck"), line("b", "stuck"), line("c", "moving")])).toMatchObject({ tone: "fault", action: { label: "2 opdrachten zijn vastgelopen", route: "/projects?filter=blocked" } });
  });

  it("ignores technical signals that do not need the owner", () => {
    const signal = { ...decision, id: "critical-findings", requiresHumanAttention: false };
    expect(portfolioSystemStatus(plane([signal]), [line("a", "moving")]).tone).toBe("running");
    expect(portfolioSystemStatus(plane([signal]), []).tone).toBe("idle");
  });
});
