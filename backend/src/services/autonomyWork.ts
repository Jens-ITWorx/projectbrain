import type { AutonomyRoadmapItem, AutonomyRoadmapPhase, AutonomyWorkKind } from "../repositories/autonomyRepository.js";
import { randomUUID } from "node:crypto";

export const workPrompt = (kind: AutonomyWorkKind, phase: AutonomyRoadmapPhase, item?: AutonomyRoadmapItem) => {
  if (kind === "brainstorm") return `Review phase '${phase.title}' against ${phase.objective}. Inspect current repository and delivery evidence. Report only missing actionable tasks; report success without new tasks when the phase has converged.`;
  if (kind === "implement") return `Complete '${item?.title}' in '${phase.title}'. User instruction: ${item?.instruction ?? item?.title}. Objective: ${phase.objective}. Auto Mode authorizes ordinary implementation and validated PR merge; do not ask for routine approval. ${item?.deliveryId ? `Resume delivery '${item.deliveryId}' and its existing branch/PR; do not create a replacement.` : "List existing deliveries first and reuse matching unfinished work before creating a delivery."} Read the repo, implement and inspect the trusted repository validationMode. For protected_source, run proportionate local/isolated checks, record_feature_validation against the server-observed head, and use normal native PR protection/review; never start runners or Actions or manufacture successful CI. For ci_v1 only, use its actual configured exact-head validation contract. Repair failures on the SAME branch and revalidate the changed head. Open the PR and merge_feature_delivery with the current SHA only after the applicable native review/security gates pass. Source merge, deployment and actual lab acceptance remain separate evidence. A PR awaiting checks or merge is unfinished work. Always report delivery_id, including failed/blocked reports. Report necessary repair tasks in discovered_tasks on failure so they run before retrying this item. Technical failures remain retryable; only actual missing authorization, credentials or product decisions need a human. Never weaken checks or create empty commits to trigger a workflow.`;
  return `Independently validate phase '${phase.title}' against ${phase.objective}. Inspect repository/runtime evidence and all linked deliveries. Pending PRs or missing validation are incomplete. Report failed with discovered tasks for remaining gaps; report success only after the objective is satisfied.`;
};

export const addDiscoveredTasks = (phase: AutonomyRoadmapPhase, tasks: string[], options: { scope?: "required" | "committed" | "future"; source?: "brainstorm" | "recovery" } = {}) => {
  const scope = options.scope ?? "future";
  const source = options.source ?? "brainstorm";
  const added: string[] = [];
  for (const raw of tasks) {
    const title = raw.trim();
    if (!title) continue;
    const existing = phase.items.find((item) => item.title.toLowerCase() === title.toLowerCase());
    if (existing) {
      // A failure can promote an already-known brainstorm candidate when the
      // executor has identified it as a necessary repair prerequisite.
      if (scope !== "future" && (existing.scope === "future" || existing.scope === "stretch")) {
        existing.scope = scope;
        existing.source = source;
        added.push(title);
      }
      continue;
    }
    // Brainstorm output is an explicit backlog suggestion. It is visible in the
    // work graph, but it cannot silently enlarge Required + Committed scope.
    // Failure-discovered prerequisites use the recovery source and are promoted
    // into the current committed execution scope intentionally.
    phase.items.push({ id: `${phase.id}-discovered-${randomUUID()}`, title, source, scope, createdAt: new Date().toISOString(), status: "pending", attempts: 0 });
    added.push(title);
  }
  return added;
};

export const orderAutonomyRepairs = (phase: AutonomyRoadmapPhase, item: AutonomyRoadmapItem, titles: string[]) => {
  const requested = new Set(titles.map((title) => title.trim().toLowerCase()));
  const repairs = phase.items.filter((candidate) => candidate.id !== item.id && candidate.status !== "completed" && requested.has(candidate.title.toLowerCase()));
  const reaches = (id: string, target: string, seen = new Set<string>()): boolean => {
    if (id === target) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return (phase.items.find((candidate) => candidate.id === id)?.dependsOn ?? []).some((dependency) => reaches(dependency, target, seen));
  };
  if (repairs.some((repair) => reaches(repair.id, item.id))) throw new Error("AUTO_MODE_DEPENDENCY_CYCLE");
  if (repairs.length) item.dependsOn = [...new Set([...(item.dependsOn ?? []), ...repairs.map((repair) => repair.id)])];
  return repairs.length > 0;
};

export const isAutonomyItemReady = (phase: AutonomyRoadmapPhase, item: AutonomyRoadmapItem) =>
  item.status === "pending" && item.scope !== "future" && item.scope !== "stretch"
  && (item.dependsOn ?? []).every((id) => phase.items.some((candidate) => candidate.id === id && candidate.status === "completed"));

export const isAutonomyItemInExecutionScope = (item: AutonomyRoadmapItem) => item.scope !== "future" && item.scope !== "stretch";

export const hasOpenAutonomyExecutionItems = (phase: AutonomyRoadmapPhase) => phase.items.some((item) => item.status !== "completed" && isAutonomyItemInExecutionScope(item));
