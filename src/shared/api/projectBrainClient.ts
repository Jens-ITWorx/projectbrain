import { mockClient } from "./mockClient";
import { realClient } from "./realClient";
import type {
  ArchitectureModel,
  BuildHistoryItem,
  CheckItem,
  ContextPack,
  EvidenceItem,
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
} from "@/shared/lib/model";
import type { MockPromptTemplateDto } from "./types";

export type ProjectBrainClientMode = "mock" | "real";

export const projectBrainClientMode: ProjectBrainClientMode =
  import.meta.env.VITE_PROJECTBRAIN_CLIENT_MODE === "real" ? "real" : "mock";

// This client is intentionally synchronous and is used by legacy selectors and
// ProjectContext-derived UI state. Real HTTP calls are async and must go through
// realClient/useProjectData hooks instead. Letting sync selectors call realClient
// returns Promises where arrays are expected and can white-screen the app.
const useRealClient = false;

const selectClientMethod = <TMock extends (...args: never[]) => unknown>(
  mockMethod: TMock,
  realMethod?: (...args: Parameters<TMock>) => unknown,
): TMock =>
  ((...args: Parameters<TMock>) => {
    if (useRealClient && realMethod) {
      return realMethod(...args);
    }

    return mockMethod(...args);
  }) as TMock;

/**
 * Project brain API client abstraction for synchronous legacy selectors.
 * It always delegates to the in-memory mock client. Real/database mode is handled
 * by realClient and async hooks so render paths never receive unresolved Promises.
 */
export const projectBrainClient = {
  projects: {
    listProjects: selectClientMethod(
      () => mockClient.projects.listProjects(),
      () => realClient.projects.listProjects(),
    ),
    getProject: selectClientMethod(
      (projectId: string) => mockClient.projects.getProject({ projectId }),
      (projectId: string) => realClient.projects.getProject(projectId),
    ),
    createProject: (payload: Parameters<typeof mockClient.projects.createProject>[0]) =>
      mockClient.projects.createProject(payload),
    updateProject: (projectId: string, payload: Omit<Parameters<typeof mockClient.projects.updateProject>[0], "projectId">) =>
      mockClient.projects.updateProject({ ...payload, projectId }),
    archiveProject: (projectId: string) => mockClient.projects.archiveProject({ projectId }),
  },
  workspace: {
    getWorkspaceState: selectClientMethod(
      (projectId: string) => mockClient.workspace.getWorkspaceState({ projectId }),
      (projectId: string) => realClient.workspace.getWorkspaceState(projectId),
    ),
    updateActiveFocusArea: (payload: Parameters<typeof mockClient.workspace.updateActiveFocusArea>[0]) =>
      mockClient.workspace.updateActiveFocusArea(payload),
    updateActiveContextPack: (payload: Parameters<typeof mockClient.workspace.updateActiveContextPack>[0]) =>
      mockClient.workspace.updateActiveContextPack(payload),
  },
  projectDNA: {
    getProjectDNA: selectClientMethod(
      (projectId: string) => mockClient.projectDNA.getProjectDNA({ projectId }),
      (projectId: string) => realClient.projectDNA.getProjectDNA(projectId),
    ),
    updateProjectDNA: (payload: Parameters<typeof mockClient.projectDNA.updateProjectDNA>[0]) =>
      mockClient.projectDNA.updateProjectDNA(payload),
  },
  features: {
    listFeatureGroups: selectClientMethod(
      (projectId: string) => mockClient.features.listFeatureGroups({ projectId }),
      (projectId: string) => realClient.features.listFeatureGroups(projectId),
    ),
    listFeatures: selectClientMethod(
      (projectId: string) => mockClient.features.listFeatures({ projectId }),
      (projectId: string) => realClient.features.listFeatures(projectId),
    ),
    getFeature: selectClientMethod(
      (projectId: string, featureId: string) =>
        mockClient.features.getFeature({ projectId, featureId }),
      (projectId: string, featureId: string) =>
        realClient.features.getFeature(projectId, featureId),
    ),
    createFeatureGroup: (payload: Parameters<typeof mockClient.features.createFeatureGroup>[0]) =>
      mockClient.features.createFeatureGroup(payload),
    createFeature: (payload: Parameters<typeof mockClient.features.createFeature>[0]) =>
      mockClient.features.createFeature(payload),
    updateFeature: (payload: Parameters<typeof mockClient.features.updateFeature>[0]) =>
      mockClient.features.updateFeature(payload),
    splitFeature: (
      projectId: string,
      featureId: string,
      splitToA: string,
      splitToB: string,
      splitNote: string,
    ) => mockClient.features.splitFeature({ projectId, featureId, splitToA, splitToB, splitNote }),
    mergeFeatures: (payload: Parameters<typeof mockClient.features.mergeFeatures>[0]) =>
      mockClient.features.mergeFeatures(payload),
    linkEvidence: (payload: Parameters<typeof mockClient.features.linkEvidence>[0]) =>
      mockClient.features.linkEvidence(payload),
    markForReview: (payload: Parameters<typeof mockClient.features.markForReview>[0]) =>
      mockClient.features.markForReview(payload),
  },
  architecture: {
    getArchitectureModel: (projectId: string) => mockClient.architecture.getArchitectureModel({ projectId }),
    updateArchitectureNotes: (payload: Parameters<typeof mockClient.architecture.updateArchitectureNotes>[0]) =>
      mockClient.architecture.updateArchitectureNotes(payload),
  },
  imports: {
    listImportRuns: (projectId: string) => mockClient.imports.listImportRuns({ projectId }),
    createImportRun: (payload: Parameters<typeof mockClient.imports.createImportRun>[0]) =>
      mockClient.imports.createImportRun(payload),
    getImportRun: (projectId: string, importRunId: string) =>
      mockClient.imports.getImportRun({ projectId, importRunId }),
    getAnalysisPipelineState: (payload: Parameters<typeof mockClient.imports.getAnalysisPipelineState>[0]) =>
      mockClient.imports.getAnalysisPipelineState(payload),
    reviewImportFinding: (payload: Parameters<typeof mockClient.imports.reviewImportFinding>[0]) =>
      mockClient.imports.reviewImportFinding(payload),
  },
  checks: {
    listChecks: (projectId: string) => mockClient.checks.listChecks({ projectId }),
    getCheckRun: (projectId: string, checkId: string) => mockClient.checks.getCheckRun({ projectId, checkId }),
    reviewSuggestion: (payload: Parameters<typeof mockClient.checks.reviewSuggestion>[0]) =>
      mockClient.checks.reviewSuggestion(payload),
    convertSuggestionToBugTaskRuleDecision: (payload: Parameters<typeof mockClient.checks.convertSuggestionToBugTaskRuleDecision>[0]) =>
      mockClient.checks.convertSuggestionToBugTaskRuleDecision(payload),
  },
  evidence: {
    listEvidence: selectClientMethod(
      (projectId: string) => mockClient.evidence.listEvidence({ projectId }),
      (projectId: string) => realClient.evidence.listEvidence(projectId),
    ),
    getEvidence: (evidenceId: string) => mockClient.evidence.getEvidence({ evidenceId }),
    linkEvidenceToEntity: (payload: Parameters<typeof mockClient.evidence.linkEvidenceToEntity>[0]) =>
      mockClient.evidence.linkEvidenceToEntity(payload),
  },
  knowledge: {
    listKnowledge: (projectId: string) => mockClient.knowledge.listKnowledge({ projectId }),
    createKnowledgeItem: (payload: Parameters<typeof mockClient.knowledge.createKnowledgeItem>[0]) =>
      mockClient.knowledge.createKnowledgeItem(payload),
    updateKnowledgeItem: (payload: Parameters<typeof mockClient.knowledge.updateKnowledgeItem>[0]) =>
      mockClient.knowledge.updateKnowledgeItem(payload),
    includeKnowledgeInContextPack: (payload: Parameters<typeof mockClient.knowledge.includeKnowledgeInContextPack>[0]) =>
      mockClient.knowledge.includeKnowledgeInContextPack(payload),
  },
  memory: {
    listMemoryRules: (projectId: string) => mockClient.memory.listMemoryRules({ projectId }),
    createMemoryRule: (payload: Parameters<typeof mockClient.memory.createMemoryRule>[0]) =>
      mockClient.memory.createMemoryRule(payload),
    updateMemoryRule: (payload: Parameters<typeof mockClient.memory.updateMemoryRule>[0]) =>
      mockClient.memory.updateMemoryRule(payload),
    includeRuleInContextPack: (payload: Parameters<typeof mockClient.memory.includeRuleInContextPack>[0]) =>
      mockClient.memory.includeRuleInContextPack(payload),
  },
  contextPacks: {
    listContextPacks: selectClientMethod(
      (projectId: string) => mockClient.contextPacks.listContextPacks({ projectId }),
      (projectId: string) => realClient.contextPacks.listContextPacks(projectId),
    ),
    getContextPack: (contextPackId: string) => mockClient.contextPacks.getContextPack({ contextPackId }),
    createContextPackFromWorkspace: selectClientMethod(
      (payload: Parameters<typeof mockClient.contextPacks.createContextPackFromWorkspace>[0]) =>
        mockClient.contextPacks.createContextPackFromWorkspace(payload),
      (payload: Parameters<typeof mockClient.contextPacks.createContextPackFromWorkspace>[0]) =>
        realClient.contextPacks.createContextPackFromWorkspace(payload),
    ),
    setActiveContextPack: (payload: Parameters<typeof mockClient.contextPacks.setActiveContextPack>[0]) =>
      mockClient.contextPacks.setActiveContextPack(payload),
    updateContextPackSections: (payload: Parameters<typeof mockClient.contextPacks.updateContextPackSections>[0]) =>
      mockClient.contextPacks.updateContextPackSections(payload),
    exportContextPack: (projectId: string, contextPackId: string) =>
      mockClient.contextPacks.exportContextPack({ projectId, contextPackId }),
  },
  prompts: {
    generatePromptFromContextPack: selectClientMethod(
      (payload: Parameters<typeof mockClient.prompts.generatePromptFromContextPack>[0]) =>
        mockClient.prompts.generatePromptFromContextPack(payload),
      (payload: Parameters<typeof mockClient.prompts.generatePromptFromContextPack>[0]) =>
        realClient.prompts.generatePromptFromContextPack(payload),
    ),
    savePromptTemplate: (payload: Parameters<typeof mockClient.prompts.savePromptTemplate>[0]) =>
      mockClient.prompts.savePromptTemplate(payload),
    exportPrompt: (payload: Parameters<typeof mockClient.prompts.exportPrompt>[0]) =>
      mockClient.prompts.exportPrompt(payload),
  },
  buildJournal: {
    listBuildRuns: (projectId: string) => mockClient.buildJournal.listBuildRuns({ projectId }),
    createBuildEntry: (payload: Parameters<typeof mockClient.buildJournal.createBuildEntry>[0]) =>
      mockClient.buildJournal.createBuildEntry(payload),
    importBuildSummary: (payload: Parameters<typeof mockClient.buildJournal.importBuildSummary>[0]) =>
      mockClient.buildJournal.importBuildSummary(payload),
    extractLessonsMockBoundary: (projectId: string) =>
      mockClient.buildJournal.extractLessonsMockBoundary({ projectId }),
  },
  regressions: {
    listRegressions: (projectId: string) => mockClient.regressions.listRegressions({ projectId }),
    createRegressionMemory: (payload: Parameters<typeof mockClient.regressions.createRegressionMemory>[0]) =>
      mockClient.regressions.createRegressionMemory(payload),
    convertRegressionToDoNotBreakRule: (payload: Parameters<typeof mockClient.regressions.convertRegressionToDoNotBreakRule>[0]) =>
      mockClient.regressions.convertRegressionToDoNotBreakRule(payload),
  },
  snapshots: {
    listSnapshots: (projectId: string) => mockClient.snapshots.listSnapshots({ projectId }),
    getSnapshot: (projectId: string, snapshotId: string) =>
      mockClient.snapshots.getSnapshot({ projectId, snapshotId }),
    createSnapshot: (payload: Parameters<typeof mockClient.snapshots.createSnapshot>[0]) =>
      mockClient.snapshots.createSnapshot(payload),
    compareSnapshots: (payload: Parameters<typeof mockClient.snapshots.compareSnapshots>[0]) =>
      mockClient.snapshots.compareSnapshots(payload),
  },
  insights: {
    listInsights: (projectId: string) => mockClient.insights.listInsights({ projectId }),
    markInsightReviewed: (payload: Parameters<typeof mockClient.insights.markInsightReviewed>[0]) =>
      mockClient.insights.markInsightReviewed(payload),
    linkInsightToEntity: (payload: Parameters<typeof mockClient.insights.linkInsightToEntity>[0]) =>
      mockClient.insights.linkInsightToEntity(payload),
  },
  relationships: {
    listRelationships: (projectId: string) => mockClient.relationships.listRelationships({ projectId }),
    createRelationship: (payload: Parameters<typeof mockClient.relationships.createRelationship>[0]) =>
      mockClient.relationships.createRelationship(payload),
    deleteRelationship: (payload: Parameters<typeof mockClient.relationships.deleteRelationship>[0]) =>
      mockClient.relationships.deleteRelationship(payload),
  },
  promptsTemplates: {
    listPromptTemplates: (projectId: string) => mockClient.promptsTemplates.listPromptTemplates({ projectId }),
    createPromptTemplate: (payload: Parameters<typeof mockClient.promptsTemplates.createPromptTemplate>[0]) =>
      mockClient.promptsTemplates.createPromptTemplate(payload),
  },
  ui: {
    listTimelineActivities: () => mockClient.ui.listTimelineActivities(),
    listHeaderNotifications: () => mockClient.ui.listHeaderNotifications(),
  },
  debug: {
    workspaceStates: () => mockClient.debug.workspaceStates(),
    requestIdMeta: () => mockClient.requestIdMeta.list(),
  },
};

export type ProjectBrainClient = typeof projectBrainClient;

// Low-risk compatibility view for modules that still use the old client naming.
export { mockClient as mockProjectBrainStore };

export type MockClientProjectSummary = {
  id: string;
  name: string;
  status: "active" | "archived" | "paused";
  activeContextPackId?: string;
};
