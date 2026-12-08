import {
  evidenceFixtures,
  featureFixtures,
  paginate,
  type PaginationInput,
} from "./featureFixtures.js";
import { findProject } from "./projectFixtures.js";
import type {
  ContextPackDto,
  ContextPackGeneratedBy,
  ContextPackListFilters,
  ContextPackSourceType,
  ContextPackSummaryDto,
  CreateContextPackRequestDto,
  GeneratePromptRequestDto,
  GeneratedPromptDto,
  TrustMetadataDto,
} from "../types/api.js";

const trustNow = "2026-06-04T09:00:00Z";

const coreTrust: TrustMetadataDto = {
  source: "Mock import analysis v1",
  confidence: 94,
  evidence: [
    {
      id: "e-arch-01",
      type: "analysis",
      refId: "arch-widefrog-v1",
      label: "architecture model baseline",
    },
  ],
  lastChecked: trustNow,
  approvalState: "approved",
};

let contextPackCreateCounter = 1;
let promptGenerateCounter = 1;

export const contextPackFixtures: ContextPackDto[] = [
  {
    id: "cp-widefrog-core",
    projectId: "widefrog",
    title: "Core Identity and Streams",
    category: "architecture",
    dna: findProject("widefrog")?.dna ?? {
      vision: "",
      goals: [],
      nonGoals: [],
      targetAudience: "",
      principles: [],
      successMetrics: [],
      maturityStage: "Discovery",
      revision: 0,
      updatedAt: trustNow,
    },
    summary:
      "Authentication and stream modules have the highest evidence value and must stay explicit before adding scope.",
    assumptions: [
      "Identity service is synchronous and can be used across all modules",
      "Streaming stack needs explicit buffering policy",
    ],
    constraints: [
      "No auth regression tolerance above low confidence",
      "Every new feature must include evidence entry",
    ],
    evidence: [
      {
        id: "er-01",
        type: "artifact",
        refId: "f-auth-mfa",
        label: "MFA implementation and evidence",
      },
    ],
    featureIds: ["f-auth-mfa", "f-auth-social"],
    bugIds: ["B-MFA-01"],
    taskIds: ["T-MFA-01"],
    decisionIds: ["D-MFA-01"],
    memoryRuleIds: ["R-UX-01", "R-SEC-02"],
    architectureNotes: [
      "Frontend has domain grouped architecture with shared auth services.",
    ],
    risks: [
      "Streaming regression from queue underflow.",
      "Context mismatch across auth fallback screens.",
    ],
    regressions: ["ck-wide-01"],
    quality: {
      dnaIncluded: true,
      constitutionIncluded: true,
      constraintsIncluded: true,
      featuresIncluded: true,
      evidenceIncluded: true,
      risksIncluded: true,
      memoryIncluded: true,
      doNotBreakIncluded: true,
      verificationIncluded: false,
      score: 88,
    },
    currentFocus: {
      id: "fa-auth",
      title: "Identity and Access",
      purpose: "quality",
    },
    signals: ["open-bug", "stale-evidence", "architecture-risk"],
    trust: coreTrust,
    generatedBy: "import",
    createdAt: "2026-06-03T09:00:00Z",
    updatedAt: trustNow,
  },
  {
    id: "cp-nebula-core",
    projectId: "nebula",
    title: "Onboarding Policy Baseline",
    category: "quality",
    dna: findProject("nebula")?.dna ?? {
      vision: "",
      goals: [],
      nonGoals: [],
      targetAudience: "",
      principles: [],
      successMetrics: [],
      maturityStage: "Discovery",
      revision: 0,
      updatedAt: trustNow,
    },
    summary: "Focus on policy traceability and stable onboarding defaults.",
    assumptions: ["Policy updates are infrequent during execution"],
    constraints: ["Onboarding policy changes must be auditable"],
    evidence: [
      {
        id: "er-02",
        type: "artifact",
        refId: "f-onboard-flow",
        label: "Feature evidence placeholder",
      },
    ],
    featureIds: ["f-onboard-flow"],
    memoryRuleIds: ["R-NB-01"],
    architectureNotes: ["Onboarding is policy-centric and stateful."],
    risks: ["Policy drift risk when role templates are updated externally."],
    quality: {
      dnaIncluded: true,
      constitutionIncluded: false,
      constraintsIncluded: true,
      featuresIncluded: true,
      evidenceIncluded: false,
      risksIncluded: true,
      memoryIncluded: true,
      doNotBreakIncluded: false,
      verificationIncluded: false,
      score: 61,
    },
    currentFocus: {
      id: "fa-onboard",
      title: "Onboarding Policy and Delivery",
      purpose: "architecture",
    },
    signals: ["knowledge-gap", "confidence-drift"],
    trust: {
      ...coreTrust,
      source: "User-defined context pack",
      confidence: 78,
      approvalState: "pending",
    },
    generatedBy: "user",
    createdAt: "2026-06-02T14:00:00Z",
    updatedAt: "2026-06-03T16:00:00Z",
  },
];

export const listContextPacksForProject = (
  projectId: string,
): ContextPackDto[] =>
  contextPackFixtures.filter((contextPack) => contextPack.projectId === projectId);

export const findContextPack = (
  projectId: string,
  contextPackId: string,
): ContextPackDto | undefined =>
  contextPackFixtures.find(
    (contextPack) =>
      contextPack.projectId === projectId && contextPack.id === contextPackId,
  );

export const toContextPackSummary = (
  contextPack: ContextPackDto,
): ContextPackSummaryDto => ({
  projectId: contextPack.projectId,
  contextPackId: contextPack.id,
  title: contextPack.title,
  category: contextPack.category,
  summary: contextPack.summary,
  counts: {
    assumptions: contextPack.assumptions.length,
    constraints: contextPack.constraints.length,
    evidence: contextPack.evidence.length,
    features: contextPack.featureIds?.length ?? 0,
    bugs: contextPack.bugIds?.length ?? 0,
    tasks: contextPack.taskIds?.length ?? 0,
    decisions: contextPack.decisionIds?.length ?? 0,
    memoryRules: contextPack.memoryRuleIds?.length ?? 0,
    risks: contextPack.risks?.length ?? 0,
  },
  qualityScore: contextPack.quality?.score,
  createdAt: contextPack.createdAt,
  updatedAt: contextPack.updatedAt,
});

export const findContextPackSummary = (
  projectId: string,
  contextPackId: string,
): ContextPackSummaryDto | undefined => {
  const contextPack = findContextPack(projectId, contextPackId);
  return contextPack ? toContextPackSummary(contextPack) : undefined;
};

export const listContextPacksPaginated = (
  projectId: string,
  input: PaginationInput,
): ReturnType<typeof paginate<ContextPackDto>> =>
  paginate(listContextPacksForProject(projectId), input);

export const createContextPack = (
  projectId: string,
  request: CreateContextPackRequestDto,
): ContextPackDto | undefined => {
  const project = findProject(projectId);
  if (!project) return undefined;

  const createdAt = new Date().toISOString();
  const selectedFeatureIds =
    request.sourceType === "feature" && request.sourceId
      ? [request.sourceId]
      : featureFixtures
          .filter((feature) => feature.projectId === projectId)
          .map((feature) => feature.id);
  const selectedEvidence = evidenceFixtures.filter(
    (evidence) =>
      evidence.projectId === projectId &&
      (selectedFeatureIds.length === 0 ||
        evidence.featureIds.some((featureId) =>
          selectedFeatureIds.includes(featureId),
        )),
  );
  const packId = `cp-${projectId}-${request.sourceType}-${contextPackCreateCounter++}`;

  const contextPack: ContextPackDto = {
    id: packId,
    projectId,
    title:
      request.title?.trim() ||
      `${project.name} ${request.sourceType.replace("_", " ")} context pack`,
    category: request.sourceType === "feature" ? "feature" : "quality",
    dna: project.dna,
    summary: `Created from project ${projectId} via ${request.sourceType} context source. DNA is always included.`,
    assumptions:
      request.sourceType === "manual"
        ? ["Manual context source requires human review."]
        : ["Generated fixture context should be verified before use."],
    constraints: project.constraints.map((constraint) => constraint.title),
    evidence:
      request.includeEvidence === false
        ? []
        : selectedEvidence.map((evidence) => ({
            id: `er-${evidence.id}`,
            type: "analysis",
            refId: evidence.id,
            label: evidence.linkedEntity.label,
          })),
    signals: ["fixture-generated", request.sourceType],
    ...(request.includeFeatures === false ? {} : { featureIds: selectedFeatureIds }),
    ...(request.includeMemoryRules === false
      ? {}
      : { memoryRuleIds: project.memoryRules.map((rule) => rule.id) }),
    ...(request.includeArchitecture === false
      ? {}
      : {
          architectureNotes: [
            `Architecture notes are fixture-generated for ${project.name}.`,
          ],
        }),
    ...(request.includeRisks === false
      ? {}
      : { risks: ["Fixture risk: generated context still needs review."] }),
    ...(request.includeRegressions === false ? {} : { regressions: [] }),
    quality: {
      dnaIncluded: true,
      constitutionIncluded: Boolean(project.constitution),
      constraintsIncluded: true,
      featuresIncluded: request.includeFeatures !== false,
      evidenceIncluded: request.includeEvidence !== false,
      risksIncluded: request.includeRisks !== false,
      memoryIncluded: request.includeMemoryRules !== false,
      doNotBreakIncluded: true,
      verificationIncluded: false,
      score: request.includeEvidence === false ? 58 : 74,
    },
    trust: {
      source: "deterministic fixture context-pack create",
      confidence: request.includeEvidence === false ? 64 : 82,
      evidence: [],
      lastChecked: createdAt,
      approvalState: "pending",
    },
    generatedBy: toGeneratedBy(request.sourceType),
    createdAt,
    updatedAt: createdAt,
  };

  contextPackFixtures.push(contextPack);
  return contextPack;
};

export const generatePrompt = (
  projectId: string,
  request: GeneratePromptRequestDto,
): GeneratedPromptDto | undefined => {
  const contextPack = findContextPack(projectId, request.contextPackId);
  if (!contextPack) return undefined;

  const createdAt = new Date().toISOString();
  const id = `prompt-${projectId}-${promptGenerateCounter++}`;
  const expectedOutput =
    request.expectedOutput?.trim() || "Clear implementation notes and validation steps.";
  const generatedText = [
    `Generated from context pack ${contextPack.id} (${contextPack.title}).`,
    `Target tool: ${request.targetTool}.`,
    `Persona: ${request.persona}.`,
    `Objective: ${request.objective.trim()}.`,
    `Expected output: ${expectedOutput}`,
    `Context summary: ${contextPack.summary}`,
    `Project vision: ${contextPack.dna.vision}`,
    `Relevant features: ${(contextPack.featureIds ?? []).join(", ") || "none"}.`,
    `Risks: ${(contextPack.risks ?? []).join(" ") || "none listed"}.`,
    "Use only the supplied context pack facts and mark uncertainty explicitly.",
  ].join("\n");

  return {
    id,
    projectId,
    contextPackId: contextPack.id,
    targetTool: request.targetTool,
    persona: request.persona,
    objective: request.objective.trim(),
    expectedOutput,
    generatedText,
    generatedFrom: "context-pack",
    createdAt,
  };
};

export const applyContextPackFilters = (
  contextPacks: ContextPackDto[],
  filters: ContextPackListFilters,
): ContextPackDto[] => {
  const generatedBy = filters.source ?? filters.generatedBy;

  return contextPacks.filter((contextPack) => {
    if (filters.category?.length && !filters.category.includes(contextPack.category)) {
      return false;
    }
    if (generatedBy?.length && !generatedBy.includes(contextPack.generatedBy)) {
      return false;
    }
    if (
      filters.confidence !== undefined &&
      contextPack.trust.confidence !== filters.confidence
    ) {
      return false;
    }

    return true;
  });
};

const toGeneratedBy = (
  sourceType: ContextPackSourceType,
): ContextPackGeneratedBy => {
  if (sourceType === "check") return "check-run";
  if (sourceType === "manual") return "manual";
  return "user";
};
