import type {
  CodexHandoff,
  HandoffFileImpact,
  HandoffImpactRisk,
  HandoffReview,
  HandoffReviewDecision,
  HandoffValidationCoverage,
  Project,
} from "@/shared/lib/model";
import { getActiveProjectSkills } from "@/shared/lib/codexSkills";

const uniq = <T,>(items: T[]) => Array.from(new Set(items.filter(Boolean)));

const riskPatterns = {
  high: [
    /prisma\/schema\.prisma/i,
    /prisma\/migrations/i,
    /\.sql$/i,
    /dockerfile/i,
    /docker-compose/i,
    /\.env/i,
    /auth|security|permission|token|secret/i,
    /package-lock|pnpm-lock|yarn\.lock/i,
    /^dist\//i,
    /^node_modules\//i,
  ],
  medium: [
    /src\/shared\/lib\/model/i,
    /src\/shared\/contexts/i,
    /src\/app\/routes/i,
    /src\/shared\/lib\/navigation/i,
    /repo-builder/i,
    /prompts/i,
    /parser|analyzer|intake|handoff/i,
    /ProjectContext/i,
  ],
};

const docsOnly = (path: string) => /\.(md|mdx|txt)$/i.test(path) || /^docs\//i.test(path);

export const classifyHandoffFileAction = (path: string, handoff: CodexHandoff): HandoffFileImpact["action"] => {
  const expected = handoff.expectedFileChanges.find((change) => change.includes(path)) ?? "";
  if (/delete/i.test(expected)) return "delete";
  if (/move/i.test(expected)) return "move";
  if (/document|docs/i.test(expected) || docsOnly(path)) return "document";
  if (/validate|test|audit/i.test(expected)) return "validate";
  if (/create/i.test(expected)) return "create";
  if (/modify|update|change/i.test(expected)) return "modify";
  return expected ? "modify" : "unknown";
};

export const scoreFileImpactRisk = (fileImpact: Pick<HandoffFileImpact, "path" | "action" | "riskReasons" | "validationCommands" | "rollbackNotes">): HandoffFileImpact["riskLevel"] => {
  if (riskPatterns.high.some((pattern) => pattern.test(fileImpact.path))) return "high";
  if (fileImpact.action === "delete" || fileImpact.action === "move") return "high";
  if (!fileImpact.validationCommands.length || !fileImpact.rollbackNotes.length) return "high";
  if (riskPatterns.medium.some((pattern) => pattern.test(fileImpact.path))) return "medium";
  if (fileImpact.action === "unknown") return "medium";
  return "low";
};

const riskReasonsForPath = (path: string, handoff: CodexHandoff) =>
  [
    riskPatterns.high.some((pattern) => pattern.test(path)) ? "Touches high-risk infrastructure, persistence, security, env, lockfile or generated path." : "",
    riskPatterns.medium.some((pattern) => pattern.test(path)) ? "Touches shared model/context/routing/repo-builder/prompt/analyzer logic." : "",
    !handoff.allowedFiles.includes(path) ? "File is outside the handoff allowed files." : "",
    handoff.warnings.length ? `Handoff has warnings: ${handoff.warnings.slice(0, 2).join("; ")}` : "",
    docsOnly(path) ? "Docs-only or isolated documentation path." : "",
  ].filter(Boolean);

export const simulateFileImpacts = (project: Project, handoff: CodexHandoff): HandoffFileImpact[] => {
  const packageFiles = (project.repoDeliveryPackages ?? [])
    .filter((deliveryPackage) => deliveryPackage.id === handoff.linkedDeliveryPackageId)
    .flatMap((deliveryPackage) => deliveryPackage.fileManifest);
  const allowed = handoff.allowedFiles.length ? handoff.allowedFiles : handoff.expectedFileChanges.map((change) => change.split(":")[0]?.replace(/^[A-Z\s]+/, "").trim()).filter(Boolean);
  return uniq(allowed).map((path) => {
    const packageFile = packageFiles.find((file) => file.path === path);
    const validationCommands = handoff.validationMatrix
      .filter((item) => item.required)
      .map((item) => item.command)
      .filter((command) => docsOnly(path) ? /lint|typecheck|build|audit|docs/i.test(command) : true)
      .slice(0, 8);
    const rollbackNotes = handoff.rollbackPlan.filter((step) => /revert|rollback|list|affected|allowed/i.test(step)).slice(0, 5);
    const base: Omit<HandoffFileImpact, "riskLevel"> = {
      path,
      action: packageFile?.changeType === "verify"
        ? "validate"
        : packageFile?.changeType === "split"
          ? "modify"
          : packageFile?.changeType ?? classifyHandoffFileAction(path, handoff),
      confidence: packageFile ? 86 : handoff.allowedFiles.includes(path) ? 74 : 52,
      source: {
        type: packageFile ? "delivery-package" : "handoff",
        id: packageFile?.id ?? handoff.id,
        label: packageFile ? "Delivery package file manifest" : "Codex handoff allowed files",
      },
      linkedSkillIds: handoff.linkedSkillIds,
      riskReasons: riskReasonsForPath(path, handoff),
      expectedChangeSummary: packageFile?.purpose ?? handoff.expectedFileChanges.find((change) => change.includes(path)) ?? "Expected change inferred from handoff scope.",
      validationCommands,
      rollbackNotes,
    };
    return { ...base, riskLevel: scoreFileImpactRisk(base) };
  });
};

export const buildValidationCoverage = (handoff: CodexHandoff): HandoffValidationCoverage => {
  const commands = handoff.validationMatrix.map((item) => item.command.toLowerCase());
  const hasTypecheck = commands.some((command) => /tsc|typecheck/.test(command));
  const hasLint = commands.some((command) => /lint/.test(command));
  const hasBuild = commands.some((command) => /build/.test(command));
  const hasTests = commands.some((command) => /test|vitest|playwright/.test(command));
  const hasDockerCheck = commands.some((command) => /docker/.test(command));
  const hasDatabaseCheck = commands.some((command) => /database|prisma|migrate|db:/.test(command));
  const hasRuntimeCheck = commands.some((command) => /runtime|smoke|doctor/.test(command));
  const hasManualReview = handoff.doneCriteria.some((criterion) => /review|report|changed files/i.test(criterion));
  const expected = [
    ["typecheck", hasTypecheck],
    ["lint", hasLint],
    ["build", hasBuild],
    ["tests", hasTests],
    ["docker check", hasDockerCheck],
    ["database check", hasDatabaseCheck],
    ["runtime check", hasRuntimeCheck],
    ["manual review", hasManualReview],
  ] as const;
  const missingCommands = expected.filter(([, present]) => !present).map(([label]) => label);
  return {
    hasTypecheck,
    hasLint,
    hasBuild,
    hasTests,
    hasDockerCheck,
    hasDatabaseCheck,
    hasRuntimeCheck,
    hasManualReview,
    missingCommands,
    coverageScore: Math.round(((expected.length - missingCommands.length) / expected.length) * 100),
  };
};

export const buildRollbackCoverage = (handoff: CodexHandoff) => {
  const hasRollbackPlan = handoff.rollbackPlan.length > 0;
  const missingRollbackNotes = [
    !hasRollbackPlan ? "Missing rollback plan." : "",
    !handoff.rollbackPlan.some((step) => /revert/i.test(step)) ? "Rollback plan should mention revert strategy." : "",
    !handoff.rollbackPlan.some((step) => /file|allowed|affected/i.test(step)) ? "Rollback plan should mention affected files." : "",
  ].filter(Boolean);
  return {
    hasRollbackPlan,
    rollbackStepCount: handoff.rollbackPlan.length,
    missingRollbackNotes,
    coverageScore: Math.max(0, 100 - missingRollbackNotes.length * 30),
  };
};

const buildRiskSummary = (impacts: HandoffFileImpact[], handoff: CodexHandoff): HandoffReview["riskSummary"] => {
  const high = impacts.filter((impact) => impact.riskLevel === "high");
  const medium = impacts.filter((impact) => impact.riskLevel === "medium");
  const low = impacts.filter((impact) => impact.riskLevel === "low");
  const risks: HandoffImpactRisk[] = [
    ...high.map((impact) => ({
      id: `risk-${impact.path.replace(/\W+/g, "-")}`,
      level: "high" as const,
      title: `High-risk impact: ${impact.path}`,
      description: impact.riskReasons.join(" ") || "High-risk path or action.",
      affectedFiles: [impact.path],
      mitigation: "Verify scope, validation and rollback before execution.",
    })),
    ...(handoff.warnings.length ? [{
      id: "risk-handoff-warnings",
      level: "medium" as const,
      title: "Handoff warnings present",
      description: handoff.warnings.join(" "),
      affectedFiles: handoff.allowedFiles,
      mitigation: "Resolve or explicitly accept warnings before executing.",
    }] : []),
  ].slice(0, 12);
  return {
    highestRisk: high.length ? "high" : medium.length ? "medium" : "low",
    highRiskCount: high.length,
    mediumRiskCount: medium.length,
    lowRiskCount: low.length,
    risks,
  };
};

export const getMissingSafeguards = (review: Pick<HandoffReview, "validationCoverage" | "rollbackCoverage" | "riskSummary" | "simulatedFileImpacts">) =>
  [
    review.validationCoverage.coverageScore < 60 ? `Validation coverage is low (${review.validationCoverage.coverageScore}%).` : "",
    review.validationCoverage.missingCommands.length ? `Missing validation: ${review.validationCoverage.missingCommands.join(", ")}.` : "",
    review.rollbackCoverage.coverageScore < 70 ? "Rollback coverage needs strengthening." : "",
    review.riskSummary.highRiskCount > 0 ? `${review.riskSummary.highRiskCount} high-risk file ${review.riskSummary.highRiskCount === 1 ? "impact" : "impacts"} need review.` : "",
    review.simulatedFileImpacts.some((impact) => impact.action === "unknown") ? "Some file actions are unknown." : "",
  ].filter(Boolean);

export const recommendHandoffReviewDecision = (review: Pick<HandoffReview, "riskSummary" | "validationCoverage" | "rollbackCoverage" | "missingSafeguards">): HandoffReviewDecision => {
  if (review.missingSafeguards.some((item) => /high-risk|Rollback|Validation coverage is low/i.test(item))) return "needs-changes";
  if (review.riskSummary.highRiskCount > 2) return "needs-changes";
  if (review.validationCoverage.coverageScore < 50 || review.rollbackCoverage.coverageScore < 50) return "needs-changes";
  if (review.riskSummary.highestRisk === "low" && review.validationCoverage.coverageScore >= 70 && review.rollbackCoverage.coverageScore >= 70) return "approved";
  return "pending";
};

export const generateHandoffReview = (project: Project, handoffId: string): HandoffReview | undefined => {
  const handoff = (project.codexHandoffs ?? []).find((item) => item.id === handoffId && !item.archived);
  if (!handoff) return undefined;
  const now = new Date().toISOString();
  const impacts = simulateFileImpacts(project, handoff);
  const validationCoverage = buildValidationCoverage(handoff);
  const rollbackCoverage = buildRollbackCoverage(handoff);
  const riskSummary = buildRiskSummary(impacts, handoff);
  const baseReview = {
    validationCoverage,
    rollbackCoverage,
    riskSummary,
    simulatedFileImpacts: impacts,
  };
  const missingSafeguards = getMissingSafeguards(baseReview);
  const recommendedReviewDecision = recommendHandoffReviewDecision({ ...baseReview, missingSafeguards });
  const activeSkills = getActiveProjectSkills(project);
  return {
    id: `handoff-review-${handoff.id}`,
    projectId: project.id,
    createdAt: project.handoffReviews?.find((review) => review.handoffId === handoff.id)?.createdAt ?? now,
    updatedAt: now,
    handoffId: handoff.id,
    title: `${handoff.title} impact review`,
    sourceSummary: [
      "This is a ProjectBrain-derived impact simulation, not a live git diff.",
      `Source: ${handoff.sourceType} - ${handoff.source.title}.`,
      `${impacts.length} simulated file impacts, ${activeSkills.length} active skills, ${handoff.warnings.length} handoff warnings.`,
    ].join(" "),
    simulatedFileImpacts: impacts,
    validationCoverage,
    rollbackCoverage,
    riskSummary,
    missingSafeguards,
    recommendedReviewDecision,
    reviewerNotes: "",
    decision: "pending",
    archived: false,
  };
};

export const formatHandoffReviewMarkdown = (review: HandoffReview) => [
  `# ${review.title}`,
  "",
  review.sourceSummary,
  "",
  `Decision: ${review.decision}`,
  `Recommended decision: ${review.recommendedReviewDecision}`,
  `Highest risk: ${review.riskSummary.highestRisk}`,
  `Validation coverage: ${review.validationCoverage.coverageScore}%`,
  `Rollback coverage: ${review.rollbackCoverage.coverageScore}%`,
  "",
  "## Simulated file impacts",
  ...(review.simulatedFileImpacts.length ? review.simulatedFileImpacts.map((impact) => `- ${impact.riskLevel.toUpperCase()} ${impact.action.toUpperCase()} ${impact.path}: ${impact.expectedChangeSummary}`) : ["- none"]),
  "",
  "## Missing safeguards",
  ...(review.missingSafeguards.length ? review.missingSafeguards.map((item) => `- ${item}`) : ["- none"]),
  "",
  "## Validation coverage",
  ...Object.entries(review.validationCoverage)
    .filter(([key]) => key.startsWith("has"))
    .map(([key, value]) => `- ${key}: ${value ? "yes" : "no"}`),
  "",
  "## Rollback notes",
  ...(review.rollbackCoverage.missingRollbackNotes.length ? review.rollbackCoverage.missingRollbackNotes.map((item) => `- ${item}`) : ["- rollback coverage looks adequate"]),
  "",
  "## Reviewer notes",
  review.reviewerNotes || "No reviewer notes.",
].join("\n");
