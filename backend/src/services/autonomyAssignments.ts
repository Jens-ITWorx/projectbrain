import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { enqueueAutonomyTaskInState, getAutonomyProject, getAutonomyState, saveAutonomyState, type EnqueueAutonomyTaskInput } from "../repositories/autonomyRepository.js";

const json = (value: unknown): Prisma.InputJsonValue => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

export const enqueueAutonomyTask = async (projectIdOrSlug: string, input: EnqueueAutonomyTaskInput, actor = "owner") => {
  const project = await getAutonomyProject(projectIdOrSlug);
  const current = await getAutonomyState(project.id);
  const queued = enqueueAutonomyTaskInState(current, input, actor);
  const state = await saveAutonomyState(project, queued.state, actor);
  await prisma.operatingLogEntry.create({
    data: {
      projectId: project.id,
      slug: `log-autonomy-task-${queued.task.id}`,
      readableId: `log-autonomy-task-${queued.task.id}`,
      type: "assignment queued",
      title: `ProjectBrain-opdracht: ${queued.task.title}`,
      summary: queued.task.instruction ?? queued.task.title,
      linkedEntityIdsJson: json([queued.task.id, state.roadmap?.id].filter(Boolean)),
      source: "projectbrain_workspace",
      importance: "normal",
      payloadJson: json({ taskId: queued.task.id, autoModeEnabled: state.enabled }),
      provenanceJson: json({ createdFrom: "workspace_assignment", actor }),
    },
  });
  return { state, task: queued.task, autoModeEnabled: state.enabled };
};
