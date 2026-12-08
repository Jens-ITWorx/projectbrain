import type { Project } from "@/shared/lib/model";
import { getActiveProjectSkills } from "@/shared/lib/codexSkills";
import { getRecommendedBuildLoopAction } from "@/shared/lib/buildLoop";

export type StartFlowEntryId =
  | "no-idea"
  | "rough-idea"
  | "source-material"
  | "existing-repo"
  | "direct-project"
  | "existing-project";

export type StartFlowEntry = {
  id: StartFlowEntryId;
  title: string;
  description: string;
  actionLabel: string;
  route: string;
  sourceHint: string;
};

export type ProjectNextActionId =
  | "continue-workspace"
  | "configure-skills"
  | "import-repository-state"
  | "generate-repo-state"
  | "resolve-repo-gaps"
  | "create-codex-handoff"
  | "review-handoff-warnings"
  | "copy-codex-prompt"
  | "review-handoff-impact"
  | "fix-handoff-safeguards"
  | "execute-approved-handoff"
  | "add-execution-feedback"
  | "review-execution-feedback"
  | "create-feedback-follow-up"
  | "continue-next-work-plan-item"
  | "review-pending-items"
  | "shape-repo"
  | "execute-next-package"
  | "open-history"
  | "open-build-loop";

export type ProjectNextAction = {
  id: ProjectNextActionId;
  label: string;
  description: string;
  route: string;
  priority: "primary" | "secondary";
};

export const unifiedStartSteps = [
  "Start",
  "Richting",
  "Project instellen",
  "Repositoryprofiel",
  "Vaardigheden",
  "Project maken",
] as const;

export const startFlowEntries: StartFlowEntry[] = [
  {
    id: "no-idea",
    title: "Nog geen uitgewerkt idee",
    description: "Begin met een domein, probleem of interesse en laat ProjectBrain enkele richtingen voorstellen.",
    actionLabel: "Idee verkennen",
    route: "/start?path=no-idea",
    sourceHint: "brainstorm",
  },
  {
    id: "rough-idea",
    title: "Ruw idee",
    description: "Plak een ongestructureerd idee en werk het uit tot richting, projectprofiel en eerste oplevering.",
    actionLabel: "Idee uitwerken",
    route: "/start?path=rough-idea",
    sourceHint: "idea",
  },
  {
    id: "source-material",
    title: "Documenten of bronmateriaal",
    description: "Begin met bestaande ontwerpnotities, specificaties, links of geplakte brontekst.",
    actionLabel: "Bronmateriaal gebruiken",
    route: "/start?path=source-material",
    sourceHint: "sources",
  },
  {
    id: "existing-repo",
    title: "Bestaande repository",
    description: "Maak projectgeheugen voor een repository die uitbreiding, versteviging of planning nodig heeft.",
    actionLabel: "Repository koppelen",
    route: "/start?path=existing-repo",
    sourceHint: "repo",
  },
  {
    id: "direct-project",
    title: "Project direct instellen",
    description: "Sla de verkenning over en open direct een lege projectconfiguratie.",
    actionLabel: "Project instellen",
    route: "/projects/new?source=unified-start&mode=direct-project",
    sourceHint: "setup",
  },
  {
    id: "existing-project",
    title: "Bestaand ProjectBrain-project",
    description: "Open een werkruimte en ga verder met het huidige projectgeheugen.",
    actionLabel: "Bestaand project openen",
    route: "/projects",
    sourceHint: "workspace",
  },
];

export const existingProjectStartEntry = startFlowEntries.find((entry) => entry.id === "existing-project")!;

export const newProjectStartFlowEntries = startFlowEntries.filter((entry) => entry.id !== "existing-project");

const hasPendingStarterReview = (project: Project) =>
  project.resourceCounts
    ? project.resourceCounts.pendingReviews > 0
    : (project.starterReviewItems ?? []).some((item) => item.attribution.approvalState === "pending");

const hasRepoArtifacts = (project: Project) =>
  Boolean(
    (project.repoBlueprints ?? []).some((item) => item.status !== "archived") ||
      (project.repoExpansionBriefs ?? []).some((item) => item.status !== "archived") ||
      (project.repoDeliveryPackages ?? []).some((item) => item.status !== "archived") ||
      (project.repoWorkPlans ?? []).some((item) => item.status !== "archived") ||
      (project.repoStateSnapshots ?? []).some((item) => item.status !== "archived"),
  );

const hasReadyDeliveryPackage = (project: Project) =>
  (project.repoDeliveryPackages ?? []).some((item) => item.status === "ready" || item.status === "exported");

const activeCodexHandoffs = (project: Project) => (project.codexHandoffs ?? []).filter((handoff) => !handoff.archived);

const isExistingRepoProject = (project: Project) =>
  /repo|repository|existing/i.test(`${project.firstRun?.archetypeLabel ?? ""} ${project.firstRun?.starterBrief ?? ""} ${project.description} ${project.firstRun?.repoFolders?.join(" ") ?? ""}`);

export const getProjectNextActions = (project: Project): ProjectNextAction[] => {
  const actions: ProjectNextAction[] = [
    {
      id: "continue-workspace",
      label: "Werkruimte voortzetten",
      description: "Open de operationele startpagina en ga verder met de huidige projectfocus.",
      route: `/projects/${project.id}/workspace`,
      priority: "primary",
    },
  ];

  if (hasPendingStarterReview(project)) {
    actions.push({
      id: "review-pending-items",
      label: "Wachtende items beoordelen",
      description: "Accepteer of verwerp voorstellen voordat de uitvoering start.",
      route: `/projects/${project.id}/review-queue`,
      priority: "primary",
    });
  }

  if ((project.resourceCounts?.enabledSkills ?? getActiveProjectSkills(project).length) === 0) {
    actions.push({
      id: "configure-skills",
      label: "Vaardigheden instellen",
      description: "Kies herbruikbare Codex-bouwprofielen vóór repositorywerk of oplevering.",
      route: `/projects/${project.id}/skills`,
      priority: "primary",
    });
  }

  const activeIntakes = (project.repositoryIntakes ?? []).filter((item) => item.status !== "archived");
  const activeSnapshots = (project.repoStateSnapshots ?? []).filter((item) => item.status !== "archived");
  const handoffs = activeCodexHandoffs(project);
  const activeReviews = (project.handoffReviews ?? []).filter((review) => !review.archived);
  const activeFeedback = (project.codexExecutionFeedback ?? []).filter((feedback) => !feedback.archived);
  const handoffWarnings = handoffs.reduce((count, handoff) => count + handoff.warnings.length, 0);
  const handoffsWithoutReview = handoffs.filter((handoff) => !activeReviews.some((review) => review.handoffId === handoff.id)).length;
  const reviewsNeedingChanges = activeReviews.filter((review) => review.decision === "needs-changes" || review.decision === "rejected").length;
  const approvedReviews = activeReviews.filter((review) => review.decision === "approved").length;
  const approvedHandoffsWithoutFeedback = handoffs.filter((handoff) => activeReviews.some((review) => review.handoffId === handoff.id && review.decision === "approved") && !activeFeedback.some((feedback) => feedback.linkedHandoffId === handoff.id)).length;
  const feedbackNeedsReview = activeFeedback.filter((feedback) => feedback.evidenceStatus === "needs-review" || feedback.evidenceStatus === "draft").length;
  const acceptedFeedbackWithIssues = activeFeedback.filter((feedback) => feedback.evidenceStatus === "accepted" && (feedback.unresolvedIssues.length > 0 || feedback.followUps.length > 0)).length;
  const acceptedFeedbackWithoutIssues = activeFeedback.filter((feedback) => feedback.evidenceStatus === "accepted" && feedback.unresolvedIssues.length === 0 && feedback.followUps.length === 0).length;
  const intakeGapCount = activeIntakes.reduce((count, intake) => count + intake.gaps.length, 0);
  if (isExistingRepoProject(project) && activeIntakes.length === 0) {
    actions.push({
      id: "import-repository-state",
      label: "Repositorytoestand importeren",
      description: "Plak de repositoryboom of manifestgegevens voordat ProjectBrain de toestand afleidt.",
      route: `/projects/${project.id}/repo-builder#repository-intake`,
      priority: "primary",
    });
  } else if (activeIntakes.length > 0 && activeSnapshots.length === 0) {
    actions.push({
      id: "generate-repo-state",
      label: "Momentopname van repository maken",
      description: "Zet geïmporteerd repositorybewijs om in een reviewplichtige ProjectBrain-toestand.",
      route: `/projects/${project.id}/repo-builder#repository-intake`,
      priority: "primary",
    });
  } else if (intakeGapCount > 0) {
    actions.push({
      id: "resolve-repo-gaps",
      label: "Repositoryhiaten oplossen",
      description: "Maak uitbreidingsbriefs of opleverpakketten van geïmporteerde hiaten.",
      route: `/projects/${project.id}/repo-builder#repository-intake`,
      priority: "primary",
    });
  }

  if (!hasRepoArtifacts(project)) {
    actions.push({
      id: "shape-repo",
      label: "Repository structureren",
      description: "Maak de fundering, uitbreidingen, pakketten, planning en toestandsartefacten.",
      route: `/projects/${project.id}/repo-builder`,
      priority: hasPendingStarterReview(project) ? "secondary" : "primary",
    });
  }

  if (hasReadyDeliveryPackage(project)) {
    if (!handoffs.length) {
      actions.push({
        id: "create-codex-handoff",
        label: "Codex-overdracht maken",
        description: "Zet het opleverpakket om in een gecontroleerde Codex-prompt met validatie en terugrolplan.",
        route: `/projects/${project.id}/handoffs`,
        priority: "primary",
      });
    } else if (handoffsWithoutReview > 0) {
      actions.push({
        id: "review-handoff-impact",
        label: "Impact van overdracht beoordelen",
        description: "Maak een gesimuleerde impactbeoordeling voordat de Codex-prompt wordt uitgevoerd.",
        route: `/projects/${project.id}/handoffs`,
        priority: "primary",
      });
    } else if (handoffWarnings > 0) {
      actions.push({
        id: "review-handoff-warnings",
        label: "Waarschuwingen bij overdracht beoordelen",
        description: "Los waarschuwingen over scope, validatie of terugrol op vóór uitvoering.",
        route: `/projects/${project.id}/handoffs`,
        priority: "primary",
      });
    } else if (reviewsNeedingChanges > 0) {
      actions.push({
        id: "fix-handoff-safeguards",
        label: "Veiligheidsmaatregelen herstellen",
        description: "Los waarschuwingen uit de impactbeoordeling op vóór uitvoering.",
        route: `/projects/${project.id}/handoffs`,
        priority: "primary",
      });
    } else if (approvedHandoffsWithoutFeedback > 0) {
      actions.push({
        id: "add-execution-feedback",
        label: "Uitvoeringsfeedback toevoegen",
        description: "Leg het Codex-eindrapport vast voordat de bouwronde wordt afgesloten.",
        route: `/projects/${project.id}/execution-feedback`,
        priority: "primary",
      });
    } else if (feedbackNeedsReview > 0) {
      actions.push({
        id: "review-execution-feedback",
        label: "Uitvoeringsfeedback beoordelen",
        description: "Accepteer, verwerp of triageer het vastgelegde uitvoeringsbewijs.",
        route: `/projects/${project.id}/execution-feedback`,
        priority: "primary",
      });
    } else if (acceptedFeedbackWithIssues > 0) {
      actions.push({
        id: "create-feedback-follow-up",
        label: "Opvolgoverdracht maken",
        description: "Zet onopgeloste feedback om in de volgende gecontroleerde Codex-overdracht.",
        route: `/projects/${project.id}/execution-feedback`,
        priority: "primary",
      });
    } else if (acceptedFeedbackWithoutIssues > 0) {
      actions.push({
        id: "continue-next-work-plan-item",
        label: "Volgende werkplanitem uitvoeren",
        description: "Het feedbackbewijs is geaccepteerd; ga naar het volgende geplande repositoryitem.",
        route: `/projects/${project.id}/execution`,
        priority: "primary",
      });
    } else if (approvedReviews > 0) {
      actions.push({
        id: "execute-approved-handoff",
        label: "Goedgekeurde overdracht uitvoeren",
        description: "Kopieer de goedgekeurde Codex-prompt en voer de afgebakende repositoryronde uit.",
        route: `/projects/${project.id}/handoffs`,
        priority: "primary",
      });
    } else {
      actions.push({
        id: "copy-codex-prompt",
        label: "Codex-prompt kopiëren",
        description: "Gebruik de beoordeelde overdracht als volgende uitvoeringsprompt.",
        route: `/projects/${project.id}/handoffs`,
        priority: "primary",
      });
    }
    actions.push({
      id: "execute-next-package",
      label: "Volgende pakket uitvoeren",
      description: "Verplaats een gereed opleverpakket naar de uitvoeringsflow.",
      route: `/projects/${project.id}/execution`,
      priority: "secondary",
    });
  }

  actions.push({
    id: "open-history",
    label: "Geschiedenis openen",
    description: "Bekijk eerdere uitvoeringen, gegenereerde pakketten, beslissingen en projectgegevens.",
    route: `/projects/${project.id}/history`,
    priority: "secondary",
  });

  return actions;
};

export const getPrimaryProjectNextAction = (project: Project) =>
  getProjectNextActions(project).find((action) => action.priority === "primary") ?? getProjectNextActions(project)[0];

const isDisposableProofProject = (project: Project) =>
  /\b(smoke|disposable|test project|proof project)\b/i.test(`${project.name} ${project.description} ${project.firstRun?.starterBrief ?? ""}`);

export const getProjectContinuationCandidates = (projects: Project[], activeProjectId?: string | null) =>
  projects
    .filter((project) => project.status === "active")
    .map((project) => {
      const nextAction = getPrimaryProjectNextAction(project);
      const hasActionBeyondWorkspace = nextAction.id !== "continue-workspace";
      const hasProjectMemory =
        Boolean(project.workspaceState?.primaryObjective) ||
        (project.featureGroups ?? []).length > 0 ||
        Boolean(project.activeContextPackId) ||
        (project.starterReviewItems ?? []).some((item) => item.attribution.approvalState === "approved");
      const hasRepoOperation =
        (project.repoDeliveryPackages ?? []).length > 0 ||
        (project.repoStateSnapshots ?? []).length > 0 ||
        (project.codexHandoffs ?? []).length > 0 ||
        (project.codexExecutionFeedback ?? []).length > 0;
      const relevanceScore =
        (project.id === activeProjectId ? 1000 : 0) +
        (isDisposableProofProject(project) ? -500 : 0) +
        (hasProjectMemory ? 220 : 0) +
        (hasRepoOperation ? 160 : 0) +
        (hasActionBeyondWorkspace ? 120 : 0) +
        project.health;

      return { nextAction, project, relevanceScore };
    })
    .sort((a, b) => b.relevanceScore - a.relevanceScore || a.project.name.localeCompare(b.project.name));

export const getProjectBuildLoopNextAction = (project: Project): ProjectNextAction => {
  const action = getRecommendedBuildLoopAction(project);
  return {
    id: "open-build-loop",
    label: action.label === "Open Build Loop" ? "Buildloop voortzetten" : action.label,
    description: action.description,
    route: action.route,
    priority: action.blocking || action.priority === "high" || action.priority === "blocking" ? "primary" : "secondary",
  };
};
