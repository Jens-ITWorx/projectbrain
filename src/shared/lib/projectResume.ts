import type { AutoModeState } from "@/shared/api/autonomyApi";
import type { FeatureDelivery } from "@/shared/lib/featureDeliveryModel";
import type { Project } from "@/shared/lib/model";
import { getProjectAttentionSummary } from "@/shared/lib/projectAttention";
import { resolveProjectWorkState, type ProjectWorkState } from "@/shared/lib/projectWorkState";
import { projectRoutePath } from "@/shared/lib/routeRegistry";

export type ProjectResumeDestination = "attention" | "now" | "result" | "overview";

export type ProjectResumeInput = {
  projectId: string;
  project?: Pick<Project, "initiatives" | "starterReviewItems" | "resourceCounts">;
  deliveries?: FeatureDelivery[];
  autoState?: AutoModeState;
  attentionRequired?: boolean;
  attentionDetail?: string;
};

export type ProjectResumeDecision = {
  destination: ProjectResumeDestination;
  route: string;
  label: string;
  reason: string;
  lifecycle: ProjectWorkState["lifecycle"];
  workState: ProjectWorkState;
};

const localAttentionCount = (input: ProjectResumeInput) => {
  if (!input.project) return 0;
  const summary = getProjectAttentionSummary({
    initiatives: input.project.initiatives ?? [],
    reviewItems: input.project.starterReviewItems ?? [],
  });
  const hasEmbeddedAttentionSources = input.project.initiatives !== undefined || input.project.starterReviewItems !== undefined;
  return hasEmbeddedAttentionSources ? summary.total : input.project.resourceCounts?.attentionItems ?? 0;
};

/**
 * Resume routing is deliberately a pure decision over already loaded facts.
 * "Now" currently lands on Overzicht because that is the canonical current
 * state surface; the destination name leaves room for a dedicated Now view
 * without changing the resume contract.
 */
export const resolveProjectResume = (input: ProjectResumeInput): ProjectResumeDecision => {
  const deliveries = input.deliveries ?? [];
  const preliminary = resolveProjectWorkState(input.projectId, deliveries, input.autoState);
  const attentionCount = input.attentionRequired === undefined
    ? localAttentionCount(input) + (preliminary.autoHumanBlocker ? 1 : 0)
    : 0;
  const attentionRequired = input.attentionRequired ?? attentionCount > 0;
  const workState = attentionRequired && !preliminary.userActionRequired
    ? resolveProjectWorkState(input.projectId, deliveries, input.autoState, {
      attentionRequired: true,
      attentionCount,
      attentionDetail: input.attentionDetail,
    })
    : preliminary;

  if (workState.userActionRequired || workState.lifecycle === "needs_user") {
    return {
      destination: "attention",
      route: projectRoutePath(input.projectId, "attention"),
      label: "Jouw aandacht",
      reason: "ProjectBrain kan pas verantwoord verder na jouw beslissing, toestemming of toegang.",
      lifecycle: workState.lifecycle,
      workState,
    };
  }

  if (workState.lifecycle === "running") {
    return {
      destination: "now",
      route: projectRoutePath(input.projectId, "overview"),
      label: "Nu",
      reason: "ProjectBrain werkt actief; het overzicht toont de actuele stap en voortgang.",
      lifecycle: workState.lifecycle,
      workState,
    };
  }

  if (workState.lifecycle === "done" && workState.recentResult) {
    return {
      destination: "result",
      route: projectRoutePath(input.projectId, "results"),
      label: "Resultaat",
      reason: "Er is recent werk afgerond dat je direct kunt bekijken.",
      lifecycle: workState.lifecycle,
      workState,
    };
  }

  return {
    destination: "overview",
    route: projectRoutePath(input.projectId, "overview"),
    label: "Overzicht",
    reason: "Er is geen hogere resume-prioriteit; het projectoverzicht is de veilige startplek.",
    lifecycle: workState.lifecycle,
    workState,
  };
};

export const resolveProjectResumeRoute = (input: ProjectResumeInput) => resolveProjectResume(input).route;
