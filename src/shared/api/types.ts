import type {
  ArchitectureModel,
  BuildHistoryItem,
  CheckItem,
  ContextPack,
  ConfidenceLevel,
  Feature,
  FeatureGroup,
  ImportRun,
  KnowledgeItem,
  MemoryRule,
  Project,
  ProjectDNA,
  Relationship,
  RegressionMemory,
  Snapshot,
  WorkspaceState,
  EvidenceItem,
  EntityReference,
} from "@/shared/lib/model";

export type ID = string;
export type RequestId = string;
export type Timestamp = string;

export interface ValidationIssue {
  field: string;
  message: string;
  code?: string;
}

export interface ValidationErrorShape {
  code: string;
  message: string;
  issues?: ValidationIssue[];
}

export interface ApiError {
  code: string;
  message: string;
  requestId?: RequestId;
  statusCode?: number;
  validation?: ValidationErrorShape;
}

export interface ApiMeta {
  requestId: RequestId;
  timestamp: Timestamp;
}

export interface ApiResponse<T> {
  data: T;
  meta: ApiMeta;
}

export interface PaginatedListRequest {
  page?: number;
  pageSize?: number;
  cursor?: string;
}

export interface ListQueryParams {
  page?: number;
  pageSize?: number;
  cursor?: string;
  sort?: string;
  filters?: Record<string, string | number | boolean | string[] | number[]>;
}

export interface PaginatedListMeta {
  page: number;
  pageSize: number;
  total: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  nextCursor?: string;
  sort?: string;
  filters?: Record<string, string | number | boolean | string[] | number[]>;
}

export interface PaginatedListResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  nextCursor?: string;
  sort?: string;
  filters?: Record<string, string | number | boolean | string[] | number[]>;
}

export interface PaginatedArgs {
  limit?: number;
  offset?: number;
}

export interface ActionResult<T> {
  success: boolean;
  message?: string;
  warning?: string;
  createdEntityId?: ID;
  updatedEntityId?: ID;
  affectedEntities?: ID[];
  data?: T;
  error?: ApiError;
}

export interface ActionFailureEnvelope {
  success: false;
  message: string;
  error: ApiError;
  warning?: string;
}

export interface MutationEnvelope {
  idempotencyKey?: string;
}

export type ReviewFindingAction = "accept" | "reject" | "merge" | "convert" | "ignore";

export type ReviewStatus = "pending" | "reviewed" | "accepted" | "rejected" | "converted";
export type ReviewSuggestionStatus = ReviewStatus | ReviewFindingAction;
export type SuggestionConversionType = "bug" | "task" | "rule" | "decision";

export interface ProjectResource {
  id: ID;
  status: "active" | "archived" | "paused";
  health: number;
}

export interface BaseProjectPayload {
  name: string;
  description: string;
  domain?: string;
}

export interface CreateProjectRequest extends BaseProjectPayload, MutationEnvelope {
  id?: ID;
  primaryGoal?: string;
  targetAudience?: string;
  dna?: ProjectDNA;
  setupState?: Partial<Project>;
}

export interface UpdateProjectRequest extends Partial<BaseProjectPayload>, MutationEnvelope {
  status?: ProjectResource["status"];
}

export interface ProjectDNARequest extends MutationEnvelope {
  projectId: ID;
  dna: ProjectDNA;
}

export interface ActiveFocusAreaRequest extends MutationEnvelope {
  projectId: ID;
  focusAreaId?: ID;
  focusArea?: WorkspaceState["focusAreas"][number];
}

export interface ActiveContextPackRequest extends MutationEnvelope {
  projectId: ID;
  contextPackId: ID;
}

export interface CreateFeatureGroupRequest extends MutationEnvelope {
  projectId: ID;
  name: string;
  description?: string;
}

export interface CreateFeatureRequest extends MutationEnvelope {
  projectId: ID;
  featureGroupId: ID;
  name: string;
  description: string;
  status?: Feature["status"];
}

export interface UpdateFeatureRequest extends MutationEnvelope {
  projectId: ID;
  featureId: ID;
  changes: Partial<Omit<Feature, "id">>;
}

export interface FeatureSplitRequest extends MutationEnvelope {
  featureId: ID;
  newFeatureIdA: ID;
  newFeatureIdB: ID;
  splitNote: string;
}

export interface MergeFeaturesRequest extends MutationEnvelope {
  projectId: ID;
  targetFeatureId: ID;
  sourceFeatureIds: ID[];
}

export interface FeatureEvidenceLinkRequest extends MutationEnvelope {
  featureId: ID;
  evidenceId: ID;
}

export interface FeatureReviewRequest extends MutationEnvelope {
  featureId: ID;
  reviewed: boolean;
}

export interface CreateContextPackFromWorkspaceRequest extends MutationEnvelope {
  projectId: ID;
  focusAreaId?: ID;
  featureId?: ID;
  source: "workspace" | "focus" | "feature" | "check";
}

export interface ArchitectureNotesUpdateRequest extends MutationEnvelope {
  projectId: ID;
  architectureNotes: string[];
  contextPackId?: ID;
}

export interface UpdateContextPackSectionsRequest extends MutationEnvelope {
  contextPackId: ID;
  sections: {
    featureIds?: ID[];
    bugIds?: ID[];
    taskIds?: ID[];
    decisionIds?: ID[];
    memoryRuleIds?: ID[];
    riskNotes?: string[];
    regressionNotes?: string[];
    architectureNotes?: string[];
    risks?: string[];
    regressions?: string[];
  };
}

export interface AddContextPackItemRequest extends MutationEnvelope {
  projectId: ID;
  contextPackId: ID;
  itemType: "feature" | "bug" | "task" | "decision" | "memoryRule" | "regression";
  itemId: ID;
}

export interface GeneratePromptRequest extends MutationEnvelope {
  projectId: ID;
  contextPackId: ID;
  targetTool?: string;
  persona?: string;
  objective?: string;
  focusAreaId?: ID;
  featureId?: ID;
}

export interface SavePromptTemplateRequest extends MutationEnvelope {
  name: string;
  description: string;
  icon: string;
  projectId?: ID;
}

export interface ExportPromptRequest extends MutationEnvelope {
  promptId: ID;
  format?: "md" | "txt" | "json";
}

export interface ImportRunCreateRequest extends MutationEnvelope {
  projectId: ID;
  architectureFirstPipeline: boolean;
  ingressSummary: string;
  findings: ImportRun["findings"];
}

export interface ImportFindingReviewRequest extends MutationEnvelope {
  projectId: ID;
  importRunId: ID;
  findingId: string;
  status: ReviewStatus;
}

export interface GetAnalysisPipelineStateRequest {
  projectId: ID;
  importRunId?: ID;
}

export interface ReviewSuggestionRequest {
  projectId: ID;
  sourceId: ID;
  reviewStatus: ReviewSuggestionStatus;
  idempotencyKey?: string;
}

export interface ConvertSuggestionRequest extends MutationEnvelope {
  projectId: ID;
  sourceId: ID;
  targetType: SuggestionConversionType;
}

export interface LinkEvidenceRequest extends MutationEnvelope {
  evidenceId: ID;
  entityType: EvidenceItem["linkedEntity"]["type"]; 
  entityId: ID;
}

export interface CreateKnowledgeItemRequest extends Partial<KnowledgeItem>, MutationEnvelope {
  projectId: ID;
  title: string;
  summary: string;
}

export interface UpdateKnowledgeItemRequest extends MutationEnvelope {
  knowledgeId: ID;
  changes: Partial<KnowledgeItem>;
}

export interface IncludeKnowledgeInContextPackRequest extends MutationEnvelope {
  knowledgeId: ID;
  contextPackId: ID;
}

export interface CreateMemoryRuleRequest extends Partial<MemoryRule>, MutationEnvelope {
  projectId: ID;
  title: string;
  description: string;
  category: MemoryRule["category"];
  scope: MemoryRule["scope"];
  impact: MemoryRule["impact"];
}

export interface UpdateMemoryRuleRequest extends MutationEnvelope {
  memoryRuleId: ID;
  changes: Partial<MemoryRule>;
}

export interface IncludeMemoryRuleInContextPackRequest extends MutationEnvelope {
  memoryRuleId: ID;
  contextPackId: ID;
}

export interface CreateBuildEntryRequest extends MutationEnvelope {
  projectId: ID;
  goal: string;
  targetTool: string;
  persona: string;
  expectedOutput: string;
}

export interface ImportBuildSummaryRequest extends MutationEnvelope {
  projectId: ID;
  buildId: ID;
  summary: string;
}

export interface CreateSnapshotRequest extends MutationEnvelope {
  projectId: ID;
  summary: string;
  sourceRun?: Snapshot["sourceRun"]; 
  itemsAdded: ID[];
  itemsRemoved: ID[];
  keyRisks?: string[];
}

export interface CompareSnapshotsRequest extends MutationEnvelope {
  projectId: ID;
  leftSnapshotId: ID;
  rightSnapshotId: ID;
}

export interface CreateRegressionMemoryRequest extends Partial<RegressionMemory>, MutationEnvelope {
  projectId: ID;
  title: string;
  affectedFeatureIds: ID[];
  typicalCause: string;
  firstSeen?: Timestamp;
}

export interface RegressionToRuleRequest extends MutationEnvelope {
  projectId: ID;
  regressionId: ID;
  ruleTitle: string;
  ruleSeverity: MemoryRule["impact"];
}

export interface ProjectInsight {
  id: ID;
  projectId: ID;
  title: string;
  category: "check" | "evidence" | "knowledge" | "snapshot" | "relationship";
  route: string;
  reviewed: boolean;
  relatedEntityIds: ID[];
  createdAt: Timestamp;
  source: string;
}

export interface MarkInsightReviewedRequest {
  insightId: ID;
  reviewed: boolean;
}

export interface LinkInsightEntityRequest {
  insightId: ID;
  entityType: "feature" | "bug" | "task" | "check" | "relationship" | "snapshot" | "contextPack";
  entityId: ID;
}

export interface RelationshipCreateRequest {
  id?: ID;
  from: ID;
  to: ID;
  type: Relationship["type"];
  rationale: string;
  strength: Relationship["strength"];
  source: Relationship["source"];
  confidence?: Relationship["confidence"];
}

export interface RelationshipDeleteRequest {
  relationshipId: ID;
}

export interface GeneratePromptResponse {
  promptId: ID;
  generatedText: string;
  templateId?: ID;
}

export interface AnalysisPipelineState {
  projectId: ID;
  importRun?: ImportRun;
  architecture?: ArchitectureModel;
  checks: CheckItem[];
  status: "missing" | "running" | "ready";
  detail: string;
}

export type AnalysisState = AnalysisPipelineState;

export interface CompareSnapshotsResponse {
  projectId: ID;
  leftSnapshotId: ID;
  rightSnapshotId: ID;
  sectionCount: number;
  conflictCount: number;
  added: ID[];
  removed: ID[];
}

export type ListByProjectArgs = {
  projectId: ID;
};

export interface EntityReferenceDTO {
  id: ID;
  type: EntityReference["entityType"]; 
  label: string;
  route: string;
}

export interface MockClientMutationResult<T> {
  changed: boolean;
  item: T;
}

export interface MockPromptTemplateDto {
  id: ID;
  name: string;
  description: string;
  icon: string;
}

export interface ImportRunWithProject extends ImportRun {
  pipelineState?: AnalysisPipelineState["status"];
}

export interface FeatureWithProjectContext {
  project: Project;
  group: FeatureGroup;
  feature: Feature;
}

export interface SuggestionItem {
  id: ID;
  source: "check" | "ai";
  title: string;
  description: string;
  projectId: ID;
  featureId?: ID;
  confidence: ConfidenceLevel | number;
  route: string;
  status: ReviewStatus;
}
