import type { ContextPack, ID } from "./model";

export type ContextPackSelectionMode = "workspace" | "ai" | "codex" | "documentation" | "validation";
export type ContextPackSelectionTargetType =
  | "project"
  | "feature"
  | "bug"
  | "task"
  | "decision"
  | "memory-rule"
  | "knowledge"
  | "documentation"
  | "build";

export type ContextPackSelectionRequest = {
  mode?: ContextPackSelectionMode;
  intent?: string;
  targetType?: ContextPackSelectionTargetType;
  targetId?: ID;
  maxPacks?: number;
  includeUnapproved?: boolean;
};

export type ContextPackSelectionCandidate = {
  contextPackId: ID;
  title: string;
  category: ContextPack["category"];
  score: number;
  reasons: string[];
  warnings: string[];
  qualityScore?: number;
  confidence: number;
  approvalState: ContextPack["trust"]["approvalState"];
  generatedBy: ContextPack["generatedBy"];
};

export type ContextPackSelectionResponse = {
  projectId: ID;
  mode: ContextPackSelectionMode;
  intent: string;
  targetType?: ContextPackSelectionTargetType;
  targetId?: ID;
  selectedContextPackIds: ID[];
  primaryContextPackId?: ID;
  candidates: ContextPackSelectionCandidate[];
  decisionSummary: string;
  generatedAt: string;
};

const tokenize = (value: string | undefined): string[] =>
  (value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .map((token) => token.trim())
    .filter((token) => token.length >= 3);

const unique = <T,>(values: T[]): T[] => [...new Set(values)];
const clampScore = (score: number): number => Math.max(0, Math.min(100, Math.round(score)));
const hasAny = (values: string[] | undefined, target: string | undefined): boolean => Boolean(target && values?.includes(target));
const addReason = (reasons: string[], reason: string) => {
  if (!reasons.includes(reason)) reasons.push(reason);
};

const textForPack = (pack: ContextPack): string =>
  [
    pack.title,
    pack.category,
    pack.summary,
    ...pack.assumptions,
    ...pack.constraints,
    ...pack.signals,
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

const scorePack = (
  pack: ContextPack,
  request: ContextPackSelectionRequest,
  activeContextPackId?: ID,
): ContextPackSelectionCandidate => {
  const mode = request.mode ?? "workspace";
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

  const tokenMatches = unique(tokenize(request.intent).filter((token) => textForPack(pack).includes(token)));
  if (tokenMatches.length > 0) {
    score += Math.min(20, tokenMatches.length * 4);
    addReason(reasons, `Intent match: ${tokenMatches.slice(0, 5).join(", ")}.`);
  }

  if (request.targetType === "feature" && hasAny(pack.featureIds, request.targetId)) {
    score += 28;
    addReason(reasons, "Direct feature match.");
  }
  if (request.targetType === "bug" && hasAny(pack.bugIds, request.targetId)) {
    score += 26;
    addReason(reasons, "Direct bug match.");
  }
  if (request.targetType === "task" && hasAny(pack.taskIds, request.targetId)) {
    score += 24;
    addReason(reasons, "Direct task match.");
  }
  if (request.targetType === "decision" && hasAny(pack.decisionIds, request.targetId)) {
    score += 22;
    addReason(reasons, "Direct decision/rule match.");
  }
  if (request.targetType === "memory-rule" && hasAny(pack.memoryRuleIds, request.targetId)) {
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
    if (["business", "quality", "memory"].includes(pack.category)) score += 8;
    if (pack.constraints.length > 0) score += 4;
    addReason(reasons, "Documentation mode favors stable constraints, memory and quality context.");
  }

  if (mode === "validation") {
    if (["quality", "risk"].includes(pack.category)) score += 10;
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

export const selectContextPacksLocally = (
  projectId: ID,
  contextPacks: ContextPack[],
  request: ContextPackSelectionRequest = {},
  activeContextPackId?: ID,
): ContextPackSelectionResponse => {
  const maxPacks = Math.max(1, Math.min(request.maxPacks ?? 3, 8));
  const mode = request.mode ?? "workspace";
  const candidates = contextPacks
    .filter((pack) => pack.projectId === projectId)
    .map((pack) => scorePack(pack, { ...request, mode }, activeContextPackId))
    .sort((left, right) => right.score - left.score || right.confidence - left.confidence);
  const selected = candidates.slice(0, maxPacks);
  const primary = selected[0];

  return {
    projectId,
    mode,
    intent: request.intent?.trim() || "General workspace context",
    targetType: request.targetType,
    targetId: request.targetId,
    selectedContextPackIds: selected.map((candidate) => candidate.contextPackId),
    primaryContextPackId: primary?.contextPackId,
    candidates,
    decisionSummary: primary
      ? `Selected '${primary.title}' as primary pack for ${mode} mode with score ${primary.score}.`
      : "No context packs are available for this project.",
    generatedAt: new Date().toISOString(),
  };
};
