import type {
  CodexHandoff,
  CodexHandoffQualityScore,
  CodexHandoffRisk,
  CodexHandoffSection,
  CodexHandoffSource,
  CodexHandoffValidationItem,
  Project,
  RepoDeliveryPackage,
  RepoStateGap,
  RepoStateSnapshot,
  RepoWorkPlan,
  RepositoryGap,
  RepositoryIntake,
} from "@/shared/lib/model";
import { getActiveProjectSkills, getCodexSkillById } from "@/shared/lib/codexSkills";

const uniq = <T,>(items: T[]) => Array.from(new Set(items.filter(Boolean)));

const nowIso = () => new Date().toISOString();

const slug = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70) || "codex-handoff";

const defaultForbiddenFiles = [
  "src/shared/api/b1ReadBackend.ts",
  "backend/prisma/migrations/* unless explicitly in scope",
  "docker-compose*.yml unless explicitly in scope",
  "node_modules/**",
  "dist/**",
  ".env*",
];

const defaultForbiddenChanges = [
  "Do not change frontend routing, backend routes, Docker or database behavior unless the handoff explicitly allows it.",
  "Do not broaden scope beyond the allowed files and expected changes.",
  "Do not delete project history, source originals, approved docs or review evidence.",
  "Do not make AI calls, auth changes, uploads or live imports unless explicitly requested.",
  "Do not treat imported repository evidence as live filesystem truth.",
];

const defaultReportTemplate = [
  "Changed files",
  "Exact changes",
  "Validation run",
  "Warnings or residual risks",
  "What was not changed",
  "Tower build/start commands if applicable",
];

const severityWeight = (severity: RepositoryGap["severity"] | RepoStateGap["severity"]) =>
  severity === "blocking" ? "blocking" : severity === "important" ? "warning" : "note";

const activeDeliveryPackages = (project: Project) => (project.repoDeliveryPackages ?? []).filter((item) => item.status !== "archived");
const activeWorkPlans = (project: Project) => (project.repoWorkPlans ?? []).filter((item) => item.status !== "archived");
const activeRepoSnapshots = (project: Project) => (project.repoStateSnapshots ?? []).filter((item) => item.status !== "archived");
const activeIntakes = (project: Project) => (project.repositoryIntakes ?? []).filter((item) => item.status !== "archived");

export const buildAllowedFiles = (input: {
  deliveryPackage?: RepoDeliveryPackage;
  workPlan?: RepoWorkPlan;
  snapshot?: RepoStateSnapshot;
  repositoryGap?: RepositoryGap;
}): string[] =>
  uniq([
    ...(input.deliveryPackage?.fileManifest.map((file) => file.path) ?? []),
    ...(input.workPlan?.roadmapItems.flatMap((item) => item.filePaths) ?? []),
    ...(input.snapshot?.plannedFiles ?? []),
    ...(input.repositoryGap?.suggestedFiles ?? []),
  ]).slice(0, 80);

export const buildForbiddenChanges = (allowedFiles: string[], sourceType: CodexHandoff["sourceType"]): string[] => [
  ...defaultForbiddenChanges,
  allowedFiles.length
    ? "Any file outside the allowed file list requires an explicit note explaining why it was necessary."
    : "No allowed files were detected; stop before editing and ask for a narrower handoff.",
  sourceType === "repo-gap" ? "Verify the gap against the real repository before claiming a file exists or is missing." : "",
].filter(Boolean);

export const buildValidationMatrix = (input: {
  deliveryPackage?: RepoDeliveryPackage;
  workPlan?: RepoWorkPlan;
  snapshot?: RepoStateSnapshot;
  skillIds?: string[];
}): CodexHandoffValidationItem[] => {
  const skillCommands = (input.skillIds ?? []).flatMap((skillId) => getCodexSkillById(skillId)?.validationCommands ?? []);
  const commands = [
    ...(input.deliveryPackage?.validationCommands.map((command) => ({ command, source: "delivery-package" as const })) ?? []),
    ...(input.workPlan?.validationStrategy.map((command) => ({ command, source: "work-plan" as const })) ?? []),
    ...(input.snapshot?.validationCommands.map((command) => ({ command, source: "repo-state" as const })) ?? []),
    ...skillCommands.map((command) => ({ command, source: "skill" as const })),
    { command: "pnpm exec tsc --noEmit", source: "default" as const },
    { command: "pnpm run lint", source: "default" as const },
    { command: "pnpm run build", source: "default" as const },
  ];
  return uniq(commands.map((item) => `${item.source}:${item.command}`))
    .map((key, index) => {
      const [source, ...rest] = key.split(":");
      const command = rest.join(":");
      return {
        id: `validation-${index + 1}`,
        command,
        purpose: source === "skill" ? "Skill-specific validation" : source === "default" ? "Project baseline validation" : `Source ${source} validation`,
        required: true,
        source: source as CodexHandoffValidationItem["source"],
      };
    })
    .slice(0, 18);
};

export const buildRollbackPlan = (input: { deliveryPackage?: RepoDeliveryPackage; workPlan?: RepoWorkPlan; allowedFiles: string[] }) =>
  uniq([
    ...(input.deliveryPackage?.rollbackPlan ?? []),
    "Revert only files listed in the allowed files section first.",
    "If validation required adjacent fixes, list those files separately before reverting.",
    "Do not remove ProjectBrain history, source material, review records or generated handoff records.",
    input.workPlan ? "If this came from a work plan, mark only the affected roadmap item as needing refresh." : "",
  ]).filter(Boolean);

export const buildDoneCriteria = (input: { validationMatrix: CodexHandoffValidationItem[]; allowedFiles: string[] }) => [
  "All implementation steps are completed or explicitly marked not applicable.",
  "Only allowed files were changed, or every extra file is justified in the final report.",
  "Validation commands were run and results are reported.",
  "Regression risks and rollback notes are included in the final response.",
  input.allowedFiles.length ? "Changed files match the allowed file and expected change lists." : "No files were changed until scope was clarified.",
  input.validationMatrix.length ? "Validation matrix has evidence for each required command or a clear reason it could not run." : "Validation matrix was missing and must be repaired before execution.",
];

const buildSkillSections = (skillIds: string[]): CodexHandoffSection[] =>
  skillIds
    .map((skillId) => getCodexSkillById(skillId))
    .filter(Boolean)
    .map((skill) => ({
      id: `skill-${skill.id}`,
      title: `Skill instructions: ${skill.name}`,
      body: [
        `Why this applies: ${skill.description}`,
        "",
        "Required context:",
        ...skill.requiredContext.map((item) => `- ${item}`),
        "",
        "Prompt instructions:",
        ...skill.promptInstructions.map((item) => `- ${item}`),
        "",
        "Files to inspect:",
        ...skill.typicalFiles.map((item) => `- ${item}`),
        "",
        "Validation commands:",
        ...skill.validationCommands.map((item) => `- ${item}`),
        "",
        "Quality checklist:",
        ...skill.qualityChecklist.map((item) => `- [ ] ${item}`),
        "",
        "Risk notes:",
        ...skill.riskNotes.map((item) => `- ${item}`),
      ].join("\n"),
    }));

const buildRisks = (input: {
  sourceType: CodexHandoff["sourceType"];
  deliveryPackage?: RepoDeliveryPackage;
  snapshot?: RepoStateSnapshot;
  repositoryGap?: RepositoryGap;
  intake?: RepositoryIntake;
  hasQaSkill: boolean;
  allowedFiles: string[];
}): CodexHandoffRisk[] => {
  const risks: CodexHandoffRisk[] = [];
  if (!input.hasQaSkill) {
    risks.push({ id: "risk-no-qa-skill", severity: "warning", title: "No QA/QC skill active", mitigation: "Add explicit validation evidence and recommend enabling qa-qc-review." });
  }
  if (!input.allowedFiles.length) {
    risks.push({ id: "risk-no-allowed-files", severity: "blocking", title: "No allowed files", mitigation: "Clarify scope before editing files." });
  }
  if (input.allowedFiles.length > 18) {
    risks.push({ id: "risk-wide-scope", severity: "warning", title: "Scope may be too broad", mitigation: "Split the handoff into a smaller repo pass if possible." });
  }
  if (input.sourceType === "repo-gap" || input.intake) {
    risks.push({ id: "risk-imported-evidence", severity: "warning", title: "Imported evidence boundary", mitigation: "This is derived from imported repository evidence, not live filesystem truth." });
  }
  for (const gap of input.snapshot?.gaps ?? []) {
    risks.push({ id: `risk-${gap.id}`, severity: severityWeight(gap.severity), title: gap.title, mitigation: gap.recommendation });
  }
  for (const note of input.deliveryPackage?.handoffChecklist ?? []) {
    if (/validation|rollback|review/i.test(note)) {
      risks.push({ id: `risk-check-${slug(note)}`, severity: "note", title: note, mitigation: "Confirm this checkpoint in the final report." });
    }
  }
  return risks.slice(0, 14);
};

export const getHandoffWarnings = (handoff: Pick<CodexHandoff, "objective" | "contextSummary" | "allowedFiles" | "forbiddenFiles" | "validationMatrix" | "rollbackPlan" | "doneCriteria" | "linkedSkillIds" | "regressionRisks">) => [
  !handoff.objective.trim() ? "Missing objective." : "",
  !handoff.contextSummary.trim() ? "Missing context summary." : "",
  !handoff.allowedFiles.length ? "No allowed files detected." : "",
  !handoff.forbiddenFiles.length ? "No forbidden files or changes listed." : "",
  !handoff.validationMatrix.length ? "No validation commands in matrix." : "",
  !handoff.rollbackPlan.length ? "No rollback plan." : "",
  !handoff.doneCriteria.length ? "No done criteria." : "",
  !handoff.linkedSkillIds.length ? "No linked Codex Skills." : "",
  !handoff.regressionRisks.length ? "No regression notes." : "",
  handoff.allowedFiles.length > 18 ? "Scope may be too broad for one Codex pass." : "",
].filter(Boolean);

export const scoreCodexHandoffQuality = (handoff: Pick<CodexHandoff, "objective" | "contextSummary" | "allowedFiles" | "forbiddenFiles" | "validationMatrix" | "rollbackPlan" | "doneCriteria" | "linkedSkillIds" | "regressionRisks" | "warnings">): CodexHandoffQualityScore => {
  const checks = [
    { id: "objective", label: "Has objective", passed: Boolean(handoff.objective.trim()), weight: 12 },
    { id: "context", label: "Has context", passed: Boolean(handoff.contextSummary.trim()), weight: 10 },
    { id: "allowed-files", label: "Has allowed files", passed: handoff.allowedFiles.length > 0, weight: 12 },
    { id: "forbidden-changes", label: "Has forbidden files/changes", passed: handoff.forbiddenFiles.length > 0, weight: 10 },
    { id: "validation", label: "Has validation matrix", passed: handoff.validationMatrix.length > 0, weight: 14 },
    { id: "rollback", label: "Has rollback plan", passed: handoff.rollbackPlan.length > 0, weight: 10 },
    { id: "done", label: "Has done criteria", passed: handoff.doneCriteria.length > 0, weight: 10 },
    { id: "skills", label: "Has skill instructions", passed: handoff.linkedSkillIds.length > 0, weight: 10 },
    { id: "risks", label: "Has regression notes", passed: handoff.regressionRisks.length > 0, weight: 8 },
    { id: "scope", label: "Scope is bounded", passed: handoff.allowedFiles.length <= 18 && !handoff.warnings.some((warning) => /broad/i.test(warning)), weight: 4 },
  ];
  const total = checks.reduce((sum, check) => sum + check.weight, 0);
  const earned = checks.filter((check) => check.passed).reduce((sum, check) => sum + check.weight, 0);
  const score = Math.round((earned / total) * 100);
  return {
    score,
    grade: score >= 90 ? "excellent" : score >= 75 ? "good" : score >= 55 ? "needs-work" : "unsafe",
    checks,
  };
};

const buildPromptText = (handoff: Omit<CodexHandoff, "promptText" | "qualityScore" | "warnings">) =>
  [
    `# ${handoff.title}`,
    "",
    "## Objective",
    handoff.objective,
    "",
    "## Current project context",
    handoff.contextSummary,
    "",
    "## Source package/gap/state",
    `Source type: ${handoff.sourceType}`,
    `Source: ${handoff.source.title}`,
    handoff.source.summary,
    "",
    "## Allowed files",
    ...(handoff.allowedFiles.length ? handoff.allowedFiles.map((file) => `- ${file}`) : ["- none; stop and ask for scope before editing"]),
    "",
    "## Forbidden changes",
    ...handoff.forbiddenFiles.map((item) => `- ${item}`),
    "",
    "## Expected changes",
    ...(handoff.expectedFileChanges.length ? handoff.expectedFileChanges.map((item) => `- ${item}`) : ["- No file changes are expected until scope is clarified."]),
    "",
    "## Implementation steps",
    ...handoff.implementationPlan.map((step, index) => `${index + 1}. ${step}`),
    "",
    "## Skill instructions",
    ...(handoff.sections.length ? handoff.sections.flatMap((section) => [`### ${section.title}`, section.body, ""]) : ["No linked skill instructions. Recommend adding a Codex Skill before implementation."]),
    "",
    "## Validation commands",
    ...handoff.validationMatrix.map((item) => `- [${item.required ? "required" : "optional"}] ${item.command} - ${item.purpose}`),
    "",
    "## Regression checks",
    ...handoff.regressionRisks.map((risk) => `- ${risk.severity.toUpperCase()} ${risk.title}: ${risk.mitigation}`),
    "",
    "## Rollback notes",
    ...handoff.rollbackPlan.map((step) => `- ${step}`),
    "",
    "## Done criteria",
    ...handoff.doneCriteria.map((item) => `- [ ] ${item}`),
    "",
    "## Required final report format",
    ...handoff.reportTemplate.map((item) => `- ${item}`),
  ].join("\n");

const completeHandoff = (handoff: Omit<CodexHandoff, "promptText" | "qualityScore" | "warnings">): CodexHandoff => {
  const promptText = buildPromptText(handoff);
  const withPrompt = { ...handoff, promptText, warnings: [] };
  const warnings = getHandoffWarnings(withPrompt);
  const qualityScore = scoreCodexHandoffQuality({ ...withPrompt, warnings });
  return { ...withPrompt, warnings, qualityScore };
};

const buildHandoff = (project: Project, input: {
  title: string;
  sourceType: CodexHandoff["sourceType"];
  source: CodexHandoffSource;
  objective: string;
  contextSummary: string;
  deliveryPackage?: RepoDeliveryPackage;
  workPlan?: RepoWorkPlan;
  snapshot?: RepoStateSnapshot;
  repositoryGap?: RepositoryGap;
  intake?: RepositoryIntake;
  linkedGapIds?: string[];
  linkedSkillIds?: string[];
}): CodexHandoff => {
  const createdAt = nowIso();
  const linkedSkillIds = uniq([...(input.linkedSkillIds ?? []), ...(input.deliveryPackage?.skillIds ?? []), ...(input.workPlan?.skillIds ?? []), ...(input.repositoryGap?.linkedSkillIds ?? [])]);
  const activeSkills = getActiveProjectSkills(project);
  const effectiveSkillIds = linkedSkillIds.length ? linkedSkillIds : activeSkills.map((skill) => skill.id);
  const allowedFiles = buildAllowedFiles(input);
  const validationMatrix = buildValidationMatrix({ deliveryPackage: input.deliveryPackage, workPlan: input.workPlan, snapshot: input.snapshot, skillIds: effectiveSkillIds });
  const rollbackPlan = buildRollbackPlan({ deliveryPackage: input.deliveryPackage, workPlan: input.workPlan, allowedFiles });
  const regressionRisks = buildRisks({
    sourceType: input.sourceType,
    deliveryPackage: input.deliveryPackage,
    snapshot: input.snapshot,
    repositoryGap: input.repositoryGap,
    intake: input.intake,
    hasQaSkill: effectiveSkillIds.some((skillId) => /qa|quality|geospatial-qa/.test(skillId)),
    allowedFiles,
  });
  const expectedFileChanges = uniq([
    ...(input.deliveryPackage?.fileManifest.map((file) => `${file.changeType.toUpperCase()} ${file.path}: ${file.purpose}`) ?? []),
    ...(input.workPlan?.roadmapItems.flatMap((item) => item.filePaths.map((file) => `${item.phase.toUpperCase()} ${file}: ${item.title}`)) ?? []),
    ...(input.repositoryGap?.suggestedFiles.map((file) => `ADDRESS GAP ${file}: ${input.repositoryGap?.suggestedAction}`) ?? []),
  ]).slice(0, 30);
  const implementationPlan = uniq([
    ...(input.deliveryPackage?.executionSteps ?? []),
    ...(input.workPlan?.handoffSequence ?? []),
    input.snapshot ? "Compare requested changes against the repo state snapshot before editing." : "",
    input.repositoryGap ? "Verify imported repository evidence against the real repo before claiming a file exists or is missing." : "",
    "Stay inside the allowed files unless a validation fix requires a small adjacent change.",
    "Report changed files, validation output, warnings, non-changes and rollback notes.",
  ]).filter(Boolean);
  return completeHandoff({
    id: `codex-handoff-${project.id}-${slug(input.sourceType)}-${slug(input.source.id ?? input.title)}`,
    projectId: project.id,
    createdAt,
    updatedAt: createdAt,
    title: input.title,
    sourceType: input.sourceType,
    source: input.source,
    linkedDeliveryPackageId: input.deliveryPackage?.id,
    linkedExpansionBriefId: input.deliveryPackage?.linkedExpansionBriefId,
    linkedWorkPlanId: input.workPlan?.id,
    linkedRepoStateSnapshotId: input.snapshot?.id,
    linkedRepositoryIntakeId: input.intake?.id ?? input.deliveryPackage?.linkedRepositoryIntakeIds?.[0],
    linkedGapIds: uniq([...(input.linkedGapIds ?? []), ...(input.deliveryPackage?.linkedRepositoryGapIds ?? []), ...(input.repositoryGap ? [input.repositoryGap.id] : [])]),
    linkedSkillIds: effectiveSkillIds,
    objective: input.objective,
    contextSummary: input.contextSummary,
    allowedFiles,
    forbiddenFiles: uniq([...defaultForbiddenFiles, ...buildForbiddenChanges(allowedFiles, input.sourceType)]),
    expectedFileChanges,
    implementationPlan,
    validationMatrix,
    rollbackPlan,
    regressionRisks,
    doneCriteria: buildDoneCriteria({ validationMatrix, allowedFiles }),
    reportTemplate: defaultReportTemplate,
    sections: buildSkillSections(effectiveSkillIds),
    archived: false,
    attribution: { createdBy: "chatgpt", approvalState: "pending" },
  });
};

export const generateCodexHandoffFromDeliveryPackage = (project: Project, packageId: string): CodexHandoff | undefined => {
  const deliveryPackage = activeDeliveryPackages(project).find((item) => item.id === packageId);
  if (!deliveryPackage) return undefined;
  return buildHandoff(project, {
    title: `${deliveryPackage.title} Codex handoff`,
    sourceType: "delivery-package",
    source: { type: "delivery-package", id: deliveryPackage.id, title: deliveryPackage.title, summary: deliveryPackage.summary },
    objective: `Execute the delivery package for ${deliveryPackage.targetArea} without scope creep.`,
    contextSummary: `${project.name}: ${deliveryPackage.summary}`,
    deliveryPackage,
  });
};

export const generateCodexHandoffFromRepoGap = (project: Project, gapId: string): CodexHandoff | undefined => {
  const match = activeIntakes(project)
    .flatMap((intake) => intake.gaps.map((gap) => ({ intake, gap })))
    .find((item) => item.gap.id === gapId);
  if (!match) return undefined;
  return buildHandoff(project, {
    title: `${match.gap.title} Codex handoff`,
    sourceType: "repo-gap",
    source: { type: "repo-gap", id: match.gap.id, title: match.gap.title, summary: match.gap.description },
    objective: `${match.gap.suggestedAction} This is derived from imported repository evidence, not live filesystem truth.`,
    contextSummary: `${project.name}: repository gap from intake "${match.intake.title}" with severity ${match.gap.severity}.`,
    repositoryGap: match.gap,
    intake: match.intake,
    linkedGapIds: [match.gap.id],
    linkedSkillIds: match.gap.linkedSkillIds,
  });
};

export const generateCodexHandoffFromWorkPlan = (project: Project, workPlanId: string): CodexHandoff | undefined => {
  const workPlan = activeWorkPlans(project).find((item) => item.id === workPlanId);
  if (!workPlan) return undefined;
  const deliveryPackage = workPlan.recommendedNextPackageId ? activeDeliveryPackages(project).find((item) => item.id === workPlan.recommendedNextPackageId) : undefined;
  return buildHandoff(project, {
    title: `${workPlan.title} Codex handoff`,
    sourceType: "work-plan",
    source: { type: "work-plan", id: workPlan.id, title: workPlan.title, summary: workPlan.summary },
    objective: `Execute the recommended next bounded item from the repo work plan.`,
    contextSummary: `${project.name}: ${workPlan.summary}`,
    workPlan,
    deliveryPackage,
    linkedSkillIds: workPlan.skillIds,
  });
};

export const generateCodexHandoffFromRepoState = (project: Project, snapshotId: string): CodexHandoff | undefined => {
  const snapshot = activeRepoSnapshots(project).find((item) => item.id === snapshotId);
  if (!snapshot) return undefined;
  return buildHandoff(project, {
    title: `${snapshot.title} Codex handoff`,
    sourceType: "repo-state-snapshot",
    source: { type: "repo-state-snapshot", id: snapshot.id, title: snapshot.title, summary: snapshot.summary },
    objective: "Use the ProjectBrain-derived repo state to execute the next safest bounded repo pass.",
    contextSummary: `${project.name}: ${snapshot.summary}`,
    snapshot,
    linkedGapIds: snapshot.gaps.map((gap) => gap.id),
    linkedSkillIds: uniq(snapshot.gaps.flatMap((gap) => gap.relatedSkillIds ?? [])),
  });
};

export const formatCodexHandoffMarkdown = (handoff: CodexHandoff) => [
  handoff.promptText,
  "",
  "---",
  "",
  `Quality score: ${handoff.qualityScore.score}% (${handoff.qualityScore.grade})`,
  "",
  "Warnings:",
  ...(handoff.warnings.length ? handoff.warnings.map((warning) => `- ${warning}`) : ["- none"]),
].join("\n");
