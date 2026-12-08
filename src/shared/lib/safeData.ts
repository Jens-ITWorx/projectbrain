import type { Feature, FeatureGroup, GuidedWorkSessionEvidence, Project, WorkspaceState } from "@/shared/lib/model";

export const asArray = <T>(value: readonly T[] | null | undefined): T[] => (Array.isArray(value) ? [...value] : []);

export const asNumber = (value: unknown, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

export const asString = (value: unknown, fallback = "") => (typeof value === "string" ? value : fallback);

export const clampPercent = (value: unknown) => Math.max(0, Math.min(100, asNumber(value, 0)));

export const normalizeFeatureRuntime = (feature: Feature): Feature => ({
  ...feature,
  confidence: clampPercent(feature.confidence),
  health: clampPercent(feature.health),
  bugs: asArray(feature.bugs),
  tasks: asArray(feature.tasks),
  decisions: asArray(feature.decisions),
  codeEvidence: asArray(feature.codeEvidence),
  aiSuggestions: asArray(feature.aiSuggestions),
  trust: feature.trust ?? {
    source: "runtime-normalized",
    confidence: 0,
    evidence: [],
    lastChecked: new Date(0).toISOString(),
    approvalState: "pending",
  },
});

export const normalizeFeatureGroupRuntime = (group: FeatureGroup): FeatureGroup => ({
  ...group,
  features: asArray(group.features).map(normalizeFeatureRuntime),
});

export const normalizeWorkspaceStateRuntime = (workspaceState: WorkspaceState | undefined): WorkspaceState | undefined => {
  if (!workspaceState) return undefined;
  return {
    ...workspaceState,
    focusAreas: asArray(workspaceState.focusAreas).map((area) => ({
      ...area,
      entities: asArray(area.entities),
    })),
    notes: asArray(workspaceState.notes),
    openTasksCount: asNumber(workspaceState.openTasksCount),
    openBugCount: asNumber(workspaceState.openBugCount),
  };
};

export const normalizeGuidedWorkSessionRuntime = (session: GuidedWorkSessionEvidence): GuidedWorkSessionEvidence => ({
  ...session,
  checklist: asArray(session.checklist),
  completedChecklistIds: asArray(session.completedChecklistIds),
  validationCommands: asArray(session.validationCommands),
  linkedEntityIds: asArray(session.linkedEntityIds),
  routedEntityIds: asArray(session.routedEntityIds),
});

export const normalizeProjectRuntime = (project: Project): Project => ({
  ...project,
  name: asString(project.name, "Untitled project"),
  description: asString(project.description, ""),
  health: clampPercent(project.health),
  resourceCounts: project.resourceCounts
    ? {
        repositories: asNumber(project.resourceCounts.repositories),
        readyRepositories: asNumber(project.resourceCounts.readyRepositories),
        sources: asNumber(project.resourceCounts.sources),
        documentation: asNumber(project.resourceCounts.documentation),
        pendingReviews: asNumber(project.resourceCounts.pendingReviews),
        ...(project.resourceCounts.attentionItems === undefined ? {} : { attentionItems: asNumber(project.resourceCounts.attentionItems) }),
        ...(project.resourceCounts.activeFindings === undefined ? {} : { activeFindings: asNumber(project.resourceCounts.activeFindings) }),
        ...(project.resourceCounts.criticalFindings === undefined ? {} : { criticalFindings: asNumber(project.resourceCounts.criticalFindings) }),
        ...(project.resourceCounts.warningFindings === undefined ? {} : { warningFindings: asNumber(project.resourceCounts.warningFindings) }),
        ...(project.resourceCounts.regressedFindings === undefined ? {} : { regressedFindings: asNumber(project.resourceCounts.regressedFindings) }),
        contextPacks: asNumber(project.resourceCounts.contextPacks),
        features: asNumber(project.resourceCounts.features),
        deliveryPlans: asNumber(project.resourceCounts.deliveryPlans),
        knowledge: asNumber(project.resourceCounts.knowledge),
        enabledSkills: asNumber(project.resourceCounts.enabledSkills),
      }
    : undefined,
  featureGroups: asArray(project.featureGroups).map(normalizeFeatureGroupRuntime),
  memoryRules: asArray(project.memoryRules),
  promptTemplates: asArray(project.promptTemplates),
  constraints: asArray(project.constraints),
  principles: asArray(project.principles),
  initiatives: asArray(project.initiatives),
  starterContextPacks: asArray(project.starterContextPacks),
  starterDocumentationItems: asArray(project.starterDocumentationItems),
  starterReviewItems: asArray(project.starterReviewItems),
  starterOperatingLog: asArray(project.starterOperatingLog),
  brainstorms: asArray(project.brainstorms),
  sourceLibrary: asArray(project.sourceLibrary),
  mediaAssets: asArray(project.mediaAssets),
  repoBlueprints: asArray(project.repoBlueprints),
  repoExpansionBriefs: asArray(project.repoExpansionBriefs),
  repoDeliveryPackages: asArray(project.repoDeliveryPackages),
  repoWorkPlans: asArray(project.repoWorkPlans),
  repoStateSnapshots: asArray(project.repoStateSnapshots),
  repositoryIntakes: asArray(project.repositoryIntakes),
  codexHandoffs: asArray(project.codexHandoffs),
  handoffReviews: asArray(project.handoffReviews),
  codexExecutionFeedback: asArray(project.codexExecutionFeedback),
  codexSessionPacks: asArray(project.codexSessionPacks),
  browserBridgeSessions: asArray(project.browserBridgeSessions),
  guidedWorkSessions: asArray(project.guidedWorkSessions).map(normalizeGuidedWorkSessionRuntime),
  reviewDecisionReceipts: asArray(project.reviewDecisionReceipts).map((receipt) => ({
    ...receipt,
    affectedAreas: asArray(receipt.affectedAreas),
    stateDelta: asArray(receipt.stateDelta),
    proofTrail: asArray(receipt.proofTrail),
    routes: asArray(receipt.routes),
  })),
  releaseArchiveRecords: asArray(project.releaseArchiveRecords).map((record) => ({
    ...record,
    evidenceRecordIds: asArray(record.evidenceRecordIds),
    buildMetadata: asArray(record.buildMetadata),
  })),
  codexSkills: asArray(project.codexSkills),
  disabledCodexSkillIds: asArray(project.disabledCodexSkillIds),
  hiddenHistoryEntryIds: asArray(project.hiddenHistoryEntryIds),
  workspaceState: normalizeWorkspaceStateRuntime(project.workspaceState),
  firstRun: project.firstRun
    ? {
        ...project.firstRun,
        nextActions: asArray(project.firstRun.nextActions),
        recommendedDocs: asArray(project.firstRun.recommendedDocs),
        recommendedContextPacks: asArray(project.firstRun.recommendedContextPacks),
        recommendedSkills: asArray(project.firstRun.recommendedSkills),
        repoFolders: asArray(project.firstRun.repoFolders),
        lanes: asArray(project.firstRun.lanes),
        sprints: asArray(project.firstRun.sprints),
      }
    : undefined,
});
