import type { ContextPack, ID, Project } from "./model";
import { selectContextPacksLocally, type ContextPackSelectionResponse } from "./contextPackSelector";

export type BlueprintDepth = "light" | "standard" | "deep" | "full";

export type BlueprintArchetypeId =
  | "webapp"
  | "mobile-app"
  | "self-hosted-platform"
  | "ai-platform"
  | "game-rom-hack"
  | "browser-extension"
  | "api-backend-service"
  | "documentation-knowledge-project";

export type BlueprintClusterId =
  | "project"
  | "product"
  | "ux"
  | "architecture"
  | "ai-context"
  | "frontend"
  | "backend"
  | "data"
  | "game-design"
  | "implementation"
  | "operations"
  | "quality";

export type BlueprintNodeStatus = "pending" | "ready" | "blocked" | "needs_review" | "accepted" | "stale" | "exported";

export type BlueprintNodeKind =
  | "project-vision"
  | "project-dna"
  | "product-requirements"
  | "user-personas"
  | "core-workflows"
  | "feature-map"
  | "ux-architecture"
  | "screen-map"
  | "system-architecture"
  | "frontend-architecture"
  | "backend-architecture"
  | "api-contracts"
  | "data-model"
  | "ai-role-definition"
  | "context-pack-strategy"
  | "prompt-contracts"
  | "review-before-truth-policy"
  | "game-design-pillars"
  | "quest-event-flag-map"
  | "implementation-roadmap"
  | "repo-structure"
  | "deployment-plan"
  | "validation-strategy"
  | "acceptance-criteria";

export interface BlueprintTemplateNode {
  id: string;
  kind: BlueprintNodeKind;
  title: string;
  cluster: BlueprintClusterId;
  requiredDepth: BlueprintDepth;
  dependsOn: string[];
  outputPath: string;
  purpose: string;
  requiredContext: string[];
  qualityChecks: string[];
  produces: string[];
  appliesTo?: BlueprintArchetypeId[];
}

export interface BlueprintArchetype {
  id: BlueprintArchetypeId;
  label: string;
  summary: string;
  signals: string[];
  recommendedDepth: BlueprintDepth;
  clusters: BlueprintClusterId[];
}

export interface BlueprintNode extends BlueprintTemplateNode {
  projectId: ID;
  status: BlueprintNodeStatus;
  dependencyTitles: string[];
  blockedBy: string[];
  generationOrder: number;
  contextSelection: ContextPackSelectionResponse;
  promptPreview: string;
  exportReady: boolean;
  documentationItemId?: ID;
  reviewItemId?: ID;
  latestRunId?: ID;
  staleReason?: string;
}

export interface BlueprintClusterSummary {
  id: BlueprintClusterId;
  label: string;
  planned: number;
  ready: number;
  blocked: number;
  exportPaths: string[];
}

export interface BlueprintPlan {
  id: ID;
  projectId: ID;
  archetype: BlueprintArchetype;
  depth: BlueprintDepth;
  status: "planned" | "ready" | "blocked";
  generatedAt: string;
  intakeSummary: string;
  assumptions: string[];
  documentRoot: string;
  totalNodes: number;
  readyNodes: number;
  blockedNodes: number;
  clusters: BlueprintClusterSummary[];
  nodes: BlueprintNode[];
  exportManifest: string[];
  recommendedNextActions: string[];
}

const depthRank: Record<BlueprintDepth, number> = {
  light: 1,
  standard: 2,
  deep: 3,
  full: 4,
};

export const blueprintArchetypes: BlueprintArchetype[] = [
  {
    id: "webapp",
    label: "Web application",
    summary: "A browser-based application with product, UX, frontend, backend, data and deployment documentation needs.",
    signals: ["web", "react", "vite", "frontend", "backend", "dashboard", "app"],
    recommendedDepth: "standard",
    clusters: ["project", "product", "ux", "architecture", "frontend", "backend", "data", "implementation", "quality"],
  },
  {
    id: "mobile-app",
    label: "Mobile-first app",
    summary: "A smartphone-centered product where UX flows, notification behavior and offline/local state need early specification.",
    signals: ["mobile", "ios", "android", "react native", "flutter", "notification", "offline"],
    recommendedDepth: "standard",
    clusters: ["project", "product", "ux", "architecture", "frontend", "data", "implementation", "quality"],
  },
  {
    id: "self-hosted-platform",
    label: "Self-hosted platform",
    summary: "A deployable platform with operational docs, Docker/Unraid assumptions, persistence, backup and reliability concerns.",
    signals: ["self-hosted", "docker", "unraid", "homelab", "postgres", "backup", "container"],
    recommendedDepth: "deep",
    clusters: ["project", "product", "architecture", "frontend", "backend", "data", "operations", "implementation", "quality"],
  },
  {
    id: "ai-platform",
    label: "AI-assisted platform",
    summary: "A project where AI behavior, context selection, review discipline, prompt contracts and truth boundaries must be documented.",
    signals: ["ai", "context", "prompt", "codex", "model", "agent", "review", "truth", "memory"],
    recommendedDepth: "deep",
    clusters: ["project", "product", "architecture", "ai-context", "backend", "data", "implementation", "quality"],
  },
  {
    id: "game-rom-hack",
    label: "Game / ROM-hack design",
    summary: "A game-design-heavy project with lore, progression, quests, flags, events, encounter rules and implementation constraints.",
    signals: ["game", "rom", "hack", "pokemon", "quest", "flags", "lore", "event", "region"],
    recommendedDepth: "full",
    clusters: ["project", "product", "game-design", "architecture", "implementation", "quality"],
  },
  {
    id: "browser-extension",
    label: "Browser extension",
    summary: "A browser-extension project with permissions, content scripts, background service, capture rules and integration docs.",
    signals: ["extension", "chrome", "firefox", "manifest", "content script", "background", "permissions"],
    recommendedDepth: "standard",
    clusters: ["project", "product", "ux", "architecture", "frontend", "implementation", "quality"],
  },
  {
    id: "api-backend-service",
    label: "API / backend service",
    summary: "A backend-first service where data ownership, API contracts, reliability, security and operations drive the documentation graph.",
    signals: ["api", "backend", "service", "fastify", "database", "prisma", "endpoint", "integration"],
    recommendedDepth: "deep",
    clusters: ["project", "architecture", "backend", "data", "operations", "implementation", "quality"],
  },
  {
    id: "documentation-knowledge-project",
    label: "Documentation / knowledge system",
    summary: "A documentation-heavy project that needs taxonomy, source discipline, versioning, truth boundaries and export structure.",
    signals: ["documentation", "knowledge", "wiki", "docs", "memory", "taxonomy", "source", "legal"],
    recommendedDepth: "deep",
    clusters: ["project", "product", "ai-context", "data", "implementation", "quality"],
  },
];

const commonNodes: BlueprintTemplateNode[] = [
  {
    id: "project-vision",
    kind: "project-vision",
    title: "Project Vision",
    cluster: "project",
    requiredDepth: "light",
    dependsOn: [],
    outputPath: "docs/00-project/project-vision.md",
    purpose: "Define why the project exists, who it serves and what success means before implementation starts.",
    requiredContext: ["project name", "domain", "target audience", "goals", "non-goals"],
    qualityChecks: ["States target audience", "Separates goals from non-goals", "Defines success metrics", "Avoids implementation detail creep"],
    produces: ["north-star summary", "scope boundary", "success criteria"],
  },
  {
    id: "project-dna",
    kind: "project-dna",
    title: "Project DNA",
    cluster: "project",
    requiredDepth: "light",
    dependsOn: ["project-vision"],
    outputPath: "docs/00-project/project-dna.md",
    purpose: "Turn the project identity into reusable AI context that can be injected into prompts and future documentation nodes.",
    requiredContext: ["vision", "principles", "constraints", "maturity stage"],
    qualityChecks: ["Includes principles", "Includes explicit constraints", "Mentions maturity", "Is reusable as AI context"],
    produces: ["AI-ready project identity", "principles", "constraints"],
  },
  {
    id: "product-requirements",
    kind: "product-requirements",
    title: "Product Requirements",
    cluster: "product",
    requiredDepth: "standard",
    dependsOn: ["project-vision", "project-dna"],
    outputPath: "docs/01-product/product-requirements.md",
    purpose: "Translate the vision into user-facing capabilities, priorities and explicit boundaries.",
    requiredContext: ["goals", "target audience", "existing feature groups", "known risks"],
    qualityChecks: ["Prioritizes capabilities", "Contains explicit out-of-scope items", "Links requirements to user value", "Avoids vague feature buckets"],
    produces: ["functional requirements", "priority map", "scope decisions"],
  },
  {
    id: "user-personas",
    kind: "user-personas",
    title: "User Personas and Usage Context",
    cluster: "product",
    requiredDepth: "standard",
    dependsOn: ["project-vision"],
    outputPath: "docs/01-product/user-personas.md",
    purpose: "Document who uses the product, what they are trying to achieve and which constraints shape the UX.",
    requiredContext: ["target audience", "domain", "workflows"],
    qualityChecks: ["Uses concrete user situations", "Avoids marketing personas", "Lists pain points", "Links to workflows"],
    produces: ["personas", "job stories", "usage constraints"],
  },
  {
    id: "core-workflows",
    kind: "core-workflows",
    title: "Core Workflows",
    cluster: "product",
    requiredDepth: "standard",
    dependsOn: ["product-requirements", "user-personas"],
    outputPath: "docs/01-product/core-workflows.md",
    purpose: "Define the main user journeys so AI implementation work has a stable behavioral target.",
    requiredContext: ["requirements", "personas", "feature map"],
    qualityChecks: ["Each workflow has trigger, steps and outcome", "Covers empty/error states", "Links to features", "Can become acceptance tests"],
    produces: ["workflow list", "edge cases", "acceptance anchors"],
  },
  {
    id: "feature-map",
    kind: "feature-map",
    title: "Feature Map",
    cluster: "product",
    requiredDepth: "standard",
    dependsOn: ["product-requirements"],
    outputPath: "docs/01-product/feature-map.md",
    purpose: "Create a structured feature inventory with statuses, dependencies and AI implementation boundaries.",
    requiredContext: ["feature groups", "tasks", "bugs", "decisions"],
    qualityChecks: ["Groups features logically", "Shows statuses", "Captures dependencies", "Marks uncertain items"],
    produces: ["feature inventory", "dependency hints", "implementation slices"],
  },
  {
    id: "system-architecture",
    kind: "system-architecture",
    title: "System Architecture",
    cluster: "architecture",
    requiredDepth: "standard",
    dependsOn: ["project-dna", "core-workflows", "feature-map"],
    outputPath: "docs/02-architecture/system-architecture.md",
    purpose: "Define the system shape, boundaries, modules, integration points and architectural risks.",
    requiredContext: ["stack", "constraints", "feature map", "known risks"],
    qualityChecks: ["Names system boundaries", "Separates frontend/backend/data", "Lists risks", "Defines extension points"],
    produces: ["module map", "architecture principles", "risk register"],
  },
  {
    id: "implementation-roadmap",
    kind: "implementation-roadmap",
    title: "Implementation Roadmap",
    cluster: "implementation",
    requiredDepth: "standard",
    dependsOn: ["feature-map", "system-architecture"],
    outputPath: "docs/05-implementation/implementation-roadmap.md",
    purpose: "Break the project into safe delivery phases and Codex-ready implementation slices.",
    requiredContext: ["feature priorities", "architecture", "risks", "validation commands"],
    qualityChecks: ["Defines ordered phases", "Each phase has validation", "Highlights risks", "Can generate tasks"],
    produces: ["phases", "task slices", "validation checkpoints"],
  },
  {
    id: "validation-strategy",
    kind: "validation-strategy",
    title: "Validation Strategy",
    cluster: "quality",
    requiredDepth: "standard",
    dependsOn: ["core-workflows", "system-architecture"],
    outputPath: "docs/07-quality/validation-strategy.md",
    purpose: "Define how generated work is checked before being trusted, merged or used as future AI context.",
    requiredContext: ["workflows", "risks", "build commands", "review policy"],
    qualityChecks: ["Lists smoke checks", "Defines acceptance gates", "Includes regression memory", "Protects review-before-truth"],
    produces: ["smoke matrix", "quality gates", "regression prevention rules"],
  },
  {
    id: "acceptance-criteria",
    kind: "acceptance-criteria",
    title: "Acceptance Criteria",
    cluster: "quality",
    requiredDepth: "standard",
    dependsOn: ["core-workflows", "feature-map", "validation-strategy"],
    outputPath: "docs/07-quality/acceptance-criteria.md",
    purpose: "Turn requirements and workflows into testable definitions of done.",
    requiredContext: ["requirements", "workflows", "feature map", "validation strategy"],
    qualityChecks: ["Uses testable language", "Covers edge cases", "Links to workflows", "Does not approve unreviewed truth"],
    produces: ["definition of done", "workflow criteria", "edge-case checklist"],
  },
];

const specializedNodes: BlueprintTemplateNode[] = [
  {
    id: "ux-architecture",
    kind: "ux-architecture",
    title: "UX Architecture",
    cluster: "ux",
    requiredDepth: "standard",
    dependsOn: ["user-personas", "core-workflows"],
    outputPath: "docs/04-ux/information-architecture.md",
    purpose: "Define navigation, layout hierarchy and cross-device UX rules before screen-level implementation.",
    requiredContext: ["personas", "workflows", "mobile constraints", "feature map"],
    qualityChecks: ["Defines navigation", "Defines responsive behavior", "Covers empty states", "Keeps user flow primary"],
    produces: ["navigation model", "screen hierarchy", "responsive rules"],
    appliesTo: ["webapp", "mobile-app", "self-hosted-platform", "browser-extension", "ai-platform"],
  },
  {
    id: "screen-map",
    kind: "screen-map",
    title: "Screen Map",
    cluster: "ux",
    requiredDepth: "deep",
    dependsOn: ["ux-architecture", "feature-map"],
    outputPath: "docs/04-ux/screen-map.md",
    purpose: "Map every important screen to its data, actions, states and dependencies.",
    requiredContext: ["UX architecture", "feature map", "frontend architecture"],
    qualityChecks: ["Lists screen states", "Lists primary actions", "Links screens to features", "Marks real/mock data needs"],
    produces: ["screen inventory", "state map", "UI implementation checklist"],
    appliesTo: ["webapp", "mobile-app", "self-hosted-platform", "browser-extension", "ai-platform"],
  },
  {
    id: "frontend-architecture",
    kind: "frontend-architecture",
    title: "Frontend Architecture",
    cluster: "frontend",
    requiredDepth: "standard",
    dependsOn: ["system-architecture", "ux-architecture"],
    outputPath: "docs/02-architecture/frontend-architecture.md",
    purpose: "Define frontend layers, routing, state ownership, component boundaries and data-loading rules.",
    requiredContext: ["UX architecture", "system architecture", "context packs", "current frontend routes"],
    qualityChecks: ["Defines route groups", "Defines state ownership", "Mentions loading/error/empty states", "Prevents mock/real drift"],
    produces: ["route model", "component rules", "state/data contracts"],
    appliesTo: ["webapp", "mobile-app", "self-hosted-platform", "browser-extension", "ai-platform"],
  },
  {
    id: "backend-architecture",
    kind: "backend-architecture",
    title: "Backend Architecture",
    cluster: "backend",
    requiredDepth: "standard",
    dependsOn: ["system-architecture", "data-model"],
    outputPath: "docs/02-architecture/backend-architecture.md",
    purpose: "Define API layering, services, repositories, validation, persistence ownership and failure modes.",
    requiredContext: ["system architecture", "data model", "API routes", "runtime constraints"],
    qualityChecks: ["Defines API boundaries", "Defines repository ownership", "Lists failure modes", "Mentions idempotency where relevant"],
    produces: ["service boundaries", "repository rules", "API runtime risks"],
    appliesTo: ["webapp", "self-hosted-platform", "ai-platform", "api-backend-service"],
  },
  {
    id: "data-model",
    kind: "data-model",
    title: "Data Model",
    cluster: "data",
    requiredDepth: "standard",
    dependsOn: ["feature-map", "system-architecture"],
    outputPath: "docs/02-architecture/data-model.md",
    purpose: "Define core entities, ownership, lifecycle and migration risks before persistence work expands.",
    requiredContext: ["features", "workflows", "database constraints", "truth model"],
    qualityChecks: ["Lists entities", "Defines ownership", "Mentions lifecycle", "Flags migration risks"],
    produces: ["entity list", "relationship notes", "persistence risks"],
    appliesTo: ["webapp", "mobile-app", "self-hosted-platform", "ai-platform", "api-backend-service", "documentation-knowledge-project"],
  },
  {
    id: "api-contracts",
    kind: "api-contracts",
    title: "API Contracts",
    cluster: "backend",
    requiredDepth: "deep",
    dependsOn: ["backend-architecture", "data-model"],
    outputPath: "docs/02-architecture/api-contracts.md",
    purpose: "Specify request/response shapes, errors, pagination and review boundaries for frontend/backend alignment.",
    requiredContext: ["backend architecture", "data model", "frontend needs"],
    qualityChecks: ["Lists endpoints", "Defines response envelopes", "Defines errors", "Mentions compatibility/versioning"],
    produces: ["endpoint contracts", "DTO inventory", "integration checklist"],
    appliesTo: ["webapp", "self-hosted-platform", "ai-platform", "api-backend-service"],
  },
  {
    id: "ai-role-definition",
    kind: "ai-role-definition",
    title: "AI Role Definition",
    cluster: "ai-context",
    requiredDepth: "standard",
    dependsOn: ["project-dna", "validation-strategy"],
    outputPath: "docs/03-ai/ai-role-definition.md",
    purpose: "Define what AI may do, what it may not do, and how AI output becomes reviewed project truth.",
    requiredContext: ["project DNA", "review queue", "accepted truth", "risk policy"],
    qualityChecks: ["States AI boundaries", "Requires review", "Defines allowed outputs", "Mentions uncertainty handling"],
    produces: ["AI operating rules", "review discipline", "uncertainty policy"],
    appliesTo: ["ai-platform", "documentation-knowledge-project", "self-hosted-platform"],
  },
  {
    id: "context-pack-strategy",
    kind: "context-pack-strategy",
    title: "Context Pack Strategy",
    cluster: "ai-context",
    requiredDepth: "deep",
    dependsOn: ["ai-role-definition", "feature-map"],
    outputPath: "docs/03-ai/context-pack-strategy.md",
    purpose: "Define how context packs are selected, refreshed, scoped and audited for AI and Codex work.",
    requiredContext: ["context packs", "selector decisions", "memory rules", "feature map"],
    qualityChecks: ["Defines pack categories", "Defines freshness rules", "Defines selector rationale", "Avoids overbroad context"],
    produces: ["pack taxonomy", "selection rules", "refresh rules"],
    appliesTo: ["ai-platform", "documentation-knowledge-project", "self-hosted-platform"],
  },
  {
    id: "prompt-contracts",
    kind: "prompt-contracts",
    title: "Prompt Contracts",
    cluster: "ai-context",
    requiredDepth: "deep",
    dependsOn: ["context-pack-strategy", "implementation-roadmap"],
    outputPath: "docs/03-ai/prompt-contracts.md",
    purpose: "Specify how generated prompts and Codex handoffs must be structured to stay predictable and reviewable.",
    requiredContext: ["context pack strategy", "Codex tasks", "validation strategy"],
    qualityChecks: ["Defines prompt sections", "Defines expected reports", "Defines no-go zones", "Includes validation commands"],
    produces: ["prompt templates", "handoff rules", "report format"],
    appliesTo: ["ai-platform", "documentation-knowledge-project", "self-hosted-platform"],
  },
  {
    id: "review-before-truth-policy",
    kind: "review-before-truth-policy",
    title: "Review-before-Truth Policy",
    cluster: "ai-context",
    requiredDepth: "standard",
    dependsOn: ["ai-role-definition"],
    outputPath: "docs/03-ai/review-before-truth-policy.md",
    purpose: "Document the invariant that generated output is never accepted project truth until explicitly reviewed.",
    requiredContext: ["review queue", "accepted truth", "operating log"],
    qualityChecks: ["Defines source states", "Defines approval flow", "Defines rejection flow", "Protects accepted truth"],
    produces: ["approval workflow", "truth boundary", "operating rule"],
    appliesTo: ["ai-platform", "documentation-knowledge-project", "self-hosted-platform"],
  },
  {
    id: "game-design-pillars",
    kind: "game-design-pillars",
    title: "Game Design Pillars",
    cluster: "game-design",
    requiredDepth: "standard",
    dependsOn: ["project-vision", "project-dna"],
    outputPath: "docs/game-design/design-pillars.md",
    purpose: "Define the gameplay identity, thematic pillars and constraints that guide all future quests and systems.",
    requiredContext: ["theme", "core loop", "player fantasy", "constraints"],
    qualityChecks: ["Names pillars", "Links pillars to mechanics", "States non-goals", "Avoids uncontrolled scope expansion"],
    produces: ["design pillars", "mechanic principles", "scope boundaries"],
    appliesTo: ["game-rom-hack"],
  },
  {
    id: "quest-event-flag-map",
    kind: "quest-event-flag-map",
    title: "Quest, Event and Flag Map",
    cluster: "game-design",
    requiredDepth: "deep",
    dependsOn: ["game-design-pillars", "core-workflows"],
    outputPath: "docs/game-design/quest-event-flag-map.md",
    purpose: "Translate narrative and gameplay structure into implementable quest chains, flags and scripted events.",
    requiredContext: ["story structure", "quests", "events", "flags", "implementation constraints"],
    qualityChecks: ["Defines quest dependencies", "Defines flags", "Links events to progression", "Avoids lore/implementation drift"],
    produces: ["quest graph", "flag table", "scripted-event checklist"],
    appliesTo: ["game-rom-hack"],
  },
  {
    id: "repo-structure",
    kind: "repo-structure",
    title: "Repo Documentation Structure",
    cluster: "implementation",
    requiredDepth: "deep",
    dependsOn: ["implementation-roadmap", "system-architecture"],
    outputPath: "docs/05-implementation/repo-structure.md",
    purpose: "Define where design docs, AI context, handoffs and implementation notes belong in the repository.",
    requiredContext: ["implementation roadmap", "export requirements", "documentation map"],
    qualityChecks: ["Defines folders", "Defines naming rules", "Includes AI context paths", "Includes export manifest"],
    produces: ["repo docs tree", "naming conventions", "export rules"],
  },
  {
    id: "deployment-plan",
    kind: "deployment-plan",
    title: "Deployment and Operations Plan",
    cluster: "operations",
    requiredDepth: "deep",
    dependsOn: ["backend-architecture", "data-model", "validation-strategy"],
    outputPath: "docs/06-operations/deployment.md",
    purpose: "Document deployment topology, environment variables, healthchecks, backup and restore expectations.",
    requiredContext: ["runtime", "Docker", "database", "validation", "constraints"],
    qualityChecks: ["Lists env variables", "Defines healthchecks", "Defines backups", "Mentions restore and rollback"],
    produces: ["deployment guide", "ops checklist", "backup/restore notes"],
    appliesTo: ["webapp", "self-hosted-platform", "ai-platform", "api-backend-service"],
  },
];

export const blueprintNodeTemplates: BlueprintTemplateNode[] = [...commonNodes, ...specializedNodes];

const tokenize = (value: string): string[] =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .map((token) => token.trim())
    .filter((token) => token.length >= 3);

const unique = <T,>(values: T[]): T[] => [...new Set(values)];

const inferArchetype = (project: Pick<Project, "name" | "description" | "domain" | "dna" | "constraints" | "principles">): BlueprintArchetype => {
  const source = [
    project.name,
    project.description,
    project.domain,
    project.dna?.vision,
    project.dna?.targetAudience,
    ...(project.dna?.goals ?? []),
    ...(project.dna?.principles ?? []),
    ...(project.constraints?.map((constraint) => `${constraint.title} ${constraint.description}`) ?? []),
    ...(project.principles?.map((principle) => `${principle.title} ${principle.description}`) ?? []),
  ].join(" ").toLowerCase();

  const scored = blueprintArchetypes
    .map((archetype) => ({
      archetype,
      score: archetype.signals.reduce((total, signal) => total + (source.includes(signal.toLowerCase()) ? 1 : 0), 0),
    }))
    .sort((left, right) => right.score - left.score);

  return scored[0]?.score > 0 ? scored[0].archetype : blueprintArchetypes[0];
};

const nodeApplies = (node: BlueprintTemplateNode, archetype: BlueprintArchetype, depth: BlueprintDepth): boolean => {
  if (depthRank[node.requiredDepth] > depthRank[depth]) return false;
  if (node.appliesTo?.length && !node.appliesTo.includes(archetype.id)) return false;
  if (!archetype.clusters.includes(node.cluster) && node.cluster !== "project" && node.cluster !== "quality") return false;
  return true;
};

const buildPromptPreview = (project: Pick<Project, "name" | "domain" | "dna">, node: BlueprintTemplateNode, selection: ContextPackSelectionResponse): string => {
  const dependencies = node.dependsOn.length ? node.dependsOn.join(", ") : "none";
  return [
    `Generate the ${node.title} document for ${project.name}.`,
    `Project domain: ${project.domain}.`,
    `Purpose: ${node.purpose}`,
    `Use context pack: ${selection.primaryContextPackId ?? "none selected"}.`,
    `Required context: ${node.requiredContext.join(", ")}.`,
    `Dependencies: ${dependencies}.`,
    `Quality checks: ${node.qualityChecks.join("; ")}.`,
    "Do not treat generated content as accepted truth; send the draft to review first.",
  ].join("\n");
};

export const createBlueprintPlan = ({
  project,
  contextPacks,
  depth,
}: {
  project: Project;
  contextPacks: ContextPack[];
  depth?: BlueprintDepth;
}): BlueprintPlan => {
  const archetype = inferArchetype(project);
  const selectedDepth = depth ?? archetype.recommendedDepth;
  const templates = blueprintNodeTemplates.filter((node) => nodeApplies(node, archetype, selectedDepth));
  const templateIds = new Set(templates.map((node) => node.id));
  const knownTitles = new Map(templates.map((node) => [node.id, node.title]));
  const now = new Date().toISOString();

  const ordered = templates.map((node, index) => {
    const blockedBy = node.dependsOn.filter((dependency) => !templateIds.has(dependency));
    const intent = [
      `${node.title} design documentation for ${project.name}`,
      node.purpose,
      node.requiredContext.join(" "),
      node.qualityChecks.join(" "),
      project.dna?.vision ?? "",
    ].join(" ");
    const contextSelection = selectContextPacksLocally(
      project.id,
      contextPacks,
      {
        mode: node.cluster === "quality" ? "validation" : node.cluster === "ai-context" ? "ai" : "documentation",
        intent,
        targetType: "documentation",
        targetId: node.id,
        maxPacks: 3,
      },
      project.activeContextPackId,
    );

    return {
      ...node,
      projectId: project.id,
      dependencyTitles: node.dependsOn.map((dependency) => knownTitles.get(dependency) ?? dependency),
      blockedBy,
      generationOrder: index + 1,
      status: blockedBy.length > 0 ? "blocked" : node.dependsOn.length === 0 ? "ready" : "pending",
      contextSelection,
      promptPreview: buildPromptPreview(project, node, contextSelection),
      exportReady: blockedBy.length === 0,
    } satisfies BlueprintNode;
  });

  const clusters = unique(ordered.map((node) => node.cluster)).map((clusterId) => {
    const clusterNodes = ordered.filter((node) => node.cluster === clusterId);
    return {
      id: clusterId,
      label: clusterId
        .split("-")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" "),
      planned: clusterNodes.length,
      ready: clusterNodes.filter((node) => node.status === "ready" || node.status === "pending").length,
      blocked: clusterNodes.filter((node) => node.status === "blocked").length,
      exportPaths: clusterNodes.map((node) => node.outputPath),
    } satisfies BlueprintClusterSummary;
  });

  const assumptions = [
    `Blueprint archetype inferred as ${archetype.label}.`,
    `Blueprint depth set to ${selectedDepth}.`,
    "Generated documents are draft candidates until reviewed and accepted.",
    "Context-pack selection is deterministic in this pass and can later be upgraded with provider-backed AI reasoning.",
  ];

  const blockedNodes = ordered.filter((node) => node.status === "blocked").length;

  return {
    id: `bp-${project.id}-${archetype.id}-${selectedDepth}`,
    projectId: project.id,
    archetype,
    depth: selectedDepth,
    status: blockedNodes > 0 ? "blocked" : "planned",
    generatedAt: now,
    intakeSummary: `${project.name} is treated as a ${archetype.label.toLowerCase()} with ${ordered.length} planned design-documentation nodes.`,
    assumptions,
    documentRoot: "docs/",
    totalNodes: ordered.length,
    readyNodes: ordered.filter((node) => node.status !== "blocked").length,
    blockedNodes,
    clusters,
    nodes: ordered,
    exportManifest: ordered.map((node) => node.outputPath),
    recommendedNextActions: [
      "Review the inferred archetype and depth before generating long-form documents.",
      "Start with Project Vision and Project DNA, then continue dependency-by-dependency.",
      "Send generated drafts to Review Queue instead of accepting them as truth automatically.",
      "Use the export manifest as the future repo documentation folder structure.",
    ],
  };
};

export const createBlueprintIndexMarkdown = (plan: BlueprintPlan): string => {
  const lines = [
    `# ${plan.archetype.label} Blueprint Documentation Index`,
    "",
    plan.intakeSummary,
    "",
    `- Depth: ${plan.depth}`,
    `- Nodes: ${plan.totalNodes}`,
    `- Ready: ${plan.readyNodes}`,
    `- Blocked: ${plan.blockedNodes}`,
    "",
    "## Export manifest",
    "",
    ...plan.nodes.map((node) => `- [ ] ${node.outputPath} — ${node.title} (${node.status})`),
    "",
    "## Generation order",
    "",
    ...plan.nodes.map((node) => `${node.generationOrder}. ${node.title} → ${node.outputPath}`),
    "",
    "## Review rule",
    "",
    "Generated documents are drafts until reviewed. Accepted truth remains the only source allowed to drive future project state.",
  ];

  return lines.join("\n");
};

export type BlueprintGraphStatus = "draft" | "planned" | "running" | "needs_review" | "complete" | "partially_stale" | "exported";

export type BlueprintNodeRunStatus = "queued" | "generated" | "needs_review" | "accepted" | "failed";

export interface BlueprintNodeRun {
  id: ID;
  projectId: ID;
  graphId: ID;
  nodeId: ID;
  status: BlueprintNodeRunStatus;
  generatedAt: string;
  generatedBy: "deterministic" | "ai" | "manual";
  inputSnapshot: {
    projectId: ID;
    archetypeId: BlueprintArchetypeId;
    depth: BlueprintDepth;
    dependencyIds: ID[];
    selectedContextPackIds: ID[];
    primaryContextPackId?: ID;
  };
  prompt: string;
  draftMarkdown: string;
  qualityReport: {
    score: number;
    checks: Array<{ label: string; passed: boolean; note: string }>;
    warnings: string[];
  };
  documentationItemId?: ID;
  reviewItemId?: ID;
}


export interface BlueprintExportFile {
  path: string;
  title: string;
  nodeId: ID;
  status: BlueprintNodeStatus;
  content: string;
  source: "accepted-document" | "draft-preview" | "index" | "manifest";
}

export interface BlueprintRepoExportBundle {
  id: ID;
  projectId: ID;
  graphId: ID;
  generatedAt: string;
  includeDrafts: boolean;
  acceptedCount: number;
  draftCount: number;
  skippedCount: number;
  files: BlueprintExportFile[];
  manifestMarkdown: string;
  warnings: string[];
}

export interface BlueprintImpactReport {
  graphId: ID;
  sourceNodeId: ID;
  sourceTitle: string;
  directNodeIds: ID[];
  downstreamNodeIds: ID[];
  staleCandidateCount: number;
  affectedExportPaths: string[];
  summary: string;
}

export const createBlueprintImpactReport = (plan: BlueprintPlan, sourceNodeId: ID): BlueprintImpactReport => {
  const source = plan.nodes.find((node) => node.id === sourceNodeId) ?? plan.nodes[0];
  const direct = plan.nodes.filter((node) => node.dependsOn.includes(source.id));
  const visited = new Set<ID>();
  const walk = (nodeId: ID) => {
    for (const candidate of plan.nodes) {
      if (candidate.dependsOn.includes(nodeId) && !visited.has(candidate.id)) {
        visited.add(candidate.id);
        walk(candidate.id);
      }
    }
  };
  walk(source.id);
  const downstream = plan.nodes.filter((node) => visited.has(node.id));
  return {
    graphId: plan.id,
    sourceNodeId: source.id,
    sourceTitle: source.title,
    directNodeIds: direct.map((node) => node.id),
    downstreamNodeIds: downstream.map((node) => node.id),
    staleCandidateCount: downstream.length,
    affectedExportPaths: downstream.map((node) => node.outputPath),
    summary: downstream.length
      ? `${source.title} can make ${downstream.length} downstream blueprint ${downstream.length === 1 ? "document" : "documents"} stale.`
      : `${source.title} has no downstream blueprint dependencies in this plan.`,
  };
};

export const createBlueprintRepoExportBundle = (plan: BlueprintPlan, options: { includeDrafts?: boolean; draftByNodeId?: Record<ID, string> } = {}): BlueprintRepoExportBundle => {
  const includeDrafts = options.includeDrafts ?? false;
  const warnings: string[] = [];
  const files: BlueprintExportFile[] = [];

  for (const node of plan.nodes) {
    if (node.status === "accepted" || node.status === "exported") {
      files.push({
        path: node.outputPath,
        title: node.title,
        nodeId: node.id,
        status: node.status,
        content: options.draftByNodeId?.[node.id] ?? createBlueprintNodeDraftMarkdown(plan, node),
        source: "accepted-document",
      });
      continue;
    }
    if (includeDrafts && node.status !== "blocked") {
      files.push({
        path: node.outputPath.replace(/\.md$/, ".draft.md"),
        title: `${node.title} (draft)`,
        nodeId: node.id,
        status: node.status,
        content: options.draftByNodeId?.[node.id] ?? createBlueprintNodeDraftMarkdown(plan, node),
        source: "draft-preview",
      });
      continue;
    }
    warnings.push(`${node.title} skipped because status is ${node.status}.`);
  }

  const manifestMarkdown = [
    `# Blueprint repo export`,
    "",
    `- Graph: ${plan.id}`,
    `- Archetype: ${plan.archetype.label}`,
    `- Depth: ${plan.depth}`,
    `- Generated: ${new Date().toISOString()}`,
    `- Include drafts: ${includeDrafts ? "yes" : "no"}`,
    "",
    "## Files",
    "",
    ...files.map((file) => `- ${file.path} — ${file.title} (${file.source})`),
    "",
    "## Warnings",
    "",
    ...(warnings.length ? warnings.map((warning) => `- ${warning}`) : ["- None"]),
  ].join("\n");

  files.unshift({
    path: "docs/_blueprint/export-index.md",
    title: "Blueprint Export Index",
    nodeId: "blueprint-export-index",
    status: "accepted",
    content: manifestMarkdown,
    source: "index",
  });
  files.push({
    path: "docs/_blueprint/export-manifest.json",
    title: "Blueprint Export Manifest",
    nodeId: "blueprint-export-manifest",
    status: "accepted",
    content: JSON.stringify({ graphId: plan.id, generatedAt: new Date().toISOString(), files: files.map((file) => ({ path: file.path, source: file.source, nodeId: file.nodeId })) }, null, 2),
    source: "manifest",
  });

  return {
    id: `bpx-${plan.id}-${Date.now().toString(36)}`,
    projectId: plan.projectId,
    graphId: plan.id,
    generatedAt: new Date().toISOString(),
    includeDrafts,
    acceptedCount: plan.nodes.filter((node) => node.status === "accepted" || node.status === "exported").length,
    draftCount: files.filter((file) => file.source === "draft-preview").length,
    skippedCount: warnings.length,
    files,
    manifestMarkdown,
    warnings,
  };
};

export const createBlueprintNodeDraftMarkdown = (plan: BlueprintPlan, node: BlueprintNode): string => {
  const dependencies = node.dependencyTitles.length ? node.dependencyTitles.join(", ") : "None. This is a root document.";
  const primaryContext = node.contextSelection.primaryContextPackId ?? "No primary context pack selected.";
  const selectedPacks = node.contextSelection.selectedContextPackIds.length ? node.contextSelection.selectedContextPackIds.join(", ") : "None";
  return [
    `# ${node.title}`,
    "",
    `> Draft generated by ProjectBrain Blueprint Engine for review. Do not treat this document as accepted truth until reviewed.`,
    "",
    "## Purpose",
    "",
    node.purpose,
    "",
    "## Blueprint metadata",
    "",
    `- Project: ${plan.projectId}`,
    `- Archetype: ${plan.archetype.label}`,
    `- Depth: ${plan.depth}`,
    `- Cluster: ${node.cluster}`,
    `- Generation order: ${node.generationOrder}`,
    `- Output path: ${node.outputPath}`,
    `- Dependencies: ${dependencies}`,
    `- Primary context pack: ${primaryContext}`,
    `- Selected context packs: ${selectedPacks}`,
    "",
    "## Required context",
    "",
    ...node.requiredContext.map((entry) => `- ${entry}`),
    "",
    "## Quality contract",
    "",
    ...node.qualityChecks.map((entry) => `- [ ] ${entry}`),
    "",
    "## Expected outputs",
    "",
    ...node.produces.map((entry) => `- ${entry}`),
    "",
    "## Draft outline",
    "",
    "### Summary",
    "",
    `This document should define ${node.title.toLowerCase()} for the project using the selected blueprint context.`,
    "",
    "### Key decisions to document",
    "",
    ...node.produces.map((entry) => `- Define ${entry}.`),
    "",
    "### Open questions",
    "",
    "- Which assumptions still need evidence before acceptance?",
    "- Which downstream documents become stale if this document changes?",
    "- Which implementation or Codex tasks should reference this document after acceptance?",
    "",
    "## Review gate",
    "",
    "This draft should be reviewed, corrected and accepted before it is exported as final project documentation or used as accepted implementation context.",
  ].join("\n");
};

export const createBlueprintNodeRunPreview = (plan: BlueprintPlan, node: BlueprintNode): BlueprintNodeRun => {
  const draftMarkdown = createBlueprintNodeDraftMarkdown(plan, node);
  const passedChecks = node.qualityChecks.map((label) => ({
    label,
    passed: true,
    note: "Contract is present in the draft checklist; human review must still validate the actual content.",
  }));
  return {
    id: `bpr-${plan.id}-${node.id}`,
    projectId: plan.projectId,
    graphId: plan.id,
    nodeId: node.id,
    status: "needs_review",
    generatedAt: new Date().toISOString(),
    generatedBy: "deterministic",
    inputSnapshot: {
      projectId: plan.projectId,
      archetypeId: plan.archetype.id,
      depth: plan.depth,
      dependencyIds: node.dependsOn,
      selectedContextPackIds: node.contextSelection.selectedContextPackIds,
      primaryContextPackId: node.contextSelection.primaryContextPackId,
    },
    prompt: node.promptPreview,
    draftMarkdown,
    qualityReport: {
      score: Math.min(95, 55 + node.qualityChecks.length * 6 + node.contextSelection.selectedContextPackIds.length * 5),
      checks: passedChecks,
      warnings: node.contextSelection.primaryContextPackId ? [] : ["No primary context pack was selected for this node."],
    },
  };
};
