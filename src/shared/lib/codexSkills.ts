import type { CodexSkill, Project, ProjectSkillSelection, SkillRecommendation } from "@/shared/lib/model";

type SkillProfileInput = {
  projectType?: string;
  stack?: string;
  objective?: string;
  firstSlice?: string;
  targetArea?: string;
};

const skill = (input: CodexSkill): CodexSkill => input;

const builtInCodexSkills: CodexSkill[] = [
  skill({
    id: "repo-foundation-build",
    name: "Repo Foundation Build",
    description: "Creates the first repository skeleton, docs contract, status files, validation scripts, and handoff conventions.",
    category: "foundation",
    tags: ["repo", "foundation", "scaffold", "handoff"],
    applicableProjectTypes: ["webapp", "ai-platform", "self-hosted-platform", "api-backend-service", "documentation-knowledge-project", "browser-extension", "mobile-app", "game-rom-hack"],
    applicableStacks: ["any", "react", "vite", "node", "fastify", "docker"],
    targetAreas: ["foundation", "repo-builder", "workspace"],
    requiredContext: ["Project DNA", "first slice", "repo profile", "validation expectations"],
    typicalFiles: ["README.md", "AGENTS.md", "docs/STATUS_CHECKLIST.md", "package.json"],
    outputArtifacts: ["foundation blueprint", "repo skeleton", "status checklist", "Codex handoff"],
    validationCommands: ["pnpm run typecheck", "pnpm run lint", "pnpm run build"],
    riskNotes: ["Do not create broad architecture before the first slice is clear.", "Keep generated files reviewable and easy to roll back."],
    promptInstructions: ["Build the smallest useful repo foundation.", "Explain every new root file and validation command.", "Report changed files and rollback notes."],
    qualityChecklist: ["Root files have a clear purpose.", "Validation commands are runnable.", "No pending review item is treated as accepted truth."],
    builtIn: true,
    enabledByDefault: true,
  }),
  skill({
    id: "frontend-react-vite-build",
    name: "Frontend React/Vite Build",
    description: "Builds React/Vite screens and client-side flows with type-safe state, calm UI, and route-safe integration.",
    category: "frontend",
    tags: ["frontend", "react", "vite", "ui"],
    applicableProjectTypes: ["webapp", "ai-platform", "browser-extension", "documentation-knowledge-project"],
    applicableStacks: ["react", "vite", "typescript", "tailwind"],
    targetAreas: ["frontend", "routes", "components", "workspace"],
    requiredContext: ["route map", "existing component patterns", "state boundary", "target user flow"],
    typicalFiles: ["src/app/routes.tsx", "src/features/**/pages/*.tsx", "src/shared/components/**", "src/shared/lib/**"],
    outputArtifacts: ["React page", "shared UI helper", "route wiring", "visual QA notes"],
    validationCommands: ["pnpm exec tsc --noEmit", "pnpm run lint", "pnpm run build"],
    riskNotes: ["Avoid a new UI pattern when an existing component fits.", "Do not switch data sources without an explicit gate."],
    promptInstructions: ["Follow existing React route/component conventions.", "Keep controls usable and avoid inert UI.", "Preserve default mock behavior unless asked to switch."],
    qualityChecklist: ["Page has a clear primary action.", "Text fits on mobile and desktop.", "Route links resolve to registered routes."],
    builtIn: true,
    enabledByDefault: true,
  }),
  skill({
    id: "backend-api-build",
    name: "Backend API Build",
    description: "Adds Fastify API routes, typed DTOs, envelopes, validation, and smoke coverage without breaking fixture parity.",
    category: "backend",
    tags: ["backend", "api", "fastify", "zod"],
    applicableProjectTypes: ["api-backend-service", "ai-platform", "self-hosted-platform", "webapp"],
    applicableStacks: ["fastify", "node", "typescript", "zod"],
    targetAreas: ["backend", "api", "routes"],
    requiredContext: ["API contract", "error envelope", "fixture parity", "smoke endpoints"],
    typicalFiles: ["backend/src/app.ts", "backend/src/routes/*.ts", "backend/src/types/api.ts", "backend/src/fixtures/*.ts"],
    outputArtifacts: ["read API endpoint", "DTO type", "smoke script", "backend doc"],
    validationCommands: ["pnpm --filter projectbrain-api run typecheck", "pnpm --filter projectbrain-api run build", "pnpm --filter projectbrain-api run lint"],
    riskNotes: ["Do not replace fixture routes unless the data-source gate is explicit.", "Keep errors envelope-compatible."],
    promptInstructions: ["Use Zod for params/query/body validation.", "Keep response envelopes stable.", "Add fixture-backed data first unless persistence is in scope."],
    qualityChecklist: ["Validation errors are deterministic.", "Missing entities use named error codes.", "Smoke covers happy and missing paths."],
    builtIn: true,
    enabledByDefault: false,
  }),
  skill({
    id: "database-migration",
    name: "Database Migration",
    description: "Plans Prisma/Postgres schema changes, idempotent seed behavior, migration notes, and rollback-safe persistence work.",
    category: "database",
    tags: ["database", "prisma", "postgres", "migration"],
    applicableProjectTypes: ["api-backend-service", "ai-platform", "self-hosted-platform"],
    applicableStacks: ["postgres", "prisma", "sql"],
    targetAreas: ["database", "persistence", "repositories"],
    requiredContext: ["locked persistence decisions", "schema model", "seed policy", "migration safety"],
    typicalFiles: ["backend/prisma/schema.prisma", "backend/prisma/migrations/**", "backend/prisma/seed.ts", "backend/src/repositories/*.ts"],
    outputArtifacts: ["migration", "repository parity", "seed update", "runtime verification notes"],
    validationCommands: ["pnpm --filter projectbrain-api run prisma:validate", "pnpm --filter projectbrain-api run prisma:generate", "pnpm --filter projectbrain-api run typecheck"],
    riskNotes: ["Do not run destructive seed operations.", "Do not remove fixture fallback until runtime smoke is green."],
    promptInstructions: ["Keep migrations additive unless explicitly approved.", "Use idempotent upsert seeds.", "Document local verification commands."],
    qualityChecklist: ["Schema matches locked decisions.", "Seed can run twice.", "Database mode and fixture mode are both described."],
    builtIn: true,
    enabledByDefault: false,
  }),
  skill({
    id: "docker-runtime-hardening",
    name: "Docker Runtime Hardening",
    description: "Hardens local and Unraid Docker runtime setup, healthchecks, ports, nginx proxying, and operational docs.",
    category: "runtime",
    tags: ["docker", "runtime", "unraid", "deployment"],
    applicableProjectTypes: ["self-hosted-platform", "api-backend-service", "webapp", "ai-platform"],
    applicableStacks: ["docker", "nginx", "postgres", "node"],
    targetAreas: ["docker", "runtime", "deployment"],
    requiredContext: ["ports", "service topology", "env vars", "healthchecks"],
    typicalFiles: ["docker-compose.yml", "Dockerfile.frontend", "backend/Dockerfile", "docs/DOCKER_UNRAID_SETUP.md"],
    outputArtifacts: ["compose service", "healthcheck", "runtime doc", "smoke command"],
    validationCommands: ["pnpm run audit:docker", "pnpm run audit:runtime"],
    riskNotes: ["Do not silently expose production secrets.", "Keep frontend and backend health separate."],
    promptInstructions: ["Preserve the external port contract.", "Document rebuild/start commands.", "Check backend proxy health after frontend loads."],
    qualityChecklist: ["Healthchecks exist.", "Ports are documented.", "Runtime failure has a visible diagnostic path."],
    builtIn: true,
    enabledByDefault: false,
  }),
  skill({
    id: "qa-qc-review",
    name: "QA/QC Review",
    description: "Adds review-safe validation, regression checks, acceptance criteria, and evidence capture for implementation passes.",
    category: "quality",
    tags: ["qa", "qc", "review", "validation"],
    applicableProjectTypes: ["any", "webapp", "ai-platform", "self-hosted-platform", "api-backend-service"],
    applicableStacks: ["any", "typescript", "react", "node"],
    targetAreas: ["validation", "review", "execution"],
    requiredContext: ["acceptance criteria", "known regressions", "validation commands", "changed files"],
    typicalFiles: ["scripts/check-*.mjs", "docs/VALIDATION_GUIDE.md", "src/**"],
    outputArtifacts: ["readiness guard", "QA checklist", "validation report"],
    validationCommands: ["pnpm exec tsc --noEmit", "pnpm run lint", "pnpm run build"],
    riskNotes: ["Do not call work complete without fresh verification.", "Do not clean unrelated warnings in a scoped pass."],
    promptInstructions: ["Lead with findings or validation evidence.", "Run the exact requested commands.", "Report residual warnings clearly."],
    qualityChecklist: ["Validation is fresh.", "Warnings are separated from errors.", "Regression guard covers the new behavior."],
    builtIn: true,
    enabledByDefault: true,
  }),
  skill({
    id: "documentation-system-build",
    name: "Documentation System Build",
    description: "Builds project documentation structure, source traceability, accepted-truth docs, and handoff-ready summaries.",
    category: "documentation",
    tags: ["docs", "knowledge", "source-library", "truth"],
    applicableProjectTypes: ["documentation-knowledge-project", "ai-platform", "webapp", "self-hosted-platform"],
    applicableStacks: ["markdown", "mdx", "docs"],
    targetAreas: ["documentation", "knowledge", "context-packs"],
    requiredContext: ["source material", "doc profile", "review policy", "target docs"],
    typicalFiles: ["docs/**/*.md", "src/features/operations/pages/DocumentationHub.tsx", "src/features/source-library/**"],
    outputArtifacts: ["documentation graph", "source map", "accepted docs bundle"],
    validationCommands: ["pnpm run audit:source-library", "pnpm run audit:history-center"],
    riskNotes: ["Generated docs must stay review-gated.", "Do not lose original source material."],
    promptInstructions: ["Preserve source traceability.", "Separate drafts from accepted truth.", "Update docs without inventing project facts."],
    qualityChecklist: ["Docs have clear status.", "Source-backed claims remain linked.", "Context packs cite the relevant docs."],
    builtIn: true,
    enabledByDefault: true,
  }),
  skill({
    id: "repo-expansion-planning",
    name: "Repo Expansion Planning",
    description: "Turns reviewed design docs and target areas into scoped repository expansion briefs and sequenced work plans.",
    category: "foundation",
    tags: ["repo-builder", "expansion", "planning", "design-docs"],
    applicableProjectTypes: ["any", "webapp", "ai-platform", "self-hosted-platform"],
    applicableStacks: ["any"],
    targetAreas: ["repo-builder", "expansion", "work-plan"],
    requiredContext: ["target area", "design docs", "source inputs", "repo state snapshot"],
    typicalFiles: ["src/features/**", "docs/design/**", "docs/STATUS_CHECKLIST.md"],
    outputArtifacts: ["expansion brief", "repo work plan", "skill gap report"],
    validationCommands: ["pnpm run audit:repo-builder", "pnpm run audit:skills"],
    riskNotes: ["Do not turn expansion planning into an unbounded backlog.", "Keep each target area small enough for one delivery package."],
    promptInstructions: ["Link every repo change to a design/source input.", "Name files before implementation.", "Sequence foundation before feature expansion."],
    qualityChecklist: ["Target area is explicit.", "File manifest exists.", "Validation and rollback are included."],
    builtIn: true,
    enabledByDefault: true,
  }),
  skill({
    id: "codex-handoff-packaging",
    name: "Codex Handoff Packaging",
    description: "Packages context, skill instructions, validation commands, quality gates, and rollback notes into Codex-ready prompts.",
    category: "handoff",
    tags: ["codex", "prompt", "handoff", "delivery-package"],
    applicableProjectTypes: ["any", "webapp", "ai-platform", "self-hosted-platform"],
    applicableStacks: ["any"],
    targetAreas: ["prompt-builder", "execution", "delivery-package"],
    requiredContext: ["active context pack", "selected skills", "objective", "expected output"],
    typicalFiles: ["src/features/prompts/**", "src/features/execution/**", ".ai/handoffs/**"],
    outputArtifacts: ["Codex prompt", "handoff package", "validation checklist"],
    validationCommands: ["pnpm exec tsc --noEmit", "pnpm run lint", "pnpm run build"],
    riskNotes: ["Prompt blocks must not hide missing context.", "Validation commands should be concrete and runnable."],
    promptInstructions: ["Include skill instructions in the handoff.", "Ask for changed files, validation evidence, and rollback notes.", "Keep the output reviewable."],
    qualityChecklist: ["Prompt states source context.", "Checklist is included.", "Validation commands appear near the end."],
    builtIn: true,
    enabledByDefault: true,
  }),
  skill({
    id: "ui-ux-polish-pass",
    name: "UI/UX Polish Pass",
    description: "Improves frontend layout, copy hierarchy, responsive behavior, visual density, and flow clarity without redesign churn.",
    category: "frontend",
    tags: ["ui", "ux", "polish", "responsive"],
    applicableProjectTypes: ["webapp", "ai-platform", "documentation-knowledge-project", "browser-extension"],
    applicableStacks: ["react", "vite", "tailwind"],
    targetAreas: ["frontend", "projects", "workspace", "forms"],
    requiredContext: ["target screen", "main user action", "existing design conventions", "regression risk"],
    typicalFiles: ["src/features/**/pages/*.tsx", "src/shared/components/**", "scripts/check-visual-polish.mjs"],
    outputArtifacts: ["polished screen", "copy cleanup", "visual readiness guard"],
    validationCommands: ["pnpm run lint", "pnpm run build", "node scripts/check-visual-polish.mjs"],
    riskNotes: ["Do not introduce ornamental UI that hides workflow intent.", "Avoid unrelated visual cleanup in scoped passes."],
    promptInstructions: ["Keep the existing product language calm and operational.", "Make the next action obvious.", "Verify responsive text wrapping."],
    qualityChecklist: ["Primary CTA is clear.", "Cards are not nested unnecessarily.", "Empty states are actionable."],
    builtIn: true,
    enabledByDefault: true,
  }),
  skill({
    id: "geoai-backend-build",
    name: "GeoAI Backend Build",
    description: "Builds backend services for geospatial/AI workloads with spatial models, analysis jobs, and evidence outputs.",
    category: "geospatial",
    tags: ["geoai", "backend", "geospatial", "analysis"],
    applicableProjectTypes: ["geoai", "ai-platform", "api-backend-service"],
    applicableStacks: ["python", "fastapi", "postgres", "postgis", "node"],
    targetAreas: ["backend", "geospatial-analysis", "api"],
    requiredContext: ["spatial data model", "analysis objective", "job lifecycle", "evidence requirements"],
    typicalFiles: ["backend/src/routes/*.ts", "services/geo/**", "docs/geospatial/**"],
    outputArtifacts: ["geo analysis API", "job contract", "evidence payload"],
    validationCommands: ["pnpm --filter projectbrain-api run typecheck", "pnpm --filter projectbrain-api run build"],
    riskNotes: ["Separate mock analysis from production spatial results.", "Document coordinate reference assumptions."],
    promptInstructions: ["Keep spatial assumptions explicit.", "Return evidence and provenance with generated analysis.", "Avoid opaque AI-only outputs."],
    qualityChecklist: ["CRS is stated.", "Inputs and outputs are typed.", "Analysis provenance is captured."],
    builtIn: true,
    enabledByDefault: false,
  }),
  skill({
    id: "postgis-migration",
    name: "PostGIS Migration",
    description: "Adds PostGIS-ready schema planning, spatial indexes, geometry columns, and migration safety notes.",
    category: "geospatial",
    tags: ["postgis", "postgres", "spatial", "migration"],
    applicableProjectTypes: ["geoai", "api-backend-service"],
    applicableStacks: ["postgres", "postgis", "prisma", "sql"],
    targetAreas: ["database", "geospatial"],
    requiredContext: ["geometry types", "SRID", "query patterns", "migration plan"],
    typicalFiles: ["backend/prisma/schema.prisma", "backend/prisma/migrations/**", "docs/geospatial/**"],
    outputArtifacts: ["PostGIS migration plan", "spatial index notes", "query validation"],
    validationCommands: ["pnpm --filter projectbrain-api run prisma:validate"],
    riskNotes: ["Prisma support for spatial types may require raw SQL.", "Migrations must be tested on local Postgres first."],
    promptInstructions: ["State SRID and geometry type.", "Use spatial indexes deliberately.", "Document raw SQL if Prisma cannot model the type."],
    qualityChecklist: ["SRID is explicit.", "Index strategy is documented.", "Rollback is described."],
    builtIn: true,
    enabledByDefault: false,
  }),
  skill({
    id: "raster-pipeline",
    name: "Raster Pipeline",
    description: "Plans raster ingestion, tiling, metadata extraction, processing queues, and QA evidence.",
    category: "geospatial",
    tags: ["raster", "tiles", "pipeline", "geodata"],
    applicableProjectTypes: ["geoai", "ai-platform"],
    applicableStacks: ["python", "gdal", "postgres", "object-storage"],
    targetAreas: ["etl", "raster-processing", "geospatial"],
    requiredContext: ["raster formats", "storage location", "processing steps", "quality checks"],
    typicalFiles: ["services/raster/**", "docs/geospatial/raster-pipeline.md", "scripts/**"],
    outputArtifacts: ["raster pipeline plan", "tile manifest", "QA report"],
    validationCommands: ["pnpm run audit:skills"],
    riskNotes: ["Large files should become artifacts, not inline JSON.", "Record source resolution and processing parameters."],
    promptInstructions: ["Separate ingestion, processing, and serving steps.", "Capture metadata and quality evidence.", "Do not assume a single raster format."],
    qualityChecklist: ["Input formats are listed.", "Processing is resumable.", "QA checks are documented."],
    builtIn: true,
    enabledByDefault: false,
  }),
  skill({
    id: "frontend-maplibre",
    name: "Frontend MapLibre",
    description: "Builds map-centric UI with MapLibre layers, controls, popups, filtering, and performance-aware map state.",
    category: "geospatial",
    tags: ["maplibre", "maps", "frontend", "geospatial"],
    applicableProjectTypes: ["geoai", "webapp", "ai-platform"],
    applicableStacks: ["react", "maplibre", "vite", "typescript"],
    targetAreas: ["frontend", "maps", "geospatial-ui"],
    requiredContext: ["map layers", "interaction model", "data source", "performance constraints"],
    typicalFiles: ["src/features/maps/**", "src/shared/lib/mapLayers.ts", "docs/geospatial/map-ui.md"],
    outputArtifacts: ["map page", "layer controls", "map QA checklist"],
    validationCommands: ["pnpm exec tsc --noEmit", "pnpm run build"],
    riskNotes: ["Map controls must not obscure core UI.", "Large layer data should be paged or tiled."],
    promptInstructions: ["Keep map state explicit.", "Use stable dimensions for map containers.", "Add clear layer visibility controls."],
    qualityChecklist: ["Map container cannot collapse.", "Layer toggles are discoverable.", "Empty/error states are visible."],
    builtIn: true,
    enabledByDefault: false,
  }),
  skill({
    id: "geospatial-qa-qc-review",
    name: "Geospatial QA/QC Review",
    description: "Adds spatial QA checks for projections, geometry validity, layer completeness, and analysis provenance.",
    category: "quality",
    tags: ["geospatial", "qa", "qc", "evidence"],
    applicableProjectTypes: ["geoai"],
    applicableStacks: ["postgis", "gdal", "maplibre", "python"],
    targetAreas: ["geospatial", "validation", "qa"],
    requiredContext: ["CRS", "geometry rules", "layer sources", "expected outputs"],
    typicalFiles: ["docs/geospatial/QA.md", "scripts/check-geospatial-*.mjs", "services/geo/**"],
    outputArtifacts: ["spatial QA checklist", "validation script", "evidence report"],
    validationCommands: ["pnpm run audit:skills"],
    riskNotes: ["Spatial correctness needs domain evidence, not only compile checks.", "Mixed CRS data must be flagged."],
    promptInstructions: ["Check CRS, geometry validity, layer completeness, and provenance.", "Separate visual map QA from data QA."],
    qualityChecklist: ["CRS mismatch is detectable.", "Invalid geometries are reported.", "QA output can be reviewed."],
    builtIn: true,
    enabledByDefault: false,
  }),
  skill({
    id: "ml-pipeline-prototyping",
    name: "ML Pipeline Prototyping",
    description: "Shapes small ML prototypes with data boundaries, evaluation notes, reproducibility, and non-production caveats.",
    category: "ml-data",
    tags: ["ml", "prototype", "evaluation", "data"],
    applicableProjectTypes: ["ai-platform", "geoai"],
    applicableStacks: ["python", "notebooks", "pytorch", "sklearn"],
    targetAreas: ["ml", "experiments", "evaluation"],
    requiredContext: ["data sample", "task objective", "metrics", "compute constraints"],
    typicalFiles: ["experiments/**", "docs/ml-evaluation.md", "scripts/**"],
    outputArtifacts: ["prototype pipeline", "evaluation note", "model card draft"],
    validationCommands: ["pnpm run audit:skills"],
    riskNotes: ["Prototype output is not production truth.", "Data provenance and evaluation split must be explicit."],
    promptInstructions: ["State assumptions and evaluation metrics.", "Keep prototype isolated.", "Document how results were produced."],
    qualityChecklist: ["Metric is defined.", "Data provenance is described.", "Limitations are visible."],
    builtIn: true,
    enabledByDefault: false,
  }),
  skill({
    id: "etl-data-ingestion",
    name: "ETL Data Ingestion",
    description: "Plans ingestion flows, source validation, transformation checkpoints, retry behavior, and provenance records.",
    category: "ml-data",
    tags: ["etl", "ingestion", "data", "provenance"],
    applicableProjectTypes: ["ai-platform", "geoai", "api-backend-service"],
    applicableStacks: ["python", "node", "postgres", "queues"],
    targetAreas: ["etl", "data", "imports"],
    requiredContext: ["source format", "destination model", "validation rules", "retry policy"],
    typicalFiles: ["services/ingestion/**", "backend/src/routes/imports.ts", "docs/data-ingestion.md"],
    outputArtifacts: ["ingestion contract", "validation report", "provenance model"],
    validationCommands: ["pnpm run audit:skills"],
    riskNotes: ["Imports need provenance and retry boundaries.", "Do not silently mutate source data."],
    promptInstructions: ["Separate raw input, normalized output, and review queue entry.", "Record provenance for each import."],
    qualityChecklist: ["Source format is declared.", "Failed imports are inspectable.", "Transformed data links to source."],
    builtIn: true,
    enabledByDefault: false,
  }),
  skill({
    id: "auth-security-hardening",
    name: "Auth & Security Hardening",
    description: "Plans authentication, authorization, secrets handling, security checks, and threat-focused implementation review.",
    category: "security",
    tags: ["auth", "security", "secrets", "hardening"],
    applicableProjectTypes: ["webapp", "api-backend-service", "ai-platform", "self-hosted-platform"],
    applicableStacks: ["node", "react", "postgres", "docker"],
    targetAreas: ["auth", "security", "backend", "frontend"],
    requiredContext: ["user model", "data sensitivity", "threat model", "secret handling"],
    typicalFiles: ["backend/src/**", "src/shared/api/**", ".env.example", "docs/security.md"],
    outputArtifacts: ["security plan", "auth boundary", "secret handling checklist"],
    validationCommands: ["pnpm run audit:release", "pnpm run audit:runtime"],
    riskNotes: ["Do not fake auth as production-ready.", "Secrets must not be committed or shown in UI."],
    promptInstructions: ["Name trust boundaries.", "Avoid storing secrets in client code.", "Report residual security assumptions."],
    qualityChecklist: ["Auth state is explicit.", "Secrets are env-based.", "Privileged operations are guarded."],
    builtIn: true,
    enabledByDefault: false,
  }),
];

const unique = (values: string[]) => Array.from(new Set(values.filter(Boolean)));

const normalize = (value: string | undefined) => (value ?? "").toLowerCase();

export const getBuiltInCodexSkills = () => builtInCodexSkills.map((item) => ({ ...item }));

export const getCodexSkillById = (skillId: string) => getBuiltInCodexSkills().find((skill) => skill.id === skillId);

export const recommendSkillIdsForProjectProfile = (profile: SkillProfileInput) => {
  const projectType = normalize(profile.projectType);
  const haystack = `${profile.stack ?? ""} ${profile.objective ?? ""} ${profile.firstSlice ?? ""} ${profile.targetArea ?? ""}`.toLowerCase();

  const scored = getBuiltInCodexSkills().map((item) => {
    let score = item.enabledByDefault ? 35 : 0;
    if (item.applicableProjectTypes.some((type) => type === "any" || normalize(type) === projectType || projectType.includes(normalize(type)))) score += 35;
    if (item.applicableStacks.some((stack) => stack === "any" || haystack.includes(normalize(stack)))) score += 20;
    if (item.tags.some((tag) => haystack.includes(normalize(tag))) || item.targetAreas.some((area) => haystack.includes(normalize(area)))) score += 20;
    if (item.id.includes("geo") || item.id.includes("postgis") || item.id.includes("raster") || item.id.includes("maplibre")) {
      if (!/(geo|gis|map|raster|postgis|spatial|satellite)/i.test(haystack + projectType)) score -= 40;
    }
    if (item.id.includes("auth") && !/(auth|security|login|user|permission|secret)/i.test(haystack)) score -= 20;
    return { item, score };
  });

  return scored
    .filter(({ score }) => score >= 35)
    .sort((left, right) => right.score - left.score)
    .slice(0, 6)
    .map(({ item }) => item.id);
};

export const recommendSkillsForProject = (project: Project): SkillRecommendation[] => {
  const activeText = [
    project.domain,
    project.description,
    project.firstRun?.firstSlice,
    project.workspaceState?.primaryObjective,
    ...(project.firstRun?.repoFolders ?? []),
  ].join(" ");
  return recommendSkillIdsForProjectProfile({
    projectType: project.domain,
    stack: activeText,
    objective: project.dna?.vision,
    firstSlice: project.firstRun?.firstSlice,
  }).map((skillId, index) => ({
    skillId,
    reason: index < 3 ? "Strong fit for this project type and first slice." : "Useful supporting profile for handoff and validation.",
    score: Math.max(60, 96 - index * 7),
    targetArea: getCodexSkillById(skillId)?.targetAreas[0],
  }));
};

export const getProjectSkillSelections = (project: Project): ProjectSkillSelection[] => project.codexSkills ?? [];

export const getActiveProjectSkills = (project: Project): CodexSkill[] => {
  const catalog = getBuiltInCodexSkills();
  const selectionById = new Map(getProjectSkillSelections(project).map((selection) => [selection.skillId, selection]));
  const recommendedIds = recommendSkillsForProject(project).map((item) => item.skillId);
  const disabledIds = new Set(project.disabledCodexSkillIds ?? []);
  return catalog.filter((skillItem) => {
    const selection = selectionById.get(skillItem.id);
    if (selection) return selection.enabled;
    return !disabledIds.has(skillItem.id) && (skillItem.enabledByDefault || recommendedIds.includes(skillItem.id));
  });
};

export const mergeProjectSkillSelection = (
  project: Project,
  skillId: string,
  enabled: boolean,
  source: ProjectSkillSelection["source"] = "manual",
  notes?: string,
): Project => {
  const now = new Date().toISOString();
  const nextSelection: ProjectSkillSelection = { skillId, enabled, source, notes, updatedAt: now };
  const current = getProjectSkillSelections(project).filter((item) => item.skillId !== skillId);
  const disabled = new Set(project.disabledCodexSkillIds ?? []);
  if (enabled) disabled.delete(skillId);
  else disabled.add(skillId);
  return {
    ...project,
    codexSkills: [nextSelection, ...current],
    disabledCodexSkillIds: Array.from(disabled),
  };
};

export const applyRecommendedSkillsToProject = (project: Project): Project => {
  const now = new Date().toISOString();
  const existing = new Map(getProjectSkillSelections(project).map((selection) => [selection.skillId, selection]));
  const recommendedSelections = recommendSkillsForProject(project).map((recommendation): ProjectSkillSelection => ({
    skillId: recommendation.skillId,
    enabled: true,
    source: "recommended",
    notes: recommendation.reason,
    updatedAt: now,
  }));
  recommendedSelections.forEach((selection) => existing.set(selection.skillId, selection));
  return {
    ...project,
    codexSkills: Array.from(existing.values()),
    disabledCodexSkillIds: (project.disabledCodexSkillIds ?? []).filter((skillId) => !existing.get(skillId)?.enabled),
  };
};

export const formatSkillsForCodexHandoff = (skills: CodexSkill[]) => {
  if (!skills.length) return "## Codex skills\n\n- No active Codex skills selected. Use Skill Library before high-risk implementation.\n";
  return [
    "## Codex skills",
    "",
    ...skills.flatMap((item) => [
      `### ${item.name} (${item.id})`,
      item.description,
      "",
      "Prompt instructions:",
      ...item.promptInstructions.map((instruction) => `- ${instruction}`),
      "",
      "Validation commands:",
      ...item.validationCommands.map((command) => `- ${command}`),
      "",
      "Quality checklist:",
      ...item.qualityChecklist.map((check) => `- [ ] ${check}`),
      "",
    ]),
  ].join("\n");
};

export const getSkillCoverageSummary = (project: Project, skills = getActiveProjectSkills(project)) => {
  const recommended = recommendSkillsForProject(project);
  const activeIds = new Set(skills.map((item) => item.id));
  const recommendedMissing = recommended.filter((item) => !activeIds.has(item.skillId));
  const categories = unique(skills.map((item) => item.category));
  const validationCommands = unique(skills.flatMap((item) => item.validationCommands));
  const requiredContext = unique(skills.flatMap((item) => item.requiredContext));
  const outputArtifacts = unique(skills.flatMap((item) => item.outputArtifacts));
  const hasQaSkill = skills.some((item) => item.category === "quality" || item.id.includes("qa"));
  return {
    activeCount: skills.length,
    recommendedCount: recommended.length,
    missingRecommendedIds: recommendedMissing.map((item) => item.skillId),
    categories,
    validationCommands,
    requiredContext,
    outputArtifacts,
    validationCommandCount: validationCommands.length,
    requiredContextCount: requiredContext.length,
    outputArtifactCount: outputArtifacts.length,
    hasQaSkill,
    summary: `${skills.length} active ${skills.length === 1 ? "skill" : "skills"}, ${recommendedMissing.length} recommended ${recommendedMissing.length === 1 ? "gap" : "gaps"}, ${validationCommands.length} validation ${validationCommands.length === 1 ? "commando" : "commando's"}.`,
  };
};

export const getSkillGapsForRepoState = (project: Project, skills = getActiveProjectSkills(project)) => {
  const activeIds = new Set(skills.map((item) => item.id));
  const packages = project.repoDeliveryPackages ?? [];
  const files = packages.flatMap((item) => item.fileManifest.map((file) => file.path.toLowerCase()));
  const commands = packages.flatMap((item) => item.validationCommands.map((command) => command.toLowerCase()));
  const gaps: Array<{ skillId: string; title: string; recommendation: string; relatedPaths: string[] }> = [];
  if (activeIds.has("docker-runtime-hardening") && !files.some((file) => file.includes("docker"))) {
    gaps.push({ skillId: "docker-runtime-hardening", title: "Docker skill active but no Docker validation package exists", recommendation: "Generate a validation-hardening delivery package for Docker runtime and healthchecks.", relatedPaths: ["docker-compose.yml", "Dockerfile.frontend", "backend/Dockerfile"] });
  }
  if (activeIds.has("frontend-react-vite-build") && !commands.some((command) => command.includes("build"))) {
    gaps.push({ skillId: "frontend-react-vite-build", title: "Frontend skill active but UI build validation is missing", recommendation: "Include pnpm run build and visual polish checks in the next delivery package.", relatedPaths: ["src/features/**", "scripts/check-visual-polish.mjs"] });
  }
  if (activeIds.has("documentation-system-build") && !files.some((file) => file.includes("docs/"))) {
    gaps.push({ skillId: "documentation-system-build", title: "Documentation skill active but docs artifact is not represented", recommendation: "Add docs/STATUS_CHECKLIST.md or an implementation map to the repo package.", relatedPaths: ["docs/STATUS_CHECKLIST.md", "docs/design/**"] });
  }
  if (activeIds.has("qa-qc-review") && !commands.some((command) => command.includes("lint") || command.includes("audit"))) {
    gaps.push({ skillId: "qa-qc-review", title: "QA/QC skill active but audit validation is missing", recommendation: "Add lint and readiness audit commands before execution.", relatedPaths: ["package.json", "scripts/check-*.mjs"] });
  }
  return gaps;
};

export const getSkillNames = (skillIds: string[]) =>
  skillIds.map((skillId) => getCodexSkillById(skillId)?.name ?? skillId);
