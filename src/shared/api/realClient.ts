import { httpClient } from "./httpClient";
import { apiPaths } from "@projectbrain/contracts";
import type {
  ApiResponse,
  PaginatedListResponse,
  ActiveContextPackRequest,
  CreateProjectRequest,
  CreateContextPackFromWorkspaceRequest,
  GeneratePromptRequest,
  GeneratePromptResponse,
  ID,
  ProjectInsight,
  UpdateProjectRequest,
} from "./types";
import type { BlueprintDepth, BlueprintImpactReport, BlueprintNodeRun, BlueprintPlan, BlueprintRepoExportBundle } from "@/shared/lib/blueprintEngine";
import type { ReleaseEvidenceCapturePayload } from "@/shared/lib/releaseEvidence";
import type { GitSourceSyncResult, PortfolioAnalysisJob, PortfolioAnalysisResultPage, PortfolioControlPlane, PortfolioReconciliation, PortfolioRepositoryRecord, PortfolioRuntime } from "./portfolioTypes";
export type { GitSourceSyncResult, PortfolioAnalysisJob, PortfolioAnalysisResult, PortfolioAnalysisResultPage, PortfolioControlPlane, PortfolioReconciliation, PortfolioRepositoryRecord, PortfolioRuntime } from "./portfolioTypes";
export type { BackendHealthStatus, BackendSystemReadinessStatus } from "./systemTypes";
import type { ProjectPulse, SavedView } from "./operatingSystemTypes";
  export type { AttentionResponse, AutonomySimulation, CommandIntent, CompletionEvaluation, DiagnosticHistoryEntry, DiagnosticReport, EvidenceGraphResponse, KnowledgeConflict, ProjectKnowledgeEntry, ProjectKnowledgeResponse, ProjectPulse, SavedView, WorkGraphSnapshot } from "./operatingSystemTypes";
import { healthApi, operatingSystemApi } from "./operatingSystemApi";
import type {
  AIAction,
  BrainstormSeed,
  BrainstormSession,
  BuildHistoryItem,
  CaptureItem,
  CheckItem,
  ContextPack,
  CurrentStateReport,
  DocumentationItem,
  CodexTask,
  EvidenceItem,
  EvidenceStrength,
  Feature,
  FeatureGroup,
  KnowledgeItem,
  Initiative,
  MemoryRule,
  OperatingLogEntry,
  Project,
  ProjectDNA,
  RegressionMemory,
  Relationship,
  ReviewQueueItem,
  Snapshot,
  WorkspaceState,
} from "@/shared/lib/model";
import type { FeatureDelivery } from "@/shared/lib/featureDeliveryModel";


export type ContextPackSelectionMode = "workspace" | "ai" | "codex" | "documentation" | "validation";

export type ContextPackSelectionTargetType =
  | "project"
  | "feature"
  | "bug"
  | "task"
  | "decision"
  | "memory-rule"
  | "knowledge"
  | "documentation"
  | "build";

export type ContextPackSelectionRequest = {
  mode?: ContextPackSelectionMode;
  intent?: string;
  targetType?: ContextPackSelectionTargetType;
  targetId?: ID;
  maxPacks?: number;
  includeUnapproved?: boolean;
};

export type ContextPackSelectionCandidate = {
  contextPackId: ID;
  title: string;
  category: ContextPack["category"];
  score: number;
  reasons: string[];
  warnings: string[];
  qualityScore?: number;
  confidence: number;
  approvalState: "pending" | "approved" | "rejected" | "blocked";
  generatedBy: ContextPack["generatedBy"];
};

export type ContextPackSelectionResponse = {
  projectId: ID;
  mode: ContextPackSelectionMode;
  intent: string;
  targetType?: ContextPackSelectionTargetType;
  targetId?: ID;
  selectedContextPackIds: ID[];
  primaryContextPackId?: ID;
  candidates: ContextPackSelectionCandidate[];
  decisionSummary: string;
  generatedAt: string;
};

type WorkspaceReadResponse = Partial<WorkspaceState> & {
  workspaceState?: WorkspaceState;
  activeContextPackId?: ID;
  focusAreas?: WorkspaceState["focusAreas"];
  healthSummary?: {
    openTasksCount?: number;
    openBugCount?: number;
  };
};

type BackendPromptResponse = GeneratePromptResponse & {
  id?: ID;
  generatedText: string;
};

type BackendAcceptedTruthItemDto = {
  id: ID;
  projectId: ID;
  sourceReviewItemId: ID;
  kind:
    | "feature"
    | "bug"
    | "task"
    | "decision"
    | "memory_rule"
    | "documentation"
    | "knowledge"
    | "risk"
    | "assumption"
    | "open_question";
  title: string;
  summary: string;
  status: "accepted" | "converted" | "merged";
  source: string;
  confidence: number;
  evidenceStrength: EvidenceStrength;
  createdAt: string;
  updatedAt: string;
};

export type RealAcceptedTruthItem = {
  id: ID;
  projectId: ID;
  sourceReviewItemId: ID;
  kind:
    | "feature"
    | "bug"
    | "task"
    | "decision"
    | "memory-rule"
    | "documentation"
    | "knowledge"
    | "risk"
    | "assumption"
    | "open-question";
  title: string;
  summary: string;
  status: "accepted" | "converted" | "merged";
  source: string;
  confidence: number;
  evidenceStrength: EvidenceStrength;
  createdAt: string;
};

type BackendProjectUpdateDto = {
  id: ID;
  projectId: ID;
  sourceTruthItemId: ID;
  kind: BackendAcceptedTruthItemDto["kind"];
  title: string;
  summary: string;
  targetArea:
    | "feature-map"
    | "bugs"
    | "tasks"
    | "decisions"
    | "memory"
    | "documentation"
    | "knowledge"
    | "risks"
    | "questions";
  status: "draft" | "ready" | "applied";
  confidence: number;
  evidenceStrength: EvidenceStrength;
  createdAt: string;
  updatedAt: string;
  appliedAt?: string;
};

export type RealProjectUpdateItem = {
  id: ID;
  projectId: ID;
  sourceTruthItemId: ID;
  kind: RealAcceptedTruthItem["kind"];
  title: string;
  summary: string;
  targetArea: BackendProjectUpdateDto["targetArea"];
  status: BackendProjectUpdateDto["status"];
  confidence: number;
  evidenceStrength: EvidenceStrength;
  createdAt: string;
  appliedAt?: string;
};

type BackendOperatingLogEntryDto = OperatingLogEntry & {
  importance?: "critical" | "important" | "normal" | "low";
  createdAt?: string;
  updatedAt?: string;
};

export type RealReleaseEvidenceRecord = {
  id: ID;
  projectId: ID;
  capturedAt: string;
  kind:
    | "validation"
    | "tower_smoke"
    | "browser_audit"
    | "backup"
    | "restore_dry_run"
    | "deployment"
    | "release_gate"
    | "operator_note";
  title: string;
  summary: string;
  status: "captured" | "verified" | "rejected" | "superseded";
  command?: string;
  outputText?: string;
  route?: string;
  source: string;
  confidence: number;
  metadata?: Record<string, unknown>;
  approvalState: "pending" | "approved" | "rejected" | "blocked";
  evidenceStrength: EvidenceStrength;
  verificationState: "unverified" | "needs evidence" | "verified" | "blocked";
  createdBy: string;
  verifiedAt?: string;
  verifiedBy?: string;
  createdAt: string;
  updatedAt: string;
};

type BackendActionResult = {
  success: boolean;
  message: string;
  createdEntityId?: ID;
  updatedEntityId?: ID;
  affectedEntities?: ID[];
};

export type ReviewActionSyncResult = {
  applied: boolean;
  action: "accept" | "reject";
  reviewItemId: ID;
  initiativeId?: ID;
  featureId?: ID;
  acceptedTruthId?: ID;
  affectedEntities: ID[];
  message: string;
};

export type ReviewQueueActionResult = BackendActionResult & {
  blueprintSync?: unknown;
  brainstormSync?: unknown;
  initiativeSync?: ReviewActionSyncResult;
};


export type RealHandoffBundle = {
  id: ID;
  projectId: ID;
  target: "context-pack" | "codex-task" | "current-state";
  title: string;
  markdown: string;
  qualityScore: number;
  primaryContextPackId?: ID;
  selectedContextPackIds?: ID[];
  sourceTruthItemIds: ID[];
  sourceReviewItemIds: ID[];
  sourceCaptureItemIds: ID[];
  sourceProjectUpdateIds: ID[];
  sourceOperatingLogEntryIds: ID[];
  status: "draft" | "ready" | "used" | "archived";
  approvalState: "pending" | "approved" | "rejected" | "blocked";
  createdAt: string;
  updatedAt: string;
};

type BackendCurrentStateReportDto = CurrentStateReport & {
  source: string;
  approvalState: "pending" | "approved" | "rejected" | "blocked";
  createdAt: string;
  updatedAt: string;
};

type BackendHandoffBundleDto = RealHandoffBundle;

type BackendCodexTaskDto = CodexTask & {
  handoffBundleId?: ID;
  selectedContextPackIds?: ID[];
  contextSelectionSummary?: string;
  status: "draft" | "ready" | "exported" | "imported" | "reviewed";
  createdAt: string;
  updatedAt: string;
};

type BackendCodexImportResult = {
  importDto: {
    id: ID;
    projectId: ID;
    codexTaskId?: ID;
    sourceRun: string;
    summary: string;
    contextPackId?: ID;
    selectedContextPackIds?: ID[];
    contextSelectionSummary?: string;
    extractedReviewItemIds: ID[];
    status: "imported" | "reviewed" | "partially accepted" | "rejected";
    createdAt: string;
    updatedAt: string;
  };
  mutation: BackendActionResult;
};

type BackendCaptureItemDto = {
  id: ID;
  projectId: ID;
  type:
    | "note"
    | "idea"
    | "bug"
    | "build_summary"
    | "codex_output"
    | "chatgpt_output"
    | "error_log"
    | "docs_snippet";
  title: string;
  content: string;
  source: string;
  status: "captured" | "classified" | "in_review";
  classificationType?:
    | "feature"
    | "bug"
    | "task"
    | "decision"
    | "memory_rule"
    | "assumption"
    | "open_question"
    | "risk"
    | "knowledge"
    | "documentation_update";
  confidence?: number;
  evidenceStrength?: EvidenceStrength;
  suggestedAction?: string;
  createdAt: string;
  updatedAt: string;
  linkedReviewItemId?: ID;
};

type BackendReviewQueueItemDto = {
  id: ID;
  projectId: ID;
  type:
    | "feature"
    | "bug"
    | "task"
    | "memory_rule"
    | "decision"
    | "knowledge"
    | "assumption"
    | "open_question"
    | "risk"
    | "documentation_update"
    | "architecture_conflict"
    | "missing_evidence";
  title: string;
  description: string;
  priority: ReviewQueueItem["priority"];
  status: "pending" | "accepted" | "rejected" | "merged" | "converted";
  source: string;
  confidence: number;
  evidenceStrength: ReviewQueueItem["evidenceStrength"];
  verificationState: ReviewQueueItem["verificationState"];
  suggestedAction: string;
  attentionRequired?: boolean;
  sourceType?: string;
  notes?: string;
  targetEntityId?: ID;
  convertedTarget?: string;
  createdEntityId?: ID;
  createdAt: string;
  updatedAt: string;
  blueprint?: {
    graphId?: ID;
    nodeId?: ID;
    outputPath?: string;
    contextPackId?: ID;
    selectedContextPackIds?: ID[];
  };
};

type BackendCodeEvidenceDto = {
  file: string;
  lines: string;
  type: "Logic" | "UI" | "Hook" | "Config";
  link?: string;
};

type BackendFeatureDto = {
  id: ID;
  projectId: ID;
  groupId: ID;
  name: string;
  description: string;
  status: Feature["status"];
  lifecycle?: Feature["lifecycle"];
  intent?: string;
  initiativeId?: ID;
  evidenceStrength?: Feature["evidenceStrength"];
  confidence: number;
  health: number;
  bugCount: number;
  taskCount: number;
  decisionCount: number;
  codeEvidence?: BackendCodeEvidenceDto[];
  aiSuggestionCount?: number;
  evidenceIds?: ID[];
};

type BackendFeatureGroupDto = {
  id: ID;
  projectId: ID;
  name: string;
  description?: string;
  focusArea?: FeatureGroup["focusArea"];
  featureIds?: ID[];
};

type BackendEvidenceDto = EvidenceItem & {
  projectId?: ID;
  featureIds?: ID[];
};

const toTrust = (
  source: string,
  confidence: number,
  evidenceIds: ID[] = [],
): Feature["trust"] => ({
  source,
  confidence,
  evidence: evidenceIds.map((id) => ({
    id,
    type: "analysis",
    refId: id,
    label: id,
  })),
  lastChecked: new Date().toISOString(),
  approvalState: "pending",
});

const mapBackendEvidence = (evidence: BackendEvidenceDto): EvidenceItem => ({
  id: evidence.id,
  type: evidence.type,
  linkedEntity: evidence.linkedEntity,
  featureIds: evidence.featureIds,
  source: evidence.source,
  confidence: evidence.confidence,
  reason: evidence.reason,
  lastSeen: evidence.lastSeen,
  approvalState: evidence.approvalState,
  trustEvidence: evidence.trustEvidence,
  route: evidence.route,
});

const mapBackendFeature = (feature: BackendFeatureDto): Feature => {
  const evidenceIds = feature.evidenceIds ?? [];

  return {
    id: feature.id,
    name: feature.name,
    description: feature.description,
    status: feature.status,
    lifecycle: feature.lifecycle,
    intent: feature.intent,
    initiativeId: feature.initiativeId,
    evidenceStrength: feature.evidenceStrength,
    confidence: feature.confidence,
    health: feature.health,
    bugs: [],
    tasks: [],
    decisions: [],
    codeEvidence: feature.codeEvidence ?? [],
    aiSuggestions: [],
    trust: toTrust(
      "real-backend-feature-read",
      feature.confidence,
      evidenceIds,
    ),
  };
};

const mapBackendFeatureGroup = (
  group: BackendFeatureGroupDto,
  features: BackendFeatureDto[],
): FeatureGroup => ({
  id: group.id,
  name: group.name,
  description: group.description,
  focusArea: group.focusArea,
  features: features
    .filter(
      (feature) =>
        feature.groupId === group.id || group.featureIds?.includes(feature.id),
    )
    .map(mapBackendFeature),
});

const unwrapPaginatedItems = async <T>(
  response: Promise<ApiResponse<PaginatedListResponse<T>>>,
): Promise<ApiResponse<T[]>> => {
  const envelope = await response;

  return {
    ...envelope,
    data: envelope.data.items,
  };
};

const unwrapWorkspaceState = async (
  response: Promise<ApiResponse<WorkspaceReadResponse>>,
): Promise<ApiResponse<WorkspaceState>> => {
  const envelope = await response;

  const workspaceRead = envelope.data;
  const workspaceState = workspaceRead.workspaceState;

  const data =
    workspaceState ??
    ({
      projectId: workspaceRead.projectId ?? "",
      activeContextPackId: workspaceRead.activeContextPackId,
      primaryObjective: workspaceRead.primaryObjective ?? "",
      focusAreas: workspaceRead.focusAreas ?? [],
      openTasksCount:
        workspaceRead.openTasksCount ??
        workspaceRead.healthSummary?.openTasksCount ??
        0,
      openBugCount:
        workspaceRead.openBugCount ??
        workspaceRead.healthSummary?.openBugCount ??
        0,
      activeSection: workspaceRead.activeSection ?? "workspace",
      updatedAt: workspaceRead.updatedAt ?? envelope.meta.timestamp,
      notes: workspaceRead.notes ?? [],
    } satisfies WorkspaceState);

  return {
    ...envelope,
    data,
  };
};

const toIdempotencyHeaders = (key?: string) => ({
  "Idempotency-Key": key ?? `pb-ui-${Date.now()}-${Math.random().toString(36).slice(2)}`,
});

const captureTypeToModel = (
  type: BackendCaptureItemDto["type"],
): CaptureItem["sourceType"] => {
  const map: Record<BackendCaptureItemDto["type"], CaptureItem["sourceType"]> =
    {
      note: "note",
      idea: "idea",
      bug: "bug",
      build_summary: "build summary",
      codex_output: "codex output",
      chatgpt_output: "chatgpt output",
      error_log: "error log",
      docs_snippet: "doc snippet",
    };
  return map[type];
};

const captureClassificationToModel = (
  classification?: BackendCaptureItemDto["classificationType"],
): CaptureItem["classification"] => {
  const map: Record<
    NonNullable<BackendCaptureItemDto["classificationType"]>,
    CaptureItem["classification"]
  > = {
    feature: "feature candidate",
    bug: "bug",
    task: "task",
    decision: "decision",
    memory_rule: "memory rule",
    assumption: "assumption",
    open_question: "open question",
    risk: "risk",
    knowledge: "knowledge item",
    documentation_update: "documentation update",
  };
  return classification ? map[classification] : "feature candidate";
};

const reviewTypeToModel = (
  type: BackendReviewQueueItemDto["type"],
): ReviewQueueItem["type"] => {
  const map: Record<
    BackendReviewQueueItemDto["type"],
    ReviewQueueItem["type"]
  > = {
    feature: "feature candidate",
    bug: "bug candidate",
    task: "task candidate",
    memory_rule: "memory rule",
    decision: "decision candidate",
    knowledge: "documentation update",
    assumption: "assumption",
    open_question: "open question",
    risk: "risk",
    documentation_update: "documentation update",
    architecture_conflict: "architecture conflict",
    missing_evidence: "missing evidence",
  };
  return map[type];
};

const convertTargetToBackend = (target: string) =>
  target.toLowerCase().replaceAll(" ", "_") as
    | "feature"
    | "bug"
    | "task"
    | "memory_rule"
    | "decision";

const mapBackendCapture = (
  item: BackendCaptureItemDto,
): CaptureItem & {
  flowState: "captured" | "classified" | "sent_to_review" | "ignored";
  aiPreview: {
    suggestedType: CaptureItem["classification"];
    confidence: number;
    evidenceStrength: EvidenceStrength;
    suggestedAction: string;
  };
} => ({
  id: item.id,
  projectId: item.projectId,
  title: item.title,
  content: item.content,
  sourceType: captureTypeToModel(item.type),
  classification: captureClassificationToModel(item.classificationType),
  capturedAt: item.createdAt,
  linkedReviewItemId: item.linkedReviewItemId,
  attribution: {
    createdBy: "imported",
    sourceRun: item.source,
    approvalState: "pending",
  },
  flowState: item.status === "in_review" ? "sent_to_review" : item.status,
  aiPreview: {
    suggestedType: captureClassificationToModel(item.classificationType),
    confidence: item.confidence ?? 60,
    evidenceStrength: item.evidenceStrength ?? "medium",
    suggestedAction: item.suggestedAction ?? "Send to Review Queue",
  },
});

const mapBackendReviewItem = (
  item: BackendReviewQueueItemDto,
): ReviewQueueItem & {
  reviewStatus: BackendReviewQueueItemDto["status"];
  blueprint?: BackendReviewQueueItemDto["blueprint"];
} => ({
  id: item.id,
  projectId: item.projectId,
  type: reviewTypeToModel(item.type),
  title: item.title,
  description: item.description,
  priority: item.priority,
  source: item.source,
  confidence: item.confidence,
  evidenceStrength: item.evidenceStrength,
  verificationState: item.verificationState,
  suggestedAction: item.suggestedAction,
  attentionRequired: item.attentionRequired,
  sourceType: item.sourceType,
  availableActions: ["accept", "edit", "reject", "merge", "convert"],
  attribution: {
    createdBy: "imported",
    sourceRun: item.source,
    approvalState:
      item.status === "accepted"
        ? "approved"
        : item.status === "rejected"
          ? "rejected"
          : "pending",
  },
  createdAt: item.createdAt,
  reviewStatus: item.status,
  blueprint: item.blueprint,
});

const toContextPackSourceType = (
  source: CreateContextPackFromWorkspaceRequest["source"],
) => (source === "focus" ? "focus_area" : source);

const toPromptRequest = (request: GeneratePromptRequest) => ({
  contextPackId: request.contextPackId,
  targetTool: request.targetTool ?? "codex",
  persona: request.persona ?? "developer",
  objective:
    request.objective ?? "Generate a prompt from the selected context pack.",
});

const mapBackendTruthKind = (
  kind: BackendAcceptedTruthItemDto["kind"],
): RealAcceptedTruthItem["kind"] => {
  const map: Record<
    BackendAcceptedTruthItemDto["kind"],
    RealAcceptedTruthItem["kind"]
  > = {
    feature: "feature",
    bug: "bug",
    task: "task",
    decision: "decision",
    memory_rule: "memory-rule",
    documentation: "documentation",
    knowledge: "knowledge",
    risk: "risk",
    assumption: "assumption",
    open_question: "open-question",
  };
  return map[kind];
};

const mapBackendAcceptedTruth = (
  item: BackendAcceptedTruthItemDto,
): RealAcceptedTruthItem => ({
  id: item.id,
  projectId: item.projectId,
  sourceReviewItemId: item.sourceReviewItemId,
  kind: mapBackendTruthKind(item.kind),
  title: item.title,
  summary: item.summary,
  status: item.status,
  source: item.source,
  confidence: item.confidence,
  evidenceStrength: item.evidenceStrength,
  createdAt: item.createdAt,
});

const mapBackendProjectUpdate = (
  item: BackendProjectUpdateDto,
): RealProjectUpdateItem => ({
  id: item.id,
  projectId: item.projectId,
  sourceTruthItemId: item.sourceTruthItemId,
  kind: mapBackendTruthKind(item.kind),
  title: item.title,
  summary: item.summary,
  targetArea: item.targetArea,
  status: item.status,
  confidence: item.confidence,
  evidenceStrength: item.evidenceStrength,
  createdAt: item.createdAt,
  appliedAt: item.appliedAt,
});

const mapBackendOperatingLogEntry = (
  item: BackendOperatingLogEntryDto,
): OperatingLogEntry => ({
  id: item.id,
  projectId: item.projectId,
  timestamp: item.timestamp,
  type: item.type,
  title: item.title,
  summary: item.summary,
  linkedEntityIds: item.linkedEntityIds ?? [],
  source: item.source,
});

export const realClient = {
  health: healthApi,
  operatingSystem: operatingSystemApi,
  portfolio: {
    getControlPlane: () => httpClient.sharedGet<PortfolioControlPlane>(apiPaths.portfolioControlPlane),
    getRuntime: () => httpClient.sharedGet<PortfolioRuntime>(apiPaths.portfolioRuntime),
    syncSources: () => httpClient.post<GitSourceSyncResult>(apiPaths.portfolioSourceSync, {}),
    listRepositories: () => httpClient.get<PortfolioRepositoryRecord[]>(apiPaths.portfolioRepositories),
    reconcile: (request: { dryRun: boolean; repositoryFullNames?: string[] }) =>
      httpClient.post<PortfolioReconciliation>(apiPaths.portfolioReconcile, request),
    startAnalysis: () => httpClient.post<{ job: { id: string; status: string }; deduplicated: boolean }>(apiPaths.portfolioAnalysisJobs, {}),
    getAnalysisJob: (jobId: string) => httpClient.get<{ job: PortfolioAnalysisJob }>(apiPaths.portfolioAnalysisJob(jobId)),
    getAnalysisResults: (jobId: string, query: { cursor?: string; pageSize?: number; characterBudget?: number } = {}) => {
      const search = new URLSearchParams();
      if (query.cursor) search.set("cursor", query.cursor);
      if (query.pageSize) search.set("pageSize", String(query.pageSize));
      if (query.characterBudget) search.set("characterBudget", String(query.characterBudget));
      const suffix = search.size ? `?${search}` : "";
      return httpClient.get<PortfolioAnalysisResultPage>(`${apiPaths.portfolioAnalysisJobResults(jobId)}${suffix}`);
    },
    cancelAnalysis: (jobId: string) => httpClient.post<{ job: PortfolioAnalysisJob }>(apiPaths.portfolioAnalysisJobCancel(jobId), {}),
    excludeRepository: (repositoryId: string, reason: string) =>
      httpClient.post<PortfolioRepositoryRecord>(apiPaths.portfolioRepositoryExclude(repositoryId), { reason }),
    restoreRepository: (repositoryId: string) =>
      httpClient.post<PortfolioRepositoryRecord>(apiPaths.portfolioRepositoryRestore(repositoryId)),
    listSavedViews: () => httpClient.get<{ items: SavedView[] }>("/api/portfolio/views"),
    createSavedView: (view: { name: string; scope?: "portfolio" | "project"; projectId?: ID; filters?: Record<string, unknown>; isPinned?: boolean }) => httpClient.post<SavedView>("/api/portfolio/views", view),
    updateSavedView: (viewId: ID, view: Partial<{ name: string; scope: "portfolio" | "project"; projectId: ID; filters: Record<string, unknown>; isPinned: boolean }>) => httpClient.patch<SavedView>(`/api/portfolio/views/${viewId}`, view),
    deleteSavedView: (viewId: ID) => httpClient.delete<{ deleted: boolean; id: ID }>(`/api/portfolio/views/${viewId}`),
    listPinnedProjects: () => httpClient.get<{ projectIds: ID[] }>(apiPaths.portfolioPins),
    setProjectPinned: (projectId: ID, pinned: boolean) => httpClient.put<{ projectId: ID; pinned: boolean }>(apiPaths.portfolioPin(projectId), { pinned }),
    getPulse: (window: "24h" | "7d" | "30d" = "7d") => httpClient.get<{ generatedAt: string; window: string; projects: Array<{ projectId: ID; projectName: string; pulse: ProjectPulse }>; significantCompletions: Array<Record<string, unknown>> }>(`/api/portfolio/pulse?window=${window}`),
  },
  projects: {
    listProjects: () => httpClient.get<Project[]>("/api/projects"),
    getProject: (projectId: ID) =>
      httpClient.get<Project>(`/api/projects/${projectId}`),
    createProject: (request: CreateProjectRequest) =>
      httpClient.post<Project>("/api/projects", request),
    updateProject: (projectId: ID, request: UpdateProjectRequest) =>
      httpClient.patch<Project>(`/api/projects/${projectId}`, request),
    syncGitSources: (projectId: ID) => httpClient.post<GitSourceSyncResult>(apiPaths.projectSourceSync(projectId), {}),
  },
  workspace: {
    getWorkspaceState: (projectId: ID) =>
      unwrapWorkspaceState(
        httpClient.get<WorkspaceReadResponse>(
          `/api/projects/${projectId}/workspace`,
        ),
      ),
    updateActiveContextPack: (request: ActiveContextPackRequest) =>
      unwrapWorkspaceState(
        httpClient.patch<WorkspaceReadResponse>(
          `/api/projects/${request.projectId}/workspace/active-context-pack`,
          { contextPackId: request.contextPackId },
        ),
      ),
  },
  projectDNA: {
    getProjectDNA: (projectId: ID) =>
      httpClient.get<ProjectDNA>(`/api/projects/${projectId}/dna`),
  },
  features: {
    listFeatureGroups: async (projectId: ID) => {
      const [groupsEnvelope, featuresEnvelope] = await Promise.all([
        httpClient.get<BackendFeatureGroupDto[]>(
          `/api/projects/${projectId}/feature-groups`,
        ),
        httpClient.get<PaginatedListResponse<BackendFeatureDto>>(
          `/api/projects/${projectId}/features`,
        ),
      ]);

      return {
        ...groupsEnvelope,
        data: groupsEnvelope.data.map((group) =>
          mapBackendFeatureGroup(group, featuresEnvelope.data.items),
        ),
      } satisfies ApiResponse<FeatureGroup[]>;
    },
    listFeatures: async (projectId: ID) => {
      const envelope = await httpClient.get<
        PaginatedListResponse<BackendFeatureDto>
      >(`/api/projects/${projectId}/features`);

      return {
        ...envelope,
        data: envelope.data.items.map(mapBackendFeature),
      } satisfies ApiResponse<Feature[]>;
    },
    getFeature: async (projectId: ID, featureId: ID) => {
      const envelope = await httpClient.get<BackendFeatureDto>(
        `/api/projects/${projectId}/features/${featureId}`,
      );

      return {
        ...envelope,
        data: mapBackendFeature(envelope.data),
      } satisfies ApiResponse<Feature>;
    },
  },
  evidence: {
    listEvidence: async (projectId: ID) => {
      const envelope = await httpClient.get<
        PaginatedListResponse<BackendEvidenceDto>
      >(`/api/projects/${projectId}/evidence`);

      return {
        ...envelope,
        data: envelope.data.items.map(mapBackendEvidence),
      } satisfies ApiResponse<EvidenceItem[]>;
    },
    getEvidence: async (projectId: ID, evidenceId: ID) => {
      const envelope = await httpClient.get<BackendEvidenceDto>(
        `/api/projects/${projectId}/evidence/${evidenceId}`,
      );

      return {
        ...envelope,
        data: mapBackendEvidence(envelope.data),
      } satisfies ApiResponse<EvidenceItem>;
    },
    listEvidenceForFeature: async (projectId: ID, featureId: ID) => {
      const envelope = await httpClient.get<
        PaginatedListResponse<BackendEvidenceDto>
      >(`/api/projects/${projectId}/features/${featureId}/evidence`);

      return {
        ...envelope,
        data: envelope.data.items.map(mapBackendEvidence),
      } satisfies ApiResponse<EvidenceItem[]>;
    },
  },

  blueprints: {
    planBlueprint: (projectId: ID, depth: BlueprintDepth | "auto" = "auto", persist = true) =>
      httpClient.post<BlueprintPlan>(`/api/projects/${projectId}/blueprints/plan`, { depth, persist }),
    getLatestBlueprint: (projectId: ID) =>
      httpClient.get<BlueprintPlan>(`/api/projects/${projectId}/blueprints/latest`),
    runBlueprintNode: (
      projectId: ID,
      graphId: ID,
      nodeId: ID,
      request: { createDocumentation?: boolean; sendToReview?: boolean } = {},
    ) =>
      httpClient.post<BlueprintNodeRun>(
        `/api/projects/${projectId}/blueprints/${graphId}/nodes/${nodeId}/runs`,
        request,
      ),
    exportBlueprint: (projectId: ID, graphId: ID, includeDrafts = false) =>
      httpClient.get<BlueprintRepoExportBundle>(
        `/api/projects/${projectId}/blueprints/${graphId}/export?includeDrafts=${includeDrafts ? "true" : "false"}`,
      ),
    exportBlueprintZip: (projectId: ID, graphId: ID, includeDrafts = false) =>
      httpClient.downloadBlob(
        `/api/projects/${projectId}/blueprints/${graphId}/export.zip?includeDrafts=${includeDrafts ? "true" : "false"}`,
      ),
    regenerateStaleBlueprintNodes: (projectId: ID, graphId: ID, request: { limit?: number; createDocumentation?: boolean; sendToReview?: boolean } = {}) =>
      httpClient.post<{ graphId: ID; regeneratedCount: number; regeneratedNodeIds: ID[]; createdReviewItemIds: ID[]; createdDocumentationItemIds: ID[]; skippedCount: number; message: string }>(
        `/api/projects/${projectId}/blueprints/${graphId}/regenerate-stale`,
        request,
      ),
    regenerateBlueprintNode: (projectId: ID, graphId: ID, nodeId: ID, request: { createDocumentation?: boolean; sendToReview?: boolean } = {}) =>
      httpClient.post<{ graphId: ID; nodeId: ID; previousStatus: string; run: BlueprintNodeRun; message: string }>(
        `/api/projects/${projectId}/blueprints/${graphId}/nodes/${nodeId}/regenerate`,
        request,
      ),
    getBlueprintImpact: (projectId: ID, graphId: ID, nodeId: ID) =>
      httpClient.get<BlueprintImpactReport>(
        `/api/projects/${projectId}/blueprints/${graphId}/nodes/${nodeId}/impact`,
      ),
  },
  contextPacks: {
    listContextPacks: (projectId: ID) =>
      unwrapPaginatedItems(
        httpClient.get<PaginatedListResponse<ContextPack>>(
          `/api/projects/${projectId}/context-packs`,
        ),
      ),
    getContextPack: (projectId: ID, contextPackId: ID) =>
      httpClient.get<ContextPack>(
        `/api/projects/${projectId}/context-packs/${contextPackId}`,
      ),
    getContextPackSummary: (projectId: ID, contextPackId: ID) =>
      httpClient.get(
        `/api/projects/${projectId}/context-packs/${contextPackId}/summary`,
      ),
    createContextPackFromWorkspace: (
      request: CreateContextPackFromWorkspaceRequest,
    ) =>
      httpClient.post<ContextPack>(
        `/api/projects/${request.projectId}/context-packs`,
        {
          sourceType: toContextPackSourceType(request.source),
          sourceId: request.focusAreaId ?? request.featureId,
          includeDNA: true,
          includeFeatures: true,
          includeEvidence: true,
          includeMemoryRules: true,
          includeRisks: true,
          includeRegressions: true,
          includeArchitecture: true,
        },
      ),
    selectContextPacks: (projectId: ID, request: ContextPackSelectionRequest = {}) =>
      httpClient.post<ContextPackSelectionResponse>(
        `/api/projects/${projectId}/context-packs/select`,
        request,
      ),
  },

  checks: {
    listChecks: (projectId: ID) =>
      unwrapPaginatedItems(
        httpClient.get<PaginatedListResponse<CheckItem>>(
          `/api/projects/${projectId}/checks`,
        ),
      ),
  },
  buildJournal: {
    listBuildRuns: (projectId: ID) =>
      unwrapPaginatedItems(
        httpClient.get<PaginatedListResponse<BuildHistoryItem>>(
          `/api/projects/${projectId}/builds`,
        ),
      ),
  },
  regressions: {
    listRegressions: (projectId: ID) =>
      unwrapPaginatedItems(
        httpClient.get<PaginatedListResponse<RegressionMemory>>(
          `/api/projects/${projectId}/regressions`,
        ),
      ),
  },
  snapshots: {
    listSnapshots: (projectId: ID) =>
      unwrapPaginatedItems(
        httpClient.get<PaginatedListResponse<Snapshot>>(
          `/api/projects/${projectId}/snapshots`,
        ),
      ),
  },
  insights: {
    listInsights: (projectId: ID) =>
      unwrapPaginatedItems(
        httpClient.get<PaginatedListResponse<ProjectInsight>>(
          `/api/projects/${projectId}/insights`,
        ),
      ),
  },
  relationships: {
    listRelationships: (projectId: ID) =>
      unwrapPaginatedItems(
        httpClient.get<PaginatedListResponse<Relationship>>(
          `/api/projects/${projectId}/relationships`,
        ),
      ),
  },
  knowledge: {
    listKnowledge: (projectId: ID) =>
      unwrapPaginatedItems(
        httpClient.get<PaginatedListResponse<KnowledgeItem>>(
          `/api/projects/${projectId}/knowledge`,
        ),
      ),
    createKnowledge: (projectId: ID, payload: Partial<KnowledgeItem> & { title: string; content: string }) =>
      httpClient.post<KnowledgeItem>(`/api/projects/${projectId}/knowledge`, payload, { headers: toIdempotencyHeaders() }),
    updateKnowledge: (projectId: ID, knowledgeId: ID, payload: Partial<KnowledgeItem>) =>
      httpClient.patch<KnowledgeItem>(`/api/projects/${projectId}/knowledge/${knowledgeId}`, payload, { headers: toIdempotencyHeaders() }),
  },
  memory: {
    listMemoryRules: (projectId: ID) =>
      unwrapPaginatedItems(
        httpClient.get<PaginatedListResponse<MemoryRule>>(
          `/api/projects/${projectId}/memory-rules`,
        ),
      ),
    createMemoryRule: (projectId: ID, payload: Partial<MemoryRule> & { rule: string }) =>
      httpClient.post<MemoryRule>(`/api/projects/${projectId}/memory-rules`, payload, { headers: toIdempotencyHeaders() }),
    updateMemoryRule: (projectId: ID, ruleId: ID, payload: Partial<MemoryRule>) =>
      httpClient.patch<MemoryRule>(`/api/projects/${projectId}/memory-rules/${ruleId}`, payload, { headers: toIdempotencyHeaders() }),
  },
  documentation: {
    listDocumentationItems: (projectId: ID) =>
      unwrapPaginatedItems(
        httpClient.get<PaginatedListResponse<DocumentationItem>>(
          `/api/projects/${projectId}/documentation-items`,
        ),
      ),
    createDocumentationItem: (projectId: ID, payload: Partial<DocumentationItem> & { title: string }) =>
      httpClient.post<DocumentationItem>(`/api/projects/${projectId}/documentation-items`, payload, { headers: toIdempotencyHeaders() }),
    updateDocumentationItem: (projectId: ID, documentationId: ID, payload: Partial<DocumentationItem>) =>
      httpClient.patch<DocumentationItem>(`/api/projects/${projectId}/documentation-items/${documentationId}`, payload, { headers: toIdempotencyHeaders() }),
  },
  capture: {
    listCaptureItems: async (projectId: ID) => {
      const envelope = await httpClient.get<
        PaginatedListResponse<BackendCaptureItemDto>
      >(apiPaths.captureItems(projectId));
      return {
        ...envelope,
        data: envelope.data.items.map(mapBackendCapture),
      } satisfies ApiResponse<ReturnType<typeof mapBackendCapture>[]>;
    },
    createCaptureItem: async (
      projectId: ID,
      payload: {
        type: BackendCaptureItemDto["type"];
        content: string;
        source?: string;
      },
    ) => {
      const envelope = await httpClient.post<BackendCaptureItemDto>(
        apiPaths.captureItems(projectId),
        payload,
        { headers: toIdempotencyHeaders() },
      );
      return {
        ...envelope,
        data: mapBackendCapture(envelope.data),
      } satisfies ApiResponse<ReturnType<typeof mapBackendCapture>>;
    },
    classifyCaptureItem: async (projectId: ID, captureItemId: ID) =>
      httpClient.patch<{
        captureItemId: ID;
        classificationType: BackendCaptureItemDto["classificationType"];
        confidence: number;
        evidenceStrength: EvidenceStrength;
        suggestedAction: string;
      }>(
        apiPaths.classifyCapture(projectId, captureItemId),
        {},
        { headers: toIdempotencyHeaders() },
      ),
    sendCaptureToReview: (projectId: ID, captureItemId: ID) =>
      httpClient.post<BackendActionResult>(
        apiPaths.sendCaptureToReview(projectId, captureItemId),
        {},
        { headers: toIdempotencyHeaders() },
      ),
  },
  reviewQueue: {
    listReviewItems: async (projectId: ID) => {
      const envelope = await httpClient.get<
        PaginatedListResponse<BackendReviewQueueItemDto>
      >(`/api/projects/${projectId}/review-queue`);
      return {
        ...envelope,
        data: envelope.data.items.map(mapBackendReviewItem),
      } satisfies ApiResponse<ReturnType<typeof mapBackendReviewItem>[]>;
    },
    updateReviewItem: (
      projectId: ID,
      reviewItemId: ID,
      payload: {
        title?: string;
        description?: string;
        priority?: string;
        notes?: string;
      },
    ) =>
      httpClient.patch<BackendReviewQueueItemDto>(
        `/api/projects/${projectId}/review-queue/${reviewItemId}`,
        payload,
        { headers: toIdempotencyHeaders() },
      ),
    acceptReviewItem: (projectId: ID, reviewItemId: ID, reason?: string) =>
      httpClient.post<ReviewQueueActionResult>(
        apiPaths.acceptReview(projectId, reviewItemId),
        { reason },
        { headers: toIdempotencyHeaders() },
      ),
    rejectReviewItem: (projectId: ID, reviewItemId: ID, reason?: string) =>
      httpClient.post<ReviewQueueActionResult>(
        `/api/projects/${projectId}/review-queue/${reviewItemId}/reject`,
        { reason },
        { headers: toIdempotencyHeaders() },
      ),
    mergeReviewItem: (
      projectId: ID,
      reviewItemId: ID,
      targetEntityId: ID,
      reason?: string,
    ) =>
      httpClient.post<BackendActionResult>(
        `/api/projects/${projectId}/review-queue/${reviewItemId}/merge`,
        { targetEntityId, reason },
        { headers: toIdempotencyHeaders() },
      ),
    convertReviewItem: (
      projectId: ID,
      reviewItemId: ID,
      target: string,
      reason?: string,
    ) =>
      httpClient.post<BackendActionResult>(
        `/api/projects/${projectId}/review-queue/${reviewItemId}/convert`,
        { target: convertTargetToBackend(target), reason },
        { headers: toIdempotencyHeaders() },
      ),
  },

  runtimePersistence: {
    listAcceptedTruth: async (projectId: ID) => {
      const envelope = await httpClient.get<
        PaginatedListResponse<BackendAcceptedTruthItemDto>
      >(`/api/projects/${projectId}/accepted-truth`);
      return {
        ...envelope,
        data: envelope.data.items.map(mapBackendAcceptedTruth),
      } satisfies ApiResponse<RealAcceptedTruthItem[]>;
    },
    materializeReviewItemAsTruth: (projectId: ID, reviewItemId: ID) =>
      httpClient.post<BackendActionResult>(
        apiPaths.materializeTruth(projectId, reviewItemId),
        {},
        { headers: toIdempotencyHeaders() },
      ),
    listProjectUpdates: async (projectId: ID) => {
      const envelope = await httpClient.get<
        PaginatedListResponse<BackendProjectUpdateDto>
      >(`/api/projects/${projectId}/project-updates`);
      return {
        ...envelope,
        data: envelope.data.items.map(mapBackendProjectUpdate),
      } satisfies ApiResponse<RealProjectUpdateItem[]>;
    },
    createProjectUpdateFromTruth: (projectId: ID, truthItemId: ID) =>
      httpClient.post<BackendActionResult>(
        apiPaths.createProjectUpdate(projectId, truthItemId),
        {},
        { headers: toIdempotencyHeaders() },
      ),
    applyProjectUpdate: (projectId: ID, projectUpdateId: ID) =>
      httpClient.patch<BackendActionResult>(
        apiPaths.applyProjectUpdate(projectId, projectUpdateId),
        {},
        { headers: toIdempotencyHeaders() },
      ),
    listOperatingLog: async (projectId: ID) => {
      const envelope = await httpClient.get<
        PaginatedListResponse<BackendOperatingLogEntryDto>
      >(`/api/projects/${projectId}/operating-log`);
      return {
        ...envelope,
        data: envelope.data.items.map(mapBackendOperatingLogEntry),
      } satisfies ApiResponse<OperatingLogEntry[]>;
    },
    listReleaseEvidence: async (projectId: ID) => {
      const envelope = await httpClient.get<
        PaginatedListResponse<RealReleaseEvidenceRecord>
      >(`/api/projects/${projectId}/release-evidence`);
      return {
        ...envelope,
        data: envelope.data.items,
      } satisfies ApiResponse<RealReleaseEvidenceRecord[]>;
    },
    createReleaseEvidence: (projectId: ID, payload: ReleaseEvidenceCapturePayload, idempotencyKey?: string) =>
      httpClient.post<RealReleaseEvidenceRecord>(
        `/api/projects/${projectId}/release-evidence`,
        payload,
        { headers: toIdempotencyHeaders(idempotencyKey) },
      ),
    createOperatingLogEntry: (
      projectId: ID,
      payload: {
        type: OperatingLogEntry["type"];
        title: string;
        summary: string;
        linkedEntityIds?: ID[];
        source?: string;
        importance?: "critical" | "important" | "normal" | "low";
      },
    ) =>
      httpClient.post<BackendOperatingLogEntryDto>(
        `/api/projects/${projectId}/operating-log`,
        payload,
        { headers: toIdempotencyHeaders() },
      ),
  },


  runtimeV7: {
    listCurrentStateReports: async (projectId: ID) => {
      const envelope = await httpClient.get<
        PaginatedListResponse<BackendCurrentStateReportDto>
      >(`/api/projects/${projectId}/current-state`);
      return {
        ...envelope,
        data: envelope.data.items,
      } satisfies ApiResponse<CurrentStateReport[]>;
    },
    generateCurrentStateReport: (projectId: ID) =>
      httpClient.post<BackendCurrentStateReportDto>(
        `/api/projects/${projectId}/current-state/generate`,
        {
          source: "frontend-p7-pilot",
          includeOperatingLog: true,
          includeProjectUpdates: true,
          includeReviewQueue: true,
        },
        { headers: toIdempotencyHeaders() },
      ),
    listHandoffBundles: async (projectId: ID) => {
      const envelope = await httpClient.get<
        PaginatedListResponse<BackendHandoffBundleDto>
      >(apiPaths.handoffBundles(projectId));
      return {
        ...envelope,
        data: envelope.data.items,
      } satisfies ApiResponse<RealHandoffBundle[]>;
    },
    createHandoffBundle: (
      projectId: ID,
      payload: {
        target: RealHandoffBundle["target"];
        title?: string;
        includeAcceptedTruth?: boolean;
        includeProjectUpdates?: boolean;
        includeOperatingLog?: boolean;
        autoSelectContext?: boolean;
        selectionIntent?: string;
        contextPackId?: ID;
      },
    ) =>
      httpClient.post<BackendHandoffBundleDto>(
        apiPaths.handoffBundles(projectId),
        payload,
        { headers: toIdempotencyHeaders() },
      ),
    listCodexTasks: async (projectId: ID) => {
      const envelope = await httpClient.get<
        PaginatedListResponse<BackendCodexTaskDto>
      >(`/api/projects/${projectId}/codex-tasks`);
      return {
        ...envelope,
        data: envelope.data.items,
      } satisfies ApiResponse<BackendCodexTaskDto[]>;
    },
    createCodexTaskFromHandoff: (
      projectId: ID,
      handoffBundleId: ID,
      payload?: {
        goal?: string;
        contextPackId?: ID;
        validationCommands?: string[];
        autoSelectContext?: boolean;
        selectionIntent?: string;
      },
    ) =>
      httpClient.post<BackendCodexTaskDto>(
        apiPaths.codexTaskFromHandoff(projectId, handoffBundleId),
        payload ?? {},
        { headers: toIdempotencyHeaders() },
      ),
    importCodexOutput: (
      projectId: ID,
      codexTaskId: ID,
      payload: {
        summary: string;
        outputText?: string;
        sourceRun?: string;
      },
    ) =>
      httpClient.post<BackendCodexImportResult>(
        apiPaths.importCodexOutput(projectId, codexTaskId),
        payload,
        { headers: toIdempotencyHeaders() },
      ),
  },

  brainstorms: {
    listBrainstorms: async (projectId: ID) => {
      const envelope = await httpClient.get<{ items: BrainstormSession[] }>(`/api/projects/${projectId}/brainstorms`);
      return {
        ...envelope,
        data: envelope.data.items,
      } satisfies ApiResponse<BrainstormSession[]>;
    },
    createBrainstorm: (projectId: ID, payload: BrainstormSeed & Partial<Pick<BrainstormSession, "ideas" | "clusters" | "outcomes" | "selectedIdeaIds" | "nextActions" | "status" | "contextSummary" | "generatedBy">>) =>
      httpClient.post<BrainstormSession>(`/api/projects/${projectId}/brainstorms`, payload, { headers: toIdempotencyHeaders() }),
    updateBrainstorm: (projectId: ID, brainstormId: ID, payload: Partial<BrainstormSession>) =>
      httpClient.patch<BrainstormSession>(`/api/projects/${projectId}/brainstorms/${brainstormId}`, payload, { headers: toIdempotencyHeaders() }),
    convertBrainstorm: (
      projectId: ID,
      brainstormId: ID,
      target: "feature" | "documentation" | "context_pack" | "blueprint_node" | "initiative",
    ) =>
      httpClient.post<{
        success: true;
        message: string;
        target: "feature" | "documentation" | "context_pack" | "blueprint_node" | "initiative";
        brainstorm: BrainstormSession;
        createdEntityId?: string;
        reviewItemId?: string;
        targetRoute?: string;
        affectedEntities: string[];
      }>(`/api/projects/${projectId}/brainstorms/${brainstormId}/convert`, { target }, { headers: toIdempotencyHeaders() }),
  },

  initiatives: {
    listInitiatives: async (projectId: ID) => {
      const envelope = await httpClient.get<{ items: Initiative[] }>(`/api/projects/${projectId}/initiatives`);
      return {
        ...envelope,
        data: envelope.data.items,
      } satisfies ApiResponse<Initiative[]>;
    },
    getInitiative: (projectId: ID, initiativeId: ID) =>
      httpClient.get<Initiative>(`/api/projects/${projectId}/initiatives/${initiativeId}`),
    createInitiative: (projectId: ID, input: {
      title: string;
      intent: string;
      priority?: Initiative["priority"];
      status?: Initiative["status"];
      confidence?: number;
      featureIds?: ID[];
      sourceType?: string;
    }) => httpClient.post<Initiative>(`/api/projects/${projectId}/initiatives`, input, { headers: toIdempotencyHeaders() }),
    updateInitiative: (projectId: ID, initiativeId: ID, input: Partial<{
      title: string;
      intent: string;
      priority: Initiative["priority"];
      status: Initiative["status"];
      confidence: number;
      featureIds: ID[];
      approvalState: string;
    }>) => httpClient.patch<Initiative>(`/api/projects/${projectId}/initiatives/${initiativeId}`, input),
    generateFeatureCandidates: (projectId: ID, initiativeId: ID) =>
      httpClient.post<{ initiative: Initiative; candidates: Array<{ id: string; title: string; confidence: number; reviewItemId: string; targetRoute: string }> }>(
        `/api/projects/${projectId}/initiatives/${initiativeId}/feature-candidates`,
        {},
        { headers: toIdempotencyHeaders() },
      ),
    listFeatureDeliveries: async (projectId: ID) => {
      const envelope = await httpClient.get<{ items: FeatureDelivery[] }>(`/api/projects/${projectId}/feature-deliveries`);
      return { ...envelope, data: envelope.data.items } satisfies ApiResponse<FeatureDelivery[]>;
    },
    getFeatureDelivery: (projectId: ID, initiativeId: ID) =>
      httpClient.get<FeatureDelivery>(`/api/projects/${projectId}/feature-deliveries/${initiativeId}`),
    approveFeatureDelivery: (projectId: ID, initiativeId: ID) =>
      httpClient.post<FeatureDelivery>(`/api/projects/${projectId}/feature-deliveries/${initiativeId}/approve`, {}),
    rejectFeatureDelivery: (projectId: ID, initiativeId: ID, reason?: string) =>
      httpClient.post<FeatureDelivery>(`/api/projects/${projectId}/feature-deliveries/${initiativeId}/reject`, { reason }),
  },

  aiActions: {
    listActions: (projectId: ID) =>
      unwrapPaginatedItems(
        httpClient.get<PaginatedListResponse<AIAction>>(
          `/api/projects/${projectId}/ai-actions`,
        ),
      ),
  },

  prompts: {
    generatePromptFromContextPack: async (request: GeneratePromptRequest) => {
      const envelope = await httpClient.post<BackendPromptResponse>(
        `/api/projects/${request.projectId}/prompts/generate`,
        toPromptRequest(request),
      );

      return {
        ...envelope,
        data: {
          promptId: envelope.data.promptId ?? envelope.data.id ?? "",
          generatedText: envelope.data.generatedText,
          templateId: envelope.data.templateId,
        },
      } satisfies ApiResponse<GeneratePromptResponse>;
    },
  },
};

export type RealClient = typeof realClient;
