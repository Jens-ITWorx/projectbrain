import type {
  CodexExecutionFeedback,
  CodexHandoff,
  CodexSessionPack,
  HandoffReview,
  Project,
  RepoDeliveryPackage,
  RepoStateSnapshot,
  RepoWorkPlan,
  RepositoryGap,
  RepositoryIntake,
} from "@/shared/lib/model";
import { getActiveProjectSkills, getSkillCoverageSummary, getSkillNames } from "@/shared/lib/codexSkills";

export type BuildLoopPhase =
  | "start"
  | "context"
  | "repo-intake"
  | "repo-shaping"
  | "handoff"
  | "impact-review"
  | "execution"
  | "feedback"
  | "follow-up"
  | "stable";

export type BuildLoopAction = {
  label: string;
  description: string;
  route: string;
  priority: "blocking" | "high" | "medium" | "low";
  reason: string;
  blocking: boolean;
};

export type BuildLoopRisk = {
  id: string;
  level: "low" | "medium" | "high";
  title: string;
  description: string;
  route: string;
};

export type BuildLoopStatus = {
  projectId: string;
  phase: BuildLoopPhase;
  phaseLabel: string;
  progress: number;
  readinessScore: number;
  recommendedAction: BuildLoopAction;
  risks: BuildLoopRisk[];
  validationSummary: ReturnType<typeof getBuildLoopValidationSummary>;
  skillCoverage: ReturnType<typeof getBuildLoopSkillCoverage>;
  latestHandoff?: CodexHandoff;
  latestReview?: HandoffReview;
  latestFeedback?: CodexExecutionFeedback;
  latestSessionPack?: CodexSessionPack;
  latestRepoState?: RepoStateSnapshot;
  nextDeliveryPackage?: RepoDeliveryPackage;
  nextWorkPlan?: RepoWorkPlan;
  repoGaps: Array<RepositoryGap & { sourceIntakeId?: string; sourceIntakeTitle?: string }>;
  recentEvents: Array<{ id: string; title: string; summary: string; route: string; timestamp: string }>;
};

const phaseLabels: Record<BuildLoopPhase, string> = {
  start: "Start",
  context: "Context",
  "repo-intake": "Repository-intake",
  "repo-shaping": "Repository vormgeven",
  handoff: "Handoff",
  "impact-review": "Impactbeoordeling",
  execution: "Execution",
  feedback: "Feedback",
  "follow-up": "Follow-up",
  stable: "Stable",
};

const isActive = <T extends { archived?: boolean; status?: string }>(item: T) => !item.archived && item.status !== "archived";

const activeRepositoryIntakes = (project: Project): RepositoryIntake[] => (project.repositoryIntakes ?? []).filter(isActive);
const activeHandoffs = (project: Project) => (project.codexHandoffs ?? []).filter((handoff) => !handoff.archived);
const activeReviews = (project: Project) => (project.handoffReviews ?? []).filter((review) => !review.archived);
const activeFeedback = (project: Project) => (project.codexExecutionFeedback ?? []).filter((feedback) => !feedback.archived);
const activeSessionPacks = (project: Project) => (project.codexSessionPacks ?? []).filter((pack) => !pack.archived);
const activeDeliveryPackages = (project: Project) => (project.repoDeliveryPackages ?? []).filter(isActive);
const activeWorkPlans = (project: Project) => (project.repoWorkPlans ?? []).filter(isActive);
const activeRepoStates = (project: Project) => (project.repoStateSnapshots ?? []).filter(isActive);

type RepositoryAwareProject = Project & { repositoryLinkCount?: number; readyRepositoryCount?: number };

export const hasLinkedRepositoryEvidence = (project: Project) => {
  const repositoryAware = project as RepositoryAwareProject;
  return Boolean(
    (project.resourceCounts?.readyRepositories ?? 0) > 0 ||
      (project.resourceCounts?.repositories ?? 0) > 0 ||
      (repositoryAware.readyRepositoryCount ?? 0) > 0 ||
      (repositoryAware.repositoryLinkCount ?? 0) > 0 ||
      (project.sourceLibrary ?? []).some((source) => source.status !== "archived" && source.inputMode === "git"),
  );
};

const hasContext = (project: Project) =>
  Boolean(
    project.firstRun ||
      hasLinkedRepositoryEvidence(project) ||
      (project.resourceCounts?.sources ?? 0) > 0 ||
      (project.resourceCounts?.documentation ?? 0) > 0 ||
      (project.resourceCounts?.contextPacks ?? 0) > 0 ||
      (project.sourceLibrary ?? []).some((source) => source.status !== "archived") ||
      (project.starterDocumentationItems ?? []).length ||
      (project.starterContextPacks ?? []).length ||
      project.workspaceState?.primaryObjective,
  );

const isExistingRepoProject = (project: Project) =>
  hasLinkedRepositoryEvidence(project) ||
  /repo|repository|existing/i.test(`${project.firstRun?.archetypeLabel ?? ""} ${project.firstRun?.starterBrief ?? ""} ${project.description} ${project.firstRun?.repoFolders?.join(" ") ?? ""}`);

export const getBuildLoopRepoGaps = (project: Project): BuildLoopStatus["repoGaps"] =>
  activeRepositoryIntakes(project).flatMap((intake) =>
    intake.gaps.map((gap) => ({
      ...gap,
      sourceIntakeId: intake.id,
      sourceIntakeTitle: intake.title,
    })),
  );

export const getCurrentBuildLoopPhase = (project: Project): BuildLoopPhase => {
  const intakes = activeRepositoryIntakes(project);
  const repoGaps = getBuildLoopRepoGaps(project);
  const deliveryPackages = activeDeliveryPackages(project);
  const handoffs = activeHandoffs(project);
  const reviews = activeReviews(project);
  const feedback = activeFeedback(project);
  const sessionPacks = activeSessionPacks(project);
  const approvedHandoffWithoutFeedback = handoffs.some((handoff) =>
    reviews.some((review) => review.handoffId === handoff.id && review.decision === "approved") &&
    !feedback.some((item) => item.linkedHandoffId === handoff.id),
  );
  const approvedHandoffWithoutSessionPack = handoffs.some((handoff) =>
    reviews.some((review) => review.handoffId === handoff.id && review.decision === "approved") &&
    !sessionPacks.some((pack) => pack.linkedHandoffId === handoff.id),
  );
  if (!hasContext(project)) return "context";
  if (isExistingRepoProject(project) && intakes.length === 0 && !hasLinkedRepositoryEvidence(project)) return "repo-intake";
  if (repoGaps.length && deliveryPackages.length === 0) return "repo-shaping";
  if (deliveryPackages.length && handoffs.length === 0) return "handoff";
  if (handoffs.some((handoff) => !reviews.some((review) => review.handoffId === handoff.id))) return "impact-review";
  if (reviews.some((review) => review.decision === "needs-changes" || review.decision === "rejected")) return "impact-review";
  if (approvedHandoffWithoutSessionPack) return "execution";
  if (approvedHandoffWithoutFeedback) return "execution";
  if (feedback.some((item) => item.evidenceStatus === "draft" || item.evidenceStatus === "needs-review")) return "feedback";
  if (feedback.some((item) => item.evidenceStatus === "accepted" && (item.unresolvedIssues.length || item.followUps.length))) return "follow-up";
  if (feedback.some((item) => item.evidenceStatus === "accepted") && !repoGaps.some((gap) => gap.severity === "blocking")) return "stable";
  if ((project.repoBlueprints ?? []).some(isActive) || (project.repoExpansionBriefs ?? []).some(isActive) || activeRepoStates(project).length) return "repo-shaping";
  return "start";
};

export const getBuildLoopProgress = (project: Project) => {
  const checks = [
    hasContext(project),
    activeRepositoryIntakes(project).length > 0 || hasLinkedRepositoryEvidence(project) || !isExistingRepoProject(project),
    (project.repoBlueprints ?? []).some(isActive) || (project.repoExpansionBriefs ?? []).some(isActive) || activeRepoStates(project).length > 0,
    activeDeliveryPackages(project).length > 0,
    activeHandoffs(project).length > 0,
    activeReviews(project).length > 0,
    activeReviews(project).some((review) => review.decision === "approved"),
    activeFeedback(project).length > 0,
    activeFeedback(project).some((feedback) => feedback.evidenceStatus === "accepted"),
    !getBuildLoopRepoGaps(project).some((gap) => gap.severity === "blocking"),
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
};

export const getBuildLoopValidationSummary = (project: Project) => {
  const handoffs = activeHandoffs(project);
  const reviews = activeReviews(project);
  const feedback = activeFeedback(project);
  const handoffCommands = handoffs.flatMap((handoff) => handoff.validationMatrix.map((item) => item.command));
  const feedbackResults = feedback.flatMap((item) => item.validationResults);
  const passed = feedbackResults.filter((item) => item.status === "passed").length;
  const failed = feedbackResults.filter((item) => item.status === "failed" || item.status === "not-run").length;
  const averageReviewCoverage = reviews.length ? Math.round(reviews.reduce((sum, review) => sum + review.validationCoverage.coverageScore, 0) / reviews.length) : 0;
  const requiredCommandsReported = handoffCommands.length
    ? Math.round((handoffCommands.filter((command) => feedbackResults.some((result) => result.command.includes(command) || command.includes(result.command))).length / handoffCommands.length) * 100)
    : 0;
  return {
    requiredCommandCount: handoffCommands.length,
    reportedResultCount: feedbackResults.length,
    passed,
    failed,
    averageReviewCoverage,
    requiredCommandsReported,
    missingValidation: reviews.flatMap((review) => review.validationCoverage.missingCommands).slice(0, 10),
  };
};

export const getBuildLoopSkillCoverage = (project: Project) => {
  const activeSkills = getActiveProjectSkills(project);
  const coverage = getSkillCoverageSummary(project, activeSkills);
  const activeIds = new Set(activeSkills.map((skill) => skill.id));
  const recommended = project.firstRun?.recommendedSkills ?? [];
  return {
    activeSkills,
    activeCount: activeSkills.length,
    hasQaSkill: Boolean(coverage.hasQaSkill),
    validationCommandCount: coverage.validationCommandCount,
    summary: coverage.summary,
    missingRecommendedSkills: recommended.filter((skillId) => !activeIds.has(skillId)),
    hasDockerCoverage: activeSkills.some((skill) => /docker|runtime/i.test(`${skill.id} ${skill.category} ${skill.tags.join(" ")}`)),
    hasDatabaseCoverage: activeSkills.some((skill) => /database|postgres|prisma|migration/i.test(`${skill.id} ${skill.category} ${skill.tags.join(" ")}`)),
    hasDocumentationCoverage: activeSkills.some((skill) => /doc|writer|documentation/i.test(`${skill.id} ${skill.category} ${skill.tags.join(" ")}`)),
  };
};

export const getBuildLoopRisks = (project: Project): BuildLoopRisk[] => {
  const phase = getCurrentBuildLoopPhase(project);
  const repoGaps = getBuildLoopRepoGaps(project);
  const handoffs = activeHandoffs(project);
  const reviews = activeReviews(project);
  const feedback = activeFeedback(project);
  const sessionPacks = activeSessionPacks(project);
  const skillCoverage = getBuildLoopSkillCoverage(project);
  const approvedHandoffWithoutFeedback = handoffs.some((handoff) =>
    reviews.some((review) => review.handoffId === handoff.id && review.decision === "approved") &&
    !feedback.some((item) => item.linkedHandoffId === handoff.id),
  );
  const approvedHandoffWithoutSessionPack = handoffs.some((handoff) =>
    reviews.some((review) => review.handoffId === handoff.id && review.decision === "approved") &&
    !sessionPacks.some((pack) => pack.linkedHandoffId === handoff.id),
  );
  return [
    ...repoGaps.filter((gap) => gap.severity === "blocking").slice(0, 4).map((gap) => ({
      id: `gap-${gap.id}`,
      level: "high" as const,
      title: gap.title,
      description: gap.description,
      route: `/projects/${project.id}/repo-builder#repository-intake`,
    })),
    ...handoffs.filter((handoff) => !reviews.some((review) => review.handoffId === handoff.id)).map((handoff) => ({
      id: `review-${handoff.id}`,
      level: "medium" as const,
      title: "Overdracht mist impactbeoordeling",
      description: handoff.title,
      route: `/projects/${project.id}/handoffs`,
    })),
    ...reviews.filter((review) => review.riskSummary.highestRisk === "high" && review.decision !== "approved").map((review) => ({
      id: `risk-${review.id}`,
      level: "high" as const,
      title: "Beoordeling van hoog risico niet goedgekeurd",
      description: review.title,
      route: `/projects/${project.id}/handoffs`,
    })),
    approvedHandoffWithoutSessionPack ? {
      id: "session-pack-missing",
      level: "medium" as const,
      title: "Goedgekeurde overdracht mist sessiepakket",
      description: "Maak een Codex-sessiepakket voordat je de goedgekeurde overdracht uitvoert.",
      route: `/projects/${project.id}/session-packs`,
    } : undefined,
    sessionPacks.length && approvedHandoffWithoutFeedback ? {
      id: "session-pack-feedback-missing",
      level: "medium" as const,
      title: "Sessiepakket mist uitvoeringsresultaat",
      description: "Voer het sessiepakket uit in Codex en plak het eindrapport in Uitvoeringsresultaat.",
      route: `/projects/${project.id}/execution-feedback`,
    } : undefined,
    ...feedback.filter((item) => item.evidenceStatus === "needs-review" || item.outcome === "failed").map((item) => ({
      id: `feedback-${item.id}`,
      level: item.outcome === "failed" ? "high" as const : "medium" as const,
      title: "Uitvoeringsresultaat moet beoordeeld worden",
      description: `${item.title}: ${item.outcome}`,
      route: `/projects/${project.id}/execution-feedback`,
    })),
    !skillCoverage.hasQaSkill ? {
      id: "skill-qa",
      level: phase === "execution" || phase === "feedback" ? "high" as const : "medium" as const,
      title: "QA/QC-profiel ontbreekt",
      description: "Schakel een QA/QC-profiel in voordat je buildbewijs als stabiel beschouwt.",
      route: `/projects/${project.id}/skills`,
    } : undefined,
  ].filter(Boolean).slice(0, 12) as BuildLoopRisk[];
};

export const getRecommendedBuildLoopAction = (project: Project): BuildLoopAction => {
  const phase = getCurrentBuildLoopPhase(project);
  const repoGaps = getBuildLoopRepoGaps(project);
  const deliveryPackages = activeDeliveryPackages(project);
  const handoffs = activeHandoffs(project);
  const reviews = activeReviews(project);
  const feedback = activeFeedback(project);
  const sessionPacks = activeSessionPacks(project);
  const skillCoverage = getBuildLoopSkillCoverage(project);
  const approvedHandoffWithoutFeedback = handoffs.some((handoff) =>
    reviews.some((review) => review.handoffId === handoff.id && review.decision === "approved") &&
    !feedback.some((item) => item.linkedHandoffId === handoff.id),
  );
  const approvedHandoffWithoutSessionPack = handoffs.some((handoff) =>
    reviews.some((review) => review.handoffId === handoff.id && review.decision === "approved") &&
    !sessionPacks.some((pack) => pack.linkedHandoffId === handoff.id),
  );
  if (!skillCoverage.activeCount) {
    return { label: "Uitvoeringsprofielen bekijken", description: "Schakel de herbruikbare Codex-profielen in die het vormgeven en de controle van de repository moeten sturen.", route: `/projects/${project.id}/skills`, priority: "high", reason: "Er zijn geen actieve Uitvoeringsprofielen ingesteld.", blocking: false };
  }
  if (phase === "context") return { label: "Bronnen toevoegen", description: "Leg project- en bronmateriaal vast voordat je beslissingen over de repositorybuild neemt.", route: `/projects/${project.id}/source-library`, priority: "high", reason: "De uitvoeringscyclus heeft weinig bruikbare context.", blocking: true };
  if (phase === "repo-intake") return { label: "Repositorystatus importeren", description: "Plak de repositorystructuur, het manifest of repositorynotities zodat ProjectBrain de repositorystatus kan afleiden.", route: `/projects/${project.id}/repo-builder#repository-intake`, priority: "blocking", reason: "Bestaande repositoryprojecten hebben repositorybewijs nodig voor het vormgeven.", blocking: true };
  if (phase === "repo-shaping" && repoGaps.length) return { label: "Repositoryhiaten oplossen", description: "Maak uitbreidingsbriefings of leveringspakketten uit open repositoryhiaten.", route: `/projects/${project.id}/repo-builder#repository-intake`, priority: "blocking", reason: `${repoGaps.length} repositoryhiaten zijn nog open.`, blocking: true };
  if (phase === "repo-shaping") return { label: "Leveringspakket maken", description: "Zet de repositorystatus of uitbreidingsplanning om in een uitvoerbaar leveringspakket.", route: `/projects/${project.id}/repo-builder`, priority: "high", reason: "Er zijn repositoryartefacten maar nog geen uitvoerbaar leveringspakket.", blocking: false };
  if (phase === "handoff" || (deliveryPackages.length && !handoffs.length)) return { label: "Codex-overdracht maken", description: "Zet het volgende leveringspakket om in een afgebakende Codex-overdracht.", route: `/projects/${project.id}/handoffs`, priority: "blocking", reason: "Er is een leveringspakket zonder gecontroleerde overdracht.", blocking: true };
  if (phase === "impact-review") return { label: "Impact van overdracht beoordelen", description: "Genereer of keur de gesimuleerde impactbeoordeling goed vóór de uitvoering.", route: `/projects/${project.id}/handoffs`, priority: "blocking", reason: "De uitvoering mag niet starten zonder dekking door een impactbeoordeling.", blocking: true };
  if (approvedHandoffWithoutSessionPack) return { label: "Codex-sessiepakket maken", description: "Verpak de goedgekeurde overdracht, impactbeoordeling, profielen, controle en feedbacksjabloon in één gecontroleerde Codex-sessie-invoer.", route: `/projects/${project.id}/session-packs`, priority: "blocking", reason: "Er is een goedgekeurde overdracht zonder Codex-sessiepakket.", blocking: true };
  if (sessionPacks.length && approvedHandoffWithoutFeedback) return { label: "Sessie uitvoeren en feedback toevoegen", description: "Voer het sessiepakket uit in Codex en plak dan het eindrapport in Uitvoeringsresultaat.", route: `/projects/${project.id}/execution-feedback`, priority: "blocking", reason: "Er is een sessiepakket klaar, maar uitvoeringsbewijs ontbreekt.", blocking: true };
  if (phase === "execution") return { label: "Uitvoeringsresultaat toevoegen", description: "Plak het eindrapport van Codex, de gewijzigde bestanden en de controleuitvoer.", route: `/projects/${project.id}/execution-feedback`, priority: "blocking", reason: "Een goedgekeurde overdracht heeft nog uitvoeringsbewijs nodig.", blocking: true };
  if (phase === "feedback") return { label: "Uitvoeringsresultaat beoordelen", description: "Keur vastgelegde feedback goed, wijs ze af of markeer ze als te beoordelen.", route: `/projects/${project.id}/execution-feedback`, priority: "blocking", reason: "Feedbackbewijs is vastgelegd maar niet goedgekeurd.", blocking: true };
  if (phase === "follow-up") return { label: "Vervolgoverdracht maken", description: "Zet openstaande problemen of mislukte controle om in de volgende veilige overdracht.", route: `/projects/${project.id}/execution-feedback`, priority: "high", reason: "Goedgekeurde feedback heeft nog openstaande problemen of vervolgacties.", blocking: false };
  if (phase === "stable") return { label: "Geschiedenis openen", description: "Beoordeel het goedgekeurde bewijs en bepaal het volgende item in het werkplan.", route: `/projects/${project.id}/history`, priority: "low", reason: "Er is momenteel geen blokkerend probleem in de uitvoeringscyclus.", blocking: false };
  return { label: "Uitvoeringscyclus openen", description: "Bekijk de huidige repositorycyclus en kies de volgende veilige actie.", route: `/projects/${project.id}/build-loop`, priority: "medium", reason: "De uitvoeringscyclus is klaar voor oriëntatie.", blocking: false };
};

const latestByDate = <T extends { createdAt?: string; updatedAt?: string }>(items: T[]) =>
  [...items].sort((left, right) => new Date(right.updatedAt ?? right.createdAt ?? 0).getTime() - new Date(left.updatedAt ?? left.createdAt ?? 0).getTime())[0];

export const getBuildLoopStatus = (project: Project): BuildLoopStatus => {
  const phase = getCurrentBuildLoopPhase(project);
  const risks = getBuildLoopRisks(project);
  const progress = getBuildLoopProgress(project);
  const latestHandoff = latestByDate(activeHandoffs(project));
  const latestReview = latestByDate(activeReviews(project));
  const latestFeedback = latestByDate(activeFeedback(project));
  const latestSessionPack = latestByDate(activeSessionPacks(project));
  const latestRepoState = latestByDate(activeRepoStates(project));
  const nextDeliveryPackage = activeDeliveryPackages(project).find((deliveryPackage) => deliveryPackage.status === "ready" || deliveryPackage.status === "exported") ?? activeDeliveryPackages(project)[0];
  const nextWorkPlan = activeWorkPlans(project).find((plan) => plan.status === "active") ?? activeWorkPlans(project)[0];
  const validationSummary = getBuildLoopValidationSummary(project);
  const skillCoverage = getBuildLoopSkillCoverage(project);
  const recommendedAction = getRecommendedBuildLoopAction(project);
  const readinessScore = Math.max(0, Math.min(100, Math.round(progress - risks.filter((risk) => risk.level === "high").length * 8 - risks.filter((risk) => risk.level === "medium").length * 4)));
  const recentEvents = [
    latestHandoff ? { id: latestHandoff.id, title: latestHandoff.title, summary: `${latestHandoff.qualityScore.score}% overdrachtskwaliteit`, route: `/projects/${project.id}/handoffs`, timestamp: latestHandoff.updatedAt } : undefined,
    latestReview ? { id: latestReview.id, title: latestReview.title, summary: `${latestReview.decision} impactbeoordeling, risico ${latestReview.riskSummary.highestRisk}`, route: `/projects/${project.id}/handoffs`, timestamp: latestReview.updatedAt } : undefined,
    latestSessionPack ? { id: latestSessionPack.id, title: latestSessionPack.title, summary: `${latestSessionPack.qualityScore.score}% sessiepakketkwaliteit`, route: `/projects/${project.id}/session-packs`, timestamp: latestSessionPack.updatedAt } : undefined,
    latestFeedback ? { id: latestFeedback.id, title: latestFeedback.title, summary: `${latestFeedback.evidenceStatus} feedback, resultaat ${latestFeedback.outcome}`, route: `/projects/${project.id}/execution-feedback`, timestamp: latestFeedback.updatedAt } : undefined,
    latestRepoState ? { id: latestRepoState.id, title: latestRepoState.title, summary: `${latestRepoState.gaps.length} repositoryhiaten, ${latestRepoState.plannedFiles.length} geplande bestanden`, route: `/projects/${project.id}/repo-builder`, timestamp: latestRepoState.updatedAt } : undefined,
    ...(project.starterOperatingLog ?? []).slice(-4).map((entry) => ({ id: entry.id, title: entry.title, summary: entry.summary, route: `/projects/${project.id}/history`, timestamp: entry.timestamp })),
  ].filter(Boolean).sort((left, right) => new Date(right.timestamp).getTime() - new Date(left.timestamp).getTime()).slice(0, 8) as BuildLoopStatus["recentEvents"];
  return {
    projectId: project.id,
    phase,
    phaseLabel: phaseLabels[phase],
    progress,
    readinessScore,
    recommendedAction,
    risks,
    validationSummary,
    skillCoverage,
    latestHandoff,
    latestReview,
    latestFeedback,
    latestSessionPack,
    latestRepoState,
    nextDeliveryPackage,
    nextWorkPlan,
    repoGaps: getBuildLoopRepoGaps(project),
    recentEvents,
  };
};

export const formatBuildLoopMarkdown = (project: Project, status = getBuildLoopStatus(project)) => [
  `# ${project.name} Build Loop`,
  "",
  `Phase: ${status.phaseLabel}`,
  `Progress: ${status.progress}%`,
  `Readiness: ${status.readinessScore}%`,
  "",
  "## Recommended next action",
  `- ${status.recommendedAction.label}: ${status.recommendedAction.description}`,
  `- Reason: ${status.recommendedAction.reason}`,
  `- Route: ${status.recommendedAction.route}`,
  "",
  "## Repo state",
  `- Open repo gaps: ${status.repoGaps.length}`,
  `- Blocking gaps: ${status.repoGaps.filter((gap) => gap.severity === "blocking").length}`,
  `- Latest repo state: ${status.latestRepoState?.title ?? "none"}`,
  "",
  "## Handoff and review",
  `- Latest handoff: ${status.latestHandoff?.title ?? "none"}`,
  `- Handoff quality: ${status.latestHandoff?.qualityScore.score ?? 0}%`,
  `- Latest impact review: ${status.latestReview?.title ?? "none"}`,
  `- Review risk: ${status.latestReview?.riskSummary.highestRisk ?? "none"}`,
  `- Latest session pack: ${status.latestSessionPack?.title ?? "none"}`,
  `- Session pack quality: ${status.latestSessionPack?.qualityScore.score ?? 0}%`,
  `- Bundle readiness: ${status.latestSessionPack ? status.latestSessionPack.allowedFiles.length && status.latestSessionPack.rollbackPlan.length ? "ready" : "needs work" : "none"}`,
  `- Feedback template readiness: ${status.latestSessionPack ? status.latestSessionPack.feedbackTemplate.finalReportTemplate.trim() ? "ready" : "missing" : "none"}`,
  "",
  "## Execution feedback",
  `- Latest feedback: ${status.latestFeedback?.title ?? "none"}`,
  `- Outcome: ${status.latestFeedback?.outcome ?? "none"}`,
  `- Evidence status: ${status.latestFeedback?.evidenceStatus ?? "none"}`,
  `- Changed files: ${status.latestFeedback?.changedFiles.length ?? 0}`,
  "",
  "## Validation",
  `- Required commands: ${status.validationSummary.requiredCommandCount}`,
  `- Reported results: ${status.validationSummary.reportedResultCount}`,
  `- Passed: ${status.validationSummary.passed}`,
  `- Failed/not-run: ${status.validationSummary.failed}`,
  `- Review coverage: ${status.validationSummary.averageReviewCoverage}%`,
  "",
  "## Skills",
  `- Active: ${status.skillCoverage.activeCount}`,
  `- QA/QC present: ${status.skillCoverage.hasQaSkill ? "yes" : "no"}`,
  `- Active skills: ${status.skillCoverage.activeSkills.length ? getSkillNames(status.skillCoverage.activeSkills.map((skill) => skill.id)).join(", ") : "none"}`,
  "",
  "## Risks",
  ...(status.risks.length ? status.risks.map((risk) => `- ${risk.level.toUpperCase()} ${risk.title}: ${risk.description}`) : ["- none"]),
  "",
  "## Recent events",
  ...(status.recentEvents.length ? status.recentEvents.map((event) => `- ${event.title}: ${event.summary}`) : ["- none"]),
].join("\n");
