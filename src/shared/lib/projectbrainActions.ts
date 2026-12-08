import type { ID } from "@/shared/api/types";
import type {
  ActiveContextPackRequest,
  ActionResult,
  CompareSnapshotsRequest,
  CompareSnapshotsResponse,
  CreateBuildEntryRequest,
  CreateContextPackFromWorkspaceRequest,
  CreateRegressionMemoryRequest,
  RegressionToRuleRequest,
  GeneratePromptRequest,
  GeneratePromptResponse,
  MutationEnvelope,
  ReviewSuggestionRequest,
  SavePromptTemplateRequest,
  SuggestionConversionType,
  UpdateContextPackSectionsRequest,
} from "@/shared/api/types";
import { projectBrainClient } from "@/shared/api/projectBrainClient";

type AddItemToContextPackPayload = {
  projectId: ID;
  contextPackId: ID;
  itemType: "feature" | "bug" | "task" | "decision" | "memoryRule" | "regression";
  itemId: ID;
};

type MarkSuggestionReviewedPayload = {
  projectId: ID;
  sourceId: ID;
  reviewed: boolean;
  idempotencyKey?: string;
};

type MarkSuggestionReviewedByActionPayload = {
  projectId: ID;
  sourceId: ID;
  reviewStatus: ReviewSuggestionAction;
  idempotencyKey?: string;
};

type ReviewSuggestionAction = ReviewSuggestionRequest["reviewStatus"];

type SuggestionConversionPayload = {
  projectId: ID;
  sourceId: ID;
  idempotencyKey?: string;
};

type SnapshotCreatePayload = {
  projectId: ID;
  summary: string;
  itemsAdded?: ID[];
  itemsRemoved?: ID[];
  keyRisks?: string[];
};

type PromptGeneratePayload = {
  projectId: ID;
  contextPackId: ID;
  targetTool?: string;
  persona?: string;
  objective?: string;
  featureId?: ID;
  focusAreaId?: ID;
  idempotencyKey?: string;
};

type BuildJournalCreatePayload = {
  projectId: ID;
  goal: string;
  targetTool: string;
  persona: string;
  expectedOutput: string;
  idempotencyKey?: string;
};

type BuildRegressionFromBuildPayload = {
  projectId: ID;
  buildId: ID;
  affectedFeatureIds?: ID[];
  ruleTitle?: string;
  typicalCause?: string;
  idempotencyKey?: string;
};

type ConvertSuggestionResult = {
  targetType: SuggestionConversionType;
  statusMessage: string;
};

const requestId = () => `action-${Math.random().toString(36).slice(2, 10)}`;

const mapReviewStatus = (request: MarkSuggestionReviewedPayload | MarkSuggestionReviewedByActionPayload): ReviewSuggestionAction => {
  if ("reviewStatus" in request) return request.reviewStatus;
  return request.reviewed ? "accept" : "reject";
};

const toActionResult = <T,>(
  data: T,
  details: Omit<ActionResult<T>, "success" | "data"> = {},
): ActionResult<T> => ({
  success: true,
  data,
  ...details,
});

const toFailure = (message: string, error?: unknown, warning?: string): ActionResult<never> => {
  if (error instanceof Error) {
    return {
      success: false,
      message,
      warning,
      error: {
        code: "CLIENT_ERROR",
        message: error.message,
        requestId: requestId(),
      },
    };
  }

  return {
    success: false,
    message,
    warning,
    error: {
      code: "CLIENT_ERROR",
      message: typeof error === "string" ? error : "Unknown action error",
      requestId: requestId(),
    },
  };
};

const runSuggestionConversion = (
  request: SuggestionConversionPayload,
  options: ConvertSuggestionResult,
) => {
  const payload = {
    projectId: request.projectId,
    sourceId: request.sourceId,
    targetType: options.targetType,
    idempotencyKey: request.idempotencyKey,
  };
  projectBrainClient.checks.convertSuggestionToBugTaskRuleDecision(payload);
  return toActionResult(undefined, {
    message: options.statusMessage,
    updatedEntityId: request.sourceId,
    affectedEntities: [request.sourceId],
  });
};

export { CreateContextPackFromWorkspaceRequest, MutationEnvelope };

export const setActiveContextPack = (request: ActiveContextPackRequest): ActionResult<unknown> => {
  try {
    const response = projectBrainClient.contextPacks.setActiveContextPack(request);
    return toActionResult(response.data, {
      message: `Active context pack set to ${request.contextPackId}`,
      updatedEntityId: request.contextPackId,
      affectedEntities: [request.projectId, request.contextPackId],
    });
  } catch (error) {
    return toFailure("Unable to update active context pack.", error);
  }
};

export const markSuggestionReviewed = (request: MarkSuggestionReviewedPayload | MarkSuggestionReviewedByActionPayload) => {
  const reviewStatus = mapReviewStatus(request);
  const reviewRequest: ReviewSuggestionRequest = {
    projectId: request.projectId,
    sourceId: request.sourceId,
    reviewStatus,
    idempotencyKey: request.idempotencyKey,
  };

  try {
    const response = projectBrainClient.checks.reviewSuggestion(reviewRequest);
    return toActionResult(response.data, {
      message: `Suggestion ${reviewStatus} recorded for ${request.sourceId}`,
      updatedEntityId: request.sourceId,
      affectedEntities: [request.sourceId],
    });
  } catch (error) {
    return toFailure("Unable to persist review state.", error);
  }
};

export const addItemToContextPack = (request: AddItemToContextPackPayload): ActionResult<unknown> => {
  const mapSections = (itemType: AddItemToContextPackPayload["itemType"], itemId: ID): UpdateContextPackSectionsRequest["sections"] => {
    switch (itemType) {
      case "feature":
        return { featureIds: [itemId] };
      case "bug":
        return { bugIds: [itemId] };
      case "task":
        return { taskIds: [itemId] };
      case "decision":
        return { decisionIds: [itemId] };
      case "memoryRule":
        return { memoryRuleIds: [itemId] };
      case "regression":
        return { regressions: [itemId] };
      default:
        return { featureIds: [] };
    }
  };

  try {
    if (request.itemType === "memoryRule") {
      const response = projectBrainClient.memory.includeRuleInContextPack({
        memoryRuleId: request.itemId,
        contextPackId: request.contextPackId,
      });
      return toActionResult(response.data, {
        message: `Memory rule ${request.itemId} linked to context pack ${request.contextPackId}.`,
        updatedEntityId: request.contextPackId,
        affectedEntities: [request.contextPackId, request.itemId],
      });
    }

    const response = projectBrainClient.contextPacks.updateContextPackSections({
      contextPackId: request.contextPackId,
      sections: mapSections(request.itemType, request.itemId),
    });

    return toActionResult(response.data, {
      message: `Context pack ${request.contextPackId} updated with ${request.itemType} ${request.itemId}`,
      updatedEntityId: request.contextPackId,
      affectedEntities: [request.contextPackId, request.itemId],
    });
  } catch (error) {
    return toFailure("Unable to update context pack sections.", error);
  }
};

export const convertSuggestionToBugMock = (request: SuggestionConversionPayload): ActionResult<unknown> =>
  runSuggestionConversion(request, {
    targetType: "bug",
    statusMessage: `Suggestion ${request.sourceId} converted to bug preview.`,
  });

export const convertSuggestionToTaskMock = (request: SuggestionConversionPayload): ActionResult<unknown> =>
  runSuggestionConversion(request, {
    targetType: "task",
    statusMessage: `Suggestion ${request.sourceId} converted to task preview.`,
  });

export const convertSuggestionToMemoryRuleMock = (request: SuggestionConversionPayload): ActionResult<unknown> =>
  runSuggestionConversion(request, {
    targetType: "rule",
    statusMessage: `Suggestion ${request.sourceId} converted to memory rule preview.`,
  });

export const createSnapshotMock = (payload: SnapshotCreatePayload) => {
  try {
    const response = projectBrainClient.snapshots.createSnapshot({
      projectId: payload.projectId,
      summary: payload.summary,
      itemsAdded: payload.itemsAdded ?? [],
      itemsRemoved: payload.itemsRemoved ?? [],
      keyRisks: payload.keyRisks ?? [],
    });

    return toActionResult(response.data, {
      message: "Snapshot created.",
      createdEntityId: response.data.id,
      updatedEntityId: response.data.id,
      affectedEntities: [payload.projectId, response.data.id],
    });
  } catch (error) {
    return toFailure("Snapshot creation failed.", error);
  }
};

export const compareSnapshotsMock = (request: CompareSnapshotsRequest) => {
  try {
    const response = projectBrainClient.snapshots.compareSnapshots(request);
    return toActionResult(response.data as CompareSnapshotsResponse, {
      message: `Snapshot comparison prepared for ${request.leftSnapshotId} and ${request.rightSnapshotId}.`,
      affectedEntities: [request.leftSnapshotId, request.rightSnapshotId],
    });
  } catch (error) {
    return toFailure("Snapshot comparison failed.", error);
  }
};

export const convertRegressionToRuleMock = (request: RegressionToRuleRequest) => {
  try {
    const response = projectBrainClient.regressions.convertRegressionToDoNotBreakRule({
      projectId: request.projectId,
      regressionId: request.regressionId,
    });

    return toActionResult(response.data, {
      message: "Regression converted to do-not-break rule preview.",
      updatedEntityId: request.regressionId,
      affectedEntities: [request.projectId, request.regressionId],
    });
  } catch (error) {
    return toFailure("Unable to convert regression to rule.", error);
  }
};

export const generatePromptFromContextPackMock = (request: PromptGeneratePayload) => {
  try {
    const response = projectBrainClient.prompts.generatePromptFromContextPack({
      idempotencyKey: request.idempotencyKey,
      projectId: request.projectId,
      contextPackId: request.contextPackId,
      targetTool: request.targetTool,
      persona: request.persona ?? "delivery-engineer",
      objective: request.objective,
      featureId: request.featureId,
      focusAreaId: request.focusAreaId,
    } as GeneratePromptRequest);

    return toActionResult(response.data as GeneratePromptResponse, {
      message: "Prompt generated from context pack.",
      createdEntityId: response.data?.promptId,
      affectedEntities: [request.contextPackId],
    });
  } catch (error) {
    return toFailure("Prompt generation failed.", error);
  }
};

export const createBuildJournalEntryMock = (payload: BuildJournalCreatePayload) => {
  try {
    const request: CreateBuildEntryRequest = {
      idempotencyKey: payload.idempotencyKey,
      projectId: payload.projectId,
      goal: payload.goal,
      targetTool: payload.targetTool,
      persona: payload.persona,
      expectedOutput: payload.expectedOutput,
    };
    const response = projectBrainClient.buildJournal.createBuildEntry(request);

    return toActionResult(response.data, {
      message: "Build journal entry created.",
      createdEntityId: response.data.id,
      affectedEntities: [response.data.id, payload.projectId],
    });
  } catch (error) {
    return toFailure("Build journal create failed.", error);
  }
};

export const createRegressionFromBuildMock = (request: BuildRegressionFromBuildPayload) => {
  try {
    const allBuilds = projectBrainClient.buildJournal.listBuildRuns(request.projectId).data;
    const build = allBuilds.find((entry) => entry.id === request.buildId);

    if (!build) {
      return toFailure(`Build ${request.buildId} not found for project ${request.projectId}.`, undefined, "No matching build found");
    }

    const response = projectBrainClient.regressions.createRegressionMemory({
      projectId: request.projectId,
      title: `Regression from build ${build.buildNumber}: ${build.goal}`,
      affectedFeatureIds: request.affectedFeatureIds ?? [],
      typicalCause: request.typicalCause ?? build.summary,
      trust: {
        source: build.trust?.source ?? "build-mock",
        confidence: build.trust?.confidence ?? 80,
        evidence: build.trust?.evidence ?? [],
        lastChecked: build.trust?.lastChecked ?? new Date().toISOString(),
        approvalState: "pending",
      },
      ruleTitle: request.ruleTitle,
      idempotencyKey: request.idempotencyKey,
    } as CreateRegressionMemoryRequest);

    return toActionResult(response.data, {
      message: "Regression memory created from build.",
      createdEntityId: response.data.id,
      updatedEntityId: response.data.id,
      affectedEntities: [response.data.id, request.buildId],
    });
  } catch (error) {
    return toFailure("Regression conversion from build failed.", error);
  }
};

export const createPromptTemplateMock = (request: SavePromptTemplateRequest) => {
  try {
    const response = projectBrainClient.prompts.savePromptTemplate(request);
    return toActionResult(response.data, {
      message: `Prompt template ${request.name} saved.`,
      createdEntityId: response.data.id,
      affectedEntities: [response.data.id],
    });
  } catch (error) {
    return toFailure("Save prompt template failed.", error);
  }
};
