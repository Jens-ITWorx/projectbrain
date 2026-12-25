import type {
  CodexSkill,
  Project,
  RepoBlueprint,
  RepoDeliveryPackage,
  RepositoryGap,
  RepositoryImportMode,
  RepositoryIntake,
  RepositoryManifestInsight,
  RepositorySkillMapping,
  RepositoryTreeEntry,
} from "@/shared/lib/model";
import { getCodexSkillById, getSkillNames } from "@/shared/lib/codexSkills";

const unique = (values: string[]) => Array.from(new Set(values.filter(Boolean)));
const has = (text: string, pattern: RegExp) => pattern.test(text);

const normalizeTreePath = (line: string) => {
  const cleaned = line
    .replace(/^[\s|`+\\/-]*(?:\u251c\u2500\u2500|\u2514\u2500\u2500|\|--|`--|\+--|--)?\s*/, "")
    .replace(/^[*-\d.)\s]+(?=[\w.[/@-])/, "")
    .trim()
    .replaceAll("\\", "/");
  return cleaned.replace(/^\.?\//, "").replace(/\/+$/, "");
};

export const inferRepositoryImportMode = (rawInput: string): RepositoryImportMode => {
  const trimmed = rawInput.trim();
  if (!trimmed) return "repo-summary";
  if (has(trimmed, /"scripts"\s*:|"dependencies"\s*:|"devDependencies"\s*:/)) return "package-json";
  if (has(trimmed, /(\u251c\u2500\u2500|\u2514\u2500\u2500|\|--|`--|\+--)/)) return "pasted-tree";
  if (trimmed.split(/\r?\n/).filter((line) => normalizeTreePath(line).includes(".")).length >= 3) return "file-list";
  return "repo-summary";
};

export const classifyRepositoryEntry = (path: string): RepositoryTreeEntry => {
  const normalized = path.toLowerCase();
  const isDirectory = path.endsWith("/") || (!normalized.includes(".") && !normalized.includes("package.json") && !normalized.includes("dockerfile"));
  const matchedSkillIds: string[] = [];
  const riskFlags: string[] = [];
  let area: RepositoryTreeEntry["area"] = "unknown";
  let inferredPurpose = "Repository item imported from user-provided evidence.";

  if (has(normalized, /(^|\/)(src|app|components|pages|features)\//) || has(normalized, /\.(tsx|jsx|css)$/)) {
    area = "frontend";
    inferredPurpose = "Frontend application code or UI styling.";
    matchedSkillIds.push("frontend-react-vite-build");
  }
  if (has(normalized, /(^|\/)(backend|server|api|routes|controllers|services)\//) || has(normalized, /\.(fastify|express)\./)) {
    area = "backend";
    inferredPurpose = "Backend API, route, service or server implementation.";
    matchedSkillIds.push("backend-api-build");
  }
  if (has(normalized, /(prisma|migrations|schema\.prisma|\.sql|database|postgres)/)) {
    area = "database";
    inferredPurpose = "Database schema, migration or persistence-related file.";
    matchedSkillIds.push("database-migration");
  }
  if (has(normalized, /(readme|docs\/|ag(ents)?\.md|todo_status|status_checklist|\.md$)/)) {
    area = "docs";
    inferredPurpose = "Documentation, repo guidance or project knowledge artifact.";
    matchedSkillIds.push("documentation-system-build");
  }
  if (has(normalized, /(dockerfile|docker-compose|nginx|compose\.ya?ml)/)) {
    area = "runtime";
    inferredPurpose = "Docker, deployment or runtime configuration.";
    matchedSkillIds.push("docker-runtime-hardening");
  }
  if (has(normalized, /(test|spec|vitest|playwright|cypress|__tests__)/)) {
    area = "testing";
    inferredPurpose = "Automated test or quality validation setup.";
    matchedSkillIds.push("qa-qc-review");
  }
  if (has(normalized, /(\.github\/workflows|gitlab-ci|circleci|azure-pipelines)/)) {
    area = "ci";
    inferredPurpose = "CI workflow or release automation.";
    matchedSkillIds.push("qa-qc-review");
  }
  if (has(normalized, /(maplibre|postgis|raster|tiles|geotiff|cog|spatial|geo)/)) {
    area = "geospatial";
    inferredPurpose = "Geospatial, map, raster or spatial pipeline artifact.";
    matchedSkillIds.push("geoai-backend-build");
    if (has(normalized, /(postgis|spatial|geometry)/)) matchedSkillIds.push("postgis-migration");
    if (has(normalized, /(maplibre|map)/)) matchedSkillIds.push("frontend-maplibre");
    if (has(normalized, /(raster|tiles|geotiff|cog)/)) matchedSkillIds.push("raster-pipeline");
  }
  if (has(normalized, /(^|\/)(package\.json|pnpm-lock\.yaml|vite\.config|tsconfig|eslint|tailwind|\.env\.example)$/)) {
    area = area === "unknown" ? "root" : area;
    inferredPurpose = inferredPurpose === "Repository item imported from user-provided evidence." ? "Root package/config file." : inferredPurpose;
  }
  if (has(normalized, /node_modules|dist\/|build\/|\.zip$|\.log$/)) riskFlags.push("Generated or release artifact appears in imported evidence.");

  return {
    path,
    kind: isDirectory ? "directory" : "file",
    area,
    inferredPurpose,
    matchedSkillIds: unique(matchedSkillIds),
    riskFlags,
  };
};

export const parseRepositoryTreeInput = (input: string): RepositoryTreeEntry[] => {
  const lines = input
    .split(/\r?\n/)
    .map((line) => normalizeTreePath(line))
    .filter((line) => line && !line.startsWith("#") && !line.startsWith("//"))
    .filter((line) => !has(line, /^[{}[\],"]+$/));
  const candidates = lines.filter((line) =>
    line.includes("/") ||
    line.includes(".") ||
    has(line, /^(src|backend|docs|public|scripts|prisma|tests?|docker|\.github)$/i),
  );
  return unique(candidates).slice(0, 240).map(classifyRepositoryEntry);
};

export const detectPackageManagers = (entries: RepositoryTreeEntry[], rawInput: string) => {
  const text = `${rawInput}\n${entries.map((entry) => entry.path).join("\n")}`.toLowerCase();
  return unique([
    has(text, /pnpm-lock\.yaml|pnpm\s/) ? "pnpm" : "",
    has(text, /package-lock\.json|npm\s/) ? "npm" : "",
    has(text, /yarn\.lock|yarn\s/) ? "yarn" : "",
    has(text, /bun\.lockb?|bun\s/) ? "bun" : "",
    has(text, /poetry\.lock|pyproject\.toml/) ? "poetry" : "",
  ]);
};

export const detectFrameworks = (entries: RepositoryTreeEntry[], rawInput: string) => {
  const text = `${rawInput}\n${entries.map((entry) => entry.path).join("\n")}`.toLowerCase();
  return unique([
    has(text, /vite|vite\.config/) ? "Vite" : "",
    has(text, /react|\.tsx|react-dom/) ? "React" : "",
    has(text, /fastify/) ? "Fastify" : "",
    has(text, /express/) ? "Express" : "",
    has(text, /prisma|schema\.prisma/) ? "Prisma" : "",
    has(text, /tailwind/) ? "Tailwind" : "",
    has(text, /maplibre/) ? "MapLibre" : "",
    has(text, /postgis/) ? "PostGIS" : "",
    has(text, /vitest/) ? "Vitest" : "",
    has(text, /playwright/) ? "Playwright" : "",
  ]);
};

export const detectRepositoryStack = (entries: RepositoryTreeEntry[], rawInput: string) => {
  const text = `${rawInput}\n${entries.map((entry) => entry.path).join("\n")}`.toLowerCase();
  return unique([
    has(text, /typescript|\.tsx|\.ts\b|tsconfig/) ? "TypeScript" : "",
    has(text, /node|package\.json|pnpm-lock/) ? "Node.js" : "",
    has(text, /postgres|prisma|postgis/) ? "Postgres" : "",
    has(text, /docker|docker-compose/) ? "Docker" : "",
    has(text, /python|pyproject|requirements\.txt/) ? "Python" : "",
    ...detectFrameworks(entries, rawInput),
  ]);
};

export const mapRepositoryEntriesToSkills = (entries: RepositoryTreeEntry[], activeSkills: CodexSkill[]): RepositorySkillMapping[] => {
  const activeIds = new Set(activeSkills.map((skill) => skill.id));
  const mappedIds = unique(entries.flatMap((entry) => entry.matchedSkillIds));
  return unique([...mappedIds, ...activeSkills.map((skill) => skill.id)]).map((skillId) => {
    const matchedPaths = entries.filter((entry) => entry.matchedSkillIds.includes(skillId)).map((entry) => entry.path);
    return {
      skillId,
      matchedPaths: matchedPaths.slice(0, 30),
      coverage: matchedPaths.length ? "present" : activeIds.has(skillId) ? "missing" : "partial",
      notes: matchedPaths.length
        ? `${matchedPaths.length} imported ${matchedPaths.length === 1 ? "path" : "paths"} match ${getCodexSkillById(skillId)?.name ?? skillId}.`
        : `${getCodexSkillById(skillId)?.name ?? skillId} is active or recommended but not visible in imported repo evidence.`,
    };
  });
};

export const deriveRepositoryGaps = (
  intake: Pick<RepositoryIntake, "id" | "parsedEntries" | "detectedDocs" | "detectedDockerSetup" | "detectedDatabaseSetup" | "detectedTestSetup" | "detectedCiSetup" | "linkedSkillIds">,
  activeSkills: CodexSkill[],
  repoBlueprints: RepoBlueprint[] = [],
  repoDeliveryPackages: RepoDeliveryPackage[] = [],
): RepositoryGap[] => {
  const paths = new Set(intake.parsedEntries.map((entry) => entry.path.toLowerCase()));
  const hasPath = (pattern: RegExp) => Array.from(paths).some((path) => pattern.test(path));
  const activeSkillIds = new Set(activeSkills.map((skill) => skill.id));
  const packageCommands = repoDeliveryPackages.flatMap((pkg) => pkg.validationCommands.map((command) => command.toLowerCase()));
  const gaps: RepositoryGap[] = [];
  const add = (gap: Omit<RepositoryGap, "id">) => gaps.push({ id: `repo-gap-${intake.id}-${gaps.length + 1}`, ...gap });

  if (!hasPath(/readme\.md|ag(ents)?\.md|docs\//i) && !intake.detectedDocs.length) {
    add({
      severity: "important",
      area: "documentation",
      title: "Repository documentation boundary is unclear",
      description: "Imported evidence does not show README, AGENTS or docs guidance. ProjectBrain should not assume build conventions without reviewable docs.",
      suggestedFiles: ["README.md", "AGENTS.md", "docs/STATUS_CHECKLIST.md"],
      linkedSkillIds: ["documentation-system-build", "codex-handoff-packaging"],
      suggestedAction: "Create an expansion brief for repository guidance and handoff documentation.",
      canCreateExpansionBrief: true,
      canCreateDeliveryPackage: true,
    });
  }
  if ((activeSkillIds.has("frontend-react-vite-build") || hasPath(/src\/|vite\.config|\.tsx$/i)) && !hasPath(/test|spec|vitest|playwright/i) && !intake.detectedTestSetup.length) {
    add({
      severity: "important",
      area: "testing",
      title: "Frontend/test validation is not visible",
      description: "The repo appears to have frontend code, but imported evidence does not show a test or browser validation setup.",
      suggestedFiles: ["vitest.config.ts", "src/**/*.test.tsx", "scripts/check-visual-polish.mjs"],
      linkedSkillIds: ["frontend-react-vite-build", "qa-qc-review"],
      suggestedAction: "Create a validation-hardening package before broad UI expansion.",
      canCreateExpansionBrief: true,
      canCreateDeliveryPackage: true,
    });
  }
  if ((activeSkillIds.has("docker-runtime-hardening") || hasPath(/dockerfile|docker-compose/i)) && !intake.detectedDockerSetup.length) {
    add({
      severity: "nice-to-have",
      area: "runtime",
      title: "Runtime hardening evidence is thin",
      description: "Docker/runtime skill is relevant, but imported evidence does not clearly show compose, healthcheck or runtime boundary files.",
      suggestedFiles: ["docker-compose.yml", "Dockerfile.frontend", "backend/Dockerfile", "docs/DOCKER_UNRAID_SETUP.md"],
      linkedSkillIds: ["docker-runtime-hardening"],
      suggestedAction: "Create a Docker runtime hardening delivery package.",
      canCreateExpansionBrief: true,
      canCreateDeliveryPackage: true,
    });
  }
  if ((activeSkillIds.has("database-migration") || hasPath(/prisma|migrations|schema\.prisma|\.sql$/i)) && !packageCommands.some((command) => command.includes("prisma"))) {
    add({
      severity: "important",
      area: "database",
      title: "Database validation commands are not packaged",
      description: "Database files are visible or database skills are active, but delivery packages do not yet include Prisma/database validation.",
      suggestedFiles: ["backend/prisma/schema.prisma", "backend/prisma/migrations/**", "backend/prisma/seed.ts"],
      linkedSkillIds: ["database-migration"],
      suggestedAction: "Create a database validation delivery package with explicit Prisma checks.",
      canCreateExpansionBrief: true,
      canCreateDeliveryPackage: true,
    });
  }
  if (hasPath(/maplibre|postgis|raster|geotiff|tiles/i) && !repoBlueprints.length) {
    add({
      severity: "blocking",
      area: "geospatial",
      title: "Geospatial repo signals need an architecture boundary",
      description: "Imported evidence suggests geospatial work. Create a repo expansion boundary before adding map, PostGIS or raster pipeline code.",
      suggestedFiles: ["docs/geospatial/architecture.md", "src/features/maps/**", "backend/prisma/schema.prisma"],
      linkedSkillIds: ["geoai-backend-build", "frontend-maplibre", "postgis-migration", "raster-pipeline"],
      suggestedAction: "Create a geospatial expansion brief from imported repo evidence.",
      canCreateExpansionBrief: true,
      canCreateDeliveryPackage: true,
    });
  }
  if (!intake.parsedEntries.length) {
    add({
      severity: "blocking",
      area: "foundation",
      title: "No parseable repository files found",
      description: "The intake is mostly summary text. Treat it as notes, not as a repository tree.",
      suggestedFiles: ["README.md", "package.json", "src/**"],
      linkedSkillIds: ["repo-foundation-build", "repo-expansion-planning"],
      suggestedAction: "Paste a file tree or file list before generating repo state.",
      canCreateExpansionBrief: false,
      canCreateDeliveryPackage: false,
    });
  }
  if (!intake.detectedCiSetup.length && hasPath(/package\.json|src\/|backend\//i)) {
    add({
      severity: "nice-to-have",
      area: "ci",
      title: "CI evidence is missing",
      description: "Project code is visible, but imported evidence does not show a CI workflow.",
      suggestedFiles: [".github/workflows/ci.yml"],
      linkedSkillIds: ["qa-qc-review"],
      suggestedAction: "Add CI planning to the next validation package.",
      canCreateExpansionBrief: true,
      canCreateDeliveryPackage: true,
    });
  }
  return gaps.slice(0, 8);
};

const detectList = (entries: RepositoryTreeEntry[], rawInput: string, pattern: RegExp, fallbackLabels: string[]) => {
  const pathMatches = entries.filter((entry) => pattern.test(entry.path.toLowerCase())).map((entry) => entry.path);
  const labels = fallbackLabels.filter((label) => pattern.test(label.toLowerCase()) || pattern.test(rawInput.toLowerCase()));
  return unique([...pathMatches.slice(0, 12), ...labels]);
};

export const createRepositoryIntake = (
  project: Project,
  input: { title?: string; rawInput: string; sourceType?: RepositoryImportMode; notes?: string },
  activeSkills: CodexSkill[],
): RepositoryIntake => {
  const now = new Date().toISOString();
  const sourceType = input.sourceType ?? inferRepositoryImportMode(input.rawInput);
  const parsedEntries = parseRepositoryTreeInput(input.rawInput);
  const detectedPackageManagers = detectPackageManagers(parsedEntries, input.rawInput);
  const detectedFrameworks = detectFrameworks(parsedEntries, input.rawInput);
  const detectedStack = detectRepositoryStack(parsedEntries, input.rawInput);
  const detectedDocs = detectList(parsedEntries, input.rawInput, /readme|docs\/|ag(ents)?\.md|\.md$/, ["README", "docs", "AGENTS"]);
  const detectedConfigFiles = detectList(parsedEntries, input.rawInput, /package\.json|tsconfig|vite\.config|eslint|tailwind|\.env\.example|prettier|postcss/, ["package.json", "tsconfig", "vite"]);
  const detectedTestSetup = detectList(parsedEntries, input.rawInput, /test|spec|vitest|playwright|cypress|jest/, ["vitest", "playwright", "jest"]);
  const detectedDockerSetup = detectList(parsedEntries, input.rawInput, /dockerfile|docker-compose|compose\.ya?ml|nginx/, ["Dockerfile", "docker-compose"]);
  const detectedDatabaseSetup = detectList(parsedEntries, input.rawInput, /prisma|schema\.prisma|migrations|postgres|postgis|\.sql$/, ["Prisma", "Postgres", "PostGIS"]);
  const detectedCiSetup = detectList(parsedEntries, input.rawInput, /\.github\/workflows|gitlab-ci|circleci|azure-pipelines|ci\.ya?ml/, ["GitHub Actions", "CI"]);
  const skillMappings = mapRepositoryEntriesToSkills(parsedEntries, activeSkills);
  const linkedSkillIds = unique(skillMappings.filter((mapping) => mapping.coverage !== "missing").map((mapping) => mapping.skillId));
  const id = `repo-intake-${project.id}-${Date.now()}`;
  const draft = {
    id,
    projectId: project.id,
    parsedEntries,
    detectedDocs,
    detectedDockerSetup,
    detectedDatabaseSetup,
    detectedTestSetup,
    detectedCiSetup,
    linkedSkillIds,
  };
  const gaps = deriveRepositoryGaps(draft, activeSkills, project.repoBlueprints ?? [], project.repoDeliveryPackages ?? []);
  const manifestInsights: RepositoryManifestInsight[] = [
    {
      id: `${id}-insight-stack`,
      title: "Detected stack",
      category: "stack",
      summary: detectedStack.length ? detectedStack.join(", ") : "No strong stack signal detected.",
      sourcePaths: parsedEntries.slice(0, 8).map((entry) => entry.path),
      confidence: parsedEntries.length ? 72 : 38,
    },
    {
      id: `${id}-insight-config`,
      title: "Detected config",
      category: "config",
      summary: detectedConfigFiles.length ? detectedConfigFiles.slice(0, 6).join(", ") : "No config files were confidently detected.",
      sourcePaths: detectedConfigFiles.slice(0, 8),
      confidence: detectedConfigFiles.length ? 78 : 40,
    },
  ];
  return {
    id,
    projectId: project.id,
    createdAt: now,
    updatedAt: now,
    title: input.title?.trim() || `${project.name} repository intake`,
    status: "active",
    sourceType,
    rawInput: input.rawInput,
    parsedEntries,
    manifestInsights,
    skillMappings,
    detectedStack,
    detectedPackageManagers,
    detectedFrameworks,
    detectedRuntime: unique([
      detectedDockerSetup.length ? "Docker" : "",
      has(input.rawInput.toLowerCase(), /node|pnpm|npm|vite|fastify/) ? "Node.js" : "",
    ]),
    detectedDocs,
    detectedConfigFiles,
    detectedTestSetup,
    detectedDockerSetup,
    detectedDatabaseSetup,
    detectedCiSetup,
    confidence: Math.min(95, Math.max(35, 45 + parsedEntries.length * 2 + detectedStack.length * 4)),
    linkedSourceIds: [],
    linkedSkillIds,
    gaps,
    notes: unique([
      input.notes ?? "",
      "Imported repository evidence is not live filesystem truth.",
      "ProjectBrain-derived repo state should stay review-gated until verified against actual files.",
    ]),
    attribution: { createdBy: "chatgpt", approvalState: "pending" },
  };
};

export const formatRepositoryIntakeMarkdown = (intake: RepositoryIntake) => [
  `# ${intake.title}`,
  "",
  `Source type: ${intake.sourceType}`,
  `Created: ${intake.createdAt}`,
  `Confidence: ${intake.confidence}%`,
  "",
  "## Trust boundary",
  "This intake is imported repo evidence. It is not live disk truth.",
  "",
  "## Detected stack",
  ...(intake.detectedStack.length ? intake.detectedStack.map((item) => `- ${item}`) : ["- none detected"]),
  "",
  "## Matched skills",
  ...(intake.linkedSkillIds.length ? getSkillNames(intake.linkedSkillIds).map((name) => `- ${name}`) : ["- none matched"]),
  "",
  "## Parsed entries",
  ...(intake.parsedEntries.length ? intake.parsedEntries.slice(0, 80).map((entry) => `- ${entry.path} (${entry.area}, ${entry.kind})`) : ["- no parseable entries"]),
  "",
  "## Repository gaps",
  ...(intake.gaps.length ? intake.gaps.flatMap((gap) => [
    `### ${gap.title}`,
    `Severity: ${gap.severity}`,
    `Area: ${gap.area}`,
    gap.description,
    "Suggested files:",
    ...gap.suggestedFiles.map((file) => `- ${file}`),
    `Suggested action: ${gap.suggestedAction}`,
    "",
  ]) : ["- no gaps detected"]),
].join("\n");

export const createRepositoryScannerCommandKit = (projectName: string) => {
  const safeExcludes = "node_modules, dist, backend/dist, .git, *.zip, *.log";
  return [
    {
      id: "powershell-file-list",
      label: "PowerShell file list",
      platform: "Windows / PowerShell",
      purpose: "Capture a clean read-only file inventory for ProjectBrain repository intake.",
      command: [
        "# Run from the repository root",
        "Get-ChildItem -Recurse -File |",
        "  Where-Object {",
        '    $_.FullName -notmatch "\\\\node_modules\\\\" -and',
        '    $_.FullName -notmatch "\\\\dist\\\\" -and',
        '    $_.FullName -notmatch "\\\\backend\\\\dist\\\\" -and',
        '    $_.FullName -notmatch "\\\\.git\\\\" -and',
        '    $_.Name -notmatch "\\.(zip|log)$"',
        "  } |",
        "  ForEach-Object {",
        "    $relative = Resolve-Path -LiteralPath $_.FullName -Relative",
        "    $relative.TrimStart('.', '\\').Replace('\\', '/')",
        "  }",
      ].join("\n"),
      expectedOutput: "One relative file path per line. Paste the output into Existing repository intake as File list.",
    },
    {
      id: "bash-file-list",
      label: "Bash file list",
      platform: "Linux / macOS / Unraid shell",
      purpose: "Capture a portable file inventory without generated artifacts.",
      command: [
        "# Run from the repository root",
        "find . -type f \\",
        "  ! -path './node_modules/*' \\",
        "  ! -path './dist/*' \\",
        "  ! -path './backend/dist/*' \\",
        "  ! -path './.git/*' \\",
        "  ! -name '*.zip' \\",
        "  ! -name '*.log' \\",
        "  | sed 's#^./##' | sort",
      ].join("\n"),
      expectedOutput: "Sorted relative file paths. Paste the output into Existing repository intake as File list.",
    },
    {
      id: "manifest-capture",
      label: "Manifest capture",
      platform: "Any shell",
      purpose: "Add dependency/build context so ProjectBrain can detect stack, scripts and validation commands.",
      command: [
        "# Paste relevant manifests after the file list when present",
        "package.json",
        "backend/package.json",
        "docker-compose.yml",
        "Dockerfile",
        "backend/prisma/schema.prisma",
        "README.md",
        "AGENTS.md",
      ].join("\n"),
      expectedOutput: "Paste file names plus compact excerpts for scripts, dependencies, Docker services, Prisma datasource and README setup notes.",
    },
  ].map((command) => ({
    ...command,
    projectName,
    trustBoundary: `Scanner kit for ${projectName}: read-only capture, not automatic filesystem truth.`,
    excludes: safeExcludes,
  }));
};

export const formatRepositoryScannerKitMarkdown = (projectName: string) => [
  `# ${projectName} repository scanner handoff kit`,
  "",
  "This kit collects read-only repo evidence for ProjectBrain intake. It does not modify files and it does not make imported evidence live filesystem truth.",
  "",
  ...createRepositoryScannerCommandKit(projectName).flatMap((item) => [
    `## ${item.label}`,
    "",
    `Platform: ${item.platform}`,
    `Purpose: ${item.purpose}`,
    `Excludes: ${item.excludes}`,
    "",
    "```bash",
    item.command,
    "```",
    "",
    `Expected output: ${item.expectedOutput}`,
    "",
  ]),
  "## Paste target",
  "",
  "Paste the generated output into Repo Builder -> Existing repository intake, select File list or Mixed evidence, then save the intake and refresh the repo state snapshot.",
].join("\n");

export const evaluateRepositoryScannerReadiness = (intake: RepositoryIntake | undefined) => {
  const entries = intake?.parsedEntries ?? [];
  const paths = entries.map((entry) => entry.path.toLowerCase());
  const hasPath = (pattern: RegExp) => paths.some((path) => pattern.test(path));
  const riskFlags = entries.flatMap((entry) => entry.riskFlags);
  const checks = [
    {
      id: "file-inventory",
      label: "File inventory",
      passed: entries.length >= 10,
      detail: entries.length >= 10 ? `${entries.length} parseable entries captured.` : "Capture at least 10 concrete file paths before treating intake as scan-like.",
    },
    {
      id: "root-manifest",
      label: "Root manifest",
      passed: hasPath(/(^|\/)(package\.json|pyproject\.toml|go\.mod|cargo\.toml|requirements\.txt)$/),
      detail: "ProjectBrain can detect stack and scripts when a root manifest is present.",
    },
    {
      id: "docs-boundary",
      label: "Docs boundary",
      passed: Boolean(intake?.detectedDocs.length),
      detail: intake?.detectedDocs.length ? "Documentation evidence is visible." : "Add README, AGENTS or docs paths to clarify repo conventions.",
    },
    {
      id: "validation-boundary",
      label: "Validation boundary",
      passed: Boolean(intake?.detectedTestSetup.length || intake?.detectedCiSetup.length),
      detail: intake?.detectedTestSetup.length || intake?.detectedCiSetup.length ? "Validation or CI evidence is visible." : "Add test, Playwright, Vitest or CI paths if present.",
    },
    {
      id: "generated-artifacts-excluded",
      label: "Generated artifacts excluded",
      passed: riskFlags.length === 0,
      detail: riskFlags.length ? "Generated artifacts appeared in the intake; recapture with excludes." : "No generated artifact risk flags detected.",
    },
    {
      id: "confidence",
      label: "Confidence",
      passed: (intake?.confidence ?? 0) >= 70,
      detail: intake ? `${intake.confidence}% intake confidence.` : "No saved intake selected yet.",
    },
  ];
  const score = Math.round((checks.filter((check) => check.passed).length / checks.length) * 100);
  const verdict = score >= 84 ? "scan-like evidence" : score >= 50 ? "partial evidence" : "insufficient evidence";
  return { score, verdict, checks };
};

export const recommendRepoBuilderActionsFromIntake = (intake: RepositoryIntake) => {
  if (!intake.parsedEntries.length) return ["Paste a concrete file tree or file list before generating a repo state snapshot."];
  const blocking = intake.gaps.find((gap) => gap.severity === "blocking");
  return [
    blocking?.suggestedAction ?? "Generate a repo state snapshot from this imported evidence.",
    intake.gaps.length ? "Create expansion briefs or delivery packages for the highest-severity repository gaps." : "Use the intake as context for the next bounded delivery package.",
    "Verify imported paths against the real repository before accepting them as truth.",
  ];
};
