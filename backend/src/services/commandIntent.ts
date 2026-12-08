import { prisma } from "../db/prisma.js";
import { configureAutonomy, getAutonomyState, resumeAutonomy } from "../repositories/autonomyRepository.js";

export type CommandIntent = {
  objective: "continue" | "release" | "pause" | "prioritize_blockers" | "unknown";
  constraints: string[];
  allowedScope: Array<"required" | "committed" | "stretch" | "future">;
  policy: { deploy: "allowed" | "blocked" | "unchanged"; pauseAfterCurrent: boolean; automaticRecovery: boolean };
  requestedCompletionState: "next_runnable" | "definition_of_done" | "paused" | "unknown";
  source: "deterministic_command_parser";
  confidence: number;
  interpretation: string;
};

const json = (value: unknown) => JSON.parse(JSON.stringify(value));

export const parseCommandIntent = (input: string): CommandIntent => {
  const text = input.trim().toLocaleLowerCase("nl-BE");
  const continueWork = /\b(continue|doorgaan|verder|hervat|resume)\b/.test(text);
  const release = /\b(release|releas|opleveren|production|productie|ship)\b/.test(text);
  const pause = /\b(pause|pauzeer|stop|stopt)\b/.test(text);
  const blockers = /\b(blocker|blokker|belangrijkste|important|critical|kritiek)\b/.test(text);
  const noDeploy = /\b(don['’]?t|do not|geen|niet|zonder)\b[^.]{0,30}\b(deploy|deployment|deployen|uitrollen)\b/.test(text);
  const explicitDeploy = /\b(deploy|deployment|deployen|uitrollen)\b/.test(text) && !noDeploy;
  const pauseAfterCurrent = pause && /\b(after|na|current|huidig|huidige)\b/.test(text);
  const objective: CommandIntent["objective"] = release ? "release" : blockers ? "prioritize_blockers" : pause ? "pause" : continueWork ? "continue" : "unknown";
  const requestedCompletionState: CommandIntent["requestedCompletionState"] = release ? "definition_of_done" : pause ? "paused" : objective === "unknown" ? "unknown" : "next_runnable";
  const constraints = [
    ...(noDeploy ? ["Do not deploy or change deployment state."] : []),
    ...(pauseAfterCurrent ? ["Pause after the currently leased work item completes."] : []),
    ...(blockers ? ["Prioritize work with the highest downstream blocking impact."] : []),
  ];
  return {
    objective,
    constraints,
    allowedScope: ["required", "committed"],
    policy: { deploy: noDeploy ? "blocked" : explicitDeploy ? "allowed" : "unchanged", pauseAfterCurrent, automaticRecovery: !pause },
    requestedCompletionState,
    source: "deterministic_command_parser",
    confidence: objective === "unknown" ? 35 : 90,
    interpretation: objective === "unknown" ? "No supported operating command was detected; no action should be taken." : `Interpretation: ${objective.replaceAll("_", " ")}. ${constraints.length ? constraints.join(" ") : "Use normal ProjectBrain policy."}`,
  };
};

export const applyCommandIntent = async (projectIdOrSlug: string, intent: CommandIntent, actor = "owner") => {
  if (intent.objective === "unknown") throw new Error("COMMAND_INTENT_UNSUPPORTED");
  const project = await prisma.project.findFirst({ where: { deletedAt: null, OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }, { readableId: projectIdOrSlug }] }, select: { id: true } });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  let state = await getAutonomyState(project.id);
  if (intent.objective === "continue" || intent.objective === "release") {
    if (state.status === "blocked") await resumeAutonomy(project.id, actor);
    state = await configureAutonomy(project.id, { enabled: true, pauseAfterCurrent: false }, actor);
  } else if (intent.objective === "pause") {
    state = await configureAutonomy(project.id, { enabled: !intent.policy.pauseAfterCurrent, pauseAfterCurrent: intent.policy.pauseAfterCurrent }, actor);
  } else if (intent.objective === "prioritize_blockers") {
    state = await configureAutonomy(project.id, { enabled: true, pauseAfterCurrent: false, schedulingPolicy: "downstream-impact" }, actor);
  }
  const workspace = await prisma.workspaceState.findUnique({ where: { projectId: project.id }, select: { id: true, notesJson: true } });
  const notes = workspace?.notesJson && typeof workspace.notesJson === "object" && !Array.isArray(workspace.notesJson) ? workspace.notesJson as Record<string, unknown> : {};
  const automation = notes.automation && typeof notes.automation === "object" && !Array.isArray(notes.automation) ? notes.automation as Record<string, unknown> : {};
  const nextAutomation = { ...automation, ...(intent.policy.deploy !== "unchanged" ? { deploy: intent.policy.deploy === "allowed" } : {}), ...(intent.objective === "prioritize_blockers" ? { scheduling: "downstream-impact" } : {}) };
  if (workspace) await prisma.workspaceState.update({ where: { id: workspace.id }, data: { notesJson: json({ ...notes, automation: nextAutomation }), updatedBy: actor, sourceType: "command_control" } });
  return { intent, applied: true, state };
};
