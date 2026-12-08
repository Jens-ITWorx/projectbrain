import type { ContextPackDto, ContextPackSelectionRequestDto, ContextPackSelectionResponseDto, ContextPackSelectionCandidateDto } from "../types/api.js";

const tokenize = (value: string | undefined): string[] =>
  (value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .map((token) => token.trim())
    .filter((token) => token.length >= 3);

const unique = <T>(values: T[]): T[] => [...new Set(values)];

const textForPack = (pack: ContextPackDto): string =>
  [
    pack.title,
    pack.category,
    pack.summary,
    ...(pack.assumptions ?? []),
    ...(pack.constraints ?? []),
    ...(pack.signals ?? []),
    ...(pack.architectureNotes ?? []),
    ...(pack.risks ?? []),
    ...(pack.regressions ?? []),
    pack.currentFocus?.title,
    pack.currentFocus?.purpose,
    pack.generatedBy,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

const hasAny = (values: string[] | undefined, target: string | undefined): boolean =>
  Boolean(target && values?.includes(target));

const addReason = (reasons: string[], reason: string) => {
  if (!reasons.includes(reason)) reasons.push(reason);
};

const clampScore = (score: number): number => Math.max(0, Math.min(100, Math.round(score)));

const scorePack = (
  pack: ContextPackDto,
  request: ContextPackSelectionRequestDto,
  activeContextPackId?: string,
): ContextPackSelectionCandidateDto => {
  const mode = request.mode ?? "workspace";
  const targetType = request.targetType;
  const targetId = request.targetId;
  const intentTokens = tokenize(request.intent);
  const packText = textForPack(pack);
  const reasons: string[] = [];
  const warnings: string[] = [];
  let score = 8;

  if (pack.id === activeContextPackId) {
    score += 12;
    addReason(reasons, "Current active context pack: keeps continuity unless a more specific pack clearly wins.");
  }

  const qualityScore = pack.quality?.score ?? 50;
  score += qualityScore * 0.22;
  if (qualityScore >= 80) addReason(reasons, "High context-pack quality score.");
  if (qualityScore < 60) warnings.push("Quality score is below the normal handoff threshold.");

  score += pack.trust.confidence * 0.2;
  if (pack.trust.confidence >= 85) addReason(reasons, "High trust/confidence metadata.");
  if (pack.trust.approvalState !== "approved") warnings.push(`Approval state is ${pack.trust.approvalState}; keep review-before-truth discipline.`);

  const tokenMatches = unique(intentTokens.filter((token) => packText.includes(token)));
  if (tokenMatches.length > 0) {
    score += Math.min(20, tokenMatches.length * 4);
    addReason(reasons, `Intent match: ${tokenMatches.slice(0, 5).join(", ")}.`);
  }

  if (targetType === "feature" && hasAny(pack.featureIds, targetId)) {
    score += 28;
    addReason(reasons, "Direct feature match.");
  }
  if (targetType === "bug" && hasAny(pack.bugIds, targetId)) {
    score += 26;
    addReason(reasons, "Direct bug match.");
  }
  if (targetType === "task" && hasAny(pack.taskIds, targetId)) {
    score += 24;
    addReason(reasons, "Direct task match.");
  }
  if (targetType === "decision" && hasAny(pack.decisionIds, targetId)) {
    score += 22;
    addReason(reasons, "Direct decision/rule match.");
  }
  if (targetType === "memory-rule" && hasAny(pack.memoryRuleIds, targetId)) {
    score += 22;
    addReason(reasons, "Direct memory-rule match.");
  }

  if (mode === "ai" || mode === "codex") {
    if (pack.quality?.dnaIncluded) score += 5;
    if (pack.quality?.featuresIncluded) score += 5;
    if (pack.quality?.evidenceIncluded) score += 6;
    if (pack.quality?.memoryIncluded) score += 5;
    if (pack.quality?.risksIncluded) score += 4;
    if (pack.quality?.doNotBreakIncluded) score += 4;
    addReason(reasons, "AI/Codex mode prefers packs with DNA, evidence, memory rules, risks and do-not-break context.");
  }

  if (mode === "documentation") {
    if (pack.category === "business" || pack.category === "quality" || pack.category === "memory") score += 8;
    if ((pack.constraints?.length ?? 0) > 0) score += 4;
    addReason(reasons, "Documentation mode favors stable constraints, memory and quality context.");
  }

  if (mode === "validation") {
    if (pack.category === "quality" || pack.category === "risk") score += 10;
    if ((pack.risks?.length ?? 0) > 0 || (pack.regressions?.length ?? 0) > 0) score += 8;
    addReason(reasons, "Validation mode favors risk, regression and quality context.");
  }

  if (pack.category === "architecture" && /architect|backend|frontend|api|database|docker|prisma|route|component/.test(request.intent ?? "")) {
    score += 12;
    addReason(reasons, "Architecture keyword match.");
  }

  if (!request.includeUnapproved && pack.trust.approvalState === "rejected") {
    score -= 50;
    warnings.push("Rejected packs are heavily deprioritized by default.");
  }

  return {
    contextPackId: pack.id,
    title: pack.title,
    category: pack.category,
    score: clampScore(score),
    reasons: reasons.length ? reasons : ["General project-context match."],
    warnings,
    qualityScore: pack.quality?.score,
    confidence: pack.trust.confidence,
    approvalState: pack.trust.approvalState,
    generatedBy: pack.generatedBy,
  };
};

export const selectContextPacks = (
  projectId: string,
  contextPacks: ContextPackDto[],
  request: ContextPackSelectionRequestDto,
  activeContextPackId?: string,
): ContextPackSelectionResponseDto => {
  const maxPacks = Math.max(1, Math.min(request.maxPacks ?? 3, 8));
  const mode = request.mode ?? "workspace";
  const scored = contextPacks
    .filter((pack) => pack.projectId === projectId)
    .map((pack) => scorePack(pack, { ...request, mode }, activeContextPackId))
    .sort((left, right) => right.score - left.score || right.confidence - left.confidence);

  const selected = scored.slice(0, maxPacks);
  const primary = selected[0];

  return {
    projectId,
    mode,
    intent: request.intent?.trim() || "General workspace context",
    targetType: request.targetType,
    targetId: request.targetId,
    selectedContextPackIds: selected.map((candidate) => candidate.contextPackId),
    primaryContextPackId: primary?.contextPackId,
    candidates: scored,
    decisionSummary: primary
      ? `Selected '${primary.title}' as primary pack for ${mode} mode with score ${primary.score}.`
      : "No context packs are available for this project.",
    generatedAt: new Date().toISOString(),
  };
};
