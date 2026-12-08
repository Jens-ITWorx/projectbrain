import { createMissingError } from "./errors";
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
  ExportPromptRequest,
  FeatureEvidenceLinkRequest,
  GeneratePromptRequest,
  GetAnalysisPipelineStateRequest,
  ImportBuildSummaryRequest,
  ImportFindingReviewRequest,
  ImportRunCreateRequest,
  IncludeKnowledgeInContextPackRequest,
  IncludeMemoryRuleInContextPackRequest,
  LinkEvidenceRequest,
  LinkInsightEntityRequest,
  ListByProjectArgs,
  MarkInsightReviewedRequest,
  MergeFeaturesRequest,
  ProjectDNARequest,
  ProjectInsight,
  RelationshipCreateRequest,
  RelationshipDeleteRequest,
  ReviewSuggestionRequest,
  SavePromptTemplateRequest,
  UpdateContextPackSectionsRequest,
  UpdateFeatureRequest,
  UpdateKnowledgeItemRequest,
  UpdateMemoryRuleRequest,
  UpdateProjectRequest,
  MockPromptTemplateDto,
  ApiResponse,
  ID,
} from "./types";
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
  FocusArea,
} from "@/shared/lib/model";
import {
  mockArchitectures,
  mockBuildHistory,
  mockChecks,
  mockContextPacks,
  mockHeaderNotifications,
  mockImportRuns,
  mockKnowledge,
  mockProjects,
  mockPrompts,
  mockRelationships,
  mockEvidence,
  mockSnapshots,
  mockRegressionMemory,
  mockProjectTimelineActivities,
  mockWorkspaceStates,
} from "@/shared/lib/mock-data";

type TimelineActivity = {
  id: ID;
  type: string;
  title: string;
  description: string;
  time: string;
};

type HeaderNotification = {
  id: ID;
  title: string;
  description: string;
  time: string;
  icon: "info" | "check" | "alert";
  color: string;
};

type ProjectBrainStore = {
  projects: Project[];
  architectureModels: ArchitectureModel[];
  contextPacks: ContextPack[];
  checks: CheckItem[];
  evidence: EvidenceItem[];
  importRuns: ImportRun[];
  knowledge: KnowledgeItem[];
  memoryRules: MemoryRule[];
  prompts: Prompt[];
  promptTemplates: MockPromptTemplateDto[];
  relationships: Relationship[];
  builds: BuildHistoryItem[];
  regressions: RegressionMemory[];
  snapshots: Snapshot[];
  insights: ProjectInsight[];
  timelineActivities: TimelineActivity[];
  headerNotifications: HeaderNotification[];
};

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
const now = () => new Date().toISOString();
const meta = () => ({
  requestId: `req-${Math.random().toString(16).slice(2, 10)}`,
  timestamp: now(),
});
const asResponse = <T,>(data: T): ApiResponse<T> => ({ data, meta: meta() });
const newId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
const toArray = <T,>(value: T[] | undefined): T[] => (Array.isArray(value) ? value : []);

const toSet = <T,>(values: T[]): T[] => [...new Set(values)];

const state: ProjectBrainStore = {
  projects: clone(mockProjects),
  architectureModels: clone(mockArchitectures),
  contextPacks: clone(mockContextPacks),
  checks: clone(mockChecks),
  evidence: clone(mockEvidence),
  importRuns: clone(mockImportRuns),
  knowledge: clone(mockKnowledge),
  memoryRules: clone(mockProjects.flatMap((project) => project.memoryRules ?? [])),
  prompts: clone(mockPrompts),
  promptTemplates: [
    {
      id: "tmpl-feature",
      name: "New Feature",
      description: "Generate a scoped feature implementation plan.",
      icon: "Sparkles",
    },
    {
      id: "tmpl-bug",
      name: "Fix Bug",
      description: "Create a high-signal bug fix action list.",
      icon: "Bug",
    },
  ],
  relationships: clone(mockRelationships),
  builds: clone(mockBuildHistory),
  regressions: clone(mockRegressionMemory),
  snapshots: clone(mockSnapshots),
  insights: [
    {
      id: "in-01",
      projectId: "widefrog",
      title: "Evidence gap in streaming pipeline",
      category: "check",
      route: "/projects/widefrog/checks",
      reviewed: false,
      relatedEntityIds: ["ck-wide-01"],
      createdAt: now(),
      source: "seed",
    },
  ],
  timelineActivities: mockProjectTimelineActivities.map((item) => ({ ...clone(item), id: String(item.id) })),
  headerNotifications: mockHeaderNotifications.map((item) => ({
    ...clone(item),
    id: String(item.id),
    icon: item.icon as HeaderNotification["icon"],
  })),
};

const createDefaultWorkspaceState = (projectId: ID): WorkspaceState => ({
  projectId,
  primaryObjective: "Project workspace baseline",
  focusAreas: [],
  openTasksCount: 0,
  openBugCount: 0,
  activeSection: "workspace",
  updatedAt: now(),
  notes: [],
});

const getProjectWorkspaceState = (project: Project): WorkspaceState =>
  project.workspaceState ?? createDefaultWorkspaceState(project.id);

const resolveProject = (projectId: ID): Project => {
  const project = state.projects.find((item) => item.id === projectId);
  if (!project) throw createMissingError("project", projectId);
  return project;
};

const resolveFeatureById = (project: Project, featureId: ID): Feature | undefined => {
  for (const group of project.featureGroups) {
    const feature = group.features.find((entry) => entry.id === featureId);
    if (feature) return feature;
  }
  return undefined;
};

const resolveFeature = (project: Project, featureId: ID) => {
  for (const group of project.featureGroups) {
    const index = group.features.findIndex((item) => item.id === featureId);
    if (index >= 0) return { group, index, feature: group.features[index] as Feature };
  }
  return undefined;
};

const getProjectFeatures = (project: Project): Feature[] => project.featureGroups.flatMap((group) => group.features);

const resolveContextPack = (projectId: ID, contextPackId: ID): ContextPack => {
  const pack = state.contextPacks.find((item) => item.id === contextPackId && item.projectId === projectId);
  if (!pack) throw createMissingError("context-pack", contextPackId);
  return pack;
};

const replaceProject = (project: Project) => {
  const index = state.projects.findIndex((item) => item.id === project.id);
  if (index >= 0) state.projects[index] = clone(project);
};

const buildPromptTextFromPack = (pack: ContextPack, request: GeneratePromptRequest, project: Project) => {
  return [
    `## Project: ${project.name}`,
    `## Focus: ${request.focusAreaId ? `Focus area ${request.focusAreaId}` : request.featureId ? `Feature ${request.featureId}` : "Workspace active context"}`,
    "",
    "## Source context pack",
    `- title: ${pack.title}`,
    `- category: ${pack.category}`,
    `- source: ${pack.trust.source}`,
    `- confidence: ${pack.trust.confidence}%`,
    "",
    "## DNA",
    `- Vision: ${pack.dna.vision}`,
    `- Goals: ${pack.dna.goals.join(", ")}`,
    `- Non-goals: ${pack.dna.nonGoals.join(", ")}`,
    `- Target audience: ${pack.dna.targetAudience}`,
    `- Maturity: ${pack.dna.maturityStage}`,
    "",
    "## Build target",
    `- Target tool: ${request.targetTool || "agent-review"}`,
    `- Persona: ${request.persona || "delivery-engineer"}`,
    `- Objective: ${request.objective || "Execute from context pack"}`,
    "",
    "## Constraints",
    ...(pack.constraints ?? []).map((item) => `- ${item}`),
    "",
    "## Included assumptions",
    ...(pack.assumptions ?? []).map((item) => `- ${item}`),
    "",
    `## Expected output`,
    pack.summary,
  ].join("\n");
};

export const mockClient = {
  projects: {
    listProjects: () => asResponse(clone(state.projects)),
    getProject: ({ projectId }: ListByProjectArgs) => {
      const project = resolveProject(projectId);
      return asResponse(clone(project));
    },
    createProject: (request: CreateProjectRequest) => {
      const setup = request.setupState;
      const projectId = request.id || newId("project");
      const project: Project = {
        ...setup,
        id: projectId,
        name: request.name,
        description: request.description,
        health: 100,
        healthStatus: "healthy",
        lastSync: now(),
        domain: request.domain || "general",
        status: "active",
        createdAt: now(),
        updatedAt: now(),
        featureGroups: setup?.featureGroups ?? [],
        memoryRules: setup?.memoryRules ?? [],
        promptTemplates: setup?.promptTemplates ?? [],
        dna: request.dna ?? setup?.dna ?? {
          vision: request.primaryGoal || request.description || "Project goals and constraints are defined by the team.",
          goals: request.primaryGoal ? [request.primaryGoal] : [],
          nonGoals: [],
          targetAudience: request.targetAudience || "Delivery teams",
          principles: [],
          successMetrics: [],
          maturityStage: "Discovery",
          revision: 1,
          updatedAt: now(),
        },
        workspaceState: setup?.workspaceState ?? createDefaultWorkspaceState(projectId),
      };
      state.projects = [project, ...state.projects];
      return asResponse(clone(project));
    },
    updateProject: ({ projectId, ...payload }: { projectId: ID } & UpdateProjectRequest) => {
      const project = resolveProject(projectId);
      const next = { ...project, ...payload, id: project.id, updatedAt: now() } as Project;
      replaceProject(next);
      return asResponse(clone(next));
    },
    archiveProject: ({ projectId }) => {
      const project = resolveProject(projectId);
      project.status = "archived";
      project.updatedAt = now();
      replaceProject(project);
      return asResponse({ ok: true });
    },
  },
  workspace: {
    getWorkspaceState: ({ projectId }) => asResponse(clone(getProjectWorkspaceState(resolveProject(projectId)))),
    updateActiveFocusArea: (request: ActiveFocusAreaRequest) => {
      const project = resolveProject(request.projectId);
      const workspace = getProjectWorkspaceState(project);
      const currentFocusAreas = clone(workspace.focusAreas);
      let found = false;
      if (request.focusAreaId) {
        workspace.focusAreas = currentFocusAreas.map((focus) => ({
          ...focus,
          state: focus.id === request.focusAreaId ? "active" : "watch",
        }));
        if (!workspace.focusAreas.some((focus) => focus.id === request.focusAreaId) && request.focusArea) {
          workspace.focusAreas.push({
            ...request.focusArea,
            state: "active",
          });
          found = true;
        }
      } else if (request.focusArea) {
        workspace.focusAreas = [...workspace.focusAreas, { ...request.focusArea, state: "active" }];
        found = true;
      }
      if (request.focusAreaId && !request.focusArea && workspace.focusAreas.every((entry) => entry.id !== request.focusAreaId)) {
        found = false;
      }
      if (found || request.focusAreaId || request.focusArea) {
        workspace.updatedAt = now();
      }
      workspace.activeSection = "workspace";
      project.workspaceState = workspace;
      replaceProject(project);
      return asResponse(clone(workspace));
    },
    updateActiveContextPack: (request: ActiveContextPackRequest) => {
      const project = resolveProject(request.projectId);
      const activePack = resolveContextPack(project.id, request.contextPackId);
      project.activeContextPackId = activePack.id;
      const workspace = getProjectWorkspaceState(project);
      workspace.activeContextPackId = activePack.id;
      workspace.updatedAt = now();
      project.workspaceState = workspace;
      replaceProject(project);
      return asResponse(clone(workspace));
    },
  },
  projectDNA: {
    getProjectDNA: ({ projectId }) => asResponse(clone(resolveProject(projectId).dna)),
    updateProjectDNA: ({ projectId, dna }: ProjectDNARequest) => {
      const project = resolveProject(projectId);
      project.dna = clone(dna) as ProjectDNA;
      project.dna.updatedAt = now();
      project.updatedAt = now();
      replaceProject(project);
      return asResponse(clone(project.dna));
    },
  },
  features: {
    listFeatureGroups: ({ projectId }) => asResponse(clone(resolveProject(projectId).featureGroups)),
    listFeatures: ({ projectId }) => asResponse(clone(getProjectFeatures(resolveProject(projectId)))),
    getFeature: ({ projectId, featureId }) => {
      const project = resolveProject(projectId);
      const feature = getProjectFeatures(project).find((entry) => entry.id === featureId);
      if (!feature) throw createMissingError("feature", featureId);
      return asResponse(clone(feature));
    },
    createFeatureGroup: (request: CreateFeatureGroupRequest) => {
      const project = resolveProject(request.projectId);
      const group: FeatureGroup = {
        id: newId("fg"),
        name: request.name,
        description: request.description,
        focusArea: "delivery",
        features: [],
      };
      project.featureGroups = [...project.featureGroups, group];
      replaceProject(project);
      return asResponse(clone(group));
    },
    createFeature: (request: CreateFeatureRequest) => {
      const project = resolveProject(request.projectId);
      const group = project.featureGroups.find((item) => item.id === request.featureGroupId);
      if (!group) throw createMissingError("feature-group", request.featureGroupId);
      const feature: Feature = {
        id: newId("feature"),
        name: request.name,
        description: request.description,
        status: request.status || "Todo",
        confidence: 90,
        health: 90,
        bugs: [],
        tasks: [],
        decisions: [],
        codeEvidence: [],
        aiSuggestions: [],
        trust: {
          source: "manual",
          confidence: 90,
          evidence: [],
          lastChecked: now(),
          approvalState: "pending",
        },
      };
      group.features = [...group.features, feature];
      replaceProject(project);
      return asResponse(clone(feature));
    },
    updateFeature: ({ projectId, featureId, ...payload }: UpdateFeatureRequest) => {
      const project = resolveProject(projectId);
      const resolved = resolveFeature(project, featureId);
      if (!resolved) throw createMissingError("feature", featureId);
      resolved.group.features[resolved.index] = {
        ...resolved.feature,
        ...(payload as Partial<Omit<Feature, "id">>),
        id: featureId,
      };
      replaceProject(project);
      return asResponse(clone(resolved.group.features[resolved.index]));
    },
    splitFeature: (request: { projectId: ID; featureId: ID; splitToA: ID; splitToB: ID; splitNote: string }) => {
      const project = resolveProject(request.projectId);
      const resolved = resolveFeature(project, request.featureId);
      if (!resolved) throw createMissingError("feature", request.featureId);
      const splitA: Feature = {
        ...resolved.feature,
        id: request.splitToA || newId("feature"),
        name: `${resolved.feature.name} (A)`,
        description: `${resolved.feature.description} - ${request.splitNote}`,
      };
      const splitB: Feature = {
        ...resolved.feature,
        id: request.splitToB || newId("feature"),
        name: `${resolved.feature.name} (B)`,
        description: `${resolved.feature.description} - ${request.splitNote}`,
      };
      resolved.group.features = resolved.group.features.filter((feature) => feature.id !== request.featureId);
      resolved.group.features.push(splitA, splitB);
      replaceProject(project);
      return asResponse({ firstFeature: splitA, secondFeature: splitB });
    },
    mergeFeatures: (request: MergeFeaturesRequest) => {
      const project = resolveProject(request.projectId);
      const features = getProjectFeatures(project);
      const targets = features.filter((feature) => request.sourceFeatureIds.includes(feature.id));
      if (targets.length === 0) throw createMissingError("features", request.sourceFeatureIds.join(","));
      const merged: Feature = {
        ...targets[0],
        id: request.targetFeatureId || targets[0].id,
        name: `Merged: ${targets.map((feature) => feature.name).join(" + ")}`,
        description: `Merged ${targets.length} features`,
        confidence: Math.round(targets.reduce((sum, feature) => sum + feature.confidence, 0) / targets.length),
      };
      for (const group of project.featureGroups) {
        group.features = group.features.filter((feature) => !request.sourceFeatureIds.includes(feature.id));
      }
      const host = project.featureGroups[0] || {
        id: newId("fg"),
        name: "Merged",
        features: [],
      };
      if (!project.featureGroups.includes(host)) {
        project.featureGroups = [host, ...project.featureGroups];
      }
      host.features = [...host.features, merged];
      replaceProject(project);
      return asResponse(clone(merged));
    },
    linkEvidence: ({ featureId, evidenceId }: FeatureEvidenceLinkRequest) => {
      const feature = state.projects
        .flatMap((project) => getProjectFeatures(project))
        .find((entry) => entry.id === featureId);
      if (!feature) throw createMissingError("feature", featureId);
      if (!state.evidence.some((item) => item.id === evidenceId)) {
        throw createMissingError("evidence", evidenceId);
      }
      feature.codeEvidence = [
        ...feature.codeEvidence,
        {
          file: `/feature/${featureId}`,
          lines: "n/a",
          type: "Logic",
          link: `/projects/${feature.id}`,
        },
      ];
      return asResponse({ ok: true });
    },
    markForReview: ({ projectId, featureId, reviewed }) => {
      const project = resolveProject(projectId);
      const resolved = resolveFeature(project, featureId);
      if (!resolved) throw createMissingError("feature", featureId);
      resolved.feature.trust.approvalState = reviewed ? "approved" : "pending";
      resolved.feature.trust.lastChecked = now();
      replaceProject(project);
      return asResponse({ ok: true });
    },
  },
  architecture: {
    getArchitectureModel: ({ projectId }) => {
      const project = resolveProject(projectId);
      const model = state.architectureModels.find((entry) => entry.projectId === project.id);
      if (!model) {
        throw createMissingError("architecture", projectId);
      }
      return asResponse(clone(model));
    },
    updateArchitectureNotes: ({ projectId, architectureNotes }: ArchitectureNotesUpdateRequest) => {
      const model = state.architectureModels.find((entry) => entry.projectId === projectId);
      if (!model) throw createMissingError("architecture", projectId);
      model.recommendations = [...toArray(architectureNotes)];
      model.lastUpdated = now();
      return asResponse(clone(model));
    },
  },
  imports: {
    listImportRuns: ({ projectId }) =>
      asResponse(clone(state.importRuns.filter((entry) => entry.projectId === projectId))),
    createImportRun: (request: ImportRunCreateRequest) => {
      const run: ImportRun = {
        id: newId("import"),
        projectId: request.projectId,
        createdAt: now(),
        architectureFirstPipeline: request.architectureFirstPipeline,
        ingressSummary: request.ingressSummary,
        status: "done",
        architectureModelId: newId("arch"),
        findings: request.findings,
        trust: {
          source: "mock",
          confidence: 94,
          evidence: [{ id: newId("evidence"), type: "import", refId: newId("e"), label: "mock import" }],
          lastChecked: now(),
          approvalState: "approved",
        },
      };
      state.importRuns = [run, ...state.importRuns];
      return asResponse(clone(run));
    },
    getImportRun: ({ projectId, importRunId }) => {
      const run = state.importRuns.find((entry) => entry.projectId === projectId && entry.id === importRunId);
      if (!run) throw createMissingError("import-run", importRunId);
      return asResponse(clone(run));
    },
    getAnalysisPipelineState: ({ projectId, importRunId }: GetAnalysisPipelineStateRequest) => {
      const importRun = importRunId
        ? state.importRuns.find((entry) => entry.id === importRunId && entry.projectId === projectId)
        : state.importRuns.find((entry) => entry.projectId === projectId);
      const checks = state.checks.filter((entry) => entry.projectId === projectId);
      return asResponse({
        projectId,
        importRun: importRun ? clone(importRun) : undefined,
        architecture: importRun?.architectureModelId
          ? state.architectureModels.find((entry) => entry.id === importRun.architectureModelId)
          : state.architectureModels.find((entry) => entry.projectId === projectId),
        checks,
        status: importRun?.status || (checks.length ? "ready" : "missing"),
        detail: importRun
          ? `Import run ${importRun.id} in state ${importRun.status}`
          : checks.length
            ? "Checks available. Import model missing."
            : "No import input yet.",
      } as AnalysisState);
    },
    reviewImportFinding: ({ projectId, importRunId, findingId, status }: ImportFindingReviewRequest) => {
      const run = state.importRuns.find((entry) => entry.projectId === projectId && entry.id === importRunId);
      if (!run) throw createMissingError("import-run", importRunId);
      run.findings.suggestions = run.findings.suggestions.filter((entry) => entry !== findingId);
      run.trust.approvalState = status === "reviewed" ? "approved" : "pending";
      return asResponse({ ok: true });
    },
  },
  checks: {
    listChecks: ({ projectId }) => asResponse(clone(state.checks.filter((entry) => entry.projectId === projectId))),
    getCheckRun: ({ projectId, checkId }) => {
      const check = state.checks.find((entry) => entry.projectId === projectId && entry.id === checkId);
      if (!check) throw createMissingError("check", checkId);
      return asResponse(clone(check));
    },
    reviewSuggestion: (request: ReviewSuggestionRequest) => {
      const check = state.checks.find((entry) => entry.projectId === request.projectId && entry.id === request.sourceId);
      if (!check) throw createMissingError("check", request.sourceId);
      check.status = request.reviewStatus === "accepted" ? "resolved" : "open";
      check.trust.approvalState = request.reviewStatus === "accepted" ? "approved" : "pending";
      return asResponse({ ok: true });
    },
    convertSuggestionToBugTaskRuleDecision: (request: ConvertSuggestionRequest) => {
      const project = resolveProject(request.projectId);
      const check = state.checks.find((entry) => entry.projectId === request.projectId && entry.id === request.sourceId);
      if (!check) throw createMissingError("check", request.sourceId);
      const feature = getProjectFeatures(project)[0];
      if (!feature) throw createMissingError("feature", "missing");

      if (request.targetType === "bug") {
        feature.bugs = [
          ...feature.bugs,
          {
            id: newId("bug"),
            title: check.title,
            priority: "Medium",
            status: "Open",
            reporter: "mock",
            feature: feature.id,
          },
        ];
      }
      if (request.targetType === "task") {
        feature.tasks = [
          ...feature.tasks,
          {
            id: newId("task"),
            title: check.title,
            priority: "Medium",
            status: "Todo",
            dueDate: now(),
            feature: feature.id,
          },
        ];
      }
      if (request.targetType === "rule") {
        const rule: MemoryRule = {
          scope: "project",
          id: newId("rule"),
          category: "Technical",
          title: check.title,
          description: check.detail,
          priority: "High",
          status: "Pending",
          impact: "Maintainability",
          trust: {
            source: "conversion",
            confidence: 84,
            evidence: [],
            lastChecked: now(),
            approvalState: "approved",
          },
        };
        state.memoryRules = [rule, ...state.memoryRules];
      }
      if (request.targetType === "decision") {
        feature.decisions = [
          ...feature.decisions,
          {
            id: newId("decision"),
            title: check.title,
            author: "mock",
            date: now(),
            status: "Accepted",
            context: check.detail,
            feature: feature.id,
          },
        ];
      }
      return asResponse({ ok: true });
    },
  },
  evidence: {
    listEvidence: ({ projectId }) => {
      const project = resolveProject(projectId);
      const featureIds = getProjectFeatures(project).map((feature) => feature.id);
      return asResponse(
        clone(
          state.evidence.filter(
            (entry) =>
              entry.linkedEntity.id === project.id ||
              featureIds.includes(entry.linkedEntity.id) ||
              entry.linkedEntity.type === "context-pack" ||
              Boolean(entry.route?.includes(`/projects/${project.id}/`)),
          ),
        ),
      );
    },
    getEvidence: ({ evidenceId }: { evidenceId: ID }) => {
      const entry = state.evidence.find((item) => item.id === evidenceId);
      if (!entry) throw createMissingError("evidence", evidenceId);
      return asResponse(clone(entry));
    },
    linkEvidenceToEntity: (request: LinkEvidenceRequest) => {
      const entry = state.evidence.find((item) => item.id === request.evidenceId);
      if (!entry) throw createMissingError("evidence", request.evidenceId);
      entry.linkedEntity = {
        type: request.entityType,
        id: request.entityId,
        label: entry.linkedEntity.label,
      };
      return asResponse({ ok: true });
    },
  },
  knowledge: {
    listKnowledge: ({ projectId }) => asResponse(clone(state.knowledge.filter((item) => item.projectId === projectId))),
    createKnowledgeItem: (request: CreateKnowledgeItemRequest) => {
      const item: KnowledgeItem = {
        id: request.id || newId("knowledge"),
        projectId: request.projectId,
        title: request.title,
        summary: request.summary,
        tags: request.tags || [],
        category: request.category || "AI notes",
        confidence: request.confidence || 80,
        source: request.source || "mock",
        lastUpdated: now(),
        relatedFeatureIds: request.relatedFeatureIds || [],
        relatedContextPackIds: request.relatedContextPackIds || [],
        includeInContextPacks: request.includeInContextPacks || [],
        trust: request.trust || {
          source: request.source || "mock",
          confidence: request.confidence || 80,
          evidence: [],
          lastChecked: now(),
          approvalState: "pending",
        },
      };
      state.knowledge = [item, ...state.knowledge];
      return asResponse(clone(item));
    },
    updateKnowledgeItem: ({ knowledgeId, changes }) => {
      const item = state.knowledge.find((entry) => entry.id === knowledgeId);
      if (!item) throw createMissingError("knowledge", knowledgeId);
      Object.assign(item, changes);
      item.lastUpdated = now();
      return asResponse(clone(item));
    },
    includeKnowledgeInContextPack: ({ knowledgeId, contextPackId }: IncludeKnowledgeInContextPackRequest) => {
      const item = state.knowledge.find((entry) => entry.id === knowledgeId);
      const pack = state.contextPacks.find((entry) => entry.id === contextPackId);
      if (!item) throw createMissingError("knowledge", knowledgeId);
      if (!pack) throw createMissingError("context-pack", contextPackId);
      item.relatedContextPackIds = toSet([...(item.relatedContextPackIds || []), contextPackId]);
      pack.featureIds = toSet([...(pack.featureIds || []), ...toArray(item.relatedFeatureIds)]);
      return asResponse({ ok: true });
    },
  },
  memory: {
    listMemoryRules: ({ projectId }) => {
      const project = resolveProject(projectId);
      const featureIds = new Set(getProjectFeatures(project).map((entry) => entry.id));
      return asResponse(
        clone(
          state.memoryRules.filter(
            (entry) => entry.scope === "project" || (entry.linkedFeatureIds ?? []).some((id) => featureIds.has(id)),
          ),
        ),
      );
    },
    createMemoryRule: (request: CreateMemoryRuleRequest) => {
      const rule: MemoryRule = {
        scope: request.scope || "project",
        id: request.id || newId("rule"),
        category: request.category || "Technical",
        title: request.title,
        description: request.description,
        priority: request.priority || "Medium",
        status: request.status || "Pending",
        impact: request.impact || "Maintainability",
        severity: request.severity,
        linkedFeatureIds: request.linkedFeatureIds || [],
        includeInContextPacks: request.includeInContextPacks || [],
        trust: request.trust || {
          source: request.scope || "mock",
          confidence: 80,
          evidence: [],
          lastChecked: now(),
          approvalState: "pending",
        },
      };
      state.memoryRules = [rule, ...state.memoryRules];
      return asResponse(clone(rule));
    },
    updateMemoryRule: ({ memoryRuleId, changes }) => {
      const rule = state.memoryRules.find((entry) => entry.id === memoryRuleId);
      if (!rule) throw createMissingError("memory-rule", memoryRuleId);
      Object.assign(rule, changes);
      return asResponse(clone(rule));
    },
    includeRuleInContextPack: ({ memoryRuleId, contextPackId }: IncludeMemoryRuleInContextPackRequest) => {
      const rule = state.memoryRules.find((entry) => entry.id === memoryRuleId);
      const pack = state.contextPacks.find((entry) => entry.id === contextPackId);
      if (!rule) throw createMissingError("memory-rule", memoryRuleId);
      if (!pack) throw createMissingError("context-pack", contextPackId);
      rule.includeInContextPacks = toSet([...(rule.includeInContextPacks || []), contextPackId]);
      pack.memoryRuleIds = toSet([...(pack.memoryRuleIds || []), memoryRuleId]);
      return asResponse({ ok: true });
    },
  },
  contextPacks: {
    listContextPacks: ({ projectId }) => asResponse(clone(state.contextPacks.filter((entry) => entry.projectId === projectId))),
    getContextPack: ({ contextPackId }) => {
      const pack = state.contextPacks.find((entry) => entry.id === contextPackId);
      if (!pack) throw createMissingError("context-pack", contextPackId);
      return asResponse(clone(pack));
    },
    createContextPackFromWorkspace: (request: CreateContextPackFromWorkspaceRequest) => {
      const project = resolveProject(request.projectId);
      const activeWorkspace = getProjectWorkspaceState(project);
      const relevantFeatureIds =
        request.source === "focus" && request.focusAreaId
          ? activeWorkspace.focusAreas.find((entry) => entry.id === request.focusAreaId)?.entities
              .filter((entry) => entry.entityType === "feature")
              .map((entry) => entry.entityId) ?? []
          : request.source === "feature" && request.featureId
            ? [request.featureId]
            : [];
      const features = getProjectFeatures(project);
      const basePack: ContextPack = {
        id: newId("cp"),
        projectId: request.projectId,
        title: `Context pack (${request.source})`,
        category: request.source === "check" ? "risk" : "feature",
        dna: clone(project.dna),
        summary: `${request.source} context pack created from mock workspace`,
        assumptions: ["No real backend yet; generated from local state."],
        constraints: ["Keep trust metadata in sync"],
        evidence: features.flatMap((feature) =>
          feature.codeEvidence.map((evidence) => ({
            id: newId("evidence"),
            type: "artifact",
            refId: feature.id,
            label: evidence.file,
          })),
        ),
        signals: [],
        featureIds: relevantFeatureIds.length ? relevantFeatureIds : features.slice(0, 2).map((feature) => feature.id),
        architectureNotes: ["Starter architecture notes are mock placeholders."],
        regressions: [],
        risks: [],
        trust: {
          source: "mock",
          confidence: 84,
          evidence: [],
          lastChecked: now(),
          approvalState: "pending",
        },
        generatedBy: "user",
        createdAt: now(),
        updatedAt: now(),
      };
      state.contextPacks = [basePack, ...state.contextPacks];
      project.activeContextPackId = basePack.id;
      project.workspaceState = { ...activeWorkspace, activeContextPackId: basePack.id };
      replaceProject(project);
      return asResponse(clone(basePack));
    },
    setActiveContextPack: ({ projectId, contextPackId }: ActiveContextPackRequest) => {
      return mockClient.workspace.updateActiveContextPack({ projectId, contextPackId });
    },
    updateContextPackSections: ({ contextPackId, sections }: UpdateContextPackSectionsRequest) => {
      const pack = state.contextPacks.find((entry) => entry.id === contextPackId);
      if (!pack) throw createMissingError("context-pack", contextPackId);
      pack.featureIds = toSet([...(pack.featureIds ?? []), ...(sections.featureIds ?? [])]);
      pack.bugIds = toSet([...(pack.bugIds ?? []), ...(sections.bugIds ?? [])]);
      pack.taskIds = toSet([...(pack.taskIds ?? []), ...(sections.taskIds ?? [])]);
      pack.decisionIds = toSet([...(pack.decisionIds ?? []), ...(sections.decisionIds ?? [])]);
      pack.memoryRuleIds = toSet([...(pack.memoryRuleIds ?? []), ...(sections.memoryRuleIds ?? [])]);
      pack.risks = toArray(sections.riskNotes);
      pack.regressions = toArray(sections.regressions);
      pack.architectureNotes = toArray(sections.architectureNotes);
      pack.updatedAt = now();
      return asResponse(clone(pack));
    },
    exportContextPack: ({ projectId, contextPackId }) => {
      const pack = state.contextPacks.find((entry) => entry.projectId === projectId && entry.id === contextPackId);
      if (!pack) throw createMissingError("context-pack", contextPackId);
      return asResponse({
        ok: true,
        data: JSON.stringify(pack, null, 2),
      });
    },
  },
  prompts: {
    generatePromptFromContextPack: (request: GeneratePromptRequest) => {
      const project = resolveProject(request.projectId);
      const pack = resolveContextPack(project.id, request.contextPackId);
      const text = buildPromptTextFromPack(pack, request, project);
      const result = {
        promptId: newId("prompt"),
        generatedText: text,
        templateId: "tmpl-feature",
      };
      return asResponse(result);
    },
    savePromptTemplate: (request: SavePromptTemplateRequest) => {
      const template = {
        id: newId("tmpl"),
        name: request.name,
        description: request.description,
        icon: request.icon,
      };
      state.promptTemplates = [template, ...state.promptTemplates];
      return asResponse(template);
    },
    exportPrompt: ({ promptId, format }: ExportPromptRequest) => {
      const prompt = state.prompts.find((entry) => entry.id === promptId);
      if (!prompt) throw createMissingError("prompt", promptId);
      return asResponse({
        format: format || "md",
        prompt: `${prompt.title}\n\n${prompt.template}\n`,
      });
    },
  },
  buildJournal: {
    listBuildRuns: ({ projectId }) => asResponse(clone(state.builds.filter((entry) => entry.projectId === projectId))),
    createBuildEntry: (request: CreateBuildEntryRequest) => {
      const entry: BuildHistoryItem = {
        id: newId("build"),
        projectId: request.projectId,
        buildNumber: `b-${Math.random().toString(10).slice(2, 7)}`,
        agent: "mock",
        goal: request.goal,
        targetTool: request.targetTool,
        persona: request.persona,
        expectedOutput: request.expectedOutput,
        filesChanged: [],
        validationResult: "pass",
        regressionsIntroduced: [],
        lessonsLearned: [],
        source: "mock",
        summary: request.expectedOutput,
        status: "success",
        trust: {
          source: "mock",
          confidence: 90,
          evidence: [],
          lastChecked: now(),
          approvalState: "approved",
        },
        createdAt: now(),
      };
      state.builds = [entry, ...state.builds];
      return asResponse(clone(entry));
    },
    importBuildSummary: (request: ImportBuildSummaryRequest) => {
      const item: BuildHistoryItem = {
        id: request.buildId || newId("build"),
        projectId: request.projectId,
        buildNumber: `b-${Math.random().toString(10).slice(2, 7)}`,
        agent: "importer",
        goal: "Imported summary",
        targetTool: "agent-review",
        persona: "delivery-engineer",
        expectedOutput: "Carry forward context",
        promptContextPackId: request.buildId,
        filesChanged: [],
        validationResult: "pass",
        regressionsIntroduced: [],
        lessonsLearned: [request.summary],
        source: "import",
        summary: request.summary,
        status: "success",
        createdAt: now(),
        trust: {
          source: "mock-import",
          confidence: 90,
          evidence: [],
          lastChecked: now(),
          approvalState: "approved",
        },
      };
      state.builds = [item, ...state.builds];
      return asResponse(clone(item));
    },
    extractLessonsMockBoundary: ({ projectId }) => {
      const lessons = state.builds
        .filter((entry) => entry.projectId === projectId)
        .flatMap((entry) => entry.lessonsLearned);
      return asResponse({ lessons });
    },
  },
  regressions: {
    listRegressions: ({ projectId }) => asResponse(clone(state.regressions.filter((entry) => entry.projectId === projectId))),
    createRegressionMemory: (request: CreateRegressionMemoryRequest) => {
      const item: RegressionMemory = {
        id: request.id || newId("regression"),
        projectId: request.projectId,
        title: request.title,
        affectedFeatureIds: request.affectedFeatureIds,
        firstSeen: request.firstSeen || now(),
        timesOccurred: 1,
        typicalCause: request.typicalCause,
        preventionRule: "manual review",
        linkedBuildIds: [],
        status: "active",
        includeInContextPacks: [],
        trust: request.trust || {
          source: "mock",
          confidence: 88,
          evidence: [],
          lastChecked: now(),
          approvalState: "pending",
        },
      };
      state.regressions = [item, ...state.regressions];
      return asResponse(clone(item));
    },
    convertRegressionToDoNotBreakRule: ({ projectId, regressionId }) => {
      const regression = state.regressions.find((entry) => entry.id === regressionId && entry.projectId === projectId);
      if (!regression) throw createMissingError("regression", regressionId);
      state.memoryRules = [
        ...state.memoryRules,
        {
          scope: "project",
          id: newId("rule"),
          category: "Do Not Break",
          title: `Do Not Break: ${regression.title}`,
          description: `Auto-converted from regression ${regression.id}`,
          priority: "High",
          status: "Pending",
          impact: "Maintainability",
          trust: regression.trust ?? {
            source: "regression",
            confidence: 90,
            evidence: [],
            lastChecked: now(),
            approvalState: "pending",
          },
        },
      ];
      return asResponse({ ok: true });
    },
  },
  snapshots: {
    listSnapshots: ({ projectId }) => asResponse(clone(state.snapshots.filter((entry) => entry.projectId === projectId))),
    getSnapshot: ({ projectId, snapshotId }) => {
      const snapshot = state.snapshots.find((entry) => entry.projectId === projectId && entry.id === snapshotId);
      if (!snapshot) throw createMissingError("snapshot", snapshotId);
      return asResponse(clone(snapshot));
    },
    createSnapshot: (request: CreateSnapshotRequest) => {
      const snapshot: Snapshot = {
        id: newId("snapshot"),
        projectId: request.projectId,
        timestamp: now(),
        sourceRun: "manual",
        itemsAdded: request.itemsAdded ?? [],
        itemsRemoved: request.itemsRemoved ?? [],
        diffs: [],
        keyRisks: request.keyRisks ?? [],
        summary: request.summary,
      };
      state.snapshots = [snapshot, ...state.snapshots];
      return asResponse(clone(snapshot));
    },
    compareSnapshots: ({ projectId, leftSnapshotId, rightSnapshotId }) => {
      const left = state.snapshots.find((entry) => entry.id === leftSnapshotId && entry.projectId === projectId);
      const right = state.snapshots.find((entry) => entry.id === rightSnapshotId && entry.projectId === projectId);
      if (!left || !right) throw createMissingError("snapshot", `${leftSnapshotId},${rightSnapshotId}`);
      const added = toSet([...left.itemsAdded, ...right.itemsRemoved]);
      const removed = toSet([...left.itemsRemoved, ...right.itemsAdded]);
      return asResponse({
        projectId,
        leftSnapshotId,
        rightSnapshotId,
        sectionCount: toArray(left.diffs).length + toArray(right.diffs).length,
        conflictCount: Math.abs(added.length - removed.length),
        added,
        removed,
      });
    },
  },
  insights: {
    listInsights: ({ projectId }) => asResponse(clone(state.insights.filter((entry) => entry.projectId === projectId))),
    markInsightReviewed: (request: MarkInsightReviewedRequest) => {
      const insight = state.insights.find((entry) => entry.id === request.insightId);
      if (!insight) throw createMissingError("insight", request.insightId);
      insight.reviewed = request.reviewed;
      return asResponse({ ok: true });
    },
    linkInsightToEntity: (request: LinkInsightEntityRequest) => {
      const insight = state.insights.find((entry) => entry.id === request.insightId);
      if (!insight) throw createMissingError("insight", request.insightId);
      insight.relatedEntityIds = toSet([...(insight.relatedEntityIds || []), request.entityId]);
      return asResponse({ ok: true });
    },
  },
  relationships: {
    listRelationships: (_request: { projectId: ID }) => asResponse(clone(state.relationships)),
    createRelationship: (request: RelationshipCreateRequest) => {
      const relationship: Relationship = {
        id: request.id || newId("rel"),
        from: request.from,
        to: request.to,
        type: request.type,
        rationale: request.rationale,
        strength: request.strength || 3,
        createdAt: now(),
        source: "user",
        confidence: request.confidence || 3,
      };
      state.relationships = [relationship, ...state.relationships];
      return asResponse(clone(relationship));
    },
    deleteRelationship: (request: RelationshipDeleteRequest) => {
      state.relationships = state.relationships.filter((entry) => entry.id !== request.relationshipId);
      return asResponse({ ok: true });
    },
  },
  promptsTemplates: {
    listPromptTemplates: ({ projectId }) =>
      asResponse(
        clone(
          state.promptTemplates.filter((entry) => !entry.id.startsWith("project:") || !projectId || typeof projectId !== "string"),
        ),
      ),
    createPromptTemplate: (request: SavePromptTemplateRequest) => {
      const created = {
        id: newId("tmpl"),
        name: request.name,
        description: request.description,
        icon: request.icon,
      };
      state.promptTemplates = [created, ...state.promptTemplates];
      return asResponse(created);
    },
  },
  requestIdMeta: {
    list: () => asResponse({ requestId: newId("request"), timestamp: now() }),
  },
  ui: {
    listTimelineActivities: () => asResponse(clone(state.timelineActivities)),
    listHeaderNotifications: () => asResponse(clone(state.headerNotifications)),
  },
  debug: {
    workspaceStates: () => asResponse(clone(mockWorkspaceStates)),
  },
};

export type MockClient = typeof mockClient;
export type MockClientProjectSummary = Pick<Project, "id" | "name" | "status" | "activeContextPackId">;
