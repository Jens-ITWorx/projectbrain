import type { Project } from "@/shared/lib/model";
import {
  BuildLoopPhase,
  getBuildLoopStatus,
  hasLinkedRepositoryEvidence,
} from "@/shared/lib/buildLoop";

export type BuildLoopWalkthroughStepId =
  | "start-project"
  | "add-sources-or-repo-intake"
  | "review-context"
  | "configure-skills"
  | "shape-repo"
  | "create-delivery-package"
  | "create-codex-handoff"
  | "review-impact"
  | "create-session-pack"
  | "execute-in-codex"
  | "add-execution-feedback"
  | "continue-next-loop";

export type BuildLoopWalkthroughStatus = "done" | "current" | "next" | "blocked";

export type BuildLoopWalkthroughStep = {
  id: BuildLoopWalkthroughStepId;
  label: string;
  what: string;
  why: string;
  moduleId: BuildLoopModuleId;
  route: string;
  cta: string;
  status: BuildLoopWalkthroughStatus;
  blockers: string[];
};

export type BuildLoopModuleId =
  | "source-library"
  | "review-queue"
  | "codex-skills"
  | "repo-builder"
  | "codex-handoffs"
  | "session-packs"
  | "execution-feedback"
  | "build-loop"
  | "execution-center"
  | "history"
  | "audit-center"
  | "workspace"
  | "projects";

export type BuildLoopModuleExplanation = {
  title: string;
  useWhen: string;
  outputs: string;
  nextStep: string;
};

const active = <T extends { archived?: boolean; status?: string }>(items: T[] | undefined) =>
  (items ?? []).filter((item) => !item.archived && item.status !== "archived");

const hasContext = (project: Project) =>
  Boolean(
    project.firstRun ||
      hasLinkedRepositoryEvidence(project) ||
      (project.resourceCounts?.sources ?? 0) > 0 ||
      (project.resourceCounts?.documentation ?? 0) > 0 ||
      (project.resourceCounts?.contextPacks ?? 0) > 0 ||
      active(project.sourceLibrary).length ||
      (project.starterDocumentationItems ?? []).length ||
      (project.starterContextPacks ?? []).length ||
      project.workspaceState?.primaryObjective,
  );

const activeReviews = (project: Project) => active(project.handoffReviews);
const activeHandoffs = (project: Project) => active(project.codexHandoffs);
const activeFeedback = (project: Project) => active(project.codexExecutionFeedback);
const activeRepoIntakes = (project: Project) => active(project.repositoryIntakes);
const activeDeliveryPackages = (project: Project) => active(project.repoDeliveryPackages);

export const getPendingProjectReviewCount = (project: Project) =>
  project.resourceCounts?.pendingReviews ??
  (project.starterReviewItems ?? []).filter((item) => item.attribution?.approvalState === "pending").length;

export const getBuildLoopModuleExplanation = (moduleId: BuildLoopModuleId): BuildLoopModuleExplanation => {
  const explanations: Record<BuildLoopModuleId, BuildLoopModuleExplanation> = {
    "source-library": {
      title: "Source Library",
      useWhen: "Use this when original docs, links, notes, screenshots, or repo material should enter the project memory.",
      outputs: "Review-ready source records, extracted media hints, and context inputs.",
      nextStep: "Queue important source material for Review Queue or use it to shape context packs.",
    },
    "review-queue": {
      title: "Review Queue",
      useWhen: "Use this when generated or imported information needs human approval before it becomes project truth.",
      outputs: "Accepted, edited, merged, converted, or rejected project knowledge.",
      nextStep: "Approved knowledge can feed Workspace, documentation, context packs, and repo planning.",
    },
    "codex-skills": {
      title: "Codex Skills",
      useWhen: "Use this when a project needs reusable build profiles, validation commands, and quality gates.",
      outputs: "Active skill blocks for Repo Builder, Prompt Builder, Execution Center, and Codex handoffs.",
      nextStep: "Enable the recommended skills, then shape the repository or generate a handoff.",
    },
    "repo-builder": {
      title: "Repo Builder",
      useWhen: "Use this when the project needs repository intake, foundation setup, expansion planning, delivery packages, or repo state snapshots.",
      outputs: "Repository intake, blueprints, expansion briefs, delivery packages, work plans, repo snapshots, and handoff candidates.",
      nextStep: "Create a delivery package and convert it into a Codex handoff.",
    },
    "codex-handoffs": {
      title: "Codex Handoffs",
      useWhen: "Use this when a delivery package or repo gap must become a scoped Codex instruction.",
      outputs: "Copyable Codex prompts, allowed files, validation matrix, rollback plan, and simulated impact reviews.",
      nextStep: "Review impact, run the approved prompt in Codex, then capture execution feedback.",
    },
    "session-packs": {
      title: "Session Packs",
      useWhen: "Use this when an approved handoff needs a controlled Codex session input bundle.",
      outputs: "Markdown/JSON session pack with handoff, impact review, skills, validation, rollback and feedback template.",
      nextStep: "Run the session in Codex and paste the final report into Execution Feedback.",
    },
    "execution-feedback": {
      title: "Execution Feedback",
      useWhen: "Use this after Codex reports what changed, which commands ran, and what remains unresolved.",
      outputs: "User-provided execution evidence, changed-file claims, validation results, follow-up gaps, and follow-up handoffs.",
      nextStep: "Accept evidence or create a follow-up handoff for unresolved issues.",
    },
    "build-loop": {
      title: "Build Loop",
      useWhen: "Use this when you need the single cockpit for the repo-building cycle.",
      outputs: "Current phase, next action, risks, validation coverage, skill coverage, and walkthrough progress.",
      nextStep: "Open the recommended module and continue the loop.",
    },
    "execution-center": {
      title: "Execution Center",
      useWhen: "Use this when planned work needs to be sequenced into implementation tasks and runtime gates.",
      outputs: "Execution briefs, task previews, validation gates, and work-session context.",
      nextStep: "Use Codex Handoffs for repo-changing work and return feedback afterward.",
    },
    history: {
      title: "History",
      useWhen: "Use this when you need the timeline of accepted decisions, handoffs, feedback, and repo-building artifacts.",
      outputs: "Traceable project events and audit-friendly build history.",
      nextStep: "Use the latest event to decide the next Build Loop action.",
    },
    "audit-center": {
      title: "Audit Center",
      useWhen: "Use this when blockers, readiness gaps, or release-risk signals need a consolidated view.",
      outputs: "Audit findings, readiness scores, module blockers, and regression-check hints.",
      nextStep: "Resolve high-risk findings through Build Loop modules.",
    },
    workspace: {
      title: "Workspace",
      useWhen: "Use this as the daily operating home for project context and current focus.",
      outputs: "Active objective, context-pack access, focus state, and Build Loop entry points.",
      nextStep: "Continue the Build Loop or open the module matching the current focus.",
    },
    projects: {
      title: "Projects",
      useWhen: "Use this to start a new project or choose which project memory to continue.",
      outputs: "Project selection, next action, and unified Start flow entry.",
      nextStep: "Open Start for a new project or Continue build loop for an existing one.",
    },
  };
  return explanations[moduleId];
};

const phaseStepMap: Record<BuildLoopPhase, BuildLoopWalkthroughStepId> = {
  start: "start-project",
  context: "add-sources-or-repo-intake",
  "repo-intake": "add-sources-or-repo-intake",
  "repo-shaping": "shape-repo",
  handoff: "create-codex-handoff",
  "impact-review": "review-impact",
  execution: "execute-in-codex",
  feedback: "add-execution-feedback",
  "follow-up": "continue-next-loop",
  stable: "continue-next-loop",
};

const getRawStepState = (project: Project, stepId: BuildLoopWalkthroughStepId) => {
  const handoffs = activeHandoffs(project);
  const reviews = activeReviews(project);
  const feedback = activeFeedback(project);
  const shaped = active(project.repoBlueprints).length || active(project.repoExpansionBriefs).length || active(project.repoStateSnapshots).length || active(project.repoWorkPlans).length;
  const approvedReview = reviews.some((review) => review.decision === "approved");
  const acceptedFeedback = feedback.some((item) => item.evidenceStatus === "accepted");
  switch (stepId) {
    case "start-project":
      return Boolean(project.firstRun || project.workspaceState || project.dna);
    case "add-sources-or-repo-intake":
      return hasContext(project) && (hasLinkedRepositoryEvidence(project) || active(project.sourceLibrary).length > 0 || activeRepoIntakes(project).length > 0 || Boolean(project.firstRun));
    case "review-context":
      return getPendingProjectReviewCount(project) === 0;
    case "configure-skills":
      return (project.resourceCounts?.enabledSkills ?? 0) > 0 || (project.codexSkills ?? []).some((item) => item.enabled);
    case "shape-repo":
      return Boolean(shaped || activeRepoIntakes(project).length);
    case "create-delivery-package":
      return activeDeliveryPackages(project).length > 0;
    case "create-codex-handoff":
      return handoffs.length > 0;
    case "review-impact":
      return reviews.length > 0;
    case "create-session-pack":
      return (project.codexSessionPacks ?? []).some((pack) => !pack.archived);
    case "execute-in-codex":
      return approvedReview;
    case "add-execution-feedback":
      return feedback.length > 0;
    case "continue-next-loop":
      return acceptedFeedback;
  }
};

export const getBuildLoopStepStatus = (project: Project, stepId: BuildLoopWalkthroughStepId): BuildLoopWalkthroughStatus => {
  if (getRawStepState(project, stepId)) return "done";
  const current = phaseStepMap[getBuildLoopStatus(project).phase];
  if (current === stepId) return "current";
  const steps = buildStepDefinitions(project);
  const index = steps.findIndex((step) => step.id === stepId);
  const firstOpen = steps.findIndex((step) => !getRawStepState(project, step.id));
  if (index === firstOpen) return "next";
  return index > firstOpen ? "blocked" : "next";
};

const buildStepDefinitions = (project: Project): Omit<BuildLoopWalkthroughStep, "status">[] => [
  {
    id: "start-project",
    label: "Start project",
    what: "Capture direction, project setup, repo profile, and first slice.",
    why: "A project needs a stable memory before repo work is useful.",
    moduleId: "projects",
    route: project.id ? `/projects/${project.id}/workspace` : "/start",
    cta: "Continue build loop",
    blockers: [],
  },
  {
    id: "add-sources-or-repo-intake",
    label: "Add sources or repo intake",
    what: "Save original material or import repository state evidence.",
    why: "Codex instructions become safer when they start from preserved context.",
    moduleId: activeRepoIntakes(project).length ? "repo-builder" : "source-library",
    route: activeRepoIntakes(project).length ? `/projects/${project.id}/repo-builder#repository-intake` : `/projects/${project.id}/source-library`,
    cta: activeRepoIntakes(project).length ? "Import repository state" : "Add source material",
    blockers: hasContext(project) ? [] : ["No source material, starter context, linked Git repository, or repository intake is available yet."],
  },
  {
    id: "review-context",
    label: "Review context",
    what: "Approve, edit, merge, or convert candidate knowledge.",
    why: "ProjectBrain keeps generated/imported knowledge review-safe before it affects truth.",
    moduleId: "review-queue",
    route: `/projects/${project.id}/review-queue`,
    cta: "Review pending items",
    blockers: getPendingProjectReviewCount(project) > 0 ? [] : ["No pending review items are available yet."],
  },
  {
    id: "configure-skills",
    label: "Configure skills",
    what: "Enable reusable Codex build profiles for the project.",
    why: "Skills carry validation commands, prompt instructions, and quality checklists into handoffs.",
    moduleId: "codex-skills",
    route: `/projects/${project.id}/skills`,
    cta: "Configure skills",
    blockers: [],
  },
  {
    id: "shape-repo",
    label: "Shape repository",
    what: "Create or refresh repository intake, blueprints, expansion briefs, work plans, and repo snapshots.",
    why: "This turns broad context into concrete repository structure and known gaps.",
    moduleId: "repo-builder",
    route: `/projects/${project.id}/repo-builder`,
    cta: "Shape repository",
    blockers: hasLinkedRepositoryEvidence(project) || active(project.sourceLibrary).length || activeRepoIntakes(project).length || project.firstRun ? [] : ["Add source material or repository state first."],
  },
  {
    id: "create-delivery-package",
    label: "Create delivery package",
    what: "Package files, execution steps, validation commands, and rollback notes.",
    why: "Delivery packages are the bridge from planning to a scoped Codex handoff.",
    moduleId: "repo-builder",
    route: `/projects/${project.id}/repo-builder`,
    cta: "Create delivery package",
    blockers: active(project.repoBlueprints).length || active(project.repoExpansionBriefs).length || active(project.repoStateSnapshots).length ? [] : ["Repo shaping artifacts are not ready yet."],
  },
  {
    id: "create-codex-handoff",
    label: "Create Codex handoff",
    what: "Convert the package or repo gap into a copyable Codex prompt.",
    why: "Handoffs make scope, allowed files, validation, rollback, and report format explicit.",
    moduleId: "codex-handoffs",
    route: `/projects/${project.id}/handoffs`,
    cta: "Create Codex handoff",
    blockers: activeDeliveryPackages(project).length ? [] : ["Create a delivery package before generating a handoff."],
  },
  {
    id: "review-impact",
    label: "Review impact",
    what: "Inspect simulated file impact, risk, safeguards, validation coverage, and rollback coverage.",
    why: "Execution should not start until the handoff has been reviewed for blast radius.",
    moduleId: "codex-handoffs",
    route: `/projects/${project.id}/handoffs`,
    cta: "Review impact",
    blockers: activeHandoffs(project).length ? [] : ["Create a Codex handoff first."],
  },
  {
    id: "create-session-pack",
    label: "Create session pack",
    what: "Bundle the handoff, review, skills, validation plan, rollback notes, repo evidence and feedback template.",
    why: "This becomes the controlled input for the Codex build session and makes feedback easier to evaluate.",
    moduleId: "session-packs",
    route: `/projects/${project.id}/session-packs`,
    cta: "Create session pack",
    blockers: activeReviews(project).some((review) => review.decision === "approved") ? [] : ["Approve or review the handoff impact before packaging the session."],
  },
  {
    id: "execute-in-codex",
    label: "Execute in Codex",
    what: "Run the approved session pack in Codex and keep the final report.",
    why: "ProjectBrain tracks intended work; execution evidence must come back from the actual build session.",
    moduleId: "execution-center",
    route: `/projects/${project.id}/execution`,
    cta: "Open Execution Center",
    blockers: activeReviews(project).some((review) => review.decision === "approved") ? [] : ["Approve an impact review before execution."],
  },
  {
    id: "add-execution-feedback",
    label: "Add execution feedback",
    what: "Paste Codex's final report, changed files, validation output, warnings, and residual risks.",
    why: "Execution feedback is the evidence that closes or continues the loop.",
    moduleId: "execution-feedback",
    route: `/projects/${project.id}/execution-feedback`,
    cta: "Add execution feedback",
    blockers: activeReviews(project).some((review) => review.decision === "approved") ? [] : ["Run an approved Codex handoff first."],
  },
  {
    id: "continue-next-loop",
    label: "Continue next loop",
    what: "Accept evidence, open history, or create a follow-up handoff from unresolved issues.",
    why: "The build loop becomes useful when each round feeds the next safer round.",
    moduleId: "build-loop",
    route: `/projects/${project.id}/build-loop`,
    cta: "Continue build loop",
    blockers: activeFeedback(project).length ? [] : ["Add execution feedback before closing the loop."],
  },
];

export const getFirstTimeBuildLoopSteps = (project: Project): BuildLoopWalkthroughStep[] =>
  buildStepDefinitions(project).map((step) => ({
    ...step,
    status: getBuildLoopStepStatus(project, step.id),
  }));

export const getNextBeginnerAction = (project: Project) => {
  const steps = getFirstTimeBuildLoopSteps(project);
  return steps.find((step) => step.status === "current") ?? steps.find((step) => step.status === "next") ?? steps.at(-1);
};

export const getBuildLoopEmptyState = (project: Project) => {
  const next = getNextBeginnerAction(project);
  const status = getBuildLoopStatus(project);
  if (status.phase === "repo-intake") {
    return {
      title: "Start with repository evidence",
      description: "This looks like an existing-repo project. Import a tree, manifest, package file, or repo notes before shaping delivery packages.",
      cta: "Import repository state",
      route: `/projects/${project.id}/repo-builder#repository-intake`,
    };
  }
  if (!status.skillCoverage.activeCount) {
    return {
      title: "Configure skills before the first build loop",
      description: "Skills add reusable instructions, validation commands, and quality checks to repo packages and handoffs.",
      cta: "Configure skills",
      route: `/projects/${project.id}/skills`,
    };
  }
  return {
    title: next?.label ?? "Continue build loop",
    description: next?.why ?? status.recommendedAction.description,
    cta: next?.cta ?? status.recommendedAction.label,
    route: next?.route ?? status.recommendedAction.route,
  };
};

export const formatBuildLoopWalkthroughMarkdown = (project: Project) => {
  const steps = getFirstTimeBuildLoopSteps(project);
  const next = getNextBeginnerAction(project);
  return [
    `# ${project.name} First-Time Build Loop Walkthrough`,
    "",
    `Current beginner action: ${next?.label ?? "Continue build loop"}`,
    next ? `Route: ${next.route}` : "",
    "",
    "## Steps",
    ...steps.flatMap((step, index) => [
      `### ${index + 1}. ${step.label}`,
      `Status: ${step.status}`,
      `Module: ${getBuildLoopModuleExplanation(step.moduleId).title}`,
      `CTA: ${step.cta}`,
      `What: ${step.what}`,
      `Why: ${step.why}`,
      `Route: ${step.route}`,
      step.blockers.length ? `Blockers: ${step.blockers.join("; ")}` : "Blockers: none",
      "",
    ]),
  ].join("\n");
};
