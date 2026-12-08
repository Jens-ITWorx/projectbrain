import type { ContextPackDto, ProjectDetailDto } from "../types/api.js";
import { selectContextPacks } from "./contextPackSelector.js";

export type BlueprintDepthDto = "light" | "standard" | "deep" | "full";
export type BlueprintArchetypeIdDto = "webapp" | "mobile-app" | "self-hosted-platform" | "ai-platform" | "game-rom-hack" | "browser-extension" | "api-backend-service" | "documentation-knowledge-project";
export type BlueprintClusterIdDto = "project" | "product" | "ux" | "architecture" | "ai-context" | "frontend" | "backend" | "data" | "game-design" | "implementation" | "operations" | "quality";

type NodeTemplate = {
  id: string;
  title: string;
  cluster: BlueprintClusterIdDto;
  requiredDepth: BlueprintDepthDto;
  dependsOn: string[];
  outputPath: string;
  purpose: string;
  requiredContext: string[];
  qualityChecks: string[];
  produces: string[];
  appliesTo?: BlueprintArchetypeIdDto[];
};

type Archetype = {
  id: BlueprintArchetypeIdDto;
  label: string;
  summary: string;
  signals: string[];
  recommendedDepth: BlueprintDepthDto;
  clusters: BlueprintClusterIdDto[];
};

const depthRank: Record<BlueprintDepthDto, number> = { light: 1, standard: 2, deep: 3, full: 4 };

const archetypes: Archetype[] = [
  { id: "webapp", label: "Web application", summary: "Browser-based app with product, UX, frontend, backend, data and validation docs.", signals: ["web", "react", "frontend", "backend", "dashboard", "app"], recommendedDepth: "standard", clusters: ["project", "product", "ux", "architecture", "frontend", "backend", "data", "implementation", "quality"] },
  { id: "mobile-app", label: "Mobile-first app", summary: "Smartphone-centered product where UX flows, notifications and local state need early specification.", signals: ["mobile", "ios", "android", "notification", "offline"], recommendedDepth: "standard", clusters: ["project", "product", "ux", "architecture", "frontend", "data", "implementation", "quality"] },
  { id: "self-hosted-platform", label: "Self-hosted platform", summary: "Deployable platform with Docker, database, operations, backup and reliability concerns.", signals: ["self-hosted", "docker", "unraid", "homelab", "postgres", "backup", "container"], recommendedDepth: "deep", clusters: ["project", "product", "architecture", "frontend", "backend", "data", "operations", "implementation", "quality"] },
  { id: "ai-platform", label: "AI-assisted platform", summary: "AI behavior, context, prompt contracts, review discipline and truth boundaries must be documented.", signals: ["ai", "context", "prompt", "codex", "model", "agent", "review", "truth", "memory"], recommendedDepth: "deep", clusters: ["project", "product", "architecture", "ai-context", "backend", "data", "implementation", "quality"] },
  { id: "game-rom-hack", label: "Game / ROM-hack design", summary: "Game-design-heavy project with lore, progression, quests, flags, events and implementation constraints.", signals: ["game", "rom", "hack", "pokemon", "quest", "flags", "lore", "event", "region"], recommendedDepth: "full", clusters: ["project", "product", "game-design", "architecture", "implementation", "quality"] },
  { id: "browser-extension", label: "Browser extension", summary: "Browser-extension project with permissions, content scripts, background service and capture rules.", signals: ["extension", "chrome", "firefox", "manifest", "content script", "background", "permissions"], recommendedDepth: "standard", clusters: ["project", "product", "ux", "architecture", "frontend", "implementation", "quality"] },
  { id: "api-backend-service", label: "API / backend service", summary: "Backend-first service where data ownership, API contracts and operations drive docs.", signals: ["api", "backend", "service", "fastify", "database", "prisma", "endpoint"], recommendedDepth: "deep", clusters: ["project", "architecture", "backend", "data", "operations", "implementation", "quality"] },
  { id: "documentation-knowledge-project", label: "Documentation / knowledge system", summary: "Documentation-heavy project needing taxonomy, source discipline, versioning and truth boundaries.", signals: ["documentation", "knowledge", "wiki", "docs", "memory", "taxonomy", "legal"], recommendedDepth: "deep", clusters: ["project", "product", "ai-context", "data", "implementation", "quality"] },
];

const nodeTemplates: NodeTemplate[] = [
  { id: "project-vision", title: "Project Vision", cluster: "project", requiredDepth: "light", dependsOn: [], outputPath: "docs/00-project/project-vision.md", purpose: "Define why the project exists, who it serves and what success means.", requiredContext: ["project name", "domain", "target audience", "goals", "non-goals"], qualityChecks: ["States target audience", "Separates goals from non-goals", "Defines success metrics"], produces: ["north-star summary", "scope boundary"] },
  { id: "project-dna", title: "Project DNA", cluster: "project", requiredDepth: "light", dependsOn: ["project-vision"], outputPath: "docs/00-project/project-dna.md", purpose: "Turn project identity into reusable AI context.", requiredContext: ["vision", "principles", "constraints", "maturity stage"], qualityChecks: ["Includes principles", "Includes constraints", "Is reusable as AI context"], produces: ["AI-ready project identity", "principles"] },
  { id: "product-requirements", title: "Product Requirements", cluster: "product", requiredDepth: "standard", dependsOn: ["project-vision", "project-dna"], outputPath: "docs/01-product/product-requirements.md", purpose: "Translate vision into user-facing capabilities and explicit boundaries.", requiredContext: ["goals", "audience", "features", "risks"], qualityChecks: ["Prioritizes capabilities", "Contains out-of-scope items", "Links requirements to user value"], produces: ["functional requirements", "priority map"] },
  { id: "user-personas", title: "User Personas and Usage Context", cluster: "product", requiredDepth: "standard", dependsOn: ["project-vision"], outputPath: "docs/01-product/user-personas.md", purpose: "Document users, jobs-to-be-done and constraints shaping UX.", requiredContext: ["target audience", "domain", "workflows"], qualityChecks: ["Concrete situations", "Pain points", "Links to workflows"], produces: ["personas", "job stories"] },
  { id: "core-workflows", title: "Core Workflows", cluster: "product", requiredDepth: "standard", dependsOn: ["product-requirements", "user-personas"], outputPath: "docs/01-product/core-workflows.md", purpose: "Define main user journeys for stable AI implementation targets.", requiredContext: ["requirements", "personas", "features"], qualityChecks: ["Trigger/steps/outcome", "Empty/error states", "Links to features"], produces: ["workflow list", "edge cases"] },
  { id: "feature-map", title: "Feature Map", cluster: "product", requiredDepth: "standard", dependsOn: ["product-requirements"], outputPath: "docs/01-product/feature-map.md", purpose: "Create structured feature inventory with statuses and dependencies.", requiredContext: ["feature groups", "tasks", "bugs", "decisions"], qualityChecks: ["Groups features", "Shows statuses", "Captures dependencies"], produces: ["feature inventory", "implementation slices"] },
  { id: "system-architecture", title: "System Architecture", cluster: "architecture", requiredDepth: "standard", dependsOn: ["project-dna", "core-workflows", "feature-map"], outputPath: "docs/02-architecture/system-architecture.md", purpose: "Define system boundaries, modules, integrations and risks.", requiredContext: ["stack", "constraints", "features", "risks"], qualityChecks: ["Names boundaries", "Separates layers", "Lists risks"], produces: ["module map", "architecture risks"] },
  { id: "data-model", title: "Data Model", cluster: "data", requiredDepth: "standard", dependsOn: ["feature-map", "system-architecture"], outputPath: "docs/02-architecture/data-model.md", purpose: "Define core entities, ownership, lifecycle and migration risks.", requiredContext: ["features", "workflows", "database constraints"], qualityChecks: ["Lists entities", "Defines ownership", "Flags migration risks"], produces: ["entity list", "persistence risks"], appliesTo: ["webapp", "mobile-app", "self-hosted-platform", "ai-platform", "api-backend-service", "documentation-knowledge-project"] },
  { id: "frontend-architecture", title: "Frontend Architecture", cluster: "frontend", requiredDepth: "standard", dependsOn: ["system-architecture"], outputPath: "docs/02-architecture/frontend-architecture.md", purpose: "Define routes, state ownership, component boundaries and data loading.", requiredContext: ["UX", "routes", "state", "real/mock boundaries"], qualityChecks: ["Route groups", "State ownership", "Loading/error states"], produces: ["route model", "component rules"], appliesTo: ["webapp", "mobile-app", "self-hosted-platform", "browser-extension", "ai-platform"] },
  { id: "backend-architecture", title: "Backend Architecture", cluster: "backend", requiredDepth: "standard", dependsOn: ["system-architecture", "data-model"], outputPath: "docs/02-architecture/backend-architecture.md", purpose: "Define API layering, repositories, validation and failure modes.", requiredContext: ["architecture", "data model", "routes"], qualityChecks: ["API boundaries", "Repository ownership", "Failure modes"], produces: ["service boundaries", "API risks"], appliesTo: ["webapp", "self-hosted-platform", "ai-platform", "api-backend-service"] },
  { id: "api-contracts", title: "API Contracts", cluster: "backend", requiredDepth: "deep", dependsOn: ["backend-architecture", "data-model"], outputPath: "docs/02-architecture/api-contracts.md", purpose: "Specify request/response shapes, errors and compatibility rules.", requiredContext: ["backend", "data model", "frontend needs"], qualityChecks: ["Endpoints", "Response envelopes", "Errors"], produces: ["endpoint contracts", "DTO inventory"], appliesTo: ["webapp", "self-hosted-platform", "ai-platform", "api-backend-service"] },
  { id: "ai-role-definition", title: "AI Role Definition", cluster: "ai-context", requiredDepth: "standard", dependsOn: ["project-dna"], outputPath: "docs/03-ai/ai-role-definition.md", purpose: "Define what AI may do and how output becomes reviewed truth.", requiredContext: ["DNA", "review queue", "accepted truth"], qualityChecks: ["AI boundaries", "Review required", "Uncertainty handling"], produces: ["AI operating rules", "truth boundary"], appliesTo: ["ai-platform", "documentation-knowledge-project", "self-hosted-platform"] },
  { id: "context-pack-strategy", title: "Context Pack Strategy", cluster: "ai-context", requiredDepth: "deep", dependsOn: ["ai-role-definition", "feature-map"], outputPath: "docs/03-ai/context-pack-strategy.md", purpose: "Define how context packs are selected, refreshed and audited.", requiredContext: ["context packs", "selector decisions", "memory rules"], qualityChecks: ["Pack categories", "Freshness rules", "Selector rationale"], produces: ["pack taxonomy", "selection rules"], appliesTo: ["ai-platform", "documentation-knowledge-project", "self-hosted-platform"] },
  { id: "review-before-truth-policy", title: "Review-before-Truth Policy", cluster: "ai-context", requiredDepth: "standard", dependsOn: ["ai-role-definition"], outputPath: "docs/03-ai/review-before-truth-policy.md", purpose: "Document that generated output is never truth until reviewed.", requiredContext: ["review queue", "accepted truth", "operating log"], qualityChecks: ["Source states", "Approval flow", "Rejection flow"], produces: ["approval workflow", "truth boundary"], appliesTo: ["ai-platform", "documentation-knowledge-project", "self-hosted-platform"] },
  { id: "ux-architecture", title: "UX Architecture", cluster: "ux", requiredDepth: "standard", dependsOn: ["user-personas", "core-workflows"], outputPath: "docs/04-ux/information-architecture.md", purpose: "Define navigation, hierarchy and cross-device UX rules.", requiredContext: ["personas", "workflows", "mobile constraints"], qualityChecks: ["Navigation", "Responsive behavior", "Empty states"], produces: ["navigation model", "screen hierarchy"], appliesTo: ["webapp", "mobile-app", "self-hosted-platform", "browser-extension", "ai-platform"] },
  { id: "game-design-pillars", title: "Game Design Pillars", cluster: "game-design", requiredDepth: "standard", dependsOn: ["project-vision", "project-dna"], outputPath: "docs/game-design/design-pillars.md", purpose: "Define gameplay identity, thematic pillars and constraints.", requiredContext: ["theme", "core loop", "player fantasy"], qualityChecks: ["Pillars", "Mechanic links", "Scope boundaries"], produces: ["design pillars", "mechanic principles"], appliesTo: ["game-rom-hack"] },
  { id: "quest-event-flag-map", title: "Quest, Event and Flag Map", cluster: "game-design", requiredDepth: "deep", dependsOn: ["game-design-pillars", "core-workflows"], outputPath: "docs/game-design/quest-event-flag-map.md", purpose: "Translate story/gameplay structure into quest chains, flags and scripted events.", requiredContext: ["story", "quests", "events", "flags"], qualityChecks: ["Quest dependencies", "Flags", "Progression links"], produces: ["quest graph", "flag table"], appliesTo: ["game-rom-hack"] },
  { id: "implementation-roadmap", title: "Implementation Roadmap", cluster: "implementation", requiredDepth: "standard", dependsOn: ["feature-map", "system-architecture"], outputPath: "docs/05-implementation/implementation-roadmap.md", purpose: "Break the project into delivery phases and Codex-ready slices.", requiredContext: ["features", "architecture", "validation"], qualityChecks: ["Ordered phases", "Validation per phase", "Risks"], produces: ["phases", "task slices"] },
  { id: "repo-structure", title: "Repo Documentation Structure", cluster: "implementation", requiredDepth: "deep", dependsOn: ["implementation-roadmap"], outputPath: "docs/05-implementation/repo-structure.md", purpose: "Define where design docs, AI context and implementation notes belong.", requiredContext: ["roadmap", "export requirements"], qualityChecks: ["Folders", "Naming rules", "AI context paths"], produces: ["repo docs tree", "export rules"] },
  { id: "deployment-plan", title: "Deployment and Operations Plan", cluster: "operations", requiredDepth: "deep", dependsOn: ["backend-architecture", "data-model"], outputPath: "docs/06-operations/deployment.md", purpose: "Document topology, env vars, healthchecks, backup and restore.", requiredContext: ["runtime", "Docker", "database"], qualityChecks: ["Env variables", "Healthchecks", "Backups"], produces: ["deployment guide", "ops checklist"], appliesTo: ["webapp", "self-hosted-platform", "ai-platform", "api-backend-service"] },
  { id: "validation-strategy", title: "Validation Strategy", cluster: "quality", requiredDepth: "standard", dependsOn: ["core-workflows", "system-architecture"], outputPath: "docs/07-quality/validation-strategy.md", purpose: "Define how generated work is checked before being trusted.", requiredContext: ["workflows", "risks", "build commands"], qualityChecks: ["Smoke checks", "Acceptance gates", "Regression memory"], produces: ["smoke matrix", "quality gates"] },
  { id: "acceptance-criteria", title: "Acceptance Criteria", cluster: "quality", requiredDepth: "standard", dependsOn: ["core-workflows", "feature-map", "validation-strategy"], outputPath: "docs/07-quality/acceptance-criteria.md", purpose: "Turn requirements into testable definitions of done.", requiredContext: ["requirements", "workflows", "features"], qualityChecks: ["Testable language", "Edge cases", "Links to workflows"], produces: ["definition of done", "edge-case checklist"] },
];

const inferArchetype = (project: ProjectDetailDto): Archetype => {
  const source = [project.name, project.description, project.domain, project.dna.vision, project.dna.targetAudience, ...project.dna.goals, ...project.dna.principles, ...(project.constraints?.map((item) => `${item.title} ${item.description}`) ?? [])].join(" ").toLowerCase();
  const scored = archetypes.map((archetype) => ({ archetype, score: archetype.signals.reduce((total, signal) => total + (source.includes(signal) ? 1 : 0), 0) })).sort((left, right) => right.score - left.score);
  return scored[0]?.score > 0 ? scored[0].archetype : archetypes[0];
};

const nodeApplies = (node: NodeTemplate, archetype: Archetype, depth: BlueprintDepthDto) => {
  if (depthRank[node.requiredDepth] > depthRank[depth]) return false;
  if (node.appliesTo?.length && !node.appliesTo.includes(archetype.id)) return false;
  if (!archetype.clusters.includes(node.cluster)) return node.cluster === "project" || node.cluster === "quality";
  return true;
};

export const createBlueprintPlanDto = (project: ProjectDetailDto, contextPacks: ContextPackDto[], depth?: BlueprintDepthDto) => {
  const archetype = inferArchetype(project);
  const selectedDepth = depth ?? archetype.recommendedDepth;
  const templates = nodeTemplates.filter((node) => nodeApplies(node, archetype, selectedDepth));
  const templateIds = new Set(templates.map((node) => node.id));
  const titles = new Map(templates.map((node) => [node.id, node.title]));
  const nodes = templates.map((node, index) => {
    const blockedBy = node.dependsOn.filter((dependency) => !templateIds.has(dependency));
    const intent = `${node.title} design documentation for ${project.name}. ${node.purpose}. ${node.requiredContext.join(" ")}. ${node.qualityChecks.join(" ")}. ${project.dna.vision}`;
    const contextSelection = selectContextPacks(project.id, contextPacks, { mode: node.cluster === "quality" ? "validation" : node.cluster === "ai-context" ? "ai" : "documentation", intent, targetType: "documentation", targetId: node.id, maxPacks: 3 }, project.activeContextPackId);
    return {
      ...node,
      projectId: project.id,
      dependencyTitles: node.dependsOn.map((dependency) => titles.get(dependency) ?? dependency),
      blockedBy,
      generationOrder: index + 1,
      status: blockedBy.length ? "blocked" : node.dependsOn.length ? "pending" : "ready",
      contextSelection,
      promptPreview: [`Generate the ${node.title} document for ${project.name}.`, `Purpose: ${node.purpose}`, `Use context pack: ${contextSelection.primaryContextPackId ?? "none selected"}.`, `Required context: ${node.requiredContext.join(", ")}.`, `Quality checks: ${node.qualityChecks.join("; ")}.`, "Do not treat generated content as accepted truth; send the draft to review first."].join("\n"),
      exportReady: blockedBy.length === 0,
    };
  });
  const clusterIds = [...new Set(nodes.map((node) => node.cluster))];
  const clusters = clusterIds.map((clusterId) => {
    const clusterNodes = nodes.filter((node) => node.cluster === clusterId);
    return { id: clusterId, label: clusterId.split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" "), planned: clusterNodes.length, ready: clusterNodes.filter((node) => node.status !== "blocked").length, blocked: clusterNodes.filter((node) => node.status === "blocked").length, exportPaths: clusterNodes.map((node) => node.outputPath) };
  });
  const blockedNodes = nodes.filter((node) => node.status === "blocked").length;
  return {
    id: `bp-${project.id}-${archetype.id}-${selectedDepth}`,
    projectId: project.id,
    archetype,
    depth: selectedDepth,
    status: blockedNodes ? "blocked" : "planned",
    generatedAt: new Date().toISOString(),
    intakeSummary: `${project.name} is treated as a ${archetype.label.toLowerCase()} with ${nodes.length} planned design-documentation nodes.`,
    assumptions: [`Blueprint archetype inferred as ${archetype.label}.`, `Blueprint depth set to ${selectedDepth}.`, "Generated documents are draft candidates until reviewed and accepted."],
    documentRoot: "docs/",
    totalNodes: nodes.length,
    readyNodes: nodes.filter((node) => node.status !== "blocked").length,
    blockedNodes,
    clusters,
    nodes,
    exportManifest: nodes.map((node) => node.outputPath),
    recommendedNextActions: ["Review the inferred archetype and depth before generation.", "Start with Project Vision and Project DNA.", "Send drafts to Review Queue instead of accepting them automatically.", "Use the manifest as the repo documentation folder structure."],
  };
};

export type BlueprintPlanDto = ReturnType<typeof createBlueprintPlanDto>;
export type BlueprintNodeDto = BlueprintPlanDto["nodes"][number];

export const createBlueprintIndexMarkdownDto = (plan: BlueprintPlanDto): string => [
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
].join("\n");

export const createBlueprintNodeDraftMarkdownDto = (plan: BlueprintPlanDto, node: BlueprintNodeDto): string => {
  const dependencies = node.dependencyTitles.length ? node.dependencyTitles.join(", ") : "None. This is a root document.";
  const primaryContext = node.contextSelection.primaryContextPackId ?? "No primary context pack selected.";
  const selectedPacks = node.contextSelection.selectedContextPackIds.length ? node.contextSelection.selectedContextPackIds.join(", ") : "None";
  return [
    `# ${node.title}`,
    "",
    "> Draft generated by ProjectBrain Blueprint Engine for review. Do not treat this document as accepted truth until reviewed.",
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

export const createBlueprintNodeRunPreviewDto = (plan: BlueprintPlanDto, node: BlueprintNodeDto) => {
  const draftMarkdown = createBlueprintNodeDraftMarkdownDto(plan, node);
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
      checks: node.qualityChecks.map((label) => ({ label, passed: true, note: "Contract is present in the draft checklist; human review must still validate the actual content." })),
      warnings: node.contextSelection.primaryContextPackId ? [] : ["No primary context pack was selected for this node."],
    },
  };
};


export const createBlueprintImpactReportDto = (plan: BlueprintPlanDto, sourceNodeId: string) => {
  const source = plan.nodes.find((node) => node.id === sourceNodeId) ?? plan.nodes[0];
  const visited = new Set<string>();
  const walk = (nodeId: string) => {
    for (const candidate of plan.nodes) {
      if (candidate.dependsOn.includes(nodeId) && !visited.has(candidate.id)) {
        visited.add(candidate.id);
        walk(candidate.id);
      }
    }
  };
  walk(source.id);
  const downstream = plan.nodes.filter((node) => visited.has(node.id));
  const direct = plan.nodes.filter((node) => node.dependsOn.includes(source.id));
  return {
    graphId: plan.id,
    sourceNodeId: source.id,
    sourceTitle: source.title,
    directNodeIds: direct.map((node) => node.id),
    downstreamNodeIds: downstream.map((node) => node.id),
    staleCandidateCount: downstream.length,
    affectedExportPaths: downstream.map((node) => node.outputPath),
    summary: downstream.length ? `${source.title} can make ${downstream.length} downstream blueprint document(s) stale.` : `${source.title} has no downstream blueprint dependencies in this plan.`,
  };
};

export const createBlueprintRepoExportBundleDto = (plan: BlueprintPlanDto, options: { includeDrafts?: boolean; draftByNodeId?: Record<string, string> } = {}) => {
  const includeDrafts = options.includeDrafts ?? false;
  const warnings: string[] = [];
  const files: Array<{ path: string; title: string; nodeId: string; status: string; content: string; source: string }> = [];
  for (const node of plan.nodes) {
    if (node.status === "accepted" || node.status === "exported") {
      files.push({ path: node.outputPath, title: node.title, nodeId: node.id, status: node.status, content: options.draftByNodeId?.[node.id] ?? createBlueprintNodeDraftMarkdownDto(plan, node), source: "accepted-document" });
      continue;
    }
    if (includeDrafts && node.status !== "blocked") {
      files.push({ path: node.outputPath.replace(/\.md$/, ".draft.md"), title: `${node.title} (draft)`, nodeId: node.id, status: node.status, content: options.draftByNodeId?.[node.id] ?? createBlueprintNodeDraftMarkdownDto(plan, node), source: "draft-preview" });
      continue;
    }
    warnings.push(`${node.title} skipped because status is ${node.status}.`);
  }
  const manifestMarkdown = [
    "# Blueprint repo export",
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
  files.unshift({ path: "docs/_blueprint/export-index.md", title: "Blueprint Export Index", nodeId: "blueprint-export-index", status: "accepted", content: manifestMarkdown, source: "index" });
  files.push({ path: "docs/_blueprint/export-manifest.json", title: "Blueprint Export Manifest", nodeId: "blueprint-export-manifest", status: "accepted", content: JSON.stringify({ graphId: plan.id, generatedAt: new Date().toISOString(), files: files.map((file) => ({ path: file.path, source: file.source, nodeId: file.nodeId })) }, null, 2), source: "manifest" });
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


const crc32Table = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

const crc32ForBlueprintZip = (buffer: Buffer): number => {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = crc32Table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const writeUInt16 = (value: number) => {
  const buffer = Buffer.alloc(2);
  buffer.writeUInt16LE(value & 0xffff, 0);
  return buffer;
};

const writeUInt32 = (value: number) => {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32LE(value >>> 0, 0);
  return buffer;
};

const dosDateTime = (date = new Date()) => {
  const year = Math.max(1980, date.getFullYear());
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { dosDate, dosTime };
};

const normalizeZipPath = (value: string) => value.replace(/^\/+/, "").replace(/\\/g, "/");

export const createBlueprintRepoExportZipBufferDto = (bundle: ReturnType<typeof createBlueprintRepoExportBundleDto>): Buffer => {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  const { dosDate, dosTime } = dosDateTime();

  for (const file of bundle.files) {
    const fileName = Buffer.from(normalizeZipPath(file.path), "utf8");
    const content = Buffer.from(file.content, "utf8");
    const crc = crc32ForBlueprintZip(content);

    const localHeader = Buffer.concat([
      writeUInt32(0x04034b50),
      writeUInt16(20),
      writeUInt16(0x0800),
      writeUInt16(0),
      writeUInt16(dosTime),
      writeUInt16(dosDate),
      writeUInt32(crc),
      writeUInt32(content.length),
      writeUInt32(content.length),
      writeUInt16(fileName.length),
      writeUInt16(0),
      fileName,
    ]);
    localParts.push(localHeader, content);

    const centralHeader = Buffer.concat([
      writeUInt32(0x02014b50),
      writeUInt16(20),
      writeUInt16(20),
      writeUInt16(0x0800),
      writeUInt16(0),
      writeUInt16(dosTime),
      writeUInt16(dosDate),
      writeUInt32(crc),
      writeUInt32(content.length),
      writeUInt32(content.length),
      writeUInt16(fileName.length),
      writeUInt16(0),
      writeUInt16(0),
      writeUInt16(0),
      writeUInt16(0),
      writeUInt32(0),
      writeUInt32(offset),
      fileName,
    ]);
    centralParts.push(centralHeader);
    offset += localHeader.length + content.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const endOfCentralDirectory = Buffer.concat([
    writeUInt32(0x06054b50),
    writeUInt16(0),
    writeUInt16(0),
    writeUInt16(bundle.files.length),
    writeUInt16(bundle.files.length),
    writeUInt32(centralDirectory.length),
    writeUInt32(offset),
    writeUInt16(0),
  ]);

  return Buffer.concat([...localParts, centralDirectory, endOfCentralDirectory]);
};
