import type { IncomingMessage, ServerResponse } from "node:http";

import {
  mockChecks,
  mockContextPacks,
  mockEvidence,
  mockProjects,
  mockBuildHistory,
  mockKnowledge,
  mockRegressionMemory,
  mockRelationships,
  mockSnapshots,
} from "../lib/mock-data.ts";
import type {
  CheckItem,
  ContextPack,
  BuildHistoryItem,
  Decision,
  RegressionMemory,
  EvidenceItem,
  EvidenceRef,
  Feature,
  MemoryRule,
  Bug,
  Project,
  KnowledgeItem,
  Relationship,
  Task,
  WorkspaceState,
  Snapshot,
} from "../lib/model.ts";
import type { PaginatedListResponse, ProjectInsight } from "./types.ts";

type ApiMeta = {
  requestId: string;
  timestamp: string;
};

type ApiResponse<T> = {
  data: T;
  meta: ApiMeta;
};

type ApiErrorDetail = {
  field?: string;
  message: string;
  code?: string;
};

type ApiErrorEnvelope = {
  code: string;
  message: string;
  validation?: ApiErrorDetail[];
};

type ApiErrorResponse = {
  error: ApiErrorEnvelope;
  meta: ApiMeta;
};

type B1ApiMiddleware = (
  req: IncomingMessage,
  res: ServerResponse,
  next: (err?: unknown) => void,
) => Promise<void> | void;

type PaginatedQuery = {
  page?: number;
  pageSize: number;
  cursor?: number;
  sort?: string;
  requested: boolean;
};

type CheckFilters = {
  status?: string[];
  severity?: string[];
  source?: string[];
  confidence?: number;
  approvalState?: string[];
  category?: string[];
};

type BuildFilters = {
  agent?: string[];
  result?: string[];
  status?: string[];
  featureId?: string[];
  contextPackId?: string[];
};

type RegressionFilters = {
  status?: string[];
  featureId?: string[];
  severity?: string[];
  timesOccurredMin?: number;
  timesOccurredMax?: number;
};

type SnapshotFilters = {
  sourceRun?: string[];
  from?: string;
  to?: string;
  containsRisk?: boolean;
};

type IdempotencyState = {
  response: unknown;
};

type ReviewBoardResponse = {
  confirmedFeatures: CheckItem[];
  newFeatureCandidates: CheckItem[];
  possibleRegressions: CheckItem[];
  uncertainFindings: CheckItem[];
  missingEvidence: CheckItem[];
  missingVerification: CheckItem[];
  architectureConflicts: CheckItem[];
};

type ReviewAction = "accept" | "reject" | "ignore" | "merge";
type ConvertTarget = "bug" | "task" | "memory_rule" | "decision";

type FeatureFilters = {
  status?: string[];
  confidence?: number;
  hasEvidence?: boolean;
};

type EvidenceFilters = {
  type?: string[];
  featureId?: string;
};

type ContextPackFilters = {
  category?: string[];
  generatedBy?: string[];
  source?: string[];
  confidence?: number;
};

type ContextPackCreateRequest = {
  sourceType: "workspace" | "focus_area" | "feature" | "check" | "manual";
  sourceId?: string;
  title?: string;
  includeDNA?: boolean;
  includeFeatures?: boolean;
  includeEvidence?: boolean;
  includeMemoryRules?: boolean;
  includeRisks?: boolean;
  includeRegressions?: boolean;
  includeArchitecture?: boolean;
};

type PromptGenerationRequest = {
  contextPackId?: string;
  targetTool?: string;
  persona?: string;
  objective?: string;
  expectedOutput?: string;
};

type ReviewMutationResponse = {
  success: boolean;
  message: string;
  createdEntityId?: string;
  updatedEntityId?: string;
  affectedEntities?: string[];
};

type ReviewRequestBody = {
  reviewed?: boolean;
};

type InsightReviewAction = "accept" | "reject" | "ignore";

type InsightReviewRequest = {
  reviewed?: unknown;
};

type InsightIncludeRequestBody = {
  contextPackId?: string;
};

type InsightFilters = {
  category?: string[];
  reviewed?: boolean;
  route?: string[];
  status?: string[];
  severity?: string[];
  confidence?: number;
};

type KnowledgeFilters = {
  category?: string[];
  source?: string[];
  tag?: string[];
  featureId?: string;
  confidence?: number;
};

type MemoryRuleFilters = {
  category?: string[];
  scope?: string[];
  impact?: string[];
  status?: string[];
  severity?: string[];
  featureId?: string;
  includeInContextPacks?: boolean;
};

type RelationshipFilters = {
  type?: string[];
  source?: string[];
  from?: string;
  to?: string;
  featureId?: string;
  strength?: number;
  confidence?: number;
  minStrength?: number;
  maxStrength?: number;
  minConfidence?: number;
  maxConfidence?: number;
};

type KnowledgeCreateRequestBody = {
  title?: string;
  summary?: string;
  tags?: string[];
  category?: string;
  confidence?: number;
  source?: string;
  relatedFeatureIds?: string[];
  relatedContextPackIds?: string[];
  includeInContextPacks?: string[];
};

type KnowledgeIncludeRequestBody = {
  contextPackId?: string;
};

type KnowledgeUpdateRequestBody = {
  title?: string;
  summary?: string;
  content?: string;
  tags?: string[];
  category?: string;
  confidence?: number;
  source?: string;
  relatedFeatureIds?: string[];
  relatedContextPackIds?: string[];
};

type MemoryRuleCreateRequestBody = {
  title?: string;
  description?: string;
  rule?: string;
  category?: string;
  scope?: "global" | "project" | "feature" | "module" | "prompt_only";
  priority?: "Low" | "Medium" | "High" | "Critical";
  status?: "Verified" | "Pending";
  impact?: "Visual" | "Stability" | "Maintainability" | "Security";
  severity?: "info" | "important" | "critical" | "do_not_break";
  linkedFeatureIds?: string[];
  includeInContextPacks?: string[];
};

type MemoryRuleUpdateRequestBody = {
  title?: string;
  description?: string;
  rule?: string;
  category?: string;
  priority?: "Low" | "Medium" | "High" | "Critical";
  status?: "Verified" | "Pending";
  impact?: "Visual" | "Stability" | "Maintainability" | "Security";
  severity?: "info" | "important" | "critical" | "do_not_break";
  linkedFeatureIds?: string[];
  includeInContextPacks?: string[];
};

type MemoryRuleIncludeRequestBody = {
  contextPackId?: string;
};

type RelationshipCreateRequestBody = {
  from?: string;
  to?: string;
  type?: string;
  rationale?: string;
  strength?: number;
  source?: string;
  confidence?: number;
};

type BuildCreateRequestBody = {
  goal?: string;
  agent?: "codex" | "claude" | "gpt" | "cursor" | "manual";
  contextPackId?: string;
  promptId?: string;
  filesChanged?: string[];
  validationResult?: "pass" | "warning" | "fail";
  lessonsLearned?: string[];
  linkedFeatureIds?: string[];
};

type RegressionCreateRequestBody = {
  title?: string;
  description?: string;
  affectedFeatureIds?: string[];
  typicalCause?: string;
  preventionRule?: string;
  severity?: "low" | "medium" | "high" | "critical";
};

type RegressionConvertRequestBody = {
  ruleTitle?: string;
  severity?: "important" | "critical" | "do_not_break";
};

type SnapshotCreateRequestBody = {
  sourceRun?: "manual" | "import-analysis" | "check-run" | "build";
  summary?: string;
  keyRisks?: string[];
};

type SnapshotCompareRequestBody = {
  baseSnapshotId?: string;
  targetSnapshotId?: string;
};

type FeatureEvidenceMap = Map<string, EvidenceItem[]>;

const now = () => new Date().toISOString();
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
const requestId = () => `req-${Math.random().toString(16).slice(2, 10)}-${requestCounter++}`;
const randomId = () => Math.random().toString(16).slice(2, 10);

let requestCounter = 1;
let promptCounter = 1;
let contextPackCreateCounter = 1;
let checkConvertCounter = 1;
let buildCreateCounter = 1;
let regressionConvertCounter = 1;
let snapshotCreateCounter = 1;
let memoryRuleIdCounter = 1;
let knowledgeIdCounter = 1;
let relationshipIdCounter = 1;

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

const createMeta = () => ({
  requestId: requestId(),
  timestamp: now(),
});

const sendJson = (res: ServerResponse, payload: unknown, status = 200) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
};

const sendSuccess = <T,>(res: ServerResponse, data: T, status = 200) => {
  const response: ApiResponse<T> = {
    data,
    meta: createMeta(),
  };
  sendJson(res, response, status);
};

const sendError = (res: ServerResponse, status: number, code: string, message: string, validation?: ApiErrorDetail[]) => {
  const response: ApiErrorResponse = {
    error: {
      code,
      message,
      validation,
    },
    meta: createMeta(),
  };
  sendJson(res, response, status);
};

const parseListQuery = (searchParams: URLSearchParams): PaginatedQuery => {
  const pageParam = searchParams.get("page");
  const pageSizeParam = searchParams.get("pageSize");
  const cursorParam = searchParams.get("cursor");
  const sort = searchParams.get("sort") ?? undefined;

  const requested = pageParam !== null || pageSizeParam !== null || cursorParam !== null;
  const pageRaw = pageParam && /^\d+$/.test(pageParam) ? Number.parseInt(pageParam, 10) : 1;
  const page = Math.max(pageRaw, 1);

  const cursorRaw = cursorParam && /^\d+$/.test(cursorParam) ? Number.parseInt(cursorParam, 10) : undefined;
  const cursor = cursorRaw && cursorRaw >= 0 ? cursorRaw : undefined;

  const pageSizeCandidate = pageSizeParam ? Number.parseInt(pageSizeParam, 10) : undefined;
  const pageSizeSafe = Number.isNaN(pageSizeCandidate ?? NaN)
    ? DEFAULT_PAGE_SIZE
    : Math.min(Math.max(pageSizeCandidate ?? DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);

  return {
    page,
    pageSize: pageSizeSafe,
    cursor,
    sort,
    requested,
  };
};

const parseFeatureFilters = (searchParams: URLSearchParams): FeatureFilters => {
  const rawStatus = searchParams.get("status");
  const rawHasEvidence = searchParams.get("hasEvidence");
  const rawConfidence = searchParams.get("confidence");

  const status = rawStatus
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  if (
    rawHasEvidence &&
    !["true", "false", "1", "0", "yes", "no", "on", "off"].includes(rawHasEvidence.toLowerCase())
  ) {
    return {
      status: status?.length ? status : undefined,
      confidence: rawConfidence ? Number.parseInt(rawConfidence, 10) : undefined,
      hasEvidence: undefined,
    };
  }

  const normalizedHasEvidence =
    rawHasEvidence === "true" || rawHasEvidence === "1" || rawHasEvidence === "yes" || rawHasEvidence === "on";

  return {
    status: status?.length ? status : undefined,
    confidence: rawConfidence ? Number.parseInt(rawConfidence, 10) : undefined,
    hasEvidence: rawHasEvidence === null ? undefined : normalizedHasEvidence,
  };
};

const parseEvidenceFilters = (searchParams: URLSearchParams): EvidenceFilters => {
  const rawType = searchParams.get("type");
  const featureId = searchParams.get("featureId") ?? undefined;

  const type = rawType
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  return {
    type: type?.length ? type : undefined,
    featureId,
  };
};

const parseBuildFilters = (searchParams: URLSearchParams): BuildFilters => {
  const rawAgent = searchParams.get("agent");
  const rawResult = searchParams.get("result");
  const rawStatus = searchParams.get("status");
  const rawFeatureId = searchParams.get("featureId");
  const rawContextPackId = searchParams.get("contextPackId");

  const agent = rawAgent
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const result = rawResult
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const status = rawStatus
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const featureId = rawFeatureId?.split(",").map((entry) => entry.trim()).filter(Boolean);
  const contextPackId = rawContextPackId?.split(",").map((entry) => entry.trim()).filter(Boolean);

  return {
    agent: agent?.length ? agent : undefined,
    result: result?.length ? result : undefined,
    status: status?.length ? status : undefined,
    featureId: featureId?.length ? featureId : undefined,
    contextPackId: contextPackId?.length ? contextPackId : undefined,
  };
};

const parseRegressionFilters = (searchParams: URLSearchParams): RegressionFilters => {
  const rawStatus = searchParams.get("status");
  const rawFeatureId = searchParams.get("featureId");
  const rawSeverity = searchParams.get("severity");
  const rawMin = searchParams.get("timesOccurredMin");
  const rawMax = searchParams.get("timesOccurredMax");

  const status = rawStatus
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const featureId = rawFeatureId
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const severity = rawSeverity
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const timesOccurredMin = rawMin ? Number.parseInt(rawMin, 10) : undefined;
  const timesOccurredMax = rawMax ? Number.parseInt(rawMax, 10) : undefined;

  return {
    status: status?.length ? status : undefined,
    featureId: featureId?.length ? featureId : undefined,
    severity: severity?.length ? severity : undefined,
    timesOccurredMin: Number.isNaN(timesOccurredMin as number) ? undefined : timesOccurredMin,
    timesOccurredMax: Number.isNaN(timesOccurredMax as number) ? undefined : timesOccurredMax,
  };
};

const parseSnapshotFilters = (searchParams: URLSearchParams): SnapshotFilters => {
  const rawSourceRun = searchParams.get("sourceRun");
  const rawFrom = searchParams.get("from");
  const rawTo = searchParams.get("to");
  const rawContainsRisk = searchParams.get("containsRisk");

  const sourceRun = rawSourceRun
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const containsRisk =
    rawContainsRisk === null
      ? undefined
      : rawContainsRisk === "true" || rawContainsRisk === "1" || rawContainsRisk === "yes" || rawContainsRisk === "on";

  return {
    sourceRun: sourceRun?.length ? sourceRun : undefined,
    from: rawFrom ?? undefined,
    to: rawTo ?? undefined,
    containsRisk,
  };
};

const parseContextPackFilters = (searchParams: URLSearchParams): ContextPackFilters => {
  const rawCategory = searchParams.get("category");
  const rawGeneratedBy = searchParams.get("generatedBy");
  const rawSource = searchParams.get("source");
  const rawConfidence = searchParams.get("confidence");

  const category = rawCategory
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  const generatedBy = rawGeneratedBy
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  const source = rawSource
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  return {
    category: category?.length ? category : undefined,
    generatedBy: generatedBy?.length ? generatedBy : undefined,
    source: source?.length ? source : undefined,
    confidence: rawConfidence ? Number.parseInt(rawConfidence, 10) : undefined,
  };
};

const parseCheckFilters = (searchParams: URLSearchParams): CheckFilters => {
  const rawStatus = searchParams.get("status");
  const rawSeverity = searchParams.get("severity");
  const rawSource = searchParams.get("source");
  const rawConfidence = searchParams.get("confidence");
  const rawApprovalState = searchParams.get("approvalState");
  const rawCategory = searchParams.get("category");

  const status = rawStatus
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const severity = rawSeverity
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const source = rawSource
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const approvalState = rawApprovalState
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const category = rawCategory
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  return {
    status: status?.length ? status : undefined,
    severity: severity?.length ? severity : undefined,
    source: source?.length ? source : undefined,
    approvalState: approvalState?.length ? approvalState : undefined,
    category: category?.length ? category : undefined,
    confidence: rawConfidence ? Number.parseInt(rawConfidence, 10) : undefined,
  };
};

const getIdempotencyKey = (req: IncomingMessage): string | undefined => {
  const raw = req.headers["idempotency-key"] ?? req.headers["Idempotency-Key"];
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw)) return raw[0];
  return undefined;
};

const getIdempotencyCacheKey = (method: string, pathname: string, key: string) => `${method} ${pathname} ${key}`;

const cloneResponse = <T,>(response: T): T => clone(response);

const withIdempotentResponse = <T,>(method: string, pathname: string, key: string, execute: () => T): T => {
  const cacheKey = getIdempotencyCacheKey(method, pathname, key);
  const cached = state.idempotency.get(cacheKey);
  if (cached) return cloneResponse(cached.response as T);

  const response = execute();
  state.idempotency.set(cacheKey, { response: cloneResponse(response as T) });
  return response;
};

const parseReviewAction = (raw: unknown): ReviewAction | undefined => {
  if (typeof raw !== "string") return undefined;
  const action = raw.toLowerCase();
  if (action === "accept" || action === "reject" || action === "ignore" || action === "merge") return action;
  return undefined;
};

const parseConvertTarget = (raw: unknown): ConvertTarget | undefined => {
  if (typeof raw !== "string") return undefined;
  const target = raw.toLowerCase();
  if (target === "bug" || target === "task" || target === "memory_rule" || target === "decision") return target;
  return undefined;
};

const mapChecksToReviewBoard = (checks: CheckItem[]): ReviewBoardResponse => {
  const board: ReviewBoardResponse = {
    confirmedFeatures: [],
    newFeatureCandidates: [],
    possibleRegressions: [],
    uncertainFindings: [],
    missingEvidence: [],
    missingVerification: [],
    architectureConflicts: [],
  };

  for (const check of checks) {
    const key = check.category;
    if (key === "confirmed feature") board.confirmedFeatures.push(clone(check));
    else if (key === "new feature candidate") board.newFeatureCandidates.push(clone(check));
    else if (key === "possible regression") board.possibleRegressions.push(clone(check));
    else if (key === "uncertain finding") board.uncertainFindings.push(clone(check));
    else if (key === "missing evidence") board.missingEvidence.push(clone(check));
    else if (key === "missing verification") board.missingVerification.push(clone(check));
    else if (key === "architecture conflict") board.architectureConflicts.push(clone(check));
  }

  return board;
};

const normalizeFilters = (filters: Record<string, unknown>) => {
  const normalized: Record<string, string | number | boolean | string[] | number[]> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined) {
      normalized[key] = value as string | number | boolean | string[] | number[];
    }
  }

  return normalized;
};

const buildPaginatedList = <T,>(
  items: T[],
  pagination: PaginatedQuery,
  filters: Record<string, unknown>,
): PaginatedListResponse<T> => {
  const total = items.length;

  if (!pagination.requested) {
    return {
      items: clone(items),
      total,
      page: 1,
      pageSize: total,
      hasNextPage: false,
      hasPreviousPage: false,
      sort: pagination.sort,
      filters: normalizeFilters(filters),
    };
  }

  const page = pagination.page ?? 1;
  const offset = pagination.cursor !== undefined ? pagination.cursor : (page - 1) * pagination.pageSize;
  const safeOffset = Math.max(offset, 0);
  const start = Math.min(safeOffset, total);
  const end = start + pagination.pageSize;

  return {
    items: clone(items.slice(start, end)),
    total,
    page,
    pageSize: pagination.pageSize,
    hasNextPage: end < total,
    hasPreviousPage: start > 0,
    nextCursor: end < total ? String(end) : undefined,
    sort: pagination.sort,
    filters: normalizeFilters(filters),
  };
};

const createContextPackSummary = (contextPack: ContextPack) => ({
  projectId: contextPack.projectId,
  contextPackId: contextPack.id,
  title: contextPack.title,
  category: contextPack.category,
  summary: contextPack.summary,
  featureCount: contextPack.featureIds?.length ?? 0,
  bugCount: contextPack.bugIds?.length ?? 0,
  taskCount: contextPack.taskIds?.length ?? 0,
  decisionCount: contextPack.decisionIds?.length ?? 0,
  riskCount: contextPack.risks?.length ?? 0,
  createdAt: contextPack.createdAt,
  updatedAt: contextPack.updatedAt,
});

const projectWorkspaceFromProject = (project: Project): WorkspaceState => {
  if (project.workspaceState) return clone(project.workspaceState);

  return {
    projectId: project.id,
    primaryObjective: `${project.name} workspace`,
    focusAreas: [],
    openTasksCount: 0,
    openBugCount: 0,
    activeSection: "workspace",
    updatedAt: now(),
    notes: [],
  };
};

const normalizeStringList = (raw: unknown): string[] => {
  if (typeof raw === "string") {
    return raw
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
  }
  return [];
};

const toSet = <T,>(values: T[]) => [...new Set(values)];

const toTitleCase = (value: string) =>
  value
    .split(/[\s_-]+/)
    .map((entry) => entry.charAt(0).toUpperCase() + entry.slice(1).toLowerCase())
    .join(" ");

const mapKnowledgeCategory = (category: string): KnowledgeItem["category"] | undefined => {
  const normalized = category.toLowerCase();
  if (normalized === "architecture") return "architecture";
  if (normalized === "lessons learned" || normalized === "lessons_learned") return "lessons learned";
  if (normalized === "historical context" || normalized === "historical_context") return "historical context";
  if (normalized === "integration notes" || normalized === "integration_notes") return "integration notes";
  if (normalized === "known pitfalls" || normalized === "known_pitfalls") return "known pitfalls";
  if (normalized === "ai notes" || normalized === "ai_notes") return "AI notes" as KnowledgeItem["category"];
  return undefined;
};

const mapMemoryRuleCategory = (category: string): MemoryRule["category"] | undefined => {
  const normalized = category.trim().toLowerCase();
  if (normalized === "ux") return "UX";
  if (normalized === "technical") return "Technical";
  if (normalized === "architecture") return "Architecture";
  if (normalized === "do not break" || normalized === "do_not_break" || normalized === "donotbreak") return "Do Not Break";
  return undefined;
};

const mapMemoryRuleScope = (scope: string): MemoryRule["scope"] | undefined => {
  const normalized = scope.trim().toLowerCase();
  if (["global", "project", "feature"].includes(normalized)) return normalized as MemoryRule["scope"];
  if (normalized === "module" || normalized === "prompt_only") return "project";
  return undefined;
};

const mapPriority = (raw: string): MemoryRule["priority"] | undefined => {
  const normalized = raw.trim().toLowerCase();
  if (["low", "medium", "high", "critical"].includes(normalized)) return toTitleCase(normalized) as MemoryRule["priority"];
  return undefined;
};

const mapImpact = (raw: string): MemoryRule["impact"] | undefined => {
  const normalized = raw.trim().toLowerCase();
  if (["visual", "stability", "maintainability", "security"].includes(normalized)) {
    return toTitleCase(normalized) as MemoryRule["impact"];
  }
  return undefined;
};

const mapStatus = (raw: string): MemoryRule["status"] | undefined => {
  const normalized = raw.trim().toLowerCase();
  if (normalized === "verified") return "Verified";
  if (normalized === "pending") return "Pending";
  return undefined;
};

const buildSeedInsights = (projects: Project[]): ProjectInsight[] => {
  const seeded: ProjectInsight[] = [];
  const seen = new Set<string>();

  for (const project of projects) {
    const projectFeatureIds = new Set(project.featureGroups.flatMap((group) => group.features).map((feature) => feature.id));
    const check = mockChecks.find((item) => item.projectId === project.id);
    if (check) {
      const id = `ins-${project.id}-${check.id}`;
      if (!seen.has(id)) {
        seen.add(id);
        seeded.push({
          id,
          projectId: project.id,
          title: `Review status for ${check.title}`,
          category: "check",
          route: `/projects/${project.id}/checks`,
          reviewed: false,
          relatedEntityIds: [check.id],
          createdAt: now(),
          source: "backend-mock-seed",
        });
      }
    }

    const knowledge = mockKnowledge.find((item) => item.projectId === project.id);
    if (knowledge) {
      const id = `ins-${project.id}-${knowledge.id}`;
      if (!seen.has(id)) {
        seen.add(id);
        seeded.push({
          id,
          projectId: project.id,
          title: `Known issue: ${knowledge.title}`,
          category: "knowledge",
          route: `/projects/${project.id}/knowledge`,
          reviewed: false,
          relatedEntityIds: [knowledge.id],
          createdAt: now(),
          source: "backend-mock-seed",
        });
      }
    }

    const relationship = mockRelationships.find((item) => projectFeatureIds.has(item.from) || projectFeatureIds.has(item.to));
    if (relationship) {
      const id = `ins-${project.id}-${relationship.id}`;
      if (!seen.has(id)) {
        seen.add(id);
        seeded.push({
          id,
          projectId: project.id,
          title: `Relationship exists: ${relationship.type}`,
          category: "relationship",
          route: `/projects/${project.id}/relationships`,
          reviewed: false,
          relatedEntityIds: [relationship.id],
          createdAt: now(),
          source: "backend-mock-seed",
        });
      }
    }

    const snapshot = mockSnapshots.find((entry) => entry.projectId === project.id);
    if (snapshot) {
      const id = `ins-${project.id}-${snapshot.id}`;
      if (!seen.has(id)) {
        seen.add(id);
        seeded.push({
          id,
          projectId: project.id,
          title: `Snapshot created for ${project.name}`,
          category: "snapshot",
          route: `/projects/${project.id}/snapshots/${snapshot.id}`,
          reviewed: false,
          relatedEntityIds: [snapshot.id],
          createdAt: now(),
          source: "backend-mock-seed",
        });
      }
    }
  }

  return seeded;
};

const state = {
  projects: clone(mockProjects) as Project[],
  contextPacks: clone(mockContextPacks) as ContextPack[],
  evidence: clone(mockEvidence) as EvidenceItem[],
  checks: clone(mockChecks) as CheckItem[],
  builds: clone(mockBuildHistory) as BuildHistoryItem[],
  regressions: clone(mockRegressionMemory) as RegressionMemory[],
  snapshots: clone(mockSnapshots) as Snapshot[],
  knowledge: clone(mockKnowledge) as KnowledgeItem[],
  relationships: clone(mockRelationships) as Relationship[],
  insights: buildSeedInsights(mockProjects),
  idempotency: new Map<string, IdempotencyState>(),
  regressionSeverityIndex: new Map<string, string>(),
};

const getProject = (projectId: string): Project | undefined => state.projects.find((entry) => entry.id === projectId);

const getContextPack = (projectId: string, contextPackId: string): ContextPack | undefined =>
  state.contextPacks.find((entry) => entry.projectId === projectId && entry.id === contextPackId);

const getProjectInsights = (projectId: string): ProjectInsight[] =>
  state.insights.filter((entry) => entry.projectId === projectId);

const getProjectKnowledge = (projectId: string): KnowledgeItem[] =>
  state.knowledge.filter((entry) => entry.projectId === projectId);

const getProjectRelationships = (projectId: string): Relationship[] => {
  const project = getProject(projectId);
  if (!project) return [];
  const featureIds = new Set(project.featureGroups.flatMap((group) => group.features).map((feature) => feature.id));

  return state.relationships.filter((entry) => featureIds.has(entry.from) || featureIds.has(entry.to));
};

const getProjectMemoryRules = (projectId: string): MemoryRule[] =>
  getProject(projectId)?.memoryRules ? getProject(projectId)!.memoryRules : [];

const getProjectChecks = (projectId: string): CheckItem[] => state.checks.filter((entry) => entry.projectId === projectId);

const getProjectWorkspace = (project: Project): WorkspaceState => {
  if (!project.workspaceState) {
    project.workspaceState = projectWorkspaceFromProject(project);
  }

  return project.workspaceState;
};

const getProjectFeatures = (project: Project): Feature[] => project.featureGroups.flatMap((group) => group.features);

const getProjectBuilds = (projectId: string): BuildHistoryItem[] =>
  state.builds.filter((entry) => entry.projectId === projectId);

const getProjectRegressions = (projectId: string): RegressionMemory[] =>
  state.regressions.filter((entry) => entry.projectId === projectId);

const getProjectSnapshots = (projectId: string): Snapshot[] => state.snapshots.filter((entry) => entry.projectId === projectId);

const getRegressionSeverityFromCounter = (regression: RegressionMemory): string => {
  const existing = state.regressionSeverityIndex.get(regression.id);
  if (existing) return existing;

  const inferred = regression.timesOccurred >= 8
    ? "critical"
    : regression.timesOccurred >= 5
      ? "high"
      : regression.timesOccurred >= 2
        ? "medium"
        : "low";

  state.regressionSeverityIndex.set(regression.id, inferred);
  return inferred;
};

const isEvidenceForProject = (projectId: string, evidence: EvidenceItem, featureIds: Set<string>) => {
  if (typeof evidence.route === "string") {
    const match = evidence.route.match(/^\/projects\/([^/]+)/);
    if (match?.[1] === projectId) return true;
  }

  return featureIds.has(evidence.linkedEntity.id);
};

const getEvidenceForProject = (projectId: string, featureIds: Set<string>): EvidenceItem[] =>
  state.evidence.filter((entry) => isEvidenceForProject(projectId, entry, featureIds));

const createEvidenceIndexForProject = (evidence: EvidenceItem[]): FeatureEvidenceMap => {
  const index: FeatureEvidenceMap = new Map();

  for (const item of evidence) {
    if (item.linkedEntity.type !== "feature") continue;
    const featureId = item.linkedEntity.id;
    const existing = index.get(featureId) ?? [];
    existing.push(item);
    index.set(featureId, existing);
  }

  return index;
};

const setWorkspaceState = (
  project: Project,
  updates: { activeContextPackId?: string; activeFocusAreaId?: string },
) => {
  const workspace = getProjectWorkspace(project);
  if (updates.activeContextPackId) {
    const targetPack = getContextPack(project.id, updates.activeContextPackId);
    if (!targetPack) {
      throw new Error(`Context pack not found: ${updates.activeContextPackId}`);
    }
    workspace.activeContextPackId = updates.activeContextPackId;
    project.activeContextPackId = updates.activeContextPackId;
  }

  if (updates.activeFocusAreaId) {
    const hasFocus = workspace.focusAreas.some((entry) => entry.id === updates.activeFocusAreaId);
    if (!hasFocus) {
      throw new Error(`Focus area not found: ${updates.activeFocusAreaId}`);
    }
    workspace.focusAreas = workspace.focusAreas.map((entry) => ({
      ...entry,
      state: entry.id === updates.activeFocusAreaId ? "active" : "watch",
    }));
  }

  workspace.updatedAt = now();
  workspace.activeSection = "workspace";
  project.workspaceState = clone(workspace);
};

const getBooleanField = (value: unknown): boolean | undefined => {
  if (typeof value === "boolean") return value;
  return undefined;
};

const parseBooleanParam = (raw: string | null): boolean | undefined => {
  if (raw === null) return undefined;
  const normalized = raw.trim().toLowerCase();
  if (normalized === "true" || normalized === "1" || normalized === "yes" || normalized === "on") return true;
  if (normalized === "false" || normalized === "0" || normalized === "no" || normalized === "off") return false;
  return undefined;
};

const getStringArrayField = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
};

const buildBuildFromRequest = (
  project: Project,
  request: Record<string, unknown>,
  featureList: Feature[],
): BuildHistoryItem => {
  const goal = typeof request.goal === "string" ? request.goal.trim() : "";
  const agent = typeof request.agent === "string" ? request.agent.trim() : "manual";
  const contextPackId = typeof request.contextPackId === "string" ? request.contextPackId.trim() : undefined;
  const filesChanged = getStringArrayField(request.filesChanged);
  const validationResult = (typeof request.validationResult === "string" ? request.validationResult : "pass") as
    | "pass"
    | "warning"
    | "fail";
  const lessonsLearned = getStringArrayField(request.lessonsLearned);
  const linkedFeatureIds = getStringArrayField(request.linkedFeatureIds);
  const expectedOutput = typeof request.expectedOutput === "string"
    ? request.expectedOutput
    : typeof request.goal === "string"
      ? request.goal
      : "Build goal executed";
  const promptContextPackId = contextPackId && contextPackId.trim() ? contextPackId : undefined;

  const validFeatureIds = linkedFeatureIds.filter((featureId) => featureList.some((feature) => feature.id === featureId));
  const regressionsIntroduced = validFeatureIds.map((featureId) => ({
    title: `Potential regression from feature ${featureId}`,
    severity: "low" as const,
    linkedFeatureIds: [featureId],
    preventionRule: `R-${featureId}`,
  }));

  return {
    id: `build-${project.id}-${buildCreateCounter++}`,
    projectId: project.id,
    buildNumber: `BLD-${String(buildCreateCounter + 50).padStart(3, "0")}`,
    agent,
    goal,
    targetTool: typeof request.contextPackId === "string" && contextPackId ? contextPackId : "codex",
    persona: typeof request.persona === "string" ? request.persona : "architect",
    expectedOutput,
    promptContextPackId,
    filesChanged,
    validationResult,
    regressionsIntroduced,
    lessonsLearned,
    source: typeof request.source === "string" ? request.source : "mock flow",
    summary: `Build entry for ${goal}`,
    status: "success",
    createdAt: now(),
    trust: {
      source: "mock-build",
      confidence: 90,
      evidence: [],
      lastChecked: now(),
      approvalState: "approved",
    },
  };
};

const buildRegressionFromRequest = (
  project: Project,
  request: Record<string, unknown>,
  featureList: Feature[],
  requestBody: RegressionCreateRequestBody,
): RegressionMemory => {
  const title = requestBody.title?.trim() || "Regression memory";
  const typicalCause = requestBody.typicalCause?.trim() || "Unknown root cause";
  const preventionRule = requestBody.preventionRule?.trim() || "Manual prevention rule";
  const linkedFeatureIds = requestBody.affectedFeatureIds
    ? requestBody.affectedFeatureIds.filter((featureId) => featureList.some((feature) => feature.id === featureId))
    : [];

  const featureAwareTitle = linkedFeatureIds.length
    ? `${title} (${linkedFeatureIds.join(", ")})`
    : title;

  const item: RegressionMemory = {
    id: `rm-${project.id}-${state.regressions.length + 1}-${regressionConvertCounter++}`,
    projectId: project.id,
    title: featureAwareTitle,
    affectedFeatureIds: linkedFeatureIds,
    firstSeen: now(),
    timesOccurred: 1,
    typicalCause,
    preventionRule,
    linkedBuildIds: [],
    status: "active",
    includeInContextPacks: [],
    trust: {
      source: "mock-regression",
      confidence: 86,
      evidence: [],
      lastChecked: now(),
      approvalState: "pending",
    },
    includeInContextPackStatus: requestBody.description ? "not_in_pack" : undefined,
  };
  const severity = requestBody.severity?.trim();
  if (severity) state.regressionSeverityIndex.set(item.id, severity);
  return item;
};

const buildSnapshotFromRequest = (project: Project, request: Record<string, unknown>): Snapshot => {
  const sourceRun = typeof request.sourceRun === "string" ? request.sourceRun.trim() : "manual";
  const summary =
    typeof request.summary === "string" && request.summary.trim()
      ? request.summary.trim()
      : `Snapshot for ${project.name}`;
  const keyRisks = getStringArrayField(request.keyRisks);
  return {
    id: `sn-${project.id}-${snapshotCreateCounter++}`,
    timestamp: now(),
    sourceRun: sourceRun === "import-analysis" || sourceRun === "check-run" || sourceRun === "build" ? sourceRun : "manual",
    projectId: project.id,
    itemsAdded: [],
    itemsRemoved: [],
    diffs: [],
    keyRisks,
    summary,
  };
};

const buildKnowledgeFromRequest = (
  project: Project,
  request: KnowledgeCreateRequestBody,
  featureList: Feature[],
): KnowledgeItem => {
  const title = request.title?.trim() || "Knowledge item";
  const summary = request.summary?.trim() || "";
  const tags = request.tags?.filter((entry) => entry.trim().length > 0) ?? [];
  const resolvedSummary = request.summary?.trim();
  const source = request.source?.trim() || "mock";
  const confidence = typeof request.confidence === "number" && !Number.isNaN(request.confidence) ? request.confidence : 80;
  const category = mapKnowledgeCategory(request.category?.trim() || "AI notes") || "AI notes";
  const relatedFeatureIds = getStringArrayField(request.relatedFeatureIds).filter((featureId) =>
    featureList.some((feature) => feature.id === featureId),
  );
  const relatedContextPackIds = getStringArrayField(request.relatedContextPackIds);
  const includeInContextPacks = toSet(getStringArrayField(request.includeInContextPacks));

  return {
    id: `knowledge-${project.id}-${knowledgeIdCounter++}`,
    projectId: project.id,
    title,
    summary: resolvedSummary || summary,
    tags: toSet(tags),
    category,
    confidence,
    source,
    lastUpdated: now(),
    relatedFeatureIds,
    relatedContextPackIds,
    includeInContextPacks,
    trust: {
      source,
      confidence,
      evidence: [],
      lastChecked: now(),
      approvalState: "pending",
    },
  };
};

const buildMemoryRuleFromRequest = (
  project: Project,
  request: MemoryRuleCreateRequestBody,
  featureList: Feature[],
): MemoryRule => {
  const title = request.title?.trim() || "Memory rule";
  const description = request.description?.trim() || request.rule?.trim() || "";
  const category = mapMemoryRuleCategory(request.category?.trim() || "technical") || "Technical";
  const scope: MemoryRule["scope"] = request.scope === "global" || request.scope === "feature" ? request.scope : "project";
  const priority = mapPriority(request.priority || "medium") || "Medium";
  const status = mapStatus(request.status || "pending") || "Pending";
  const impact = mapImpact(request.impact || "maintainability") || "Maintainability";
  const severity =
    typeof request.severity === "string" && ["low", "medium", "high", "critical"].includes(request.severity.toLowerCase())
      ? `${request.severity.charAt(0).toUpperCase()}${request.severity.slice(1).toLowerCase()}` as MemoryRule["severity"]
      : undefined;
  const linkedFeatureIds = getStringArrayField(request.linkedFeatureIds).filter((featureId) =>
    featureList.some((feature) => feature.id === featureId),
  );
  const includeInContextPacks = toSet(getStringArrayField(request.includeInContextPacks));
  const source = request.scope || "project";

  return {
    id: `rule-${project.id}-${memoryRuleIdCounter++}`,
    category,
    scope,
    title,
    description,
    priority,
    status,
    impact,
    severity,
    linkedFeatureIds,
    includeInContextPacks,
    trust: {
      source,
      confidence: 86,
      evidence: [],
      lastChecked: now(),
      approvalState: "pending",
    },
  };
};

const buildRelationshipFromRequest = (
  project: Project,
  request: RelationshipCreateRequestBody,
): Relationship => {
  const from = request.from?.trim() || "";
  const to = request.to?.trim() || "";
  const requestedType = request.type?.trim().toLowerCase();
  const type: Relationship["type"] = ["depends_on", "conflicts_with", "duplicates", "supersedes", "belongs_to", "implements", "references"].includes(requestedType ?? "")
    ? requestedType as Relationship["type"]
    : "references";
  const rationale = request.rationale?.trim() || "Relationship created in mock API.";
  const requestedSource = request.source?.trim().toLowerCase();
  const source: Relationship["source"] = ["architecture", "import", "review-board", "user"].includes(requestedSource ?? "")
    ? requestedSource as Relationship["source"]
    : "user";
  const strength = (request.strength && request.strength >= 1 && request.strength <= 5 ? request.strength : 3) as Relationship["strength"];
  const confidence = (request.confidence !== undefined && request.confidence >= 0 && request.confidence <= 5 ? request.confidence : strength) as Relationship["confidence"];

  return {
    id: `rel-${project.id}-${relationshipIdCounter++}`,
    from,
    to,
    type,
    rationale,
    strength,
    createdAt: now(),
    source,
    confidence,
  };
};

const calculateDiffsForSnapshots = (left: Snapshot, right: Snapshot) => {
  const added = [...left.itemsAdded, ...right.itemsRemoved];
  const removed = [...left.itemsRemoved, ...right.itemsAdded];
  return {
    added,
    removed,
    sectionCount: (left.diffs?.length ?? 0) + (right.diffs?.length ?? 0),
    conflictCount: Math.abs(added.length - removed.length),
  };
};

const readBody = (req: IncomingMessage): Promise<Record<string, unknown>> =>
  new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(raw) as Record<string, unknown>);
      } catch (error) {
        reject(error);
      }
    });
  });

const parseContextPackCreateRequest = (body: Record<string, unknown>): { value?: ContextPackCreateRequest; errors?: ApiErrorDetail[] } => {
  const sourceType = typeof body.sourceType === "string" ? body.sourceType.toLowerCase() : undefined;
  const validSourceTypes = ["workspace", "focus_area", "feature", "check", "manual"] as const;

  const errors: ApiErrorDetail[] = [];

  if (!sourceType || !validSourceTypes.includes(sourceType as ContextPackCreateRequest["sourceType"])) {
    errors.push({
      field: "sourceType",
      message: "sourceType must be one of workspace, focus_area, feature, check, manual.",
      code: "INVALID_SOURCE_TYPE",
    });
  }

  const value = {
    sourceType: sourceType as ContextPackCreateRequest["sourceType"],
    sourceId: typeof body.sourceId === "string" ? body.sourceId : undefined,
    title: typeof body.title === "string" ? body.title : undefined,
    includeDNA: getBooleanField(body.includeDNA),
    includeFeatures: getBooleanField(body.includeFeatures),
    includeEvidence: getBooleanField(body.includeEvidence),
    includeMemoryRules: getBooleanField(body.includeMemoryRules),
    includeRisks: getBooleanField(body.includeRisks),
    includeRegressions: getBooleanField(body.includeRegressions),
    includeArchitecture: getBooleanField(body.includeArchitecture),
  };

  if (errors.length > 0) {
    return { errors };
  }

  return { value };
};

const parsePromptGenerationRequest = (body: Record<string, unknown>): {
  value?: PromptGenerationRequest;
  errors?: ApiErrorDetail[];
} => {
  const errors: ApiErrorDetail[] = [];
  const value: PromptGenerationRequest = {
    contextPackId: typeof body.contextPackId === "string" ? body.contextPackId : undefined,
    targetTool: typeof body.targetTool === "string" ? body.targetTool : undefined,
    persona: typeof body.persona === "string" ? body.persona : undefined,
    objective: typeof body.objective === "string" ? body.objective : undefined,
    expectedOutput: typeof body.expectedOutput === "string" ? body.expectedOutput : undefined,
  };

  if (!value.contextPackId?.trim()) {
    errors.push({
      field: "contextPackId",
      message: "contextPackId is required for prompt generation.",
      code: "MISSING_CONTEXT_PACK_ID",
    });
  }
  if (!value.objective?.trim()) {
    errors.push({
      field: "objective",
      message: "objective should be a short non-empty string.",
      code: "INVALID_OBJECTIVE",
    });
  }

  if (errors.length > 0) {
    return { errors };
  }

  return { value };
};

const parseBuildCreateRequest = (body: Record<string, unknown>): ApiErrorDetail[] => {
  const errors: ApiErrorDetail[] = [];

  const goal = typeof body.goal === "string" ? body.goal.trim() : undefined;
  const validationResult = typeof body.validationResult === "string" ? body.validationResult.trim() : undefined;
  const agent = typeof body.agent === "string" ? body.agent.trim() : undefined;
  const contextPackId = typeof body.contextPackId === "string" ? body.contextPackId.trim() : undefined;
  const promptId = typeof body.promptId === "string" ? body.promptId.trim() : undefined;
  const filesChanged = Array.isArray(body.filesChanged) ? body.filesChanged.filter((entry): entry is string => typeof entry === "string") : [];
  const lessonsLearned = Array.isArray(body.lessonsLearned) ? body.lessonsLearned.filter((entry): entry is string => typeof entry === "string") : [];
  const linkedFeatureIds = Array.isArray(body.linkedFeatureIds)
    ? body.linkedFeatureIds.filter((entry): entry is string => typeof entry === "string")
    : [];

  if (!goal) {
    errors.push({ field: "goal", message: "goal is required.", code: "REQUIRED_GOAL" });
  }
  if (agent && !["codex", "claude", "gpt", "cursor", "manual"].includes(agent.toLowerCase())) {
    errors.push({ field: "agent", message: "agent must be one of codex, claude, gpt, cursor, manual.", code: "INVALID_AGENT" });
  }
  if (validationResult && !["pass", "warning", "fail"].includes(validationResult)) {
    errors.push({ field: "validationResult", message: "validationResult must be pass, warning or fail.", code: "INVALID_VALIDATION_RESULT" });
  }
  if (contextPackId && contextPackId.length < 3) {
    errors.push({ field: "contextPackId", message: "contextPackId must be at least 3 characters.", code: "INVALID_CONTEXT_PACK_ID" });
  }
  if (promptId && promptId.length < 2) {
    errors.push({ field: "promptId", message: "promptId must be at least 2 characters.", code: "INVALID_PROMPT_ID" });
  }

  if (errors.length > 0) return errors;

  return [];
};

const parseRegressionCreateRequest = (body: Record<string, unknown>): ApiErrorDetail[] => {
  const errors: ApiErrorDetail[] = [];
  const title = typeof body.title === "string" ? body.title.trim() : undefined;
  const affectedFeatureIds = Array.isArray(body.affectedFeatureIds)
    ? body.affectedFeatureIds.filter((entry): entry is string => typeof entry === "string")
    : [];
  const severity = typeof body.severity === "string" ? body.severity.trim() : undefined;
  const typicalCause = typeof body.typicalCause === "string" ? body.typicalCause.trim() : undefined;

  if (!title) {
    errors.push({ field: "title", message: "title is required.", code: "REQUIRED_TITLE" });
  }
  if (affectedFeatureIds.length > 0 && affectedFeatureIds.some((entry) => entry.trim().length < 1)) {
    errors.push({ field: "affectedFeatureIds", message: "affectedFeatureIds may only contain non-empty values.", code: "INVALID_FEATURE_ID" });
  }
  if (severity && !["low", "medium", "high", "critical"].includes(severity.toLowerCase())) {
    errors.push({ field: "severity", message: "severity must be low, medium, high, or critical.", code: "INVALID_SEVERITY" });
  }
  if (typicalCause && typicalCause.length > 600) {
    errors.push({ field: "typicalCause", message: "typicalCause is too long.", code: "INVALID_TYPICAL_CAUSE" });
  }

  return errors;
};

const parseRegressionConvertRequest = (body: Record<string, unknown>): ApiErrorDetail[] => {
  const errors: ApiErrorDetail[] = [];
  const severity = typeof body.severity === "string" ? body.severity.trim().toLowerCase() : undefined;
  if (severity && !["important", "critical", "do_not_break"].includes(severity)) {
    errors.push({ field: "severity", message: "severity must be important, critical, or do_not_break.", code: "INVALID_SEVERITY" });
  }
  return errors;
};

const parseSnapshotCreateRequest = (body: Record<string, unknown>): ApiErrorDetail[] => {
  const errors: ApiErrorDetail[] = [];
  const sourceRun = typeof body.sourceRun === "string" ? body.sourceRun.trim() : undefined;
  const summary = typeof body.summary === "string" ? body.summary.trim() : undefined;
  if (sourceRun && !["manual", "import-analysis", "check-run", "build"].includes(sourceRun)) {
    errors.push({ field: "sourceRun", message: "sourceRun must be manual, import-analysis, check-run, or build.", code: "INVALID_SOURCE_RUN" });
  }
  if (summary && summary.length > 250) {
    errors.push({ field: "summary", message: "summary must be 250 chars or fewer.", code: "INVALID_SUMMARY" });
  }
  return errors;
};

const parseSnapshotCompareRequest = (body: Record<string, unknown>): ApiErrorDetail[] => {
  const errors: ApiErrorDetail[] = [];
  const baseSnapshotId = typeof body.baseSnapshotId === "string" ? body.baseSnapshotId.trim() : "";
  const targetSnapshotId = typeof body.targetSnapshotId === "string" ? body.targetSnapshotId.trim() : "";

  if (!baseSnapshotId) {
    errors.push({ field: "baseSnapshotId", message: "baseSnapshotId is required.", code: "MISSING_BASE_SNAPSHOT_ID" });
  }
  if (!targetSnapshotId) {
    errors.push({ field: "targetSnapshotId", message: "targetSnapshotId is required.", code: "MISSING_TARGET_SNAPSHOT_ID" });
  }
  if (baseSnapshotId && targetSnapshotId && baseSnapshotId === targetSnapshotId) {
    errors.push({ field: "targetSnapshotId", message: "baseSnapshotId and targetSnapshotId must be different.", code: "INVALID_COMPARE_PAIR" });
  }

  return errors;
};

const parseInsightFilters = (searchParams: URLSearchParams): InsightFilters => {
  const rawCategory = searchParams.get("category");
  const rawReviewed = searchParams.get("reviewed");
  const rawStatus = searchParams.get("status");
  const rawSeverity = searchParams.get("severity");
  const rawConfidence = searchParams.get("confidence");
  const rawRoute = searchParams.get("route");

  const category = rawCategory
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const route = rawRoute
    ?.split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  const status = rawStatus
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const severity = rawSeverity
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const reviewed = parseBooleanParam(rawReviewed);
  return {
    category: category?.length ? category : undefined,
    reviewed,
    route,
    status: status?.length ? status : undefined,
    severity: severity?.length ? severity : undefined,
    confidence: rawConfidence ? Number.parseInt(rawConfidence, 10) : undefined,
  };
};

const parseKnowledgeFilters = (searchParams: URLSearchParams): KnowledgeFilters => {
  const rawCategory = searchParams.get("category");
  const rawSource = searchParams.get("source");
  const rawTag = searchParams.get("tag");
  const rawFeatureId = searchParams.get("featureId");

  const category = rawCategory
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const source = rawSource
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const tag = rawTag
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  return {
    category: category?.length ? category : undefined,
    source: source?.length ? source : undefined,
    tag: tag?.length ? tag : undefined,
    featureId: rawFeatureId?.trim(),
  };
};

const parseMemoryRuleFilters = (searchParams: URLSearchParams): MemoryRuleFilters => {
  const rawCategory = searchParams.get("category");
  const rawScope = searchParams.get("scope");
  const rawImpact = searchParams.get("impact");
  const rawStatus = searchParams.get("status");
  const rawSeverity = searchParams.get("severity");
  const rawFeatureId = searchParams.get("featureId");
  const rawIncludeInContextPacks = searchParams.get("includeInContextPacks");

  const category = rawCategory
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const scope = rawScope
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const impact = rawImpact
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const status = rawStatus
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  const severity = rawSeverity
    ?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  const includeInContextPacks = parseBooleanParam(rawIncludeInContextPacks);

  return {
    category: category?.length ? category : undefined,
    scope: scope?.length ? scope : undefined,
    impact: impact?.length ? impact : undefined,
    status: status?.length ? status : undefined,
    severity: severity?.length ? severity : undefined,
    featureId: rawFeatureId ? rawFeatureId : undefined,
    includeInContextPacks,
  };
};

const parseRelationshipFilters = (searchParams: URLSearchParams): RelationshipFilters => {
  const rawType = searchParams.get("type");
  const rawSource = searchParams.get("source");
  const rawFrom = searchParams.get("from");
  const rawTo = searchParams.get("to");
  const featureId = searchParams.get("featureId") ?? undefined;
  const rawStrength = searchParams.get("strength");
  const rawMinStrength = searchParams.get("minStrength");
  const rawMaxStrength = searchParams.get("maxStrength");
  const rawConfidence = searchParams.get("confidence");
  const rawMinConfidence = searchParams.get("minConfidence");
  const rawMaxConfidence = searchParams.get("maxConfidence");

  const type = rawType?.split(",").map((entry) => entry.trim().toLowerCase()).filter(Boolean);
  const source = rawSource?.split(",").map((entry) => entry.trim().toLowerCase()).filter(Boolean);
  const from = rawFrom?.trim();
  const to = rawTo?.trim();

  const strength = rawStrength ? Number.parseInt(rawStrength, 10) : undefined;
  const minStrength = rawMinStrength ? Number.parseInt(rawMinStrength, 10) : undefined;
  const maxStrength = rawMaxStrength ? Number.parseInt(rawMaxStrength, 10) : undefined;
  const confidence = rawConfidence ? Number.parseInt(rawConfidence, 10) : undefined;
  const minConfidence = rawMinConfidence ? Number.parseInt(rawMinConfidence, 10) : undefined;
  const maxConfidence = rawMaxConfidence ? Number.parseInt(rawMaxConfidence, 10) : undefined;

  return {
    type: type?.length ? type : undefined,
    source: source?.length ? source : undefined,
    from: from || undefined,
    to: to || undefined,
    featureId,
    strength: Number.isNaN(strength as number) ? undefined : strength,
    confidence: Number.isNaN(confidence as number) ? undefined : confidence,
    minStrength: Number.isNaN(minStrength as number) ? undefined : minStrength,
    maxStrength: Number.isNaN(maxStrength as number) ? undefined : maxStrength,
    minConfidence: Number.isNaN(minConfidence as number) ? undefined : minConfidence,
    maxConfidence: Number.isNaN(maxConfidence as number) ? undefined : maxConfidence,
  };
};

const parseInsightReviewAction = (body: Record<string, unknown>): {
  action?: InsightReviewAction;
  errors?: ApiErrorDetail[];
} => {
  const actionRaw = body.action;
  if (typeof actionRaw !== "string") {
    return {
      errors: [
        { field: "action", message: "action must be one of accept, reject, or ignore.", code: "REQUIRED_ACTION" },
      ],
    };
  }

  const action = actionRaw.toLowerCase() as InsightReviewAction;
  if (!["accept", "reject", "ignore"].includes(action)) {
    return {
      errors: [{ field: "action", message: "action must be one of accept, reject, or ignore.", code: "REVIEW_ACTION_INVALID" }],
    };
  }

  return { action };
};

const parseKnowledgeCreateRequest = (body: Record<string, unknown>): ApiErrorDetail[] => {
  const errors: ApiErrorDetail[] = [];
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const summary = typeof body.summary === "string" ? body.summary.trim() : "";
  const content = typeof body.content === "string" ? body.content.trim() : "";
  const category = typeof body.category === "string" ? body.category.trim().toLowerCase() : "";
  const confidence = typeof body.confidence === "number" ? body.confidence : undefined;
  const source = typeof body.source === "string" ? body.source.trim() : "";
  const resolvedSummary = summary || content;
  const mappedCategory = mapKnowledgeCategory(category);

  if (!title) {
    errors.push({ field: "title", message: "title is required.", code: "REQUIRED_TITLE" });
  }
  if (!resolvedSummary) {
    errors.push({ field: "summary", message: "summary is required.", code: "REQUIRED_SUMMARY" });
  }
  if (category && !mappedCategory) {
    errors.push({
      field: "category",
      message: "category must be architecture, known pitfalls, lessons learned, historical context, integration notes, or AI notes.",
      code: "INVALID_CATEGORY",
    });
  }
  if (typeof confidence === "number" && (confidence < 0 || confidence > 100)) {
    errors.push({ field: "confidence", message: "confidence must be between 0 and 100.", code: "INVALID_CONFIDENCE" });
  }
  if (source.length > 120) {
    errors.push({ field: "source", message: "source must be 120 characters or fewer.", code: "INVALID_SOURCE" });
  }

  return errors;
};

const parseKnowledgeUpdateRequest = (body: Record<string, unknown>): ApiErrorDetail[] => {
  const errors: ApiErrorDetail[] = [];
  const hasMutableField =
    typeof body.title === "string" ||
    typeof body.summary === "string" ||
    typeof body.content === "string" ||
    Array.isArray(body.tags) ||
    typeof body.category === "string" ||
    typeof body.confidence === "number" ||
    typeof body.source === "string" ||
    Array.isArray(body.relatedFeatureIds) ||
    Array.isArray(body.relatedContextPackIds) ||
    Array.isArray(body.includeInContextPacks);

  const hasNoMutableField =
    !hasMutableField;

  if (hasNoMutableField) {
    errors.push({ field: "payload", message: "No valid knowledge fields provided.", code: "EMPTY_UPDATE" });
  }

  const category = typeof body.category === "string" ? mapKnowledgeCategory(body.category) : undefined;
  const confidence = typeof body.confidence === "number" ? body.confidence : undefined;

  if (typeof body.confidence !== "undefined" && (typeof confidence !== "number" || confidence < 0 || confidence > 100)) {
    errors.push({ field: "confidence", message: "confidence must be between 0 and 100.", code: "INVALID_CONFIDENCE" });
  }
  if (category) {
    (body as Record<string, unknown>).category = category;
  }
  if (typeof body.source === "string" && body.source.length > 120) {
    errors.push({ field: "source", message: "source must be 120 characters or fewer.", code: "INVALID_SOURCE" });
  }
  if (typeof body.content === "string" && !("summary" in body)) {
    if (typeof body.summary !== "string") {
      (body as Record<string, unknown>).summary = body.content;
    }
  }

  return errors;
};

const parseMemoryRuleCreateRequest = (body: Record<string, unknown>): ApiErrorDetail[] => {
  const errors: ApiErrorDetail[] = [];
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const category = typeof body.category === "string" ? body.category.trim() : "";
  const scope = typeof body.scope === "string" ? body.scope.trim().toLowerCase() : "";
  const impact = typeof body.impact === "string" ? body.impact.trim().toLowerCase() : "";
  const rule = typeof body.rule === "string" ? body.rule.trim() : "";
  const resolvedDescription = description || rule;
  const severity = typeof body.severity === "string" ? body.severity.trim().toLowerCase() : "";
  const mappedCategory = mapMemoryRuleCategory(category);
  const mappedPriority = mapPriority(typeof body.priority === "string" ? body.priority : "");
  const mappedImpact = mapImpact(impact);
  const mappedStatus = mapStatus(typeof body.status === "string" ? body.status : "");
  const mappedSeverity =
    severity && ["low", "medium", "high", "critical"].includes(severity)
      ? severity
      : undefined;
  const mappedScope = mapMemoryRuleScope(scope);

  if (!resolvedDescription) errors.push({ field: "description", message: "description is required.", code: "REQUIRED_DESCRIPTION" });
  if (!category) {
    (body as Record<string, unknown>).category = "Technical";
  }
  if (category && mappedCategory) {
    (body as Record<string, unknown>).category = mappedCategory;
  }
  if (!scope) {
    (body as Record<string, unknown>).scope = "project";
  }

  if (scope && !mappedScope) {
    errors.push({ field: "scope", message: "scope must be global, project, feature, module, or prompt_only.", code: "INVALID_SCOPE" });
  }
  if (impact && !["visual", "stability", "maintainability", "security"].includes(impact)) {
    errors.push({ field: "impact", message: "impact must be visual, stability, maintainability, or security.", code: "INVALID_IMPACT" });
  }
  if (severity && !["low", "medium", "high", "critical"].includes(severity)) {
    errors.push({ field: "severity", message: "severity must be low, medium, high, or critical.", code: "INVALID_SEVERITY" });
  }
  if (mappedCategory === undefined && category) {
    errors.push({ field: "category", message: "category must be UX, Technical, Architecture, or Do Not Break.", code: "INVALID_CATEGORY" });
  }
  if (typeof body.includeInContextPacks !== "undefined" && !Array.isArray(body.includeInContextPacks)) {
    errors.push({ field: "includeInContextPacks", message: "includeInContextPacks must be an array.", code: "INVALID_CONTEXT_PACK_IDS" });
  }
  if (typeof body.linkedFeatureIds !== "undefined" && !Array.isArray(body.linkedFeatureIds)) {
    errors.push({ field: "linkedFeatureIds", message: "linkedFeatureIds must be an array.", code: "INVALID_FEATURE_IDS" });
  }

  if (mappedCategory) {
    (body as Record<string, unknown>).category = mappedCategory;
  }
  if (mappedScope) {
    (body as Record<string, unknown>).scope = mappedScope;
  }
  if (mappedPriority) {
    (body as Record<string, unknown>).priority = mappedPriority;
  }
  if (mappedImpact) {
    (body as Record<string, unknown>).impact = mappedImpact;
  }
  if (mappedStatus) {
    (body as Record<string, unknown>).status = mappedStatus;
  }
  if (mappedSeverity) {
    (body as Record<string, unknown>).severity = mappedSeverity;
  }
  if (!("description" in body) && resolvedDescription) {
    (body as Record<string, unknown>).description = resolvedDescription;
  }

  return errors;
};

const parseMemoryRuleUpdateRequest = (body: Record<string, unknown>): ApiErrorDetail[] => {
  const errors: ApiErrorDetail[] = [];
  const hasMutableField =
    typeof body.title === "string" ||
    typeof body.description === "string" ||
    typeof body.rule === "string" ||
    typeof body.category === "string" ||
    typeof body.scope === "string" ||
    typeof body.priority === "string" ||
    typeof body.status === "string" ||
    typeof body.impact === "string" ||
    typeof body.severity === "string" ||
    Array.isArray(body.linkedFeatureIds) ||
    Array.isArray(body.includeInContextPacks);

  const rule = typeof body.rule === "string" ? body.rule.trim() : "";

  if (
    !hasMutableField
  ) {
    errors.push({ field: "payload", message: "No valid memory rule fields provided.", code: "EMPTY_UPDATE" });
  }

  if (typeof body.category === "string") {
    const mappedCategory = mapMemoryRuleCategory(body.category);
    if (!mappedCategory) {
      errors.push({ field: "category", message: "category must be UX, Technical, Architecture, or Do Not Break.", code: "INVALID_CATEGORY" });
    } else {
      (body as Record<string, unknown>).category = mappedCategory;
    }
  }
  const severity = typeof body.severity === "string" ? body.severity.trim().toLowerCase() : "";
  const status = typeof body.status === "string" ? body.status.trim().toLowerCase() : "";
  const impact = typeof body.impact === "string" ? body.impact.trim().toLowerCase() : "";
  const scope = typeof body.scope === "string" ? body.scope.trim().toLowerCase() : "";
  const mappedSeverity = ["low", "medium", "high", "critical"].includes(severity) ? severity : undefined;
  const mappedStatus = mapStatus(status);
  const mappedImpact = mapImpact(impact);
  const mappedScope = mapMemoryRuleScope(scope);
  const mappedPriority = mapPriority(typeof body.priority === "string" ? body.priority : "");

  if (severity && !["low", "medium", "high", "critical"].includes(severity)) {
    errors.push({ field: "severity", message: "severity must be low, medium, high, or critical.", code: "INVALID_SEVERITY" });
  }
  if (status && !["verified", "pending"].includes(status)) {
    errors.push({ field: "status", message: "status must be Verified or Pending.", code: "INVALID_STATUS" });
  }
  if (impact && !["visual", "stability", "maintainability", "security"].includes(impact)) {
    errors.push({ field: "impact", message: "impact must be visual, stability, maintainability, or security.", code: "INVALID_IMPACT" });
  }
  if (scope && !mappedScope) {
    errors.push({ field: "scope", message: "scope must be global, project, feature, module, or prompt_only.", code: "INVALID_SCOPE" });
  }
  if (typeof body.rule === "string" && !("description" in body)) {
    (body as Record<string, unknown>).description = rule;
  }
  if (mappedSeverity) {
    (body as Record<string, unknown>).severity = mappedSeverity;
  }
  if (mappedStatus) {
    (body as Record<string, unknown>).status = mappedStatus;
  }
  if (mappedImpact) {
    (body as Record<string, unknown>).impact = mappedImpact;
  }
  if (mappedScope) {
    (body as Record<string, unknown>).scope = mappedScope;
  }
  if (mappedPriority) {
    (body as Record<string, unknown>).priority = mappedPriority;
  }

  return errors;
};

const parseRelationshipCreateRequest = (body: Record<string, unknown>): ApiErrorDetail[] => {
  const errors: ApiErrorDetail[] = [];
  const from = typeof body.from === "string" ? body.from.trim() : "";
  const to = typeof body.to === "string" ? body.to.trim() : "";
  const type = typeof body.type === "string" ? body.type.trim().toLowerCase() : "";
  const rationale = typeof body.rationale === "string" ? body.rationale.trim() : "";
  const source = typeof body.source === "string" ? body.source.trim().toLowerCase() : "";
  const strengthValue = typeof body.strength === "number" ? body.strength : undefined;
  const confidenceValue = typeof body.confidence === "number" ? body.confidence : undefined;

  if (!from) errors.push({ field: "from", message: "from is required.", code: "REQUIRED_FROM" });
  if (!to) errors.push({ field: "to", message: "to is required.", code: "REQUIRED_TO" });
  if (from && to && from === to) {
    errors.push({ field: "to", message: "from and to must be different entity IDs.", code: "INVALID_RELATIONSHIP_LOOP" });
  }
  if (!type) {
    errors.push({ field: "type", message: "type is required.", code: "REQUIRED_TYPE" });
  }
  if (type && !["depends_on", "conflicts_with", "duplicates", "supersedes", "belongs_to", "implements", "references"].includes(type)) {
    errors.push({ field: "type", message: "type must be a known relationship type.", code: "INVALID_TYPE" });
  }
  if (!rationale) errors.push({ field: "rationale", message: "rationale is required.", code: "REQUIRED_RATIONALE" });
  if (strengthValue === undefined || !Number.isInteger(strengthValue) || strengthValue < 1 || strengthValue > 5) {
    errors.push({ field: "strength", message: "strength must be an integer from 1 to 5.", code: "INVALID_STRENGTH" });
  }
  if (source && !["architecture", "import", "review-board", "user"].includes(source)) {
    errors.push({ field: "source", message: "source must be architecture, import, review-board, or user.", code: "INVALID_SOURCE" });
  }
  if (confidenceValue !== undefined && (confidenceValue < 1 || confidenceValue > 5)) {
    errors.push({ field: "confidence", message: "confidence must be between 1 and 5.", code: "INVALID_CONFIDENCE" });
  }

  return errors;
};

const mapSourceTypeToGeneratedBy = (sourceType: ContextPackCreateRequest["sourceType"]): ContextPack["generatedBy"] => {
  if (sourceType === "check") return "check-run";
  if (sourceType === "manual") return "manual";
  return "user";
};

const createContextPackTitle = (projectName: string, sourceType: ContextPackCreateRequest["sourceType"]) => {
  const capitalized = {
    workspace: "Workspace",
    focus_area: "Focus Area",
    feature: "Feature",
    check: "Check",
    manual: "Manual",
  };
  return `${projectName} ${capitalized[sourceType]} Context Pack`;
};

const resolveContextPackCategory = (sourceType: ContextPackCreateRequest["sourceType"]): ContextPack["category"] => {
  if (sourceType === "feature") return "feature";
  if (sourceType === "check") return "risk";
  if (sourceType === "focus_area") return "architecture";
  if (sourceType === "manual") return "quality";
  return "architecture";
};

const pickPromptSummaryLines = (pack: ContextPack) => [
  `Context Pack: ${pack.title}`,
  `Scope: ${pack.category}`,
  `DNA revision: ${pack.dna.revision}`,
  `Trust level: ${pack.trust.approvalState}/${pack.trust.confidence}`,
];

const buildGeneratedContextPack = (
  project: Project,
  featureList: Feature[],
  projectEvidence: EvidenceItem[],
  request: ContextPackCreateRequest,
): ContextPack => {
  const selectedFeatures =
    request.sourceType === "feature" && request.sourceId
      ? featureList.filter((feature) => feature.id === request.sourceId)
      : featureList;

  const selectedEvidence =
    request.sourceType === "feature" && request.sourceId
      ? projectEvidence.filter((entry) => entry.linkedEntity.type === "feature" && entry.linkedEntity.id === request.sourceId)
      : request.sourceType === "check" && request.sourceId
        ? projectEvidence.filter((entry) => entry.linkedEntity.type === "check" && entry.linkedEntity.id === request.sourceId)
        : projectEvidence;

  const includeFeatures = request.includeFeatures !== false;
  const includeEvidence = request.includeEvidence !== false;
  const includeMemoryRules = request.includeMemoryRules !== false;
  const includeRisks = request.includeRisks !== false;
  const includeArchitecture = request.includeArchitecture !== false;

  const featureIds = includeFeatures ? selectedFeatures.map((feature) => feature.id) : [];
  const bugIds = includeFeatures ? selectedFeatures.flatMap((feature) => feature.bugs.map((bug) => bug.id)) : [];
  const taskIds = includeFeatures ? selectedFeatures.flatMap((feature) => feature.tasks.map((task) => task.id)) : [];
  const decisionIds = includeFeatures ? selectedFeatures.flatMap((feature) => feature.decisions.map((decision) => decision.id)) : [];
  const memoryRuleIds = includeMemoryRules ? (project.memoryRules?.map((rule) => rule.id) ?? []) : [];
  const evidence: EvidenceRef[] = includeEvidence
    ? selectedEvidence.filter((entry) => ["artifact", "import", "check", "analysis", "decision"].includes(entry.type)).map((entry) => ({
        id: entry.id,
        type: entry.type as EvidenceRef["type"],
        refId: entry.linkedEntity.id,
        label: entry.linkedEntity.label,
      }))
    : [];
  const risks = includeRisks
    ? project.memoryRules?.map((rule) => rule.description).slice(0, 3) ?? []
    : [];
  const architectureNotes = includeArchitecture
    ? [
        `Project DNA: ${project.dna.vision}`,
        `Primary focus areas: ${project.domain}`,
        `Current status: ${project.status}`,
      ]
    : [];

  const generatedAt = now();

  return {
    id: `cp-${project.id}-${request.sourceType}-${contextPackCreateCounter++}`,
    projectId: project.id,
    title: request.title?.trim() || createContextPackTitle(project.name, request.sourceType),
    category: resolveContextPackCategory(request.sourceType),
    dna: clone(project.dna),
    summary: `Created from project ${project.name} via ${request.sourceType} context source. DNA is always included.`,
    assumptions: [
      `Source type selected: ${request.sourceType}`,
      `Build from project feature map: ${request.sourceId ?? "full project"}`,
    ],
    constraints: [`Generated by mock endpoint (${request.sourceType} scope)`, `Generated at: ${generatedAt}`],
    evidence,
    featureIds,
    bugIds,
    taskIds,
    decisionIds,
    memoryRuleIds,
    architectureNotes,
    signals: ["context-pack-created-mock", "deterministic-mock", "no-ai"],
    risks,
    currentFocus: {
      id: `focus-${project.id}`,
      title: `${project.name} default focus`,
      purpose: "execution",
    },
    regressions: request.includeRegressions ? ["no-regression-data-in-mock"] : [],
    trust: {
      source: "Project Brain mock context pack engine",
      confidence: request.includeArchitecture === false ? Math.max(project.health, 70) : project.health,
      evidence: [
        {
          id: `mock-${project.id}-${contextPackCreateCounter}`,
          type: "artifact",
          refId: project.id,
          label: "Generated context pack",
        },
      ],
      lastChecked: generatedAt,
      approvalState: "pending",
    },
    generatedBy: mapSourceTypeToGeneratedBy(request.sourceType),
    createdAt: generatedAt,
    updatedAt: generatedAt,
  };
};

const generatePromptText = (
  project: Project,
  contextPack: ContextPack,
  request: PromptGenerationRequest,
) => {
  const persona = request.persona?.trim() ?? "developer";
  const tool = request.targetTool?.trim() ?? "local_llm";
  const objective = request.objective?.trim() ?? "";

  const contextSummary = pickPromptSummaryLines(contextPack).join("\n");
  const expectedOutput = request.expectedOutput?.trim()
    ? `Expected output shape:\n${request.expectedOutput}`
    : "No explicit output format given.";
  const featureLines = (contextPack.featureIds?.length
    ? contextPack.featureIds
    : []
  )
    .slice(0, 8)
    .map((featureId) => `- ${featureId}`)
    .join("\n");

  return [
    `Generated from context pack ${contextPack.id} (${contextPack.title}).`,
    `Project: ${project.name}.`,
    `Persona: ${persona}. Target tool: ${tool}.`,
    "",
    objective,
    "",
    "Context summary:",
    contextSummary,
    "",
    `Selected features:\n${featureLines || "- No feature list available."}`,
    "",
    expectedOutput,
    "",
    "Constraints:",
    "- Keep generated output deterministic for the same context input.",
    "- Do not invent entities not present in the context pack.",
  ].join("\n");
};

const generatePromptId = () => `prompt-${randomId()}-${promptCounter++}`;

const buildReviewResponse = (
  message: string,
  options: Omit<ReviewMutationResponse, "success" | "message"> = {},
): ReviewMutationResponse => ({
  success: true,
  message,
  ...options,
});

const convertCheckToBug = (project: Project, check: CheckItem): { createdId: string; updateLabel: string } => {
  const features = getProjectFeatures(project);
  const feature = features[0];
  if (!feature) {
    throw new Error("No feature available for bug conversion.");
  }

  const bug: Bug = {
    id: `mock-bug-${randomId()}-${checkConvertCounter++}`,
    title: check.title,
    priority: "Medium",
    status: "Open",
    reporter: "mock-check-conversion",
    feature: feature.id,
  };
  feature.bugs = [bug, ...feature.bugs];
  return { createdId: bug.id, updateLabel: `Feature ${feature.id}` };
};

const convertCheckToTask = (project: Project, check: CheckItem): { createdId: string; updateLabel: string } => {
  const features = getProjectFeatures(project);
  const feature = features[0];
  if (!feature) {
    throw new Error("No feature available for task conversion.");
  }

  const task: Task = {
    id: `mock-task-${randomId()}-${checkConvertCounter++}`,
    title: check.title,
    priority: "Medium",
    status: "Todo",
    dueDate: now(),
    feature: feature.id,
  };
  feature.tasks = [task, ...feature.tasks];
  return { createdId: task.id, updateLabel: `Feature ${feature.id}` };
};

const convertCheckToDecision = (project: Project, check: CheckItem): { createdId: string; updateLabel: string } => {
  const features = getProjectFeatures(project);
  const feature = features[0];
  if (!feature) {
    throw new Error("No feature available for decision conversion.");
  }

  const decision: Decision = {
    id: `mock-decision-${randomId()}-${checkConvertCounter++}`,
    title: check.title,
    author: "mock-check-conversion",
    date: now(),
    status: "Accepted",
    context: check.detail,
    feature: feature.id,
  };
  feature.decisions = [decision, ...feature.decisions];
  return { createdId: decision.id, updateLabel: `Feature ${feature.id}` };
};

const convertCheckToMemoryRule = (project: Project, check: CheckItem): { createdId: string; updateLabel: string } => {
  const existingRule = project.memoryRules?.[0];
  const rule: MemoryRule = {
    scope: "project",
    id: `mock-rule-${randomId()}-${checkConvertCounter++}`,
    category: "Technical",
    title: check.title,
    description: check.detail,
    priority: existingRule?.priority ?? "High",
    status: "Pending",
    impact: existingRule?.impact ?? "Maintainability",
    linkedFeatureIds: check.linkedFeatureIds ?? [],
    includeInContextPacks: check.linkedContextPackIds ?? [],
  };
  project.memoryRules = [...(project.memoryRules ?? []), rule];
  return { createdId: rule.id, updateLabel: `project ${project.id}` };
};

const applyCheckReview = (projectId: string, checkId: string, action: ReviewAction, targetEntityId?: string): ReviewMutationResponse => {
  const project = state.projects.find((entry) => entry.id === projectId);
  if (!project) {
    throw new Error("PROJECT_NOT_FOUND");
  }
  const check = getProjectChecks(projectId).find((entry) => entry.id === checkId);
  if (!check) {
    throw new Error("CHECK_NOT_FOUND");
  }

  if (action === "accept") {
    check.status = "resolved";
    check.trust.approvalState = "approved";
  }
  if (action === "reject") {
    check.status = "open";
    check.trust.approvalState = "rejected";
  }
  if (action === "ignore") {
    check.status = "in_progress";
    check.trust.approvalState = "pending";
  }
  if (action === "merge") {
    if (!targetEntityId) {
      throw new Error("MERGE_TARGET_MISSING");
    }
    check.status = "resolved";
    check.trust.approvalState = "approved";
  }

  return buildReviewResponse(`Check ${check.id} review action ${action} applied.`, {
    updatedEntityId: check.id,
    affectedEntities: targetEntityId ? [check.id, targetEntityId] : [check.id],
  });
};

export const createB1ReadApiMiddleware = (): B1ApiMiddleware => {
  return async (req, res, next) => {
    if (!req.url || !req.method) {
      next();
      return;
    }

    const parsed = new URL(req.url, "http://projectbrain.internal");
    if (!parsed.pathname.toLowerCase().startsWith("/api")) {
      next();
      return;
    }

    const segments = parsed.pathname.split("?")[0]?.split("/").filter(Boolean) ?? [];
    if (segments.length === 0 || segments[0] !== "api") {
      next();
      return;
    }

    if (segments[1] !== "projects") {
      next();
      return;
    }

    const method = req.method.toUpperCase();
    const projectId = segments[2];
    const third = segments[3];
    const fourth = segments[4];
    const fifth = segments[5];

    try {
      if (method === "GET" && segments.length === 2) {
        sendSuccess(res, clone(state.projects));
        return;
      }

      if (!projectId) {
        sendError(res, 400, "BAD_REQUEST", "projectId is required.");
        return;
      }

      const project = getProject(projectId);
      if (!project) {
        sendError(res, 404, "PROJECT_NOT_FOUND", `Project not found: ${projectId}`);
        return;
      }

      if (method === "GET" && segments.length === 3) {
        sendSuccess(res, clone(project));
        return;
      }

      const featureList = getProjectFeatures(project);
      const featureIds = new Set(featureList.map((feature) => feature.id));
      const projectEvidence = getEvidenceForProject(projectId, featureIds);
      const evidenceByFeature = createEvidenceIndexForProject(projectEvidence);

      if (method === "GET" && segments.length === 4 && third === "workspace") {
        sendSuccess(res, getProjectWorkspace(project));
        return;
      }

      if (method === "GET" && segments.length === 4 && third === "dna") {
        sendSuccess(res, clone(project.dna));
        return;
      }

      if (method === "GET" && segments.length === 4 && third === "feature-groups") {
        sendSuccess(res, clone(project.featureGroups));
        return;
      }

      if (method === "GET" && segments.length === 4 && third === "features") {
        const pagination = parseListQuery(parsed.searchParams);
        const filters = parseFeatureFilters(parsed.searchParams);

        const filtered = featureList.filter((feature) => {
          if (filters.status?.length) {
            const statusMatch = filters.status.includes(feature.status.toLowerCase());
            if (!statusMatch) return false;
          }

          if (typeof filters.confidence === "number" && !Number.isNaN(filters.confidence)) {
            if (feature.confidence !== filters.confidence) return false;
          }

          if (typeof filters.hasEvidence === "boolean") {
            const hasEvidence = (evidenceByFeature.get(feature.id) ?? []).length > 0;
            if (hasEvidence !== filters.hasEvidence) return false;
          }

          return true;
        });

        const response = buildPaginatedList<Feature>(
          clone(filtered),
          pagination,
          {
            status: filters.status,
            confidence: filters.confidence,
            hasEvidence: filters.hasEvidence,
          },
        );
        sendSuccess(res, response);
        return;
      }

      if (method === "GET" && segments.length === 4 && third === "evidence") {
        const pagination = parseListQuery(parsed.searchParams);
        const filters = parseEvidenceFilters(parsed.searchParams);

        const filtered = projectEvidence.filter((entry) => {
          if (filters.type?.length) {
            if (!filters.type.includes(entry.type.toLowerCase())) return false;
          }
          if (filters.featureId) {
            if (entry.linkedEntity.type !== "feature" || entry.linkedEntity.id !== filters.featureId) return false;
          }
          return true;
        });

        const response = buildPaginatedList<EvidenceItem>(
          clone(filtered),
          pagination,
          {
            type: filters.type,
            featureId: filters.featureId,
          },
        );

        sendSuccess(res, response);
        return;
      }

      if (method === "GET" && segments.length === 5 && third === "features" && fourth) {
        const feature = featureList.find((entry) => entry.id === fourth);
        if (!feature) {
          sendError(res, 404, "FEATURE_NOT_FOUND", `Feature not found: ${fourth}`);
          return;
        }

        sendSuccess(res, clone(feature));
        return;
      }

      if (
        method === "GET" &&
        segments.length === 6 &&
        third === "features" &&
        fifth === "evidence"
      ) {
        const featureId = fourth;
        const feature = featureList.find((entry) => entry.id === featureId);
        if (!feature) {
          sendError(res, 404, "FEATURE_NOT_FOUND", `Feature not found: ${featureId}`);
          return;
        }

        const featureEvidence = evidenceByFeature.get(feature.id) ?? [];
        sendSuccess(res, clone(featureEvidence));
        return;
      }

      if (method === "GET" && segments.length === 5 && third === "evidence" && fourth) {
        const evidence = projectEvidence.find((entry) => entry.id === fourth);
        if (!evidence) {
          sendError(res, 404, "EVIDENCE_NOT_FOUND", `Evidence not found: ${fourth}`);
          return;
        }

        sendSuccess(res, clone(evidence));
        return;
      }

      if (method === "GET" && segments.length === 4 && third === "checks") {
        const pagination = parseListQuery(parsed.searchParams);
        const filters = parseCheckFilters(parsed.searchParams);

        const checksForProject = getProjectChecks(projectId);
        const filtered = checksForProject.filter((entry) => {
          if (filters.status?.length && !filters.status.includes(entry.status)) return false;
          if (filters.severity?.length && !filters.severity.includes(entry.severity)) return false;
          if (filters.source?.length && !filters.source.includes(entry.pipelineStage)) return false;
          if (filters.category?.length && !filters.category.includes(entry.category)) return false;
          if (typeof filters.confidence === "number" && !Number.isNaN(filters.confidence)) {
            if (entry.trust.confidence !== filters.confidence) return false;
          }
          if (filters.approvalState?.length && !filters.approvalState.includes(entry.trust.approvalState)) return false;
          return true;
        });

        const response = buildPaginatedList<CheckItem>(
          clone(filtered),
          pagination,
          {
            status: filters.status,
            severity: filters.severity,
            source: filters.source,
            category: filters.category,
            confidence: filters.confidence,
            approvalState: filters.approvalState,
          },
        );
        sendSuccess(res, response);
        return;
      }

      if (method === "GET" && segments.length === 5 && third === "checks" && fourth) {
        const check = getProjectChecks(projectId).find((entry) => entry.id === fourth);
        if (!check) {
          sendError(res, 404, "CHECK_NOT_FOUND", `Check not found: ${fourth}`);
          return;
        }

        sendSuccess(res, clone(check));
        return;
      }

      if (method === "GET" && segments.length === 4 && third === "review-board") {
        const checksForProject = getProjectChecks(projectId);
        sendSuccess(res, mapChecksToReviewBoard(clone(checksForProject)));
        return;
      }

      if (method === "PATCH" && segments.length === 6 && third === "checks" && fifth === "review") {
        const idempotencyKey = getIdempotencyKey(req);
        if (!idempotencyKey) {
          sendError(res, 400, "IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key header is required for check review.");
          return;
        }

        const body = await readBody(req);
        const action = parseReviewAction(body.action);
        const reason = typeof body.reason === "string" ? body.reason.trim() : undefined;
        const targetEntityId = typeof body.targetEntityId === "string" ? body.targetEntityId.trim() : undefined;

        if (!action) {
          sendError(
            res,
            400,
            "REVIEW_ACTION_INVALID",
            `Invalid review action for check ${fourth}.`,
            [{ field: "action", message: "Action must be one of accept, reject, ignore, merge.", code: "INVALID_ACTION" }],
          );
          return;
        }

        if (action === "merge" && !targetEntityId) {
          sendError(
            res,
            409,
            "REVIEW_ACTION_CONFLICT",
            "merge action requires targetEntityId.",
          );
          return;
        }

        let reviewResponse: ReviewMutationResponse;
        try {
          reviewResponse = withIdempotentResponse(
            req.method ?? method,
            parsed.pathname,
            idempotencyKey,
            () => {
              const response = applyCheckReview(projectId, fourth, action, targetEntityId);
              return buildReviewResponse(
                reason ? `${response.message} Reason: ${reason}` : response.message,
                {
                  createdEntityId: response.createdEntityId,
                  updatedEntityId: fourth,
                  affectedEntities: targetEntityId ? [fourth, targetEntityId] : [fourth],
                },
              );
            },
          );
        } catch (error) {
          if (error instanceof Error && error.message === "CHECK_NOT_FOUND") {
            sendError(res, 404, "CHECK_NOT_FOUND", `Check not found: ${fourth}`);
            return;
          }
          if (error instanceof Error && error.message === "MERGE_TARGET_MISSING") {
            sendError(res, 409, "REVIEW_ACTION_CONFLICT", "merge action requires targetEntityId.");
            return;
          }
          if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
            sendError(res, 404, "PROJECT_NOT_FOUND", `Project not found: ${projectId}`);
            return;
          }

          sendError(res, 500, "CONVERSION_FAILED", "Review mutation failed.");
          return;
        }

        sendSuccess(res, reviewResponse);
        return;
      }

      if (method === "POST" && segments.length === 6 && third === "checks" && fifth === "convert") {
        const idempotencyKey = getIdempotencyKey(req);
        if (!idempotencyKey) {
          sendError(res, 400, "IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key header is required for check conversion.");
          return;
        }

        const body = await readBody(req);
        const target = parseConvertTarget(body.target);
        const title = typeof body.title === "string" ? body.title.trim() : undefined;
        const titleSuffix = title ? `: ${title}` : "";

        if (!target) {
          sendError(
            res,
            400,
            "CONVERT_TARGET_INVALID",
            `Invalid convert target for check ${fourth}.`,
            [{ field: "target", message: "Target must be one of bug, task, memory_rule, decision.", code: "INVALID_TARGET" }],
          );
          return;
        }

        let convertResponse: ReviewMutationResponse;
        try {
          convertResponse = withIdempotentResponse(
            req.method ?? method,
            parsed.pathname,
            idempotencyKey,
            () => {
              const checksForProject = getProjectChecks(projectId);
              const check = checksForProject.find((entry) => entry.id === fourth);
              if (!check) {
                throw new Error("CHECK_NOT_FOUND");
              }

              const checkProject = getProject(projectId);
              if (!checkProject) {
                throw new Error("PROJECT_NOT_FOUND");
              }

              if (target === "bug") {
                const result = convertCheckToBug(checkProject, check);
                return buildReviewResponse(`Converted check ${fourth} to bug ${result.createdId}${titleSuffix}`, {
                  createdEntityId: result.createdId,
                  updatedEntityId: fourth,
                  affectedEntities: [fourth, result.createdId, result.updateLabel],
                });
              }
              if (target === "task") {
                const result = convertCheckToTask(checkProject, check);
                return buildReviewResponse(`Converted check ${fourth} to task ${result.createdId}${titleSuffix}`, {
                  createdEntityId: result.createdId,
                  updatedEntityId: fourth,
                  affectedEntities: [fourth, result.createdId, result.updateLabel],
                });
              }
              if (target === "memory_rule") {
                const result = convertCheckToMemoryRule(checkProject, check);
                return buildReviewResponse(`Converted check ${fourth} to memory rule ${result.createdId}${titleSuffix}`, {
                  createdEntityId: result.createdId,
                  updatedEntityId: fourth,
                  affectedEntities: [fourth, result.createdId, result.updateLabel],
                });
              }
              const result = convertCheckToDecision(checkProject, check);
              return buildReviewResponse(`Converted check ${fourth} to decision ${result.createdId}${titleSuffix}`, {
                createdEntityId: result.createdId,
                updatedEntityId: fourth,
                affectedEntities: [fourth, result.createdId, result.updateLabel],
              });
            },
          );
        } catch (error) {
          if (error instanceof Error && error.message === "CHECK_NOT_FOUND") {
            sendError(res, 404, "CHECK_NOT_FOUND", `Check not found: ${fourth}`);
            return;
          }
          if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
            sendError(res, 404, "PROJECT_NOT_FOUND", `Project not found: ${projectId}`);
            return;
          }
          sendError(res, 409, "CONVERSION_FAILED", "Convert mutation failed.");
          return;
        }

        sendSuccess(res, convertResponse);
        return;
      }

      if (method === "GET" && segments.length === 4 && third === "builds") {
        const pagination = parseListQuery(parsed.searchParams);
        const filters = parseBuildFilters(parsed.searchParams);

        const projectBuilds = getProjectBuilds(projectId).map((entry) => ({
          ...entry,
          featureIds: entry.regressionsIntroduced.flatMap((regression) => regression.linkedFeatureIds),
        }));

        const filtered = projectBuilds.filter((entry) => {
          if (filters.agent?.length && !filters.agent.includes(entry.agent.toLowerCase())) return false;
          if (filters.result?.length && !filters.result.includes(entry.validationResult.toLowerCase())) return false;
          if (filters.status?.length && !filters.status.includes(entry.status.toLowerCase())) return false;
          if (filters.contextPackId?.length) {
            const value = entry.promptContextPackId;
            if (!value || !filters.contextPackId.includes(value)) return false;
          }
          if (filters.featureId?.length) {
            const featureIds = entry.featureIds ?? [];
            const match = filters.featureId.some((filterId) => featureIds.includes(filterId));
            if (!match) return false;
          }

          return true;
        }).map((entry) => {
          const { featureIds, ...rest } = entry;
          return rest;
        });

        sendSuccess(
          res,
          buildPaginatedList<BuildHistoryItem>(filtered, pagination, {
            agent: filters.agent,
            result: filters.result,
            status: filters.status,
            featureId: filters.featureId,
            contextPackId: filters.contextPackId,
          }),
        );
        return;
      }

      if (method === "GET" && segments.length === 5 && third === "builds" && fourth) {
        const build = getProjectBuilds(projectId).find((entry) => entry.id === fourth);
        if (!build) {
          sendError(res, 404, "BUILD_NOT_FOUND", `Build not found: ${fourth}`);
          return;
        }
        sendSuccess(res, clone(build));
        return;
      }

      if (method === "POST" && segments.length === 4 && third === "builds") {
        const idempotencyKey = getIdempotencyKey(req);
        if (!idempotencyKey) {
          sendError(res, 400, "IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key header is required for build creation.");
          return;
        }

        const body = await readBody(req);
        const errors = parseBuildCreateRequest(body);
        if (errors.length > 0) {
          sendError(res, 400, "BUILD_VALIDATION_FAILED", "Build creation request validation failed.", errors);
          return;
        }

        try {
          const created = withIdempotentResponse<BuildHistoryItem>(
            req.method ?? method,
            parsed.pathname,
            idempotencyKey,
            () => {
              const build = buildBuildFromRequest(project, body, featureList);
              state.builds.push(build);
              return build;
            },
          );
          sendSuccess(res, clone(created), 201);
          return;
        } catch {
          sendError(res, 500, "BUILD_VALIDATION_FAILED", "Unable to create build entry.");
          return;
        }
      }

      if (method === "GET" && segments.length === 4 && third === "regressions") {
        const pagination = parseListQuery(parsed.searchParams);
        const filters = parseRegressionFilters(parsed.searchParams);
        const regressionsForProject = getProjectRegressions(projectId).map((entry) => ({
          ...entry,
          severity: getRegressionSeverityFromCounter(entry),
        }));

        const filtered = regressionsForProject.filter((entry) => {
          if (filters.status?.length && !filters.status.includes(entry.status.toLowerCase())) return false;
          if (filters.featureId?.length && !entry.affectedFeatureIds.some((featureId) => filters.featureId?.includes(featureId))) {
            return false;
          }
          if (filters.severity?.length && !filters.severity.includes(entry.severity as string)) return false;

          if (typeof filters.timesOccurredMin === "number" && entry.timesOccurred < filters.timesOccurredMin) return false;
          if (typeof filters.timesOccurredMax === "number" && entry.timesOccurred > filters.timesOccurredMax) return false;

          return true;
        });

        sendSuccess(
          res,
          buildPaginatedList<RegressionMemory & { severity: string }>(filtered, pagination, {
            status: filters.status,
            featureId: filters.featureId,
            severity: filters.severity,
            timesOccurredMin: filters.timesOccurredMin,
            timesOccurredMax: filters.timesOccurredMax,
          }),
        );
        return;
      }

      if (method === "GET" && segments.length === 5 && third === "regressions" && fourth) {
        const regression = getProjectRegressions(projectId).find((entry) => entry.id === fourth);
        if (!regression) {
          sendError(res, 404, "REGRESSION_NOT_FOUND", `Regression not found: ${fourth}`);
          return;
        }
        sendSuccess(res, clone({
          ...regression,
          severity: getRegressionSeverityFromCounter(regression),
        }));
        return;
      }

      if (method === "POST" && segments.length === 4 && third === "regressions") {
        const idempotencyKey = getIdempotencyKey(req);
        if (!idempotencyKey) {
          sendError(
            res,
            400,
            "IDEMPOTENCY_KEY_REQUIRED",
            "Idempotency-Key header is required for regression creation.",
          );
          return;
        }

        const body = await readBody(req);
        const errors = parseRegressionCreateRequest(body);
        if (errors.length > 0) {
          sendError(
            res,
            400,
            "REGRESSION_VALIDATION_FAILED",
            "Regression memory request validation failed.",
            errors,
          );
          return;
        }

        const request: RegressionCreateRequestBody = {
          title: typeof body.title === "string" ? body.title : undefined,
          description: typeof body.description === "string" ? body.description : undefined,
          affectedFeatureIds: Array.isArray(body.affectedFeatureIds)
            ? body.affectedFeatureIds.filter((entry): entry is string => typeof entry === "string")
            : undefined,
          typicalCause: typeof body.typicalCause === "string" ? body.typicalCause : undefined,
          preventionRule: typeof body.preventionRule === "string" ? body.preventionRule : undefined,
          severity: ["low", "medium", "high", "critical"].includes(String(body.severity))
            ? body.severity as RegressionCreateRequestBody["severity"]
            : undefined,
        };

        const created = withIdempotentResponse(
          req.method ?? method,
          parsed.pathname,
          idempotencyKey,
          () => {
            const regression = buildRegressionFromRequest(project, body, featureList, request);
            state.regressions.push(regression);
            return buildReviewResponse(`Regression memory ${regression.id} created.`, {
              createdEntityId: regression.id,
              updatedEntityId: regression.id,
              affectedEntities: [regression.id],
            });
          },
        );

        if (!("createdEntityId" in created)) {
          sendError(res, 500, "CONVERSION_FAILED", "Regression creation failed.");
          return;
        }

        const createdRegression = state.regressions.find((entry) => entry.id === created.createdEntityId);
        if (!createdRegression) {
          sendError(res, 500, "CONVERSION_FAILED", "Regression creation failed.");
          return;
        }

        sendSuccess(res, clone(createdRegression), 201);
        return;
      }

      if (method === "POST" && segments.length === 6 && third === "regressions" && fifth === "convert-to-rule") {
        const idempotencyKey = getIdempotencyKey(req);
        if (!idempotencyKey) {
          sendError(res, 400, "IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key header is required for conversion.");
          return;
        }

        const regression = getProjectRegressions(projectId).find((entry) => entry.id === fourth);
        if (!regression) {
          sendError(res, 404, "REGRESSION_NOT_FOUND", `Regression not found: ${fourth}`);
          return;
        }

        const body = await readBody(req);
        const errors = parseRegressionConvertRequest(body);
        if (errors.length > 0) {
          sendError(res, 400, "CONVERSION_FAILED", "Regression convert request validation failed.", errors);
          return;
        }

        const response = withIdempotentResponse(
          req.method ?? method,
          parsed.pathname,
          idempotencyKey,
          () => {
            const ruleTitle =
              typeof body.ruleTitle === "string" && body.ruleTitle.trim().length > 0
                ? body.ruleTitle.trim()
                : `${regression.title} prevention rule`;
            const normalizedSeverity = typeof body.severity === "string" && ["important", "critical", "do_not_break"].includes(body.severity.toLowerCase())
              ? body.severity.toLowerCase()
              : "important";

            const createdRuleId = `rule-${project.id}-${state.regressions.length + 1}-${regressionConvertCounter++}`;
            const createdRule: MemoryRule = {
              scope: "project",
              id: createdRuleId,
              category: "Technical",
              title: ruleTitle,
              description: `Rule converted from regression ${regression.id}.`,
              priority: "Medium",
              status: "Pending",
              impact: "Maintainability",
              linkedFeatureIds: regression.affectedFeatureIds,
              includeInContextPacks: regression.includeInContextPacks ?? [],
            };
            project.memoryRules = [...(project.memoryRules ?? []), createdRule];
            regression.status = "resolved";
            return buildReviewResponse(`Regression ${fourth} converted to rule ${createdRuleId}.`, {
              createdEntityId: createdRuleId,
              updatedEntityId: fourth,
              affectedEntities: [fourth, createdRuleId],
            });
          },
        );

        const responsePayload = clone(response) as { createdEntityId?: string; updatedEntityId?: string };
        const converted = responsePayload.createdEntityId
          ? project.memoryRules?.find((entry) => entry.id === responsePayload.createdEntityId)
          : undefined;

        sendSuccess(
          res,
          clone({
            ...response,
            conversion: {
              normalizedSeverity:
                typeof body?.severity === "string" ? body.severity.toLowerCase() : "important",
              createdRule: converted ? clone(converted) : undefined,
            },
          }),
          201,
        );
        return;
      }

      if (method === "GET" && segments.length === 4 && third === "snapshots") {
        const pagination = parseListQuery(parsed.searchParams);
        const filters = parseSnapshotFilters(parsed.searchParams);

        const filtered = getProjectSnapshots(projectId).filter((entry) => {
          if (filters.sourceRun?.length && !filters.sourceRun.includes(entry.sourceRun.toLowerCase())) return false;

          if (filters.from) {
            const snapshotDate = new Date(entry.timestamp);
            const fromDate = new Date(filters.from);
            if (Number.isNaN(fromDate.getTime()) || snapshotDate < fromDate) return false;
          }
          if (filters.to) {
            const snapshotDate = new Date(entry.timestamp);
            const toDate = new Date(filters.to);
            if (Number.isNaN(toDate.getTime()) || snapshotDate > toDate) return false;
          }

          if (typeof filters.containsRisk === "boolean") {
            const hasRisk = (entry.keyRisks ?? []).length > 0;
            if (hasRisk !== filters.containsRisk) return false;
          }

          return true;
        });

        sendSuccess(
          res,
          buildPaginatedList<Snapshot>(clone(filtered), pagination, {
            sourceRun: filters.sourceRun,
            from: filters.from,
            to: filters.to,
            containsRisk: filters.containsRisk,
          }),
        );
        return;
      }

      if (method === "GET" && segments.length === 5 && third === "snapshots" && fourth) {
        const snapshot = getProjectSnapshots(projectId).find((entry) => entry.id === fourth);
        if (!snapshot) {
          sendError(res, 404, "SNAPSHOT_NOT_FOUND", `Snapshot not found: ${fourth}`);
          return;
        }
        sendSuccess(res, clone(snapshot));
        return;
      }

      if (method === "POST" && segments.length === 4 && third === "snapshots") {
        const idempotencyKey = getIdempotencyKey(req);
        if (!idempotencyKey) {
          sendError(
            res,
            400,
            "IDEMPOTENCY_KEY_REQUIRED",
            "Idempotency-Key header is required for snapshot creation.",
          );
          return;
        }

        const body = await readBody(req);
        const errors = parseSnapshotCreateRequest(body);
        if (errors.length > 0) {
          sendError(res, 400, "SNAPSHOT_VALIDATION_FAILED", "Snapshot creation request validation failed.", errors);
          return;
        }

        const snapshot = withIdempotentResponse(
          req.method ?? method,
          parsed.pathname,
          idempotencyKey,
          () => {
            const builtSnapshot = buildSnapshotFromRequest(project, body);
            state.snapshots.push(builtSnapshot);
            return buildReviewResponse(`Snapshot ${builtSnapshot.id} created.`, {
              createdEntityId: builtSnapshot.id,
              updatedEntityId: builtSnapshot.id,
              affectedEntities: [builtSnapshot.id],
            });
          },
        );

        if (!("createdEntityId" in snapshot)) {
          sendError(res, 500, "SNAPSHOT_COMPARE_FAILED", "Snapshot creation failed.");
          return;
        }

        const createdSnapshot = state.snapshots.find((entry) => entry.id === snapshot.createdEntityId);
        if (!createdSnapshot) {
          sendError(res, 500, "SNAPSHOT_COMPARE_FAILED", "Snapshot creation failed.");
          return;
        }

        sendSuccess(res, clone(createdSnapshot), 201);
        return;
      }

      if (method === "POST" && segments.length === 5 && third === "snapshots" && fourth === "compare") {
        const idempotencyKey = getIdempotencyKey(req);
        if (!idempotencyKey) {
          sendError(
            res,
            400,
            "IDEMPOTENCY_KEY_REQUIRED",
            "Idempotency-Key header is required for snapshot comparison.",
          );
          return;
        }

        const body = await readBody(req);
        const errors = parseSnapshotCompareRequest(body);
        if (errors.length > 0) {
          sendError(res, 400, "SNAPSHOT_COMPARE_FAILED", "Snapshot compare request validation failed.", errors);
          return;
        }

        const baseSnapshot = getProjectSnapshots(projectId).find((entry) => entry.id === body.baseSnapshotId);
        const targetSnapshot = getProjectSnapshots(projectId).find((entry) => entry.id === body.targetSnapshotId);
        if (!baseSnapshot) {
          sendError(
            res,
            404,
            "SNAPSHOT_NOT_FOUND",
            `Base snapshot not found: ${body.baseSnapshotId}`,
          );
          return;
        }
        if (!targetSnapshot) {
          sendError(
            res,
            404,
            "SNAPSHOT_NOT_FOUND",
            `Target snapshot not found: ${body.targetSnapshotId}`,
          );
          return;
        }

        const response = withIdempotentResponse(
          req.method ?? method,
          parsed.pathname,
          idempotencyKey,
          () => {
            const diff = calculateDiffsForSnapshots(baseSnapshot, targetSnapshot);
            return {
              baseSnapshotId: baseSnapshot.id,
              targetSnapshotId: targetSnapshot.id,
              added: diff.added,
              removed: diff.removed,
              sectionCount: diff.sectionCount,
              conflictCount: diff.conflictCount,
              summary: `Compared ${baseSnapshot.id} to ${targetSnapshot.id}.`,
            };
          },
        );

        sendSuccess(res, clone(response));
        return;
      }

      if (method === "GET" && segments.length === 4 && third === "context-packs") {
        const pagination = parseListQuery(parsed.searchParams);
        const filters = parseContextPackFilters(parsed.searchParams);
        const generatedByFilter = filters.generatedBy ?? filters.source;

        const filtered = state.contextPacks.filter((contextPack) => {
          if (contextPack.projectId !== projectId) return false;

          if (filters.category?.length && !filters.category.includes(contextPack.category)) return false;
          if (generatedByFilter?.length && !generatedByFilter.includes(contextPack.generatedBy)) return false;

          if (typeof filters.confidence === "number" && !Number.isNaN(filters.confidence)) {
            if (contextPack.trust.confidence !== filters.confidence) return false;
          }

          return true;
        });

        const response = buildPaginatedList<ContextPack>(
          clone(filtered),
          pagination,
          {
            category: filters.category,
            generatedBy: filters.generatedBy,
            source: filters.source,
            confidence: filters.confidence,
          },
        );
        sendSuccess(res, response);
        return;
      }

      if (method === "POST" && segments.length === 4 && third === "context-packs") {
        const body = await readBody(req);
        const parseResult = parseContextPackCreateRequest(body);
        if (!parseResult.value) {
          sendError(
            res,
            400,
            "CONTEXT_PACK_VALIDATION_FAILED",
            "Context pack request validation failed.",
            parseResult.errors,
          );
          return;
        }

        const contextPackRequest = parseResult.value;
        if (contextPackRequest.sourceType === "feature" && contextPackRequest.sourceId) {
          const featureExists = featureList.some((entry) => entry.id === contextPackRequest.sourceId);
          if (!featureExists) {
            sendError(
              res,
              400,
              "CONTEXT_PACK_VALIDATION_FAILED",
              `Feature not found for context pack creation: ${contextPackRequest.sourceId}`,
              [
                {
                  field: "sourceId",
                  message: "sourceId does not reference an existing feature.",
                  code: "INVALID_SOURCE_ID",
                },
              ],
            );
            return;
          }
        }

        const createdPack = buildGeneratedContextPack(project, featureList, projectEvidence, contextPackRequest);
        state.contextPacks.push(createdPack);
        sendSuccess(res, clone(createdPack), 201);
        return;
      }

      if (method === "GET" && segments.length === 5 && third === "context-packs" && fourth) {
        if (fifth === "summary") {
          const summaryPack = getContextPack(projectId, fourth);
          if (!summaryPack) {
            sendError(res, 404, "CONTEXT_PACK_NOT_FOUND", `Context pack not found: ${fourth}`);
            return;
          }
          sendSuccess(res, createContextPackSummary(summaryPack));
          return;
        }

        const contextPack = getContextPack(projectId, fourth);
        if (!contextPack) {
          sendError(res, 404, "CONTEXT_PACK_NOT_FOUND", `Context pack not found: ${fourth}`);
          return;
        }

        sendSuccess(res, clone(contextPack));
        return;
      }

      if (
        method === "GET" &&
        segments.length === 6 &&
        third === "context-packs" &&
        fifth === "summary" &&
        fourth
      ) {
        const summaryPack = getContextPack(projectId, fourth);
        if (!summaryPack) {
          sendError(res, 404, "CONTEXT_PACK_NOT_FOUND", `Context pack not found: ${fourth}`);
          return;
        }
        sendSuccess(res, createContextPackSummary(summaryPack));
        return;
      }

      if (method === "POST" && segments.length === 5 && third === "prompts" && fourth === "generate") {
        const body = await readBody(req);
        const parseResult = parsePromptGenerationRequest(body);
        if (parseResult.errors) {
          if (parseResult.errors.some((entry) => entry.code === "MISSING_CONTEXT_PACK_ID")) {
            sendError(res, 400, "ACTIVE_CONTEXT_PACK_REQUIRED", "Prompt generation requires a contextPackId.", parseResult.errors);
            return;
          }

          sendError(res, 400, "PROMPT_GENERATION_FAILED", "Prompt generation validation failed.", parseResult.errors);
          return;
        }

        const request = parseResult.value;
        if (!request) {
          sendError(res, 400, "PROMPT_GENERATION_FAILED", "Prompt generation request malformed.");
          return;
        }

        const contextPackId = request.contextPackId?.trim();
        const contextPack = contextPackId ? getContextPack(projectId, contextPackId) : undefined;
        if (!contextPack) {
          sendError(
            res,
            404,
            "CONTEXT_PACK_NOT_FOUND",
            `Context pack not found: ${contextPackId}`,
          );
          return;
        }

        const generatedText = generatePromptText(project, contextPack, request);
        const generatedPrompt = {
          promptId: generatePromptId(),
          generatedText,
          templateId: contextPack.id,
          projectId: project.id,
          contextPackId: contextPack.id,
          targetTool: request.targetTool,
          persona: request.persona,
          objective: request.objective,
          expectedOutput: request.expectedOutput,
          createdAt: now(),
        };

        if (!generatedText) {
          sendError(res, 500, "PROMPT_GENERATION_FAILED", "Prompt generation failed.");
          return;
        }

        sendSuccess(res, generatedPrompt, 201);
        return;
      }

      if (method === "GET" && segments.length === 4 && third === "insights") {
        const pagination = parseListQuery(parsed.searchParams);
        const filters = parseInsightFilters(parsed.searchParams);

        const filtered = getProjectInsights(projectId).filter((insight) => {
          if (filters.category?.length && !filters.category.includes(insight.category.toLowerCase())) return false;
          if (filters.route?.length && !filters.route.includes(insight.route)) return false;
          if (typeof filters.reviewed === "boolean" && insight.reviewed !== filters.reviewed) return false;

          const status = insight.reviewed ? "reviewed" : "open";
          if (filters.status?.length && !filters.status.includes(status)) return false;

          return true;
        });

        sendSuccess(
          res,
          buildPaginatedList<ProjectInsight>(
            clone(filtered),
            pagination,
            {
              category: filters.category,
              route: filters.route,
              reviewed: filters.reviewed,
              status: filters.status,
              severity: filters.severity,
              confidence: filters.confidence,
            },
          ),
        );
        return;
      }

      if (method === "GET" && segments.length === 5 && third === "insights" && fourth) {
        const insight = getProjectInsights(projectId).find((entry) => entry.id === fourth);
        if (!insight) {
          sendError(res, 404, "INSIGHT_NOT_FOUND", `Insight not found: ${fourth}`);
          return;
        }

        sendSuccess(res, clone(insight));
        return;
      }

      if (method === "PATCH" && segments.length === 6 && third === "insights" && fifth === "review") {
        const idempotencyKey = getIdempotencyKey(req);
        if (!idempotencyKey) {
          sendError(res, 400, "IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key header is required for insight review.");
          return;
        }

        const body = await readBody(req);
        const parsedAction = parseInsightReviewAction(body);
        if (!parsedAction.action || parsedAction.errors) {
          sendError(
            res,
            400,
            "REVIEW_ACTION_INVALID",
            `Invalid insight review action for insight ${fourth}.`,
            parsedAction.errors,
          );
          return;
        }

        const action = parsedAction.action;
        const reason = typeof body.reason === "string" ? body.reason.trim() : undefined;

        try {
          const response = withIdempotentResponse(
            req.method ?? method,
            parsed.pathname,
            idempotencyKey,
            () => {
              const insight = getProjectInsights(projectId).find((entry) => entry.id === fourth);
              if (!insight) {
                throw new Error("INSIGHT_NOT_FOUND");
              }

              insight.reviewed = true;
              const messageSuffix = reason ? ` Reason: ${reason}` : "";
              return buildReviewResponse(`Insight ${fourth} marked with ${action}.${messageSuffix}`, {
                updatedEntityId: fourth,
                affectedEntities: [fourth],
              });
            },
          );

          sendSuccess(res, response);
          return;
        } catch (error) {
          if (error instanceof Error && error.message === "INSIGHT_NOT_FOUND") {
            sendError(res, 404, "INSIGHT_NOT_FOUND", `Insight not found: ${fourth}`);
            return;
          }

          sendError(res, 409, "REVIEW_ACTION_INVALID", "Insight review failed.");
          return;
        }
      }

      if (method === "GET" && segments.length === 4 && third === "relationships") {
        const pagination = parseListQuery(parsed.searchParams);
        const filters = parseRelationshipFilters(parsed.searchParams);
        const relationships = getProjectRelationships(projectId);

        const filtered = relationships.filter((entry) => {
          if (filters.type?.length && !filters.type.includes(entry.type)) return false;
          if (filters.source?.length && !filters.source.includes(entry.source)) return false;
          if (filters.from && entry.from !== filters.from) return false;
          if (filters.to && entry.to !== filters.to) return false;
          if (typeof filters.strength === "number" && entry.strength !== filters.strength) return false;
          if (typeof filters.minStrength === "number" && entry.strength < filters.minStrength) return false;
          if (typeof filters.maxStrength === "number" && entry.strength > filters.maxStrength) return false;
          if (typeof filters.confidence === "number" && entry.confidence !== filters.confidence) return false;
          if (typeof filters.minConfidence === "number" && entry.confidence < filters.minConfidence) return false;
          if (typeof filters.maxConfidence === "number" && entry.confidence > filters.maxConfidence) return false;

          return true;
        });

        sendSuccess(
          res,
          buildPaginatedList<Relationship>(
            clone(filtered),
            pagination,
            {
              type: filters.type,
              source: filters.source,
              from: filters.from,
              to: filters.to,
              strength: filters.strength,
              minStrength: filters.minStrength,
              maxStrength: filters.maxStrength,
              confidence: filters.confidence,
              minConfidence: filters.minConfidence,
              maxConfidence: filters.maxConfidence,
            },
          ),
        );
        return;
      }

      if (method === "GET" && segments.length === 5 && third === "relationships" && fourth) {
        const relationship = getProjectRelationships(projectId).find((entry) => entry.id === fourth);
        if (!relationship) {
          sendError(res, 404, "RELATIONSHIP_NOT_FOUND", `Relationship not found: ${fourth}`);
          return;
        }

        sendSuccess(res, clone(relationship));
        return;
      }

      if (method === "POST" && segments.length === 4 && third === "relationships") {
        const idempotencyKey = getIdempotencyKey(req);
        if (!idempotencyKey) {
          sendError(
            res,
            400,
            "IDEMPOTENCY_KEY_REQUIRED",
            "Idempotency-Key header is required for relationship creation.",
          );
          return;
        }

        const body = await readBody(req);
        const errors = parseRelationshipCreateRequest(body);
        if (errors.length > 0) {
          sendError(res, 400, "RELATIONSHIP_VALIDATION_FAILED", "Relationship request validation failed.", errors);
          return;
        }

        const created = withIdempotentResponse(
          req.method ?? method,
          parsed.pathname,
          idempotencyKey,
          () => {
            const relationship = buildRelationshipFromRequest(project, body as RelationshipCreateRequestBody);
            state.relationships.push(relationship);
            return buildReviewResponse(`Relationship ${relationship.id} created.`, {
              createdEntityId: relationship.id,
              updatedEntityId: relationship.id,
              affectedEntities: [relationship.id],
            });
          },
        );

        const createdRelationship = state.relationships.find((entry) => entry.id === created.createdEntityId);
        if (!createdRelationship) {
          sendError(res, 500, "RELATIONSHIP_VALIDATION_FAILED", "Relationship creation failed.");
          return;
        }

        sendSuccess(res, clone(createdRelationship), 201);
        return;
      }

      if (method === "DELETE" && segments.length === 5 && third === "relationships" && fourth) {
        const idempotencyKey = getIdempotencyKey(req);
        if (!idempotencyKey) {
          sendError(
            res,
            400,
            "IDEMPOTENCY_KEY_REQUIRED",
            "Idempotency-Key header is required for relationship delete.",
          );
          return;
        }

        try {
          const removed = withIdempotentResponse(
            req.method ?? method,
            parsed.pathname,
            idempotencyKey,
            () => {
              const relationship = getProjectRelationships(projectId).find((entry) => entry.id === fourth);
              if (!relationship) {
                throw new Error("RELATIONSHIP_NOT_FOUND");
              }

              const idx = state.relationships.findIndex((entry) => entry.id === fourth);
              if (idx >= 0) {
                state.relationships.splice(idx, 1);
              }

              return buildReviewResponse(`Relationship ${fourth} deleted.`, {
                updatedEntityId: fourth,
                affectedEntities: [fourth],
              });
            },
          );

          sendSuccess(res, removed);
          return;
        } catch (error) {
          if (error instanceof Error && error.message === "RELATIONSHIP_NOT_FOUND") {
            sendError(res, 404, "RELATIONSHIP_NOT_FOUND", `Relationship not found: ${fourth}`);
            return;
          }

          sendError(res, 409, "RELATIONSHIP_VALIDATION_FAILED", "Relationship delete failed.");
          return;
        }
      }

      if (method === "GET" && segments.length === 4 && third === "knowledge") {
        const pagination = parseListQuery(parsed.searchParams);
        const filters = parseKnowledgeFilters(parsed.searchParams);

        const filtered = getProjectKnowledge(projectId).filter((entry) => {
          if (filters.category?.length && !filters.category.includes(entry.category.toLowerCase())) return false;
          if (filters.featureId && !entry.relatedFeatureIds?.includes(filters.featureId)) return false;
          if (filters.source?.length && !filters.source.includes(entry.source.toLowerCase())) return false;
          if (filters.tag?.length && !filters.tag.some((tag) => entry.tags.map((entryTag) => entryTag.toLowerCase()).includes(tag))) return false;

          if (typeof filters.confidence === "number" && !Number.isNaN(filters.confidence)) {
            if (entry.confidence !== filters.confidence) return false;
          }

          return true;
        });

        sendSuccess(
          res,
          buildPaginatedList<KnowledgeItem>(
            clone(filtered),
            pagination,
            {
              category: filters.category,
              featureId: filters.featureId,
              source: filters.source,
              confidence: filters.confidence,
              tag: filters.tag,
            },
          ),
        );
        return;
      }

      if (method === "GET" && segments.length === 5 && third === "knowledge" && fourth) {
        const knowledge = getProjectKnowledge(projectId).find((entry) => entry.id === fourth);
        if (!knowledge) {
          sendError(res, 404, "KNOWLEDGE_NOT_FOUND", `Knowledge item not found: ${fourth}`);
          return;
        }

        sendSuccess(res, clone(knowledge));
        return;
      }

      if (method === "POST" && segments.length === 4 && third === "knowledge") {
        const idempotencyKey = getIdempotencyKey(req);
        if (!idempotencyKey) {
          sendError(
            res,
            400,
            "IDEMPOTENCY_KEY_REQUIRED",
            "Idempotency-Key header is required for knowledge creation.",
          );
          return;
        }

        const body = await readBody(req);
        const errors = parseKnowledgeCreateRequest(body);
        if (errors.length > 0) {
          sendError(res, 400, "KNOWLEDGE_VALIDATION_FAILED", "Knowledge request validation failed.", errors);
          return;
        }

        const request = body as KnowledgeCreateRequestBody;

        const created = withIdempotentResponse(
          req.method ?? method,
          parsed.pathname,
          idempotencyKey,
          () => {
            const knowledge = buildKnowledgeFromRequest(project, {
              ...request,
              includeInContextPacks: getStringArrayField(request.includeInContextPacks),
            }, featureList);
            state.knowledge.push(knowledge);
            return knowledge;
          },
        );

        sendSuccess(res, clone(created), 201);
        return;
      }

      if (method === "PATCH" && segments.length === 5 && third === "knowledge" && fourth) {
        const idempotencyKey = getIdempotencyKey(req);
        if (!idempotencyKey) {
          sendError(
            res,
            400,
            "IDEMPOTENCY_KEY_REQUIRED",
            "Idempotency-Key header is required for knowledge update.",
          );
          return;
        }

        const body = await readBody(req);
        const errors = parseKnowledgeUpdateRequest(body);
        if (errors.length > 0) {
          sendError(res, 400, "KNOWLEDGE_VALIDATION_FAILED", "Knowledge update validation failed.", errors);
          return;
        }

        const updated = withIdempotentResponse(
          req.method ?? method,
          parsed.pathname,
          idempotencyKey,
          () => {
            const knowledge = getProjectKnowledge(projectId).find((entry) => entry.id === fourth);
            if (!knowledge) {
              throw new Error("KNOWLEDGE_NOT_FOUND");
            }

            if (typeof body.title === "string") knowledge.title = body.title;
            if (typeof body.summary === "string") knowledge.summary = body.summary;
            if (Array.isArray(body.tags)) knowledge.tags = getStringArrayField(body.tags);
            if (typeof body.category === "string") {
              knowledge.category = mapKnowledgeCategory(body.category) || knowledge.category;
            }
            if (typeof body.confidence === "number") knowledge.confidence = body.confidence;
            if (typeof body.source === "string") knowledge.source = body.source;
            if (Array.isArray(body.relatedFeatureIds)) {
              knowledge.relatedFeatureIds = getStringArrayField(body.relatedFeatureIds).filter((featureId) =>
                featureList.some((feature) => feature.id === featureId),
              );
            }
            if (Array.isArray(body.relatedContextPackIds)) {
              knowledge.relatedContextPackIds = getStringArrayField(body.relatedContextPackIds);
            }
            if (Array.isArray(body.includeInContextPacks)) {
              knowledge.includeInContextPacks = getStringArrayField(body.includeInContextPacks);
            }

            knowledge.lastUpdated = now();
            return knowledge;
          },
        );

        if (!updated) {
          sendError(res, 404, "KNOWLEDGE_NOT_FOUND", `Knowledge item not found: ${fourth}`);
          return;
        }

        const knowledge = getProjectKnowledge(projectId).find((entry) => entry.id === fourth);
        if (!knowledge) {
          sendError(res, 404, "KNOWLEDGE_NOT_FOUND", `Knowledge item not found: ${fourth}`);
          return;
        }

        sendSuccess(res, clone(knowledge));
        return;
      }

      if (
        method === "POST" &&
        segments.length === 6 &&
        third === "knowledge" &&
        fourth &&
        fifth === "include-in-context-pack"
      ) {
        const idempotencyKey = getIdempotencyKey(req);
        if (!idempotencyKey) {
          sendError(
            res,
            400,
            "IDEMPOTENCY_KEY_REQUIRED",
            "Idempotency-Key header is required for include-in-context-pack.",
          );
          return;
        }

        const body = await readBody(req);
        const contextPackId = typeof body.contextPackId === "string" ? body.contextPackId.trim() : "";

        if (!contextPackId) {
          sendError(
            res,
            400,
            "INCLUDE_IN_CONTEXT_PACK_FAILED",
            "contextPackId is required for include-in-context-pack.",
          );
          return;
        }

        const knowledge = getProjectKnowledge(projectId).find((entry) => entry.id === fourth);
        if (!knowledge) {
          sendError(res, 404, "KNOWLEDGE_NOT_FOUND", `Knowledge item not found: ${fourth}`);
          return;
        }

        const contextPack = getContextPack(projectId, contextPackId);
        if (!contextPack) {
          sendError(res, 404, "CONTEXT_PACK_NOT_FOUND", `Context pack not found: ${contextPackId}`);
          return;
        }

        const include = withIdempotentResponse(
          req.method ?? method,
          parsed.pathname,
          idempotencyKey,
          () => {
            knowledge.relatedContextPackIds = toSet([...(knowledge.relatedContextPackIds || []), contextPackId]);
            contextPack.featureIds = toSet([...(contextPack.featureIds || []), ...(knowledge.relatedFeatureIds || [])]);

            return buildReviewResponse(`Knowledge ${fourth} included in context pack ${contextPackId}.`, {
              updatedEntityId: fourth,
              affectedEntities: [fourth, contextPackId],
            });
          },
        );

        sendSuccess(res, include);
        return;
      }

      if (segments.length >= 7 && method === "POST" && third === "knowledge" && fifth === "context-packs" && fourth && segments[6]) {
        const idempotencyKey = getIdempotencyKey(req);
        if (!idempotencyKey) {
          sendError(
            res,
            400,
            "IDEMPOTENCY_KEY_REQUIRED",
            "Idempotency-Key header is required for include-in-context-pack.",
          );
          return;
        }

        const contextPackId = segments[6];
        const knowledge = getProjectKnowledge(projectId).find((entry) => entry.id === fourth);
        if (!knowledge) {
          sendError(res, 404, "KNOWLEDGE_NOT_FOUND", `Knowledge item not found: ${fourth}`);
          return;
        }

        const contextPack = getContextPack(projectId, contextPackId);
        if (!contextPack) {
          sendError(res, 404, "CONTEXT_PACK_NOT_FOUND", `Context pack not found: ${contextPackId}`);
          return;
        }

        const include = withIdempotentResponse(
          req.method ?? method,
          parsed.pathname,
          idempotencyKey,
          () => {
            knowledge.relatedContextPackIds = toSet([...(knowledge.relatedContextPackIds || []), contextPackId]);
            contextPack.featureIds = toSet([...(contextPack.featureIds || []), ...(knowledge.relatedFeatureIds || [])]);

            return buildReviewResponse(`Knowledge ${fourth} included in context pack ${contextPackId}.`, {
              updatedEntityId: fourth,
              affectedEntities: [fourth, contextPackId],
            });
          },
        );

        sendSuccess(res, include);
        return;
      }

      if (method === "GET" && segments.length === 4 && third === "memory-rules") {
        const pagination = parseListQuery(parsed.searchParams);
        const filters = parseMemoryRuleFilters(parsed.searchParams);

        const filtered = getProjectMemoryRules(projectId).filter((entry) => {
          if (filters.scope?.length && !filters.scope.includes(entry.scope.toLowerCase())) return false;
          if (filters.category?.length && !filters.category.includes(entry.category.toLowerCase())) return false;
          if (filters.impact?.length && !filters.impact.includes(entry.impact.toLowerCase())) return false;
          if (filters.status?.length && !filters.status.includes(entry.status.toLowerCase())) return false;
          if (filters.severity?.length && !filters.severity.includes((entry.severity || "").toLowerCase())) return false;

          if (typeof filters.includeInContextPacks === "boolean") {
            const hasInContext = (entry.includeInContextPacks ?? []).length > 0;
            if (hasInContext !== filters.includeInContextPacks) return false;
          }
          if (filters.featureId && !entry.linkedFeatureIds?.includes(filters.featureId)) return false;

          return true;
        });

        sendSuccess(
          res,
          buildPaginatedList<MemoryRule>(
            clone(filtered),
            pagination,
            {
              scope: filters.scope,
              category: filters.category,
              impact: filters.impact,
              status: filters.status,
              severity: filters.severity,
              featureId: filters.featureId,
              includeInContextPacks: filters.includeInContextPacks,
            },
          ),
        );
        return;
      }

      if (method === "GET" && segments.length === 5 && third === "memory-rules" && fourth) {
        const memoryRule = getProjectMemoryRules(projectId).find((entry) => entry.id === fourth);
        if (!memoryRule) {
          sendError(res, 404, "MEMORY_RULE_NOT_FOUND", `Memory rule not found: ${fourth}`);
          return;
        }

        sendSuccess(res, clone(memoryRule));
        return;
      }

      if (method === "POST" && segments.length === 4 && third === "memory-rules") {
        const idempotencyKey = getIdempotencyKey(req);
        if (!idempotencyKey) {
          sendError(
            res,
            400,
            "IDEMPOTENCY_KEY_REQUIRED",
            "Idempotency-Key header is required for memory rule creation.",
          );
          return;
        }

        const body = await readBody(req);
        const errors = parseMemoryRuleCreateRequest(body);
        if (errors.length > 0) {
          sendError(res, 400, "MEMORY_RULE_VALIDATION_FAILED", "Memory rule request validation failed.", errors);
          return;
        }

        const created = withIdempotentResponse(
          req.method ?? method,
          parsed.pathname,
          idempotencyKey,
          () => {
            const memoryRule = buildMemoryRuleFromRequest(project, body as MemoryRuleCreateRequestBody, featureList);
            const currentRules = getProjectMemoryRules(projectId);
            project.memoryRules = [memoryRule, ...(currentRules ?? [])];
            return memoryRule;
          },
        );

        sendSuccess(res, clone(created), 201);
        return;
      }

      if (method === "PATCH" && segments.length === 5 && third === "memory-rules" && fourth) {
        const idempotencyKey = getIdempotencyKey(req);
        if (!idempotencyKey) {
          sendError(
            res,
            400,
            "IDEMPOTENCY_KEY_REQUIRED",
            "Idempotency-Key header is required for memory rule update.",
          );
          return;
        }

        const body = await readBody(req);
        const errors = parseMemoryRuleUpdateRequest(body);
        if (errors.length > 0) {
          sendError(res, 400, "MEMORY_RULE_VALIDATION_FAILED", "Memory rule update validation failed.", errors);
          return;
        }

        const updated = withIdempotentResponse(
          req.method ?? method,
          parsed.pathname,
          idempotencyKey,
          () => {
            const memoryRule = getProjectMemoryRules(projectId).find((entry) => entry.id === fourth);
            if (!memoryRule) {
              throw new Error("MEMORY_RULE_NOT_FOUND");
            }

            if (typeof body.title === "string") memoryRule.title = body.title;
            if (typeof body.description === "string") memoryRule.description = body.description;
            if (typeof body.rule === "string") memoryRule.description = body.rule;
            if (typeof body.category === "string") memoryRule.category = mapMemoryRuleCategory(body.category) || memoryRule.category;
            if (typeof body.scope === "string") memoryRule.scope = mapMemoryRuleScope(body.scope) || memoryRule.scope;
            if (typeof body.priority === "string") memoryRule.priority = mapPriority(body.priority) || memoryRule.priority;
            if (typeof body.status === "string") memoryRule.status = mapStatus(body.status) || memoryRule.status;
            if (typeof body.impact === "string") memoryRule.impact = mapImpact(body.impact) || memoryRule.impact;
            if (typeof body.severity === "string") {
              const normalized = body.severity.toLowerCase();
              if (["low", "medium", "high", "critical"].includes(normalized)) {
                memoryRule.severity = normalized as MemoryRule["severity"];
              }
            }
            if (Array.isArray(body.linkedFeatureIds)) {
              memoryRule.linkedFeatureIds = getStringArrayField(body.linkedFeatureIds).filter((featureId) =>
                featureList.some((feature) => feature.id === featureId),
              );
            }
            if (Array.isArray(body.includeInContextPacks)) {
              memoryRule.includeInContextPacks = getStringArrayField(body.includeInContextPacks);
            }

            return memoryRule;
          },
        );

        if (!updated) {
          sendError(res, 404, "MEMORY_RULE_NOT_FOUND", `Memory rule not found: ${fourth}`);
          return;
        }

        const memoryRule = getProjectMemoryRules(projectId).find((entry) => entry.id === fourth);
        if (!memoryRule) {
          sendError(res, 404, "MEMORY_RULE_NOT_FOUND", `Memory rule not found: ${fourth}`);
          return;
        }

        sendSuccess(res, clone(memoryRule));
        return;
      }

      if (
        method === "POST" &&
        segments.length === 6 &&
        third === "memory-rules" &&
        fourth &&
        fifth === "include-in-context-pack"
      ) {
        const idempotencyKey = getIdempotencyKey(req);
        if (!idempotencyKey) {
          sendError(
            res,
            400,
            "IDEMPOTENCY_KEY_REQUIRED",
            "Idempotency-Key header is required for include-in-context-pack.",
          );
          return;
        }

        const body = await readBody(req);
        const contextPackId = typeof body.contextPackId === "string" ? body.contextPackId.trim() : "";

        if (!contextPackId) {
          sendError(
            res,
            400,
            "INCLUDE_IN_CONTEXT_PACK_FAILED",
            "contextPackId is required for include-in-context-pack.",
          );
          return;
        }

        const memoryRule = getProjectMemoryRules(projectId).find((entry) => entry.id === fourth);
        if (!memoryRule) {
          sendError(res, 404, "MEMORY_RULE_NOT_FOUND", `Memory rule not found: ${fourth}`);
          return;
        }

        const contextPack = getContextPack(projectId, contextPackId);
        if (!contextPack) {
          sendError(res, 404, "CONTEXT_PACK_NOT_FOUND", `Context pack not found: ${contextPackId}`);
          return;
        }

        const include = withIdempotentResponse(
          req.method ?? method,
          parsed.pathname,
          idempotencyKey,
          () => {
            memoryRule.includeInContextPacks = toSet([...(memoryRule.includeInContextPacks || []), contextPackId]);
            contextPack.memoryRuleIds = toSet([...(contextPack.memoryRuleIds || []), memoryRule.id]);

            return buildReviewResponse(`Memory rule ${fourth} included in context pack ${contextPackId}.`, {
              updatedEntityId: fourth,
              affectedEntities: [fourth, contextPackId],
            });
          },
        );

        sendSuccess(res, include);
        return;
      }

      if (method === "POST" && segments.length === 7 && third === "memory-rules" && fifth === "context-packs" && fourth && segments[6]) {
        const idempotencyKey = getIdempotencyKey(req);
        if (!idempotencyKey) {
          sendError(
            res,
            400,
            "IDEMPOTENCY_KEY_REQUIRED",
            "Idempotency-Key header is required for include-in-context-pack.",
          );
          return;
        }

        const contextPackId = segments[6];
        const memoryRule = getProjectMemoryRules(projectId).find((entry) => entry.id === fourth);
        if (!memoryRule) {
          sendError(res, 404, "MEMORY_RULE_NOT_FOUND", `Memory rule not found: ${fourth}`);
          return;
        }

        const contextPack = getContextPack(projectId, contextPackId);
        if (!contextPack) {
          sendError(res, 404, "CONTEXT_PACK_NOT_FOUND", `Context pack not found: ${contextPackId}`);
          return;
        }

        const include = withIdempotentResponse(
          req.method ?? method,
          parsed.pathname,
          idempotencyKey,
          () => {
            memoryRule.includeInContextPacks = toSet([...(memoryRule.includeInContextPacks || []), contextPackId]);
            contextPack.memoryRuleIds = toSet([...(contextPack.memoryRuleIds || []), memoryRule.id]);

            return buildReviewResponse(`Memory rule ${fourth} included in context pack ${contextPackId}.`, {
              updatedEntityId: fourth,
              affectedEntities: [fourth, contextPackId],
            });
          },
        );

        sendSuccess(res, include);
        return;
      }

      if (method === "PATCH" && segments.length === 4 && third === "workspace") {
        const body = await readBody(req);
        const activeContextPackId = typeof body.activeContextPackId === "string" ? body.activeContextPackId : undefined;
        const activeFocusAreaId = typeof body.activeFocusAreaId === "string" ? body.activeFocusAreaId : undefined;

        if (!activeContextPackId && !activeFocusAreaId) {
          sendError(res, 400, "BAD_REQUEST", "Either activeContextPackId or activeFocusAreaId is required.");
          return;
        }

        try {
          setWorkspaceState(project, {
            activeContextPackId,
            activeFocusAreaId,
          });
        } catch (error) {
          sendError(
            res,
            404,
            "NOT_FOUND",
            error instanceof Error ? error.message : "Unable to update workspace.",
            [
              {
                field: activeContextPackId ? "activeContextPackId" : "activeFocusAreaId",
                message: error instanceof Error ? error.message : "Unable to update workspace.",
                code: "INVALID_REFERENCE",
              },
            ],
          );
          return;
        }

        sendSuccess(res, getProjectWorkspace(project));
        return;
      }

      if (projectId && method === "GET" && third && fourth && segments.length === 5) {
        sendError(
          res,
          404,
          "NOT_FOUND",
          `Unknown projects read endpoint: /api/projects/${projectId}/${third}/${fourth}`,
        );
        return;
      }

      sendError(res, 405, "METHOD_NOT_ALLOWED", `Method ${method} is not supported for this endpoint.`);
    } catch (error) {
      sendError(
        res,
        500,
        "INTERNAL_ERROR",
        error instanceof Error ? error.message : "Internal error while handling request.",
      );
    }
  };
};
