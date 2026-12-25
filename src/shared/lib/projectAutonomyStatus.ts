import type { AutonomyProjectRuntime } from "@/shared/api/portfolioTypes";
import type { ProjectOperatingStep, ProjectOperatingStepTone } from "@/shared/lib/projectOperatingStep";
import { summarizeHumanBlocker, summarizeTechnicalBlocker } from "@/shared/lib/operationalCopy";
import { deliveryStageDefinitions } from "@/shared/lib/deliveryStages";
import type { NetworkLine } from "@/shared/lib/networkMap";
import { projectRoutePath } from "@/shared/lib/routeRegistry";

export type ProjectListOperatingState = {
  label: string;
  description: string;
  route: string;
  tone: ProjectOperatingStepTone;
  rationale: string;
  humanAttention: boolean;
  /** A live lease proves that an executor is busy. */
  working: boolean;
  /** Open work that nobody is executing right now: queued, recovering or without progress. */
  waiting: boolean;
  scoreBoost: number;
  autoBadge?: string;
};

const items = (count: number) => `${count} ${count === 1 ? "werkitem" : "werkitems"}`;

const fromBase = (base: ProjectOperatingStep): ProjectListOperatingState => ({
  label: base.label,
  description: base.description,
  route: base.route,
  tone: base.tone,
  rationale: base.rationale,
  humanAttention: base.tone === "blocked" || base.tone === "watch",
  working: false,
  // Stored planning alone never proves that someone is working on it.
  waiting: base.tone === "active",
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
  /** The line of this project on the Netkaart, so the list and the map give one answer. */
  line?: NetworkLine,
): ProjectListOperatingState => {
  const fallback = fromBase(base);

  if (base.tone === "blocked" || base.tone === "watch") return fallback;

  // Same rule as the portfolio: a project whose Auto the owner switched off is parked, not waiting for them.
  if (auto?.enabled && (auto.lifecycle === "needs_user" || auto.blockerKind === "human")) {
    return {
      label: "Jouw aandacht bekijken",
      description: summarizeHumanBlocker(auto.blockerReason),
      route: projectRoutePath(projectId, "attention"),
      tone: "blocked",
      rationale: "Een expliciete menselijke Auto-blocker hoort in Jouw aandacht; technische retries niet.",
      humanAttention: true,
      working: false,
      waiting: false,
      scoreBoost: 650,
      autoBadge: "Auto · actie nodig",
    };
  }

  if (line) {
    const you = line.tone === "you";
    return {
      label: you ? "Jouw aandacht bekijken" : `${line.status.charAt(0).toUpperCase()}${line.status.slice(1)}`,
      description: `${deliveryStageDefinitions[line.station].label}: ${line.work}`,
      route: you ? projectRoutePath(projectId, "attention") : projectRoutePath(projectId, "overview"),
      tone: you ? "watch" : line.tone === "stuck" ? "blocked" : "active",
      rationale: "Deze status komt van de opdracht die nu het zwaarst weegt en van wat de uitvoerder meldt.",
      humanAttention: you,
      working: line.tone === "moving",
      waiting: line.tone === "holding" || line.tone === "waiting",
      scoreBoost: { you: 600, stuck: 450, moving: 425, holding: 375, waiting: 325 }[line.tone],
    };
  }

  if (auto?.stalled) {
    return {
      label: "Geen voortgang gemeld",
      description: `${items(auto.pendingWorkCount)} open, maar de uitvoerder meldt geen voortgang. ProjectBrain bewaart het werk en toont de operationele oorzaak op het overzicht.`,
      route: projectRoutePath(projectId, "overview"),
      tone: "active",
      rationale: "Dit is een operationeel signaal, geen menselijke productbeslissing.",
      humanAttention: false,
      working: false,
      waiting: true,
      scoreBoost: 475,
      autoBadge: "Auto · stilgevallen",
    };
  }

  if (auto?.lifecycle === "running" || auto?.activeWorkKind) {
    return {
      label: "ProjectBrain werkt",
      description: `ProjectBrain voert autonoom werk uit. Nog ${items(auto.pendingWorkCount)} open.`,
      route: projectRoutePath(projectId, "workspace"),
      tone: "active",
      rationale: "Een geldige Auto-lease bewijst dat een uitvoerder werkelijk bezig is.",
      humanAttention: false,
      working: true,
      waiting: false,
      scoreBoost: 425,
      autoBadge: "Auto · bezig",
    };
  }

  if (auto?.lifecycle === "recovering" || auto?.blockerKind === "retryable") {
    return {
      label: "Herstelt automatisch",
      description: auto.retryAt
        ? `ProjectBrain herstelt een technische fout automatisch; opnieuw claimbaar vanaf ${new Date(auto.retryAt).toLocaleString("nl-BE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.`
        : "ProjectBrain herstelt een technische fout automatisch.",
      route: projectRoutePath(projectId, "overview"),
      tone: "active",
      rationale: "Technische retries blijven operationele status en maken geen menselijke approval-taak aan.",
      humanAttention: false,
      working: false,
      waiting: true,
      scoreBoost: 375,
      autoBadge: "Auto · herstelt",
    };
  }

  if (auto?.lifecycle === "failed") {
    return {
      label: "Kan niet verder",
      description: summarizeTechnicalBlocker(auto.blockerReason),
      route: projectRoutePath(projectId, "overview"),
      tone: "blocked",
      rationale: "Een technische stop is zichtbaar op het project, maar vraagt niet automatisch om een productbeslissing.",
      humanAttention: false,
      working: false,
      waiting: false,
      scoreBoost: 450,
      autoBadge: "Auto · gestopt",
    };
  }

  if (auto?.lifecycle === "ready" && auto.enabled && auto.pendingWorkCount > 0) {
    return {
      label: "In wachtrij",
      description: `${items(auto.pendingWorkCount)} klaar voor de volgende uitvoerder.`,
      route: projectRoutePath(projectId, "workspace"),
      tone: "active",
      rationale: "De opdracht is duurzaam opgeslagen en claimbaar; er is alleen nog geen actieve lease.",
      humanAttention: false,
      working: false,
      waiting: true,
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
