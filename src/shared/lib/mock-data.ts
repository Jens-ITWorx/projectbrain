import type {
  ID,
  Project,
  Feature,
  FeatureGroup,
  Bug,
  Task,
  Decision,
  MemoryRule,
  PromptTemplate,
  AISuggestion,
  ProjectDNA,
  TrustMetadata,
  ContextPack,
  Prompt,
  ArchitectureModel,
  Relationship,
  Snapshot,
  CheckItem,
  ImportRun,
  EvidenceItem,
  KnowledgeItem,
  BuildHistoryItem,
  RegressionMemory,
  WorkspaceState,
  EntityReference,
  ProjectConstitution,
  ProjectConstraint,
  ProjectPrinciple,
  CaptureItem,
  ReviewQueueItem,
  AIAction,
  Initiative,
  Assumption,
  OpenQuestion,
  OperatingLogEntry,
  DocumentationItem,
  CurrentStateReport,
  CodexTask,
  CodexRunImport,
  Integration,
  IntegrationRun,
  ExternalAgent,
  ExternalReference,
} from "./model.ts";

const trustNow = "2026-06-04T09:00:00Z";

const coreTrust: TrustMetadata = {
  source: "Mock import analysis v1",
  confidence: 94,
  evidence: [
    {
      id: "e-arch-01",
      type: "analysis",
      refId: "arch-widefrog-v1",
      label: "architecture discovery baseline",
    },
  ],
  lastChecked: trustNow,
  approvalState: "approved",
};

const dnaWideFrog: ProjectDNA = {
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

const constitutionWideFrog: ProjectConstitution = {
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
};

const constraintsWideFrog: ProjectConstraint[] = [
  {
    id: "con-wide-01",
    projectId: "widefrog",
    title: "Self-hosted by default",
    description: "The product must support local operation without depending on managed cloud services.",
    category: "hosting",
    status: "active",
    intent: "Preserve deployment independence for Unraid and home-lab users.",
  },
  {
    id: "con-wide-02",
    projectId: "widefrog",
    title: "No paid API requirement",
    description: "Core workflows must remain useful without mandatory paid AI or SaaS APIs.",
    category: "cost",
    status: "active",
    intent: "Avoid vendor lock-in and surprise operational cost.",
  },
  {
    id: "con-wide-03",
    projectId: "widefrog",
    title: "Local-first where possible",
    description: "Project knowledge, context packs and imports should be modelled for local storage first.",
    category: "portability",
    status: "active",
    intent: "Make project memory durable outside any single provider.",
  },
];

const principlesWideFrog: ProjectPrinciple[] = [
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
    description: "AI outputs enter the review queue before they affect project truth.",
    intent: "Keep human approval as the boundary between suggestion and state.",
    status: "active",
  },
  {
    id: "pri-wide-03",
    projectId: "widefrog",
    title: "Traceability over speed",
    description: "Prefer slower accepted changes with evidence over fast untraceable updates.",
    intent: "Make future context packs trustworthy.",
    status: "active",
  },
];

const initiativesWideFrog: Initiative[] = [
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
    intent: "Make Capture, Review, Current State and Codex Task flows visible before backend work resumes.",
    status: "planned",
    featureIds: ["f-auth-mfa"],
    priority: "important",
  },
  {
    id: "init-wide-backend-contract",
    projectId: "widefrog",
    title: "Backend Contract Readiness",
    intent: "Keep B1-B5 contracts stable while B6 remains separately decidable.",
    status: "proposed",
    featureIds: ["f-auth-social"],
    priority: "normal",
  },
];

const dnaNebula: ProjectDNA = {
  vision: "Create a secure onboarding toolkit for internal operations teams.",
  goals: [
    "Reduce manual onboarding time by 30%",
    "Keep architecture explicit with documented trust metadata",
  ],
  nonGoals: [
    "No native mobile app in phase 1",
  ],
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

const widefrogSuggestions: AISuggestion[] = [
  {
    id: "AI-001",
    type: "Regression",
    title: "Buffer and queue drift in Safari",
    description: "Recent changes can stall buffering under low bandwidth. Add explicit queue flush telemetry.",
    confidence: 86,
    file: "src/lib/buffer.ts",
    diff: [
      { line: 78, content: "- this.size = 0;", type: "remove" },
      { line: 79, content: "+ this.size = 1024;", type: "add" },
    ],
    trust: coreTrust,
  },
];

const bugsWidefrog: Bug[] = [
  { id: "B-MFA-01", title: "SMS delivery fails on some carriers", priority: "High", status: "Open", reporter: "Lena", feature: "f-auth-mfa" },
];

const tasksWidefrog: Task[] = [
  { id: "T-MFA-01", title: "Add backup recovery codes", priority: "Medium", status: "Todo", dueDate: "2026-06-12", feature: "f-auth-mfa" },
];

const decisionsWidefrog: Decision[] = [
  {
    id: "D-MFA-01",
    title: "Use RFC-6238 TOTP",
    author: "Alex",
    date: "2026-05-20",
    status: "Accepted",
    context: "Use a tested implementation with time-sync handling and explicit fallback.",
    feature: "f-auth-mfa",
  },
];

const widefrogFeatures: Feature[] = [
  {
    id: "f-auth-social",
    name: "Social Login",
    description: "OAuth2 login via Google and GitHub with account linking and fallback recovery.",
    status: "Done",
    confidence: 97,
    health: 95,
    bugs: [],
    tasks: [],
    decisions: [],
    codeEvidence: [
      { file: "src/services/auth.service.ts", lines: "120-245", type: "Logic", link: "file://src/services/auth.service.ts" },
      { file: "src/components/LoginForm.tsx", lines: "45-82", type: "UI", link: "file://src/components/LoginForm.tsx" },
    ],
    aiSuggestions: [],
    trust: coreTrust,
  },
  {
    id: "f-auth-mfa",
    name: "Multi-factor Authentication",
    description: "SMS and TOTP based second factor, enforced for privileged actions.",
    status: "In Progress",
    lifecycle: "active",
    intent: "Protect privileged actions without increasing account recovery risk.",
    initiativeId: "init-wide-reliability",
    evidenceStrength: "medium",
    confidence: 88,
    health: 80,
    bugs: bugsWidefrog,
    tasks: tasksWidefrog,
    decisions: decisionsWidefrog,
    codeEvidence: [
      { file: "src/hooks/useMFA.ts", lines: "10-78", type: "Hook", link: "file://src/hooks/useMFA.ts" },
    ],
    aiSuggestions: widefrogSuggestions,
    trust: coreTrust,
  },
];

const widefrogFeatureGroups: FeatureGroup[] = [
  {
    id: "auth",
    name: "Authentication",
    description: "Authentication and identity layer",
    focusArea: "architecture",
    features: [widefrogFeatures[0], widefrogFeatures[1]],
  },
];

const widefrogMemoryRules: MemoryRule[] = [
  {
    scope: "project",
    id: "R-UX-01",
    category: "UX",
    title: "Primary Action Placement",
    description: "Primary actions stay right-aligned in modal footers.",
    priority: "High",
    status: "Verified",
    impact: "Visual",
    severity: "High",
    linkedFeatureIds: ["f-auth-mfa"],
    includeInContextPacks: ["cp-widefrog-core"],
    trust: coreTrust,
  },
  {
    scope: "project",
    id: "R-SEC-02",
    category: "Technical",
    title: "Global API Error Handling",
    description: "All API calls should use the shared error handler and toast channel.",
    priority: "Critical",
    status: "Verified",
    impact: "Stability",
    severity: "Critical",
    linkedFeatureIds: ["f-auth-mfa"],
    includeInContextPacks: ["cp-widefrog-core"],
    trust: coreTrust,
  },
];

const widefrogPrompts: PromptTemplate[] = [
  { id: "tmpl-feature", name: "New Feature", description: "Generate scaffold for a new feature.", icon: "Plus" },
  { id: "tmpl-bug", name: "Fix Bug", description: "Create bug-fix task with context.", icon: "Bug" },
];

const nebulaGroups: FeatureGroup[] = [
  {
    id: "onboarding",
    name: "Onboarding",
    description: "Identity and team onboarding modules",
    focusArea: "delivery",
    features: [
      {
        id: "f-onboard-flow",
        name: "Team Onboarding Flow",
        description: "Wizard with role-based defaults and policy checks.",
        status: "Todo",
        confidence: 72,
        health: 70,
        bugs: [],
        tasks: [],
        decisions: [],
        codeEvidence: [],
        aiSuggestions: [],
        trust: { ...coreTrust, approvalState: "pending" },
      },
    ],
  },
];

const nebulaRules: MemoryRule[] = [
  {
    scope: "project",
    id: "R-NB-01",
    category: "Architecture",
    title: "Keep onboarding policy explicit",
    description: "Persist policy source and effective date when policies are changed.",
    priority: "High",
    status: "Pending",
    impact: "Maintainability",
    severity: "High",
    linkedFeatureIds: ["f-onboard-flow"],
    trust: { ...coreTrust, approvalState: "pending", confidence: 82 },
  },
];

const nebulaPrompts: PromptTemplate[] = [
  { id: "tmpl-onboard", name: "Onboarding Flow", description: "Draft onboarding execution plan.", icon: "User" },
];

export const mockProjects: Project[] = [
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
    featureGroups: widefrogFeatureGroups,
    memoryRules: widefrogMemoryRules,
    promptTemplates: widefrogPrompts,
    dna: dnaWideFrog,
    constitution: constitutionWideFrog,
    constraints: constraintsWideFrog,
    principles: principlesWideFrog,
    initiatives: initiativesWideFrog,
    activeContextPackId: "cp-widefrog-core",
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
    featureGroups: nebulaGroups,
    memoryRules: nebulaRules,
    promptTemplates: nebulaPrompts,
    dna: dnaNebula,
    activeContextPackId: "cp-nebula-core",
  },
];

export const mockContextPacks: ContextPack[] = [
  {
    id: "cp-widefrog-core",
    projectId: "widefrog",
    title: "Core Identity and Streams",
    category: "architecture",
    dna: dnaWideFrog,
    summary: "Authentication and stream modules have the highest evidence value and must stay explicit before adding scope.",
    assumptions: [
      "Identity service is synchronous and can be used across all modules",
      "Streaming stack needs explicit buffering policy",
    ],
    constraints: [
      "No auth regression tolerance above low confidence",
      "Every new feature must include evidence entry",
    ],
    evidence: [
      { id: "er-01", type: "artifact", refId: "f-auth-mfa", label: "MFA implementation and evidence" },
    ],
    featureIds: ["f-auth-mfa", "f-auth-social"],
    bugIds: ["B-MFA-01"],
    taskIds: ["T-MFA-01"],
    decisionIds: ["D-MFA-01"],
    memoryRuleIds: ["R-UX-01", "R-SEC-02"],
    architectureNotes: ["Frontend has domain grouped architecture with shared auth services."],
    risks: ["Streaming regression from queue underflow.", "Context mismatch across auth fallback screens."],
    regressions: ["ck-wide-01"],
    quality: {
      dnaIncluded: true,
      constitutionIncluded: true,
      constraintsIncluded: true,
      featuresIncluded: true,
      evidenceIncluded: true,
      risksIncluded: true,
      memoryIncluded: true,
      doNotBreakIncluded: true,
      verificationIncluded: false,
      score: 88,
    },
    currentFocus: {
      id: "fa-auth",
      title: "Identity and Access",
      purpose: "quality",
    },
    signals: ["open-bug", "stale-evidence", "architecture-risk"],
    trust: coreTrust,
    generatedBy: "import",
    createdAt: "2026-06-03T09:00:00Z",
    updatedAt: trustNow,
  },
  {
    id: "cp-nebula-core",
    projectId: "nebula",
    title: "Onboarding Policy Baseline",
    category: "quality",
    dna: dnaNebula,
    summary: "Focus on policy traceability and stable onboarding defaults.",
    assumptions: ["Policy updates are infrequent during execution"],
    constraints: ["Onboarding policy changes must be auditable"],
    evidence: [
      { id: "er-02", type: "artifact", refId: "f-onboard-flow", label: "Feature evidence placeholder" },
    ],
    featureIds: ["f-onboard-flow"],
    memoryRuleIds: ["R-NB-01"],
    architectureNotes: ["Onboarding is policy-centric and stateful."],
    risks: ["Policy drift risk when role templates are updated externally."],
    quality: {
      dnaIncluded: true,
      constitutionIncluded: false,
      constraintsIncluded: true,
      featuresIncluded: true,
      evidenceIncluded: false,
      risksIncluded: true,
      memoryIncluded: true,
      doNotBreakIncluded: false,
      verificationIncluded: false,
      score: 61,
    },
    currentFocus: {
      id: "fa-onboard",
      title: "Onboarding Policy and Delivery",
      purpose: "architecture",
    },
    signals: ["knowledge-gap", "confidence-drift"],
    trust: { ...coreTrust, source: "User-defined context pack", approvalState: "pending", confidence: 78 },
    generatedBy: "user",
    createdAt: "2026-06-02T14:00:00Z",
    updatedAt: "2026-06-03T16:00:00Z",
  },
];

export const mockPrompts: Prompt[] = [
  {
    id: "prompt-widefrog-01",
    projectId: "widefrog",
    contextPackId: "cp-widefrog-core",
    title: "Architecture-risk audit prompt",
    template: "Summarize risks with evidence and propose checks.",
    objective: "Create a review checklist based on architecture context.",
    expectedOutput: "Risk list, confidence tags, and next actions.",
    generatedFrom: "active-context-pack",
    trust: coreTrust,
    createdAt: "2026-06-03T08:00:00Z",
    updatedAt: "2026-06-03T08:00:00Z",
  },
];

export const mockArchitectures: ArchitectureModel[] = [
  {
    id: "arch-widefrog-v1",
    projectId: "widefrog",
    stack: ["React", "Vite", "TypeScript", "Node.js", "PostgreSQL"],
    layers: [
      {
        name: "frontend",
        technologies: ["React", "Tailwind", "shadcn"],
        artifacts: [
          { id: "arc-a1", name: "components/dashboard", role: "Shared shell and command menu", confidence: 96, source: "import scan", lastObservedAt: "2026-06-01T10:00:00Z" },
        ],
      },
    ],
    discoveryRunId: "import-widefrog-01",
    createdAt: "2026-06-01T10:00:00Z",
    lastUpdated: "2026-06-03T10:00:00Z",
    summary: "Frontend-first repository with explicit auth and UI utilities.",
    risks: ["Streaming subsystem lacks folder naming consistency"],
    recommendations: ["Unify module boundaries around domain areas"],
    trust: coreTrust,
  },
];

export const mockRelationships: Relationship[] = [
  {
    id: "rel-01",
    from: "f-auth-mfa",
    to: "f-auth-social",
    type: "depends_on",
    rationale: "OAuth fallback requires MFA state handling before protected actions.",
    strength: 4,
    createdAt: "2026-05-30T09:20:00Z",
    source: "architecture",
    confidence: 4,
  },
  {
    id: "rel-02",
    from: "f-onboard-flow",
    to: "f-auth-social",
    type: "references",
    rationale: "Onboarding flow uses identity profile fields from auth module.",
    strength: 3,
    createdAt: "2026-06-01T08:00:00Z",
    source: "review-board",
    confidence: 3,
  },
];

export const mockEvidence: EvidenceItem[] = [
  {
    id: "ev-wide-01",
    type: "analysis",
    linkedEntity: { type: "feature", id: "f-auth-mfa", label: "Multi-factor Authentication" },
    source: "architecture-first import pipeline",
    confidence: 94,
    reason: "Feature flagged for telemetry verification due missing queue coverage.",
    lastSeen: "2026-06-03T09:20:00Z",
    approvalState: "approved",
    trustEvidence: [{ id: "e-arch-01", type: "analysis", refId: "arch-widefrog-v1", label: "architecture model baseline" }],
    route: "/projects/widefrog/features/f-auth-mfa",
  },
  {
    id: "ev-wide-02",
    type: "check",
    linkedEntity: { type: "check", id: "ck-wide-01", label: "Authentication evidence check" },
    source: "mock check engine",
    confidence: 88,
    reason: "Evidence missing for queue telemetry in streaming contexts.",
    lastSeen: "2026-06-03T09:40:00Z",
    approvalState: "pending",
    route: "/projects/widefrog/checks",
  },
  {
    id: "ev-wide-03",
    type: "relationship",
    linkedEntity: { type: "feature", id: "f-auth-social", label: "Social Login" },
    source: "review-board",
    confidence: 86,
    reason: "Dependency edge indicates fallback flow should stay aligned with MFA.",
    lastSeen: "2026-06-03T10:00:00Z",
    approvalState: "approved",
    route: "/projects/widefrog/relationships",
  },
  {
    id: "ev-wide-04",
    type: "artifact",
    linkedEntity: { type: "memory-rule", id: "R-SEC-02", label: "Global API Error Handling" },
    source: "manual review",
    confidence: 97,
    reason: "Memory rule linked to all API-related checks and evidence generation.",
    lastSeen: "2026-06-03T12:20:00Z",
    approvalState: "approved",
    route: "/projects/widefrog/memory",
  },
  {
    id: "ev-wide-05",
    type: "architecture",
    linkedEntity: { type: "architecture", id: "arch-widefrog-v1", label: "Frontend architecture map" },
    source: "import scan",
    confidence: 91,
    reason: "Stack and layers inferred before feature checks.",
    lastSeen: "2026-06-03T09:00:00Z",
    approvalState: "approved",
    route: "/projects/widefrog/checks?section=pipeline",
  },
];

export const mockProjectTimelineActivities = [
  {
    id: 1,
    type: "feature",
    title: "Social Login detected",
    description: "AI identified new OAuth flow in auth.service.ts",
    time: "2h ago",
  },
  {
    id: 2,
    type: "bug",
    title: "New bug reported",
    description: "SMS delivery fails on carrier X",
    time: "5h ago",
  },
  {
    id: 3,
    type: "decision",
    title: "Architecture decision accepted",
    description: "Use RFC-6238 TOTP implementation",
    time: "1d ago",
  },
  {
    id: 4,
    type: "sync",
    title: "Codebase sync complete",
    description: "Analyzed 142 files, found 0 regressions",
    time: "2d ago",
  },
];

export const mockHeaderNotifications = [
  {
    id: 1,
    title: "AI-analyse afgerond",
    description: "Twee nieuwe functies gevonden in de authenticatiemodule.",
    time: "10 min. geleden",
    icon: "check",
    color: "text-green-500",
  },
  {
    id: 2,
    title: "Nieuwe fout gemeld",
    description: "Google-aanmelding mislukt op Safari voor mobiel.",
    time: "1 uur geleden",
    icon: "alert",
    color: "text-destructive",
  },
  {
    id: 3,
    title: "Geheugenregel bijgewerkt",
    description: "De UX-regel voor knopplaatsing is gewijzigd.",
    time: "3 uur geleden",
    icon: "info",
    color: "text-blue-500",
  },
];

export const mockSnapshots: Snapshot[] = [
  {
    id: "sn-widefrog-001",
    timestamp: "2026-06-03T14:00:00Z",
    sourceRun: "import-analysis",
    projectId: "widefrog",
    itemsAdded: ["f-auth-mfa", "B-MFA-01", "cp-widefrog-core"],
    itemsRemoved: [],
    diffs: [
      {
        section: "Feature Map",
        before: "Auth flow had no MFA feature",
        after: "Added MFA feature with checks and constraints",
        reason: "Architecture-first ingest revealed critical auth risk",
      },
    ],
    keyRisks: [
      "MFA edge-case not covered in streaming contexts",
    ],
    summary: "First architecture-first snapshot for auth stabilisation.",
  },
];

export const mockChecks: CheckItem[] = [
  {
    id: "ck-wide-01",
    projectId: "widefrog",
    title: "Authentication evidence check",
    severity: "warning",
    status: "open",
    pipelineStage: "risk_analysis",
    category: "missing evidence",
    architectureModelId: "arch-widefrog-v1",
    linkedFeatureIds: ["f-auth-mfa", "f-auth-social"],
    linkedEvidenceIds: ["ev-wide-01", "ev-wide-02"],
    linkedRelationshipIds: ["rel-01"],
    linkedContextPackIds: ["cp-widefrog-core"],
    linkedEntities: [
      {
        type: "evidence",
        id: "ck-wide-01",
        label: "Authentication evidence check",
        link: "/projects/widefrog/checks?section=review",
      },
      {
        type: "feature",
        id: "f-auth-mfa",
        label: "Multi-factor Authentication",
        link: "/projects/widefrog/features/f-auth-mfa",
      },
      {
        type: "feature",
        id: "f-auth-social",
        label: "Social Login",
        link: "/projects/widefrog/features/f-auth-social",
      },
      {
        type: "relationship",
        id: "rel-01",
        label: "Depends on MFA",
        link: "/projects/widefrog/relationships",
      },
    ],
    detail: "Two checks are incomplete due missing queue telemetry in streaming states.",
    trust: coreTrust,
  },
];

export const mockImportRuns: ImportRun[] = [
  {
    id: "import-widefrog-01",
    projectId: "widefrog",
    createdAt: "2026-06-03T09:00:00Z",
    architectureFirstPipeline: true,
    ingressSummary: "Repository scanned and architecture + module map generated before feature inferences.",
    status: "done",
    architectureModelId: "arch-widefrog-v1",
    findings: {
      featuresDetected: ["f-auth-social", "f-auth-mfa"],
      risks: ["Streaming layer folder naming mismatch"],
      modulesInferred: ["src/services", "src/hooks", "src/components"],
      suggestions: ["Add explicit evidence linkage for every feature.", "Review relationship graph for duplicated flows."],
    },
    trust: coreTrust,
  },
];

export const mockKnowledge: KnowledgeItem[] = [
  {
    id: "kn-wide-01",
    projectId: "widefrog",
    title: "Auth architecture notes",
    summary: "MFA should be evaluated before any privileged action.",
    category: "architecture",
    tags: ["auth", "security", "architecture"],
    confidence: 91,
    source: "import-analysis",
    lastUpdated: "2026-06-03T12:00:00Z",
    relatedFeatureIds: ["f-auth-mfa"],
    relatedContextPackIds: ["cp-widefrog-core"],
    includeInContextPacks: ["cp-widefrog-core"],
    trust: coreTrust,
  },
  {
    id: "kn-wide-02",
    projectId: "widefrog",
    title: "Queue telemetry debt",
    summary: "Recurring missing streaming queue telemetry after feature merges requires explicit checks.",
    category: "known pitfalls",
    tags: ["streaming", "checks", "telemetry"],
    confidence: 84,
    source: "review board",
    lastUpdated: "2026-06-03T10:30:00Z",
    relatedFeatureIds: ["f-auth-social", "f-auth-mfa"],
    relatedContextPackIds: ["cp-widefrog-core"],
    trust: { ...coreTrust, confidence: 84 },
  },
];

export const mockBuildHistory: BuildHistoryItem[] = [
  {
    id: "build-wide-01",
    projectId: "widefrog",
    buildNumber: "BLD-101",
    agent: "Build Assistant",
    goal: "Stabilize auth telemetry before stream release.",
    targetTool: "agent-review",
    persona: "delivery-engineer",
    expectedOutput: "Updated telemetry checks and evidence matrix",
    promptContextPackId: "cp-widefrog-core",
    filesChanged: ["src/hooks/useMFA.ts", "src/services/telemetry.ts", "src/components/AuthGuard.tsx"],
    validationResult: "pass",
    regressionsIntroduced: [
      {
        title: "Queue telemetry timing regression in low-bandwidth Safari",
        severity: "medium",
        linkedFeatureIds: ["f-auth-mfa"],
        preventionRule: "R-SEC-02",
      },
    ],
    lessonsLearned: [
      "Route all streaming lifecycle signals through telemetry adapter.",
      "Keep fallback queue handling aligned across auth modules.",
    ],
    source: "import-analysis pipeline",
    summary: "Build passed with pending accessibility review.",
    status: "success",
    createdAt: "2026-06-03T11:30:00Z",
    trust: coreTrust,
  },
  {
    id: "build-wide-02",
    projectId: "widefrog",
    buildNumber: "BLD-102",
    agent: "Build Assistant",
    goal: "Create regression guardrails for context-pack prompts.",
    targetTool: "prompt-builder",
    persona: "ai-trainer",
    expectedOutput: "Prompt template + checks mapping + prevention tasks",
    promptContextPackId: "cp-widefrog-core",
    filesChanged: ["docs/analysis/context-pack-guidelines.md", "src/shared/lib/mock-data.ts"],
    validationResult: "warning",
    regressionsIntroduced: [],
    lessonsLearned: [
      "No new regressions introduced.",
      "Memory pack includes Do-Not-Break constraints by default.",
    ],
    source: "mock flow",
    summary: "Context-prompt build finished with warning: one pending knowledge gap.",
    status: "success",
    createdAt: "2026-06-04T08:15:00Z",
    trust: { ...coreTrust, confidence: 89 },
  },
];

export const mockRegressionMemory: RegressionMemory[] = [
  {
    id: "rm-wide-01",
    projectId: "widefrog",
    title: "Streaming queue telemetry fallback regression",
    affectedFeatureIds: ["f-auth-mfa", "f-auth-social"],
    firstSeen: "2026-06-01T08:30:00Z",
    timesOccurred: 3,
    typicalCause: "Incomplete telemetry update in fallback code path after architecture refactor.",
    preventionRule: "Global API Error Handling",
    linkedBuildIds: ["build-wide-01"],
    status: "watch",
    includeInContextPacks: ["cp-widefrog-core"],
    trust: coreTrust,
  },
];

export const mockCaptureItems: CaptureItem[] = [
  {
    id: "cap-wide-01",
    projectId: "widefrog",
    title: "Codex scope note: AI operating system",
    content: "ProjectBrain should capture notes, route AI output through review, and export structured Codex tasks.",
    sourceType: "codex output",
    classification: "documentation update",
    capturedAt: "2026-06-05T21:10:00Z",
    attribution: {
      createdBy: "codex",
      sourceRun: "codex-scope-update-01",
      originalInput: "Pause backend phases and update product scope.",
      approvalState: "pending",
    },
    linkedReviewItemId: "rq-wide-01",
  },
  {
    id: "cap-wide-02",
    projectId: "widefrog",
    title: "Unraid deployment constraint",
    content: "The product must remain self-hosted and not require cloud services or paid API calls.",
    sourceType: "note",
    classification: "memory rule",
    capturedAt: "2026-06-05T21:12:00Z",
    attribution: {
      createdBy: "human",
      approvalState: "approved",
    },
  },
];

export const mockReviewQueueItems: ReviewQueueItem[] = [
  {
    id: "rq-wide-01",
    projectId: "widefrog",
    type: "generated feature",
    title: "Capture Center routes intake into Review Queue",
    description: "Create a central intake surface that classifies notes, build summaries, AI output and errors before they can change project truth.",
    priority: "important",
    source: "scope update",
    confidence: 89,
    evidenceStrength: "medium",
    verificationState: "needs evidence",
    suggestedAction: "Accept as planned model scope and keep implementation as UI stub until backend phases resume.",
    availableActions: ["accept", "edit", "reject", "merge", "convert"],
    attribution: {
      createdBy: "codex",
      sourceRun: "codex-scope-update-01",
      approvalState: "pending",
    },
    createdAt: "2026-06-05T21:20:00Z",
  },
  {
    id: "rq-wide-02",
    projectId: "widefrog",
    type: "architecture conflict",
    title: "Prompts must become Codex Tasks but remain downstream from Context Packs",
    description: "The model needs structured Codex task exports while preserving context packs as the upstream source.",
    priority: "normal",
    source: "product constitution",
    confidence: 82,
    evidenceStrength: "strong",
    verificationState: "unverified",
    suggestedAction: "Convert prompt-builder planning into Codex task planning without real Codex integration.",
    availableActions: ["edit", "merge", "convert", "reject"],
    attribution: {
      createdBy: "imported",
      sourceRun: "manual-scope-import",
      approvalState: "pending",
    },
    createdAt: "2026-06-05T21:24:00Z",
  },
];

export const mockAIActions: AIAction[] = [
  {
    id: "ai-action-generate-features",
    projectId: "widefrog",
    type: "generate features",
    label: "Generate Features",
    inputSources: ["constitution", "dna", "feature map", "capture items"],
    outputDestination: "review queue",
    status: "available",
    requiresContextPack: true,
  },
  {
    id: "ai-action-expand-feature",
    projectId: "widefrog",
    type: "expand feature",
    label: "Expand Feature",
    inputSources: ["feature map", "architecture", "context pack"],
    outputDestination: "review queue",
    status: "available",
    requiresContextPack: true,
  },
  {
    id: "ai-action-find-missing-features",
    projectId: "widefrog",
    type: "find missing features",
    label: "Find Missing Features",
    inputSources: ["project dna", "architecture", "checks"],
    outputDestination: "review queue",
    status: "available",
    requiresContextPack: true,
  },
  {
    id: "ai-action-detect-bugs",
    projectId: "widefrog",
    type: "detect bugs",
    label: "Detect Bugs",
    inputSources: ["checks", "build history", "feature map"],
    outputDestination: "review queue",
    status: "available",
    requiresContextPack: false,
  },
  {
    id: "ai-action-classify-notes",
    projectId: "widefrog",
    type: "classify notes",
    label: "Classify Notes",
    inputSources: ["capture items"],
    outputDestination: "review queue",
    status: "available",
    requiresContextPack: false,
  },
  {
    id: "ai-action-extract-decisions",
    projectId: "widefrog",
    type: "extract decisions",
    label: "Extract Decisions",
    inputSources: ["capture items", "documentation"],
    outputDestination: "review queue",
    status: "available",
    requiresContextPack: false,
  },
  {
    id: "ai-action-extract-memory-rules",
    projectId: "widefrog",
    type: "extract memory rules",
    label: "Extract Memory Rules",
    inputSources: ["capture items", "regressions", "checks"],
    outputDestination: "review queue",
    status: "available",
    requiresContextPack: false,
  },
  {
    id: "ai-action-update-documentation",
    projectId: "widefrog",
    type: "update documentation",
    label: "Update Documentation",
    inputSources: ["documentation", "feature map", "operating log"],
    outputDestination: "review queue",
    status: "available",
    requiresContextPack: false,
  },
  {
    id: "ai-action-current-state",
    projectId: "widefrog",
    type: "generate current state",
    label: "Generate Current State",
    inputSources: ["constitution", "dna", "constraints", "feature map", "review queue", "context pack"],
    outputDestination: "review queue",
    status: "available",
    requiresContextPack: true,
  },
  {
    id: "ai-action-codex-task",
    projectId: "widefrog",
    type: "generate Codex task",
    label: "Generate Codex Task",
    inputSources: ["active context pack", "do-not-break rules", "validation commands"],
    outputDestination: "review queue",
    status: "available",
    requiresContextPack: true,
  },
  {
    id: "ai-action-import-build-summary",
    projectId: "widefrog",
    type: "import build summary",
    label: "Import Build Summary",
    inputSources: ["build summary", "codex output"],
    outputDestination: "review queue",
    status: "available",
    requiresContextPack: false,
  },
  {
    id: "ai-action-suggest-roadmap",
    projectId: "widefrog",
    type: "suggest roadmap",
    label: "Suggest Roadmap",
    inputSources: ["initiatives", "feature map", "review queue"],
    outputDestination: "review queue",
    status: "available",
    requiresContextPack: true,
  },
  {
    id: "ai-action-docs",
    projectId: "widefrog",
    type: "detect missing documentation",
    label: "Detect Missing Documentation",
    inputSources: ["feature map", "documentation hub", "checks"],
    outputDestination: "review queue",
    status: "available",
    requiresContextPack: false,
  },
  {
    id: "ai-action-detect-verification",
    projectId: "widefrog",
    type: "detect missing verification",
    label: "Detect Missing Verification",
    inputSources: ["checks", "feature map", "context pack"],
    outputDestination: "review queue",
    status: "available",
    requiresContextPack: false,
  },
  {
    id: "ai-action-detect-tests",
    projectId: "widefrog",
    type: "detect missing tests",
    label: "Detect Missing Tests",
    inputSources: ["feature map", "checks"],
    outputDestination: "review queue",
    status: "available",
    requiresContextPack: false,
  },
  {
    id: "ai-action-detect-context",
    projectId: "widefrog",
    type: "detect missing context",
    label: "Detect Missing Context",
    inputSources: ["context pack", "memory", "documentation"],
    outputDestination: "review queue",
    status: "available",
    requiresContextPack: true,
  },
  {
    id: "ai-action-detect-risks",
    projectId: "widefrog",
    type: "detect risks",
    label: "Detect Risks",
    inputSources: ["architecture", "checks", "operating log"],
    outputDestination: "review queue",
    status: "available",
    requiresContextPack: false,
  },
];

export const mockAssumptions: Assumption[] = [
  {
    id: "asm-wide-01",
    projectId: "widefrog",
    statement: "Local-first storage can support the first ProjectBrain operating-system workflow.",
    status: "unverified",
    evidence: [],
    linkedFeatureIds: ["f-auth-mfa"],
    linkedRiskIds: ["risk-local-storage"],
    lastChecked: "2026-06-05T21:30:00Z",
  },
];

export const mockOpenQuestions: OpenQuestion[] = [
  {
    id: "oq-wide-01",
    projectId: "widefrog",
    question: "Which evidence items are required before generated features can become planned features?",
    context: "Generated features must include evidence needed, but the verification threshold is not final.",
    status: "open",
    linkedDecisionId: "D-MFA-01",
    suggestedNextStep: "Define minimum evidence strength per lifecycle transition.",
  },
];

export const mockOperatingLog: OperatingLogEntry[] = [
  {
    id: "op-wide-01",
    projectId: "widefrog",
    timestamp: "2026-06-05T21:35:00Z",
    type: "scope change",
    title: "AI-native operating-system scope accepted for planning",
    summary: "ProjectBrain scope shifted from passive tracker toward Capture, Review, Context Pack, Codex Task and Build Import flow.",
    linkedEntityIds: ["rq-wide-01", "cp-widefrog-core"],
    source: "manual scope update",
  },
  {
    id: "op-wide-02",
    projectId: "widefrog",
    timestamp: "2026-06-05T21:40:00Z",
    type: "accepted AI suggestion",
    title: "Review Queue becomes the truth boundary",
    summary: "AI output is modelled as suggestion until accepted, edited, merged, rejected or converted.",
    linkedEntityIds: ["rq-wide-02"],
    source: "constitution planning",
  },
];

export const mockDocumentationItems: DocumentationItem[] = [
  {
    id: "doc-wide-readme",
    projectId: "widefrog",
    title: "README summary",
    kind: "README summary",
    status: "outdated",
    linkedFeatureIds: [],
    lastUpdated: "2026-06-04T18:00:00Z",
    approvalState: "pending",
  },
  {
    id: "doc-wide-operating-model",
    projectId: "widefrog",
    title: "ProjectBrain Operating Model",
    kind: "architecture docs",
    status: "AI-generated",
    linkedFeatureIds: ["f-auth-mfa", "f-auth-social"],
    lastUpdated: trustNow,
    approvalState: "pending",
  },
  {
    id: "doc-wide-codex",
    projectId: "widefrog",
    title: "Codex instructions",
    kind: "Codex instructions",
    status: "needs verification",
    linkedFeatureIds: [],
    lastUpdated: trustNow,
    approvalState: "pending",
  },
  {
    id: "doc-wide-feature-specs",
    projectId: "widefrog",
    title: "Feature specs",
    kind: "feature specs",
    status: "draft",
    linkedFeatureIds: ["f-auth-mfa", "f-auth-social"],
    lastUpdated: trustNow,
    approvalState: "pending",
  },
  {
    id: "doc-wide-decision-log",
    projectId: "widefrog",
    title: "Decision log",
    kind: "decision log",
    status: "approved",
    linkedFeatureIds: ["f-auth-mfa"],
    lastUpdated: "2026-06-04T16:00:00Z",
    approvalState: "approved",
  },
  {
    id: "doc-wide-release-notes",
    projectId: "widefrog",
    title: "Release notes",
    kind: "release notes",
    status: "missing",
    linkedFeatureIds: [],
    approvalState: "pending",
  },
  {
    id: "doc-wide-current-state",
    projectId: "widefrog",
    title: "Current state report",
    kind: "current state report",
    status: "current",
    linkedFeatureIds: ["f-auth-mfa"],
    lastUpdated: "2026-06-05T21:45:00Z",
    approvalState: "approved",
  },
];

export const mockCurrentStateReports: CurrentStateReport[] = [
  {
    id: "csr-wide-01",
    projectId: "widefrog",
    generatedAt: "2026-06-05T21:45:00Z",
    exists: ["Project DNA", "Feature Map", "Context Packs", "Mock Build Journal", "Memory Rules"],
    works: ["Context-first navigation", "Mock evidence display", "Workspace focus areas"],
    uncertain: ["Final evidence threshold for feature lifecycle", "Codex import review mapping"],
    broken: [],
    currentRisks: ["AI output could be mistaken for truth without visible review state."],
    pendingReviewItemIds: ["rq-wide-01", "rq-wide-02"],
    activeContextPackId: "cp-widefrog-core",
    recommendedNextActions: [
      "Run the database smoke suite against the active Tower deployment.",
      "Review stale review queue items before promoting new project truth.",
      "Use Repo Builder and Handoffs to package the next release slice.",
    ],
  },
];

export const mockCodexTasks: CodexTask[] = [
  {
    id: "ct-wide-01",
    projectId: "widefrog",
    goal: "Update ProjectBrain docs and model planning for AI operating-system scope.",
    contextPackId: "cp-widefrog-core",
    constraints: ["No real backend", "No real AI calls", "No external integrations"],
    relevantFiles: ["src/shared/lib/model.ts", "src/shared/lib/mock-data.ts", "docs/PROJECTBRAIN_OPERATING_MODEL.md"],
    doNotBreakRules: ["AI output never becomes project truth without Review Queue approval."],
    validationCommands: ["pnpm exec tsc --noEmit", "pnpm run lint", "pnpm run build"],
    expectedReportFormat: "Updated docs, types, mock data, stubs, validation results and remaining warnings.",
    outputImportInstructions: "Import Codex output as capture item, extract review items, then accept approved updates only.",
    approvalState: "pending",
  },
];

export const mockCodexRunImports: CodexRunImport[] = [
  {
    id: "cri-wide-01",
    projectId: "widefrog",
    sourceRun: "codex-scope-update-01",
    summary: "Imported Codex scope update for model and documentation planning.",
    extractedReviewItemIds: ["rq-wide-01", "rq-wide-02"],
    status: "imported",
    createdAt: "2026-06-05T21:50:00Z",
  },
];

export const mockExternalAgents: ExternalAgent[] = [
  { id: "agent-codex", name: "Codex", kind: "codex" },
  { id: "agent-chatgpt", name: "ChatGPT custom app / MCP", kind: "chatgpt" },
];

export const mockIntegrations: Integration[] = [
  {
    id: "int-codex",
    projectId: "widefrog",
    name: "Codex",
    kind: "model-only",
    status: "preview",
    intent: "Export context-rich tasks and later import build summaries through review.",
  },
  {
    id: "int-chatgpt",
    projectId: "widefrog",
    name: "ChatGPT custom app / MCP",
    kind: "model-only",
    status: "planned",
    intent: "Prepare for conversational capture without real integration in this phase.",
  },
];

export const mockIntegrationRuns: IntegrationRun[] = [
  {
    id: "ir-codex-01",
    integrationId: "int-codex",
    projectId: "widefrog",
    externalAgentId: "agent-codex",
    startedAt: "2026-06-05T21:52:00Z",
    completedAt: "2026-06-05T21:53:00Z",
    status: "imported",
    externalReferenceIds: ["eref-codex-01"],
  },
];

export const mockExternalReferences: ExternalReference[] = [
  {
    id: "eref-codex-01",
    integrationId: "int-codex",
    externalId: "codex-scope-update-01",
    label: "Scope update Codex output",
    capturedAt: "2026-06-05T21:53:00Z",
  },
];

export const mockWorkspaceStates: WorkspaceState[] = mockProjects
  .filter((project): project is Project => Boolean(project.workspaceState))
  .map(project => project.workspaceState as WorkspaceState);

export const mockEntityReferences: EntityReference[] = [
  ...widefrogFeatures.flatMap(feature => [
    {
      entityType: "feature" as const,
      entityId: feature.id,
      projectId: "widefrog",
      label: feature.name,
      link: `/projects/widefrog/features/${feature.id}`,
    },
  ]),
  ...bugsWidefrog.map(bug => ({
    entityType: "bug" as const,
    entityId: bug.id,
    projectId: "widefrog",
    label: bug.title,
    link: "/projects/widefrog/bugs",
  })),
];

export const mockData = {
  projects: mockProjects,
  contextPacks: mockContextPacks,
  prompts: mockPrompts,
  architectures: mockArchitectures,
  relationships: mockRelationships,
  snapshots: mockSnapshots,
  checks: mockChecks,
  checksByProject: mockChecks,
  evidence: mockEvidence,
  importRuns: mockImportRuns,
  knowledge: mockKnowledge,
  regressionMemory: mockRegressionMemory,
  builds: mockBuildHistory,
  captureItems: mockCaptureItems,
  reviewQueueItems: mockReviewQueueItems,
  aiActions: mockAIActions,
  initiatives: mockProjects.flatMap(project => project.initiatives ?? []),
  assumptions: mockAssumptions,
  openQuestions: mockOpenQuestions,
  operatingLog: mockOperatingLog,
  documentationItems: mockDocumentationItems,
  currentStateReports: mockCurrentStateReports,
  codexTasks: mockCodexTasks,
  codexRunImports: mockCodexRunImports,
  integrations: mockIntegrations,
  integrationRuns: mockIntegrationRuns,
  externalAgents: mockExternalAgents,
  externalReferences: mockExternalReferences,
  workspaceStates: mockWorkspaceStates,
  entityReferences: mockEntityReferences,
  timelineActivities: mockProjectTimelineActivities,
  notifications: mockHeaderNotifications,
};

export const allFeatures = mockProjects.flatMap(p => p.featureGroups.flatMap(g => g.features));
export const allBugs = allFeatures.flatMap(f => f.bugs);
export const allTasks = allFeatures.flatMap(f => f.tasks);
export const allDecisions = allFeatures.flatMap(f => f.decisions);
export const allRules = mockProjects.flatMap(p => p.memoryRules);
export const allSuggestions = allFeatures.flatMap(f => f.aiSuggestions);
