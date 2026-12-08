import type {
  BuildHistoryDto,
  BuildListFilters,
  BuildValidationResult,
  CreateBuildRequestDto,
  TrustMetadataDto,
} from "../types/api.js";

const trustNow = "2026-06-04T09:00:00Z";

const trust = (confidence: number): TrustMetadataDto => ({
  source: "deterministic build fixture",
  confidence,
  evidence: [],
  lastChecked: trustNow,
  approvalState: "approved",
});

let buildCounter = 103;

export const buildFixtures: BuildHistoryDto[] = [
  {
    id: "build-wide-01",
    projectId: "widefrog",
    buildNumber: "BLD-101",
    agent: "Build Assistant",
    goal: "Stabilize auth telemetry before stream release.",
    targetTool: "agent-review",
    persona: "delivery-engineer",
    expectedOutput: "Updated telemetry checks and evidence matrix",
    promptContextPackId: "cp-widefrog-core",
    selectedContextPackIds: ["cp-widefrog-core"],
    contextSelectionSummary: "Seed build uses the core context pack as its preserved prompt context.",
    filesChanged: [
      "src/hooks/useMFA.ts",
      "src/services/telemetry.ts",
      "src/components/AuthGuard.tsx",
    ],
    validationResult: "pass",
    regressionsIntroduced: [
      {
        title: "Queue telemetry timing regression in low-bandwidth Safari",
        severity: "medium",
        linkedFeatureIds: ["f-auth-mfa"],
        preventionRule: "R-SEC-02",
      },
    ],
    lessonsLearned: [
      "Route all streaming lifecycle signals through telemetry adapter.",
      "Keep fallback queue handling aligned across auth modules.",
    ],
    linkedFeatureIds: ["f-auth-mfa"],
    source: "import-analysis pipeline",
    summary: "Build passed with pending accessibility review.",
    status: "success",
    createdAt: "2026-06-03T11:30:00Z",
    trust: trust(94),
  },
  {
    id: "build-wide-02",
    projectId: "widefrog",
    buildNumber: "BLD-102",
    agent: "Build Assistant",
    goal: "Create regression guardrails for context-pack prompts.",
    targetTool: "prompt-builder",
    persona: "ai-trainer",
    expectedOutput: "Prompt template + checks mapping + prevention tasks",
    promptContextPackId: "cp-widefrog-core",
    selectedContextPackIds: ["cp-widefrog-core"],
    contextSelectionSummary: "Seed build uses the core context pack as its preserved prompt context.",
    filesChanged: [
      "docs/analysis/context-pack-guidelines.md",
      "src/shared/lib/mock-data.ts",
    ],
    validationResult: "warning",
    regressionsIntroduced: [],
    lessonsLearned: [
      "No new regressions introduced.",
      "Memory pack includes Do-Not-Break constraints by default.",
    ],
    linkedFeatureIds: ["f-auth-mfa", "f-auth-social"],
    source: "mock flow",
    summary: "Context-prompt build finished with warning: one pending knowledge gap.",
    status: "success",
    createdAt: "2026-06-04T08:15:00Z",
    trust: trust(89),
  },
];

export const listBuildsForProject = (projectId: string): BuildHistoryDto[] =>
  buildFixtures.filter((build) => build.projectId === projectId);

export const findBuild = (
  projectId: string,
  buildId: string,
): BuildHistoryDto | undefined =>
  buildFixtures.find((build) => build.projectId === projectId && build.id === buildId);

export const applyBuildFilters = (
  builds: BuildHistoryDto[],
  filters: BuildListFilters,
): BuildHistoryDto[] =>
  builds.filter((build) => {
    if (filters.agent?.length && !filters.agent.includes(build.agent)) return false;
    if (filters.result?.length && !filters.result.includes(build.validationResult)) {
      return false;
    }
    if (filters.status?.length && !filters.status.includes(build.status)) return false;
    if (
      filters.featureId &&
      !build.linkedFeatureIds.includes(filters.featureId) &&
      !build.regressionsIntroduced.some((regression) =>
        regression.linkedFeatureIds.includes(filters.featureId as string),
      )
    ) {
      return false;
    }
    if (
      filters.contextPackId &&
      build.promptContextPackId !== filters.contextPackId
    ) {
      return false;
    }

    return true;
  });

export const createBuild = (
  projectId: string,
  body: CreateBuildRequestDto,
): BuildHistoryDto => {
  const validationResult = toValidationResult(body.validationResult);
  const createdAt = new Date().toISOString();
  const buildNumber = `BLD-${buildCounter++}`;
  const build: BuildHistoryDto = {
    id: `build-${projectId}-${buildNumber.toLowerCase()}`,
    projectId,
    buildNumber,
    agent: body.agent ?? "manual",
    goal: body.goal.trim(),
    targetTool: body.agent ?? "manual",
    persona: body.agent === "codex" ? "codex-agent" : "operator",
    expectedOutput: "Deterministic backend build journal entry.",
    promptContextPackId: body.contextPackId,
    selectedContextPackIds: body.selectedContextPackIds,
    contextSelectionSummary: body.contextSelectionSummary,
    promptId: body.promptId,
    filesChanged: body.filesChanged ?? [],
    validationResult,
    regressionsIntroduced: [],
    lessonsLearned: body.lessonsLearned ?? [],
    linkedFeatureIds: body.linkedFeatureIds ?? [],
    source: "real-backend-r6-fixture",
    summary: `${body.goal.trim()} (${validationResult})`,
    status: validationResult === "fail" ? "failed" : "success",
    createdAt,
    trust: {
      source: "deterministic build create",
      confidence: validationResult === "pass" ? 88 : 70,
      evidence: [],
      lastChecked: createdAt,
      approvalState: "pending",
    },
  };

  buildFixtures.push(build);
  return build;
};

const toValidationResult = (
  value: string | undefined,
): BuildValidationResult => {
  if (value === "fail" || value === "warning" || value === "pass") return value;
  return "pass";
};
