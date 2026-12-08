import type { ID } from "./types";
import type { BackendHealthStatus, BackendSystemReadinessStatus } from "./systemTypes";
import { httpClient } from "./httpClient";
import type { AttentionResponse, AutonomySimulation, CommandIntent, CompletionEvaluation, DiagnosticHistoryEntry, DiagnosticReport, EvidenceGraphResponse, ProjectKnowledgeResponse, ProjectPulse, WorkGraphSnapshot } from "./operatingSystemTypes";

export const healthApi = {
  getHealth: () => httpClient.get<BackendHealthStatus>("/api/health"),
  getSystemReadiness: () => httpClient.get<BackendSystemReadinessStatus>("/api/system/readiness"),
};

export const operatingSystemApi = {
  getWorkGraph: (projectId: ID) => httpClient.get<WorkGraphSnapshot>(`/api/projects/${projectId}/work-graph`),
  getDefinitionOfDone: (projectId: ID) => httpClient.get<CompletionEvaluation>(`/api/projects/${projectId}/definition-of-done`),
  saveDefinitionOfDone: (projectId: ID, requirements: CompletionEvaluation["requirements"]) => httpClient.put<CompletionEvaluation>(`/api/projects/${projectId}/definition-of-done`, { requirements }),
  getSimulation: (projectId: ID) => httpClient.get<AutonomySimulation>(`/api/projects/${projectId}/autonomy/simulation`),
  getAttention: (projectId: ID) => httpClient.get<AttentionResponse>(`/api/projects/${projectId}/attention`),
  getProjectKnowledge: (projectId: ID) => httpClient.get<ProjectKnowledgeResponse>(`/api/projects/${projectId}/project-knowledge`),
  getEvidenceGraph: (projectId: ID) => httpClient.get<EvidenceGraphResponse>(`/api/projects/${projectId}/evidence-graph`),
  runDiagnostics: (projectId?: ID) => projectId ? httpClient.post<DiagnosticReport>(`/api/projects/${projectId}/diagnostics`, { repairSafe: true }) : httpClient.post<DiagnosticReport>("/api/diagnostics", { repairSafe: true }),
  getDiagnosticHistory: (projectId?: ID, limit = 10) => httpClient.get<{ items: DiagnosticHistoryEntry[] }>(`/api/diagnostics/history?${new URLSearchParams({ ...(projectId ? { projectId } : {}), limit: String(limit) })}`),
  getPulse: (projectId: ID, window: "24h" | "7d" | "30d" = "7d") => httpClient.get<ProjectPulse>(`/api/projects/${projectId}/pulse?window=${window}`),
  interpretCommand: (command: string, projectId?: ID, apply = false) => projectId ? httpClient.post<{ projectId: ID; intent: CommandIntent; applied?: boolean; state?: unknown }>(`/api/projects/${projectId}/commands/interpret`, { command, apply }) : httpClient.post<CommandIntent>("/api/commands/interpret", { command, apply }),
};
