import { createReviewPreviewFromAIAction } from "./reviewQueueFixtures.js";
import type {
  AIActionDto,
  AIActionListFilters,
  AIActionRunDto,
  AIActionRunListFilters,
  RunAIActionRequestDto,
} from "../types/api.js";

let runCounter = 1;

export const aiActionFixtures: AIActionDto[] = [
  {
    id: "generate_features",
    projectId: "widefrog",
    label: "Generate Features",
    category: "generation",
    sourceType: ["constitution", "dna", "feature_map", "capture_items"],
    outputTarget: ["review_queue", "roadmap"],
    description: "Generate feature candidates from approved project context.",
    requiresContextPack: true,
    status: "available",
  },
  {
    id: "detect_bugs",
    projectId: "widefrog",
    label: "Detect Bugs",
    category: "analysis",
    sourceType: ["checks", "feature_map", "manual"],
    outputTarget: ["review_queue"],
    description: "Detect bug candidates from checks, notes and build summaries.",
    requiresContextPack: false,
    status: "available",
  },
  {
    id: "classify_notes",
    projectId: "widefrog",
    label: "Classify Notes",
    category: "classification",
    sourceType: ["capture_items", "manual"],
    outputTarget: ["review_queue"],
    description: "Classify captured notes into reviewable candidates.",
    requiresContextPack: false,
    status: "available",
  },
  {
    id: "extract_decisions",
    projectId: "widefrog",
    label: "Extract Decisions",
    category: "extraction",
    sourceType: ["capture_items", "manual"],
    outputTarget: ["review_queue"],
    description: "Extract decision candidates from captured material.",
    requiresContextPack: false,
    status: "available",
  },
  {
    id: "extract_memory_rules",
    projectId: "widefrog",
    label: "Extract Memory Rules",
    category: "extraction",
    sourceType: ["capture_items", "checks", "manual"],
    outputTarget: ["review_queue", "context_pack"],
    description: "Extract do-not-break and workflow memory rule candidates.",
    requiresContextPack: false,
    status: "available",
  },
  {
    id: "update_documentation",
    projectId: "widefrog",
    label: "Update Documentation",
    category: "documentation",
    sourceType: ["feature_map", "manual"],
    outputTarget: ["documentation", "review_queue"],
    description: "Generate deterministic documentation update suggestions.",
    requiresContextPack: false,
    status: "available",
  },
  {
    id: "generate_codex_task",
    projectId: "widefrog",
    label: "Generate Codex Task",
    category: "generation",
    sourceType: ["context_pack", "manual"],
    outputTarget: ["codex_task"],
    description: "Generate a structured Codex task from a context pack.",
    requiresContextPack: true,
    status: "available",
  },
  {
    id: "import_build_summary",
    projectId: "widefrog",
    label: "Import Build Summary",
    category: "extraction",
    sourceType: ["manual"],
    outputTarget: ["review_queue"],
    description: "Turn a build summary into reviewable project-memory candidates.",
    requiresContextPack: false,
    status: "available",
  },
  {
    id: "suggest_roadmap",
    projectId: "widefrog",
    label: "Suggest Roadmap",
    category: "planning",
    sourceType: ["feature_map", "context_pack"],
    outputTarget: ["roadmap", "review_queue"],
    description: "Suggest now/next/later planning candidates.",
    requiresContextPack: true,
    status: "available",
  },
  {
    id: "generate_current_state",
    projectId: "widefrog",
    label: "Generate Current State",
    category: "analysis",
    sourceType: ["constitution", "dna", "feature_map", "context_pack"],
    outputTarget: ["current_state", "review_queue"],
    description: "Summarize what exists, works, is uncertain and is risky.",
    requiresContextPack: true,
    status: "available",
  },
  {
    id: "detect_missing_docs_verification_tests_context_risks",
    projectId: "widefrog",
    label: "Detect Missing Docs, Verification, Tests, Context and Risks",
    category: "analysis",
    sourceType: ["checks", "feature_map", "context_pack"],
    outputTarget: ["review_queue"],
    description: "Detect missing documentation, verification, tests, context and risks.",
    requiresContextPack: false,
    status: "available",
  },
];

export const aiActionRunFixtures: AIActionRunDto[] = [];

export const listAIActionsForProject = (projectId: string): AIActionDto[] =>
  aiActionFixtures.filter((action) => action.projectId === projectId);

export const findAIAction = (
  projectId: string,
  actionId: string,
): AIActionDto | undefined =>
  aiActionFixtures.find(
    (action) => action.projectId === projectId && action.id === actionId,
  );

export const applyAIActionFilters = (
  actions: AIActionDto[],
  filters: AIActionListFilters,
): AIActionDto[] =>
  actions.filter((action) => {
    if (filters.category?.length && !filters.category.includes(action.category)) {
      return false;
    }
    if (
      filters.outputTarget?.length &&
      !filters.outputTarget.some((target) => action.outputTarget.includes(target))
    ) {
      return false;
    }
    if (
      filters.sourceType?.length &&
      !filters.sourceType.some((source) => action.sourceType.includes(source))
    ) {
      return false;
    }
    return true;
  });

export const runAIAction = (
  projectId: string,
  action: AIActionDto,
  body: RunAIActionRequestDto,
): AIActionRunDto => {
  const createdAt = new Date().toISOString();
  const inputSource = body.inputSource ?? action.sourceType[0] ?? "manual";
  const outputTarget = body.outputTarget ?? action.outputTarget[0] ?? "review_queue";
  const objective = body.objective?.trim() || `Run ${action.label}`;
  const runId = `airun-${projectId}-${runCounter++}`;
  const outputText = [
    `Deterministic mock run for ${action.id}.`,
    `Objective: ${objective}.`,
    `Input source: ${inputSource}${body.inputId ? ` (${body.inputId})` : ""}.`,
    `Output target: ${outputTarget}.`,
    "No real AI call was made.",
  ].join("\n");
  const reviewQueuePreview =
    outputTarget === "review_queue"
      ? createReviewPreviewFromAIAction(
          projectId,
          action.id,
          `${action.label} preview`,
          outputText,
        )
      : undefined;
  const run: AIActionRunDto = {
    id: runId,
    projectId,
    actionId: action.id,
    status: "completed",
    inputSource,
    inputId: body.inputId,
    outputTarget,
    objective,
    outputText,
    createdFrom: action.id,
    reviewQueuePreview,
    createdAt,
  };

  aiActionRunFixtures.push(run);
  return run;
};

export const listAIActionRunsForProject = (projectId: string): AIActionRunDto[] =>
  aiActionRunFixtures.filter((run) => run.projectId === projectId);

export const findAIActionRun = (
  projectId: string,
  runId: string,
): AIActionRunDto | undefined =>
  aiActionRunFixtures.find((run) => run.projectId === projectId && run.id === runId);

export const applyAIActionRunFilters = (
  runs: AIActionRunDto[],
  filters: AIActionRunListFilters,
): AIActionRunDto[] =>
  runs.filter((run) => {
    if (filters.actionId?.length && !filters.actionId.includes(run.actionId)) {
      return false;
    }
    if (filters.status?.length && !filters.status.includes(run.status)) return false;
    if (
      filters.outputTarget?.length &&
      !filters.outputTarget.includes(run.outputTarget)
    ) {
      return false;
    }
    if (filters.createdFrom?.length && !filters.createdFrom.includes(run.createdFrom)) {
      return false;
    }
    return true;
  });
