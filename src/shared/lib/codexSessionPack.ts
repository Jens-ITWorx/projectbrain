import type {
  CodexHandoff,
  CodexHandoffQualityScore,
  CodexSessionPack,
  CodexSessionPackFeedbackTemplate,
  CodexSessionPackFileReference,
  CodexSessionPackSection,
  CodexSessionPackValidationPlan,
  HandoffReview,
  Project,
} from "@/shared/lib/model";
import { getBuildLoopStatus } from "@/shared/lib/buildLoop";
import { getActiveProjectSkills, getCodexSkillById, getSkillNames } from "@/shared/lib/codexSkills";
import { simulateFileImpacts } from "@/shared/lib/handoffReview";

const uniq = <T,>(items: T[]) => Array.from(new Set(items.filter(Boolean)));

const slug = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72) || "session-pack";

const nowIso = () => new Date().toISOString();

const riskLevelForPath = (path: string): CodexSessionPackFileReference["riskLevel"] => {
  if (/prisma|migration|docker|compose|\.env|secret|auth|security|lock/i.test(path)) return "high";
  if (/ProjectContext|model\.ts|routes|navigation|repo-builder|handoff|execution|prompt|audit|workspace/i.test(path)) return "medium";
  return "low";
};

const findLinkedReview = (project: Project, handoff: CodexHandoff) =>
  (project.handoffReviews ?? []).find((review) => review.handoffId === handoff.id && !review.archived);

export const buildSessionPackContext = (project: Project, handoff: CodexHandoff) => {
  const review = findLinkedReview(project, handoff);
  const deliveryPackage = handoff.linkedDeliveryPackageId
    ? (project.repoDeliveryPackages ?? []).find((item) => item.id === handoff.linkedDeliveryPackageId)
    : undefined;
  const workPlan = handoff.linkedWorkPlanId
    ? (project.repoWorkPlans ?? []).find((item) => item.id === handoff.linkedWorkPlanId)
    : undefined;
  const repoState = handoff.linkedRepoStateSnapshotId
    ? (project.repoStateSnapshots ?? []).find((item) => item.id === handoff.linkedRepoStateSnapshotId)
    : undefined;
  const repositoryIntakes = (project.repositoryIntakes ?? []).filter((intake) =>
    !intake.status.includes("archived") &&
    (
      intake.id === handoff.linkedRepositoryIntakeId ||
      handoff.linkedGapIds.some((gapId) => intake.gaps.some((gap) => gap.id === gapId)) ||
      deliveryPackage?.linkedRepositoryIntakeIds?.includes(intake.id)
    ),
  );
  const skills = handoff.linkedSkillIds.length
    ? handoff.linkedSkillIds.map(getCodexSkillById).filter(Boolean)
    : getActiveProjectSkills(project);
  const buildLoopStatus = getBuildLoopStatus(project);
  return { review, deliveryPackage, workPlan, repoState, repositoryIntakes, skills, buildLoopStatus };
};

export const buildSessionPackValidationPlan = (_project: Project, handoff: CodexHandoff, review?: HandoffReview): CodexSessionPackValidationPlan => {
  const requiredCommands = uniq([
    ...handoff.validationMatrix.filter((item) => item.required).map((item) => item.command),
    ...(review?.simulatedFileImpacts.flatMap((impact) => impact.validationCommands) ?? []),
  ]);
  const optionalCommands = uniq([
    ...handoff.validationMatrix.filter((item) => !item.required).map((item) => item.command),
    "node scripts/check-visual-polish.mjs if UI changed",
    "node scripts/check-runtime-readiness.mjs if runtime behavior changed",
  ]).filter((command) => !requiredCommands.includes(command));
  return {
    requiredCommands,
    optionalCommands,
    manualChecks: [
      "Confirm changed files stay inside the allowed files list or explain every exception.",
      "Confirm high-risk impacts match the approved impact review.",
      "Confirm no backend, Docker, database, Vite middleware, auth, upload, or AI-call change was made unless explicitly allowed.",
      "Confirm the final report includes changed files, validation output, warnings, unresolved issues, and what was not changed.",
    ],
    blockingFailureRules: [
      "Stop if a required validation command fails and the fix would require files outside scope.",
      "Stop if a forbidden change is required to continue.",
      "Stop if imported repository evidence conflicts with the live repository and the scope needs redesign.",
      "Stop if secrets, env files, migrations, or Docker runtime changes appear outside the pack scope.",
    ],
    expectedEvidence: [
      "Command names and pass/fail/not-run status.",
      "Changed file list with short change summaries.",
      "Warnings and residual risks.",
      "Rollback notes for the files touched.",
      "A clear statement of what was intentionally not changed.",
    ],
  };
};

export const buildSessionPackFeedbackTemplate = (_project: Project, handoff: CodexHandoff): CodexSessionPackFeedbackTemplate => ({
  changedFilesTemplate: [
    "Changed files:",
    ...handoff.allowedFiles.slice(0, 20).map((file) => `- modified|created|deleted ${file} - <what changed and why>`),
    "- extra <path> - <why this was necessary, or omit if none>",
  ].join("\n"),
  validationOutputTemplate: [
    "Validation:",
    ...handoff.validationMatrix.map((item) => `- ${item.command} - passed|failed|not-run - <short output or reason>`),
  ].join("\n"),
  warningsTemplate: [
    "Warnings or residual risks:",
    "- <warning/risk, or 'none'>",
    "- <scope exception, if any>",
  ].join("\n"),
  unresolvedIssuesTemplate: [
    "Unresolved issues:",
    "- <issue and suggested follow-up, or 'none'>",
  ].join("\n"),
  finalReportTemplate: [
    "Summary:",
    "<one paragraph>",
    "",
    "Changed files:",
    "<list>",
    "",
    "Validation:",
    "<commands and results>",
    "",
    "Warnings or residual risks:",
    "<list or none>",
    "",
    "Unresolved issues:",
    "<list or none>",
    "",
    "What was not changed:",
    "<explicit non-changes>",
  ].join("\n"),
});

const buildSkillSections = (handoff: CodexHandoff): CodexSessionPackSection[] =>
  handoff.linkedSkillIds.map(getCodexSkillById).filter(Boolean).map((skill) => ({
    id: `session-skill-${skill.id}`,
    title: `Skill: ${skill.name}`,
    sourceType: "skill",
    body: [
      skill.description,
      "",
      "Prompt instructions:",
      ...skill.promptInstructions.map((item) => `- ${item}`),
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

const buildFileReferences = (handoff: CodexHandoff, review?: HandoffReview): CodexSessionPackFileReference[] => {
  const expected = review?.simulatedFileImpacts ?? [];
  return [
    ...handoff.allowedFiles.map((path): CodexSessionPackFileReference => ({
      path,
      role: "allowed",
      source: "Codex handoff allowed files",
      riskLevel: riskLevelForPath(path),
      notes: "Allowed for this session if needed.",
    })),
    ...expected.map((impact): CodexSessionPackFileReference => ({
      path: impact.path,
      role: "expected-impact",
      source: "Simulated impact review",
      riskLevel: impact.riskLevel,
      notes: impact.expectedChangeSummary,
    })),
    ...handoff.forbiddenFiles.filter((item) => /[/.]/.test(item)).slice(0, 20).map((path): CodexSessionPackFileReference => ({
      path,
      role: "forbidden",
      source: "Handoff forbidden changes",
      riskLevel: "high",
      notes: "Do not edit unless a new handoff explicitly permits it.",
    })),
  ];
};

export const getCodexSessionPackWarnings = (pack: Pick<CodexSessionPack, "linkedHandoffReviewId" | "linkedSkillIds" | "validationPlan" | "feedbackTemplate" | "allowedFiles" | "expectedFileImpacts" | "linkedRepositoryIntakeIds">) => [
  !pack.linkedHandoffReviewId ? "No impact review linked; generate and approve review before execution." : "",
  !pack.linkedSkillIds.length ? "No active Codex Skills linked." : "",
  !pack.validationPlan.requiredCommands.length ? "No required validation commands." : "",
  !pack.feedbackTemplate.finalReportTemplate.trim() ? "Missing feedback final report template." : "",
  !pack.allowedFiles.length ? "No allowed files in session pack." : "",
  pack.allowedFiles.length > 20 ? "Session scope may be broad; consider splitting into smaller packs." : "",
  pack.expectedFileImpacts.some((impact) => impact.riskLevel === "high") ? "High-risk expected file impact present; review before execution." : "",
  pack.linkedRepositoryIntakeIds.length ? "Contains imported repository evidence; verify against live repo before claiming truth." : "",
].filter(Boolean);

export const scoreCodexSessionPackQuality = (pack: Pick<CodexSessionPack, "linkedHandoffReviewId" | "validationPlan" | "feedbackTemplate" | "allowedFiles" | "forbiddenChanges" | "expectedFileImpacts" | "skillInstructions" | "rollbackPlan" | "reportRequirements" | "warnings">): CodexHandoffQualityScore => {
  const checks = [
    { id: "review", label: "Linked impact review", passed: Boolean(pack.linkedHandoffReviewId), weight: 14 },
    { id: "allowed", label: "Allowed files present", passed: pack.allowedFiles.length > 0, weight: 10 },
    { id: "forbidden", label: "Forbidden changes present", passed: pack.forbiddenChanges.length > 0, weight: 8 },
    { id: "impacts", label: "Expected file impacts present", passed: pack.expectedFileImpacts.length > 0, weight: 10 },
    { id: "skills", label: "Skill instructions present", passed: pack.skillInstructions.length > 0, weight: 10 },
    { id: "validation", label: "Required validation present", passed: pack.validationPlan.requiredCommands.length > 0, weight: 14 },
    { id: "manual", label: "Manual checks present", passed: pack.validationPlan.manualChecks.length > 0, weight: 8 },
    { id: "rollback", label: "Rollback plan present", passed: pack.rollbackPlan.length > 0, weight: 8 },
    { id: "feedback", label: "Feedback template present", passed: Boolean(pack.feedbackTemplate.finalReportTemplate.trim()), weight: 10 },
    { id: "report", label: "Report requirements present", passed: pack.reportRequirements.length > 0, weight: 8 },
  ];
  const total = checks.reduce((sum, check) => sum + check.weight, 0);
  const earned = checks.filter((check) => check.passed).reduce((sum, check) => sum + check.weight, 0);
  const warningPenalty = Math.min(18, pack.warnings.length * 3);
  const score = Math.max(0, Math.round((earned / total) * 100) - warningPenalty);
  return {
    score,
    grade: score >= 90 ? "excellent" : score >= 75 ? "good" : score >= 55 ? "needs-work" : "unsafe",
    checks,
  };
};

export const generateCodexSessionPack = (project: Project, handoffId: string): CodexSessionPack | undefined => {
  const handoff = (project.codexHandoffs ?? []).find((item) => item.id === handoffId && !item.archived);
  if (!handoff) return undefined;
  const now = nowIso();
  const context = buildSessionPackContext(project, handoff);
  const review = context.review;
  const expectedFileImpacts = review?.simulatedFileImpacts.length ? review.simulatedFileImpacts : simulateFileImpacts(project, handoff);
  const validationPlan = buildSessionPackValidationPlan(project, handoff, review);
  const feedbackTemplate = buildSessionPackFeedbackTemplate(project, handoff);
  const skillInstructions = buildSkillSections(handoff);
  const sections: CodexSessionPackSection[] = [
    { id: "section-handoff", title: "Codex handoff prompt", sourceType: "handoff", body: handoff.promptText },
    review ? { id: "section-review", title: "Impact review summary", sourceType: "review", body: `${review.decision} review, risk ${review.riskSummary.highestRisk}, validation ${review.validationCoverage.coverageScore}%, rollback ${review.rollbackCoverage.coverageScore}%.` } : undefined,
    context.repoState ? { id: "section-repo-state", title: "Repo state snapshot", sourceType: "repo-state", body: context.repoState.summary } : undefined,
    ...context.repositoryIntakes.map((intake) => ({ id: `section-intake-${intake.id}`, title: `Repository intake: ${intake.title}`, sourceType: "repository-intake" as const, body: `${intake.rawInput.slice(0, 500)}\n\nDetected stack: ${intake.detectedStack.join(", ") || "none"}` })),
  ].filter(Boolean) as CodexSessionPackSection[];
  const base: Omit<CodexSessionPack, "warnings" | "qualityScore"> = {
    id: `session-pack-${handoff.id}`,
    projectId: project.id,
    createdAt: project.codexSessionPacks?.find((pack) => pack.id === `session-pack-${handoff.id}`)?.createdAt ?? now,
    updatedAt: now,
    title: `${handoff.title} session pack`,
    linkedHandoffId: handoff.id,
    linkedHandoffReviewId: review?.id,
    linkedDeliveryPackageId: handoff.linkedDeliveryPackageId,
    linkedWorkPlanId: handoff.linkedWorkPlanId,
    linkedRepoStateSnapshotId: handoff.linkedRepoStateSnapshotId,
    linkedRepositoryIntakeIds: uniq([...(handoff.linkedRepositoryIntakeId ? [handoff.linkedRepositoryIntakeId] : []), ...context.repositoryIntakes.map((intake) => intake.id)]),
    linkedSkillIds: handoff.linkedSkillIds,
    objective: handoff.objective,
    sessionInstructions: [
      "Use this session pack as the controlled input for the Codex build session.",
      "This Codex session input is generated from context pack, handoff, review, skill and build-loop evidence already present in ProjectBrain.",
      "Stay inside allowed files unless the final report explicitly justifies a small adjacent validation fix.",
      "Run required validation or mark it not-run with a concrete reason.",
      "Return the final report using the feedback template so ProjectBrain can compare expected files and validation evidence.",
    ].join("\n"),
    contextSummary: [
      handoff.contextSummary,
      `Build Loop phase: ${context.buildLoopStatus.phaseLabel}.`,
      `Next action: ${context.buildLoopStatus.recommendedAction.label}.`,
      context.deliveryPackage ? `Delivery package: ${context.deliveryPackage.title}.` : "",
      context.workPlan ? `Work plan: ${context.workPlan.title}.` : "",
      context.repoState ? `Repo state: ${context.repoState.title}.` : "",
      context.repositoryIntakes.length ? "Imported evidence boundary: repository intake is not live filesystem truth." : "",
    ].filter(Boolean).join(" "),
    allowedFiles: handoff.allowedFiles,
    forbiddenChanges: handoff.forbiddenFiles,
    expectedFileImpacts,
    fileReferences: buildFileReferences(handoff, review),
    skillInstructions,
    sections,
    validationPlan,
    rollbackPlan: handoff.rollbackPlan,
    feedbackTemplate,
    reportRequirements: [
      "Summary",
      "Changed files",
      "Validation",
      "Warnings or residual risks",
      "Unresolved issues",
      "What was not changed",
      "Rollback notes if risk changed",
    ],
    archived: false,
  };
  const warnings = getCodexSessionPackWarnings(base);
  return { ...base, warnings, qualityScore: scoreCodexSessionPackQuality({ ...base, warnings }) };
};

export const formatCodexSessionPackMarkdown = (pack: CodexSessionPack) => [
  `# ${pack.title}`,
  "",
  `Quality: ${pack.qualityScore.score}% (${pack.qualityScore.grade})`,
  `Handoff: ${pack.linkedHandoffId}`,
  `Impact review: ${pack.linkedHandoffReviewId ?? "none"}`,
  "",
  "## Objective",
  pack.objective,
  "",
  "## Session Instructions",
  pack.sessionInstructions,
  "",
  "This export was generated from context pack, handoff, review, skill and build-loop evidence already present in ProjectBrain.",
  "",
  "## Context Summary",
  pack.contextSummary,
  "",
  "## Imported Evidence Boundary",
  pack.linkedRepositoryIntakeIds.length
    ? "This pack includes imported repository evidence. Verify against the live repository before treating file presence or absence as truth."
    : "No imported repository intake evidence is linked.",
  "",
  "## Allowed Files",
  ...(pack.allowedFiles.length ? pack.allowedFiles.map((file) => `- ${file}`) : ["- none"]),
  "",
  "## Forbidden Changes",
  ...pack.forbiddenChanges.map((item) => `- ${item}`),
  "",
  "## Expected File Impacts",
  ...(pack.expectedFileImpacts.length ? pack.expectedFileImpacts.map((impact) => `- ${impact.riskLevel.toUpperCase()} ${impact.action.toUpperCase()} ${impact.path}: ${impact.expectedChangeSummary}`) : ["- none"]),
  "",
  "## Skill Instructions",
  ...(pack.skillInstructions.length ? pack.skillInstructions.flatMap((section) => [`### ${section.title}`, section.body, ""]) : ["No skill instructions linked."]),
  "",
  "## Validation Plan",
  "### Required commands",
  ...(pack.validationPlan.requiredCommands.length ? pack.validationPlan.requiredCommands.map((command) => `- ${command}`) : ["- none"]),
  "",
  "### Optional commands",
  ...(pack.validationPlan.optionalCommands.length ? pack.validationPlan.optionalCommands.map((command) => `- ${command}`) : ["- none"]),
  "",
  "### Manual checks",
  ...pack.validationPlan.manualChecks.map((check) => `- [ ] ${check}`),
  "",
  "### Blocking failure rules",
  ...pack.validationPlan.blockingFailureRules.map((rule) => `- ${rule}`),
  "",
  "### Expected evidence",
  ...pack.validationPlan.expectedEvidence.map((item) => `- ${item}`),
  "",
  "## Rollback Plan",
  ...(pack.rollbackPlan.length ? pack.rollbackPlan.map((step) => `- ${step}`) : ["- none"]),
  "",
  "## Required Codex Report Format",
  ...pack.reportRequirements.map((item) => `- ${item}`),
  "",
  "## Feedback Template",
  "```text",
  pack.feedbackTemplate.finalReportTemplate,
  "```",
  "",
  "## Warnings",
  ...(pack.warnings.length ? pack.warnings.map((warning) => `- ${warning}`) : ["- none"]),
].join("\n");

export const formatCodexSessionPackJson = (pack: CodexSessionPack) =>
  JSON.stringify({
    ...pack,
    exportFormat: "json",
    skillNames: getSkillNames(pack.linkedSkillIds),
  }, null, 2);
