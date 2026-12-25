import { useCallback, useEffect, useMemo, useState } from "react";
import type { ContextPack, FeatureGroup, Project, WorkspaceState } from "@/shared/lib/model";
import type { ID } from "@/shared/api/types";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient } from "@/shared/api/realClient";
import { readProjectJson } from "@/shared/lib/browserStorage";
import { asArray, normalizeProjectRuntime } from "@/shared/lib/safeData";
import { getProjects } from "@/shared/lib/projectbrainSelectors";
import { initialLocalState, selectProjectsForMode } from "./projectDataBoundary";
import { isDisposableProject } from "@/shared/lib/projectPresentation";

const LOCAL_PROJECTS_STORAGE_KEY = "projectbrain.localProjects.v1";
export const isRealProjectDataMode = projectBrainClientMode === "real";

const toProjectArray = (value: unknown): Project[] => asArray(value as Project[]);

const emptyProjectDNA = (updatedAt: string): Project["dna"] => ({
  vision: "De projectrichting is nog niet vastgelegd.",
  goals: [],
  nonGoals: [],
  targetAudience: "Niet vastgelegd",
  principles: [],
  successMetrics: [],
  maturityStage: "Definition",
  revision: 1,
  updatedAt,
});

export const emptyWorkspaceState = (projectId: string, activeContextPackId?: string): WorkspaceState => ({
  projectId,
  activeContextPackId,
  primaryObjective: "Nog geen werkplan vastgelegd.",
  focusAreas: [],
  openTasksCount: 0,
  openBugCount: 0,
  activeSection: "workspace",
  updatedAt: new Date().toISOString(),
  notes: [],
});

const createRealProjectShell = (project: Partial<Project> & { id: ID; name?: string }): Project => {
  const now = new Date().toISOString();
  return normalizeProjectRuntime({
    id: project.id,
    name: project.name ?? project.id,
    description: project.description ?? "Database-backed project memory.",
    health: project.health ?? 0,
    healthStatus: project.healthStatus ?? "warn",
    lastSync: project.lastSync ?? project.updatedAt ?? now,
    domain: project.domain ?? "project",
    status: project.status ?? "active",
    createdAt: project.createdAt ?? now,
    updatedAt: project.updatedAt ?? now,
    featureGroups: [],
    memoryRules: [],
    promptTemplates: [],
    dna: project.dna ?? emptyProjectDNA(project.updatedAt ?? now),
    activeContextPackId: project.activeContextPackId,
    resourceCounts: project.resourceCounts,
    workspaceState: project.workspaceState ?? emptyWorkspaceState(project.id, project.activeContextPackId),
  });
};

const mergeRealProject = (
  realProject: Project,
  details: {
    dna?: Project["dna"];
    workspaceState?: WorkspaceState;
    featureGroups?: FeatureGroup[];
    contextPacks?: ContextPack[];
  },
): Project => {
  const shell = createRealProjectShell(realProject);
  const workspaceState = details.workspaceState ?? realProject.workspaceState ?? shell.workspaceState;
  const activeContextPackId = workspaceState?.activeContextPackId ?? realProject.activeContextPackId;

  return normalizeProjectRuntime({
    ...shell,
    ...realProject,
    dna: details.dna ?? realProject.dna ?? shell.dna,
    workspaceState,
    featureGroups: details.featureGroups ?? realProject.featureGroups ?? shell.featureGroups,
    activeContextPackId,
    starterContextPacks: details.contextPacks ?? shell.starterContextPacks,
    lastSync: realProject.lastSync ?? workspaceState?.updatedAt ?? shell.lastSync,
    updatedAt: realProject.updatedAt ?? workspaceState?.updatedAt ?? shell.updatedAt,
  });
};

export const useProjectDataSource = (activeProjectId?: string) => {
  const [localProjects, setLocalProjects] = useState<Project[]>(() => initialLocalState(
    isRealProjectDataMode,
    () => toProjectArray(readProjectJson<Project[]>(LOCAL_PROJECTS_STORAGE_KEY, [])),
  ));
  const [realProjects, setRealProjects] = useState<Project[]>([]);
  const [realContextPacksByProject, setRealContextPacksByProject] = useState<Record<string, ContextPack[]>>({});
  const [projectDataLoading, setProjectDataLoading] = useState(isRealProjectDataMode);
  const [projectDataError, setProjectDataError] = useState<string>();

  const hydrateProject = useCallback(async (projectId: string) => {
    if (!isRealProjectDataMode || !projectId) return;
    const [projectResult, workspaceResult, dnaResult, featureGroupsResult, contextPacksResult] = await Promise.allSettled([
      realClient.projects.getProject(projectId),
      realClient.workspace.getWorkspaceState(projectId),
      realClient.projectDNA.getProjectDNA(projectId),
      realClient.features.listFeatureGroups(projectId),
      realClient.contextPacks.listContextPacks(projectId),
    ]);
    if (projectResult.status === "rejected") throw projectResult.reason;
    const value = <T,>(result: PromiseSettledResult<{ data: T }>): T | undefined =>
      result.status === "fulfilled" ? result.value.data : undefined;
    setRealProjects((current) => current.map((listedProject) => listedProject.id === projectId
      ? mergeRealProject(value(projectResult) ?? listedProject, {
          workspaceState: value(workspaceResult),
          dna: value(dnaResult),
          featureGroups: value(featureGroupsResult),
          contextPacks: value(contextPacksResult),
        })
      : listedProject));
    const contextPacks = value(contextPacksResult);
    if (contextPacks) setRealContextPacksByProject((current) => ({ ...current, [projectId]: contextPacks }));
    setProjectDataError(undefined);
  }, []);

  const reloadProjectData = useCallback(async () => {
    if (!isRealProjectDataMode) {
      setProjectDataLoading(false);
      setProjectDataError(undefined);
      return;
    }

    setProjectDataLoading(true);
    setProjectDataError(undefined);
    try {
      const listedProjects = toProjectArray((await realClient.projects.listProjects()).data);
      setRealProjects((current) => listedProjects.map((listedProject) => {
        const existing = current.find((project) => project.id === listedProject.id);
        return existing ? mergeRealProject(listedProject, {
          dna: existing.dna,
          workspaceState: existing.workspaceState,
          featureGroups: existing.featureGroups,
          contextPacks: existing.starterContextPacks,
        }) : createRealProjectShell(listedProject);
      }));
    } catch (error) {
      setProjectDataError(error instanceof Error ? error.message : "Real project data could not be loaded.");
    } finally {
      setProjectDataLoading(false);
    }
  }, []);

  useEffect(() => { void reloadProjectData(); }, [reloadProjectData]);
  useEffect(() => {
    if (!activeProjectId) return;
    void hydrateProject(activeProjectId).catch((error) => {
      setProjectDataError(error instanceof Error ? error.message : "Projectdetails konden niet worden geladen.");
    });
  }, [activeProjectId, hydrateProject]);

  const projects = useMemo(() => selectProjectsForMode(
    isRealProjectDataMode,
    toProjectArray(realProjects),
    toProjectArray(localProjects),
    toProjectArray(getProjects()),
  ).map(normalizeProjectRuntime).filter((project) => !isDisposableProject(project)), [localProjects, realProjects]);

  return {
    projects,
    localProjects,
    setLocalProjects,
    setRealProjects,
    setProjectDataError,
    realContextPacksByProject,
    projectDataLoading,
    projectDataError,
    reloadProjectData,
  };
};
