import { ApprovalState, type Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { listContextPacksForProject } from "./contextPacksRepository.js";
import { selectContextPacks } from "../services/contextPackSelector.js";
import type {
  CodexRunImportDto,
  CodexTaskDto,
  CodexTaskListFilters,
  CreateCodexTaskFromHandoffRequestDto,
  CreateHandoffBundleRequestDto,
  CurrentStateReportDto,
  CurrentStateReportListFilters,
  GenerateCurrentStateReportRequestDto,
  HandoffBundleDto,
  HandoffBundleListFilters,
  HandoffTarget,
  ImportCodexOutputRequestDto,
  P7MutationResponseDto,
} from "../types/api.js";

type ProjectRecord = { id: string; slug: string; activeContextPackId: string | null };
type CurrentStateRecord = Prisma.CurrentStateReportGetPayload<Record<string, never>>;
type HandoffRecord = Prisma.HandoffBundleGetPayload<Record<string, never>>;
type CodexTaskRecord = Prisma.CodexTaskGetPayload<Record<string, never>>;
type CodexImportRecord = Prisma.CodexRunImportGetPayload<Record<string, never>>;

type PageOptions = { page: number; pageSize: number; sort?: string };

const toJson = (value: unknown): Prisma.InputJsonValue => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const asStrings = (value: Prisma.JsonValue | null | undefined): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
const asRecord = (value: Prisma.JsonValue | null | undefined): Record<string, unknown> | undefined =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const publicId = (record: { id: string; slug: string | null; readableId: string | null }) => record.slug ?? record.readableId ?? record.id;

type StoredContextSelection = {
  primaryContextPackId?: string;
  selectedContextPackIds?: string[];
  decisionSummary?: string;
  candidateCount?: number;
};

const readStoredContextSelection = (value: Prisma.JsonValue | null | undefined): StoredContextSelection | undefined => {
  const record = asRecord(value);
  const rawSelection = asRecord(record?.contextSelection as Prisma.JsonValue | undefined);
  if (!rawSelection) return undefined;
  const primaryContextPackId = typeof rawSelection.primaryContextPackId === "string" ? rawSelection.primaryContextPackId : undefined;
  const selectedContextPackIds = asStrings(rawSelection.selectedContextPackIds as Prisma.JsonValue | undefined);
  const decisionSummary = typeof rawSelection.decisionSummary === "string" ? rawSelection.decisionSummary : undefined;
  const candidateCount = typeof rawSelection.candidateCount === "number" ? rawSelection.candidateCount : undefined;
  if (!primaryContextPackId && !selectedContextPackIds.length && !decisionSummary) return undefined;
  return { primaryContextPackId, selectedContextPackIds, decisionSummary, candidateCount };
};

const findProjectRecord = (projectIdOrSlug: string): Promise<ProjectRecord | null> =>
  prisma.project.findFirst({
    where: { deletedAt: null, OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }] },
    select: { id: true, slug: true, activeContextPackId: true },
  });

const findHandoffRecord = (projectId: string, idOrSlug: string) =>
  prisma.handoffBundle.findFirst({
    where: { projectId, deletedAt: null, OR: [{ id: idOrSlug }, { slug: idOrSlug }, { readableId: idOrSlug }] },
  });

const findCodexTaskRecord = (projectId: string, idOrSlug: string) =>
  prisma.codexTask.findFirst({
    where: { projectId, deletedAt: null, OR: [{ id: idOrSlug }, { slug: idOrSlug }, { readableId: idOrSlug }] },
  });

const paginateMeta = <T>(items: T[], total: number, page: number, pageSize: number, sort?: string, filters?: Record<string, unknown>) => ({
  items,
  total,
  page,
  pageSize,
  hasNextPage: page < Math.ceil(total / pageSize),
  hasPreviousPage: page > 1,
  ...(sort ? { sort } : {}),
  ...(filters ? { filters: filters as Record<string, string | number | boolean | string[]> } : {}),
});

const toCurrentStateDto = (record: CurrentStateRecord, projectSlug: string): CurrentStateReportDto => ({
  id: publicId(record),
  projectId: projectSlug,
  generatedAt: record.generatedAt.toISOString(),
  exists: asStrings(record.existsJson),
  works: asStrings(record.worksJson),
  uncertain: asStrings(record.uncertainJson),
  broken: asStrings(record.brokenJson),
  currentRisks: asStrings(record.currentRisksJson),
  pendingReviewItemIds: asStrings(record.pendingReviewItemIdsJson),
  ...(record.activeContextPackId ? { activeContextPackId: record.activeContextPackId } : {}),
  recommendedNextActions: asStrings(record.recommendedNextActionsJson),
  source: record.source,
  approvalState: record.approvalState,
  createdAt: record.createdAt.toISOString(),
  updatedAt: record.updatedAt.toISOString(),
});

const toHandoffDto = (record: HandoffRecord, projectSlug: string): HandoffBundleDto => {
  const contextSelection = readStoredContextSelection(record.payloadJson);
  return {
  id: publicId(record),
  projectId: projectSlug,
  target: record.target as HandoffTarget,
  title: record.title,
  markdown: record.markdown,
  qualityScore: record.qualityScore,
  ...(contextSelection?.primaryContextPackId ? { primaryContextPackId: contextSelection.primaryContextPackId } : {}),
  ...(contextSelection?.selectedContextPackIds?.length ? { selectedContextPackIds: contextSelection.selectedContextPackIds } : {}),
  sourceTruthItemIds: asStrings(record.sourceTruthItemIdsJson),
  sourceReviewItemIds: asStrings(record.sourceReviewItemIdsJson),
  sourceCaptureItemIds: asStrings(record.sourceCaptureItemIdsJson),
  sourceProjectUpdateIds: asStrings(record.sourceProjectUpdateIdsJson),
  sourceOperatingLogEntryIds: asStrings(record.sourceOperatingLogEntryIdsJson),
  status: record.status as HandoffBundleDto["status"],
  approvalState: record.approvalState,
  createdAt: record.createdAt.toISOString(),
  updatedAt: record.updatedAt.toISOString(),
};
};

const toCodexTaskDto = (record: CodexTaskRecord, projectSlug: string): CodexTaskDto => {
  const contextSelection = readStoredContextSelection(record.payloadJson);
  return {
  id: publicId(record),
  projectId: projectSlug,
  ...(record.handoffBundleId ? { handoffBundleId: record.handoffBundleId } : {}),
  goal: record.goal,
  ...(record.contextPackId ? { contextPackId: record.contextPackId } : {}),
  ...(contextSelection?.selectedContextPackIds?.length ? { selectedContextPackIds: contextSelection.selectedContextPackIds } : {}),
  ...(contextSelection?.decisionSummary ? { contextSelectionSummary: contextSelection.decisionSummary } : {}),
  constraints: asStrings(record.constraintsJson),
  relevantFiles: asStrings(record.relevantFilesJson),
  doNotBreakRules: asStrings(record.doNotBreakRulesJson),
  validationCommands: asStrings(record.validationCommandsJson),
  expectedReportFormat: record.expectedReportFormat,
  outputImportInstructions: record.outputImportInstructions,
  approvalState: record.approvalState,
  status: record.status as CodexTaskDto["status"],
  createdAt: record.createdAt.toISOString(),
  updatedAt: record.updatedAt.toISOString(),
  };
};

const toCodexImportDto = (record: CodexImportRecord, projectSlug: string): CodexRunImportDto => {
  const contextSelection = readStoredContextSelection(record.payloadJson);
  return {
    id: publicId(record),
    projectId: projectSlug,
    ...(record.codexTaskId ? { codexTaskId: record.codexTaskId } : {}),
    sourceRun: record.sourceRun,
    summary: record.summary,
    ...(contextSelection?.primaryContextPackId ? { contextPackId: contextSelection.primaryContextPackId } : {}),
    ...(contextSelection?.selectedContextPackIds?.length ? { selectedContextPackIds: contextSelection.selectedContextPackIds } : {}),
    ...(contextSelection?.decisionSummary ? { contextSelectionSummary: contextSelection.decisionSummary } : {}),
    extractedReviewItemIds: asStrings(record.extractedReviewItemIdsJson),
    status: record.status as CodexRunImportDto["status"],
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
};

const resolveRuntimeContextSelection = async (args: {
  projectSlug: string;
  activeContextPackId?: string | null;
  target: HandoffTarget | "codex-task";
  title: string;
  intent?: string;
  explicitContextPackId?: string;
  existingSelection?: StoredContextSelection;
}): Promise<StoredContextSelection | undefined> => {
  if (args.explicitContextPackId) {
    return {
      primaryContextPackId: args.explicitContextPackId,
      selectedContextPackIds: [args.explicitContextPackId],
      decisionSummary: `Explicit context pack '${args.explicitContextPackId}' was supplied by the caller.`,
      candidateCount: 1,
    };
  }

  if (args.existingSelection?.primaryContextPackId || args.existingSelection?.selectedContextPackIds?.length) {
    return args.existingSelection;
  }

  const contextPacks = await listContextPacksForProject(args.projectSlug);
  if (!contextPacks?.length) return undefined;

  const mode = args.target === "codex-task" ? "codex" : args.target === "current-state" ? "validation" : "workspace";
  const selection = selectContextPacks(
    args.projectSlug,
    contextPacks,
    {
      mode,
      intent: args.intent?.trim() || `${args.title}. Runtime handoff should preserve accepted truth, review discipline and current project constraints.`,
      targetType: args.target === "codex-task" ? "build" : "project",
      maxPacks: 3,
    },
    args.activeContextPackId ?? undefined,
  );

  return {
    primaryContextPackId: selection.primaryContextPackId,
    selectedContextPackIds: selection.selectedContextPackIds,
    decisionSummary: selection.decisionSummary,
    candidateCount: selection.candidates.length,
  };
};

const mkSlug = (prefix: string, seed: string) => `${prefix}-${seed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 42)}-${Date.now().toString(36)}`;

export const listCurrentStateReportsFromDatabase = async (projectIdOrSlug: string, filters: CurrentStateReportListFilters, options: PageOptions) => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;
  const where: Prisma.CurrentStateReportWhereInput = {
    projectId: project.id,
    deletedAt: null,
    ...(filters.approvalState?.length ? { approvalState: { in: filters.approvalState } } : {}),
    ...(filters.source?.length ? { source: { in: filters.source } } : {}),
  };
  const total = await prisma.currentStateReport.count({ where });
  const records = await prisma.currentStateReport.findMany({
    where,
    orderBy: { generatedAt: options.sort?.endsWith(":asc") ? "asc" : "desc" },
    skip: (options.page - 1) * options.pageSize,
    take: options.pageSize,
  });
  return paginateMeta(records.map((record) => toCurrentStateDto(record, project.slug)), total, options.page, options.pageSize, options.sort, filters);
};

export const generateCurrentStateReportInDatabase = async (
  projectIdOrSlug: string,
  _body: GenerateCurrentStateReportRequestDto,
): Promise<CurrentStateReportDto | undefined> => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;
  const [truth, updates, review, logs, contextPack] = await Promise.all([
    prisma.acceptedTruthItem.findMany({ where: { projectId: project.id, deletedAt: null }, orderBy: { createdAt: "desc" }, take: 8 }),
    prisma.projectUpdate.findMany({ where: { projectId: project.id, deletedAt: null }, orderBy: { createdAt: "desc" }, take: 8 }),
    prisma.reviewQueueItem.findMany({ where: { projectId: project.id, deletedAt: null, status: "pending" }, orderBy: { createdAt: "desc" }, take: 12 }),
    prisma.operatingLogEntry.findMany({ where: { projectId: project.id, deletedAt: null }, orderBy: { timestamp: "desc" }, take: 8 }),
    prisma.contextPack.findFirst({ where: { projectId: project.id, deletedAt: null }, orderBy: { updatedAt: "desc" } }),
  ]);
  const exists = ["Project", "Workspace", "Project DNA", "Feature/Evidence DB parity", "Capture/Review DB parity", "Accepted Truth/Project Updates/Operating Log DB parity"];
  const works = [
    ...truth.slice(0, 3).map((item) => `Accepted truth: ${item.title}`),
    ...updates.slice(0, 3).map((item) => `Project update ${item.status}: ${item.title}`),
    ...logs.slice(0, 2).map((item) => `Operating log: ${item.title}`),
  ];
  const uncertain = review.length ? [`${review.length} pending Review Queue item(s) still require approval.`] : [];
  const broken = updates.filter((item) => item.status !== "applied").length ? ["Some project updates are not applied yet."] : [];
  const currentRisks = [
    "Generated reports remain reviewable artifacts; they do not mutate project truth silently.",
    ...(review.length ? ["Pending review items may hide unaccepted build or product facts."] : []),
  ];
  const recommendedNextActions = [
    updates.some((item) => item.status !== "applied") ? "Apply ready project updates after review." : "Prepare the next context handoff from accepted truth.",
    "Create a Codex handoff bundle from the latest accepted truth and current state.",
    "Import build output through Capture and Review Queue, not directly into truth.",
  ];
  const record = await prisma.currentStateReport.create({
    data: {
      projectId: project.id,
      slug: mkSlug("current-state", project.slug),
      readableId: mkSlug("csr", project.slug),
      existsJson: toJson(exists),
      worksJson: toJson(works.length ? works : ["Backend persistence gates up to P6 are available."]),
      uncertainJson: toJson(uncertain),
      brokenJson: toJson(broken),
      currentRisksJson: toJson(currentRisks),
      pendingReviewItemIdsJson: toJson(review.map((item) => item.slug ?? item.readableId ?? item.id)),
      activeContextPackId: project.activeContextPackId ?? contextPack?.slug ?? contextPack?.readableId ?? contextPack?.id,
      recommendedNextActionsJson: toJson(recommendedNextActions),
      source: "database-runtime-generator",
      approvalState: ApprovalState.pending,
      provenanceJson: toJson({ createdFrom: "P7 current state generator" }),
    },
  });
  await prisma.operatingLogEntry.create({
    data: {
      projectId: project.id,
      slug: mkSlug("log-current-state", project.slug),
      readableId: mkSlug("log", project.slug),
      type: "build summary",
      title: "Current State report generated",
      summary: `Generated ${publicId(record)} from accepted truth, project updates and operating log.`,
      linkedEntityIdsJson: toJson([record.id]),
      source: "p7-current-state",
      importance: "important",
    },
  });
  return toCurrentStateDto(record, project.slug);
};

const markdownForHandoff = (args: {
  projectSlug: string;
  target: HandoffTarget;
  title: string;
  truth: Array<{ id: string; slug: string | null; readableId: string | null; title: string; kind: string; summary: string }>;
  updates: Array<{ id: string; slug: string | null; readableId: string | null; title: string; targetArea: string; status: string; summary: string }>;
  logs: Array<{ id: string; slug: string | null; readableId: string | null; title: string; type: string; summary: string }>;
  contextSelection?: StoredContextSelection;
}) => [
  `# ${args.title}`,
  "",
  `Project: ${args.projectSlug}`,
  `Target: ${args.target}`,
  `Generated: ${new Date().toISOString()}`,
  "",
  "## Automatic context pack selection",
  args.contextSelection?.primaryContextPackId ? `Primary pack: ${args.contextSelection.primaryContextPackId}` : "Primary pack: none",
  args.contextSelection?.selectedContextPackIds?.length ? `Selected packs: ${args.contextSelection.selectedContextPackIds.join(", ")}` : "Selected packs: none",
  args.contextSelection?.decisionSummary ? `Decision: ${args.contextSelection.decisionSummary}` : "Decision: no selector result attached",
  typeof args.contextSelection?.candidateCount === "number" ? `Candidates considered: ${args.contextSelection.candidateCount}` : "Candidates considered: 0",
  "",
  "## Accepted truth",
  ...(args.truth.length ? args.truth.map((item) => `- [${item.kind}] ${item.title}: ${item.summary}`) : ["- None yet."]),
  "",
  "## Project updates",
  ...(args.updates.length ? args.updates.map((item) => `- [${item.status}] [${item.targetArea}] ${item.title}: ${item.summary}`) : ["- None yet."]),
  "",
  "## Operating log context",
  ...(args.logs.length ? args.logs.map((item) => `- [${item.type}] ${item.title}: ${item.summary}`) : ["- None yet."]),
  "",
  "## Guardrails",
  "- Do not mutate project truth directly from AI/build output.",
  "- Route output back through Capture and Review Queue.",
  "- Preserve existing API contracts and fixture mode unless explicitly changing a persistence gate.",
].join("\n");

export const listHandoffBundlesFromDatabase = async (projectIdOrSlug: string, filters: HandoffBundleListFilters, options: PageOptions) => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;
  const where: Prisma.HandoffBundleWhereInput = {
    projectId: project.id,
    deletedAt: null,
    ...(filters.target?.length ? { target: { in: filters.target } } : {}),
    ...(filters.status?.length ? { status: { in: filters.status } } : {}),
    ...(filters.approvalState?.length ? { approvalState: { in: filters.approvalState } } : {}),
  };
  const total = await prisma.handoffBundle.count({ where });
  const records = await prisma.handoffBundle.findMany({ where, orderBy: { createdAt: "desc" }, skip: (options.page - 1) * options.pageSize, take: options.pageSize });
  return paginateMeta(records.map((record) => toHandoffDto(record, project.slug)), total, options.page, options.pageSize, options.sort, filters);
};

export const createHandoffBundleInDatabase = async (projectIdOrSlug: string, body: CreateHandoffBundleRequestDto): Promise<HandoffBundleDto | undefined> => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;
  const [truth, updates, review, captures, logs] = await Promise.all([
    prisma.acceptedTruthItem.findMany({ where: { projectId: project.id, deletedAt: null }, orderBy: { createdAt: "desc" }, take: 12 }),
    prisma.projectUpdate.findMany({ where: { projectId: project.id, deletedAt: null }, orderBy: { createdAt: "desc" }, take: 12 }),
    prisma.reviewQueueItem.findMany({ where: { projectId: project.id, deletedAt: null }, orderBy: { createdAt: "desc" }, take: 8 }),
    prisma.captureItem.findMany({ where: { projectId: project.id, deletedAt: null }, orderBy: { createdAt: "desc" }, take: 8 }),
    prisma.operatingLogEntry.findMany({ where: { projectId: project.id, deletedAt: null }, orderBy: { timestamp: "desc" }, take: 8 }),
  ]);
  const target = body.target ?? "codex-task";
  const title = body.title?.trim() || `${target} handoff for ${project.slug}`;
  const contextSelection = await resolveRuntimeContextSelection({
    projectSlug: project.slug,
    activeContextPackId: project.activeContextPackId,
    target,
    title,
    intent: body.selectionIntent,
    explicitContextPackId: body.contextPackId,
  });
  const qualityScore = Math.min(98, 45 + truth.length * 10 + updates.length * 5 + logs.length * 2 + (contextSelection?.primaryContextPackId ? 6 : 0));
  const markdown = markdownForHandoff({ projectSlug: project.slug, target, title, truth, updates, logs, contextSelection });
  const record = await prisma.handoffBundle.create({
    data: {
      projectId: project.id,
      slug: mkSlug("handoff", title),
      readableId: mkSlug("hb", project.slug),
      target,
      title,
      markdown,
      qualityScore,
      sourceTruthItemIdsJson: toJson(truth.map(publicId)),
      sourceReviewItemIdsJson: toJson(review.map(publicId)),
      sourceCaptureItemIdsJson: toJson(captures.map(publicId)),
      sourceProjectUpdateIdsJson: toJson(updates.map(publicId)),
      sourceOperatingLogEntryIdsJson: toJson(logs.map(publicId)),
      status: "ready",
      approvalState: ApprovalState.pending,
      payloadJson: toJson({ contextSelection }),
      provenanceJson: toJson({ createdFrom: "P7 handoff bundle generator", contextSelectionSummary: contextSelection?.decisionSummary }),
    },
  });
  await prisma.operatingLogEntry.create({
    data: {
      projectId: project.id,
      slug: mkSlug("log-handoff", project.slug),
      readableId: mkSlug("log", project.slug),
      type: "project update",
      title: "Handoff bundle created",
      summary: `${title} created for ${target} with ${qualityScore}% quality.`,
      linkedEntityIdsJson: toJson([record.id]),
      source: "p7-handoff",
      importance: qualityScore >= 75 ? "important" : "normal",
    },
  });
  return toHandoffDto(record, project.slug);
};

export const listCodexTasksFromDatabase = async (projectIdOrSlug: string, filters: CodexTaskListFilters, options: PageOptions) => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;
  const handoffFilter = filters.handoffBundleId ? await findHandoffRecord(project.id, filters.handoffBundleId) : undefined;
  if (filters.handoffBundleId && !handoffFilter) {
    return paginateMeta([], 0, options.page, options.pageSize, options.sort, filters);
  }
  const where: Prisma.CodexTaskWhereInput = {
    projectId: project.id,
    deletedAt: null,
    ...(filters.status?.length ? { status: { in: filters.status } } : {}),
    ...(filters.approvalState?.length ? { approvalState: { in: filters.approvalState } } : {}),
    ...(handoffFilter ? { handoffBundleId: handoffFilter.id } : {}),
  };
  const total = await prisma.codexTask.count({ where });
  const records = await prisma.codexTask.findMany({ where, orderBy: { createdAt: "desc" }, skip: (options.page - 1) * options.pageSize, take: options.pageSize });
  return paginateMeta(records.map((record) => toCodexTaskDto(record, project.slug)), total, options.page, options.pageSize, options.sort, filters);
};

export const createCodexTaskFromHandoffInDatabase = async (
  projectIdOrSlug: string,
  handoffBundleId: string,
  body: CreateCodexTaskFromHandoffRequestDto,
): Promise<CodexTaskDto | undefined | "HANDOFF_NOT_FOUND"> => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;
  const handoff = await findHandoffRecord(project.id, handoffBundleId);
  if (!handoff) return "HANDOFF_NOT_FOUND";
  const goal = body.goal?.trim() || `Implement ${handoff.title}`;
  const existingSelection = readStoredContextSelection(handoff.payloadJson);
  const contextSelection = body.autoSelectContext === false
    ? await resolveRuntimeContextSelection({
        projectSlug: project.slug,
        activeContextPackId: project.activeContextPackId,
        target: "codex-task",
        title: goal,
        explicitContextPackId: body.contextPackId ?? existingSelection?.primaryContextPackId ?? project.activeContextPackId ?? undefined,
        existingSelection,
      })
    : await resolveRuntimeContextSelection({
        projectSlug: project.slug,
        activeContextPackId: project.activeContextPackId,
        target: "codex-task",
        title: goal,
        intent: body.selectionIntent ?? `${goal}. ${handoff.title}.`,
        explicitContextPackId: body.contextPackId,
        existingSelection,
      });
  const selectedContextPackId = body.contextPackId ?? contextSelection?.primaryContextPackId ?? project.activeContextPackId ?? undefined;
  const record = await prisma.codexTask.create({
    data: {
      projectId: project.id,
      slug: mkSlug("codex-task", goal),
      readableId: mkSlug("ct", project.slug),
      handoffBundleId: handoff.id,
      goal,
      contextPackId: selectedContextPackId,
      constraintsJson: toJson(["Preserve fixture mode.", "Do not write AI output directly into project truth.", "Keep review-before-truth semantics."]),
      relevantFilesJson: toJson(["backend/src/routes", "backend/src/repositories", "src/features/operations", "docs"]),
      doNotBreakRulesJson: toJson(["No Vite middleware expansion.", "No frontend default switch to real mode.", "No silent truth mutation."]),
      validationCommandsJson: toJson(body.validationCommands?.length ? body.validationCommands : ["pnpm run validate:all", "pnpm run audit:runtime", "pnpm run audit:release"]),
      expectedReportFormat: "Changed files, validation commands, remaining warnings, smoke status and next checklist.",
      outputImportInstructions: "Import build output as Capture, extract Review Queue items, and only materialize approved truth after review.",
      approvalState: ApprovalState.pending,
      status: "ready",
      payloadJson: toJson({ contextSelection }),
      provenanceJson: toJson({ handoffBundleId: publicId(handoff), createdFrom: "P7 handoff", contextSelectionSummary: contextSelection?.decisionSummary }),
    },
  });
  await prisma.handoffBundle.update({ where: { id: handoff.id }, data: { status: "used" } });
  await prisma.operatingLogEntry.create({
    data: {
      projectId: project.id,
      slug: mkSlug("log-codex-task", project.slug),
      readableId: mkSlug("log", project.slug),
      type: "codex run",
      title: "Codex task created from handoff",
      summary: `${goal} was created from ${handoff.title}.${selectedContextPackId ? ` Context pack: ${selectedContextPackId}.` : ""}`,
      linkedEntityIdsJson: toJson([handoff.id, record.id]),
      source: "p7-codex-task",
      importance: "important",
    },
  });
  return toCodexTaskDto(record, project.slug);
};

export const importCodexOutputInDatabase = async (
  projectIdOrSlug: string,
  codexTaskId: string,
  body: ImportCodexOutputRequestDto,
): Promise<{ importDto: CodexRunImportDto; mutation: P7MutationResponseDto } | undefined | "CODEX_TASK_NOT_FOUND"> => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;
  const task = await findCodexTaskRecord(project.id, codexTaskId);
  if (!task) return "CODEX_TASK_NOT_FOUND";
  const contextSelection = readStoredContextSelection(task.payloadJson) ?? (task.contextPackId
    ? {
        primaryContextPackId: task.contextPackId,
        selectedContextPackIds: [task.contextPackId],
        decisionSummary: `Imported output inherits Codex task context pack '${task.contextPackId}'.`,
        candidateCount: 1,
      }
    : undefined);
  const review = await prisma.reviewQueueItem.create({
    data: {
      projectId: project.id,
      slug: mkSlug("review-codex-output", project.slug),
      readableId: mkSlug("rq", project.slug),
      type: "documentation_update",
      title: `Review Codex output for ${task.goal}`,
      description: body.summary,
      priority: "important",
      status: "pending",
      source: body.sourceRun ?? task.slug ?? task.id,
      confidence: 72,
      approvalState: ApprovalState.pending,
      evidenceStrength: "medium",
      verificationState: "unverified",
      suggestedAction: "Review generated changes, then accept only verified feature, documentation, memory or regression updates.",
      createdBy: "api",
      updatedBy: "api",
      sourceType: "codex_output_import",
      payloadJson: toJson({ outputText: body.outputText ?? "", codexTaskId: task.id, contextSelection }),
      provenanceJson: toJson({ createdFrom: "P7 codex import", contextSelectionSummary: contextSelection?.decisionSummary }),
    },
  });
  const record = await prisma.codexRunImport.create({
    data: {
      projectId: project.id,
      slug: mkSlug("codex-import", project.slug),
      readableId: mkSlug("cri", project.slug),
      codexTaskId: task.id,
      sourceRun: body.sourceRun ?? `manual-${Date.now().toString(36)}`,
      summary: body.summary,
      extractedReviewItemIdsJson: toJson([publicId(review)]),
      status: "imported",
      payloadJson: toJson({ outputText: body.outputText ?? "", contextSelection }),
      provenanceJson: toJson({ createdFrom: "P7 codex output import", contextSelectionSummary: contextSelection?.decisionSummary }),
    },
  });
  await prisma.codexTask.update({ where: { id: task.id }, data: { status: "imported" } });
  await prisma.operatingLogEntry.create({
    data: {
      projectId: project.id,
      slug: mkSlug("log-codex-import", project.slug),
      readableId: mkSlug("log", project.slug),
      type: "codex run",
      title: "Codex output imported to Review Queue",
      summary: `${body.summary}${contextSelection?.primaryContextPackId ? ` Context pack: ${contextSelection.primaryContextPackId}.` : ""}`,
      linkedEntityIdsJson: toJson([task.id, record.id, review.id]),
      source: "p7-codex-import",
      importance: "important",
    },
  });
  return {
    importDto: toCodexImportDto(record, project.slug),
    mutation: {
      success: true,
      message: "Codex output imported as a Review Queue item.",
      createdEntityId: publicId(review),
      updatedEntityId: publicId(task),
      affectedEntities: [publicId(task), publicId(record), publicId(review)],
    },
  };
};
