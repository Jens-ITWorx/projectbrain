export type ID = string;

export type ConfidenceLevel = 0 | 1 | 2 | 3 | 4 | 5;

export type ApprovalState = "pending" | "approved" | "rejected" | "blocked";

export type EvidenceStrength = "weak" | "medium" | "strong" | "verified";

export type AIAttributionSource = "human" | "codex" | "chatgpt" | "claude" | "gpt" | "gemini" | "imported";

export interface AIAttribution {
  createdBy: AIAttributionSource;
  sourceRun?: ID;
  originalInput?: string;
  approvalState: ApprovalState;
}

export interface TrustMetadata {
  source: string;
  confidence: number;
  evidence: EvidenceRef[];
  lastChecked: string;
  approvalState: ApprovalState;
}

export type FocusAreaPurpose =
  | "execution"
  | "validation"
  | "quality"
  | "architecture"
  | "delivery"
  | "governance";

export interface EntityReference {
  entityType: "project" | "feature" | "bug" | "task" | "decision" | "memoryRule" | "prompt" | "check" | "snapshot" | "relationship" | "architecture" | "knowledge" | "build";
  entityId: ID;
  projectId: ID;
  label: string;
  link: string;
}

export interface FocusArea {
  id: ID;
  title: string;
  purpose: FocusAreaPurpose;
  owner: string;
  confidence: ConfidenceLevel;
  summary: string;
  state: "active" | "watch" | "defer";
  entities: EntityReference[];
}

export interface WorkspaceState {
  projectId: ID;
  activeContextPackId?: ID;
  primaryObjective: string;
  focusAreas: FocusArea[];
  openTasksCount: number;
  openBugCount: number;
  activeSection: "workspace" | "context-packs" | "prompts" | "insights" | "overview" | "relationships" | "snapshots";
  updatedAt: string;
  notes: string[];
}

export type HealthLevel = "healthy" | "warn" | "risk" | "blocked";

export interface ProjectDNA {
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
  maturityStage: "Discovery" | "Definition" | "Execution" | "Validation" | "Operational";
  revision: number;
  updatedAt: string;
}

export interface ProjectConstitution {
  id: ID;
  projectId: ID;
  title: string;
  rules: string[];
  intent: string;
  updatedAt: string;
  revision: number;
}

export interface ProjectConstraint {
  id: ID;
  projectId: ID;
  title: string;
  description: string;
  category: "hosting" | "cost" | "privacy" | "portability" | "operations" | "delivery";
  status: "active" | "proposed" | "retired";
  intent: string;
}

export interface ProjectPrinciple {
  id: ID;
  projectId: ID;
  title: string;
  description: string;
  intent: string;
  status: "active" | "proposed" | "retired";
}

export type FeatureLifecycleState =
  | "feature_candidate"
  | "planned"
  | "active"
  | "implemented"
  | "verified"
  | "production_proven"
  | "deprecated"
  | "archived";

export interface Feature {
  id: string;
  name: string;
  description: string;
  status: "Todo" | "In Progress" | "Done";
  lifecycle?: FeatureLifecycleState;
  intent?: string;
  initiativeId?: ID;
  evidenceStrength?: EvidenceStrength;
  confidence: number;
  health: number;
  bugs: Bug[];
  tasks: Task[];
  decisions: Decision[];
  codeEvidence: CodeEvidence[];
  aiSuggestions: AISuggestion[];
  trust: TrustMetadata;
}

export interface FeatureGroup {
  id: string;
  name: string;
  description?: string;
  focusArea?: FocusAreaPurpose;
  features: Feature[];
}

export interface Bug {
  id: string;
  title: string;
  priority: "Low" | "Medium" | "High" | "Critical";
  status: "Open" | "In Progress" | "Resolved" | "Closed";
  reporter: string;
  feature: string;
}
export interface Task {
  id: string;
  title: string;
  priority: "Low" | "Medium" | "High" | "Critical";
  status: "Todo" | "In Progress" | "Done";
  dueDate: string;
  feature: string;
  kind?: "task" | "bug" | "story" | "epic" | "decision" | "gate" | "spike";
  blockedBy?: string[];
  parentId?: string;
  originId?: string;
  assignee?: string;
}

export interface Decision {
  id: string;
  title: string;
  author: string;
  date: string;
  status: "Proposed" | "Accepted" | "Deprecated" | "proposed" | "accepted" | "experimental" | "deprecated" | "rejected";
  context: string;
  intent?: string;
  rationale?: string;
  confidence?: number;
  evidence?: EvidenceRef[];
  source?: string;
  feature: string;
}

export interface MemoryRule {
  id: string;
  category: "UX" | "Technical" | "Architecture" | "Do Not Break";
  scope: "global" | "project" | "feature";
  title: string;
  description: string;
  priority: "Low" | "Medium" | "High" | "Critical";
  status: "Verified" | "Pending";
  impact: "Visual" | "Stability" | "Maintainability" | "Security";
  severity?: "Low" | "Medium" | "High" | "Critical";
  linkedFeatureIds?: string[];
  includeInContextPacks?: ID[];
  trust?: TrustMetadata;
}

export interface CodeEvidence {
  file: string;
  lines: string;
  type: "Logic" | "UI" | "Hook" | "Config";
  link?: string;
}

export interface AISuggestion {
  id: string;
  type: "New Feature" | "Regression" | "Uncertain" | "Removed";
  title: string;
  description: string;
  confidence: number;
  file: string;
  diff: { line: number; content: string; type: "add" | "remove" }[];
  trust?: TrustMetadata;
}

export type SkillCategory =
  | "foundation"
  | "frontend"
  | "backend"
  | "database"
  | "runtime"
  | "quality"
  | "documentation"
  | "handoff"
  | "geospatial"
  | "ml-data"
  | "security";

export interface CodexSkill {
  id: ID;
  name: string;
  description: string;
  category: SkillCategory;
  tags: string[];
  applicableProjectTypes: string[];
  applicableStacks: string[];
  targetAreas: string[];
  requiredContext: string[];
  typicalFiles: string[];
  outputArtifacts: string[];
  validationCommands: string[];
  riskNotes: string[];
  promptInstructions: string[];
  qualityChecklist: string[];
  builtIn: boolean;
  enabledByDefault: boolean;
}

export interface ProjectSkillSelection {
  skillId: ID;
  enabled: boolean;
  source: "recommended" | "manual" | "start-flow" | "repo-builder";
  notes?: string;
  overrides?: Partial<Pick<CodexSkill, "validationCommands" | "promptInstructions" | "qualityChecklist" | "riskNotes">>;
  updatedAt: string;
}

export interface SkillRecommendation {
  skillId: ID;
  reason: string;
  score: number;
  targetArea?: string;
}


export type BrainstormScope = "project" | "feature" | "component" | "architecture" | "documentation" | "research";

export type BrainstormMode = "diverge" | "structure" | "stress-test" | "implementation" | "naming" | "roadmap";

export type BrainstormStatus = "draft" | "exploring" | "shortlisted" | "converted" | "archived";

export interface BrainstormSeed {
  title: string;
  prompt: string;
  scope: BrainstormScope;
  mode: BrainstormMode;
  targetEntityId?: ID;
  targetEntityType?: "project" | "feature" | "document" | "contextPack" | "blueprintNode";
}

export interface BrainstormIdea {
  id: ID;
  title: string;
  description: string;
  angle: "core" | "ux" | "technical" | "risk" | "growth" | "wildcard" | "implementation";
  score: number;
  effort: "low" | "medium" | "high";
  impact: "low" | "medium" | "high";
  confidence: number;
  status: "raw" | "promising" | "selected" | "rejected" | "converted";
  rationale: string;
  nextStep: string;
}

export interface BrainstormCluster {
  id: ID;
  title: string;
  summary: string;
  ideaIds: ID[];
  recommendedAction: string;
}

export interface BrainstormOutcome {
  id: ID;
  title: string;
  type: "project_candidate" | "feature_candidate" | "documentation_candidate" | "context_pack_seed" | "implementation_slice" | "initiative_candidate" | "decision_candidate";
  summary: string;
  sourceIdeaIds: ID[];
  conversionStatus: "candidate" | "converted" | "deferred";
  targetRoute?: string;
}

export interface BrainstormSession {
  id: ID;
  projectId: ID;
  title: string;
  prompt: string;
  scope: BrainstormScope;
  mode: BrainstormMode;
  status: BrainstormStatus;
  targetEntityId?: ID;
  targetEntityType?: BrainstormSeed["targetEntityType"];
  createdAt: string;
  updatedAt: string;
  generatedBy: "wizard" | "workspace" | "feature" | "manual" | "import";
  contextSummary: string;
  ideas: BrainstormIdea[];
  clusters: BrainstormCluster[];
  outcomes: BrainstormOutcome[];
  selectedIdeaIds: ID[];
  nextActions: string[];
}

export interface PromptTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
}


export type ProjectSourceKind = "document" | "link" | "text" | "image";

export interface ProjectSourceAsset {
  id: ID;
  sourceId: ID;
  projectId: ID;
  filename: string;
  assetType: "image" | "document" | "link-preview" | "embedded-media";
  mimeType?: string;
  sizeBytes?: number;
  description: string;
  relevance: "high" | "medium" | "low";
  extractedFrom: string;
  createdAt: string;
}

export interface ProjectSourceItem {
  id: ID;
  projectId: ID;
  title: string;
  kind: ProjectSourceKind;
  inputMode: "upload" | "url" | "paste" | "manual" | "git";
  originalName?: string;
  url?: string;
  text: string;
  summary: string;
  status: "captured" | "processed" | "queued" | "promoted" | "archived";
  suggestedDocumentationTargets: Array<DocumentationItem["kind"]>;
  suggestedContextPackIds: ID[];
  extractedAssetIds: ID[];
  createdReviewItemId?: ID;
  createdAt: string;
  updatedAt: string;
  repositoryPath?: string;
  repositoryBranch?: string;
  commitSha?: string;
  lastSyncedAt?: string;
  attribution: AIAttribution;
}


export type RepoArtifactKind = "folder" | "file" | "config" | "script" | "doc" | "test" | "ci" | "deployment";

export interface RepoArtifactSpec {
  id: ID;
  path: string;
  kind: RepoArtifactKind;
  purpose: string;
  owner: "frontend" | "backend" | "shared" | "infra" | "docs" | "qa" | "root";
  status: "recommended" | "required" | "optional" | "exists" | "defer";
  dependsOn: ID[];
  sourceEntityIds: ID[];
  starterContent?: string;
}

export interface RepoImplementationSlice {
  id: ID;
  title: string;
  objective: string;
  filesToCreate: string[];
  filesToModify: string[];
  acceptanceChecks: string[];
  validationCommands: string[];
  rollbackNotes: string[];
  reviewGate: string;
}


export type RepoBuilderMode = "foundation" | "design-expansion" | "feature-expansion" | "validation-hardening";

export type RepositoryImportMode = "pasted-tree" | "file-list" | "package-json" | "repo-summary" | "mixed";

export interface RepositoryTreeEntry {
  path: string;
  kind: "file" | "directory" | "unknown";
  area: "frontend" | "backend" | "database" | "docs" | "runtime" | "testing" | "ci" | "geospatial" | "root" | "unknown";
  inferredPurpose: string;
  matchedSkillIds: ID[];
  riskFlags: string[];
}

export interface RepositoryGap {
  id: ID;
  severity: "blocking" | "important" | "nice-to-have";
  area: "foundation" | "frontend" | "backend" | "database" | "documentation" | "runtime" | "testing" | "ci" | "geospatial" | "handoff";
  title: string;
  description: string;
  suggestedFiles: string[];
  linkedSkillIds: ID[];
  suggestedAction: string;
  canCreateExpansionBrief: boolean;
  canCreateDeliveryPackage: boolean;
}

export interface RepositoryManifestInsight {
  id: ID;
  title: string;
  category: "stack" | "dependency" | "script" | "config" | "risk" | "documentation";
  summary: string;
  sourcePaths: string[];
  confidence: number;
}

export interface RepositorySkillMapping {
  skillId: ID;
  matchedPaths: string[];
  coverage: "present" | "partial" | "missing";
  notes: string;
}

export interface RepositoryIntake {
  id: ID;
  projectId: ID;
  createdAt: string;
  updatedAt: string;
  title: string;
  status: "active" | "archived";
  sourceType: RepositoryImportMode;
  rawInput: string;
  parsedEntries: RepositoryTreeEntry[];
  manifestInsights: RepositoryManifestInsight[];
  skillMappings: RepositorySkillMapping[];
  detectedStack: string[];
  detectedPackageManagers: string[];
  detectedFrameworks: string[];
  detectedRuntime: string[];
  detectedDocs: string[];
  detectedConfigFiles: string[];
  detectedTestSetup: string[];
  detectedDockerSetup: string[];
  detectedDatabaseSetup: string[];
  detectedCiSetup: string[];
  confidence: number;
  linkedSourceIds: ID[];
  linkedSkillIds: ID[];
  gaps: RepositoryGap[];
  notes: string[];
  attribution: AIAttribution;
}

export interface RepoChangeSpec {
  id: ID;
  path: string;
  action: "create" | "modify" | "split" | "move" | "document" | "validate";
  rationale: string;
  linkedDesignDocIds: ID[];
  linkedSourceIds: ID[];
}

export interface RepoExpansionBrief {
  id: ID;
  projectId: ID;
  title: string;
  summary: string;
  createdAt: string;
  updatedAt: string;
  status: "draft" | "review-ready" | "approved" | "archived";
  expansionType: RepoBuilderMode;
  targetArea: string;
  designDocumentationIds: ID[];
  sourceEntityIds: ID[];
  repositoryChanges: RepoChangeSpec[];
  implementationSlices: RepoImplementationSlice[];
  acceptanceChecks: string[];
  validationCommands: string[];
  codexHandoff: string;
  riskNotes: string[];
  skillIds?: ID[];
  linkedRepositoryIntakeIds?: ID[];
  linkedRepositoryGapIds?: ID[];
  attribution: AIAttribution;
}


export interface RepoDeliveryFileSpec {
  id: ID;
  path: string;
  changeType: RepoChangeSpec["action"] | "verify";
  purpose: string;
  sourceEntityIds: ID[];
  acceptanceChecks: string[];
}

export interface RepoDeliveryPackage {
  id: ID;
  projectId: ID;
  title: string;
  summary: string;
  createdAt: string;
  updatedAt: string;
  status: "draft" | "ready" | "exported" | "archived";
  packageType: "foundation-handoff" | "expansion-handoff" | "design-doc-sync" | "validation-pass";
  targetArea: string;
  linkedBlueprintId?: ID;
  linkedExpansionBriefId?: ID;
  designDocumentationIds: ID[];
  sourceEntityIds: ID[];
  fileManifest: RepoDeliveryFileSpec[];
  executionSteps: string[];
  validationCommands: string[];
  rollbackPlan: string[];
  codexPrompt: string;
  handoffChecklist: string[];
  skillIds?: ID[];
  linkedRepositoryIntakeIds?: ID[];
  linkedRepositoryGapIds?: ID[];
  attribution: AIAttribution;
}



export interface RepoStateGap {
  id: ID;
  severity: "blocking" | "important" | "nice-to-have";
  area: "foundation" | "documentation" | "validation" | "handoff" | "implementation";
  title: string;
  recommendation: string;
  relatedPaths: string[];
  sourceEntityIds: ID[];
  relatedSkillIds?: ID[];
}

export interface RepoStateSnapshot {
  id: ID;
  projectId: ID;
  title: string;
  summary: string;
  createdAt: string;
  updatedAt: string;
  status: "draft" | "current" | "superseded" | "archived";
  inventorySource: "projectbrain-derived" | "manual" | "imported";
  repositoryProfile: string[];
  knownRootFiles: string[];
  knownDirectories: string[];
  plannedFiles: string[];
  touchedAreas: string[];
  gaps: RepoStateGap[];
  nextRecommendedActions: string[];
  validationCommands: string[];
  handoffNotes: string[];
  linkedBlueprintIds: ID[];
  linkedExpansionBriefIds: ID[];
  linkedDeliveryPackageIds: ID[];
  linkedWorkPlanIds: ID[];
  linkedRepositoryIntakeIds?: ID[];
  attribution: AIAttribution;
}

export interface RepoWorkPlanItem {
  id: ID;
  title: string;
  phase: "foundation" | "design-expansion" | "implementation" | "validation" | "handoff";
  targetArea: string;
  priority: "critical" | "high" | "medium" | "low";
  status: "ready" | "blocked" | "in-progress" | "done";
  linkedDeliveryPackageId?: ID;
  linkedExpansionBriefId?: ID;
  filePaths: string[];
  acceptanceChecks: string[];
  validationCommands: string[];
  notes: string[];
  skillIds?: ID[];
}

export interface RepoWorkPlan {
  id: ID;
  projectId: ID;
  title: string;
  summary: string;
  createdAt: string;
  updatedAt: string;
  status: "draft" | "active" | "completed" | "archived";
  scope: "initial-repo-build" | "design-driven-expansion" | "feature-growth" | "release-hardening";
  sourceDeliveryPackageIds: ID[];
  sourceExpansionBriefIds: ID[];
  roadmapItems: RepoWorkPlanItem[];
  recommendedNextPackageId?: ID;
  codexBatchPlan: string[];
  validationStrategy: string[];
  handoffSequence: string[];
  skillIds?: ID[];
  attribution: AIAttribution;
}

export type CodexHandoffSourceType = "delivery-package" | "repo-gap" | "work-plan" | "repo-state-snapshot" | "manual";

export interface CodexHandoffSource {
  type: CodexHandoffSourceType;
  id?: ID;
  title: string;
  summary: string;
}

export interface CodexHandoffScope {
  allowedFiles: string[];
  forbiddenFiles: string[];
  expectedFileChanges: string[];
  forbiddenChanges: string[];
}

export interface CodexHandoffValidationItem {
  id: ID;
  command: string;
  purpose: string;
  required: boolean;
  source: "delivery-package" | "work-plan" | "skill" | "repo-state" | "default";
}

export interface CodexHandoffRisk {
  id: ID;
  severity: "blocking" | "warning" | "note";
  title: string;
  mitigation: string;
}

export interface CodexHandoffSection {
  id: ID;
  title: string;
  body: string;
}

export interface CodexHandoffQualityScore {
  score: number;
  grade: "excellent" | "good" | "needs-work" | "unsafe";
  checks: Array<{ id: ID; label: string; passed: boolean; weight: number }>;
}

export interface CodexHandoff {
  id: ID;
  projectId: ID;
  createdAt: string;
  updatedAt: string;
  title: string;
  sourceType: CodexHandoffSourceType;
  source: CodexHandoffSource;
  linkedDeliveryPackageId?: ID;
  linkedExpansionBriefId?: ID;
  linkedWorkPlanId?: ID;
  linkedRepoStateSnapshotId?: ID;
  linkedRepositoryIntakeId?: ID;
  linkedGapIds: ID[];
  linkedSkillIds: ID[];
  objective: string;
  contextSummary: string;
  allowedFiles: string[];
  forbiddenFiles: string[];
  expectedFileChanges: string[];
  implementationPlan: string[];
  validationMatrix: CodexHandoffValidationItem[];
  rollbackPlan: string[];
  regressionRisks: CodexHandoffRisk[];
  doneCriteria: string[];
  reportTemplate: string[];
  sections: CodexHandoffSection[];
  promptText: string;
  qualityScore: CodexHandoffQualityScore;
  warnings: string[];
  archived: boolean;
  attribution: AIAttribution;
}

export type HandoffReviewDecision = "pending" | "approved" | "needs-changes" | "rejected";

export interface HandoffSimulationSource {
  type: "handoff" | "delivery-package" | "repo-gap" | "work-plan" | "repo-state-snapshot" | "repository-intake" | "skill" | "derived";
  id?: ID;
  label: string;
}

export interface HandoffValidationCoverage {
  hasTypecheck: boolean;
  hasLint: boolean;
  hasBuild: boolean;
  hasTests: boolean;
  hasDockerCheck: boolean;
  hasDatabaseCheck: boolean;
  hasRuntimeCheck: boolean;
  hasManualReview: boolean;
  missingCommands: string[];
  coverageScore: number;
}

export interface HandoffFileImpact {
  path: string;
  action: "create" | "modify" | "delete" | "move" | "document" | "validate" | "unknown";
  confidence: number;
  source: HandoffSimulationSource;
  linkedSkillIds: ID[];
  riskLevel: "low" | "medium" | "high";
  riskReasons: string[];
  expectedChangeSummary: string;
  validationCommands: string[];
  rollbackNotes: string[];
}

export interface HandoffImpactRisk {
  id: ID;
  level: "low" | "medium" | "high";
  title: string;
  description: string;
  affectedFiles: string[];
  mitigation: string;
}

export interface HandoffReview {
  id: ID;
  projectId: ID;
  createdAt: string;
  updatedAt: string;
  handoffId: ID;
  title: string;
  sourceSummary: string;
  simulatedFileImpacts: HandoffFileImpact[];
  validationCoverage: HandoffValidationCoverage;
  rollbackCoverage: {
    hasRollbackPlan: boolean;
    rollbackStepCount: number;
    missingRollbackNotes: string[];
    coverageScore: number;
  };
  riskSummary: {
    highestRisk: "low" | "medium" | "high";
    highRiskCount: number;
    mediumRiskCount: number;
    lowRiskCount: number;
    risks: HandoffImpactRisk[];
  };
  missingSafeguards: string[];
  recommendedReviewDecision: HandoffReviewDecision;
  reviewerNotes: string;
  decision: HandoffReviewDecision;
  decisionAt?: string;
  archived: boolean;
}

export type CodexExecutionOutcome = "success" | "partial" | "failed" | "unknown";

export type CodexExecutionEvidenceStatus = "draft" | "accepted" | "needs-review" | "rejected";

export interface CodexExecutionChangedFile {
  path: string;
  action: "created" | "modified" | "deleted" | "moved" | "unknown";
  summary: string;
  claimedByReport: boolean;
  matchesExpectedImpact: boolean;
  linkedSkillIds: ID[];
  riskLevel: "low" | "medium" | "high";
}

export interface CodexExecutionValidationResult {
  command: string;
  status: "passed" | "failed" | "not-run" | "unknown";
  outputSnippet: string;
  linkedSkillIds: ID[];
  isRequired: boolean;
}

export interface CodexExecutionFollowUp {
  id: ID;
  title: string;
  reason: string;
  suggestedAction: string;
  linkedSkillIds: ID[];
  canCreateGap: boolean;
  canCreateHandoff: boolean;
}

export interface CodexExecutionFeedback {
  id: ID;
  projectId: ID;
  createdAt: string;
  updatedAt: string;
  title: string;
  linkedHandoffId?: ID;
  linkedHandoffReviewId?: ID;
  linkedDeliveryPackageId?: ID;
  linkedWorkPlanId?: ID;
  linkedRepoStateSnapshotId?: ID;
  rawReport: string;
  summary: string;
  outcome: CodexExecutionOutcome;
  changedFiles: CodexExecutionChangedFile[];
  validationResults: CodexExecutionValidationResult[];
  warnings: string[];
  unresolvedIssues: string[];
  resolvedGapIds: ID[];
  newGapCandidates: RepositoryGap[];
  followUps: CodexExecutionFollowUp[];
  evidenceStatus: CodexExecutionEvidenceStatus;
  notes: string;
  completenessScore: number;
  archived: boolean;
}

export type CodexSessionPackExportFormat = "markdown" | "json";

export interface CodexSessionPackSection {
  id: ID;
  title: string;
  body: string;
  sourceType: "handoff" | "review" | "repo-state" | "repository-intake" | "skill" | "delivery-package" | "work-plan" | "feedback-template" | "derived";
}

export interface CodexSessionPackFileReference {
  path: string;
  role: "allowed" | "expected-impact" | "forbidden" | "evidence" | "validation";
  source: string;
  riskLevel: "low" | "medium" | "high";
  notes: string;
}

export interface CodexSessionPackValidationPlan {
  requiredCommands: string[];
  optionalCommands: string[];
  manualChecks: string[];
  blockingFailureRules: string[];
  expectedEvidence: string[];
}

export interface CodexSessionPackFeedbackTemplate {
  changedFilesTemplate: string;
  validationOutputTemplate: string;
  warningsTemplate: string;
  unresolvedIssuesTemplate: string;
  finalReportTemplate: string;
}

export interface CodexSessionPack {
  id: ID;
  projectId: ID;
  createdAt: string;
  updatedAt: string;
  title: string;
  linkedHandoffId: ID;
  linkedHandoffReviewId?: ID;
  linkedDeliveryPackageId?: ID;
  linkedWorkPlanId?: ID;
  linkedRepoStateSnapshotId?: ID;
  linkedRepositoryIntakeIds: ID[];
  linkedSkillIds: ID[];
  objective: string;
  sessionInstructions: string;
  contextSummary: string;
  allowedFiles: string[];
  forbiddenChanges: string[];
  expectedFileImpacts: HandoffFileImpact[];
  fileReferences: CodexSessionPackFileReference[];
  skillInstructions: CodexSessionPackSection[];
  sections: CodexSessionPackSection[];
  validationPlan: CodexSessionPackValidationPlan;
  rollbackPlan: string[];
  feedbackTemplate: CodexSessionPackFeedbackTemplate;
  reportRequirements: string[];
  warnings: string[];
  qualityScore: CodexHandoffQualityScore;
  archived: boolean;
}

export type BrowserBridgeTarget = "chatgpt" | "codex-web" | "manual";

export type BrowserBridgeTransferMode = "copy-paste" | "extension-assisted" | "manual";

export type BrowserBridgeStatus =
  | "prepared"
  | "copied"
  | "opened"
  | "response-pasted"
  | "feedback-created"
  | "archived";

export interface BrowserBridgePayload {
  id: ID;
  projectId: ID;
  projectName: string;
  createdAt: string;
  title: string;
  target: BrowserBridgeTarget;
  transferMode: BrowserBridgeTransferMode;
  linkedSessionPackId: ID;
  linkedHandoffId?: ID;
  linkedFeedbackId?: ID;
  promptText: string;
  sessionPackMarkdown: string;
  sessionPackJson: string;
  feedbackTemplate: string;
  validationCommands: string[];
  safetyNotes: string[];
  noApiCostCopy: string[];
}

export interface BrowserBridgeStatusEvent {
  status: BrowserBridgeStatus;
  at: string;
  note: string;
}

export interface BrowserBridgeParsedResponse {
  title: string;
  summary: string;
  rawReport: string;
  warnings: string[];
  suggestedStatus: CodexExecutionEvidenceStatus;
}

export interface BrowserBridgeSession {
  id: ID;
  projectId: ID;
  createdAt: string;
  updatedAt: string;
  title: string;
  linkedSessionPackId: ID;
  linkedHandoffId?: ID;
  linkedFeedbackId?: ID;
  target: BrowserBridgeTarget;
  transferMode: BrowserBridgeTransferMode;
  status: BrowserBridgeStatus;
  promptText: string;
  payloadJson: string;
  responseText?: string;
  notes?: string;
  statusTimeline: BrowserBridgeStatusEvent[];
  archived: boolean;
}

export type GuidedWorkSessionEvidenceStatus = "completed" | "archived";

export type GuidedWorkSessionClosureState = "needs-review" | "accepted" | "follow-up" | "rejected";

export type GuidedWorkSessionRoutingState = "not-routed" | "release-proof" | "review-follow-up" | "audit-only";

export interface GuidedWorkSessionEvidence {
  id: ID;
  projectId: ID;
  createdAt: string;
  updatedAt: string;
  title: string;
  objective: string;
  route: string;
  phaseLabel: string;
  sourceLabel: string;
  proof: string;
  evidenceNote: string;
  checklist: Array<{
    id: ID;
    label: string;
    detail: string;
    completed: boolean;
  }>;
  completedChecklistIds: ID[];
  validationCommands: string[];
  linkedEntityIds: ID[];
  status: GuidedWorkSessionEvidenceStatus;
  closureState?: GuidedWorkSessionClosureState;
  closureNote?: string;
  closedAt?: string;
  closedBy?: "operator" | "system";
  routingState?: GuidedWorkSessionRoutingState;
  routingNote?: string;
  routedEntityIds?: ID[];
  routedAt?: string;
  routedBy?: "operator" | "system";
}

export type ReviewDecisionReceiptAction = "Accept" | "Edit" | "Reject" | "Merge" | "Convert";

export type ReviewDecisionReceiptMode = "local-runtime" | "real-backend";

export interface ReviewDecisionReceiptRoute {
  label: string;
  route: string;
  intent: "audit" | "continue" | "shape" | "execute";
}

export interface ReviewDecisionReceiptRecord {
  id: ID;
  projectId: ID;
  createdAt: string;
  mode: ReviewDecisionReceiptMode;
  action: ReviewDecisionReceiptAction;
  reviewItemId: ID;
  reviewTitle: string;
  statusLabel: string;
  summary: string;
  affectedAreas: string[];
  stateDelta: string[];
  proofTrail: string[];
  nextStep: string;
  routes: ReviewDecisionReceiptRoute[];
  confidenceLabel: string;
  riskNote: string;
}

export type ReleaseArchiveStatus = "ready" | "needs-review" | "blocked";

export type ReleaseArchiveDecision = "go" | "hold" | "blocked";

export interface ReleaseArchiveBuildMetadata {
  label: string;
  value: string;
  envVar: string;
  provided: boolean;
}

export interface ReleaseArchiveRecord {
  id: ID;
  projectId: ID;
  title: string;
  summary: string;
  filename: string;
  markdown: string;
  createdAt: string;
  updatedAt: string;
  createdBy: "operator" | "system";
  source: "project-history" | "runtime-readiness" | "build-loop";
  status: ReleaseArchiveStatus;
  decision: ReleaseArchiveDecision;
  verdictLabel: string;
  evidenceRecordIds: ID[];
  buildMetadata: ReleaseArchiveBuildMetadata[];
  tagChecklistFilename: string;
  notes?: string;
  archived?: boolean;
}

export interface RepoBlueprint {
  id: ID;
  projectId: ID;
  title: string;
  summary: string;
  generatedAt: string;
  updatedAt: string;
  status: "draft" | "review-ready" | "approved" | "archived";
  stackProfile: string[];
  folderStrategy: string;
  artifacts: RepoArtifactSpec[];
  implementationSlices: RepoImplementationSlice[];
  codexHandoff: string;
  sourceReviewItemIds: ID[];
  contextPackIds: ID[];
  riskNotes: string[];
  skillIds?: ID[];
  attribution: AIAttribution;
}

export interface Project {
  id: ID;
  name: string;
  description: string;
  health: number;
  healthStatus: HealthLevel;
  lastSync: string;
  domain: string;
  status: "active" | "archived" | "paused";
  createdAt: string;
  updatedAt: string;
  featureGroups: FeatureGroup[];
  memoryRules: MemoryRule[];
  promptTemplates: PromptTemplate[];
  dna: ProjectDNA;
  constitution?: ProjectConstitution;
  constraints?: ProjectConstraint[];
  principles?: ProjectPrinciple[];
  initiatives?: Initiative[];
  activeContextPackId?: ID;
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
  workspaceState?: WorkspaceState;
  firstRun?: ProjectFirstRunState;
  starterContextPacks?: ContextPack[];
  starterDocumentationItems?: DocumentationItem[];
  starterReviewItems?: ReviewQueueItem[];
  starterOperatingLog?: OperatingLogEntry[];
  brainstorms?: BrainstormSession[];
  sourceLibrary?: ProjectSourceItem[];
  mediaAssets?: ProjectSourceAsset[];
  hiddenHistoryEntryIds?: ID[];
  repoBlueprints?: RepoBlueprint[];
  repoExpansionBriefs?: RepoExpansionBrief[];
  repoDeliveryPackages?: RepoDeliveryPackage[];
  repoWorkPlans?: RepoWorkPlan[];
  repoStateSnapshots?: RepoStateSnapshot[];
  repositoryIntakes?: RepositoryIntake[];
  codexHandoffs?: CodexHandoff[];
  handoffReviews?: HandoffReview[];
  codexExecutionFeedback?: CodexExecutionFeedback[];
  codexSessionPacks?: CodexSessionPack[];
  browserBridgeSessions?: BrowserBridgeSession[];
  guidedWorkSessions?: GuidedWorkSessionEvidence[];
  reviewDecisionReceipts?: ReviewDecisionReceiptRecord[];
  releaseArchiveRecords?: ReleaseArchiveRecord[];
  codexSkills?: ProjectSkillSelection[];
  disabledCodexSkillIds?: ID[];
}

export interface ProjectFirstRunAction {
  id: ID;
  label: string;
  description: string;
  route: string;
  status: "ready" | "recommended" | "optional" | "done";
  owner?: "architect" | "documentation" | "review" | "delivery" | "release";
  expectedOutput?: string;
}

export interface ProjectFirstRunLane {
  id: "architect" | "documentation" | "review" | "delivery" | "release";
  title: string;
  responsibility: string;
  status: "ready" | "active" | "blocked" | "done";
  progress: number;
  nextStep: string;
}

export interface ProjectFirstRunSprint {
  id: ID;
  createdAt: string;
  title: string;
  summary: string;
  generatedDocumentationItemIds: ID[];
  generatedReviewItemIds: ID[];
  completedActionIds: ID[];
}

export interface ProjectFirstRunState {
  completedAt: string;
  archetypeLabel: string;
  documentationDepth: string;
  starterBrief: string;
  nextActions: ProjectFirstRunAction[];
  recommendedDocs: string[];
  recommendedContextPacks: string[];
  recommendedSkills?: string[];
  repoFolders: string[];
  repositoryProfile?: {
    preferredStack: string;
    repository?: string;
  };
  firstSlice: string;
  aiAssistanceLevel: "low" | "medium" | "high";
  lanes?: ProjectFirstRunLane[];
  sprints?: ProjectFirstRunSprint[];
  lastExecutedAt?: string;
}

export interface EvidenceRef {
  id: ID;
  type: "artifact" | "import" | "check" | "analysis" | "decision";
  refId: string;
  label: string;
  snapshotId?: ID;
}

export interface ContextPack {
  id: ID;
  projectId: ID;
  title: string;
  category: "architecture" | "feature" | "risk" | "quality" | "memory" | "business";
  dna: ProjectDNA;
  summary: string;
  assumptions: string[];
  constraints: string[];
  evidence: EvidenceRef[];
  signals: string[];
  featureIds?: ID[];
  bugIds?: ID[];
  taskIds?: ID[];
  decisionIds?: ID[];
  memoryRuleIds?: ID[];
  architectureNotes?: string[];
  regressions?: string[];
  risks?: string[];
  quality?: ContextPackQuality;
  currentFocus?: {
    id: ID;
    title: string;
    purpose: FocusAreaPurpose;
  };
  trust: TrustMetadata;
  generatedBy: "import" | "user" | "check-run" | "manual";
  createdAt: string;
  updatedAt: string;
}

export interface ContextPackQuality {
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
}

export interface Prompt {
  id: ID;
  projectId: ID;
  contextPackId: ID;
  title: string;
  template: string;
  objective: string;
  expectedOutput: string;
  generatedFrom: "active-context-pack";
  trust: TrustMetadata;
  createdAt: string;
  updatedAt: string;
}

export interface ArchitectureArtifact {
  id: ID;
  name: string;
  path?: string;
  role: string;
  notes?: string;
  confidence: number;
  source: string;
  lastObservedAt: string;
}

export interface ArchitectureLayer {
  name: "frontend" | "backend" | "services" | "apis" | "deployment" | "data" | "infra" | "other";
  technologies: string[];
  artifacts: ArchitectureArtifact[];
}

export interface ArchitectureModel {
  id: ID;
  projectId: ID;
  stack: string[];
  layers: ArchitectureLayer[];
  discoveryRunId: ID;
  createdAt: string;
  lastUpdated: string;
  summary: string;
  risks: string[];
  recommendations: string[];
  trust: TrustMetadata;
}

export interface Relationship {
  id: ID;
  from: ID;
  to: ID;
  type: "depends_on" | "conflicts_with" | "duplicates" | "supersedes" | "belongs_to" | "implements" | "references";
  rationale: string;
  strength: 1 | 2 | 3 | 4 | 5;
  createdAt: string;
  source: "architecture" | "import" | "review-board" | "user";
  confidence: ConfidenceLevel;
}

export interface Snapshot {
  id: ID;
  timestamp: string;
  sourceRun: "manual" | "import-analysis" | "check-run" | "build";
  projectId: ID;
  itemsAdded: ID[];
  itemsRemoved: ID[];
  diffs: {
    section: string;
    before: string;
    after: string;
    reason: string;
  }[];
  keyRisks: string[];
  summary: string;
}

export interface CheckItem {
  id: ID;
  projectId: ID;
  title: string;
  severity: "info" | "warning" | "high" | "critical";
  status: "open" | "in_progress" | "resolved";
  pipelineStage: "ingest" | "architecture_discovery" | "module_inference" | "feature_detection" | "risk_analysis" | "recommendation";
  category: "confirmed feature" | "new feature candidate" | "possible regression" | "uncertain finding" | "missing evidence" | "missing verification" | "architecture conflict";
  architectureModelId?: ID;
  linkedFeatureIds?: string[];
  linkedEvidenceIds?: string[];
  linkedRelationshipIds?: string[];
  linkedContextPackIds?: string[];
  detail: string;
  linkedEntities?: Array<{
    type: "feature" | "bug" | "task" | "relationship" | "evidence" | "context-pack" | "architecture" | "snapshot" | "memory-rule" | "knowledge";
    id: string;
    label: string;
    link: string;
  }>;
  trust: TrustMetadata;
}

export interface ImportRun {
  id: ID;
  projectId: ID;
  createdAt: string;
  architectureFirstPipeline: boolean;
  ingressSummary: string;
  status: "running" | "done" | "failed";
  architectureModelId?: ID;
  findings: {
    featuresDetected: ID[];
    risks: string[];
    modulesInferred: string[];
    suggestions: string[];
  };
  trust: TrustMetadata;
}

export type KnowledgeCategory =
  | "architecture"
  | "lessons learned"
  | "historical context"
  | "integration notes"
  | "known pitfalls"
  | "AI notes";

export interface EvidenceItem {
  id: ID;
  type: "artifact" | "import" | "analysis" | "decision" | "check" | "architecture" | "relationship" | "memory-rule";
  linkedEntity: {
    type: "feature" | "architecture" | "bug" | "task" | "check" | "memory-rule" | "context-pack" | "snapshot";
    id: ID;
    label: string;
  };
  featureIds?: ID[];
  source: string;
  confidence: number;
  reason: string;
  lastSeen: string;
  approvalState: ApprovalState;
  trustEvidence?: EvidenceRef[];
  route?: string;
}

export interface KnowledgeItem {
  id: ID;
  projectId: ID;
  title: string;
  summary: string;
  tags: string[];
  category: KnowledgeCategory;
  confidence: number;
  source: string;
  lastUpdated: string;
  relatedFeatureIds?: string[];
  relatedContextPackIds?: string[];
  includeInContextPacks?: ID[];
  decayStatus?: "fresh" | "watch" | "stale" | "obsolete";
  lastReferenced?: string;
  lastVerified?: string;
  confidenceTrend?: "rising" | "stable" | "falling";
  trust?: TrustMetadata;
}

export type CaptureClassification =
  | "feature candidate"
  | "bug"
  | "task"
  | "decision"
  | "memory rule"
  | "assumption"
  | "open question"
  | "research item"
  | "risk"
  | "knowledge item"
  | "documentation update";

export interface CaptureItem {
  id: ID;
  projectId: ID;
  title: string;
  content: string;
  sourceType: "note" | "idea" | "bug" | "screenshot" | "build summary" | "codex output" | "chatgpt output" | "ai output" | "error log" | "doc snippet";
  classification: CaptureClassification;
  capturedAt: string;
  attribution: AIAttribution;
  linkedReviewItemId?: ID;
}

export type ReviewQueueItemType =
  | "feature candidate"
  | "generated feature"
  | "bug candidate"
  | "task candidate"
  | "decision candidate"
  | "memory rule"
  | "documentation update"
  | "architecture conflict"
  | "missing evidence"
  | "assumption"
  | "open question"
  | "risk"
  | "initiative";

export interface ReviewQueueItem {
  id: ID;
  projectId: ID;
  type: ReviewQueueItemType;
  title: string;
  description: string;
  priority: "critical" | "important" | "normal" | "low";
  source: string;
  confidence: number;
  evidenceStrength: EvidenceStrength;
  verificationState: "unverified" | "needs evidence" | "verified" | "blocked";
  suggestedAction: string;
  attentionRequired?: boolean;
  sourceType?: string;
  availableActions: Array<"accept" | "edit" | "reject" | "merge" | "convert">;
  attribution: AIAttribution;
  createdAt: string;
  linkedGuidedSessionId?: ID;
  linkedHistoryEntryId?: ID;
  returnRoute?: string;
}

export type AIActionType =
  | "generate features"
  | "expand feature"
  | "find missing features"
  | "detect bugs"
  | "classify notes"
  | "extract decisions"
  | "extract memory rules"
  | "update documentation"
  | "generate Codex task"
  | "import build summary"
  | "suggest roadmap"
  | "generate current state"
  | "detect missing documentation"
  | "detect missing verification"
  | "detect missing tests"
  | "detect missing context"
  | "detect risks";

export interface AIAction {
  id: ID;
  projectId: ID;
  type: AIActionType;
  label: string;
  inputSources: string[];
  outputDestination: "review queue";
  status: "available" | "queued" | "running" | "completed" | "failed";
  requiresContextPack: boolean;
}

export interface Initiative {
  id: ID;
  projectId: ID;
  title: string;
  intent: string;
  status: "proposed" | "planned" | "active" | "complete" | "paused";
  featureIds: ID[];
  priority: "critical" | "important" | "normal" | "low";
  confidence?: number;
  approvalState?: ApprovalState | string;
  sourceBrainstormId?: ID;
  reviewItemId?: ID;
  sourceType?: string;
  metadata?: unknown;
  provenance?: unknown;
  createdAt?: string;
  updatedAt?: string;
}

export interface Assumption {
  id: ID;
  projectId: ID;
  statement: string;
  status: "unverified" | "verified" | "invalidated";
  evidence: EvidenceRef[];
  linkedFeatureIds?: ID[];
  linkedRiskIds?: ID[];
  linkedResearchIds?: ID[];
  lastChecked: string;
}

export interface OpenQuestion {
  id: ID;
  projectId: ID;
  question: string;
  context: string;
  status: "open" | "answered" | "deferred" | "blocked";
  linkedFeatureId?: ID;
  linkedResearchId?: ID;
  linkedDecisionId?: ID;
  suggestedNextStep: string;
}

export interface OperatingLogEntry {
  id: ID;
  projectId: ID;
  timestamp: string;
  type: string;
  title: string;
  summary: string;
  linkedEntityIds: ID[];
  source: string;
}

export interface DocumentationItem {
  id: ID;
  projectId: ID;
  title: string;
  kind: "README summary" | "architecture docs" | "feature specs" | "API contract docs" | "decision log" | "release notes" | "Codex instructions" | "current state report";
  status: "missing" | "draft" | "current" | "outdated" | "needs verification" | "AI-generated" | "approved" | "generated pending approval";
  linkedFeatureIds?: ID[];
  lastUpdated?: string;
  primaryContextPackId?: ID;
  selectedContextPackIds?: ID[];
  contextSelectionSummary?: string;
  approvalState: ApprovalState;
  content?: string;
}

export interface CurrentStateReport {
  id: ID;
  projectId: ID;
  generatedAt: string;
  exists: string[];
  works: string[];
  uncertain: string[];
  broken: string[];
  currentRisks: string[];
  pendingReviewItemIds: ID[];
  activeContextPackId?: ID;
  recommendedNextActions: string[];
}

export interface CodexTask {
  id: ID;
  projectId: ID;
  goal: string;
  contextPackId: ID;
  selectedContextPackIds?: ID[];
  contextSelectionSummary?: string;
  constraints: string[];
  relevantFiles: string[];
  doNotBreakRules: string[];
  validationCommands: string[];
  expectedReportFormat: string;
  outputImportInstructions: string;
  approvalState: ApprovalState;
  status?: "draft" | "ready" | "exported" | "imported" | "reviewed";
}

export interface CodexRunImport {
  id: ID;
  projectId: ID;
  sourceRun: string;
  summary: string;
  contextPackId?: ID;
  selectedContextPackIds?: ID[];
  contextSelectionSummary?: string;
  extractedReviewItemIds: ID[];
  status: "imported" | "reviewed" | "partially accepted" | "rejected";
  createdAt: string;
}

export interface ExternalAgent {
  id: ID;
  name: string;
  kind: "codex" | "chatgpt" | "claude" | "gpt" | "gemini" | "github" | "filesystem" | "manual";
}

export interface ExternalReference {
  id: ID;
  integrationId: ID;
  externalId: string;
  label: string;
  url?: string;
  capturedAt: string;
}

export interface Integration {
  id: ID;
  projectId: ID;
  name: "Codex" | "ChatGPT custom app / MCP" | "GitHub" | "local filesystem" | "manual import";
  kind: "model-only";
  status: "planned" | "preview" | "disabled";
  intent: string;
}

export interface IntegrationRun {
  id: ID;
  integrationId: ID;
  projectId: ID;
  externalAgentId?: ID;
  startedAt: string;
  completedAt?: string;
  status: "planned" | "imported" | "failed";
  externalReferenceIds: ID[];
}

export interface BuildHistoryItem {
  id: ID;
  projectId: ID;
  buildNumber: string;
  agent: string;
  goal: string;
  targetTool: string;
  persona: string;
  expectedOutput: string;
  promptContextPackId?: ID;
  selectedContextPackIds?: ID[];
  contextSelectionSummary?: string;
  filesChanged: string[];
  validationResult: "pass" | "fail" | "warning";
  regressionsIntroduced: {
    title: string;
    severity: "low" | "medium" | "high";
    linkedFeatureIds: ID[];
    preventionRule?: ID;
  }[];
  lessonsLearned: string[];
  source: string;
  summary: string;
  status: "success" | "failed" | "running";
  createdAt: string;
  trust: TrustMetadata;
}

export interface RegressionMemory {
  id: ID;
  projectId: ID;
  title: string;
  affectedFeatureIds: ID[];
  firstSeen: string;
  timesOccurred: number;
  typicalCause: string;
  preventionRule: string;
  linkedBuildIds: ID[];
  status: "active" | "watch" | "resolved";
  includeInContextPacks?: ID[];
  trust: TrustMetadata;
  includeInContextPackStatus?: "in_pack" | "not_in_pack";
}
