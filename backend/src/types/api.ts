export type RequestId = string;
export type Timestamp = string;

export type ValidationIssue = {
  field?: string;
  message: string;
  code?: string;
};

export type ApiMeta = {
  requestId: RequestId;
  timestamp: Timestamp;
};

export type ApiResponse<T> = {
  data: T;
  meta: ApiMeta;
};

export type ApiErrorResponse = {
  error: {
    code: string;
    message: string;
    validation?: ValidationIssue[];
  };
  meta: ApiMeta;
};

export type HealthResponse = {
  status: "ok";
  service: "projectbrain-api";
  version: string;
  environment: string;
};

export type HealthLevel = "healthy" | "warn" | "risk" | "blocked";

export type ProjectStatus = "active" | "archived" | "paused";

export type ConfidenceLevel = 0 | 1 | 2 | 3 | 4 | 5;

export type FocusAreaPurpose =
  | "execution"
  | "validation"
  | "quality"
  | "architecture"
  | "delivery"
  | "governance";

export type ProjectDna = {
  vision: string;
  goals: string[];
  nonGoals: string[];
  targetAudience: string;
  principles: string[];
  successMetrics: Array<{
    metric: string;
    target: string;
    targetValue?: number;
    operator?: ">" | "<" | ">=" | "<=" | "=" | "between";
  }>;
  maturityStage:
    | "Discovery"
    | "Definition"
    | "Execution"
    | "Validation"
    | "Operational";
  revision: number;
  updatedAt: string;
};

export type ProjectConstitutionDto = {
  id: string;
  projectId: string;
  title: string;
  intent: string;
  rules: string[];
  revision: number;
  updatedAt: string;
};

export type ProjectConstraintDto = {
  id: string;
  projectId: string;
  title: string;
  description: string;
  category:
    | "hosting"
    | "cost"
    | "privacy"
    | "portability"
    | "operations"
    | "delivery";
  status: "active" | "proposed" | "retired";
  intent: string;
};

export type ProjectPrincipleDto = {
  id: string;
  projectId: string;
  title: string;
  description: string;
  intent: string;
  status: "active" | "proposed" | "retired";
};

export type ProjectInitiativeDto = {
  id: string;
  projectId: string;
  title: string;
  intent: string;
  status: "proposed" | "planned" | "active" | "complete" | "paused";
  featureIds: string[];
  priority: "critical" | "important" | "normal" | "low";
};

export type EntityReferenceDto = {
  entityType:
    | "project"
    | "feature"
    | "bug"
    | "task"
    | "decision"
    | "memoryRule"
    | "prompt"
    | "check"
    | "snapshot"
    | "relationship"
    | "architecture"
    | "knowledge"
    | "build";
  entityId: string;
  projectId: string;
  label: string;
  link: string;
};

export type FocusAreaDto = {
  id: string;
  title: string;
  purpose: FocusAreaPurpose;
  owner: string;
  confidence: ConfidenceLevel;
  summary: string;
  state: "active" | "watch" | "defer";
  entities: EntityReferenceDto[];
};

export type WorkspaceStateDto = {
  projectId: string;
  activeContextPackId?: string;
  primaryObjective: string;
  focusAreas: FocusAreaDto[];
  openTasksCount: number;
  openBugCount: number;
  activeSection:
    | "workspace"
    | "context-packs"
    | "prompts"
    | "insights"
    | "overview"
    | "relationships"
    | "snapshots";
  updatedAt: string;
  notes: string[];
};

export type ProjectSummaryDto = {
  id: string;
  name: string;
  description: string;
  health: number;
  healthStatus: HealthLevel;
  lastSync: string;
  domain: string;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
  activeContextPackId?: string;
  resourceCounts?: {
    repositories: number;
    readyRepositories: number;
    sources: number;
    documentation: number;
    pendingReviews: number;
    attentionItems?: number;
    activeFindings?: number;
    criticalFindings?: number;
    warningFindings?: number;
    regressedFindings?: number;
    contextPacks: number;
    features: number;
    deliveryPlans: number;
    knowledge: number;
    enabledSkills: number;
  };
};

export type ProjectDetailDto = ProjectSummaryDto & {
  dna: ProjectDna;
  constitution?: ProjectConstitutionDto;
  constraints: ProjectConstraintDto[];
  principles: ProjectPrincipleDto[];
  initiatives: ProjectInitiativeDto[];
  featureGroups: Array<{
    id: string;
    name: string;
    description?: string;
    focusArea?: FocusAreaPurpose;
    featureIds: string[];
  }>;
  memoryRules: Array<{
    id: string;
    title: string;
    category: string;
    scope: string;
    priority: string;
    status: string;
  }>;
  promptTemplates: Array<{
    id: string;
    name: string;
    description: string;
    icon: string;
  }>;
  workspaceState?: WorkspaceStateDto;
  sourceLibrary?: Array<{
    id: string; projectId: string; title: string; kind: string; inputMode: string; originalName?: string; url?: string;
    text: string; summary: string; status: string; suggestedDocumentationTargets: string[]; suggestedContextPackIds: string[];
    extractedAssetIds: string[]; createdAt: string; updatedAt: string; repositoryPath?: string; repositoryBranch?: string;
    commitSha?: string; lastSyncedAt?: string; attribution: { createdBy: "imported"; sourceRun?: string; approvalState: "approved" };
  }>;
};

export type CreateProjectRequestDto = {
  id?: string;
  name: string;
  description: string;
  domain?: string;
  primaryGoal?: string;
  targetAudience?: string;
  dna?: Omit<ProjectDna, "updatedAt"> & { updatedAt?: string };
  setupState?: Record<string, unknown>;
};

export type UpdateProjectRequestDto = {
  name?: string;
  description?: string;
  domain?: string;
  status?: ProjectStatus;
};

export type UpdateActiveContextPackRequestDto = {
  contextPackId: string;
};

export type CurrentStateSummaryDto = {
  generatedAt: string;
  exists: string[];
  works: string[];
  uncertain: string[];
  broken: string[];
  currentRisks: string[];
  pendingReviewItemIds: string[];
  recommendedNextActions: string[];
};

export type HealthSummaryDto = {
  health: number;
  healthStatus: HealthLevel;
  openTasksCount: number;
  openBugCount: number;
  riskCount: number;
  pendingReviewCount: number;
};

export type WorkspaceReadDto = {
  project: ProjectSummaryDto;
  dna: ProjectDna;
  activeFocusAreaId?: string;
  activeContextPackId?: string;
  focusAreas: FocusAreaDto[];
  workspaceState?: WorkspaceStateDto;
  currentStateSummary?: CurrentStateSummaryDto;
  healthSummary: HealthSummaryDto;
};

export type ContextPackSummaryDto = {
  projectId: string;
  contextPackId: string;
  title: string;
  category: string;
  summary: string;
  counts: {
    assumptions: number;
    constraints: number;
    evidence: number;
    features: number;
    bugs: number;
    tasks: number;
    decisions: number;
    memoryRules: number;
    risks: number;
  };
  qualityScore?: number;
  createdAt: string;
  updatedAt: string;
};

export type EvidenceRefDto = {
  id: string;
  type: "artifact" | "import" | "check" | "analysis" | "decision";
  refId: string;
  label: string;
  snapshotId?: string;
};

export type TrustMetadataDto = {
  source: string;
  confidence: number;
  evidence: EvidenceRefDto[];
  lastChecked: string;
  approvalState: ApprovalState;
};

export type ContextPackCategory =
  | "architecture"
  | "feature"
  | "risk"
  | "quality"
  | "memory"
  | "business";

export type ContextPackGeneratedBy = "import" | "user" | "check-run" | "manual";

export type ContextPackQualityDto = {
  dnaIncluded: boolean;
  constitutionIncluded: boolean;
  constraintsIncluded: boolean;
  featuresIncluded: boolean;
  evidenceIncluded: boolean;
  risksIncluded: boolean;
  memoryIncluded: boolean;
  doNotBreakIncluded: boolean;
  verificationIncluded: boolean;
  score: number;
};

export type ContextPackDto = {
  id: string;
  projectId: string;
  title: string;
  category: ContextPackCategory;
  dna: ProjectDna;
  summary: string;
  assumptions: string[];
  constraints: string[];
  evidence: EvidenceRefDto[];
  signals: string[];
  featureIds?: string[];
  bugIds?: string[];
  taskIds?: string[];
  decisionIds?: string[];
  memoryRuleIds?: string[];
  architectureNotes?: string[];
  regressions?: string[];
  risks?: string[];
  quality?: ContextPackQualityDto;
  currentFocus?: {
    id: string;
    title: string;
    purpose: FocusAreaPurpose;
  };
  trust: TrustMetadataDto;
  generatedBy: ContextPackGeneratedBy;
  createdAt: string;
  updatedAt: string;
};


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

export type ContextPackSelectionRequestDto = {
  mode?: ContextPackSelectionMode;
  intent?: string;
  targetType?: ContextPackSelectionTargetType;
  targetId?: string;
  maxPacks?: number;
  includeUnapproved?: boolean;
};

export type ContextPackSelectionCandidateDto = {
  contextPackId: string;
  title: string;
  category: ContextPackCategory;
  score: number;
  reasons: string[];
  warnings: string[];
  qualityScore?: number;
  confidence: number;
  approvalState: ApprovalState;
  generatedBy: ContextPackGeneratedBy;
};

export type ContextPackSelectionResponseDto = {
  projectId: string;
  mode: ContextPackSelectionMode;
  intent: string;
  targetType?: ContextPackSelectionTargetType;
  targetId?: string;
  selectedContextPackIds: string[];
  primaryContextPackId?: string;
  candidates: ContextPackSelectionCandidateDto[];
  decisionSummary: string;
  generatedAt: string;
};

export type ContextPackSourceType =
  | "workspace"
  | "focus_area"
  | "feature"
  | "check"
  | "manual";

export type CreateContextPackRequestDto = {
  sourceType: ContextPackSourceType;
  sourceId?: string;
  title?: string;
  includeDNA?: boolean;
  includeFeatures?: boolean;
  includeEvidence?: boolean;
  includeMemoryRules?: boolean;
  includeRisks?: boolean;
  includeRegressions?: boolean;
  includeArchitecture?: boolean;
};

export type PaginatedListResponse<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  nextCursor?: string;
  sort?: string;
  filters?: Record<string, string | number | boolean | string[]>;
};

export type FeatureStatus = "Todo" | "In Progress" | "Done";

export type EvidenceStrength = "weak" | "medium" | "strong" | "verified";

export type ApprovalState = "pending" | "approved" | "rejected" | "blocked";

export type FeatureGroupDto = {
  id: string;
  projectId: string;
  name: string;
  description?: string;
  focusArea?: FocusAreaPurpose;
  featureIds: string[];
};

export type CodeEvidenceDto = {
  file: string;
  lines: string;
  type: "Logic" | "UI" | "Hook" | "Config";
  link?: string;
};

export type FeatureDto = {
  id: string;
  projectId: string;
  groupId: string;
  name: string;
  description: string;
  status: FeatureStatus;
  lifecycle?:
    | "feature_candidate"
    | "planned"
    | "active"
    | "implemented"
    | "verified"
    | "production_proven"
    | "deprecated"
    | "archived";
  intent?: string;
  initiativeId?: string;
  evidenceStrength?: EvidenceStrength;
  confidence: number;
  health: number;
  bugCount: number;
  taskCount: number;
  decisionCount: number;
  codeEvidence: CodeEvidenceDto[];
  aiSuggestionCount: number;
  evidenceIds: string[];
};

export type EvidenceType =
  | "artifact"
  | "import"
  | "analysis"
  | "decision"
  | "check"
  | "architecture"
  | "relationship"
  | "memory-rule";

export type EvidenceDto = {
  id: string;
  projectId: string;
  type: EvidenceType;
  linkedEntity: {
    type:
      | "feature"
      | "architecture"
      | "bug"
      | "task"
      | "check"
      | "memory-rule"
      | "context-pack"
      | "snapshot";
    id: string;
    label: string;
  };
  featureIds: string[];
  source: string;
  confidence: number;
  reason: string;
  lastSeen: string;
  approvalState: ApprovalState;
  route?: string;
};

export type FeatureListFilters = {
  status?: FeatureStatus[];
  confidence?: number;
  hasEvidence?: boolean;
  groupId?: string;
  search?: string;
  cursor?: string;
};

export type EvidenceListFilters = {
  type?: EvidenceType[];
  featureId?: string;
  confidence?: number;
  search?: string;
  cursor?: string;
};

export type ContextPackListFilters = {
  category?: ContextPackCategory[];
  generatedBy?: ContextPackGeneratedBy[];
  source?: ContextPackGeneratedBy[];
  confidence?: number;
  cursor?: string;
};

export type PromptTargetTool =
  | "codex"
  | "claude"
  | "gpt"
  | "cursor"
  | "gemini"
  | "local_llm"
  | "markdown"
  | "json"
  | "mcp";

export type PromptPersona =
  | "developer"
  | "architect"
  | "qa"
  | "ux"
  | "security"
  | "devops"
  | "technical_writer"
  | "product_owner";

export type GeneratePromptRequestDto = {
  contextPackId: string;
  targetTool: PromptTargetTool;
  persona: PromptPersona;
  objective: string;
  expectedOutput?: string;
};

export type GeneratedPromptDto = {
  id: string;
  projectId: string;
  contextPackId: string;
  targetTool: PromptTargetTool;
  persona: PromptPersona;
  objective: string;
  expectedOutput?: string;
  generatedText: string;
  generatedFrom: "context-pack";
  createdAt: string;
};

export type CheckSeverity = "info" | "warning" | "high" | "critical";

export type CheckStatus = "open" | "in_progress" | "resolved";

export type CheckPipelineStage =
  | "ingest"
  | "architecture_discovery"
  | "module_inference"
  | "feature_detection"
  | "risk_analysis"
  | "recommendation";

export type CheckCategory =
  | "confirmed feature"
  | "new feature candidate"
  | "possible regression"
  | "uncertain finding"
  | "missing evidence"
  | "missing verification"
  | "architecture conflict";

export type CheckLinkedEntityDto = {
  type:
    | "check"
    | "feature"
    | "bug"
    | "task"
    | "relationship"
    | "evidence"
    | "context-pack"
    | "architecture"
    | "snapshot"
    | "memory-rule"
    | "knowledge";
  id: string;
  label: string;
  link: string;
};

export type CheckItemDto = {
  id: string;
  projectId: string;
  title: string;
  severity: CheckSeverity;
  status: CheckStatus;
  pipelineStage: CheckPipelineStage;
  category: CheckCategory;
  architectureModelId?: string;
  linkedFeatureIds?: string[];
  linkedEvidenceIds?: string[];
  linkedRelationshipIds?: string[];
  linkedContextPackIds?: string[];
  detail: string;
  linkedEntities?: CheckLinkedEntityDto[];
  trust: TrustMetadataDto;
  reviewedAt?: string;
  reviewAction?: ReviewAction;
  reviewReason?: string;
  mergedIntoEntityId?: string;
  convertedTarget?: ConvertTarget;
  convertedEntityId?: string;
};

export type CheckListFilters = {
  status?: CheckStatus[];
  severity?: CheckSeverity[];
  source?: CheckPipelineStage[];
  confidence?: number;
  approvalState?: ApprovalState;
  category?: CheckCategory[];
  cursor?: string;
};

export type ReviewBoardDto = {
  confirmedFeatures: CheckItemDto[];
  newFeatureCandidates: CheckItemDto[];
  possibleRegressions: CheckItemDto[];
  uncertainFindings: CheckItemDto[];
  missingEvidence: CheckItemDto[];
  missingVerification: CheckItemDto[];
  architectureConflicts: CheckItemDto[];
};

export type ReviewAction = "accept" | "reject" | "ignore" | "merge";

export type ConvertTarget = "bug" | "task" | "memory_rule" | "decision";

export type ReviewMutationResponseDto = {
  success: true;
  message: string;
  updatedEntityId: string;
  createdEntityId?: string;
  affectedEntities: string[];
};

export type BuildAgent = "codex" | "claude" | "gpt" | "cursor" | "manual";

export type BuildValidationResult = "pass" | "fail" | "warning";

export type BuildStatus = "success" | "failed" | "running";

export type BuildRegressionDto = {
  title: string;
  severity: "low" | "medium" | "high";
  linkedFeatureIds: string[];
  preventionRule?: string;
};

export type BuildHistoryDto = {
  id: string;
  projectId: string;
  buildNumber: string;
  agent: string;
  goal: string;
  targetTool: string;
  persona: string;
  expectedOutput: string;
  promptContextPackId?: string;
  selectedContextPackIds?: string[];
  contextSelectionSummary?: string;
  promptId?: string;
  filesChanged: string[];
  validationResult: BuildValidationResult;
  regressionsIntroduced: BuildRegressionDto[];
  lessonsLearned: string[];
  linkedFeatureIds: string[];
  source: string;
  summary: string;
  status: BuildStatus;
  createdAt: string;
  trust: TrustMetadataDto;
};

export type BuildListFilters = {
  agent?: string[];
  result?: BuildValidationResult[];
  status?: BuildStatus[];
  featureId?: string;
  contextPackId?: string;
  cursor?: string;
};

export type CreateBuildRequestDto = {
  goal: string;
  agent?: BuildAgent;
  contextPackId?: string;
  promptId?: string;
  filesChanged?: string[];
  validationResult?: string;
  lessonsLearned?: string[];
  linkedFeatureIds?: string[];
  autoSelectContext?: boolean;
  selectionIntent?: string;
  selectedContextPackIds?: string[];
  contextSelectionSummary?: string;
};

export type RegressionSeverity = "low" | "medium" | "high" | "critical";

export type RegressionStatus = "active" | "watch" | "resolved";

export type RegressionMemoryDto = {
  id: string;
  projectId: string;
  title: string;
  description?: string;
  affectedFeatureIds: string[];
  firstSeen: string;
  timesOccurred: number;
  typicalCause: string;
  preventionRule: string;
  linkedBuildIds: string[];
  severity: RegressionSeverity;
  status: RegressionStatus;
  includeInContextPacks?: string[];
  trust: TrustMetadataDto;
  includeInContextPackStatus?: "in_pack" | "not_in_pack";
  convertedRuleId?: string;
};

export type RegressionListFilters = {
  status?: RegressionStatus[];
  featureId?: string;
  severity?: RegressionSeverity[];
  timesOccurredMin?: number;
  timesOccurredMax?: number;
  cursor?: string;
};

export type CreateRegressionRequestDto = {
  title: string;
  description?: string;
  affectedFeatureIds?: string[];
  typicalCause?: string;
  preventionRule?: string;
  severity?: RegressionSeverity;
};

export type ConvertRegressionRuleSeverity =
  | "important"
  | "critical"
  | "do_not_break";

export type RegressionRuleDto = {
  id: string;
  projectId: string;
  regressionId: string;
  title: string;
  severity: ConvertRegressionRuleSeverity;
  source: "regression-memory";
  createdAt: string;
};

export type SnapshotSourceRun =
  | "manual"
  | "import-analysis"
  | "check-run"
  | "build";

export type SnapshotDiffDto = {
  section: string;
  before: string;
  after: string;
  reason: string;
};

export type SnapshotDto = {
  id: string;
  timestamp: string;
  sourceRun: SnapshotSourceRun;
  projectId: string;
  itemsAdded: string[];
  itemsRemoved: string[];
  diffs: SnapshotDiffDto[];
  keyRisks: string[];
  summary: string;
};

export type SnapshotListFilters = {
  sourceRun?: SnapshotSourceRun[];
  from?: string;
  to?: string;
  containsRisk?: string;
  cursor?: string;
};

export type CreateSnapshotRequestDto = {
  sourceRun?: SnapshotSourceRun;
  summary?: string;
  keyRisks?: string[];
};

export type SnapshotCompareDto = {
  baseSnapshotId: string;
  targetSnapshotId: string;
  added: string[];
  removed: string[];
  sectionCount: number;
  conflictCount: number;
  summary: string;
};

export type InsightSeverity = "info" | "warning" | "high" | "critical";

export type InsightStatus = "open" | "accepted" | "rejected" | "ignored";

export type ProjectInsightDto = {
  id: string;
  projectId: string;
  title: string;
  category: string;
  severity: InsightSeverity;
  status: InsightStatus;
  summary: string;
  recommendation: string;
  reviewed: boolean;
  confidence: number;
  linkedFeatureIds: string[];
  linkedEvidenceIds: string[];
  trust: TrustMetadataDto;
  createdAt: string;
  reviewedAt?: string;
  reviewReason?: string;
};

export type InsightListFilters = {
  category?: string[];
  severity?: InsightSeverity[];
  status?: InsightStatus[];
  confidence?: number;
  reviewed?: boolean;
  cursor?: string;
};

export type InsightReviewAction = "accept" | "reject" | "ignore";

export type RelationshipType =
  | "depends_on"
  | "conflicts_with"
  | "duplicates"
  | "supersedes"
  | "belongs_to"
  | "implements"
  | "references";

export type RelationshipDto = {
  id: string;
  projectId: string;
  from: string;
  to: string;
  type: RelationshipType;
  rationale: string;
  strength: number;
  confidence: number;
  source: string;
  trust: TrustMetadataDto;
  createdAt: string;
  deletedAt?: string;
};

export type RelationshipListFilters = {
  from?: string;
  to?: string;
  type?: RelationshipType[];
  confidence?: number;
  strength?: number;
  cursor?: string;
};

export type CreateRelationshipRequestDto = {
  from: string;
  to: string;
  type: RelationshipType;
  rationale: string;
  strength?: number;
  confidence?: number;
};

export type KnowledgeItemDto = {
  id: string;
  projectId: string;
  title: string;
  category: string;
  content: string;
  linkedFeatureIds: string[];
  source: string;
  confidence: number;
  includeInContextPacks: string[];
  trust: TrustMetadataDto;
  createdAt: string;
  updatedAt: string;
};

export type KnowledgeListFilters = {
  category?: string[];
  featureId?: string;
  source?: string[];
  confidence?: number;
  search?: string;
  cursor?: string;
};

export type KnowledgeMutationRequestDto = {
  title?: string;
  category?: string;
  content?: string;
  linkedFeatureIds?: string[];
  source?: string;
  confidence?: number;
};

export type MemoryRuleScope = "global" | "module" | "feature" | "prompt_only";

export type MemoryRuleCategory =
  | "UX"
  | "Technical"
  | "Architecture"
  | "Do Not Break"
  | "Naming"
  | "Workflow"
  | "Security";

export type MemoryRuleSeverity =
  | "info"
  | "important"
  | "critical"
  | "do_not_break";

export type MemoryRuleDto = {
  id: string;
  projectId: string;
  title: string;
  rule: string;
  scope: MemoryRuleScope;
  category: MemoryRuleCategory;
  severity: MemoryRuleSeverity;
  linkedFeatureIds: string[];
  includeInContextPacks: string[];
  includeInContextPacksDefault: boolean;
  trust: TrustMetadataDto;
  createdAt: string;
  updatedAt: string;
};

export type MemoryRuleListFilters = {
  scope?: MemoryRuleScope[];
  category?: MemoryRuleCategory[];
  severity?: MemoryRuleSeverity[];
  includeInContextPacks?: boolean;
  featureId?: string;
  search?: string;
  cursor?: string;
};

export type MemoryRuleMutationRequestDto = {
  title?: string;
  rule?: string;
  scope?: MemoryRuleScope;
  category?: MemoryRuleCategory;
  severity?: MemoryRuleSeverity;
  linkedFeatureIds?: string[];
  includeInContextPacks?: boolean;
};

export type CaptureItemType =
  | "note"
  | "idea"
  | "bug"
  | "build_summary"
  | "codex_output"
  | "chatgpt_output"
  | "error_log"
  | "docs_snippet";

export type CaptureItemStatus = "captured" | "classified" | "in_review";

export type CaptureClassificationType =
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

export type CaptureItemDto = {
  id: string;
  projectId: string;
  type: CaptureItemType;
  title: string;
  content: string;
  source: string;
  status: CaptureItemStatus;
  classificationType?: CaptureClassificationType;
  confidence?: number;
  evidenceStrength?: EvidenceStrength;
  suggestedAction?: string;
  createdAt: string;
  updatedAt: string;
  linkedReviewItemId?: string;
};

export type CaptureItemListFilters = {
  status?: CaptureItemStatus[];
  type?: CaptureItemType[];
  source?: string[];
  confidence?: number;
  classificationType?: CaptureClassificationType[];
  cursor?: string;
};

export type CreateCaptureItemRequestDto = {
  type: CaptureItemType;
  content: string;
  source?: string;
};

export type CaptureClassificationDto = {
  captureItemId: string;
  classificationType: CaptureClassificationType;
  confidence: number;
  evidenceStrength: EvidenceStrength;
  suggestedAction: string;
};

export type ReviewQueueItemType =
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

export type ReviewQueuePriority = "critical" | "important" | "normal" | "low";

export type ReviewQueueStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "merged"
  | "converted";

export type VerificationState =
  | "unverified"
  | "needs evidence"
  | "verified"
  | "blocked";

export type ReviewQueueConvertTarget =
  | "feature"
  | "bug"
  | "task"
  | "memory_rule"
  | "decision"
  | "knowledge"
  | "assumption"
  | "open_question"
  | "risk"
  | "documentation_update";

export type ReviewQueueItemDto = {
  id: string;
  projectId: string;
  type: ReviewQueueItemType;
  title: string;
  description: string;
  priority: ReviewQueuePriority;
  status: ReviewQueueStatus;
  source: string;
  confidence: number;
  evidenceStrength: EvidenceStrength;
  verificationState: VerificationState;
  suggestedAction: string;
  notes?: string;
  targetEntityId?: string;
  convertedTarget?: ReviewQueueConvertTarget;
  createdEntityId?: string;
  createdAt: string;
  updatedAt: string;
  blueprint?: {
    graphId?: string;
    nodeId?: string;
    outputPath?: string;
    contextPackId?: string;
    selectedContextPackIds?: string[];
  };
};

export type ReviewQueueListFilters = {
  priority?: ReviewQueuePriority[];
  type?: ReviewQueueItemType[];
  status?: ReviewQueueStatus[];
  source?: string[];
  confidence?: number;
  evidenceStrength?: EvidenceStrength[];
  verificationState?: VerificationState[];
  cursor?: string;
};

export type UpdateReviewQueueItemRequestDto = {
  title?: string;
  description?: string;
  priority?: ReviewQueuePriority;
  status?: ReviewQueueStatus;
  notes?: string;
};

export type AIActionId =
  | "generate_features"
  | "detect_bugs"
  | "classify_notes"
  | "extract_decisions"
  | "extract_memory_rules"
  | "update_documentation"
  | "generate_codex_task"
  | "import_build_summary"
  | "suggest_roadmap"
  | "generate_current_state"
  | "detect_missing_docs_verification_tests_context_risks";

export type AIActionInputSource =
  | "constitution"
  | "dna"
  | "feature_map"
  | "architecture"
  | "capture_items"
  | "context_pack"
  | "checks"
  | "manual";

export type AIActionOutputTarget =
  | "review_queue"
  | "context_pack"
  | "documentation"
  | "roadmap"
  | "current_state"
  | "codex_task";

export type AIActionCategory =
  | "generation"
  | "analysis"
  | "classification"
  | "extraction"
  | "documentation"
  | "planning";

export type AIActionDto = {
  id: AIActionId;
  projectId: string;
  label: string;
  category: AIActionCategory;
  sourceType: AIActionInputSource[];
  outputTarget: AIActionOutputTarget[];
  description: string;
  requiresContextPack: boolean;
  status: "available";
};

export type AIActionListFilters = {
  category?: AIActionCategory[];
  outputTarget?: AIActionOutputTarget[];
  sourceType?: AIActionInputSource[];
  cursor?: string;
};

export type AIActionRunStatus = "completed" | "failed";

export type RunAIActionRequestDto = {
  inputSource?: AIActionInputSource;
  inputId?: string;
  outputTarget?: AIActionOutputTarget;
  objective?: string;
};

export type AIActionRunDto = {
  id: string;
  projectId: string;
  actionId: AIActionId;
  status: AIActionRunStatus;
  inputSource: AIActionInputSource;
  inputId?: string;
  outputTarget: AIActionOutputTarget;
  objective: string;
  outputText: string;
  createdFrom: string;
  reviewQueuePreview?: ReviewQueueItemDto;
  createdAt: string;
};

export type AIActionRunListFilters = {
  actionId?: AIActionId[];
  status?: AIActionRunStatus[];
  outputTarget?: AIActionOutputTarget[];
  createdFrom?: string[];
  cursor?: string;
};

export type AcceptedTruthKind =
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

export type AcceptedTruthStatus = "accepted" | "converted" | "merged";

export type AcceptedTruthItemDto = {
  id: string;
  projectId: string;
  sourceReviewItemId: string;
  kind: AcceptedTruthKind;
  title: string;
  summary: string;
  status: AcceptedTruthStatus;
  source: string;
  confidence: number;
  evidenceStrength: EvidenceStrength;
  createdAt: string;
  updatedAt: string;
};

export type AcceptedTruthListFilters = {
  kind?: AcceptedTruthKind[];
  status?: AcceptedTruthStatus[];
  confidence?: number;
  evidenceStrength?: EvidenceStrength[];
  sourceReviewItemId?: string;
  cursor?: string;
};

export type ProjectUpdateTargetArea =
  | "feature-map"
  | "bugs"
  | "tasks"
  | "decisions"
  | "memory"
  | "documentation"
  | "knowledge"
  | "risks"
  | "questions";

export type ProjectUpdateStatus = "draft" | "ready" | "applied";

export type ProjectUpdateDto = {
  id: string;
  projectId: string;
  sourceTruthItemId: string;
  kind: AcceptedTruthKind;
  title: string;
  summary: string;
  targetArea: ProjectUpdateTargetArea;
  status: ProjectUpdateStatus;
  confidence: number;
  evidenceStrength: EvidenceStrength;
  createdAt: string;
  updatedAt: string;
  appliedAt?: string;
};

export type ProjectUpdateListFilters = {
  status?: ProjectUpdateStatus[];
  targetArea?: ProjectUpdateTargetArea[];
  kind?: AcceptedTruthKind[];
  sourceTruthItemId?: string;
  cursor?: string;
};

export type OperatingLogEntryType =
  | "scope change"
  | "decision"
  | "import"
  | "codex run"
  | "build summary"
  | "accepted AI suggestion"
  | "major regression"
  | "release"
  | "accepted truth"
  | "project update";

export type OperatingLogEntryDto = {
  id: string;
  projectId: string;
  timestamp: string;
  type: OperatingLogEntryType;
  title: string;
  summary: string;
  linkedEntityIds: string[];
  source: string;
  importance: "critical" | "important" | "normal" | "low";
  createdAt: string;
  updatedAt: string;
};

export type OperatingLogListFilters = {
  type?: OperatingLogEntryType[];
  source?: string[];
  importance?: Array<"critical" | "important" | "normal" | "low">;
  linkedEntityId?: string;
  cursor?: string;
};

export type ReleaseEvidenceKind =
  | "validation"
  | "tower_smoke"
  | "browser_audit"
  | "backup"
  | "restore_dry_run"
  | "deployment"
  | "release_gate"
  | "operator_note";

export type ReleaseEvidenceStatus = "captured" | "verified" | "rejected" | "superseded";

export type ReleaseEvidenceRecordDto = {
  id: string;
  projectId: string;
  capturedAt: string;
  kind: ReleaseEvidenceKind;
  title: string;
  summary: string;
  status: ReleaseEvidenceStatus;
  command?: string;
  outputText?: string;
  route?: string;
  source: string;
  confidence: number;
  approvalState: ApprovalState;
  evidenceStrength: EvidenceStrength;
  verificationState: VerificationState;
  createdBy: string;
  verifiedAt?: string;
  verifiedBy?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type ReleaseEvidenceListFilters = {
  kind?: ReleaseEvidenceKind[];
  status?: ReleaseEvidenceStatus[];
  evidenceStrength?: EvidenceStrength[];
  verificationState?: VerificationState[];
  source?: string[];
  createdBy?: string[];
  cursor?: string;
};

export type CreateReleaseEvidenceRecordRequestDto = {
  kind: ReleaseEvidenceKind;
  title: string;
  summary: string;
  status?: ReleaseEvidenceStatus;
  command?: string;
  outputText?: string;
  route?: string;
  source?: string;
  confidence?: number;
  evidenceStrength?: EvidenceStrength;
  verificationState?: VerificationState;
  createdBy?: string;
  verifiedBy?: string;
  metadata?: Record<string, unknown>;
};


export type CurrentStateReportDto = {
  id: string;
  projectId: string;
  generatedAt: string;
  exists: string[];
  works: string[];
  uncertain: string[];
  broken: string[];
  currentRisks: string[];
  pendingReviewItemIds: string[];
  activeContextPackId?: string;
  recommendedNextActions: string[];
  source: string;
  approvalState: ApprovalState;
  createdAt: string;
  updatedAt: string;
};

export type CurrentStateReportListFilters = {
  approvalState?: ApprovalState[];
  source?: string[];
  cursor?: string;
};

export type GenerateCurrentStateReportRequestDto = {
  source?: string;
  includeOperatingLog?: boolean;
  includeProjectUpdates?: boolean;
  includeReviewQueue?: boolean;
};

export type HandoffTarget = "context-pack" | "codex-task" | "current-state";
export type HandoffBundleStatus = "draft" | "ready" | "used" | "archived";

export type HandoffBundleDto = {
  id: string;
  projectId: string;
  target: HandoffTarget;
  title: string;
  markdown: string;
  qualityScore: number;
  primaryContextPackId?: string;
  selectedContextPackIds?: string[];
  sourceTruthItemIds: string[];
  sourceReviewItemIds: string[];
  sourceCaptureItemIds: string[];
  sourceProjectUpdateIds: string[];
  sourceOperatingLogEntryIds: string[];
  status: HandoffBundleStatus;
  approvalState: ApprovalState;
  createdAt: string;
  updatedAt: string;
};

export type CreateHandoffBundleRequestDto = {
  target: HandoffTarget;
  title?: string;
  includeAcceptedTruth?: boolean;
  includeProjectUpdates?: boolean;
  includeOperatingLog?: boolean;
  autoSelectContext?: boolean;
  selectionIntent?: string;
  contextPackId?: string;
};

export type HandoffBundleListFilters = {
  target?: HandoffTarget[];
  status?: HandoffBundleStatus[];
  approvalState?: ApprovalState[];
  cursor?: string;
};

export type CodexTaskStatus = "draft" | "ready" | "exported" | "imported" | "reviewed";

export type CodexTaskDto = {
  id: string;
  projectId: string;
  handoffBundleId?: string;
  goal: string;
  contextPackId?: string;
  selectedContextPackIds?: string[];
  contextSelectionSummary?: string;
  constraints: string[];
  relevantFiles: string[];
  doNotBreakRules: string[];
  validationCommands: string[];
  expectedReportFormat: string;
  outputImportInstructions: string;
  approvalState: ApprovalState;
  status: CodexTaskStatus;
  createdAt: string;
  updatedAt: string;
};

export type CodexTaskListFilters = {
  status?: CodexTaskStatus[];
  approvalState?: ApprovalState[];
  handoffBundleId?: string;
  cursor?: string;
};

export type CreateCodexTaskFromHandoffRequestDto = {
  goal?: string;
  contextPackId?: string;
  validationCommands?: string[];
  autoSelectContext?: boolean;
  selectionIntent?: string;
};

export type ImportCodexOutputRequestDto = {
  summary: string;
  outputText?: string;
  sourceRun?: string;
};

export type CodexRunImportDto = {
  id: string;
  projectId: string;
  codexTaskId?: string;
  sourceRun: string;
  summary: string;
  contextPackId?: string;
  selectedContextPackIds?: string[];
  contextSelectionSummary?: string;
  extractedReviewItemIds: string[];
  status: "imported" | "reviewed" | "partially accepted" | "rejected";
  createdAt: string;
  updatedAt: string;
};

export type P7MutationResponseDto = {
  success: boolean;
  message: string;
  createdEntityId?: string;
  updatedEntityId?: string;
  affectedEntities?: string[];
};

export type CreateOperatingLogEntryRequestDto = {
  type: OperatingLogEntryType;
  title: string;
  summary: string;
  linkedEntityIds?: string[];
  source?: string;
  importance?: "critical" | "important" | "normal" | "low";
};
