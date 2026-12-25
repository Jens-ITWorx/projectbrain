"use client";

import { getUserFacingError } from "@/shared/lib/userFacingError";
import React, { createContext, useContext, useEffect, useMemo, useState, ReactNode } from "react";
import type {
  ArchitectureModel,
  BuildHistoryItem,
  CheckItem,
  ContextPack,
  EvidenceItem,
  FeatureGroup,
  ImportRun,
  KnowledgeItem,
  MemoryRule,
  Project,
  PromptTemplate,
  Relationship,
  RegressionMemory,
  Snapshot,
  WorkspaceState,
  BrainstormSession,
  BrainstormSeed,
  ProjectSourceItem,
  ProjectSourceKind,
  RepoBlueprint,
  RepoExpansionBrief,
  RepoDeliveryPackage,
  RepoWorkPlan,
  RepoStateSnapshot,
  RepoBuilderMode,
  ProjectSkillSelection,
  RepositoryImportMode,
  RepositoryIntake,
  CodexHandoff,
  CodexExecutionEvidenceStatus,
  CodexExecutionFeedback,
  CodexSessionPack,
  BrowserBridgeSession,
  BrowserBridgeStatus,
  BrowserBridgeTarget,
  GuidedWorkSessionClosureState,
  GuidedWorkSessionEvidence,
  HandoffReview,
  HandoffReviewDecision,
  ReleaseArchiveRecord,
  ReviewDecisionReceiptRecord,
}
 from "@/shared/lib/model";
import type { ID, ProjectInsight } from "@/shared/api/types";
import { realClient } from "@/shared/api/realClient";
import {
  mockAIActions,
  mockCaptureItems,
  mockDocumentationItems,
  mockOperatingLog,
  mockReviewQueueItems,
} from "@/shared/lib/mock-data";
import { writeProjectJson } from "@/shared/lib/browserStorage";
import { asArray, normalizeProjectRuntime } from "@/shared/lib/safeData";
import {
  getArchitectureModelsForProject,
  getBuildsForProject,
  getChecksForProject,
  getContextPacksForProject,
  getEvidenceForProject,
  getImportRunsForProject,
  getInsightsForProject,
  getKnowledgeForProject,
  getPromptsForProject,
  getRegressionsForProject,
  getRelationshipsForProject,
  getSnapshotsForProject,
  getWorkspaceState,
  getHeaderNotifications,
  getTimelineActivities,
  getInitiativesForProject,
} from "@/shared/lib/projectbrainSelectors";
import { createProjectBrainstormCommands } from "@/shared/lib/projectBrainstormCommands";
import { createProjectSourceCommands } from "@/shared/lib/projectSourceCommands";
import { createProjectArchiveCommands } from "@/shared/lib/projectArchiveCommands";
import { createProjectRepoDesignCommands } from "@/shared/lib/projectRepoDesignCommands";
import { createProjectRepoDeliveryCommands } from "@/shared/lib/projectRepoDeliveryCommands";
import { createProjectRepoWorkPlanCommands } from "@/shared/lib/projectRepoWorkPlanCommands";
import { createProjectRepoSnapshotCommands } from "@/shared/lib/projectRepoSnapshotCommands";
import { createProjectCodexHandoffCommands } from "@/shared/lib/projectCodexHandoffCommands";
import { createProjectCodexFeedbackCommands } from "@/shared/lib/projectCodexFeedbackCommands";
import { createProjectBrowserBridgeCommands } from "@/shared/lib/projectBrowserBridgeCommands";
import { createProjectGuidedSessionCommands } from "@/shared/lib/projectGuidedSessionCommands";
import { createProjectHistoryCommands } from "@/shared/lib/projectHistoryCommands";
import { createProjectSkillCommands } from "@/shared/lib/projectSkillCommands";
import { createProjectRepositoryIntakeCommands } from "@/shared/lib/projectRepositoryIntakeCommands";
import { createProjectFirstRunLifecycleCommands } from "@/shared/lib/projectFirstRunLifecycleCommands";
import { createProjectFirstRunGenerationCommands } from "@/shared/lib/projectFirstRunGenerationCommands";
import {
  formatSkillsForCodexHandoff,
  getSkillGapsForRepoState,
} from "@/shared/lib/codexSkills";
import { getBuildLoopStatus } from "@/shared/lib/buildLoop";
import { emptyWorkspaceState, isRealProjectDataMode, useProjectDataSource } from "./useProjectDataSource";
import { buildProjectSearchResults, type SearchResult } from "@/shared/lib/projectSearch";
import { readActiveProjectIdFromLocation, rememberActiveProjectId } from "@/shared/lib/activeProjectStorage";
import { useLocation } from "react-router-dom";
import { getProjectIdFromPath } from "@/shared/lib/navigation";
import { applyLiveProjectUpdate } from "./liveProjectUpdate";
export type { SearchResult } from "@/shared/lib/projectSearch";

type HeaderNotification = {
  id: string;
  title: string;
  description: string;
  time: string;
  icon: "info" | "check" | "alert";
  color: string;
};

type TimelineActivity = {
  id: string;
  type: string;
  title: string;
  description: string;
  time: string;
};

type ProjectContextType = {
  projects: Project[];
  projectDataMode: "local" | "real";
  projectDataLoading: boolean;
  projectDataError?: string;
  reloadProjectData: () => Promise<void>;
  activeProjectId: string;
  activeProject: Project | undefined;
  setActiveProjectId: (id: string) => void;
  setActiveProject: (project: Project) => void;
  featureGroups: FeatureGroup[];
  architectureModels: ArchitectureModel[];
  contextPacks: ContextPack[];
  prompts: PromptTemplate[];
  relationships: Relationship[];
  snapshots: Snapshot[];
  checks: CheckItem[];
  knowledge: KnowledgeItem[];
  evidence: EvidenceItem[];
  importRuns: ImportRun[];
  builds: BuildHistoryItem[];
  regressionMemory: RegressionMemory[];
  workspaceState: WorkspaceState | undefined;
  memoryRules: MemoryRule[];
  promptTemplates: PromptTemplate[];
  headerNotifications: HeaderNotification[];
  timelineActivities: TimelineActivity[];
  findProjectById: (id: string) => Project | undefined;
  searchProjectResults: (projectId: string) => SearchResult[];
  searchGlobalResults: () => SearchResult[];
  insights: ProjectInsight[];
  createProject: (project: Project) => Promise<Project>;
  updateProject: (project: Project) => void;
  setActiveContextPack: (projectId: string, contextPackId: string) => void;
  markFirstRunActionDone: (projectId: string, actionId: string) => void;
  runFirstRunStarterSprint: (projectId: string) => void;
  generateFirstImplementationTask: (projectId: string) => void;
  decideStarterReviewItem: (projectId: string, itemId: string, decision: "accepted" | "rejected" | "edited" | "merged" | "converted" | "pending", note?: string) => void;
  createBrainstorm: (projectId: string, seed: BrainstormSeed, generatedBy?: BrainstormSession["generatedBy"]) => BrainstormSession | undefined;
  addProjectSource: (projectId: string, input: { title: string; kind: ProjectSourceKind; inputMode: ProjectSourceItem["inputMode"]; text: string; url?: string; originalName?: string; assetFiles?: Array<{ name: string; type?: string; size?: number }> }) => ProjectSourceItem | undefined;
  promoteSourceToReview: (projectId: string, sourceId: string) => void;
  archiveProjectSource: (projectId: string, sourceId: string) => void;
  recordReviewDecisionReceipt: (projectId: string, receipt: ReviewDecisionReceiptRecord) => void;
  saveReleaseArchiveRecord: (projectId: string, record: ReleaseArchiveRecord) => ReleaseArchiveRecord | undefined;
  deleteProjectHistoryEntry: (projectId: string, historyEntryId: string) => void;
  generateRepoBlueprint: (projectId: string) => RepoBlueprint | undefined;
  archiveRepoBlueprint: (projectId: string, blueprintId: string) => void;
  generateRepoExpansionBrief: (projectId: string, input: { expansionType: RepoBuilderMode; targetArea: string; designDocumentationIds?: string[]; sourceEntityIds?: string[]; objective?: string; linkedRepositoryIntakeIds?: string[]; linkedRepositoryGapIds?: string[]; suggestedFiles?: string[]; skillIds?: string[] }) => RepoExpansionBrief | undefined;
  archiveRepoExpansionBrief: (projectId: string, briefId: string) => void;
  generateRepoDeliveryPackage: (projectId: string, input: { packageType?: RepoDeliveryPackage["packageType"]; blueprintId?: string; expansionBriefId?: string; targetArea?: string; linkedRepositoryIntakeIds?: string[]; linkedRepositoryGapIds?: string[]; suggestedFiles?: string[]; gapSummary?: string; skillIds?: string[] }) => RepoDeliveryPackage | undefined;
  archiveRepoDeliveryPackage: (projectId: string, packageId: string) => void;
  generateRepoWorkPlan: (projectId: string, input?: { scope?: RepoWorkPlan["scope"]; deliveryPackageIds?: string[]; expansionBriefIds?: string[] }) => RepoWorkPlan | undefined;
  archiveRepoWorkPlan: (projectId: string, planId: string) => void;
  generateRepoStateSnapshot: (projectId: string) => RepoStateSnapshot | undefined;
  archiveRepoStateSnapshot: (projectId: string, snapshotId: string) => void;
  saveRepositoryIntake: (projectId: string, input: { title?: string; rawInput: string; sourceType?: RepositoryImportMode; notes?: string }) => RepositoryIntake | undefined;
  archiveRepositoryIntake: (projectId: string, intakeId: string) => void;
  createRepoExpansionFromGap: (projectId: string, intakeId: string, gapId: string) => RepoExpansionBrief | undefined;
  createRepoDeliveryPackageFromGap: (projectId: string, intakeId: string, gapId: string) => RepoDeliveryPackage | undefined;
  generateCodexHandoff: (projectId: string, input: { sourceType: CodexHandoff["sourceType"]; sourceId: string }) => CodexHandoff | undefined;
  archiveCodexHandoff: (projectId: string, handoffId: string) => void;
  generateCodexSessionPack: (projectId: string, handoffId: string) => CodexSessionPack | undefined;
  archiveCodexSessionPack: (projectId: string, packId: string) => void;
  createBrowserBridgeSession: (projectId: string, sessionPackId: string, target: BrowserBridgeTarget) => BrowserBridgeSession | undefined;
  updateBrowserBridgeSessionStatus: (projectId: string, bridgeSessionId: string, status: BrowserBridgeStatus) => void;
  pasteBrowserBridgeResponse: (projectId: string, bridgeSessionId: string, responseText: string) => BrowserBridgeSession | undefined;
  createExecutionFeedbackFromBridge: (projectId: string, bridgeSessionId: string, responseText?: string) => CodexExecutionFeedback | undefined;
  recordGuidedWorkSessionEvidence: (projectId: string, input: { evidenceNote: string; completedChecklistIds: string[] }) => GuidedWorkSessionEvidence | undefined;
  updateGuidedWorkSessionClosure: (projectId: string, sessionId: string, input: { closureState: GuidedWorkSessionClosureState; closureNote?: string }) => GuidedWorkSessionEvidence | undefined;
  generateHandoffReview: (projectId: string, handoffId: string) => HandoffReview | undefined;
  updateHandoffReviewDecision: (projectId: string, reviewId: string, decision: HandoffReviewDecision, notes?: string) => void;
  archiveHandoffReview: (projectId: string, reviewId: string) => void;
  saveCodexExecutionFeedback: (projectId: string, input: { title?: string; rawReport: string; linkedHandoffId?: string; linkedHandoffReviewId?: string; linkedDeliveryPackageId?: string; linkedWorkPlanId?: string; linkedRepoStateSnapshotId?: string; notes?: string }) => CodexExecutionFeedback | undefined;
  updateCodexExecutionFeedbackStatus: (projectId: string, feedbackId: string, evidenceStatus: CodexExecutionEvidenceStatus, notes?: string) => void;
  archiveCodexExecutionFeedback: (projectId: string, feedbackId: string) => void;
  createFollowUpHandoffFromFeedback: (projectId: string, feedbackId: string) => CodexHandoff | undefined;
  setProjectSkillEnabled: (projectId: string, skillId: string, enabled: boolean, notes?: string) => void;
  applyRecommendedProjectSkills: (projectId: string) => void;
  updateProjectSkillSelection: (projectId: string, selection: ProjectSkillSelection) => void;
  updateBrainstorm: (projectId: string, session: BrainstormSession) => void;
  convertBrainstormToFeature: (projectId: string, sessionId: string) => void;
  convertBrainstormToDocumentation: (projectId: string, sessionId: string) => void;
  convertBrainstormToContextPack: (projectId: string, sessionId: string) => void;
  convertBrainstormToBlueprintSeed: (projectId: string, sessionId: string) => void;
  convertBrainstormToInitiative: (projectId: string, sessionId: string) => void;
};

const ProjectContext = createContext<ProjectContextType | undefined>(undefined);

const LOCAL_PROJECTS_STORAGE_KEY = "projectbrain.localProjects.v1";

const toFeatureGroups = (project: Project | undefined): FeatureGroup[] => asArray(project?.featureGroups);

export const ProjectProvider = ({ children }: { children: ReactNode }) => {
  const [activeProjectId, setActiveProjectId] = useState<string>(() => readActiveProjectIdFromLocation());
  // Full project details are only fetched where a project is open; portfolio pages need the list alone.
  const routeProjectId = getProjectIdFromPath(useLocation().pathname);
  const {
    projects,
    localProjects,
    setLocalProjects,
    setRealProjects,
    setProjectDataError,
    realContextPacksByProject,
    projectDataLoading,
    projectDataError,
    reloadProjectData,
  } = useProjectDataSource(routeProjectId ?? undefined);
  const resolvedActiveId =
    activeProjectId && projects.some((project) => project.id === activeProjectId)
      ? activeProjectId
      : projects[0]?.id || "";

  useEffect(() => {
    if (activeProjectId !== resolvedActiveId) {
      setActiveProjectId(resolvedActiveId);
    }
  }, [activeProjectId, resolvedActiveId]);

  useEffect(() => {
    rememberActiveProjectId(resolvedActiveId);
  }, [resolvedActiveId]);

  const activeProject = useMemo(
    () => projects.find((project) => project.id === resolvedActiveId),
    [projects, resolvedActiveId],
  );
  const activeProjectQueryId = activeProject?.id ?? "";

  const featureGroups = toFeatureGroups(activeProject);
  const architectureModels = useMemo(() => {
    if (isRealProjectDataMode) return [];
    const model = getArchitectureModelsForProject(activeProjectQueryId);
    return model ? [model] : [];
  }, [activeProjectQueryId]);
  const contextPacks = useMemo(() => {
    if (!activeProjectQueryId) return [];
    if (isRealProjectDataMode && realContextPacksByProject[activeProjectQueryId]) {
      return realContextPacksByProject[activeProjectQueryId];
    }
    if (isRealProjectDataMode) return [];
    const basePacks = getContextPacksForProject(activeProjectQueryId);
    const starterPacks = activeProject?.id === activeProjectQueryId ? activeProject.starterContextPacks ?? [] : [];
    const starterIds = new Set(asArray(starterPacks).map((pack) => pack.id));
    return [...starterPacks, ...basePacks.filter((pack) => !starterIds.has(pack.id))];
  }, [activeProject, activeProjectQueryId, realContextPacksByProject]);
  const prompts = useMemo(
    () => (!isRealProjectDataMode && activeProjectQueryId ? getPromptsForProject(activeProjectQueryId) : []),
    [activeProjectQueryId],
  );
  const relationships = useMemo(
    () => (!isRealProjectDataMode && activeProjectQueryId ? getRelationshipsForProject(activeProjectQueryId) : []),
    [activeProjectQueryId],
  );
  const snapshots = useMemo(
    () => (!isRealProjectDataMode && activeProjectQueryId ? getSnapshotsForProject(activeProjectQueryId) : []),
    [activeProjectQueryId],
  );
  const checks = useMemo(() => (!isRealProjectDataMode && activeProjectQueryId ? getChecksForProject(activeProjectQueryId) : []), [activeProjectQueryId]);
  const knowledge = useMemo(
    () => (!isRealProjectDataMode && activeProjectQueryId ? getKnowledgeForProject(activeProjectQueryId) : []),
    [activeProjectQueryId],
  );
  const evidence = useMemo(() => (!isRealProjectDataMode && activeProjectQueryId ? getEvidenceForProject(activeProjectQueryId) : []), [activeProjectQueryId]);
  const builds = useMemo(() => (!isRealProjectDataMode && activeProjectQueryId ? getBuildsForProject(activeProjectQueryId) : []), [activeProjectQueryId]);
  const regressionMemory = useMemo(
    () => (!isRealProjectDataMode && activeProjectQueryId ? getRegressionsForProject(activeProjectQueryId) : []),
    [activeProjectQueryId],
  );
  const importRuns = useMemo(() => (!isRealProjectDataMode && activeProjectQueryId ? getImportRunsForProject(activeProjectQueryId) : []), [activeProjectQueryId]);
  const workspaceState = useMemo(() => {
    if (!activeProjectQueryId) return undefined;
    if (isRealProjectDataMode) {
      return activeProject?.workspaceState;
    }
    return getWorkspaceState(activeProjectQueryId) ?? activeProject?.workspaceState;
  }, [activeProject, activeProjectQueryId]);
  const memoryRules = useMemo(() => activeProject?.memoryRules ?? [], [activeProject]);
  const promptTemplates = useMemo(() => activeProject?.promptTemplates ?? [], [activeProject]);
  const insights = useMemo(() => (!isRealProjectDataMode && activeProjectQueryId ? getInsightsForProject(activeProjectQueryId) : []), [activeProjectQueryId]);
  const headerNotifications = useMemo(() => isRealProjectDataMode ? [] : getHeaderNotifications(), []);
  const timelineActivities = useMemo(() => isRealProjectDataMode ? [] : getTimelineActivities(), []);

  const searchProjectResults = (projectId: string): SearchResult[] => {
    const project = projects.find((item) => item.id === projectId);
    return project ? buildProjectSearchResults(project) : [];
  };
  const searchGlobalResults = (): SearchResult[] =>
    projects.flatMap((project) => {
      const projectSpecific = searchProjectResults(project.id);
      return projectSpecific;
    });

  const updateProject = (project: Project) => {
    const updatedProject = normalizeProjectRuntime({ ...project, updatedAt: new Date().toISOString(), lastSync: new Date().toISOString() });
    if (isRealProjectDataMode) {
      const currentProject = projects.find((item) => item.id === updatedProject.id);
      if (!currentProject) {
        setProjectDataError("Het project kon niet worden bijgewerkt omdat het niet meer in de live gegevensbron staat.");
        return;
      }
      applyLiveProjectUpdate({ currentProject, updatedProject, setProjects: setRealProjects, setError: setProjectDataError, reload: reloadProjectData });
      return;
    }
    setLocalProjects((currentProjects) => {
      const withoutDuplicate = currentProjects.filter((item) => item.id !== updatedProject.id);
      const nextProjects = [...withoutDuplicate, updatedProject];
      writeProjectJson(LOCAL_PROJECTS_STORAGE_KEY, nextProjects);
      return nextProjects;
    });
  };

  const createProject = async (project: Project): Promise<Project> => {
    if (isRealProjectDataMode) {
      const projectToCreate = normalizeProjectRuntime(project);
      setProjectDataError(undefined);

      try {
        const created = await realClient.projects.createProject({
          id: projectToCreate.id,
          name: projectToCreate.name,
          description: projectToCreate.description,
          domain: projectToCreate.domain,
          primaryGoal: projectToCreate.dna.goals[0] ?? projectToCreate.dna.vision,
          targetAudience: projectToCreate.dna.targetAudience,
          dna: projectToCreate.dna,
          setupState: projectToCreate,
        });
        const createdProject = normalizeProjectRuntime(created.data);
        setRealProjects((currentProjects) => {
          const withoutDuplicate = currentProjects.filter((item) => item.id !== createdProject.id && item.id !== projectToCreate.id);
          return [createdProject, ...withoutDuplicate];
        });
        setActiveProjectId(createdProject.id);
        await reloadProjectData();
        return createdProject;
      } catch (error) {
        const message = error instanceof Error ? `Het project kon niet naar de backend worden opgeslagen: ${error.message}` : "Het project kon niet naar de backend worden opgeslagen.";
        setProjectDataError(message);
        throw error instanceof Error ? error : new Error(message);
      }
    }

    updateProject(project);
    setActiveProjectId(project.id);
    return project;
  };

  const setActiveContextPack: ProjectContextType["setActiveContextPack"] = (projectId, contextPackId) => {
    const project = projects.find((item) => item.id === projectId);
    if (!project) return;

    const nextWorkspaceState = project.workspaceState
      ? {
          ...project.workspaceState,
          activeContextPackId: contextPackId,
          updatedAt: new Date().toISOString(),
        }
      : emptyWorkspaceState(projectId, contextPackId);
    const nextProject = normalizeProjectRuntime({
      ...project,
      activeContextPackId: contextPackId,
      workspaceState: nextWorkspaceState,
      updatedAt: new Date().toISOString(),
      lastSync: new Date().toISOString(),
    });

    if (isRealProjectDataMode) {
      setRealProjects((currentProjects) =>
        currentProjects.map((item) => (item.id === projectId ? nextProject : item)),
      );
      setProjectDataError(undefined);

      void (async () => {
        try {
          await realClient.workspace.updateActiveContextPack({ projectId, contextPackId });
          await reloadProjectData();
        } catch (error) {
          setProjectDataError(getUserFacingError(error, "Het actieve contextpakket kon niet naar de backend worden opgeslagen."));
        }
      })();

      return;
    }

    updateProject(nextProject);
  };

  const { runFirstRunStarterSprint, generateFirstImplementationTask } = createProjectFirstRunGenerationCommands({
    findProject: (projectId) => projects.find((item) => item.id === projectId),
    updateProject,
  });

  const { markFirstRunActionDone, decideStarterReviewItem } = createProjectFirstRunLifecycleCommands({
    findProject: (projectId) => projects.find((item) => item.id === projectId),
    updateProject,
  });


  const brainstormCommands = createProjectBrainstormCommands({
    findProject: (projectId) => projects.find((item) => item.id === projectId),
    updateProject,
  });
  const {
    createBrainstorm,
    updateBrainstorm,
    convertBrainstormToFeature,
    convertBrainstormToDocumentation,
    convertBrainstormToContextPack,
    convertBrainstormToBlueprintSeed,
    convertBrainstormToInitiative,
  } = brainstormCommands;

  const sourceCommands = createProjectSourceCommands({
    findProject: (projectId) => projects.find((item) => item.id === projectId),
    updateProject,
  });
  const { addProjectSource, promoteSourceToReview, archiveProjectSource } = sourceCommands;

  const { deleteProjectHistoryEntry, recordReviewDecisionReceipt, saveReleaseArchiveRecord } = createProjectHistoryCommands({
    findProject: (projectId) => projects.find((item) => item.id === projectId),
    updateProject,
  });


  const repoDesignCommands = createProjectRepoDesignCommands({
    findProject: (projectId) => projects.find((item) => item.id === projectId),
    updateProject,
  });
  const { generateRepoBlueprint, generateRepoExpansionBrief } = repoDesignCommands;

  const archiveCommands = createProjectArchiveCommands({
    findProject: (projectId) => projects.find((item) => item.id === projectId),
    updateProject,
  });
  const { archiveRepoExpansionBrief, archiveRepoBlueprint, archiveRepoDeliveryPackage, archiveRepositoryIntake, archiveCodexHandoff, archiveCodexSessionPack, archiveHandoffReview, archiveCodexExecutionFeedback, archiveRepoStateSnapshot, archiveRepoWorkPlan } = archiveCommands;


  const { generateRepoDeliveryPackage } = createProjectRepoDeliveryCommands({
    findProject: (projectId) => projects.find((item) => item.id === projectId),
    updateProject,
  });

  const { saveRepositoryIntake, createRepoExpansionFromGap, createRepoDeliveryPackageFromGap } = createProjectRepositoryIntakeCommands({
    findProject: (projectId) => projects.find((item) => item.id === projectId),
    updateProject,
    generateExpansionBrief: generateRepoExpansionBrief,
    generateDeliveryPackage: generateRepoDeliveryPackage,
  });

  const { generateCodexHandoff, generateCodexSessionPack } = createProjectCodexHandoffCommands({
    findProject: (projectId) => projects.find((item) => item.id === projectId),
    updateProject,
  });


  const {
    createBrowserBridgeSession,
    updateBrowserBridgeSessionStatus,
    pasteBrowserBridgeResponse,
    createExecutionFeedbackFromBridge,
  } = createProjectBrowserBridgeCommands({
    findProject: (projectId) => projects.find((item) => item.id === projectId),
    updateProject,
  });

  const { recordGuidedWorkSessionEvidence, updateGuidedWorkSessionClosure } = createProjectGuidedSessionCommands({
    findProject: (projectId) => projects.find((item) => item.id === projectId),
    updateProject,
  });

  const {
    generateHandoffReview,
    updateHandoffReviewDecision,
    saveCodexExecutionFeedback,
    updateCodexExecutionFeedbackStatus,
    createFollowUpHandoffFromFeedback,
  } = createProjectCodexFeedbackCommands({
    findProject: (projectId) => projects.find((item) => item.id === projectId),
    updateProject,
  });



  const { generateRepoStateSnapshot } = createProjectRepoSnapshotCommands({
    findProject: (projectId) => projects.find((item) => item.id === projectId),
    updateProject,
  });

  const { setProjectSkillEnabled, applyRecommendedProjectSkills, updateProjectSkillSelection } = createProjectSkillCommands({
    findProject: (projectId) => projects.find((item) => item.id === projectId),
    updateProject,
  });

  const { generateRepoWorkPlan } = createProjectRepoWorkPlanCommands({
    findProject: (projectId) => projects.find((item) => item.id === projectId),
    updateProject,
  });



  return (
    <ProjectContext.Provider
      value={{
        projects,
        projectDataMode: isRealProjectDataMode ? "real" : "local",
        projectDataLoading,
        projectDataError,
        reloadProjectData,
        activeProjectId: resolvedActiveId,
        activeProject,
        setActiveProjectId,
        setActiveProject: (project) => setActiveProjectId(project.id),
        featureGroups,
        architectureModels,
        contextPacks,
        prompts,
        relationships,
        snapshots,
        checks,
        knowledge,
        evidence,
        importRuns,
        builds,
        regressionMemory,
        workspaceState,
        memoryRules,
        promptTemplates,
        headerNotifications,
        timelineActivities,
        findProjectById: (id) => projects.find((project) => project.id === id),
        searchProjectResults,
        searchGlobalResults,
        insights,
        createProject,
        updateProject,
        setActiveContextPack,
        markFirstRunActionDone,
        runFirstRunStarterSprint,
        generateFirstImplementationTask,
        decideStarterReviewItem,
        createBrainstorm,
        updateBrainstorm,
        convertBrainstormToFeature,
        convertBrainstormToDocumentation,
        convertBrainstormToContextPack,
        convertBrainstormToBlueprintSeed,
        convertBrainstormToInitiative,
        addProjectSource,
        promoteSourceToReview,
        archiveProjectSource,
        recordReviewDecisionReceipt,
        saveReleaseArchiveRecord,
        deleteProjectHistoryEntry,
        generateRepoBlueprint,
        archiveRepoBlueprint,
        generateRepoExpansionBrief,
        archiveRepoExpansionBrief,
        generateRepoDeliveryPackage,
        archiveRepoDeliveryPackage,
        generateRepoWorkPlan,
        archiveRepoWorkPlan,
        generateRepoStateSnapshot,
        archiveRepoStateSnapshot,
        saveRepositoryIntake,
        archiveRepositoryIntake,
        createRepoExpansionFromGap,
        createRepoDeliveryPackageFromGap,
        generateCodexHandoff,
        archiveCodexHandoff,
        generateCodexSessionPack,
        archiveCodexSessionPack,
        createBrowserBridgeSession,
        updateBrowserBridgeSessionStatus,
        pasteBrowserBridgeResponse,
        createExecutionFeedbackFromBridge,
        recordGuidedWorkSessionEvidence,
        updateGuidedWorkSessionClosure,
        generateHandoffReview,
        updateHandoffReviewDecision,
        archiveHandoffReview,
        saveCodexExecutionFeedback,
        updateCodexExecutionFeedbackStatus,
        archiveCodexExecutionFeedback,
        createFollowUpHandoffFromFeedback,
        setProjectSkillEnabled,
        applyRecommendedProjectSkills,
        updateProjectSkillSelection,
      }}
    >
      {children}
    </ProjectContext.Provider>
  );
};

export const useProject = () => {
  const ctx = useContext(ProjectContext);
  if (!ctx) throw new Error("useProject must be used within ProjectProvider");
  return ctx;
};

export const useOptionalProject = () => useContext(ProjectContext);
