import type { AutonomyProfile } from "@projectbrain/contracts";
import { httpClient } from "./httpClient";

export type AutoModeStatus = "off" | "waiting_roadmap" | "running" | "blocked" | "completed";
export type AutoModeWorkKind = "brainstorm" | "implement" | "validate_phase";
export type AutoModeItemStatus = "pending" | "in_progress" | "completed" | "blocked";
export type AutoModePhaseStatus = "pending" | "active" | "brainstorming" | "executing" | "validating" | "completed" | "blocked";

export type AutoModeItem = {
  id: string;
  title: string;
  instruction?: string;
  source?: "roadmap" | "user_assignment" | "brainstorm" | "recovery" | "finding" | "delivery" | "release" | "remediation" | "feature" | "bug";
  createdAt?: string;
  status: AutoModeItemStatus;
  attempts: number;
  manualOrder?: number;
  scope?: "required" | "committed" | "stretch" | "future";
  risk?: "low" | "normal" | "medium" | "high" | "critical";
  releaseBlocking?: boolean;
  waitingExternal?: boolean;
  touchedPaths?: string[];
  domain?: string;
  dependsOn?: string[];
  deliveryId?: string;
  lastResult?: string;
  lastError?: string;
};

export type AutoModePhase = {
  id: string;
  title: string;
  objective: string;
  status: AutoModePhaseStatus;
  brainstormIterations: number;
  brainstormConverged: boolean;
  validationFailures: number;
  items: AutoModeItem[];
};

export type AutoModeState = {
  version: 1;
  profile: AutonomyProfile;
  enabled: boolean;
  status: AutoModeStatus;
  autoBrainstorm: boolean;
  maxBrainstormIterations: number;
  maxConsecutiveFailures: number;
  leaseMinutes: number;
  maxWorkItemsPerRun: number;
  maxRunMinutes: number;
  maxRecoveryMinutes: number;
  pauseAfterCurrent: boolean;
  schedulingPolicy?: "balanced" | "downstream-impact";
  roadmap?: { id: string; title: string; sourceMarkdown: string; status: "active" | "completed" | "blocked"; currentPhaseIndex: number; phases: AutoModePhase[]; importedAt: string; completedAt?: string };
  activeLease?: { token: string; kind: AutoModeWorkKind; actor: string; runId?: string; roadmapId: string; phaseId: string; itemId?: string; createdAt: string; expiresAt: string };
  blocker?: { at: string; phaseId?: string; itemId?: string; reason: string; kind: "human" | "retryable"; retryAt?: string; recoveryStage?: "retry" | "cooldown" | "alternate_recovery" | "escalated"; recoveryAttempts?: number };
  runs: Array<{ id: string; actor: string; startedAt: string; reportedWorkItems: number }>;
  completedLeases?: Array<{ token: string; outcome: "success" | "failed" | "blocked"; summary: string; addedTasks: string[]; completedAt: string }>;
  events: Array<{ id: string; at: string; type: string; actor: string; summary: string }>;
  updatedAt: string;
  updatedBy: string;
};

export const autonomyApi = {
  get: async (projectId: string) => (await httpClient.get<AutoModeState>(`/api/projects/${encodeURIComponent(projectId)}/autonomy`)).data,
  configure: async (projectId: string, input: Partial<Pick<AutoModeState, "enabled" | "profile" | "autoBrainstorm" | "maxBrainstormIterations" | "maxConsecutiveFailures" | "leaseMinutes" | "maxWorkItemsPerRun" | "maxRunMinutes" | "maxRecoveryMinutes" | "pauseAfterCurrent" | "schedulingPolicy">>) =>
    (await httpClient.patch<AutoModeState>(`/api/projects/${encodeURIComponent(projectId)}/autonomy`, input)).data,
  importRoadmap: async (projectId: string, input: { title?: string; markdown: string }) =>
    (await httpClient.post<AutoModeState>(`/api/projects/${encodeURIComponent(projectId)}/autonomy/roadmap`, input)).data,
  enqueueTask: async (projectId: string, input: { title?: string; instruction: string }) =>
    (await httpClient.post<{ state: AutoModeState; task: AutoModeItem; autoModeEnabled: boolean }>(`/api/projects/${encodeURIComponent(projectId)}/autonomy/tasks`, input)).data,
  reorderQueue: async (projectId: string, itemIds: string[]) =>
    (await httpClient.put<AutoModeState>(`/api/projects/${encodeURIComponent(projectId)}/autonomy/queue`, { itemIds })).data,
  resetQueueOrder: async (projectId: string) =>
    (await httpClient.delete<AutoModeState>(`/api/projects/${encodeURIComponent(projectId)}/autonomy/queue`)).data,
  resume: async (projectId: string) => (await httpClient.post<AutoModeState>(`/api/projects/${encodeURIComponent(projectId)}/autonomy/resume`)).data,
};
