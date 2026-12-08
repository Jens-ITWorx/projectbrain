import type { AutonomyProfile } from "@projectbrain/contracts";

export type AutonomyStatus = "off" | "waiting_roadmap" | "running" | "blocked" | "completed";
export type AutonomyWorkKind = "brainstorm" | "implement" | "validate_phase";
export type AutonomyWorkOutcome = "success" | "failed" | "blocked";
export type RoadmapItemStatus = "pending" | "in_progress" | "completed" | "blocked";
export type RoadmapPhaseStatus = "pending" | "active" | "brainstorming" | "executing" | "validating" | "completed" | "blocked";

export type AutonomyRoadmapItem = {
  id: string;
  title: string;
  instruction?: string;
  source?: "roadmap" | "user_assignment" | "brainstorm" | "recovery" | "finding" | "delivery" | "release" | "remediation" | "feature" | "bug";
  createdAt?: string;
  status: RoadmapItemStatus;
  attempts: number;
  priority?: number;
  manualOrder?: number;
  scope?: "required" | "committed" | "stretch" | "future";
  risk?: "low" | "normal" | "medium" | "high" | "critical";
  estimatedScope?: number;
  releaseBlocking?: boolean;
  waitingExternal?: boolean;
  touchedPaths?: string[];
  domain?: string;
  deliveryId?: string;
  dependsOn?: string[];
  lastResult?: string;
  lastError?: string;
  completionEvidence?: string[];
  supersededBy?: string;
};

export type AutonomyRoadmapPhase = {
  id: string;
  title: string;
  objective: string;
  status: RoadmapPhaseStatus;
  brainstormIterations: number;
  brainstormConverged: boolean;
  validationFailures: number;
  items: AutonomyRoadmapItem[];
};

export type AutonomyRoadmap = {
  id: string;
  title: string;
  sourceMarkdown: string;
  status: "active" | "completed" | "blocked";
  currentPhaseIndex: number;
  phases: AutonomyRoadmapPhase[];
  importedAt: string;
  completedAt?: string;
};

export type AutonomyLease = {
  token: string;
  kind: AutonomyWorkKind;
  actor: string;
  runId?: string;
  roadmapId: string;
  phaseId: string;
  itemId?: string;
  createdAt: string;
  expiresAt: string;
};

export type AutonomyCompletedLease = {
  token: string;
  outcome: AutonomyWorkOutcome;
  summary: string;
  addedTasks: string[];
  completedAt: string;
};

export type AutonomyRun = {
  id: string;
  actor: string;
  startedAt: string;
  reportedWorkItems: number;
};

export type AutonomyEvent = {
  id: string;
  at: string;
  type: string;
  actor: string;
  summary: string;
};

export type AutonomyState = {
  version: 1;
  profile: AutonomyProfile;
  enabled: boolean;
  status: AutonomyStatus;
  autoBrainstorm: boolean;
  maxBrainstormIterations: number;
  maxConsecutiveFailures: number;
  leaseMinutes: number;
  maxWorkItemsPerRun: number;
  maxRunMinutes: number;
  pauseAfterCurrent: boolean;
  schedulingPolicy: "balanced" | "downstream-impact";
  roadmap?: AutonomyRoadmap;
  activeLease?: AutonomyLease;
  blocker?: { at: string; phaseId?: string; itemId?: string; reason: string; kind: "human" | "retryable"; retryAt?: string; recoveryStage?: "retry" | "cooldown" | "alternate_recovery" | "escalated"; recoveryAttempts?: number; recoveryStartedAt?: string };
  recoveryStartedAt?: string;
  recoveryAttempts?: number;
  maxRecoveryMinutes?: number;
  runs: AutonomyRun[];
  completedLeases: AutonomyCompletedLease[];
  events: AutonomyEvent[];
  updatedAt: string;
  updatedBy: string;
};
