import type {
  CodexExecutionChangedFile,
  CodexExecutionFeedback,
  CodexExecutionFollowUp,
  CodexExecutionOutcome,
  CodexExecutionValidationResult,
  CodexHandoff,
  HandoffReview,
  Project,
  RepositoryGap,
} from "@/shared/lib/model";

const uniq = <T,>(items: T[]) => Array.from(new Set(items.filter(Boolean)));

const slug = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || "execution-feedback";

const filePattern = /((?:backend|src|docs|scripts|public|prisma|\.github|docker|tests?|e2e|config|shared|features|app|components|lib|utils)[\w./-]+\.[\w-]+|(?:package|pnpm-lock|yarn\.lock|Dockerfile|docker-compose(?:\.[\w-]+)?\.yml|UPDATE_MANIFEST\.md|README\.md))/gi;

const commandPatterns = [
  /pnpm\s+(?:exec\s+)?tsc[^\n\r]*/i,
  /pnpm\s+run\s+(?:lint|build|test|typecheck|audit:[\w-]+|audit:all)[^\n\r]*/i,
  /node\s+scripts\/[\w.-]+\.mjs[^\n\r]*/i,
  /docker\s+compose[^\n\r]*/i,
];

const highRiskPatterns = [/prisma|migration|schema\.prisma/i, /docker|compose|Dockerfile/i, /\.env|secret|token|auth|security/i, /lock$/i, /pnpm-lock|package\.json/i];
const mediumRiskPatterns = [/ProjectContext|model\.ts|routes|navigation|repo-builder|handoff|execution|prompt|audit|workspace/i];

const inferAction = (line: string): CodexExecutionChangedFile["action"] => {
  if (/deleted|removed|delete/i.test(line)) return "deleted";
  if (/moved|renamed/i.test(line)) return "moved";
  if (/created|added|new file/i.test(line)) return "created";
  if (/modified|updated|changed|edited/i.test(line)) return "modified";
  return "unknown";
};

const riskForPath = (path: string, action: CodexExecutionChangedFile["action"]): CodexExecutionChangedFile["riskLevel"] => {
  if (action === "deleted" || action === "moved" || highRiskPatterns.some((pattern) => pattern.test(path))) return "high";
  if (mediumRiskPatterns.some((pattern) => pattern.test(path))) return "medium";
  return "low";
};

const statusFromNearbyText = (text: string): CodexExecutionValidationResult["status"] => {
  if (/pass|passed|green|success|ok|groen/i.test(text) && !/fail|failed|error/i.test(text)) return "passed";
  if (/fail|failed|error|red|niet groen|broken/i.test(text)) return "failed";
  if (/not run|not-run|niet uitgevoerd|skipped|unavailable/i.test(text)) return "not-run";
  return "unknown";
};

export const extractChangedFilesFromReport = (rawReport: string, handoff?: CodexHandoff): CodexExecutionChangedFile[] => {
  const lines = rawReport.split(/\r?\n/);
  const expected = new Set([...(handoff?.allowedFiles ?? []), ...(handoff?.expectedFileChanges ?? []).flatMap((item) => Array.from(item.matchAll(filePattern)).map((match) => match[1]))]);
  const files = new Map<string, CodexExecutionChangedFile>();
  for (const line of lines) {
    for (const match of line.matchAll(filePattern)) {
      const path = match[1].replace(/^[`'"]|[`'"]$/g, "");
      const action = inferAction(line);
      const matchesExpectedImpact = expected.size === 0 || expected.has(path);
      files.set(path, {
        path,
        action,
        summary: line.trim().replace(/^[-*]\s*/, "").slice(0, 220) || "Claimed changed file from pasted Codex report.",
        claimedByReport: true,
        matchesExpectedImpact,
        linkedSkillIds: handoff?.linkedSkillIds ?? [],
        riskLevel: riskForPath(path, action),
      });
    }
  }
  return Array.from(files.values()).slice(0, 80);
};

export const extractValidationResultsFromReport = (rawReport: string, handoff?: CodexHandoff): CodexExecutionValidationResult[] => {
  const results = new Map<string, CodexExecutionValidationResult>();
  const lines = rawReport.split(/\r?\n/);
  for (const line of lines) {
    for (const pattern of commandPatterns) {
      const match = line.match(pattern);
      if (!match) continue;
      const command = match[0].trim();
      results.set(command, {
        command,
        status: statusFromNearbyText(line),
        outputSnippet: line.trim().slice(0, 260),
        linkedSkillIds: handoff?.linkedSkillIds ?? [],
        isRequired: handoff?.validationMatrix.some((item) => item.command === command || command.includes(item.command) || item.command.includes(command)) ?? false,
      });
    }
  }
  for (const item of handoff?.validationMatrix ?? []) {
    if (!Array.from(results.keys()).some((command) => command.includes(item.command) || item.command.includes(command))) {
      results.set(item.command, {
        command: item.command,
        status: /not run|not-run|not executed|niet uitgevoerd/i.test(rawReport) ? "not-run" : "unknown",
        outputSnippet: "Required handoff validation was not clearly reported.",
        linkedSkillIds: handoff.linkedSkillIds,
        isRequired: item.required,
      });
    }
  }
  return Array.from(results.values()).slice(0, 30);
};

const extractLines = (rawReport: string, pattern: RegExp) =>
  rawReport
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^[-*]\s*/, ""))
    .filter((line) => pattern.test(line))
    .slice(0, 18);

const extractSectionLines = (rawReport: string, headingPattern: RegExp) => {
  // Supports importable template headings: Changed files, Validation output, Warnings, Unresolved issues, What was not changed, Final status.
  const lines = rawReport.split(/\r?\n/);
  const collected: string[] = [];
  let inSection = false;
  for (const line of lines) {
    const trimmed = line.trim();
    const normalizedHeading = trimmed.replace(/^#+\s*/, "").replace(/:$/, "");
    if (/^(summary|changed files|validation|validation output|warnings?|warnings or residual risks|unresolved issues|what was not changed|final status|final report)$/i.test(normalizedHeading)) {
      inSection = headingPattern.test(normalizedHeading);
      continue;
    }
    if (inSection && trimmed) {
      collected.push(trimmed.replace(/^[-*]\s*/, ""));
    }
  }
  return collected.slice(0, 18);
};

export const deriveExecutionOutcome = (feedback: Pick<CodexExecutionFeedback, "rawReport" | "validationResults" | "unresolvedIssues">): CodexExecutionOutcome => {
  const text = feedback.rawReport;
  const finalStatus = extractSectionLines(text, /^final status$/i).join(" ");
  if (/failed/i.test(finalStatus)) return "failed";
  if (/partial/i.test(finalStatus)) return "partial";
  if (/success/i.test(finalStatus)) return "success";
  if (/failed|could not|blocked|error/i.test(text) || feedback.validationResults.some((item) => item.status === "failed")) return "failed";
  if (/partial|warnings|remaining|unresolved|needs follow/i.test(text) || feedback.unresolvedIssues.length) return "partial";
  if (/success|completed|done|passed|groen|green/i.test(text) && feedback.validationResults.every((item) => item.status !== "failed")) return "success";
  return "unknown";
};

export const deriveResolvedGaps = (project: Project, feedback: Pick<CodexExecutionFeedback, "changedFiles" | "rawReport">): string[] => {
  const paths = feedback.changedFiles.map((file) => file.path.toLowerCase());
  return uniq((project.repositoryIntakes ?? [])
    .flatMap((intake) => intake.gaps)
    .filter((gap) =>
      gap.suggestedFiles.some((file) => paths.includes(file.toLowerCase())) ||
      feedback.rawReport.toLowerCase().includes(gap.title.toLowerCase().slice(0, 40)),
    )
    .map((gap) => gap.id));
};

export const deriveNewGapCandidates = (project: Project, feedback: Pick<CodexExecutionFeedback, "validationResults" | "unresolvedIssues" | "warnings">): RepositoryGap[] => {
  const failed = feedback.validationResults.filter((item) => item.status === "failed" || item.status === "not-run");
  const issueLines = [...feedback.unresolvedIssues, ...feedback.warnings, ...failed.map((item) => `${item.command}: ${item.outputSnippet}`)].slice(0, 8);
  return issueLines.map((line, index) => ({
    id: `feedback-gap-${slug(line)}-${index + 1}`,
    severity: /failed|error|blocking|critical/i.test(line) ? "blocking" : "important",
    area: /test|lint|build|tsc|validation/i.test(line) ? "testing" : /docker|runtime/i.test(line) ? "runtime" : "handoff",
    title: line.slice(0, 90),
    description: `Candidate gap derived from user-provided Codex execution feedback for ${project.name}.`,
    suggestedFiles: [],
    linkedSkillIds: [],
    suggestedAction: "Review the execution feedback, decide whether this candidate should become a real repo gap, then create a follow-up handoff if needed.",
    canCreateExpansionBrief: true,
    canCreateDeliveryPackage: true,
  }));
};

export const deriveExecutionFollowUps = (_project: Project, feedback: Pick<CodexExecutionFeedback, "validationResults" | "warnings" | "unresolvedIssues" | "changedFiles">): CodexExecutionFollowUp[] => {
  const failedValidation = feedback.validationResults.filter((item) => item.status === "failed" || item.status === "not-run");
  const unexpectedFiles = feedback.changedFiles.filter((file) => !file.matchesExpectedImpact);
  return [
    ...failedValidation.map((item) => ({
      id: `follow-up-validation-${slug(item.command)}`,
      title: `Resolve validation: ${item.command}`,
      reason: item.outputSnippet || "Required validation did not pass or was not clearly run.",
      suggestedAction: "Create a bounded follow-up handoff focused on validation recovery.",
      linkedSkillIds: item.linkedSkillIds,
      canCreateGap: true,
      canCreateHandoff: true,
    })),
    ...unexpectedFiles.map((file) => ({
      id: `follow-up-file-${slug(file.path)}`,
      title: `Review unexpected file: ${file.path}`,
      reason: "Changed file was not in the expected handoff impact boundary.",
      suggestedAction: "Confirm whether this is acceptable execution evidence or a new repo gap.",
      linkedSkillIds: file.linkedSkillIds,
      canCreateGap: true,
      canCreateHandoff: file.riskLevel !== "low",
    })),
    ...feedback.unresolvedIssues.slice(0, 6).map((issue, index) => ({
      id: `follow-up-issue-${index + 1}-${slug(issue)}`,
      title: issue.slice(0, 90),
      reason: "Unresolved issue was reported by the Codex execution summary.",
      suggestedAction: "Triage this issue and convert it into a gap or delivery package if it remains valid.",
      linkedSkillIds: [],
      canCreateGap: true,
      canCreateHandoff: true,
    })),
  ].slice(0, 16);
};

export const scoreFeedbackCompleteness = (feedback: Pick<CodexExecutionFeedback, "rawReport" | "changedFiles" | "validationResults" | "summary" | "warnings" | "unresolvedIssues">): number => {
  const checks = [
    feedback.rawReport.trim().length > 80,
    feedback.summary.trim().length > 20,
    feedback.changedFiles.length > 0,
    feedback.validationResults.length > 0,
    feedback.validationResults.some((item) => item.status === "passed" || item.status === "failed"),
    /not changed|what was not changed|niet aangepast/i.test(feedback.rawReport),
    feedback.warnings.length > 0 || /warnings|geen waarschuwingen|no warnings/i.test(feedback.rawReport),
    feedback.unresolvedIssues.length > 0 || /remaining|unresolved|none|geen/i.test(feedback.rawReport),
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
};

export const compareFeedbackToHandoff = (_project: Project, feedback: CodexExecutionFeedback, handoff?: CodexHandoff, review?: HandoffReview) => {
  const changedPaths = new Set(feedback.changedFiles.map((file) => file.path));
  const expectedPaths = new Set([...(handoff?.allowedFiles ?? []), ...(review?.simulatedFileImpacts.map((impact) => impact.path) ?? [])]);
  const unexpectedChanges = feedback.changedFiles.filter((file) => expectedPaths.size > 0 && !expectedPaths.has(file.path));
  const missingExpectedChanges = Array.from(expectedPaths).filter((path) => !changedPaths.has(path));
  const reportedCommands = feedback.validationResults.map((item) => item.command.toLowerCase());
  const missingValidation = (handoff?.validationMatrix ?? [])
    .filter((item) => item.required && !reportedCommands.some((command) => command.includes(item.command.toLowerCase()) || item.command.toLowerCase().includes(command)))
    .map((item) => item.command);
  const highRiskWithoutReview = feedback.changedFiles.filter((file) => file.riskLevel === "high" && (!review || review.decision !== "approved"));
  return {
    matchesExpectedImpact: unexpectedChanges.length === 0,
    unexpectedChanges,
    missingExpectedChanges,
    missingValidation,
    highRiskWithoutReview,
    unresolvedSafeguards: [
      ...unexpectedChanges.map((file) => `Unexpected changed file: ${file.path}`),
      ...missingValidation.map((command) => `Required validation not reported: ${command}`),
      ...highRiskWithoutReview.map((file) => `High-risk file changed without approved review: ${file.path}`),
    ],
  };
};

export const parseCodexExecutionReport = (rawReport: string, project?: Project, handoff?: CodexHandoff): Partial<CodexExecutionFeedback> => {
  const changedFiles = extractChangedFilesFromReport(rawReport, handoff);
  const validationResults = extractValidationResultsFromReport(rawReport, handoff);
  const warningSection = extractSectionLines(rawReport, /^(warnings?|warnings or residual risks)$/i);
  const unresolvedSection = extractSectionLines(rawReport, /^unresolved issues$/i);
  const notChangedSection = extractSectionLines(rawReport, /^what was not changed$/i);
  const warnings = uniq([
    ...warningSection,
    ...notChangedSection.map((line) => `Not changed: ${line}`),
    ...extractLines(rawReport, /warning|warn|risk|remaining|not changed|niet aangepast/i),
  ]).slice(0, 18);
  const unresolvedIssues = uniq([
    ...unresolvedSection,
    ...extractLines(rawReport, /unresolved|remaining|failed|could not|blocked|error|not run|niet uitgevoerd/i),
  ]).slice(0, 18);
  const summary = rawReport
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 30 && !filePattern.test(line)) ?? "Codex execution feedback parsed from pasted report.";
  const base = {
    rawReport,
    summary,
    changedFiles,
    validationResults,
    warnings,
    unresolvedIssues,
    resolvedGapIds: project ? deriveResolvedGaps(project, { changedFiles, rawReport }) : [],
    newGapCandidates: project ? deriveNewGapCandidates(project, { validationResults, warnings, unresolvedIssues }) : [],
  };
  const outcome = deriveExecutionOutcome(base);
  const followUps = project ? deriveExecutionFollowUps(project, base) : [];
  const completenessScore = scoreFeedbackCompleteness(base);
  return { ...base, outcome, followUps, completenessScore };
};

export const buildCodexExecutionFeedback = (project: Project, input: {
  title?: string;
  rawReport: string;
  linkedHandoffId?: string;
  linkedHandoffReviewId?: string;
  linkedDeliveryPackageId?: string;
  linkedWorkPlanId?: string;
  linkedRepoStateSnapshotId?: string;
  notes?: string;
}): CodexExecutionFeedback => {
  const now = new Date().toISOString();
  const handoff = (project.codexHandoffs ?? []).find((item) => item.id === input.linkedHandoffId);
  const parsed = parseCodexExecutionReport(input.rawReport, project, handoff);
  const id = `execution-feedback-${project.id}-${slug(input.title || handoff?.title || "codex-report")}-${Date.now()}`;
  return {
    id,
    projectId: project.id,
    createdAt: now,
    updatedAt: now,
    title: input.title?.trim() || `${handoff?.title ?? project.name} execution feedback`,
    linkedHandoffId: input.linkedHandoffId,
    linkedHandoffReviewId: input.linkedHandoffReviewId,
    linkedDeliveryPackageId: input.linkedDeliveryPackageId ?? handoff?.linkedDeliveryPackageId,
    linkedWorkPlanId: input.linkedWorkPlanId ?? handoff?.linkedWorkPlanId,
    linkedRepoStateSnapshotId: input.linkedRepoStateSnapshotId ?? handoff?.linkedRepoStateSnapshotId,
    rawReport: input.rawReport,
    summary: parsed.summary ?? "Codex execution feedback parsed from pasted report.",
    outcome: parsed.outcome ?? "unknown",
    changedFiles: parsed.changedFiles ?? [],
    validationResults: parsed.validationResults ?? [],
    warnings: parsed.warnings ?? [],
    unresolvedIssues: parsed.unresolvedIssues ?? [],
    resolvedGapIds: parsed.resolvedGapIds ?? [],
    newGapCandidates: parsed.newGapCandidates ?? [],
    followUps: parsed.followUps ?? [],
    evidenceStatus: "draft",
    notes: input.notes ?? "",
    completenessScore: parsed.completenessScore ?? 0,
    archived: false,
  };
};

export const formatExecutionFeedbackMarkdown = (feedback: CodexExecutionFeedback) => [
  `# ${feedback.title}`,
  "",
  "This is user-provided Codex execution evidence. It is not live git truth until independently verified.",
  "",
  `Outcome: ${feedback.outcome}`,
  `Evidence status: ${feedback.evidenceStatus}`,
  `Completeness: ${feedback.completenessScore}%`,
  "",
  "## Summary",
  feedback.summary,
  "",
  "## Claimed changed files",
  ...(feedback.changedFiles.length ? feedback.changedFiles.map((file) => `- ${file.action.toUpperCase()} ${file.path} (${file.riskLevel}, expected=${file.matchesExpectedImpact ? "yes" : "no"}): ${file.summary}`) : ["- none reported"]),
  "",
  "## Validation output",
  ...(feedback.validationResults.length ? feedback.validationResults.map((item) => `- ${item.status.toUpperCase()} ${item.command}: ${item.outputSnippet}`) : ["- none reported"]),
  "",
  "## Warnings",
  ...(feedback.warnings.length ? feedback.warnings.map((warning) => `- ${warning}`) : ["- none reported"]),
  "",
  "## Unresolved issues",
  ...(feedback.unresolvedIssues.length ? feedback.unresolvedIssues.map((issue) => `- ${issue}`) : ["- none reported"]),
  "",
  "## Follow-ups",
  ...(feedback.followUps.length ? feedback.followUps.map((item) => `- ${item.title}: ${item.suggestedAction}`) : ["- none"]),
  "",
  "## Notes",
  feedback.notes || "No reviewer notes.",
].join("\n");
