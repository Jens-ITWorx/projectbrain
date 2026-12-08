import type { AutonomyProjectRuntime } from "@/shared/api/portfolioTypes";
import type { ProjectOperatingStep, ProjectOperatingStepTone } from "@/shared/lib/projectOperatingStep";
import { summarizeHumanBlocker, summarizeTechnicalBlocker } from "@/shared/lib/operationalCopy";
import { projectRoutePath } from "@/shared/lib/routeRegistry";

export type ProjectListOperatingState = {
  label: string;
  description: string;
  route: string;
  tone: ProjectOperatingStepTone;
  rationale: string;
  humanAttention: boolean;
  working: boolean;
  scoreBoost: number;
  autoBadge?: string;
};

const fromBase = (base: ProjectOperatingStep): ProjectListOperatingState => ({
  label: base.label,
  description: base.description,
  route: base.route,
  tone: base.tone,
  rationale: base.rationale,
  humanAttention: base.tone === "blocked" || base.tone === "watch",
  working: base.tone === "active",
  scoreBoost: base.tone === "blocked" ? 600 : base.tone === "watch" ? 500 : base.tone === "active" ? 250 : 0,
});

/**
 * Merge durable ProjectBrain project state with the live Auto runtime.
 *
 * Human attention always wins. Technical stalls and retries are important for
 * ordering and visibility, but they never masquerade as a human decision.
 */
export const resolveProjectListOperatingState = (
  projectId: string,
  base: ProjectOperatingStep,
  auto?: AutonomyProjectRuntime,
): ProjectListOperatingState => {
  const fallback = fromBase(base);

  if (base.tone === "blocked" || base.tone === "watch") return fallback;

  if (auto?.lifecycle === "needs_user" || auto?.blockerKind === "human") {
    return {
      label: "Jouw aandacht bekijken",
      description: summarizeHumanBlocker(auto.blockerReason),
      route: projectRoutePath(projectId, "attention"),
      tone: "blocked",
      rationale: "Een expliciete menselijke Auto-blocker hoort in Jouw aandacht; technische retries niet.",
      humanAttention: true,
      working: false,
      scoreBoost: 650,
      autoBadge: "Auto · actie nodig",
    };
  }

  if (auto?.stalled) {
    return {
      label: "Auto-status controleren",
      description: `${auto.pendingWorkCount} werkitem(s) staan open, maar er is geen verwachte uitvoeringsvoortgang. ProjectBrain bewaart het werk en toont de operationele oorzaak op het overzicht.`,
      route: projectRoutePath(projectId, "overview"),
      tone: "active",
      rationale: "Dit is een operationeel signaal, geen menselijke productbeslissing.",
      humanAttention: false,
      working: true,
      scoreBoost: 475,
      autoBadge: "Auto · stilgevallen",
    };
  }

  if (auto?.lifecycle === "running" || auto?.activeWorkKind) {
    return {
      label: "Opdracht volgen",
      description: `ProjectBrain voert autonoom werk uit. ${auto.pendingWorkCount} werkitem(s) blijven open.`,
      route: projectRoutePath(projectId, "workspace"),
      tone: "active",
      rationale: "Een geldige Auto-lease bewijst dat een uitvoerder werkelijk bezig is.",
      humanAttention: false,
      working: true,
      scoreBoost: 425,
      autoBadge: "Auto · bezig",
    };
  }

  if (auto?.lifecycle === "recovering" || auto?.blockerKind === "retryable") {
    return {
      label: "Automatisch herstel volgen",
      description: auto.retryAt
        ? `ProjectBrain herstelt een technische fout automatisch; opnieuw claimbaar vanaf ${new Date(auto.retryAt).toLocaleString("nl-BE")}.`
        : "ProjectBrain herstelt een technische fout automatisch.",
      route: projectRoutePath(projectId, "overview"),
      tone: "active",
      rationale: "Technische retries blijven operationele status en maken geen menselijke approval-taak aan.",
      humanAttention: false,
      working: true,
      scoreBoost: 375,
      autoBadge: "Auto · herstelt",
    };
  }

  if (auto?.lifecycle === "failed") {
    return {
      label: "Blokkade volgen",
      description: summarizeTechnicalBlocker(auto.blockerReason),
      route: projectRoutePath(projectId, "overview"),
      tone: "active",
      rationale: "Een technische stop is zichtbaar op het project, maar vraagt niet automatisch om een productbeslissing.",
      humanAttention: false,
      working: true,
      scoreBoost: 450,
      autoBadge: "Auto · gestopt",
    };
  }

  if (auto?.lifecycle === "ready" && auto.enabled && auto.pendingWorkCount > 0) {
    return {
      label: "Wachtrij bekijken",
      description: `${auto.pendingWorkCount} autonome werkitem(s) staan klaar voor de volgende uitvoerder-run.`,
      route: projectRoutePath(projectId, "workspace"),
      tone: "active",
      rationale: "De opdracht is duurzaam opgeslagen en claimbaar; er is alleen nog geen actieve lease.",
      humanAttention: false,
      working: true,
      scoreBoost: 325,
      autoBadge: "Auto · in wachtrij",
    };
  }

  if (auto?.enabled && auto.status === "waiting_roadmap") {
    return {
      ...fallback,
      autoBadge: "Auto · geen roadmap",
    };
  }

  if (auto?.lifecycle === "done" || (auto?.enabled && auto.status === "completed")) {
    return {
      ...fallback,
      autoBadge: "Auto · klaar",
    };
  }

  return fallback;
};
