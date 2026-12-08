import type {
  ContextPackSummaryDto,
  CurrentStateSummaryDto,
  ProjectDetailDto,
  ProjectDna,
  ProjectSummaryDto,
  WorkspaceReadDto,
} from "../types/api.js";

const trustNow = "2026-06-04T09:00:00Z";

const widefrogDna: ProjectDna = {
  vision: "Deliver accessible, adaptive media-first workflows with high reliability.",
  goals: [
    "Ship quality features in 2 week cycles",
    "Increase test confidence for authentication and streaming",
    "Track architectural risks before implementation",
  ],
  nonGoals: [
    "No direct platform migration",
    "No cross-region multi-tenancy in phase 1",
  ],
  targetAudience: "Small to medium engineering teams with one release train",
  principles: [
    "Evidence-first decisions",
    "Small, measurable feature changes",
    "No hidden architecture assumptions",
  ],
  successMetrics: [
    {
      metric: "release-cycle-duration",
      target: "<= 14",
      targetValue: 14,
      operator: "<=",
    },
    {
      metric: "regression-rate",
      target: "<2%",
      targetValue: 2,
      operator: "<",
    },
  ],
  maturityStage: "Execution",
  revision: 2,
  updatedAt: trustNow,
};

const nebulaDna: ProjectDna = {
  vision: "Create a secure onboarding toolkit for internal operations teams.",
  goals: [
    "Reduce manual onboarding time by 30%",
    "Keep architecture explicit with documented trust metadata",
  ],
  nonGoals: ["No native mobile app in phase 1"],
  targetAudience: "Operations and product teams in enterprise settings",
  principles: [
    "Policy-driven behavior",
    "Traceable AI output",
    "Minimal accidental complexity",
  ],
  successMetrics: [
    {
      metric: "ticket-resolution-time",
      target: "-25%",
      targetValue: 25,
      operator: ">=",
    },
  ],
  maturityStage: "Definition",
  revision: 1,
  updatedAt: trustNow,
};

export const projectFixtures: ProjectDetailDto[] = [
  {
    id: "widefrog",
    name: "WideFrog",
    description: "Cross-platform streaming service for real-time media teams.",
    health: 92,
    healthStatus: "healthy",
    lastSync: "2026-06-04 09:20",
    domain: "streaming",
    status: "active",
    createdAt: "2026-01-10T09:00:00Z",
    updatedAt: trustNow,
    activeContextPackId: "cp-widefrog-core",
    dna: widefrogDna,
    constitution: {
      id: "const-widefrog-01",
      projectId: "widefrog",
      title: "ProjectBrain Constitution",
      intent: "Keep the project operating system context-first, traceable, and review-gated.",
      rules: [
        "Context first, prompt second.",
        "AI may suggest but not silently mutate truth.",
        "Everything must be traceable.",
        "Features are operational truth.",
        "Do-not-break rules override new feature requests.",
        "Verification before expansion.",
      ],
      updatedAt: trustNow,
      revision: 1,
    },
    constraints: [
      {
        id: "con-wide-01",
        projectId: "widefrog",
        title: "Self-hosted by default",
        description:
          "The product must support local operation without depending on managed cloud services.",
        category: "hosting",
        status: "active",
        intent: "Preserve deployment independence for Unraid and home-lab users.",
      },
      {
        id: "con-wide-02",
        projectId: "widefrog",
        title: "No paid API requirement",
        description:
          "Core workflows must remain useful without mandatory paid AI or SaaS APIs.",
        category: "cost",
        status: "active",
        intent: "Avoid vendor lock-in and surprise operational cost.",
      },
      {
        id: "con-wide-03",
        projectId: "widefrog",
        title: "Local-first where possible",
        description:
          "Project knowledge, context packs and imports should be modelled for local storage first.",
        category: "portability",
        status: "active",
        intent: "Make project memory durable outside any single provider.",
      },
    ],
    principles: [
      {
        id: "pri-wide-01",
        projectId: "widefrog",
        title: "Context first",
        description: "Every AI or Codex task starts from a current context pack.",
        intent: "Reduce prompt drift and missing project history.",
        status: "active",
      },
      {
        id: "pri-wide-02",
        projectId: "widefrog",
        title: "Review before truth",
        description:
          "AI outputs enter the review queue before they affect project truth.",
        intent: "Keep human approval as the boundary between suggestion and state.",
        status: "active",
      },
      {
        id: "pri-wide-03",
        projectId: "widefrog",
        title: "Traceability over speed",
        description:
          "Prefer slower accepted changes with evidence over fast untraceable updates.",
        intent: "Make future context packs trustworthy.",
        status: "active",
      },
    ],
    initiatives: [
      {
        id: "init-wide-reliability",
        projectId: "widefrog",
        title: "Improve Reliability",
        intent: "Make regressions visible before implementation continues.",
        status: "active",
        featureIds: ["f-auth-mfa", "f-auth-social"],
        priority: "important",
      },
      {
        id: "init-wide-ai-ops",
        projectId: "widefrog",
        title: "AI Operations Layer",
        intent:
          "Make Capture, Review, Current State and Codex Task flows visible before backend work resumes.",
        status: "planned",
        featureIds: ["f-auth-mfa"],
        priority: "important",
      },
    ],
    featureGroups: [
      {
        id: "auth",
        name: "Authentication",
        description: "Authentication and identity layer",
        focusArea: "architecture",
        featureIds: ["f-auth-social", "f-auth-mfa"],
      },
    ],
    memoryRules: [
      {
        id: "R-UX-01",
        title: "Primary Action Placement",
        category: "UX",
        scope: "project",
        priority: "High",
        status: "Verified",
      },
      {
        id: "R-SEC-02",
        title: "Global API Error Handling",
        category: "Technical",
        scope: "project",
        priority: "Critical",
        status: "Verified",
      },
    ],
    promptTemplates: [
      {
        id: "tmpl-feature",
        name: "New Feature",
        description: "Generate scaffold for a new feature.",
        icon: "Plus",
      },
      {
        id: "tmpl-bug",
        name: "Fix Bug",
        description: "Create bug-fix task with context.",
        icon: "Bug",
      },
    ],
    workspaceState: {
      projectId: "widefrog",
      activeContextPackId: "cp-widefrog-core",
      primaryObjective: "Stabilize auth and stream experiences before next release.",
      focusAreas: [
        {
          id: "fa-auth",
          title: "Identity and Access",
          purpose: "quality",
          owner: "Alex",
          confidence: 4,
          summary: "Increase trust on auth flow and reduce login regressions.",
          state: "active",
          entities: [
            {
              entityType: "feature",
              entityId: "f-auth-mfa",
              projectId: "widefrog",
              label: "Multi-factor Authentication",
              link: "/projects/widefrog/features/f-auth-mfa",
            },
            {
              entityType: "bug",
              entityId: "B-MFA-01",
              projectId: "widefrog",
              label: "SMS delivery fails on some carriers",
              link: "/projects/widefrog/bugs",
            },
          ],
        },
      ],
      openTasksCount: 1,
      openBugCount: 1,
      activeSection: "workspace",
      updatedAt: trustNow,
      notes: [
        "Auth is primary risk area.",
        "Run AI checks after each auth change.",
      ],
    },
  },
  {
    id: "nebula",
    name: "Nebula Console",
    description: "Operations-first internal console for role-driven onboarding.",
    health: 84,
    healthStatus: "warn",
    lastSync: "2026-06-03 16:10",
    domain: "operations",
    status: "active",
    createdAt: "2026-03-01T10:00:00Z",
    updatedAt: "2026-06-03T16:10:00Z",
    activeContextPackId: "cp-nebula-core",
    dna: nebulaDna,
    constraints: [],
    principles: [],
    initiatives: [],
    featureGroups: [
      {
        id: "onboarding",
        name: "Onboarding",
        description: "Identity and team onboarding modules",
        focusArea: "delivery",
        featureIds: ["f-onboard-flow"],
      },
    ],
    memoryRules: [
      {
        id: "R-NB-01",
        title: "Keep onboarding policy explicit",
        category: "Architecture",
        scope: "project",
        priority: "High",
        status: "Pending",
      },
    ],
    promptTemplates: [
      {
        id: "tmpl-onboard",
        name: "Onboarding Flow",
        description: "Draft onboarding execution plan.",
        icon: "User",
      },
    ],
  },
];

const contextPackSummaries: ContextPackSummaryDto[] = [
  {
    projectId: "widefrog",
    contextPackId: "cp-widefrog-core",
    title: "Core Identity and Streams",
    category: "architecture",
    summary:
      "Authentication and stream modules have the highest evidence value and must stay explicit before adding scope.",
    counts: {
      assumptions: 2,
      constraints: 2,
      evidence: 1,
      features: 2,
      bugs: 1,
      tasks: 1,
      decisions: 1,
      memoryRules: 2,
      risks: 2,
    },
    qualityScore: 88,
    createdAt: "2026-06-03T09:00:00Z",
    updatedAt: trustNow,
  },
  {
    projectId: "nebula",
    contextPackId: "cp-nebula-core",
    title: "Onboarding Policy Baseline",
    category: "quality",
    summary: "Focus on policy traceability and stable onboarding defaults.",
    counts: {
      assumptions: 1,
      constraints: 1,
      evidence: 1,
      features: 1,
      bugs: 0,
      tasks: 0,
      decisions: 0,
      memoryRules: 1,
      risks: 1,
    },
    qualityScore: 61,
    createdAt: "2026-06-02T14:00:00Z",
    updatedAt: "2026-06-03T16:00:00Z",
  },
];

const currentStateSummaries: Record<string, CurrentStateSummaryDto> = {
  widefrog: {
    generatedAt: "2026-06-05T21:45:00Z",
    exists: [
      "Project DNA",
      "Feature Map",
      "Context Packs",
      "Mock Build Journal",
      "Memory Rules",
    ],
    works: [
      "Context-first navigation",
      "Mock evidence display",
      "Workspace focus areas",
    ],
    uncertain: [
      "Final evidence threshold for feature lifecycle",
      "Codex import review mapping",
    ],
    broken: [],
    currentRisks: [
      "AI output could be mistaken for truth without visible review state.",
    ],
    pendingReviewItemIds: ["rq-wide-01", "rq-wide-02"],
    recommendedNextActions: [
      "Run the database smoke suite against the active Tower deployment.",
      "Review stale review queue items before promoting new project truth.",
      "Use Repo Builder and Handoffs to package the next release slice.",
    ],
  },
};

export const toProjectSummary = (
  project: ProjectDetailDto,
): ProjectSummaryDto => ({
  id: project.id,
  name: project.name,
  description: project.description,
  health: project.health,
  healthStatus: project.healthStatus,
  lastSync: project.lastSync,
  domain: project.domain,
  status: project.status,
  createdAt: project.createdAt,
  updatedAt: project.updatedAt,
  activeContextPackId: project.activeContextPackId,
});

export const listProjects = (): ProjectSummaryDto[] =>
  projectFixtures.map(toProjectSummary);

export const findProject = (projectId: string): ProjectDetailDto | undefined =>
  projectFixtures.find((project) => project.id === projectId);

export const findContextPackSummary = (
  projectId: string,
  contextPackId: string,
): ContextPackSummaryDto | undefined =>
  contextPackSummaries.find(
    (contextPack) =>
      contextPack.projectId === projectId &&
      contextPack.contextPackId === contextPackId,
  );

export const getWorkspaceRead = (
  project: ProjectDetailDto,
): WorkspaceReadDto => {
  const focusAreas = project.workspaceState?.focusAreas ?? [];
  const activeContextPackId =
    project.workspaceState?.activeContextPackId ?? project.activeContextPackId;
  const currentStateSummary = currentStateSummaries[project.id];

  return {
    project: toProjectSummary(project),
    dna: project.dna,
    activeFocusAreaId: focusAreas.find((area) => area.state === "active")?.id,
    activeContextPackId,
    focusAreas,
    workspaceState: project.workspaceState,
    currentStateSummary,
    healthSummary: {
      health: project.health,
      healthStatus: project.healthStatus,
      openTasksCount: project.workspaceState?.openTasksCount ?? 0,
      openBugCount: project.workspaceState?.openBugCount ?? 0,
      riskCount:
        activeContextPackId === undefined
          ? 0
          : (findContextPackSummary(project.id, activeContextPackId)?.counts
              .risks ?? 0),
      pendingReviewCount:
        currentStateSummary?.pendingReviewItemIds.length ?? 0,
    },
  };
};
