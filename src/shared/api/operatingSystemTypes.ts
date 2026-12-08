export type WorkGraphNode = {
  id: string;
  projectId: string;
  stableKey: string;
  source: string;
  sourceId: string;
  type: string;
  title: string;
  canonicalLifecycle: string;
  domainLifecycle: string;
  scope: "required" | "committed" | "stretch" | "future";
  priority: number;
  phase?: string;
  risk: string;
  blockingStatus: string;
  executionEligibility: "ready" | "waiting" | "needs_user" | "running" | "blocked" | "done" | "superseded";
  blockReason?: string;
  owner?: string;
  leaseExpiresAt?: string;
  attemptCount: number;
  consecutiveFailureCount: number;
  lastMeaningfulProgressAt?: string;
  completedAt?: string;
  dependencies: Array<{ id: string; nodeId: string; dependsOnNodeId: string; dependencyType: string }>;
  dependents: string[];
  completionEvidence: Array<{ kind: string; referenceType: string; referenceId: string; status: string; summary: string; verifiedAt?: string }>;
  metadata?: Record<string, unknown>;
  supersededById?: string;
  createdAt: string;
  updatedAt: string;
};

export type WorkGraphSnapshot = {
  generatedAt: string;
  nodes: WorkGraphNode[];
  ready: WorkGraphNode[];
  blockers: Array<WorkGraphNode & { blockedBy: string[] }>;
  parallelGroups: string[][];
  counts: { total: number; ready: number; running: number; waiting: number; needsUser: number; blocked: number; done: number; future: number };
};

export type CompletionEvaluation = {
  status: "incomplete" | "complete";
  satisfiedCount: number;
  requirementCount: number;
  requirements: Array<{ key: string; label: string; description: string; required: boolean; satisfied: boolean; evidence: string[] }>;
  evaluatedAt: string;
  lastEvidenceAt?: string;
  summary: string;
};

export type AutonomySimulation = {
  generatedAt: string;
  phases: Array<{ title: string; status: string; committedWork: number; runnableWork: number; blockedWork: number }>;
  committedWorkCount: number;
  runnableWorkCount: number;
  blockedWorkCount: number;
  expectedRepositoryChanges: number;
  likelyDeliveries: number;
  highRiskOperations: number;
  expectedHumanDecisions: number;
  deploymentPermission: "not_requested" | "allowed" | "blocked";
  risks: string[];
  summary: string;
};

export type DiagnosticReport = {
  id?: string;
  generatedAt: string;
  scope: "platform" | "project";
  status: "healthy" | "degraded" | "unavailable";
  summary: string;
  checks: Array<{ id: string; label: string; status: "pass" | "warn" | "fail" | "skip"; summary: string; detail?: string; repairAction?: string; technical?: Record<string, unknown> }>;
  connectorHealth: { status: "healthy" | "degraded" | "unavailable"; dimensions: Record<string, { status: string; summary: string; checkedAt: string; detail?: string }>; latencyMs?: number; latestSuccessfulProbe?: string };
  stuck: Array<{ kind: string; summary: string; repairable: boolean; referenceId?: string }>;
  slo: Array<{ id: string; target: string; observed: string; status: "met" | "at_risk" | "missed" | "unknown" }>;
};
export type DiagnosticHistoryEntry = { id: string; generatedAt: string; scope: "platform" | "project"; status: "healthy" | "degraded" | "unavailable"; summary: string };

export type AttentionItem = { id: string; rootCauseKey: string; kind: string; title: string; summary: string; severity: "info" | "warning" | "critical"; route: string; actions: string[]; actionable?: boolean; createdAt: string };
export type AttentionResponse = { projectId: string; generatedAt: string; items: AttentionItem[]; total: number; summary: string };
export type ProjectPulse = { generatedAt: string; windowMs: number; counts: { meaningful: number; completed: number; active: number; blockers: number }; completed: Array<{ at: string; kind: string; title: string; summary: string }>; active: Array<{ at: string; kind: string; title: string; summary: string }>; blockers: Array<{ at: string; kind: string; title: string; summary: string }>; nextLikelyAction: string };
export type SavedView = { id: string; ownerKey: string; projectId?: string; name: string; scope: "portfolio" | "project"; filtersJson: Record<string, unknown>; isPinned: boolean; createdAt: string; updatedAt: string };
export type CommandIntent = { objective: string; constraints: string[]; allowedScope: string[]; policy: { deploy: string; pauseAfterCurrent: boolean; automaticRecovery: boolean }; requestedCompletionState: string; interpretation: string; confidence: number };
export type ProjectKnowledgeEntry = { id: string; type: string; title: string; summary: string; source: string; authority: string; freshness: "fresh" | "watch" | "stale"; confidence?: number; lastVerified?: string; updatedAt: string; projectArea?: string; conflicts: string[]; contextPackEligible: boolean; provenance: Record<string, unknown> };
export type KnowledgeConflict = { id: string; key: string; summary: string; status: "reconciled" | "attention"; winningEntryId?: string; entryIds: string[]; evidence: string[]; provenance: string };
export type ProjectKnowledgeResponse = { project: { id: string; slug: string; name: string; domain: string; description: string }; generatedAt: string; freshness: "fresh" | "watch" | "stale"; entries: ProjectKnowledgeEntry[]; conflicts: KnowledgeConflict[]; unresolvedConflictCount: number };
export type EvidenceGraphResponse = { generatedAt: string; nodes: Array<{ id: string; type: string; label: string; status: string; reference?: string; evidence?: string[] }>; edges: Array<{ from: string; to: string; relation: string }>; chains: Array<{ workId: string; title: string; status: string; stages: Array<{ type: string; label: string; status: string; nodeId: string }> }> };
