import type {
  ActiveContextPackRequest,
  ActiveFocusAreaRequest,
  ArchitectureNotesUpdateRequest,
  AnalysisState,
  CreateBuildEntryRequest,
  CreateContextPackFromWorkspaceRequest,
  CreateFeatureGroupRequest,
  CreateFeatureRequest,
  CreateKnowledgeItemRequest,
  CreateMemoryRuleRequest,
  CreateProjectRequest,
  CreateRegressionMemoryRequest,
  CreateSnapshotRequest,
  ConvertSuggestionRequest,
  CompareSnapshotsRequest,
  ExportPromptRequest,
  GeneratePromptRequest,
  GetAnalysisPipelineStateRequest,
  ImportBuildSummaryRequest,
  ImportFindingReviewRequest,
  ImportRunCreateRequest,
  IncludeKnowledgeInContextPackRequest,
  IncludeMemoryRuleInContextPackRequest,
  LinkEvidenceRequest,
  LinkInsightEntityRequest,
  MarkInsightReviewedRequest,
  MergeFeaturesRequest,
  ProjectDNARequest,
  RelationshipCreateRequest,
  RelationshipDeleteRequest,
  ReviewSuggestionRequest,
  SavePromptTemplateRequest,
  UpdateContextPackSectionsRequest,
  UpdateFeatureRequest,
  UpdateKnowledgeItemRequest,
  UpdateMemoryRuleRequest,
  UpdateProjectRequest,
} from "./types";
import type { ApiResponse, ID, RequestId, GeneratePromptResponse, ProjectInsight, ListByProjectArgs, MockPromptTemplateDto, CompareSnapshotsResponse } from "./types";
import type {
  ArchitectureModel,
  BuildHistoryItem,
  CheckItem,
  ContextPack,
  Feature,
  FeatureGroup,
  ImportRun,
  KnowledgeItem,
  MemoryRule,
  Prompt,
  Project,
  ProjectDNA,
  Relationship,
  RegressionMemory,
  Snapshot,
  WorkspaceState,
  EvidenceItem,
} from "@/shared/lib/model";

export interface ContractPath<Request, Response> {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  description: string;
  requestExample?: Request;
  responseExample?: Response;
}

export interface ApiContracts {
  projects: {
    listProjects: ContractPath<undefined, ApiResponse<Project[]>>;
    getProject: ContractPath<ListByProjectArgs, ApiResponse<Project>>;
    createProject: ContractPath<CreateProjectRequest, ApiResponse<Project>>;
    updateProject: ContractPath<{ projectId: ID } & UpdateProjectRequest, ApiResponse<Project>>;
    archiveProject: ContractPath<{ projectId: ID }, ApiResponse<{ ok: boolean }>>;
  };
  workspace: {
    getWorkspaceState: ContractPath<{ projectId: ID }, ApiResponse<WorkspaceState>>;
    updateActiveFocusArea: ContractPath<ActiveFocusAreaRequest, ApiResponse<WorkspaceState>>;
    updateActiveContextPack: ContractPath<ActiveContextPackRequest, ApiResponse<WorkspaceState>>;
  };
  projectDNA: {
    getProjectDNA: ContractPath<{ projectId: ID }, ApiResponse<ProjectDNA>>;
    updateProjectDNA: ContractPath<ProjectDNARequest, ApiResponse<ProjectDNA>>;
  };
  features: {
    listFeatureGroups: ContractPath<{ projectId: ID }, ApiResponse<FeatureGroup[]>>;
    listFeatures: ContractPath<{ projectId: ID }, ApiResponse<Feature[]>>;
    getFeature: ContractPath<{ projectId: ID; featureId: ID }, ApiResponse<Feature>>;
    createFeatureGroup: ContractPath<CreateFeatureGroupRequest, ApiResponse<FeatureGroup>>;
    createFeature: ContractPath<CreateFeatureRequest, ApiResponse<Feature>>;
    updateFeature: ContractPath<UpdateFeatureRequest, ApiResponse<Feature>>;
    splitFeature: ContractPath<{ projectId: ID; featureId: ID; splitToA: ID; splitToB: ID; splitNote: string }, ApiResponse<{ firstFeature: Feature; secondFeature: Feature }>>;
    mergeFeatures: ContractPath<MergeFeaturesRequest, ApiResponse<Feature>>;
    linkEvidence: ContractPath<LinkEvidenceRequest, ApiResponse<{ ok: boolean }>>;
    markForReview: ContractPath<{ projectId: ID; featureId: ID; reviewed: boolean }, ApiResponse<{ ok: boolean }>>;
  };
  architecture: {
    getArchitectureModel: ContractPath<{ projectId: ID }, ApiResponse<ArchitectureModel>>;
    updateArchitectureNotes: ContractPath<ArchitectureNotesUpdateRequest, ApiResponse<ArchitectureModel>>;
  };
  imports: {
    createImportRun: ContractPath<ImportRunCreateRequest, ApiResponse<ImportRun>>;
    getImportRun: ContractPath<{ projectId: ID; importRunId: ID }, ApiResponse<ImportRun>>;
    getAnalysisPipelineState: ContractPath<GetAnalysisPipelineStateRequest, ApiResponse<AnalysisState>>;
    reviewImportFinding: ContractPath<ImportFindingReviewRequest, ApiResponse<{ ok: boolean }>>;
  };
  checks: {
    listChecks: ContractPath<{ projectId: ID }, ApiResponse<CheckItem[]>>;
    getCheckRun: ContractPath<{ projectId: ID; checkId: ID }, ApiResponse<CheckItem>>;
    reviewSuggestion: ContractPath<ReviewSuggestionRequest, ApiResponse<{ ok: boolean }>>;
    convertSuggestionToBugTaskRuleDecision: ContractPath<ConvertSuggestionRequest, ApiResponse<{ ok: boolean }>>;
  };
  evidence: {
    listEvidence: ContractPath<{ projectId: ID }, ApiResponse<EvidenceItem[]>>;
    getEvidence: ContractPath<{ evidenceId: ID }, ApiResponse<EvidenceItem>>;
    linkEvidenceToEntity: ContractPath<LinkEvidenceRequest, ApiResponse<{ ok: boolean }>>;
  };
  knowledge: {
    listKnowledge: ContractPath<{ projectId: ID }, ApiResponse<KnowledgeItem[]>>;
    getKnowledgeItem: ContractPath<{ projectId: ID; knowledgeId: ID }, ApiResponse<KnowledgeItem>>;
    createKnowledgeItem: ContractPath<CreateKnowledgeItemRequest, ApiResponse<KnowledgeItem>>;
    updateKnowledgeItem: ContractPath<UpdateKnowledgeItemRequest, ApiResponse<KnowledgeItem>>;
    includeKnowledgeInContextPack: ContractPath<IncludeKnowledgeInContextPackRequest, ApiResponse<{ ok: boolean }>>;
  };
  memory: {
    listMemoryRules: ContractPath<{ projectId: ID }, ApiResponse<MemoryRule[]>>;
    getMemoryRule: ContractPath<{ projectId: ID; memoryRuleId: ID }, ApiResponse<MemoryRule>>;
    createMemoryRule: ContractPath<CreateMemoryRuleRequest, ApiResponse<MemoryRule>>;
    updateMemoryRule: ContractPath<UpdateMemoryRuleRequest, ApiResponse<MemoryRule>>;
    includeRuleInContextPack: ContractPath<IncludeMemoryRuleInContextPackRequest, ApiResponse<{ ok: boolean }>>;
  };
  contextPacks: {
    listContextPacks: ContractPath<{ projectId: ID }, ApiResponse<ContextPack[]>>;
    getContextPack: ContractPath<{ contextPackId: ID }, ApiResponse<ContextPack>>;
    createContextPackFromWorkspace: ContractPath<CreateContextPackFromWorkspaceRequest, ApiResponse<ContextPack>>;
    setActiveContextPack: ContractPath<ActiveContextPackRequest, ApiResponse<WorkspaceState>>;
    updateContextPackSections: ContractPath<UpdateContextPackSectionsRequest, ApiResponse<ContextPack>>;
    exportContextPack: ContractPath<{ projectId: ID; contextPackId: ID; format?: "json" | "md" }, ApiResponse<{ ok: boolean; data: string }>>;
  };
  prompts: {
    generatePromptFromContextPack: ContractPath<GeneratePromptRequest, ApiResponse<GeneratePromptResponse>>;
    savePromptTemplate: ContractPath<SavePromptTemplateRequest, ApiResponse<MockPromptTemplateDto>>;
    exportPrompt: ContractPath<ExportPromptRequest, ApiResponse<{ format: string; prompt: string }>>;
  };
  buildJournal: {
    listBuildRuns: ContractPath<{ projectId: ID }, ApiResponse<BuildHistoryItem[]>>;
    createBuildEntry: ContractPath<CreateBuildEntryRequest, ApiResponse<BuildHistoryItem>>;
    importBuildSummary: ContractPath<ImportBuildSummaryRequest, ApiResponse<BuildHistoryItem>>;
    extractLessonsMockBoundary: ContractPath<{ projectId: ID }, ApiResponse<{ lessons: string[] }>>;
  };
  regressions: {
    listRegressions: ContractPath<{ projectId: ID }, ApiResponse<RegressionMemory[]>>;
    createRegressionMemory: ContractPath<CreateRegressionMemoryRequest, ApiResponse<RegressionMemory>>;
    convertRegressionToDoNotBreakRule: ContractPath<{ projectId: ID; regressionId: ID }, ApiResponse<{ ok: boolean }>>;
  };
  snapshots: {
    listSnapshots: ContractPath<{ projectId: ID }, ApiResponse<Snapshot[]>>;
    getSnapshot: ContractPath<{ projectId: ID; snapshotId: ID }, ApiResponse<Snapshot>>;
    createSnapshot: ContractPath<CreateSnapshotRequest, ApiResponse<Snapshot>>;
    compareSnapshots: ContractPath<CompareSnapshotsRequest, ApiResponse<CompareSnapshotsResponse>>;
  };
  insights: {
    listInsights: ContractPath<{ projectId: ID }, ApiResponse<ProjectInsight[]>>;
    getInsight: ContractPath<{ projectId: ID; insightId: ID }, ApiResponse<ProjectInsight>>;
    markInsightReviewed: ContractPath<MarkInsightReviewedRequest, ApiResponse<{ ok: boolean }>>;
    linkInsightToEntity: ContractPath<LinkInsightEntityRequest, ApiResponse<{ ok: boolean }>>;
  };
  relationships: {
    listRelationships: ContractPath<{ projectId: ID }, ApiResponse<Relationship[]>>;
    getRelationship: ContractPath<{ projectId: ID; relationshipId: ID }, ApiResponse<Relationship>>;
    createRelationship: ContractPath<RelationshipCreateRequest, ApiResponse<Relationship>>;
    deleteRelationship: ContractPath<RelationshipDeleteRequest, ApiResponse<{ ok: boolean }>>;
  };
  promptsTemplates: {
    listPromptTemplates: ContractPath<{ projectId: ID }, ApiResponse<MockPromptTemplateDto[]>>;
    createPromptTemplate: ContractPath<SavePromptTemplateRequest, ApiResponse<MockPromptTemplateDto>>;
  };
  requestIdMeta: {
    list: ContractPath<undefined, ApiResponse<RequestId>>;
  };
}

const contract = <Request, Response>(method: ContractPath<Request, Response>["method"], path: string, description: string) => ({
  method,
  path,
  description,
});

export const PROJECT_BRAIN_CONTRACT: ApiContracts = {
  projects: {
    listProjects: contract<undefined, ApiResponse<Project[]>>("GET", "/projects", "List projects."),
    getProject: contract("GET", "/projects/:projectId", "Get one project."),
    createProject: contract("POST", "/projects", "Create project."),
    updateProject: contract("PATCH", "/projects/:projectId", "Update project."),
    archiveProject: contract("POST", "/projects/:projectId/archive", "Archive project."),
  },
  workspace: {
    getWorkspaceState: contract("GET", "/projects/:projectId/workspace", "Get workspace state."),
    updateActiveFocusArea: contract("PATCH", "/projects/:projectId/workspace/focus-area", "Set active focus area."),
    updateActiveContextPack: contract("PATCH", "/projects/:projectId/workspace/active-context-pack", "Set active context pack."),
  },
  projectDNA: {
    getProjectDNA: contract("GET", "/projects/:projectId/dna", "Get project DNA."),
    updateProjectDNA: contract("PUT", "/projects/:projectId/dna", "Update project DNA."),
  },
  features: {
    listFeatureGroups: contract("GET", "/projects/:projectId/feature-groups", "List feature groups."),
    listFeatures: contract("GET", "/projects/:projectId/features", "List features."),
    getFeature: contract("GET", "/projects/:projectId/features/:featureId", "Get feature detail."),
    createFeatureGroup: contract("POST", "/projects/:projectId/feature-groups", "Create feature group."),
    createFeature: contract("POST", "/projects/:projectId/feature-groups/:featureGroupId/features", "Create feature."),
    updateFeature: contract("PATCH", "/projects/:projectId/features/:featureId", "Update feature."),
    splitFeature: contract("POST", "/projects/:projectId/features/:featureId/split", "Split a feature."),
    mergeFeatures: contract("POST", "/projects/:projectId/features/merge", "Merge multiple features."),
    linkEvidence: contract("POST", "/projects/:projectId/features/:featureId/evidence/:evidenceId", "Link feature evidence."),
    markForReview: contract("PATCH", "/projects/:projectId/features/:featureId/review", "Mark feature for review."),
  },
  architecture: {
    getArchitectureModel: contract("GET", "/projects/:projectId/architecture", "Get architecture model."),
    updateArchitectureNotes: contract("PATCH", "/projects/:projectId/architecture/notes", "Update architecture notes."),
  },
  imports: {
    createImportRun: contract("POST", "/projects/:projectId/import-runs", "Create import run."),
    getImportRun: contract("GET", "/projects/:projectId/import-runs/:importRunId", "Get one import run."),
    getAnalysisPipelineState: contract("GET", "/projects/:projectId/import-analysis/state", "Get import analysis pipeline state."),
    reviewImportFinding: contract("PATCH", "/projects/:projectId/import-runs/:importRunId/findings/:findingId", "Review import finding."),
  },
  checks: {
    listChecks: contract("GET", "/projects/:projectId/checks", "List checks."),
    getCheckRun: contract("GET", "/projects/:projectId/checks/:checkId", "Get one check."),
    reviewSuggestion: contract("PATCH", "/projects/:projectId/checks/:sourceId/review", "Review suggestion."),
    convertSuggestionToBugTaskRuleDecision: contract(
      "POST",
      "/projects/:projectId/checks/:sourceId/convert",
      "Convert suggestion.",
    ),
  },
  evidence: {
    listEvidence: contract("GET", "/projects/:projectId/evidence", "List evidence."),
    getEvidence: contract("GET", "/evidence/:evidenceId", "Get evidence."),
    linkEvidenceToEntity: contract("POST", "/evidence/:evidenceId/link", "Link evidence to entity."),
  },
  knowledge: {
    listKnowledge: contract("GET", "/projects/:projectId/knowledge", "List knowledge."),
    getKnowledgeItem: contract("GET", "/projects/:projectId/knowledge/:knowledgeId", "Get one knowledge item."),
    createKnowledgeItem: contract("POST", "/projects/:projectId/knowledge", "Create knowledge item."),
    updateKnowledgeItem: contract("PATCH", "/projects/:projectId/knowledge/:knowledgeId", "Update knowledge item."),
    includeKnowledgeInContextPack: contract(
      "POST",
      "/projects/:projectId/knowledge/:knowledgeId/include-in-context-pack",
      "Include knowledge in context pack.",
    ),
  },
  memory: {
    listMemoryRules: contract("GET", "/projects/:projectId/memory-rules", "List memory rules."),
    getMemoryRule: contract("GET", "/projects/:projectId/memory-rules/:memoryRuleId", "Get one memory rule."),
    createMemoryRule: contract("POST", "/projects/:projectId/memory-rules", "Create memory rule."),
    updateMemoryRule: contract("PATCH", "/projects/:projectId/memory-rules/:memoryRuleId", "Update memory rule."),
    includeRuleInContextPack: contract(
      "POST",
      "/projects/:projectId/memory-rules/:memoryRuleId/include-in-context-pack",
      "Include memory rule in context pack.",
    ),
  },
  contextPacks: {
    listContextPacks: contract("GET", "/projects/:projectId/context-packs", "List context packs."),
    getContextPack: contract("GET", "/context-packs/:contextPackId", "Get context pack."),
    createContextPackFromWorkspace: contract("POST", "/projects/:projectId/context-packs", "Create context pack from workspace."),
    setActiveContextPack: contract("PATCH", "/projects/:projectId/workspace/active-context-pack", "Set active context pack."),
    updateContextPackSections: contract("PATCH", "/context-packs/:contextPackId/sections", "Update context-pack sections."),
    exportContextPack: contract("GET", "/context-packs/:contextPackId/export", "Export context pack."),
  },
  prompts: {
    generatePromptFromContextPack: contract("POST", "/projects/:projectId/prompts/generate", "Generate prompt from context pack."),
    savePromptTemplate: contract("POST", "/prompts/templates", "Save prompt template."),
    exportPrompt: contract("GET", "/prompts/:promptId/export", "Export prompt."),
  },
  buildJournal: {
    listBuildRuns: contract("GET", "/projects/:projectId/builds", "List build entries."),
    createBuildEntry: contract("POST", "/projects/:projectId/builds", "Create build entry."),
    importBuildSummary: contract("POST", "/projects/:projectId/builds/import", "Import build summary."),
    extractLessonsMockBoundary: contract("GET", "/projects/:projectId/builds/lessons-mock", "Extract lessons from mock boundary."),
  },
  regressions: {
    listRegressions: contract("GET", "/projects/:projectId/regressions", "List regressions."),
    createRegressionMemory: contract("POST", "/projects/:projectId/regressions", "Create regression memory."),
    convertRegressionToDoNotBreakRule: contract("POST", "/projects/:projectId/regressions/:regressionId/convert", "Convert regression to do-not-break rule."),
  },
  snapshots: {
    listSnapshots: contract("GET", "/projects/:projectId/snapshots", "List snapshots."),
    getSnapshot: contract("GET", "/projects/:projectId/snapshots/:snapshotId", "Get snapshot."),
    createSnapshot: contract("POST", "/projects/:projectId/snapshots", "Create snapshot."),
    compareSnapshots: contract("POST", "/projects/:projectId/snapshots/compare", "Compare snapshots."),
  },
  insights: {
    listInsights: contract("GET", "/projects/:projectId/insights", "List insights."),
    getInsight: contract("GET", "/projects/:projectId/insights/:insightId", "Get one insight."),
    markInsightReviewed: contract("PATCH", "/projects/:projectId/insights/:insightId/review", "Review an insight."),
    linkInsightToEntity: contract("POST", "/projects/:projectId/insights/:insightId/link", "Link insight to entity."),
  },
  relationships: {
    listRelationships: contract("GET", "/projects/:projectId/relationships", "List relationships."),
    getRelationship: contract("GET", "/projects/:projectId/relationships/:relationshipId", "Get one relationship."),
    createRelationship: contract("POST", "/projects/:projectId/relationships", "Create relationship."),
    deleteRelationship: contract("DELETE", "/projects/:projectId/relationships/:relationshipId", "Delete relationship."),
  },
  promptsTemplates: {
    listPromptTemplates: contract("GET", "/projects/:projectId/prompts/templates", "List prompt templates."),
    createPromptTemplate: contract("POST", "/prompts/templates", "Create prompt template."),
  },
  requestIdMeta: {
    list: contract("GET", "/meta/request-id", "Get generated request id for client tests."),
  },
};
