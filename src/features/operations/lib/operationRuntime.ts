import { useCallback, useEffect, useMemo, useState } from "react";
import { readProjectJson, removeProjectJson, writeProjectJson } from "@/shared/lib/browserStorage";
import { mockCaptureItems, mockOperatingLog, mockReviewQueueItems } from "@/shared/lib/mock-data";
import type {
  AIAttribution,
  CaptureClassification,
  CaptureItem,
  EvidenceStrength,
  ID,
  OperatingLogEntry,
  ReviewQueueItem,
  ReviewQueueItemType,
} from "@/shared/lib/model";

type CaptureFlowState = "captured" | "classified" | "sent_to_review" | "ignored";

type RuntimeCapturePreview = {
  suggestedType: CaptureClassification;
  confidence: number;
  evidenceStrength: EvidenceStrength;
  suggestedAction: string;
};

export type RuntimeCaptureItem = CaptureItem & {
  flowState: CaptureFlowState;
  aiPreview: RuntimeCapturePreview;
};

export type RuntimeReviewItem = ReviewQueueItem & {
  reviewStatus?: "pending" | "accepted" | "edited" | "rejected" | "merged" | "converted";
  decisionPreview?: string;
  linkedCaptureItemId?: ID;
  linkedContextPackId?: ID;
};

export type RuntimeAIActionRun = {
  id: ID;
  projectId: ID;
  action: string;
  source: string;
  target: string;
  outputKind: string;
  outputIds: ID[];
  ranAt: string;
};

export type RuntimeTruthItem = {
  id: ID;
  projectId: ID;
  sourceReviewItemId: ID;
  kind:
    | "feature"
    | "bug"
    | "task"
    | "decision"
    | "memory-rule"
    | "documentation"
    | "knowledge"
    | "risk"
    | "assumption"
    | "open-question";
  title: string;
  summary: string;
  status: "accepted" | "converted" | "merged";
  source: string;
  confidence: number;
  evidenceStrength: EvidenceStrength;
  createdAt: string;
};

export type RuntimeHandoffContextSelection = {
  primaryContextPackId?: ID;
  selectedContextPackIds: ID[];
  decisionSummary: string;
  candidateCount: number;
};

export type RuntimeHandoffBundle = {
  id: ID;
  projectId: ID;
  title: string;
  target: "context-pack" | "codex-task" | "current-state";
  sourceTruthItemIds: ID[];
  sourceReviewItemIds: ID[];
  sourceCaptureItemIds: ID[];
  markdown: string;
  qualityScore: number;
  createdAt: string;
  contextSelection?: RuntimeHandoffContextSelection;
};

export type RuntimeTodoItem = {
  id: ID;
  projectId: ID;
  title: string;
  description: string;
  status: "todo" | "done";
  priority: "critical" | "important" | "normal" | "low";
  source: "manual" | "review" | "truth" | "handoff" | "guided" | "runtime" | "gate" | "trace";
  linkedEntityIds: ID[];
  createdAt: string;
  completedAt?: string;
};

export type RuntimeWorkSession = {
  id: ID;
  projectId: ID;
  title: string;
  objective: string;
  status: "active" | "completed";
  source: "todo" | "review" | "gate" | "trace" | "manual";
  linkedEntityIds: ID[];
  startedAt: string;
  completedAt?: string;
  resultSummary?: string;
};

export type RuntimeProjectUpdate = {
  id: ID;
  projectId: ID;
  sourceTruthItemId: ID;
  kind: RuntimeTruthItem["kind"];
  title: string;
  summary: string;
  targetArea:
    | "feature-map"
    | "bugs"
    | "tasks"
    | "decisions"
    | "memory"
    | "documentation"
    | "knowledge"
    | "risks"
    | "questions";
  status: "draft" | "ready" | "applied";
  confidence: number;
  evidenceStrength: EvidenceStrength;
  createdAt: string;
  appliedAt?: string;
};

type RuntimeStore = {
  captureItems: RuntimeCaptureItem[];
  reviewItems: RuntimeReviewItem[];
  operatingLog: OperatingLogEntry[];
  aiActionRuns: RuntimeAIActionRun[];
  truthItems: RuntimeTruthItem[];
  handoffBundles: RuntimeHandoffBundle[];
  todoItems: RuntimeTodoItem[];
  workSessions: RuntimeWorkSession[];
  projectUpdates: RuntimeProjectUpdate[];
};

export type RuntimeExportPayload = {
  schemaVersion: 1;
  projectId: string;
  exportedAt: string;
  store: RuntimeStore;
};

type RuntimeImportResult = {
  ok: boolean;
  message: string;
};

export type RuntimeGuidedFlowResult = {
  captureId: ID;
  reviewItemId: ID;
  truthItemId: ID;
  handoffBundleId: ID;
  message: string;
};
export type RuntimeTraceRow = {
  id: ID;
  title: string;
  stage: "captured" | "review" | "truth" | "handoff" | "traced";
  captureId?: ID;
  reviewItemId?: ID;
  truthItemId?: ID;
  handoffBundleId?: ID;
  logCount: number;
  confidence?: number;
  evidenceStrength?: EvidenceStrength;
  nextAction: string;
};

export type RuntimeDeliveryGate = {
  id: ID;
  title: string;
  description: string;
  status: "done" | "in_progress" | "blocked";
  progress: number;
  source: "validation" | "database" | "vertical-slice" | "handoff" | "todo" | "trace";
  nextAction: string;
  linkedTodoId?: ID;
};


type CaptureInput = {
  type: string;
  content: string;
};

type ReviewInput = {
  type: ReviewQueueItemType;
  title: string;
  description: string;
  source: string;
  priority?: RuntimeReviewItem["priority"];
  confidence?: number;
  evidenceStrength?: EvidenceStrength;
  verificationState?: RuntimeReviewItem["verificationState"];
  suggestedAction?: string;
  linkedCaptureItemId?: ID;
};

type TodoInput = {
  title: string;
  description?: string;
  priority?: RuntimeTodoItem["priority"];
  source?: RuntimeTodoItem["source"];
  linkedEntityIds?: ID[];
};

const storeKey = (projectId: string) => `projectbrain-runtime:${projectId}:v1`;

const nowIso = () => new Date().toISOString();

const actor: AIAttribution = {
  createdBy: "human",
  approvalState: "pending",
};

export const inferCaptureClassification = (type: string, text: string): CaptureClassification => {
  const value = `${type} ${text}`.toLowerCase();
  if (value.includes("bug") || value.includes("error") || value.includes("crash")) return "bug";
  if (value.includes("codex") || value.includes("build")) return "documentation update";
  if (value.includes("question") || value.includes("?") || value.includes("unknown")) return "open question";
  if (value.includes("risk") || value.includes("danger") || value.includes("blocker")) return "risk";
  if (value.includes("decision") || value.includes("decide") || value.includes("chosen")) return "decision";
  if (value.includes("doc") || value.includes("readme")) return "documentation update";
  if (value.includes("memory") || value.includes("rule") || value.includes("do not break")) return "memory rule";
  return "feature candidate";
};

export const capturePreviewFor = (type: string, text: string): RuntimeCapturePreview => {
  const suggestedType = inferCaptureClassification(type, text);
  const hasEvidence = text.length > 120 || /error|trace|log|because|verified|repro/i.test(text);
  const confidence = Math.min(94, Math.max(62, text.length + type.length + suggestedType.length));
  const evidenceStrength: EvidenceStrength = hasEvidence ? "strong" : text.length > 48 ? "medium" : "weak";
  const suggestedAction =
    suggestedType === "bug" ? "Convert to Bug and send to Review Queue" :
    suggestedType === "knowledge item" || suggestedType === "documentation update" ? "Convert to Knowledge before context-pack inclusion" :
    suggestedType === "decision" ? "Convert to Decision for governance review" :
    suggestedType === "risk" ? "Convert to Risk for priority review" :
    "Convert to Feature Candidate for review";

  return { suggestedType, confidence, evidenceStrength, suggestedAction };
};

const toReviewType = (classification: CaptureClassification): ReviewQueueItemType => {
  if (classification === "feature candidate") return "feature candidate";
  if (classification === "bug") return "bug candidate";
  if (classification === "task") return "task candidate";
  if (classification === "decision") return "decision candidate";
  if (classification === "memory rule") return "memory rule";
  if (classification === "documentation update") return "documentation update";
  if (classification === "assumption") return "assumption";
  if (classification === "open question") return "open question";
  if (classification === "risk") return "risk";
  return "feature candidate";
};

const priorityFor = (preview: RuntimeCapturePreview): RuntimeReviewItem["priority"] => {
  if (preview.suggestedType === "bug" || preview.suggestedType === "risk") return "important";
  if (preview.confidence < 70) return "normal";
  return "normal";
};

const truthKindForReview = (review: RuntimeReviewItem): RuntimeTruthItem["kind"] => {
  if (review.type.includes("bug")) return "bug";
  if (review.type.includes("task")) return "task";
  if (review.type.includes("decision")) return "decision";
  if (review.type.includes("memory")) return "memory-rule";
  if (review.type.includes("documentation")) return "documentation";
  if (review.type.includes("risk")) return "risk";
  if (review.type.includes("assumption")) return "assumption";
  if (review.type.includes("open question")) return "open-question";
  return "feature";
};

const truthItemFromReview = (review: RuntimeReviewItem, status: RuntimeTruthItem["status"], detail?: string): RuntimeTruthItem => ({
  id: `truth-${review.id}`,
  projectId: review.projectId,
  sourceReviewItemId: review.id,
  kind: truthKindForReview(review),
  title: review.title,
  summary: detail ? `${review.description} Decision: ${detail}` : review.description,
  status,
  source: review.source,
  confidence: review.confidence,
  evidenceStrength: review.evidenceStrength,
  createdAt: nowIso(),
});

const makeLog = (projectId: string, title: string, summary: string, linkedEntityIds: ID[], type: OperatingLogEntry["type"] = "accepted AI suggestion"): OperatingLogEntry => ({
  id: `log-local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  projectId,
  timestamp: nowIso(),
  type,
  title,
  summary,
  linkedEntityIds,
  source: "local runtime preview",
});

const normalizeInitialCapture = (item: CaptureItem): RuntimeCaptureItem => ({
  ...item,
  flowState: item.linkedReviewItemId ? "sent_to_review" : "captured",
  aiPreview: capturePreviewFor(item.sourceType, item.content),
});

const initialTodoItemsFor = (projectId: string): RuntimeTodoItem[] => [
  {
    id: `todo-${projectId}-validate-runtime`,
    projectId,
    title: "Run local runtime validation",
    description: "Run validate:all, audit:release, audit:runtime and doctor before starting database parity.",
    status: "todo",
    priority: "important",
    source: "runtime",
    linkedEntityIds: [],
    createdAt: nowIso(),
  },
  {
    id: `todo-${projectId}-p2-smoke`,
    projectId,
    title: "Complete P2 database smoke gate",
    description: "Start Postgres, migrate, seed and run smoke:p2 before extending the next database parity layer.",
    status: "todo",
    priority: "critical",
    source: "runtime",
    linkedEntityIds: [],
    createdAt: nowIso(),
  },
  {
    id: `todo-${projectId}-vertical-slice`,
    projectId,
    title: "Prove Capture → Review → Truth → Handoff",
    description: "Run the guided local slice and inspect the trace before exporting a Codex handoff.",
    status: "todo",
    priority: "normal",
    source: "guided",
    linkedEntityIds: [],
    createdAt: nowIso(),
  },
];

const initialStoreFor = (projectId: string): RuntimeStore => ({
  captureItems: mockCaptureItems.filter((item) => item.projectId === projectId).map(normalizeInitialCapture),
  reviewItems: mockReviewQueueItems.filter((item) => item.projectId === projectId).map((item) => ({ ...item, reviewStatus: "pending" })),
  operatingLog: mockOperatingLog.filter((item) => item.projectId === projectId),
  aiActionRuns: [],
  truthItems: [],
  handoffBundles: [],
  todoItems: initialTodoItemsFor(projectId),
  workSessions: [],
  projectUpdates: [],
});


const buildRuntimeTraceRows = (store: RuntimeStore): RuntimeTraceRow[] => {
  const reviewById = new Map(store.reviewItems.map((item) => [item.id, item]));
  const truthByReviewId = new Map(store.truthItems.map((item) => [item.sourceReviewItemId, item]));
  const handoffByReviewId = new Map<ID, RuntimeHandoffBundle>();
  const handoffByTruthId = new Map<ID, RuntimeHandoffBundle>();
  const logCountFor = (ids: Array<ID | undefined>) => store.operatingLog.filter((entry) => entry.linkedEntityIds.some((id) => ids.filter(Boolean).includes(id))).length;

  for (const bundle of store.handoffBundles) {
    for (const id of bundle.sourceReviewItemIds) handoffByReviewId.set(id, bundle);
    for (const id of bundle.sourceTruthItemIds) handoffByTruthId.set(id, bundle);
  }

  const rows: RuntimeTraceRow[] = [];
  for (const capture of store.captureItems) {
    const review = capture.linkedReviewItemId ? reviewById.get(capture.linkedReviewItemId) : undefined;
    const truth = review ? truthByReviewId.get(review.id) : undefined;
    const handoff = truth ? handoffByTruthId.get(truth.id) : review ? handoffByReviewId.get(review.id) : undefined;
    const stage: RuntimeTraceRow["stage"] = handoff ? "handoff" : truth ? "truth" : review ? "review" : "captured";
    rows.push({
      id: `trace-${capture.id}`,
      title: capture.title,
      stage,
      captureId: capture.id,
      reviewItemId: review?.id,
      truthItemId: truth?.id,
      handoffBundleId: handoff?.id,
      logCount: logCountFor([capture.id, review?.id, truth?.id, handoff?.id]),
      confidence: review?.confidence ?? capture.aiPreview.confidence,
      evidenceStrength: review?.evidenceStrength ?? capture.aiPreview.evidenceStrength,
      nextAction: handoff ? "Ready for context handoff." : truth ? "Create a runtime handoff from accepted truth." : review ? "Accept, convert or merge the review item." : "Send capture to Review Queue.",
    });
  }

  for (const review of store.reviewItems) {
    if (rows.some((row) => row.reviewItemId === review.id)) continue;
    const truth = truthByReviewId.get(review.id);
    const handoff = truth ? handoffByTruthId.get(truth.id) : handoffByReviewId.get(review.id);
    const stage: RuntimeTraceRow["stage"] = handoff ? "handoff" : truth ? "truth" : "review";
    rows.push({
      id: `trace-${review.id}`,
      title: review.title,
      stage,
      reviewItemId: review.id,
      truthItemId: truth?.id,
      handoffBundleId: handoff?.id,
      logCount: logCountFor([review.id, truth?.id, handoff?.id]),
      confidence: review.confidence,
      evidenceStrength: review.evidenceStrength,
      nextAction: handoff ? "Ready for context handoff." : truth ? "Create a runtime handoff from accepted truth." : "Accept, convert or merge the review item.",
    });
  }

  for (const handoff of store.handoffBundles) {
    if (rows.some((row) => row.handoffBundleId === handoff.id)) continue;
    rows.push({
      id: `trace-${handoff.id}`,
      title: handoff.title,
      stage: "handoff",
      handoffBundleId: handoff.id,
      logCount: logCountFor([handoff.id]),
      confidence: handoff.qualityScore,
      evidenceStrength: handoff.qualityScore > 85 ? "strong" : handoff.qualityScore > 65 ? "medium" : "weak",
      nextAction: "Copy/export this handoff for Codex or context-pack use.",
    });
  }

  return rows.sort((a, b) => {
    const stageOrder = { handoff: 4, truth: 3, review: 2, captured: 1, traced: 5 } as Record<RuntimeTraceRow["stage"], number>;
    return stageOrder[b.stage] - stageOrder[a.stage];
  });
};


const buildRuntimeDeliveryGates = (store: RuntimeStore, projectId: string, traceRows: RuntimeTraceRow[]): RuntimeDeliveryGate[] => {
  const openTodos = store.todoItems.filter((item) => item.status !== "done");
  const doneTodos = store.todoItems.filter((item) => item.status === "done");
  const pendingReviews = store.reviewItems.filter((item) => !item.reviewStatus || item.reviewStatus === "pending");
  const materializedReviews = store.reviewItems.filter((item) => item.reviewStatus === "accepted" || item.reviewStatus === "converted" || item.reviewStatus === "merged");
  const tracedRows = traceRows.filter((row) => row.handoffBundleId || row.truthItemId);
  const hasGuidedFlow = store.captureItems.some((item) => item.id.startsWith("cap-guided-")) && store.handoffBundles.some((item) => item.id.startsWith("handoff-guided-"));
  const todoCompletion = store.todoItems.length ? Math.round((doneTodos.length / store.todoItems.length) * 100) : 0;

  const gateTodo = (gateId: string) => store.todoItems.find((item) => item.id === `todo-gate-${projectId}-${gateId}`);
  const statusFromProgress = (progress: number, blocked = false): RuntimeDeliveryGate["status"] => progress >= 100 ? "done" : blocked ? "blocked" : "in_progress";

  return [
    {
      id: "local-validation",
      title: "Local validation discipline",
      description: "Keep validate:all, release/runtime audits and doctor green before adding database parity.",
      progress: gateTodo("local-validation")?.status === "done" || doneTodos.some((item) => item.title.toLowerCase().includes("runtime validation")) ? 100 : 35,
      status: statusFromProgress(gateTodo("local-validation")?.status === "done" ? 100 : 35),
      source: "validation",
      nextAction: "Run pnpm run validate:all, audit:release, audit:runtime and doctor locally, then check this gate off.",
      linkedTodoId: gateTodo("local-validation")?.id,
    },
    {
      id: "p2-database-smoke",
      title: "P2 database smoke gate",
      description: "Prove Project/Workspace/DNA database mode before claiming or extending database parity.",
      progress: gateTodo("p2-database-smoke")?.status === "done" || doneTodos.some((item) => item.title.toLowerCase().includes("p2 database")) ? 100 : 10,
      status: statusFromProgress(gateTodo("p2-database-smoke")?.status === "done" ? 100 : 10, true),
      source: "database",
      nextAction: "Start local Postgres, migrate, seed and run pnpm --filter projectbrain-api run smoke:p2.",
      linkedTodoId: gateTodo("p2-database-smoke")?.id,
    },
    {
      id: "vertical-slice-proof",
      title: "Vertical slice proof",
      description: "Demonstrate Capture -> Review -> Truth -> Handoff -> Trace inside local runtime.",
      progress: hasGuidedFlow ? 100 : store.handoffBundles.length && store.truthItems.length ? 85 : store.truthItems.length ? 60 : pendingReviews.length ? 35 : 15,
      status: statusFromProgress(hasGuidedFlow ? 100 : store.handoffBundles.length && store.truthItems.length ? 85 : store.truthItems.length ? 60 : 35),
      source: "vertical-slice",
      nextAction: hasGuidedFlow ? "Keep the guided slice as a reference proof and export the handoff when needed." : "Use Mission Control or Runtime Flow Progress to run the guided local slice.",
      linkedTodoId: gateTodo("vertical-slice-proof")?.id,
    },
    {
      id: "review-governance",
      title: "Review-before-truth governance",
      description: "Ensure suggestions become local truth only after an explicit accept, convert or merge decision.",
      progress: materializedReviews.length ? 100 : pendingReviews.length ? 50 : 20,
      status: statusFromProgress(materializedReviews.length ? 100 : pendingReviews.length ? 50 : 20),
      source: "trace",
      nextAction: materializedReviews.length ? "Governance proof exists; export the trace or create a handoff." : "Accept, convert or merge at least one Review Queue item.",
      linkedTodoId: gateTodo("review-governance")?.id,
    },
    {
      id: "handoff-readiness",
      title: "Context/Codex handoff readiness",
      description: "Produce at least one handoff bundle from accepted truth for Codex or context-pack use.",
      progress: store.handoffBundles.length ? Math.min(100, 70 + store.handoffBundles[0].qualityScore / 4) : store.truthItems.length ? 45 : 10,
      status: statusFromProgress(store.handoffBundles.length ? 100 : store.truthItems.length ? 45 : 10),
      source: "handoff",
      nextAction: store.handoffBundles.length ? "Copy/export the latest handoff or generate a Codex task from it." : "Create a Codex or context handoff from accepted truth.",
      linkedTodoId: gateTodo("handoff-readiness")?.id,
    },
    {
      id: "todo-execution",
      title: "Todo execution control",
      description: "Turn pending work into checkable todos and keep open work visible.",
      progress: todoCompletion,
      status: statusFromProgress(todoCompletion, openTodos.length > 8),
      source: "todo",
      nextAction: openTodos.length ? "Complete or triage open runtime todos before broadening scope." : "Keep creating todos from reviews, gates and trace gaps as the project evolves.",
      linkedTodoId: gateTodo("todo-execution")?.id,
    },
    {
      id: "trace-completeness",
      title: "Trace completeness",
      description: "Runtime items should be traceable from capture/review into truth, handoff and log entries.",
      progress: traceRows.length ? Math.round((tracedRows.length / traceRows.length) * 100) : 0,
      status: statusFromProgress(traceRows.length ? Math.round((tracedRows.length / traceRows.length) * 100) : 0),
      source: "trace",
      nextAction: tracedRows.length === traceRows.length && traceRows.length ? "All trace rows are complete enough for handoff." : "Create todos from trace gaps and complete missing review/truth/handoff steps.",
      linkedTodoId: gateTodo("trace-completeness")?.id,
    },
  ];
};

const normalizeStore = (projectId: string, parsed: Partial<RuntimeStore>): RuntimeStore => {
  const initial = initialStoreFor(projectId);
  return {
    ...initial,
    ...parsed,
    captureItems: parsed.captureItems ?? initial.captureItems,
    reviewItems: parsed.reviewItems ?? initial.reviewItems,
    operatingLog: parsed.operatingLog ?? initial.operatingLog,
    aiActionRuns: parsed.aiActionRuns ?? [],
    truthItems: parsed.truthItems ?? [],
    handoffBundles: parsed.handoffBundles ?? [],
    todoItems: parsed.todoItems ?? initial.todoItems,
    workSessions: parsed.workSessions ?? [],
    projectUpdates: parsed.projectUpdates ?? [],
  };
};

const loadStore = (projectId: string): RuntimeStore =>
  normalizeStore(projectId, readProjectJson<Partial<RuntimeStore>>(storeKey(projectId), initialStoreFor(projectId)));


export const useOperationRuntime = (projectId: string | undefined) => {
  const safeProjectId = projectId ?? "unknown";
  const [store, setStore] = useState<RuntimeStore>(() => loadStore(safeProjectId));

  useEffect(() => {
    setStore(loadStore(safeProjectId));
  }, [safeProjectId]);

  useEffect(() => {
    if (!projectId) return;
    writeProjectJson(storeKey(projectId), store);
  }, [projectId, store]);

  const updateStore = useCallback((updater: (current: RuntimeStore) => RuntimeStore) => {
    setStore((current) => updater(current));
  }, []);

  const addTodo = useCallback((input: TodoInput) => {
    if (!projectId) return undefined;
    const title = input.title.trim();
    if (!title) return undefined;
    const item: RuntimeTodoItem = {
      id: `todo-local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      projectId,
      title,
      description: input.description?.trim() || "Follow up through the ProjectBrain runtime flow.",
      status: "todo",
      priority: input.priority ?? "normal",
      source: input.source ?? "manual",
      linkedEntityIds: input.linkedEntityIds ?? [],
      createdAt: nowIso(),
    };
    updateStore((current) => ({ ...current, todoItems: [item, ...current.todoItems] }));
    return item;
  }, [projectId, updateStore]);

  const toggleTodo = useCallback((todoItemId: ID, done?: boolean) => {
    updateStore((current) => ({
      ...current,
      todoItems: current.todoItems.map((item) => {
        if (item.id !== todoItemId) return item;
        const nextDone = done ?? item.status !== "done";
        return { ...item, status: nextDone ? "done" : "todo", completedAt: nextDone ? nowIso() : undefined };
      }),
    }));
  }, [updateStore]);

  const removeTodo = useCallback((todoItemId: ID) => {
    updateStore((current) => ({ ...current, todoItems: current.todoItems.filter((item) => item.id !== todoItemId) }));
  }, [updateStore]);

  const createTodosFromPendingReviews = useCallback(() => {
    if (!projectId) return [];
    const createdIds: ID[] = [];
    updateStore((current) => {
      const pending = current.reviewItems.filter((item) => !item.reviewStatus || item.reviewStatus === "pending");
      const existingLinks = new Set(current.todoItems.flatMap((item) => item.linkedEntityIds));
      const newTodos: RuntimeTodoItem[] = pending
        .filter((item) => !existingLinks.has(item.id))
        .slice(0, 12)
        .map((item) => {
          const id = `todo-review-${item.id}`;
          createdIds.push(id);
          return {
            id,
            projectId,
            title: `Review: ${item.title}`,
            description: item.suggestedAction || item.description,
            status: "todo",
            priority: item.priority,
            source: "review",
            linkedEntityIds: [item.id],
            createdAt: nowIso(),
          };
        });
      if (!newTodos.length) return current;
      return {
        ...current,
        todoItems: [...newTodos, ...current.todoItems],
        operatingLog: [makeLog(projectId, "Review Queue todos created", `${newTodos.length} pending review ${newTodos.length === 1 ? "item" : "items"} became actionable todos.`, newTodos.map((item) => item.id), "accepted AI suggestion"), ...current.operatingLog],
      };
    });
    return createdIds;
  }, [projectId, updateStore]);


  const runtimeTraceRows = useMemo(() => buildRuntimeTraceRows(store), [store]);
  const runtimeDeliveryGates = useMemo(() => buildRuntimeDeliveryGates(store, safeProjectId, runtimeTraceRows), [safeProjectId, store, runtimeTraceRows]);

  const createTodosFromTraceGaps = useCallback(() => {
    if (!projectId) return [];
    const createdIds: ID[] = [];
    updateStore((current) => {
      const rows = buildRuntimeTraceRows(current).filter((row) => row.stage !== "handoff" || !row.logCount);
      const existingLinks = new Set(current.todoItems.flatMap((item) => item.linkedEntityIds));
      const newTodos = rows
        .filter((row) => !existingLinks.has(row.id) && !(row.reviewItemId && existingLinks.has(row.reviewItemId)) && !(row.captureId && existingLinks.has(row.captureId)))
        .slice(0, 12)
        .map((row) => {
          const id = `todo-trace-${row.id}`;
          createdIds.push(id);
          return {
            id,
            projectId,
            title: `Trace gap: ${row.title}`,
            description: row.nextAction,
            status: "todo" as const,
            priority: row.stage === "captured" || row.stage === "review" ? "important" as const : "normal" as const,
            source: "trace" as const,
            linkedEntityIds: [row.id, row.captureId, row.reviewItemId, row.truthItemId, row.handoffBundleId].filter(Boolean) as ID[],
            createdAt: nowIso(),
          };
        });
      if (!newTodos.length) return current;
      return {
        ...current,
        todoItems: [...newTodos, ...current.todoItems],
        operatingLog: [makeLog(projectId, "Trace gap todos created", `${newTodos.length} runtime trace ${newTodos.length === 1 ? "gap" : "gaps"} became executable todos.`, newTodos.map((item) => item.id), "accepted AI suggestion"), ...current.operatingLog],
      };
    });
    return createdIds;
  }, [projectId, updateStore]);

  const createTodosFromDeliveryGaps = useCallback(() => {
    if (!projectId) return [];
    const createdIds: ID[] = [];
    updateStore((current) => {
      const rows = buildRuntimeTraceRows(current);
      const gates = buildRuntimeDeliveryGates(current, projectId, rows).filter((gate) => gate.status !== "done");
      const existingIds = new Set(current.todoItems.map((item) => item.id));
      const newTodos = gates
        .filter((gate) => !existingIds.has(`todo-gate-${projectId}-${gate.id}`))
        .map((gate) => {
          const id = `todo-gate-${projectId}-${gate.id}`;
          createdIds.push(id);
          return {
            id,
            projectId,
            title: gate.title,
            description: gate.nextAction,
            status: "todo" as const,
            priority: gate.status === "blocked" ? "critical" as const : gate.progress < 50 ? "important" as const : "normal" as const,
            source: "gate" as const,
            linkedEntityIds: [gate.id],
            createdAt: nowIso(),
          };
        });
      if (!newTodos.length) return current;
      return {
        ...current,
        todoItems: [...newTodos, ...current.todoItems],
        operatingLog: [makeLog(projectId, "Delivery gate todos created", `${newTodos.length} incomplete delivery ${newTodos.length === 1 ? "gate" : "gates"} became executable todos.`, newTodos.map((item) => item.id), "accepted AI suggestion"), ...current.operatingLog],
      };
    });
    return createdIds;
  }, [projectId, updateStore]);

  const completeDeliveryGate = useCallback((gateId: ID) => {
    if (!projectId) return;
    const todoId = `todo-gate-${projectId}-${gateId}`;
    updateStore((current) => {
      const hasTodo = current.todoItems.some((item) => item.id === todoId);
      const todoItems = hasTodo
        ? current.todoItems.map((item) => item.id === todoId ? { ...item, status: "done" as const, completedAt: nowIso() } : item)
        : [{
            id: todoId,
            projectId,
            title: `Completed gate: ${gateId}`,
            description: "Marked complete from the Runtime Delivery Plan.",
            status: "done" as const,
            priority: "normal" as const,
            source: "gate" as const,
            linkedEntityIds: [gateId],
            createdAt: nowIso(),
            completedAt: nowIso(),
          }, ...current.todoItems];
      return {
        ...current,
        todoItems,
        operatingLog: [makeLog(projectId, "Delivery gate marked complete", `${gateId} was marked complete in the local runtime plan.`, [gateId, todoId], "accepted AI suggestion"), ...current.operatingLog],
      };
    });
  }, [projectId, updateStore]);

  const exportDeliveryPlanMarkdown = useCallback(() => {
    const gates = runtimeDeliveryGates;
    return [
      "# ProjectBrain Runtime Delivery Plan",
      "",
      `Project: ${safeProjectId}`,
      `Generated: ${nowIso()}`,
      "",
      "## Gates",
      ...gates.map((gate) => [
        `### ${gate.title}`,
        `- Status: ${gate.status}`,
        `- Progress: ${gate.progress}%`,
        `- Source: ${gate.source}`,
        `- Next action: ${gate.nextAction}`,
      ].join("\n")),
      "",
      "## Open Todos",
      ...(store.todoItems.filter((item) => item.status !== "done").length
        ? store.todoItems.filter((item) => item.status !== "done").slice(0, 20).map((item) => `- [ ] [${item.priority}] ${item.title} — ${item.description}`)
        : ["- None"]),
    ].join("\n");
  }, [runtimeDeliveryGates, safeProjectId, store.todoItems]);

  const exportTodoMarkdown = useCallback(() => {
    const openTodos = store.todoItems.filter((item) => item.status !== "done");
    const doneTodos = store.todoItems.filter((item) => item.status === "done");
    return [
      "# ProjectBrain Runtime Todo List",
      "",
      `Project: ${safeProjectId}`,
      `Generated: ${nowIso()}`,
      "",
      `Open: ${openTodos.length}`,
      `Done: ${doneTodos.length}`,
      "",
      "## Open Todos",
      ...(openTodos.length ? openTodos.map((item) => `- [ ] [${item.priority}] ${item.title} — ${item.description}`) : ["- None"]),
      "",
      "## Completed Todos",
      ...(doneTodos.length ? doneTodos.map((item) => `- [x] [${item.priority}] ${item.title}`) : ["- None"]),
    ].join("\n");
  }, [safeProjectId, store.todoItems]);

  const addOperatingLog = useCallback((title: string, summary: string, linkedEntityIds: ID[], type?: OperatingLogEntry["type"]) => {
    if (!projectId) return;
    const entry = makeLog(projectId, title, summary, linkedEntityIds, type);
    updateStore((current) => ({ ...current, operatingLog: [entry, ...current.operatingLog] }));
  }, [projectId, updateStore]);

  const addCapture = useCallback((input: CaptureInput) => {
    if (!projectId) return undefined;
    const content = input.content.trim();
    if (!content) return undefined;
    const preview = capturePreviewFor(input.type, content);
    const item: RuntimeCaptureItem = {
      id: `cap-local-${Date.now()}`,
      projectId,
      title: `${input.type}: ${content.slice(0, 42)}`,
      content,
      sourceType: input.type as CaptureItem["sourceType"],
      classification: preview.suggestedType,
      capturedAt: nowIso(),
      attribution: actor,
      flowState: "captured",
      aiPreview: preview,
    };
    updateStore((current) => ({ ...current, captureItems: [item, ...current.captureItems] }));
    return item;
  }, [projectId, updateStore]);

  const classifyCapture = useCallback((captureItemId: ID, classification?: CaptureClassification) => {
    updateStore((current) => ({
      ...current,
      captureItems: current.captureItems.map((item) => {
        if (item.id !== captureItemId) return item;
        const nextClassification = classification ?? capturePreviewFor(item.sourceType, item.content).suggestedType;
        const preview = { ...capturePreviewFor(item.sourceType, `${item.content} ${nextClassification}`), suggestedType: nextClassification };
        return { ...item, flowState: "classified", classification: nextClassification, aiPreview: preview };
      }),
    }));
  }, [updateStore]);

  const ignoreCapture = useCallback((captureItemId: ID) => {
    updateStore((current) => ({
      ...current,
      captureItems: current.captureItems.map((item) => item.id === captureItemId ? { ...item, flowState: "ignored" } : item),
    }));
  }, [updateStore]);

  const addReviewItem = useCallback((input: ReviewInput) => {
    if (!projectId) return undefined;
    const item: RuntimeReviewItem = {
      id: `rq-local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      projectId,
      type: input.type,
      title: input.title,
      description: input.description,
      priority: input.priority ?? "normal",
      source: input.source,
      confidence: input.confidence ?? 74,
      evidenceStrength: input.evidenceStrength ?? "medium",
      verificationState: input.verificationState ?? "unverified",
      suggestedAction: input.suggestedAction ?? "Review and decide before updating project truth.",
      availableActions: ["accept", "edit", "reject", "merge", "convert"],
      attribution: { createdBy: "chatgpt", approvalState: "pending" },
      createdAt: nowIso(),
      reviewStatus: "pending",
      linkedCaptureItemId: input.linkedCaptureItemId,
    };
    updateStore((current) => ({ ...current, reviewItems: [item, ...current.reviewItems] }));
    return item;
  }, [projectId, updateStore]);

  const sendCaptureToReview = useCallback((captureItemId: ID, classification?: CaptureClassification) => {
    const capture = store.captureItems.find((item) => item.id === captureItemId);
    if (!capture) return undefined;

    const effectiveClassification = classification ?? capture.classification;
    const effectivePreview = classification
      ? { ...capturePreviewFor(capture.sourceType, `${capture.content} ${classification}`), suggestedType: classification }
      : capture.aiPreview;

    const review = addReviewItem({
      type: toReviewType(effectiveClassification),
      title: capture.title,
      description: capture.content,
      priority: priorityFor(effectivePreview),
      source: `capture:${capture.sourceType}`,
      confidence: effectivePreview.confidence,
      evidenceStrength: effectivePreview.evidenceStrength,
      suggestedAction: effectivePreview.suggestedAction,
      linkedCaptureItemId: capture.id,
    });
    if (!review) return undefined;
    updateStore((current) => ({
      ...current,
      captureItems: current.captureItems.map((item) => item.id === captureItemId ? {
        ...item,
        classification: effectiveClassification,
        aiPreview: effectivePreview,
        flowState: "sent_to_review",
        linkedReviewItemId: review.id,
      } : item),
      operatingLog: [makeLog(safeProjectId, "Capture sent to Review Queue", `${capture.title} became ${review.type}.`, [capture.id, review.id], "import"), ...current.operatingLog],
    }));
    return review;
  }, [addReviewItem, safeProjectId, store.captureItems, updateStore]);

  const decideReviewItem = useCallback((reviewItemId: ID, action: RuntimeReviewItem["reviewStatus"], detail?: string) => {
    const status = action ?? "pending";
    updateStore((current) => {
      const review = current.reviewItems.find((item) => item.id === reviewItemId);
      const nextReviewItems = current.reviewItems.map((item) => item.id === reviewItemId ? {
        ...item,
        reviewStatus: status,
        decisionPreview: detail ?? status,
        attribution: { ...item.attribution, approvalState: status === "accepted" ? "approved" : status === "rejected" ? "rejected" : item.attribution.approvalState },
      } : item);
      const materializesTruth = review && (status === "accepted" || status === "converted" || status === "merged");
      const nextTruthItems = materializesTruth
        ? [
            truthItemFromReview(review, status as RuntimeTruthItem["status"], detail),
            ...current.truthItems.filter((item) => item.sourceReviewItemId !== review.id),
          ]
        : current.truthItems;
      const nextLog = review && status !== "pending" ? [
        makeLog(
          review.projectId,
          materializesTruth ? `Review item ${status} into local project truth` : `Review item ${status}`,
          `${review.title}: ${detail ?? status}`,
          materializesTruth ? [review.id, `truth-${review.id}`] : [review.id],
          "accepted AI suggestion",
        ),
        ...current.operatingLog,
      ] : current.operatingLog;
      const shouldCreateTaskTodo = review && (status === "converted" || review.type.includes("task"));
      const nextTodoItems = shouldCreateTaskTodo && !current.todoItems.some((item) => item.linkedEntityIds.includes(review.id))
        ? [{
            id: `todo-${review.id}`,
            projectId: review.projectId,
            title: `Follow up: ${review.title}`,
            description: detail || review.suggestedAction || review.description,
            status: "todo" as const,
            priority: review.priority,
            source: "review" as const,
            linkedEntityIds: [review.id, `truth-${review.id}`],
            createdAt: nowIso(),
          }, ...current.todoItems]
        : current.todoItems;
      return { ...current, reviewItems: nextReviewItems, truthItems: nextTruthItems, todoItems: nextTodoItems, operatingLog: nextLog };
    });
  }, [updateStore]);

  const addAIActionRun = useCallback((run: Omit<RuntimeAIActionRun, "id" | "projectId" | "outputIds" | "ranAt">, generatedReviews: ReviewInput[]) => {
    if (!projectId) return [];
    const createdReviewIds: ID[] = [];
    updateStore((current) => {
      const newReviews: RuntimeReviewItem[] = generatedReviews.map((input, index) => {
        const id = `rq-action-${Date.now()}-${index}`;
        createdReviewIds.push(id);
        return {
          id,
          projectId,
          type: input.type,
          title: input.title,
          description: input.description,
          priority: input.priority ?? "normal",
          source: input.source,
          confidence: input.confidence ?? 76,
          evidenceStrength: input.evidenceStrength ?? "medium",
          verificationState: input.verificationState ?? "unverified",
          suggestedAction: input.suggestedAction ?? "Review AI action output before updating project truth.",
          availableActions: ["accept", "edit", "reject", "merge", "convert"],
          attribution: { createdBy: "chatgpt", approvalState: "pending" },
          createdAt: nowIso(),
          reviewStatus: "pending",
        };
      });
      const actionRun: RuntimeAIActionRun = {
        id: `run-local-${Date.now()}`,
        projectId,
        outputIds: newReviews.map((item) => item.id),
        ranAt: nowIso(),
        ...run,
      };
      return {
        ...current,
        reviewItems: [...newReviews, ...current.reviewItems],
        aiActionRuns: [actionRun, ...current.aiActionRuns].slice(0, 20),
        operatingLog: [makeLog(projectId, "AI action generated review candidates", `${run.action} produced ${newReviews.length} review ${newReviews.length === 1 ? "item" : "items"}.`, [actionRun.id, ...newReviews.map((item) => item.id)], "accepted AI suggestion"), ...current.operatingLog],
      };
    });
    return createdReviewIds;
  }, [projectId, updateStore]);

  const createHandoffBundle = useCallback((target: RuntimeHandoffBundle["target"] = "context-pack", title?: string, contextSelection?: RuntimeHandoffContextSelection) => {
    if (!projectId) return undefined;
    const pendingReviews = store.reviewItems.filter((item) => !item.reviewStatus || item.reviewStatus === "pending");
    const acceptedReviews = store.reviewItems.filter((item) => item.reviewStatus === "accepted" || item.reviewStatus === "converted" || item.reviewStatus === "merged");
    const qualityScore = Math.min(100, Math.round(
      30 +
      Math.min(30, store.truthItems.length * 10) +
      Math.min(15, acceptedReviews.length * 5) +
      Math.min(10, store.aiActionRuns.length * 5) +
      (pendingReviews.length ? 5 : 15)
    ));
    const bundleTitle = title?.trim() || (target === "codex-task" ? "Codex task handoff bundle" : target === "current-state" ? "Current state handoff bundle" : "Context pack handoff bundle");
    const markdown = [
      `# ${bundleTitle}`,
      ``,
      `Project: ${projectId}`,
      `Target: ${target}`,
      `Created: ${nowIso()}`,
      `Quality score: ${qualityScore}%`,
      ``,
      `## Automatic Context Pack Selection`,
      contextSelection?.primaryContextPackId ? `Primary pack: ${contextSelection.primaryContextPackId}` : `Primary pack: none`,
      contextSelection?.selectedContextPackIds.length ? `Selected packs: ${contextSelection.selectedContextPackIds.join(", ")}` : `Selected packs: none`,
      contextSelection?.decisionSummary ? `Decision: ${contextSelection.decisionSummary}` : `Decision: no selector result attached`,
      contextSelection ? `Candidates considered: ${contextSelection.candidateCount}` : `Candidates considered: 0`,
      ``,
      `## Local Accepted Truth`,
      ...(store.truthItems.length ? store.truthItems.slice(0, 20).map((item) => `- [${item.kind}] ${item.title}: ${item.summary}`) : [`- No accepted truth yet.`]),
      ``,
      `## Pending Review Items`,
      ...(pendingReviews.length ? pendingReviews.slice(0, 20).map((item) => `- [${item.priority}] ${item.title} (${item.type})`) : [`- No pending review items.`]),
      ``,
      `## Recent Captures`,
      ...(store.captureItems.length ? store.captureItems.slice(0, 10).map((item) => `- ${item.title} → ${item.classification} / ${item.flowState}`) : [`- No captured items.`]),
      ``,
      `## Recent Operating Log`,
      ...(store.operatingLog.length ? store.operatingLog.slice(0, 10).map((item) => `- ${item.timestamp}: ${item.title} — ${item.summary}`) : [`- No operating log entries.`]),
    ].join("\n");
    const bundle: RuntimeHandoffBundle = {
      id: `handoff-local-${Date.now()}`,
      projectId,
      title: bundleTitle,
      target,
      sourceTruthItemIds: store.truthItems.map((item) => item.id),
      sourceReviewItemIds: pendingReviews.map((item) => item.id),
      sourceCaptureItemIds: store.captureItems.slice(0, 20).map((item) => item.id),
      markdown,
      qualityScore,
      createdAt: nowIso(),
      ...(contextSelection ? { contextSelection } : {}),
    };
    updateStore((current) => ({
      ...current,
      handoffBundles: [bundle, ...current.handoffBundles].slice(0, 20),
      operatingLog: [makeLog(projectId, "Runtime handoff bundle created", `${bundle.title} created for ${bundle.target} with ${bundle.qualityScore}% quality.`, [bundle.id], "accepted AI suggestion"), ...current.operatingLog],
    }));
    return bundle;
  }, [projectId, store, updateStore]);

  const createCustomHandoffBundle = useCallback((input: {
    target?: RuntimeHandoffBundle["target"];
    title: string;
    markdown: string;
    qualityScore?: number;
    sourceTruthItemIds?: ID[];
    sourceReviewItemIds?: ID[];
    sourceCaptureItemIds?: ID[];
  }) => {
    if (!projectId) return undefined;
    const bundle: RuntimeHandoffBundle = {
      id: `handoff-custom-${Date.now()}`,
      projectId,
      title: input.title.trim() || "Custom runtime handoff",
      target: input.target ?? "codex-task",
      sourceTruthItemIds: input.sourceTruthItemIds ?? store.truthItems.slice(0, 12).map((item) => item.id),
      sourceReviewItemIds: input.sourceReviewItemIds ?? store.reviewItems.slice(0, 12).map((item) => item.id),
      sourceCaptureItemIds: input.sourceCaptureItemIds ?? store.captureItems.slice(0, 12).map((item) => item.id),
      markdown: input.markdown,
      qualityScore: Math.max(0, Math.min(100, input.qualityScore ?? 78)),
      createdAt: nowIso(),
    };
    updateStore((current) => ({
      ...current,
      handoffBundles: [bundle, ...current.handoffBundles].slice(0, 20),
      operatingLog: [makeLog(projectId, "Custom runtime handoff created", `${bundle.title} created for ${bundle.target}.`, [bundle.id], "accepted AI suggestion"), ...current.operatingLog],
    }));
    return bundle;
  }, [projectId, store.captureItems, store.reviewItems, store.truthItems, updateStore]);

  const runGuidedVerticalSlice = useCallback((): RuntimeGuidedFlowResult | undefined => {
    if (!projectId) return undefined;

    const timestamp = Date.now();
    const captureId = `cap-guided-${timestamp}`;
    const reviewItemId = `rq-guided-${timestamp}`;
    const truthItemId = `truth-guided-${timestamp}`;
    const handoffBundleId = `handoff-guided-${timestamp}`;
    const createdAt = nowIso();

    const captureContent = "Improve the runtime operating loop by ensuring captured work becomes reviewable, accepted truth and a Codex-ready handoff before implementation.";
    const preview = capturePreviewFor("idea", captureContent);

    const captureItem: RuntimeCaptureItem = {
      id: captureId,
      projectId,
      title: "Guided runtime slice: operating-loop improvement",
      content: captureContent,
      sourceType: "idea" as CaptureItem["sourceType"],
      classification: "feature candidate",
      capturedAt: createdAt,
      attribution: actor,
      flowState: "sent_to_review",
      linkedReviewItemId: reviewItemId,
      aiPreview: { ...preview, suggestedType: "feature candidate" },
    };

    const reviewItem: RuntimeReviewItem = {
      id: reviewItemId,
      projectId,
      type: "feature candidate",
      title: "Guided runtime slice candidate",
      description: "A local end-to-end example proving Capture -> Review -> Accepted Truth -> Handoff -> Trace without backend persistence or external AI.",
      priority: "important",
      source: "guided-runtime-slice",
      confidence: 86,
      evidenceStrength: "strong",
      verificationState: "verified",
      suggestedAction: "Keep as proof of the operating loop and use it as a context handoff example.",
      availableActions: ["accept", "edit", "reject", "merge", "convert"],
      attribution: { createdBy: "human", approvalState: "approved" },
      createdAt,
      reviewStatus: "accepted",
      decisionPreview: "Accepted by guided local vertical-slice runner",
      linkedCaptureItemId: captureId,
    };

    const truthItem: RuntimeTruthItem = {
      id: truthItemId,
      projectId,
      sourceReviewItemId: reviewItemId,
      kind: "feature",
      title: "Guided runtime slice candidate",
      summary: "Accepted proof that local runtime state can carry work from capture through review into project truth and handoff.",
      status: "accepted",
      source: "guided-runtime-slice",
      confidence: 86,
      evidenceStrength: "strong",
      createdAt,
    };

    const markdown = [
      "# Guided Runtime Vertical Slice Handoff",
      "",
      `Project: ${projectId}`,
      `Created: ${createdAt}`,
      "Target: codex-task",
      "Quality score: 92%",
      "",
      "## Accepted Truth",
      `- [feature] ${truthItem.title}: ${truthItem.summary}`,
      "",
      "## Review Decision",
      `- ${reviewItem.title}: ${reviewItem.decisionPreview}`,
      "",
      "## Capture Source",
      `- ${captureItem.title}: ${captureItem.content}`,
      "",
      "## Suggested Codex Use",
      "- Use this bundle as a compact proof/context handoff for improving the operating-loop implementation.",
      "- Preserve review-before-truth and context-first rules.",
    ].join("\n");

    const handoffBundle: RuntimeHandoffBundle = {
      id: handoffBundleId,
      projectId,
      title: "Guided runtime vertical slice Codex handoff",
      target: "codex-task",
      sourceTruthItemIds: [truthItemId],
      sourceReviewItemIds: [reviewItemId],
      sourceCaptureItemIds: [captureId],
      markdown,
      qualityScore: 92,
      createdAt,
    };

    const logEntries = [
      makeLog(projectId, "Guided runtime slice started", "A local capture was generated as a feature candidate.", [captureId], "import"),
      makeLog(projectId, "Guided review accepted", "The guided review item was accepted into local project truth.", [reviewItemId, truthItemId], "accepted AI suggestion"),
      makeLog(projectId, "Guided Codex handoff created", "A Codex-ready handoff bundle was created from accepted truth.", [handoffBundleId], "codex run"),
    ];

    updateStore((current) => ({
      ...current,
      captureItems: [captureItem, ...current.captureItems.filter((item) => item.id !== captureId)],
      reviewItems: [reviewItem, ...current.reviewItems.filter((item) => item.id !== reviewItemId)],
      truthItems: [truthItem, ...current.truthItems.filter((item) => item.id !== truthItemId)],
      handoffBundles: [handoffBundle, ...current.handoffBundles.filter((item) => item.id !== handoffBundleId)].slice(0, 20),
      todoItems: [{
        id: `todo-guided-${timestamp}`,
        projectId,
        title: "Validate guided Codex handoff",
        description: "Copy the generated Codex handoff, review the expected report format and import the output back through Capture Center.",
        status: "todo",
        priority: "important",
        source: "guided",
        linkedEntityIds: [handoffBundleId, truthItemId, reviewItemId],
        createdAt,
      }, ...current.todoItems.filter((item) => item.id !== `todo-guided-${timestamp}`)],
      operatingLog: [...logEntries, ...current.operatingLog],
    }));

    return {
      captureId,
      reviewItemId,
      truthItemId,
      handoffBundleId,
      message: "Guided vertical slice created Capture, Review, Accepted Truth, Codex Handoff and Operating Log entries.",
    };
  }, [projectId, updateStore]);

  const startWorkSession = useCallback((input?: { title?: string; objective?: string; linkedEntityIds?: ID[]; source?: RuntimeWorkSession["source"] }) => {
    if (!projectId) return undefined;
    let session: RuntimeWorkSession | undefined;
    updateStore((current) => {
      const topTodo = current.todoItems.find((item) => item.status !== "done");
      const title = input?.title?.trim() || topTodo?.title || "Runtime execution session";
      const objective = input?.objective?.trim() || topTodo?.description || "Work through the next ProjectBrain runtime action.";
      session = {
        id: `session-local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        projectId,
        title,
        objective,
        status: "active",
        source: input?.source ?? (topTodo ? "todo" : "manual"),
        linkedEntityIds: input?.linkedEntityIds ?? (topTodo ? [topTodo.id, ...topTodo.linkedEntityIds] : []),
        startedAt: nowIso(),
      };
      return {
        ...current,
        workSessions: [session, ...current.workSessions],
        operatingLog: [makeLog(projectId, "Runtime work session started", `${title} was started from the local execution queue.`, session.linkedEntityIds.length ? session.linkedEntityIds : [session.id], "accepted AI suggestion"), ...current.operatingLog],
      };
    });
    return session;
  }, [projectId, updateStore]);

  const completeWorkSession = useCallback((sessionId: ID, resultSummary?: string) => {
    if (!projectId) return;
    updateStore((current) => {
      const session = current.workSessions.find((item) => item.id === sessionId);
      if (!session) return current;
      const linkedTodoIds = new Set(session.linkedEntityIds);
      return {
        ...current,
        workSessions: current.workSessions.map((item) => item.id === sessionId ? { ...item, status: "completed" as const, completedAt: nowIso(), resultSummary: resultSummary || "Completed from Runtime Work Session." } : item),
        todoItems: current.todoItems.map((item) => linkedTodoIds.has(item.id) ? { ...item, status: "done" as const, completedAt: item.completedAt ?? nowIso() } : item),
        operatingLog: [makeLog(projectId, "Runtime work session completed", `${session.title} was completed. ${resultSummary ?? "Linked todos were marked done when applicable."}`, [session.id, ...session.linkedEntityIds], "accepted AI suggestion"), ...current.operatingLog],
      };
    });
  }, [projectId, updateStore]);

  const exportWorkSessionMarkdown = useCallback(() => {
    const active = store.workSessions.filter((item) => item.status === "active");
    const completed = store.workSessions.filter((item) => item.status === "completed");
    return [
      "# ProjectBrain Runtime Work Sessions",
      "",
      `Project: ${safeProjectId}`,
      `Generated: ${nowIso()}`,
      "",
      `Active: ${active.length}`,
      `Completed: ${completed.length}`,
      "",
      "## Active Sessions",
      ...(active.length ? active.map((item) => `- ${item.title} — ${item.objective}`) : ["- None"]),
      "",
      "## Completed Sessions",
      ...(completed.length ? completed.map((item) => `- ${item.title} — ${item.resultSummary ?? "Completed"}`) : ["- None"]),
    ].join("\n");
  }, [safeProjectId, store.workSessions]);

  const targetAreaForTruth = useCallback((truth: RuntimeTruthItem): RuntimeProjectUpdate["targetArea"] => {
    if (truth.kind === "bug") return "bugs";
    if (truth.kind === "task") return "tasks";
    if (truth.kind === "decision") return "decisions";
    if (truth.kind === "memory-rule") return "memory";
    if (truth.kind === "documentation") return "documentation";
    if (truth.kind === "knowledge") return "knowledge";
    if (truth.kind === "risk") return "risks";
    if (truth.kind === "open-question" || truth.kind === "assumption") return "questions";
    return "feature-map";
  }, []);

  const materializeAcceptedTruth = useCallback(() => {
    if (!projectId) return [];
    const createdIds: ID[] = [];
    updateStore((current) => {
      const existingTruthIds = new Set(current.projectUpdates.map((item) => item.sourceTruthItemId));
      const newUpdates: RuntimeProjectUpdate[] = current.truthItems
        .filter((truth) => !existingTruthIds.has(truth.id))
        .map((truth) => {
          const id = `update-${truth.id}`;
          createdIds.push(id);
          return {
            id,
            projectId,
            sourceTruthItemId: truth.id,
            kind: truth.kind,
            title: truth.title,
            summary: truth.summary,
            targetArea: targetAreaForTruth(truth),
            status: "ready" as const,
            confidence: truth.confidence,
            evidenceStrength: truth.evidenceStrength,
            createdAt: nowIso(),
          };
        });
      if (!newUpdates.length) return current;
      return {
        ...current,
        projectUpdates: [...newUpdates, ...current.projectUpdates],
        operatingLog: [makeLog(projectId, "Project updates prepared", `${newUpdates.length} accepted truth ${newUpdates.length === 1 ? "item" : "items"} became project update candidates.`, newUpdates.map((item) => item.id), "accepted AI suggestion"), ...current.operatingLog],
      };
    });
    return createdIds;
  }, [projectId, targetAreaForTruth, updateStore]);

  const applyProjectUpdate = useCallback((projectUpdateId: ID) => {
    if (!projectId) return;
    updateStore((current) => {
      const update = current.projectUpdates.find((item) => item.id === projectUpdateId);
      if (!update) return current;
      return {
        ...current,
        projectUpdates: current.projectUpdates.map((item) => item.id === projectUpdateId ? { ...item, status: "applied" as const, appliedAt: nowIso() } : item),
        operatingLog: [makeLog(projectId, "Project update applied", `${update.title} was marked applied into ${update.targetArea}.`, [update.id, update.sourceTruthItemId], "accepted AI suggestion"), ...current.operatingLog],
      };
    });
  }, [projectId, updateStore]);

  const exportProjectUpdatesMarkdown = useCallback(() => {
    const ready = store.projectUpdates.filter((item) => item.status !== "applied");
    const applied = store.projectUpdates.filter((item) => item.status === "applied");
    return [
      "# ProjectBrain Runtime Project Updates",
      "",
      `Project: ${safeProjectId}`,
      `Generated: ${nowIso()}`,
      "",
      `Ready: ${ready.length}`,
      `Applied: ${applied.length}`,
      "",
      "## Ready Updates",
      ...(ready.length ? ready.map((item) => `- [ ] [${item.targetArea}] ${item.title} — ${item.summary}`) : ["- None"]),
      "",
      "## Applied Updates",
      ...(applied.length ? applied.map((item) => `- [x] [${item.targetArea}] ${item.title} — ${item.summary}`) : ["- None"]),
    ].join("\n");
  }, [safeProjectId, store.projectUpdates]);

  const exportRuntimeTraceMarkdown = useCallback(() => {
    const rows = runtimeTraceRows;
    return [
      "# ProjectBrain Runtime Trace",
      "",
      `Project: ${safeProjectId}`,
      `Generated: ${nowIso()}`,
      "",
      "## Trace Rows",
      ...(rows.length
        ? rows.map((row) => [
            `### ${row.title}`,
            `- Stage: ${row.stage}`,
            `- Capture: ${row.captureId ?? "none"}`,
            `- Review: ${row.reviewItemId ?? "none"}`,
            `- Truth: ${row.truthItemId ?? "none"}`,
            `- Handoff: ${row.handoffBundleId ?? "none"}`,
            `- Log entries: ${row.logCount}`,
            `- Confidence: ${row.confidence ?? "unknown"}`,
            `- Evidence strength: ${row.evidenceStrength ?? "unknown"}`,
            `- Next action: ${row.nextAction}`,
          ].join("\n"))
        : ["- No runtime trace rows yet."]),
    ].join("\n");
  }, [runtimeTraceRows, safeProjectId]);

  const exportRuntime = useCallback(() => {
    const payload: RuntimeExportPayload = {
      schemaVersion: 1,
      projectId: safeProjectId,
      exportedAt: nowIso(),
      store,
    };
    return JSON.stringify(payload, null, 2);
  }, [safeProjectId, store]);


  const exportRuntimeMarkdown = useCallback(() => {
    const pendingReviews = store.reviewItems.filter((item) => !item.reviewStatus || item.reviewStatus === "pending");
    const acceptedReviews = store.reviewItems.filter((item) => item.reviewStatus === "accepted" || item.reviewStatus === "converted" || item.reviewStatus === "merged");
    const lines = [
      `# ProjectBrain Local Runtime Export`,
      ``,
      `Project: ${safeProjectId}`,
      `Exported: ${nowIso()}`,
      ``,
      `## Counts`,
      `- Captures: ${store.captureItems.length}`,
      `- Review items: ${store.reviewItems.length}`,
      `- Pending reviews: ${pendingReviews.length}`,
      `- Accepted/converted/merged reviews: ${acceptedReviews.length}`,
      `- AI action runs: ${store.aiActionRuns.length}`,
      `- Local truth items: ${store.truthItems.length}`,
      `- Handoff bundles: ${store.handoffBundles.length}`,
      `- Open todos: ${store.todoItems.filter((item) => item.status !== "done").length}`,
      `- Completed todos: ${store.todoItems.filter((item) => item.status === "done").length}`,
      `- Active work sessions: ${store.workSessions.filter((item) => item.status === "active").length}`,
      `- Completed work sessions: ${store.workSessions.filter((item) => item.status === "completed").length}`,
      `- Project updates: ${store.projectUpdates.length}`,
      `- Applied project updates: ${store.projectUpdates.filter((item) => item.status === "applied").length}`,
      `- Operating log entries: ${store.operatingLog.length}`,
      ``,
      `## Pending Review Items`,
      ...(pendingReviews.length ? pendingReviews.slice(0, 20).map((item) => `- [${item.priority}] ${item.title} (${item.type}, ${item.confidence}% confidence)`) : [`- None`]),
      ``,
      `## Recent Captures`,
      ...(store.captureItems.length ? store.captureItems.slice(0, 12).map((item) => `- ${item.title} → ${item.flowState} / ${item.classification}`) : [`- None`]),
      ``,
      `## Local Accepted Truth`,
      ...(store.truthItems.length ? store.truthItems.slice(0, 12).map((item) => `- [${item.kind}] ${item.title} (${item.status}, ${item.confidence}% confidence)`) : [`- None`]),
      ``,
      `## Handoff Bundles`,
      ...(store.handoffBundles.length ? store.handoffBundles.slice(0, 8).map((item) => `- ${item.title} → ${item.target} (${item.qualityScore}% quality)`) : [`- None`]),
      ``,
      `## Runtime Todo List`,
      ...(store.todoItems.length ? store.todoItems.slice(0, 12).map((item) => `- [${item.status === "done" ? "x" : " "}] [${item.priority}] ${item.title}`) : [`- None`]),
      ``,
      `## Work Sessions`,
      ...(store.workSessions.length ? store.workSessions.slice(0, 12).map((item) => `- [${item.status}] ${item.title} — ${item.resultSummary ?? item.objective}`) : [`- None`]),
      ``,
      `## Project Updates`,
      ...(store.projectUpdates.length ? store.projectUpdates.slice(0, 12).map((item) => `- [${item.status}] [${item.targetArea}] ${item.title} — ${item.summary}`) : [`- None`]),
      ``,
      `## Recent Operating Log`,
      ...(store.operatingLog.length ? store.operatingLog.slice(0, 12).map((item) => `- ${item.timestamp}: ${item.title} — ${item.summary}`) : [`- None`]),
    ];
    return lines.join("\n");
  }, [safeProjectId, store]);

  const importRuntime = useCallback((payloadText: string): RuntimeImportResult => {
    try {
      const parsed = JSON.parse(payloadText) as Partial<RuntimeExportPayload> | Partial<RuntimeStore> | null;
      if (!parsed || typeof parsed !== "object") {
        return { ok: false, message: "Import payload did not contain an object." };
      }
      const maybeStore = "store" in parsed ? parsed.store : parsed;
      if (!maybeStore || typeof maybeStore !== "object") {
        return { ok: false, message: "Import payload did not contain a runtime store." };
      }

      const initial = initialStoreFor(safeProjectId);
      const nextStore: RuntimeStore = {
        captureItems: Array.isArray((maybeStore as RuntimeStore).captureItems) ? (maybeStore as RuntimeStore).captureItems : initial.captureItems,
        reviewItems: Array.isArray((maybeStore as RuntimeStore).reviewItems) ? (maybeStore as RuntimeStore).reviewItems : initial.reviewItems,
        operatingLog: Array.isArray((maybeStore as RuntimeStore).operatingLog) ? (maybeStore as RuntimeStore).operatingLog : initial.operatingLog,
        aiActionRuns: Array.isArray((maybeStore as RuntimeStore).aiActionRuns) ? (maybeStore as RuntimeStore).aiActionRuns : initial.aiActionRuns,
        truthItems: Array.isArray((maybeStore as RuntimeStore).truthItems) ? (maybeStore as RuntimeStore).truthItems : initial.truthItems,
        handoffBundles: Array.isArray((maybeStore as RuntimeStore).handoffBundles) ? (maybeStore as RuntimeStore).handoffBundles : initial.handoffBundles,
        todoItems: Array.isArray((maybeStore as RuntimeStore).todoItems) ? (maybeStore as RuntimeStore).todoItems : initial.todoItems,
        workSessions: Array.isArray((maybeStore as RuntimeStore).workSessions) ? (maybeStore as RuntimeStore).workSessions : initial.workSessions,
        projectUpdates: Array.isArray((maybeStore as RuntimeStore).projectUpdates) ? (maybeStore as RuntimeStore).projectUpdates : initial.projectUpdates,
      };

      setStore(nextStore);
      writeProjectJson(storeKey(safeProjectId), nextStore);
      return { ok: true, message: "Runtime state imported into the local project store." };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "Invalid runtime JSON." };
    }
  }, [safeProjectId]);

  const resetRuntime = useCallback(() => {
    removeProjectJson(storeKey(safeProjectId));
    setStore(initialStoreFor(safeProjectId));
  }, [safeProjectId]);

  return useMemo(() => ({
    ...store,
    addCapture,
    classifyCapture,
    ignoreCapture,
    sendCaptureToReview,
    addReviewItem,
    decideReviewItem,
    addAIActionRun,
    addOperatingLog,
    createHandoffBundle,
    createCustomHandoffBundle,
    runGuidedVerticalSlice,
    startWorkSession,
    completeWorkSession,
    exportWorkSessionMarkdown,
    materializeAcceptedTruth,
    applyProjectUpdate,
    exportProjectUpdatesMarkdown,
    runtimeTraceRows,
    runtimeDeliveryGates,
    createTodosFromTraceGaps,
    createTodosFromDeliveryGaps,
    completeDeliveryGate,
    exportDeliveryPlanMarkdown,
    exportRuntimeTraceMarkdown,
    exportRuntime,
    exportRuntimeMarkdown,
    importRuntime,
    todoItems: store.todoItems,
    addTodo,
    toggleTodo,
    removeTodo,
    createTodosFromPendingReviews,
    exportTodoMarkdown,
    resetRuntime,
  }), [
    store,
    addCapture,
    classifyCapture,
    ignoreCapture,
    sendCaptureToReview,
    addReviewItem,
    decideReviewItem,
    addAIActionRun,
    addOperatingLog,
    createHandoffBundle,
    createCustomHandoffBundle,
    runGuidedVerticalSlice,
    startWorkSession,
    completeWorkSession,
    exportWorkSessionMarkdown,
    materializeAcceptedTruth,
    applyProjectUpdate,
    exportProjectUpdatesMarkdown,
    runtimeTraceRows,
    runtimeDeliveryGates,
    createTodosFromTraceGaps,
    createTodosFromDeliveryGaps,
    completeDeliveryGate,
    exportDeliveryPlanMarkdown,
    exportRuntimeTraceMarkdown,
    exportRuntime,
    exportRuntimeMarkdown,
    importRuntime,
    addTodo,
    toggleTodo,
    removeTodo,
    createTodosFromPendingReviews,
    exportTodoMarkdown,
    resetRuntime,
  ]);
};
