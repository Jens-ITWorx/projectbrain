import { useCallback, useMemo } from "react";
import { mockClient } from "@/shared/api/mockClient";
import {
  mockAIActions,
  mockBuildHistory,
  mockCaptureItems,
  mockKnowledge,
  mockRegressionMemory,
  mockReviewQueueItems,
  mockOperatingLog,
  mockCurrentStateReports,
  mockDocumentationItems,
  mockCodexTasks,
  mockSnapshots,
} from "@/shared/lib/mock-data";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient, type BackendHealthStatus, type BackendSystemReadinessStatus, type RealAcceptedTruthItem, type RealProjectUpdateItem, type RealHandoffBundle, type RealReleaseEvidenceRecord } from "@/shared/api/realClient";
import { selectContextPacksLocally, type ContextPackSelectionRequest, type ContextPackSelectionResponse } from "@/shared/lib/contextPackSelector";
import { createBlueprintPlan, type BlueprintDepth, type BlueprintPlan } from "@/shared/lib/blueprintEngine";
import type {
  AIAction,
  BrainstormSession,
  BuildHistoryItem,
  CaptureItem,
  CheckItem,
  ContextPack,
  CurrentStateReport,
  DocumentationItem,
  CodexTask,
  EvidenceItem,
  Feature,
  FeatureGroup,
  KnowledgeItem,
  Initiative,
  MemoryRule,
  Project,
  RegressionMemory,
  Relationship,
  OperatingLogEntry,
  ReviewQueueItem,
  Snapshot,
  WorkspaceState,
} from "@/shared/lib/model";
import type { ProjectInsight } from "@/shared/api/types";
import type { AttentionResponse } from "@/shared/api/operatingSystemTypes";
import { useAsyncResource } from "./useAsyncResource";

const isRealMode = projectBrainClientMode === "real";


export const useBackendHealthData = () => {
  const load = useCallback(async () => (await realClient.health.getHealth()).data, []);

  return useAsyncResource<BackendHealthStatus | undefined>(load, {
    enabled: isRealMode,
  });
};

export const useBackendSystemReadinessData = () => {
  const load = useCallback(async () => (await realClient.health.getSystemReadiness()).data, []);

  return useAsyncResource<BackendSystemReadinessStatus | undefined>(load, {
    enabled: isRealMode,
  });
};

export const usePortfolioControlPlaneData = () => {
  const load = useCallback(async () => (await realClient.portfolio.getControlPlane()).data, []);

  return useAsyncResource(load, { enabled: isRealMode });
};

const getMockProjects = (): Project[] => mockClient.projects.listProjects().data;

const getMockWorkspace = (projectId: string): WorkspaceState | undefined => {
  if (!projectId) return undefined;

  try {
    return mockClient.workspace.getWorkspaceState({ projectId }).data;
  } catch {
    return undefined;
  }
};

const getMockFeatureGroups = (projectId: string): FeatureGroup[] => {
  if (!projectId) return [];

  try {
    return mockClient.features.listFeatureGroups({ projectId }).data;
  } catch {
    return [];
  }
};

const getMockFeatures = (projectId: string): Feature[] =>
  getMockFeatureGroups(projectId).flatMap((group) => group.features);

const getMockContextPacks = (projectId: string): ContextPack[] => {
  if (!projectId) return [];

  try {
    return mockClient.contextPacks.listContextPacks({ projectId }).data;
  } catch {
    return [];
  }
};

export const useProjectsData = () => {
  const initialData = useMemo(
    () => (isRealMode ? undefined : getMockProjects()),
    [],
  );
  const load = useCallback(async () => {
    if (isRealMode) {
      return (await realClient.projects.listProjects()).data;
    }

    return getMockProjects();
  }, []);

  return useAsyncResource<Project[]>(load, { initialData });
};

export const useProjectWorkspaceData = (projectId: string | undefined) => {
  const initialData = useMemo(
    () => (isRealMode ? undefined : getMockWorkspace(projectId ?? "")),
    [projectId],
  );
  const load = useCallback(async () => {
    if (!projectId) return undefined;

    if (isRealMode) {
      return (await realClient.workspace.getWorkspaceState(projectId)).data;
    }

    return getMockWorkspace(projectId);
  }, [projectId]);

  return useAsyncResource<WorkspaceState | undefined>(load, {
    enabled: Boolean(projectId),
    initialData,
  });
};

export const useProjectFeatureGroupsData = (projectId: string | undefined) => {
  const initialData = useMemo(
    () => (isRealMode || !projectId ? undefined : getMockFeatureGroups(projectId)),
    [projectId],
  );
  const load = useCallback(async () => {
    if (!projectId) return undefined;

    if (isRealMode) {
      return (await realClient.features.listFeatureGroups(projectId)).data;
    }

    return getMockFeatureGroups(projectId);
  }, [projectId]);

  return useAsyncResource(load, {
    enabled: Boolean(projectId),
    initialData,
  });
};

export const useProjectFeaturesData = (projectId: string | undefined) => {
  const initialData = useMemo(
    () =>
      isRealMode || !projectId
        ? undefined
        : getMockFeatures(projectId),
    [projectId],
  );
  const load = useCallback(async () => {
    if (!projectId) return undefined;

    if (isRealMode) {
      return (await realClient.features.listFeatures(projectId)).data;
    }

    return getMockFeatures(projectId);
  }, [projectId]);

  return useAsyncResource(load, {
    enabled: Boolean(projectId),
    initialData,
  });
};

export const useProjectFeatureDetailData = (
  projectId: string | undefined,
  featureId: string | undefined,
) => {
  const initialData = useMemo(() => {
    if (isRealMode || !projectId || !featureId) return undefined;
    return mockClient.features
      .listFeatureGroups({ projectId })
      .data.flatMap((group) => group.features)
      .find((feature) => feature.id === featureId);
  }, [featureId, projectId]);

  const load = useCallback(async () => {
    if (!projectId || !featureId) return undefined;

    if (isRealMode) {
      return (await realClient.features.getFeature(projectId, featureId)).data;
    }

    return mockClient.features
      .listFeatureGroups({ projectId })
      .data.flatMap((group) => group.features)
      .find((feature) => feature.id === featureId);
  }, [featureId, projectId]);

  return useAsyncResource(load, {
    enabled: Boolean(projectId && featureId),
    initialData,
  });
};

export const useProjectEvidenceData = (projectId: string | undefined) => {
  const initialData = useMemo(
    () => (isRealMode || !projectId ? undefined : mockClient.evidence.listEvidence({ projectId }).data),
    [projectId],
  );

  const load = useCallback(async () => {
    if (!projectId) return undefined;

    if (isRealMode) {
      return (await realClient.evidence.listEvidence(projectId)).data;
    }

    return mockClient.evidence.listEvidence({ projectId }).data;
  }, [projectId]);

  return useAsyncResource<EvidenceItem[] | undefined>(load, {
    enabled: Boolean(projectId),
    initialData,
  });
};

export const useFeatureEvidenceData = (
  projectId: string | undefined,
  featureId: string | undefined,
) => {
  const initialData = useMemo(() => {
    if (isRealMode || !projectId || !featureId) return undefined;
    return mockClient.evidence
      .listEvidence({ projectId })
      .data.filter((entry) =>
        entry.linkedEntity.id === featureId ||
        entry.featureIds?.includes(featureId) ||
        entry.trustEvidence?.some((ref) => ref.refId === featureId),
      );
  }, [featureId, projectId]);

  const load = useCallback(async () => {
    if (!projectId || !featureId) return undefined;

    if (isRealMode) {
      return (await realClient.evidence.listEvidenceForFeature(projectId, featureId)).data;
    }

    return mockClient.evidence
      .listEvidence({ projectId })
      .data.filter((entry) =>
        entry.linkedEntity.id === featureId ||
        entry.featureIds?.includes(featureId) ||
        entry.trustEvidence?.some((ref) => ref.refId === featureId),
      );
  }, [featureId, projectId]);

  return useAsyncResource<EvidenceItem[] | undefined>(load, {
    enabled: Boolean(projectId && featureId),
    initialData,
  });
};



export const useProjectInitiativesData = (projectId: string | undefined, localInitiatives: Initiative[] = []) => {
  const initialData = useMemo(
    () => (isRealMode || !projectId ? undefined : localInitiatives),
    [localInitiatives, projectId],
  );

  const load = useCallback(async () => {
    if (!projectId) return [];

    if (isRealMode) {
      return (await realClient.initiatives.listInitiatives(projectId)).data;
    }

    return localInitiatives;
  }, [localInitiatives, projectId]);

  return useAsyncResource<Initiative[] | undefined>(load, {
    enabled: Boolean(projectId),
    initialData,
  });
};

/** The durable cross-domain attention inbox used by the canonical project route. */
export const useProjectAttentionData = (projectId: string | undefined) => {
  const load = useCallback(async () => {
    if (!projectId || !isRealMode) return undefined;
    return (await realClient.operatingSystem.getAttention(projectId)).data;
  }, [projectId]);

  return useAsyncResource<AttentionResponse | undefined>(load, {
    enabled: Boolean(projectId) && isRealMode,
  });
};


export const useProjectInitiativeData = (projectId: string | undefined, initiativeId: string | undefined, localInitiative?: Initiative) => {
  const initialData = useMemo(
    () => (isRealMode || !projectId || !initiativeId ? undefined : localInitiative),
    [initiativeId, localInitiative, projectId],
  );

  const load = useCallback(async () => {
    if (!projectId || !initiativeId) return undefined;

    if (isRealMode) {
      return (await realClient.initiatives.getInitiative(projectId, initiativeId)).data;
    }

    return localInitiative;
  }, [initiativeId, localInitiative, projectId]);

  return useAsyncResource<Initiative | undefined>(load, {
    enabled: Boolean(projectId && initiativeId),
    initialData,
    resourceKey: `initiative:${isRealMode ? "real" : "local"}:${projectId ?? ""}:${initiativeId ?? ""}:${isRealMode ? "" : localInitiative?.updatedAt ?? ""}`,
  });
};

export const useProjectBrainstormsData = (projectId: string | undefined, localSessions: BrainstormSession[] = []) => {
  const initialData = useMemo(
    () => (isRealMode || !projectId ? undefined : localSessions),
    [localSessions, projectId],
  );

  const load = useCallback(async () => {
    if (!projectId) return [];

    if (isRealMode) {
      return (await realClient.brainstorms.listBrainstorms(projectId)).data;
    }

    return localSessions;
  }, [localSessions, projectId]);

  return useAsyncResource<BrainstormSession[] | undefined>(load, {
    enabled: Boolean(projectId),
    initialData,
  });
};

export const useProjectContextPacksData = (projectId: string | undefined) => {
  const initialData = useMemo(
    () => (isRealMode || !projectId ? undefined : getMockContextPacks(projectId)),
    [projectId],
  );
  const load = useCallback(async () => {
    if (!projectId) return undefined;

    if (isRealMode) {
      return (await realClient.contextPacks.listContextPacks(projectId)).data;
    }

    return getMockContextPacks(projectId);
  }, [projectId]);

  return useAsyncResource(load, {
    enabled: Boolean(projectId),
    initialData,
  });
};


export const useProjectContextPackSelectionData = (
  projectId: string | undefined,
  request: ContextPackSelectionRequest,
  activeContextPackId?: string,
) => {
  const initialData = useMemo(() => {
    if (isRealMode || !projectId) return undefined;
    const packs = getMockContextPacks(projectId);
    return selectContextPacksLocally(projectId, packs, request, activeContextPackId);
  }, [activeContextPackId, projectId, request]);

  const load = useCallback(async () => {
    if (!projectId) return undefined;

    if (isRealMode) {
      return (await realClient.contextPacks.selectContextPacks(projectId, request)).data;
    }

    const packs = getMockContextPacks(projectId);
    return selectContextPacksLocally(projectId, packs, request, activeContextPackId);
  }, [activeContextPackId, projectId, request]);

  return useAsyncResource<ContextPackSelectionResponse | undefined>(load, {
    enabled: Boolean(projectId),
    initialData,
  });
};



export const useProjectBlueprintPlanData = (
  projectId: string | undefined,
  depth: BlueprintDepth | "auto" = "auto",
) => {
  const initialData = useMemo(() => {
    if (isRealMode || !projectId) return undefined;
    const project = getMockProjects().find((item) => item.id === projectId);
    if (!project) return undefined;
    const packs = mockClient.contextPacks.listContextPacks({ projectId }).data;
    return createBlueprintPlan({ project, contextPacks: packs, depth: depth === "auto" ? undefined : depth });
  }, [depth, projectId]);

  const load = useCallback(async () => {
    if (!projectId) return undefined;

    if (isRealMode) {
      return (await realClient.blueprints.planBlueprint(projectId, depth)).data;
    }

    const project = getMockProjects().find((item) => item.id === projectId);
    if (!project) return undefined;
    const packs = mockClient.contextPacks.listContextPacks({ projectId }).data;
    return createBlueprintPlan({ project, contextPacks: packs, depth: depth === "auto" ? undefined : depth });
  }, [depth, projectId]);

  return useAsyncResource<BlueprintPlan | undefined>(load, {
    enabled: Boolean(projectId),
    initialData,
  });
};


const getMockByProject = <T extends { projectId: string }>(items: T[], projectId: string): T[] =>
  items.filter((item) => item.projectId === projectId);

const getSafeMockItems = <T,>(getMockItems: (projectId: string) => T[], projectId: string): T[] => {
  try {
    return getMockItems(projectId);
  } catch {
    return [];
  }
};

const createProjectListHook = <T>(
  getMockItems: (projectId: string) => T[],
  getRealItems: (projectId: string) => Promise<{ data: T[] }>,
) => (projectId: string | undefined) => {
  const initialData = useMemo(
    () => (isRealMode || !projectId ? undefined : getSafeMockItems(getMockItems, projectId)),
    [projectId],
  );
  const load = useCallback(async () => {
    if (!projectId) return undefined;

    if (isRealMode) {
      return (await getRealItems(projectId)).data;
    }

    return getSafeMockItems(getMockItems, projectId);
  }, [projectId]);

  return useAsyncResource<T[] | undefined>(load, {
    enabled: Boolean(projectId),
    initialData,
  });
};


export const useProjectChecksData = createProjectListHook<CheckItem>(
  (projectId) => mockClient.checks.listChecks({ projectId }).data,
  (projectId) => realClient.checks.listChecks(projectId),
);

export const useProjectBuildRunsData = createProjectListHook<BuildHistoryItem>(
  (projectId) => getMockByProject(mockBuildHistory, projectId),
  (projectId) => realClient.buildJournal.listBuildRuns(projectId),
);

export const useProjectRegressionsData = createProjectListHook<RegressionMemory>(
  (projectId) => getMockByProject(mockRegressionMemory, projectId),
  (projectId) => realClient.regressions.listRegressions(projectId),
);

export const useProjectSnapshotsData = createProjectListHook<Snapshot>(
  (projectId) => getMockByProject(mockSnapshots, projectId),
  (projectId) => realClient.snapshots.listSnapshots(projectId),
);

export const useProjectInsightsData = createProjectListHook<ProjectInsight>(
  (projectId) => mockClient.insights.listInsights({ projectId }).data,
  (projectId) => realClient.insights.listInsights(projectId),
);

export const useProjectRelationshipsData = createProjectListHook<Relationship>(
  (projectId) => mockClient.relationships.listRelationships({ projectId }).data,
  (projectId) => realClient.relationships.listRelationships(projectId),
);


export const useProjectDocumentationItemsData = createProjectListHook<DocumentationItem>(
  (projectId) => getMockByProject(mockDocumentationItems, projectId),
  (projectId) => realClient.documentation.listDocumentationItems(projectId),
);

export const useProjectKnowledgeData = createProjectListHook<KnowledgeItem>(
  (projectId) => getMockByProject(mockKnowledge, projectId),
  (projectId) => realClient.knowledge.listKnowledge(projectId),
);

export const useProjectMemoryRulesData = createProjectListHook<MemoryRule>(
  (projectId) => mockClient.memory.listMemoryRules({ projectId }).data,
  (projectId) => realClient.memory.listMemoryRules(projectId),
);

export const useProjectCaptureItemsData = createProjectListHook<CaptureItem>(
  (projectId) => getMockByProject(mockCaptureItems, projectId),
  (projectId) => realClient.capture.listCaptureItems(projectId),
);

export const useProjectReviewQueueData = createProjectListHook<ReviewQueueItem>(
  (projectId) => getMockByProject(mockReviewQueueItems, projectId),
  (projectId) => realClient.reviewQueue.listReviewItems(projectId),
);


export const useProjectAcceptedTruthData = createProjectListHook<RealAcceptedTruthItem>(
  () => [],
  (projectId) => realClient.runtimePersistence.listAcceptedTruth(projectId),
);

export const useProjectProjectUpdatesData = createProjectListHook<RealProjectUpdateItem>(
  () => [],
  (projectId) => realClient.runtimePersistence.listProjectUpdates(projectId),
);

export const useProjectOperatingLogData = createProjectListHook<OperatingLogEntry>(
  (projectId) => getMockByProject(mockOperatingLog, projectId),
  (projectId) => realClient.runtimePersistence.listOperatingLog(projectId),
);

export const useProjectReleaseEvidenceData = createProjectListHook<RealReleaseEvidenceRecord>(
  () => [],
  (projectId) => realClient.runtimePersistence.listReleaseEvidence(projectId),
);



export const useProjectCurrentStateReportsData = createProjectListHook<CurrentStateReport>(
  (projectId) => getMockByProject(mockCurrentStateReports, projectId),
  (projectId) => realClient.runtimeV7.listCurrentStateReports(projectId),
);

export const useProjectHandoffBundlesData = createProjectListHook<RealHandoffBundle>(
  () => [],
  (projectId) => realClient.runtimeV7.listHandoffBundles(projectId),
);

export const useProjectCodexTasksData = createProjectListHook<CodexTask>(
  (projectId) => getMockByProject(mockCodexTasks, projectId),
  (projectId) => realClient.runtimeV7.listCodexTasks(projectId),
);

export const useProjectAIActionsData = createProjectListHook<AIAction>(
  (projectId) => getMockByProject(mockAIActions, projectId),
  (projectId) => realClient.aiActions.listActions(projectId),
);
