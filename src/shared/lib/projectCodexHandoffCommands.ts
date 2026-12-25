import type { CodexHandoff, Project } from "./model";
import {
  generateCodexHandoffFromDeliveryPackage,
  generateCodexHandoffFromRepoGap,
  generateCodexHandoffFromRepoState,
  generateCodexHandoffFromWorkPlan,
} from "./codexHandoff";
import { generateCodexSessionPack as buildCodexSessionPack } from "./codexSessionPack";

type Dependencies = {
  findProject: (projectId: string) => Project | undefined;
  updateProject: (project: Project) => void;
  now?: () => string;
};

type HandoffInput = { sourceType: CodexHandoff["sourceType"]; sourceId: string };

export const createProjectCodexHandoffCommands = ({ findProject, updateProject, now: clock = () => new Date().toISOString() }: Dependencies) => {
  const generateCodexHandoff = (projectId: string, input: HandoffInput) => {
    const project = findProject(projectId);
    if (!project) return undefined;
    const handoff =
      input.sourceType === "delivery-package" ? generateCodexHandoffFromDeliveryPackage(project, input.sourceId) :
      input.sourceType === "repo-gap" ? generateCodexHandoffFromRepoGap(project, input.sourceId) :
      input.sourceType === "work-plan" ? generateCodexHandoffFromWorkPlan(project, input.sourceId) :
      input.sourceType === "repo-state-snapshot" ? generateCodexHandoffFromRepoState(project, input.sourceId) :
      undefined;
    if (!handoff) return undefined;
    const now = clock();
    const existing = project.codexHandoffs?.find((item) => item.id === handoff.id);
    const nextHandoff = existing ? { ...handoff, createdAt: existing.createdAt, updatedAt: now } : handoff;
    const nextHandoffs = existing
      ? (project.codexHandoffs ?? []).map((item) => item.id === handoff.id ? nextHandoff : item)
      : [nextHandoff, ...(project.codexHandoffs ?? [])];
    updateProject({
      ...project,
      codexHandoffs: nextHandoffs,
      starterOperatingLog: [
        ...(project.starterOperatingLog ?? []),
        {
          id: `log-${nextHandoff.id}-${now}`,
          projectId,
          timestamp: now,
          type: "project update",
          title: existing ? "Codex handoff refreshed" : "Codex handoff generated",
          summary: `${nextHandoff.title} has ${nextHandoff.qualityScore.score}% quality, ${nextHandoff.allowedFiles.length} allowed files, ${nextHandoff.validationMatrix.length} validation commands and ${nextHandoff.warnings.length} ${nextHandoff.warnings.length === 1 ? "warning" : "warnings"}.`,
          linkedEntityIds: [nextHandoff.id, nextHandoff.source.id ?? "", nextHandoff.linkedDeliveryPackageId ?? "", nextHandoff.linkedWorkPlanId ?? "", nextHandoff.linkedRepoStateSnapshotId ?? "", nextHandoff.linkedRepositoryIntakeId ?? "", ...nextHandoff.linkedGapIds, ...nextHandoff.linkedSkillIds].filter(Boolean),
          source: "Codex Handoff Quality Engine",
        },
      ],
    });
    return nextHandoff;
  };

  const generateCodexSessionPack = (projectId: string, handoffId: string) => {
    const project = findProject(projectId);
    if (!project) return undefined;
    const pack = buildCodexSessionPack(project, handoffId);
    if (!pack) return undefined;
    const now = clock();
    const existing = project.codexSessionPacks?.find((item) => item.id === pack.id);
    const nextPack = existing ? { ...pack, createdAt: existing.createdAt, updatedAt: now } : pack;
    const nextPacks = existing
      ? (project.codexSessionPacks ?? []).map((item) => item.id === pack.id ? nextPack : item)
      : [nextPack, ...(project.codexSessionPacks ?? [])];
    updateProject({
      ...project,
      codexSessionPacks: nextPacks,
      starterOperatingLog: [
        ...(project.starterOperatingLog ?? []),
        {
          id: `session-pack-log-${nextPack.id}-${now}`,
          projectId: project.id,
          timestamp: now,
          type: "codex-session-pack",
          title: existing ? "Codex session pack refreshed" : "Codex session pack generated",
          summary: `${nextPack.title}: ${nextPack.qualityScore.score}% quality, ${nextPack.validationPlan.requiredCommands.length} required validation ${nextPack.validationPlan.requiredCommands.length === 1 ? "commando" : "commando's"}.`,
          linkedEntityIds: [nextPack.id, nextPack.linkedHandoffId, ...(nextPack.linkedHandoffReviewId ? [nextPack.linkedHandoffReviewId] : [])],
          source: "Session Packs",
        },
      ],
      updatedAt: now,
    });
    return nextPack;
  };

  return { generateCodexHandoff, generateCodexSessionPack };
};
