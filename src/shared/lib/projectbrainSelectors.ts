import type { ID } from "@/shared/api/types";
import type { ProjectInsight } from "@/shared/api/types";
import type {
  ArchitectureModel,
  BuildHistoryItem,
  CheckItem,
  ContextPack,
  EvidenceItem,
  Feature,
  KnowledgeItem,
  Project,
  RegressionMemory,
  Relationship,
  Snapshot,
  WorkspaceState,
  ImportRun,
  PromptTemplate,
  DocumentationItem,
  ReviewQueueItem,
  OperatingLogEntry,
  Initiative,
  CurrentStateReport,
} from "@/shared/lib/model";
import { projectBrainClient, projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { mockCurrentStateReports, mockDocumentationItems, mockOperatingLog, mockReviewQueueItems, mockData } from "@/shared/lib/mock-data";

type ResponseData<T> = T | undefined | null;
type UnknownToFallback<T> = T extends ResponseData<infer U> ? U : T;

type HeaderNotification = {
  id: ID;
  title: string;
  description: string;
  time: string;
  icon: "info" | "check" | "alert";
  color: string;
};

type TimelineActivity = {
  id: ID;
  type: string;
  title: string;
  description: string;
  time: string;
};

const safeUnwrap = <T,>(value: () => T, fallback: ResponseData<T> = undefined): UnknownToFallback<T> => {
  if (projectBrainClientMode === "real") return fallback as UnknownToFallback<T>;
  try {
    return value() as UnknownToFallback<T>;
  } catch {
    return fallback as UnknownToFallback<T>;
  }
};

export const getProjects = (): Project[] =>
  safeUnwrap(() => projectBrainClient.projects.listProjects().data, []);

export const getProjectById = (projectId: ID): Project | undefined =>
  safeUnwrap(
    () => projectBrainClient.projects.getProject(projectId).data,
    undefined,
  );

export const getWorkspaceState = (projectId: ID): WorkspaceState | undefined =>
  safeUnwrap(() => projectBrainClient.workspace.getWorkspaceState(projectId).data, undefined);

export const getActiveContextPack = (projectId: ID): ContextPack | undefined => {
  const project = getProjectById(projectId);
  if (!project) return undefined;

  const workspace = getWorkspaceState(projectId);
  const contextPackId = workspace?.activeContextPackId || project.activeContextPackId;
  if (!contextPackId) return undefined;

  return getContextPacksForProject(projectId).find((pack) => pack.id === contextPackId);
};

export const getArchitectureModelsForProject = (projectId: ID): ArchitectureModel | undefined =>
  safeUnwrap(() => projectBrainClient.architecture.getArchitectureModel(projectId).data, undefined);

export const getContextPacksForProject = (projectId: ID): ContextPack[] =>
  safeUnwrap(() => projectBrainClient.contextPacks.listContextPacks(projectId).data, []);

export const getFeaturesForProject = (projectId: ID): Feature[] =>
  safeUnwrap(() => projectBrainClient.features.listFeatures(projectId).data, []);

export const getFeatureGroupsForProject = (projectId: ID) =>
  safeUnwrap(() => projectBrainClient.features.listFeatureGroups(projectId).data, []);

export const getFeatureDetail = (projectId: ID, featureId: ID): Feature | undefined => {
  const feature = safeUnwrap(() => projectBrainClient.features.getFeature(projectId, featureId).data, undefined);
  if (feature) return feature;

  return getFeaturesForProject(projectId).find((entry) => entry.id === featureId);
};

export const getEvidenceForProject = (projectId: ID): EvidenceItem[] =>
  safeUnwrap(() => projectBrainClient.evidence.listEvidence(projectId).data, []);

export const getEvidenceForFeature = (projectId: ID, featureId: ID): EvidenceItem[] =>
  getEvidenceForProject(projectId).filter((entry) => entry.linkedEntity.id === featureId);

export const getChecksForProject = (projectId: ID): CheckItem[] =>
  safeUnwrap(() => projectBrainClient.checks.listChecks(projectId).data, []);

export const getKnowledgeForProject = (projectId: ID): KnowledgeItem[] =>
  safeUnwrap(() => projectBrainClient.knowledge.listKnowledge(projectId).data, []);

export const getMemoryRulesForProject = (projectId: ID) =>
  safeUnwrap(() => projectBrainClient.memory.listMemoryRules(projectId).data, []);

export const getRelationshipsForProject = (projectId: ID): Relationship[] =>
  safeUnwrap(() => projectBrainClient.relationships.listRelationships(projectId).data, []);

export const getRelationshipsForEntity = (projectId: ID, entityId: ID): Relationship[] =>
  getRelationshipsForProject(projectId).filter((relationship) => relationship.from === entityId || relationship.to === entityId);

export const getInsightsForProject = (projectId: ID): ProjectInsight[] =>
  safeUnwrap(() => projectBrainClient.insights.listInsights(projectId).data, []);

export const getSnapshotsForProject = (projectId: ID): Snapshot[] =>
  safeUnwrap(() => projectBrainClient.snapshots.listSnapshots(projectId).data, []);

export const getBuildsForProject = (projectId: ID): BuildHistoryItem[] =>
  safeUnwrap(() => projectBrainClient.buildJournal.listBuildRuns(projectId).data, []);

export const getRegressionsForProject = (projectId: ID): RegressionMemory[] =>
  safeUnwrap(() => projectBrainClient.regressions.listRegressions(projectId).data, []);

export const getPromptsForProject = (projectId: ID): PromptTemplate[] => {
  const project = getProjectById(projectId);
  return project?.promptTemplates ?? [];
};

export const getImportRunsForProject = (projectId: ID): ImportRun[] =>
  safeUnwrap(() =>
    projectBrainClient.imports.listImportRuns
      ? projectBrainClient.imports.listImportRuns(projectId).data
      : [],
  []);


export const getDocumentationItemsForProject = (projectId: ID): DocumentationItem[] =>
  safeUnwrap(() => mockDocumentationItems.filter((item) => item.projectId === projectId), []);

export const getReviewQueueItemsForProject = (projectId: ID): ReviewQueueItem[] =>
  safeUnwrap(() => mockReviewQueueItems.filter((item) => item.projectId === projectId), []);

export const getOperatingLogForProject = (projectId: ID): OperatingLogEntry[] =>
  safeUnwrap(() => mockOperatingLog.filter((item) => item.projectId === projectId), []);

export const getInitiativesForProject = (projectId: ID): Initiative[] =>
  safeUnwrap(() => {
    const project = getProjectById(projectId);
    const projectInitiatives = project?.initiatives ?? [];
    const projectInitiativeIds = new Set(projectInitiatives.map((item) => item.id));
    const fixtureInitiatives = mockData.initiatives.filter((item) => item.projectId === projectId && !projectInitiativeIds.has(item.id));
    return [...projectInitiatives, ...fixtureInitiatives];
  }, []);

export const getLatestCurrentStateReportForProject = (projectId: ID): CurrentStateReport | undefined =>
  safeUnwrap(
    () => mockCurrentStateReports.find((item) => item.projectId === projectId),
    undefined,
  );


export const getHeaderNotifications = (): HeaderNotification[] =>
  safeUnwrap(() => projectBrainClient.ui.listHeaderNotifications().data, []);

export const getTimelineActivities = (): TimelineActivity[] =>
  safeUnwrap(() => projectBrainClient.ui.listTimelineActivities().data, []);
