import { createBrainstormSession } from "@/shared/lib/brainstormEngine";
import { recommendSkillIdsForProjectProfile } from "@/shared/lib/codexSkills";
import type { ContextPack, DocumentationItem, FeatureGroup, OperatingLogEntry, Project, ProjectConstraint, ProjectFirstRunAction, ProjectFirstRunLane, ProjectPrinciple, ReviewQueueItem, TrustMetadata, WorkspaceState } from "@/shared/lib/model";

export type WizardProjectType =
  | "webapp"
  | "mobile-app"
  | "self-hosted-platform"
  | "ai-platform"
  | "game-rom-hack"
  | "browser-extension"
  | "api-backend-service"
  | "documentation-knowledge-project";

export type WizardDocumentationDepth = "light" | "standard" | "deep" | "full";

export type FirstRunWizardDraft = {
  name: string;
  description: string;
  projectType: WizardProjectType;
  documentationDepth: WizardDocumentationDepth;
  targetAudience: string;
  primaryGoal: string;
  secondaryGoals: string[];
  constraints: string[];
  preferredStack: string;
  repoPath: string;
  firstSlice: string;
  aiAssistanceLevel: "low" | "medium" | "high";
};

export type FirstRunWizardStepId = "basics" | "blueprint" | "goals" | "repo" | "launch";

export type FirstRunWizardRecommendation = {
  archetypeLabel: string;
  blueprintMode: string;
  initialDocs: string[];
  contextPacks: string[];
  recommendedSkills: string[];
  firstActions: string[];
  repoFolders: string[];
  risks: string[];
};

export const defaultFirstRunWizardDraft: FirstRunWizardDraft = {
  name: "",
  description: "",
  projectType: "webapp",
  documentationDepth: "deep",
  targetAudience: "",
  primaryGoal: "",
  secondaryGoals: [""],
  constraints: [""],
  preferredStack: "",
  repoPath: "",
  firstSlice: "",
  aiAssistanceLevel: "high",
};

export const firstRunWizardSteps: Array<{ id: FirstRunWizardStepId; label: string; description: string }> = [
  { id: "basics", label: "Project instellen", description: "Naam, doel en doelgroep." },
  { id: "blueprint", label: "Documentatieprofiel", description: "Projecttype en documentatiediepte." },
  { id: "goals", label: "Eerste oplevering", description: "Succes, beperkingen en eerste implementatie." },
  { id: "repo", label: "Repositoryprofiel", description: "Technologie, structuur en passende vaardigheden." },
  { id: "launch", label: "Project maken", description: "Controleer, maak en start het werk." },
];

export type FirstRunWizardCompletion = {
  completedRequiredFields: number;
  requiredFieldCount: number;
  percentage: number;
  canCreate: boolean;
};

export const getFirstRunWizardCompletion = (draft: FirstRunWizardDraft): FirstRunWizardCompletion => {
  const requiredFields = [
    draft.name.trim().length > 1,
    draft.description.trim().length > 8,
    draft.primaryGoal.trim().length > 4,
  ];
  const completedRequiredFields = requiredFields.filter(Boolean).length;
  const requiredFieldCount = requiredFields.length;

  return {
    completedRequiredFields,
    requiredFieldCount,
    percentage: Math.round((completedRequiredFields / requiredFieldCount) * 100),
    canCreate: completedRequiredFields === requiredFieldCount,
  };
};

export const isFirstRunWizardStepValid = (
  draft: FirstRunWizardDraft,
  stepId: FirstRunWizardStepId,
) => {
  switch (stepId) {
    case "basics":
      return draft.name.trim().length > 1 && draft.description.trim().length > 8;
    case "blueprint":
      return Boolean(draft.projectType && draft.documentationDepth);
    case "goals":
      return draft.primaryGoal.trim().length > 4;
    case "repo":
      return Boolean(draft.aiAssistanceLevel);
    case "launch":
      return getFirstRunWizardCompletion(draft).canCreate;
  }
};

const projectTypeLabels: Record<WizardProjectType, string> = {
  webapp: "Webapplicatie",
  "mobile-app": "Mobiele app",
  "self-hosted-platform": "Zelfgehost platform",
  "ai-platform": "AI-ondersteund platform",
  "game-rom-hack": "Game / ROM hack",
  "browser-extension": "Browserextensie",
  "api-backend-service": "API- of backenddienst",
  "documentation-knowledge-project": "Documentatie- of kennisproject",
};

export const projectTypeOptions = Object.entries(projectTypeLabels).map(([value, label]) => ({ value: value as WizardProjectType, label }));

const depthLabels: Record<WizardDocumentationDepth, string> = {
  light: "Light - minimum viable docs",
  standard: "Standard - product + implementation docs",
  deep: "Deep - AI/Codex-ready docs",
  full: "Full - exhaustive design system",
};

export const documentationDepthOptions = Object.entries(depthLabels).map(([value, label]) => ({ value: value as WizardDocumentationDepth, label }));

const slugify = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "new-project";

const cleanList = (items: string[]) => items.map((item) => item.trim()).filter(Boolean);


const createUniqueProjectId = (baseId: string, existingIds: string[] = []) => {
  const existing = new Set(existingIds);
  if (!existing.has(baseId)) return baseId;

  for (let index = 2; index < 100; index += 1) {
    const candidate = `${baseId}-${index}`;
    if (!existing.has(candidate)) return candidate;
  }

  return `${baseId}-${Date.now().toString(36)}`;
};

export const getFirstRunWizardRecommendation = (draft: FirstRunWizardDraft): FirstRunWizardRecommendation => {
  const archetypeLabel = projectTypeLabels[draft.projectType];
  const stack = draft.preferredStack.trim() || "stack still to be selected";
  const firstSlice = draft.firstSlice.trim() || "define the first implementation slice";
  const depth = depthLabels[draft.documentationDepth];

  const baseDocs = [
    "Project Vision",
    "Project DNA",
    "Product Requirements",
    "Core Workflows",
    "Feature Map",
    "Implementation Roadmap",
  ];
  const architectureDocs = ["System Architecture", "Data Model", "API Contracts", "Frontend Architecture", "Backend Architecture"];
  const aiDocs = ["AI Role Definition", "Context Pack Strategy", "Review-before-Truth Policy", "Prompt Contracts"];
  const qualityDocs = ["Acceptance Criteria", "Validation Strategy", "Regression Memory", "Release Checklist"];
  const hasExistingRepositoryInput = Boolean(draft.repoPath.trim());
  const projectSpecificDocs: Record<WizardProjectType, string[]> = {
    webapp: ["Screen Map", "Route Map", "Component Patterns"],
    "mobile-app": ["Mobile UX Flow", "Notification UX", "Offline Storage Strategy"],
    "self-hosted-platform": ["Docker/Unraid Deployment", "Backup and Restore", "Runtime Readiness"],
    "ai-platform": ["Agent Boundaries", "Context Selection Strategy", "Hallucination Risk Policy"],
    "game-rom-hack": ["Game Design Pillars", "Quest/Event/Flag Map", "World Progression"],
    "browser-extension": ["Extension Permissions", "Content Script Flow", "Message Passing Contract"],
    "api-backend-service": ["Service Boundaries", "Persistence Strategy", "API Error Contract"],
    "documentation-knowledge-project": ["Knowledge Taxonomy", "Source Reliability Rules", "Document Lifecycle"],
  };

  const docs = [...baseDocs];
  if (["standard", "deep", "full"].includes(draft.documentationDepth)) docs.push(...architectureDocs, ...projectSpecificDocs[draft.projectType]);
  if (["deep", "full"].includes(draft.documentationDepth)) docs.push(...aiDocs, ...qualityDocs);
  if (draft.documentationDepth === "full") docs.push("Operations Manual", "Security Model", "Observability Plan", "Staleness/Regeneration Policy");

  const firstActions = [
    "Create the project memory and open Workspace.",
    ...(hasExistingRepositoryInput ? ["Import repository state in Repo Builder before generating a repo state snapshot."] : []),
    "Generate the Blueprint documentation graph.",
    "Generate the first ready design document.",
    "Review generated drafts before accepting them as project truth.",
    "Export repo-ready docs once the first documents are accepted.",
  ];

  return {
    archetypeLabel,
    blueprintMode: depth,
    initialDocs: Array.from(new Set(docs)).slice(0, draft.documentationDepth === "full" ? 28 : 20),
    contextPacks: [
      `${archetypeLabel} project DNA`,
      `${stack} implementation context`,
      `${firstSlice} first-slice handoff`,
      "Do-not-break rules and review policy",
    ],
    recommendedSkills: recommendSkillIdsForProjectProfile({
      projectType: draft.projectType,
      stack: draft.preferredStack,
      objective: draft.primaryGoal || draft.description,
      firstSlice,
    }),
    firstActions,
    repoFolders: [
      "docs/00-project",
      "docs/01-product",
      "docs/02-architecture",
      "docs/03-ai",
      "docs/05-implementation",
      "docs/07-quality",
      ".ai/context",
      ".ai/handoffs",
    ],
    risks: [
      "Project scope can grow too broad unless the first slice stays explicit.",
      "AI-generated docs must stay review-gated before becoming accepted truth.",
      "Architecture docs should be regenerated when core goals or constraints change.",
    ],
  };
};

export const createFirstRunTeamLanes = (recommendation: FirstRunWizardRecommendation): ProjectFirstRunLane[] => [
  {
    id: "architect",
    title: "Architecture lead",
    responsibility: "Turns the project type and first slice into a coherent design graph.",
    status: "ready",
    progress: 35,
    nextStep: `Plan ${recommendation.archetypeLabel} blueprint dependencies.`,
  },
  {
    id: "documentation",
    title: "Documentation lead",
    responsibility: "Creates draft design docs and keeps repo output paths consistent.",
    status: "ready",
    progress: 30,
    nextStep: `Generate the first ${recommendation.initialDocs[0] ?? "design"} draft.`,
  },
  {
    id: "review",
    title: "Review lead",
    responsibility: "Keeps generated intake and documentation review-gated before truth.",
    status: "active",
    progress: 45,
    nextStep: "Review first-run intake and blueprint seed items.",
  },
  {
    id: "delivery",
    title: "Delivery lead",
    responsibility: "Prepares the first implementation handoff only after context is ready.",
    status: "ready",
    progress: 25,
    nextStep: "Prepare first-slice handoff from starter context packs.",
  },
  {
    id: "release",
    title: "Release lead",
    responsibility: "Keeps export, runtime, and validation steps visible before repo delivery.",
    status: "ready",
    progress: 20,
    nextStep: "Prepare accepted-only repo export once docs are reviewed.",
  },
];

export const createFirstRunStarterMarkdown = (draft: FirstRunWizardDraft) => {
  const recommendation = getFirstRunWizardRecommendation(draft);
  const goals = [draft.primaryGoal, ...cleanList(draft.secondaryGoals)].filter(Boolean);
  const constraints = cleanList(draft.constraints);

  return `# ${draft.name.trim() || "New Project"} - ProjectBrain Starter Brief\n\n## Project intake\n\n- **Type:** ${recommendation.archetypeLabel}\n- **Documentation depth:** ${recommendation.blueprintMode}\n- **Audience:** ${draft.targetAudience.trim() || "To be defined"}\n- **Preferred stack:** ${draft.preferredStack.trim() || "To be defined"}\n- **Repository path:** ${draft.repoPath.trim() || "To be defined"}\n- **AI assistance:** ${draft.aiAssistanceLevel}\n\n## Description\n\n${draft.description.trim() || "No description provided yet."}\n\n## Goals\n\n${goals.length ? goals.map((goal) => `- ${goal}`).join("\n") : "- Define the first success criteria."}\n\n## Constraints\n\n${constraints.length ? constraints.map((constraint) => `- ${constraint}`).join("\n") : "- Add constraints before implementation."}\n\n## First implementation slice\n\n${draft.firstSlice.trim() || "Define a small first slice before generating implementation prompts."}\n\n## Recommended documentation graph\n\n${recommendation.initialDocs.map((doc, index) => `${index + 1}. ${doc}`).join("\n")}\n\n## Recommended context packs\n\n${recommendation.contextPacks.map((pack) => `- ${pack}`).join("\n")}\n\n## Recommended Codex skills\n\n${recommendation.recommendedSkills.map((skill) => `- ${skill}`).join("\n")}\n\n## First actions\n\n${recommendation.firstActions.map((action) => `- ${action}`).join("\n")}\n`;
};

const createTrust = (source: string, now: string): TrustMetadata => ({
  source,
  confidence: 72,
  evidence: [],
  lastChecked: now,
  approvalState: "pending",
});


const createStarterContextPacks = (
  projectId: string,
  draft: FirstRunWizardDraft,
  recommendation: FirstRunWizardRecommendation,
  trust: TrustMetadata,
  now: string,
): ContextPack[] => {
  const constraints = cleanList(draft.constraints);
  const firstSlice = draft.firstSlice.trim() || draft.primaryGoal.trim() || "First implementation slice";
  const stack = draft.preferredStack.trim() || "Stack still to be selected";

  const quality = {
    dnaIncluded: true,
    constitutionIncluded: false,
    constraintsIncluded: constraints.length > 0,
    featuresIncluded: true,
    evidenceIncluded: false,
    risksIncluded: true,
    memoryIncluded: true,
    doNotBreakIncluded: true,
    verificationIncluded: false,
    score: constraints.length ? 74 : 68,
  };

  return [
    {
      id: "cp-first-run-dna",
      projectId,
      title: recommendation.contextPacks[0],
      category: "business",
      dna: {
        vision: draft.description.trim() || draft.primaryGoal.trim() || "Define the project vision.",
        goals: [draft.primaryGoal, ...cleanList(draft.secondaryGoals)].filter(Boolean),
        nonGoals: ["Do not start implementation before the first blueprint docs are reviewed."],
        targetAudience: draft.targetAudience.trim() || "To be defined",
        principles: ["Context before implementation", "Review before truth"],
        successMetrics: [{ metric: "accepted-blueprint-documents", target: ">= 3", targetValue: 3, operator: ">=" }],
        maturityStage: "Discovery",
        revision: 1,
        updatedAt: now,
      },
      summary: `Starter context for ${recommendation.archetypeLabel}. This pack contains the project intake, primary goal, target audience and first-slice direction captured by project setup.`,
      assumptions: ["Project intake is still pending review and should be converted into accepted truth before deep implementation."],
      constraints,
      evidence: [],
      signals: [recommendation.archetypeLabel, draft.documentationDepth, firstSlice, stack],
      featureIds: ["f-project-intake", "f-blueprint-docs"],
      taskIds: ["T-WIZ-01", "T-WIZ-02"],
      architectureNotes: [`Preferred stack: ${stack}`],
      risks: recommendation.risks,
      quality,
      currentFocus: {
        id: "fa-first-slice",
        title: "First implementation slice",
        purpose: "delivery",
      },
      trust,
      generatedBy: "manual",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "cp-first-run-slice",
      projectId,
      title: recommendation.contextPacks[2],
      category: "feature",
      dna: {
        vision: firstSlice,
        goals: [draft.primaryGoal || firstSlice],
        nonGoals: ["Do not broaden the first slice until the starter docs are reviewed."],
        targetAudience: draft.targetAudience.trim() || "To be defined",
        principles: ["Small vertical slice first", "Keep generated docs review-gated"],
        successMetrics: [{ metric: "first-slice-ready", target: "= true", operator: "=" }],
        maturityStage: "Definition",
        revision: 1,
        updatedAt: now,
      },
      summary: `Implementation handoff context for the first slice: ${firstSlice}.`,
      assumptions: ["The first slice may still need refinement after the first blueprint graph is generated."],
      constraints,
      evidence: [],
      signals: ["first-slice", firstSlice, stack, "handoff"],
      featureIds: ["f-blueprint-docs"],
      taskIds: ["T-WIZ-02"],
      risks: ["First slice may be too broad unless reduced to one buildable vertical path."],
      quality: { ...quality, score: Math.max(quality.score - 4, 60) },
      currentFocus: {
        id: "fa-first-slice",
        title: "First implementation slice",
        purpose: "delivery",
      },
      trust,
      generatedBy: "manual",
      createdAt: now,
      updatedAt: now,
    },
  ];
};

const createStarterDocumentationItems = (
  projectId: string,
  recommendation: FirstRunWizardRecommendation,
  trust: TrustMetadata,
  now: string,
): DocumentationItem[] =>
  recommendation.initialDocs.slice(0, 6).map((doc, index) => ({
    id: `doc-first-run-${index + 1}`,
    projectId,
    title: doc,
    kind: index < 2 ? "README summary" : index < 4 ? "feature specs" : "architecture docs",
    status: "generated pending approval",
    linkedFeatureIds: ["f-blueprint-docs"],
    lastUpdated: now,
    primaryContextPackId: "cp-first-run-dna",
    selectedContextPackIds: ["cp-first-run-dna", "cp-first-run-slice"],
    contextSelectionSummary: "Seeded by project setup and ready to be generated/reviewed through Blueprint Engine.",
    approvalState: "pending",
  }));

const createStarterReviewItems = (
  projectId: string,
  draft: FirstRunWizardDraft,
  recommendation: FirstRunWizardRecommendation,
  trust: TrustMetadata,
  now: string,
): ReviewQueueItem[] => [
  {
    id: "rq-first-run-intake",
    projectId,
    type: "assumption",
    title: "Review first-run project intake",
    description: `Confirm the initial scope for ${draft.name.trim() || recommendation.archetypeLabel}, including goal, constraints, target audience and first slice.`,
    priority: "important",
    source: "Project setup",
    confidence: trust.confidence,
    evidenceStrength: "weak",
    verificationState: "needs evidence",
    suggestedAction: "Accept the intake as project truth or edit it before generating implementation tasks.",
    availableActions: ["accept", "edit", "reject"],
    attribution: {
      createdBy: "chatgpt",
      originalInput: draft.description,
      approvalState: "pending",
    },
    createdAt: now,
  },
  {
    id: "rq-first-run-blueprint",
    projectId,
    type: "documentation update",
    title: "Generate and review first blueprint document",
    description: `Start the ${recommendation.blueprintMode} documentation graph and review the first generated design document before exporting repo docs.`,
    priority: "important",
    source: "Project setup",
    confidence: 70,
    evidenceStrength: "weak",
    verificationState: "unverified",
    suggestedAction: "Open Blueprint Engine and generate the next ready document.",
    availableActions: ["accept", "convert", "reject"],
    attribution: {
      createdBy: "chatgpt",
      originalInput: recommendation.initialDocs.join(", "),
      approvalState: "pending",
    },
    createdAt: now,
  },
];

const createStarterOperatingLog = (
  projectId: string,
  recommendation: FirstRunWizardRecommendation,
  now: string,
): OperatingLogEntry[] => [
  {
    id: "log-first-run-created",
    projectId,
    timestamp: now,
    type: "project update",
    title: "Project created through unified project setup",
    summary: `Seeded ${recommendation.archetypeLabel} with ${recommendation.initialDocs.length} recommended blueprint documents and ${recommendation.contextPacks.length} context-pack seeds.`,
    linkedEntityIds: ["f-project-intake", "f-blueprint-docs"],
    source: "Project setup",
  },
];

export const createProjectFromFirstRunDraft = (draft: FirstRunWizardDraft, existingProjectIds: string[] = []): Project => {
  const now = new Date().toISOString();
  const projectId = createUniqueProjectId(slugify(draft.name || draft.projectType), existingProjectIds);
  const recommendation = getFirstRunWizardRecommendation(draft);
  const goals = [draft.primaryGoal, ...cleanList(draft.secondaryGoals)].filter(Boolean);
  const constraints = cleanList(draft.constraints);
  const trust = createTrust("Project setup", now);

  const featureGroups: FeatureGroup[] = [
    {
      id: "foundation",
      name: "Foundation",
      description: "First-run foundation generated by ProjectBrain project setup.",
      focusArea: "delivery",
      features: [
        {
          id: "f-project-intake",
          name: "Project Intake",
          description: "Capture and review the initial project scope, audience, constraints and first slice.",
          status: "In Progress",
          lifecycle: "active",
          intent: "Turn the project setup intake into accepted project truth.",
          evidenceStrength: "weak",
          confidence: 70,
          health: 72,
          bugs: [],
          tasks: [
            {
              id: "T-WIZ-01",
              title: "Review first-run starter brief",
              priority: "High",
              status: "Todo",
              dueDate: now.slice(0, 10),
              feature: "f-project-intake",
            },
          ],
          decisions: [],
          codeEvidence: [],
          aiSuggestions: [],
          trust,
        },
        {
          id: "f-blueprint-docs",
          name: "Blueprint Documentation",
          description: `Generate ${recommendation.blueprintMode.toLowerCase()} documentation for ${recommendation.archetypeLabel}.`,
          status: "Todo",
          lifecycle: "planned",
          intent: "Create the design documentation graph before implementation starts.",
          evidenceStrength: "weak",
          confidence: 66,
          health: 68,
          bugs: [],
          tasks: [
            {
              id: "T-WIZ-02",
              title: "Generate first ready blueprint document",
              priority: "High",
              status: "Todo",
              dueDate: now.slice(0, 10),
              feature: "f-blueprint-docs",
            },
          ],
          decisions: [],
          codeEvidence: [],
          aiSuggestions: [],
          trust,
        },
      ],
    },
  ];

  const workspaceState: WorkspaceState = {
    projectId,
    primaryObjective: draft.firstSlice.trim() || draft.primaryGoal.trim() || "Define and validate the first implementation slice.",
    focusAreas: [
      {
        id: "fa-first-slice",
        title: "First implementation slice",
        purpose: "delivery",
        owner: "Project owner",
        confidence: 3,
        summary: draft.firstSlice.trim() || "The first slice still needs to be made explicit.",
        state: "active",
        entities: [
          {
            entityType: "feature",
            entityId: "f-project-intake",
            projectId,
            label: "Project Intake",
            link: `/projects/${projectId}/features/f-project-intake`,
          },
          {
            entityType: "feature",
            entityId: "f-blueprint-docs",
            projectId,
            label: "Blueprint Documentation",
            link: `/projects/${projectId}/features/f-blueprint-docs`,
          },
        ],
      },
    ],
    openTasksCount: 2,
    openBugCount: 0,
    activeSection: "workspace",
    updatedAt: now,
    notes: [
      `Created through unified project setup as ${recommendation.archetypeLabel}.`,
      `Recommended docs: ${recommendation.initialDocs.slice(0, 5).join(", ")}.`,
    ],
  };

  const projectConstraints: ProjectConstraint[] = constraints.map((constraint, index) => ({
    id: `con-wiz-${index + 1}`,
    projectId,
    title: constraint.length > 72 ? `${constraint.slice(0, 69)}...` : constraint,
    description: constraint,
    category: "delivery",
    status: "proposed",
    intent: "Captured during first-run project intake.",
  }));

  const principles: ProjectPrinciple[] = [
    {
      id: "pri-wiz-context-first",
      projectId,
      title: "Context before implementation",
      description: "Generate and review project documentation before implementation prompts are used.",
      intent: "Keep AI work grounded in accepted project context.",
      status: "active",
    },
    {
      id: "pri-wiz-review-truth",
      projectId,
      title: "Review before truth",
      description: "Generated documents and assumptions enter review before they become accepted truth.",
      intent: "Prevent hallucinated or premature project knowledge.",
      status: "active",
    },
  ];
  const hasExistingRepositoryInput = Boolean(draft.repoPath.trim());

  const project: Project = {
    id: projectId,
    name: draft.name.trim() || recommendation.archetypeLabel,
    description: draft.description.trim() || `First-run ${recommendation.archetypeLabel.toLowerCase()} project created from ProjectBrain project setup.`,
    health: 68,
    healthStatus: "warn",
    lastSync: now,
    domain: draft.projectType,
    status: "active",
    createdAt: now,
    updatedAt: now,
    featureGroups,
    memoryRules: [],
    promptTemplates: [
      { id: "tmpl-first-slice", name: "First Slice", description: "Generate the first implementation task from the accepted project docs.", icon: "Sparkles" },
      { id: "tmpl-docs", name: "Design Docs", description: "Generate design documentation from the project blueprint.", icon: "FileText" },
    ],
    dna: {
      vision: draft.description.trim() || draft.primaryGoal.trim() || "Define a strong project vision.",
      goals: goals.length ? goals : ["Define the first implementation slice", "Generate accepted design documentation"],
      nonGoals: ["Do not generate implementation prompts before project context is reviewed"],
      targetAudience: draft.targetAudience.trim() || "To be defined during project intake",
      principles: principles.map((principle) => principle.title),
      successMetrics: [
        { metric: "accepted-blueprint-documents", target: ">= 3", targetValue: 3, operator: ">=" },
        { metric: "first-slice-ready", target: "= true", operator: "=" },
      ],
      maturityStage: "Discovery",
      revision: 1,
      updatedAt: now,
    },
    constraints: projectConstraints,
    principles,
    activeContextPackId: "cp-first-run-dna",
    workspaceState: { ...workspaceState, activeContextPackId: "cp-first-run-dna" },
    firstRun: {
      completedAt: now,
      archetypeLabel: recommendation.archetypeLabel,
      documentationDepth: recommendation.blueprintMode,
      starterBrief: createFirstRunStarterMarkdown(draft),
      nextActions: [
        { id: "first-run-review", label: "Review intake", description: "Approve or edit the setup intake before it becomes accepted truth.", route: `/projects/${projectId}/review-queue`, status: "recommended", owner: "review", expectedOutput: "Reviewed starter intake item" },
        ...(hasExistingRepositoryInput
          ? [{ id: "first-run-repo-intake", label: "Import repository state", description: "Paste repository tree, manifest or repo summary evidence into Repo Builder before treating repo shape as truth.", route: `/projects/${projectId}/repo-builder#repository-intake`, status: "recommended" as const, owner: "delivery", expectedOutput: "Repository intake with detected stack, matched skills and repo gaps" }]
          : []),
        { id: "first-run-blueprint", label: "Generate blueprint graph", description: "Open Blueprint Engine and generate the first ready design document.", route: `/projects/${projectId}/blueprint`, status: "ready", owner: "architect", expectedOutput: "Blueprint graph and first document draft" },
        { id: "first-run-context", label: "Inspect starter context", description: "Check the generated starter context packs before using AI handoffs.", route: `/projects/${projectId}/context-packs`, status: "ready", owner: "documentation", expectedOutput: "Starter context packs verified for handoff use" },
        { id: "first-run-implementation", label: "Generate first implementation task", description: "Create the first review-gated task that can be executed with Prompt Builder or Codex handoff.", route: `/projects/${projectId}/workspace?next=implementation`, status: "recommended", owner: "delivery", expectedOutput: "First implementation task waiting in Review Queue" },
        { id: "first-run-export", label: "Export repo docs", description: "Export accepted blueprint docs when the first documents have been reviewed.", route: `/projects/${projectId}/blueprint`, status: "optional", owner: "release", expectedOutput: "Repo-ready docs export plan" },
      ] as ProjectFirstRunAction[],
      recommendedDocs: recommendation.initialDocs,
      recommendedContextPacks: recommendation.contextPacks,
      recommendedSkills: recommendation.recommendedSkills,
      repoFolders: recommendation.repoFolders,
      repositoryProfile: {
        preferredStack: draft.preferredStack.trim(),
        ...(draft.repoPath.trim() ? { repository: draft.repoPath.trim() } : {}),
      },
      firstSlice: draft.firstSlice.trim() || draft.primaryGoal.trim() || "Define the first implementation slice.",
      aiAssistanceLevel: draft.aiAssistanceLevel,
      lanes: createFirstRunTeamLanes(recommendation),
      sprints: [],
    },
    starterContextPacks: createStarterContextPacks(projectId, draft, recommendation, trust, now),
    starterDocumentationItems: createStarterDocumentationItems(projectId, recommendation, trust, now),
    starterReviewItems: createStarterReviewItems(projectId, draft, recommendation, trust, now),
    starterOperatingLog: createStarterOperatingLog(projectId, recommendation, now),
    codexSkills: recommendation.recommendedSkills.map((skillId) => ({
      skillId,
      enabled: true,
      source: "start-flow",
      notes: "Recommended during unified project setup.",
      updatedAt: now,
    })),
    disabledCodexSkillIds: [],
  };

  project.brainstorms = [
    createBrainstormSession(
      project,
      {
        title: `${project.name} first-run idea exploration`,
        prompt: `${draft.description.trim()}\n\nPrimary goal: ${draft.primaryGoal.trim()}\nFirst slice: ${draft.firstSlice.trim() || "To be refined"}`,
        scope: "project",
        mode: "structure",
      },
      "wizard",
    ),
  ];

  return project;
};
