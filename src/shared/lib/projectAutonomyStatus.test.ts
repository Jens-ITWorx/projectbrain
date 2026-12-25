import { describe, expect, it } from "vitest";
import type { AutonomyProjectRuntime } from "@/shared/api/portfolioTypes";
import type { ProjectOperatingStep } from "@/shared/lib/projectOperatingStep";
import { resolveProjectListOperatingState } from "./projectAutonomyStatus";

const base = (tone: ProjectOperatingStep["tone"] = "ready"): ProjectOperatingStep => ({
  label: tone === "ready" ? "Nieuwe opdracht geven" : tone === "watch" ? "Jouw aandacht bekijken" : "Opdracht volgen",
  route: tone === "watch" ? "/projects/demo/attention" : "/projects/demo/workspace",
  description: "Basisstatus",
  rationale: "Basisreden",
  proof: "Bewijs",
  phaseLabel: "Project",
  source: "project-memory",
  sourceLabel: "Project",
  tone,
  readinessScore: 100,
  blockerCount: tone === "blocked" ? 1 : 0,
  watchCount: tone === "watch" ? 1 : 0,
  validationCommands: [],
});

const auto = (patch: Partial<AutonomyProjectRuntime> = {}): AutonomyProjectRuntime => ({
  projectId: "demo-db",
  projectSlug: "demo",
  projectName: "Demo",
  enabled: true,
  status: "running",
  lifecycle: "ready",
  pendingWorkCount: 4,
  completedWorkCount: 2,
  maxWorkItemsPerRun: 5,
  maxRunMinutes: 30,
  stalled: false,
  ...patch,
});

describe("project Auto status resolver", () => {
  it("keeps an existing human-attention state above Auto runtime signals", () => {
    const result = resolveProjectListOperatingState("demo", base("watch"), auto({ activeWorkKind: "implement" }));
    expect(result).toMatchObject({ humanAttention: true, tone: "watch", route: "/projects/demo/attention" });
  });

  it("routes Auto human blockers into the single human-attention inbox", () => {
    const result = resolveProjectListOperatingState("demo", base(), auto({ status: "blocked", blockerKind: "human", blockerReason: "Owner decision required" }));
    expect(result).toMatchObject({ humanAttention: true, tone: "blocked", route: "/projects/demo/attention", autoBadge: "Auto · actie nodig" });
  });

  it("does not place raw governance traces in the everyday project list", () => {
    const result = resolveProjectListOperatingState("demo", base(), auto({
      status: "blocked",
      blockerKind: "human",
      blockerReason: "Owner authorization is required to apply plan 5a686de6160eb342ffb8b41da6a3ef9dcd4389b37f251ec4c6ca94d832382a77 to default branch protection.",
    }));
    expect(result.description).toContain("repositorywijziging");
    expect(result.description).not.toContain("5a686de");
  });

  it("makes stalled execution visible without pretending it needs a human product decision", () => {
    const result = resolveProjectListOperatingState("demo", base(), auto({ stalled: true }));
    expect(result).toMatchObject({ humanAttention: false, working: false, waiting: true, route: "/projects/demo/overview", autoBadge: "Auto · stilgevallen" });
  });

  it("distinguishes active leases, retry cooldowns and queued work", () => {
    expect(resolveProjectListOperatingState("demo", base(), auto({ activeWorkKind: "implement" })).autoBadge).toBe("Auto · bezig");
    expect(resolveProjectListOperatingState("demo", base(), auto({ status: "blocked", blockerKind: "retryable", retryAt: "2026-09-06T02:00:00.000Z" })).autoBadge).toBe("Auto · herstelt");
    expect(resolveProjectListOperatingState("demo", base(), auto()).autoBadge).toBe("Auto · in wachtrij");
  });

  it("claims ongoing work only for a live lease", () => {
    expect(resolveProjectListOperatingState("demo", base(), auto({ activeWorkKind: "implement" }))).toMatchObject({ working: true, waiting: false });
    for (const state of [auto(), auto({ lifecycle: "recovering" }), auto({ stalled: true }), undefined]) {
      expect(resolveProjectListOperatingState("demo", base("active"), state).working).toBe(false);
    }
    expect(resolveProjectListOperatingState("demo", base(), auto({ lifecycle: "failed" }))).toMatchObject({ tone: "blocked", humanAttention: false, working: false });
  });

  it("gives the same answer as the Netkaart", () => {
    const line = (tone: "you" | "stuck" | "moving" | "holding" | "waiting", status: string) => ({ projectId: "demo", name: "Demo", work: "Export", station: 3, status, tone, route: "/x" });
    expect(resolveProjectListOperatingState("demo", base(), undefined, line("waiting", "wacht op merge"))).toMatchObject({ label: "Wacht op merge", waiting: true, working: false });
    expect(resolveProjectListOperatingState("demo", base(), undefined, line("moving", "wordt gebouwd"))).toMatchObject({ working: true, waiting: false });
    expect(resolveProjectListOperatingState("demo", base(), undefined, line("stuck", "mislukt"))).toMatchObject({ tone: "blocked", humanAttention: false });
    expect(resolveProjectListOperatingState("demo", base(), undefined, line("you", "wacht op jou"))).toMatchObject({ humanAttention: true, route: "/projects/demo/attention" });
  });
});
