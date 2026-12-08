import type { BrainstormSeed, BrainstormSession, Project } from "./model";
import {
  addBrainstormBlueprintSeedToProject,
  addBrainstormContextPackToProject,
  addBrainstormDocumentationToProject,
  addBrainstormFeatureToProject,
  addBrainstormInitiativeToProject,
  createBrainstormSession,
} from "./brainstormEngine";

type ProjectBrainstormCommandDependencies = {
  findProject: (projectId: string) => Project | undefined;
  updateProject: (project: Project) => void;
  now?: () => string;
};

export const createProjectBrainstormCommands = ({
  findProject,
  updateProject,
  now = () => new Date().toISOString(),
}: ProjectBrainstormCommandDependencies) => {
  const createBrainstorm = (
    projectId: string,
    seed: BrainstormSeed,
    generatedBy: BrainstormSession["generatedBy"] = "manual",
  ) => {
    const project = findProject(projectId);
    if (!project) return undefined;
    const session = createBrainstormSession(project, seed, generatedBy);
    updateProject({
      ...project,
      brainstorms: [session, ...(project.brainstorms ?? [])],
      starterOperatingLog: [
        ...(project.starterOperatingLog ?? []),
        {
          id: `log-${session.id}-created`,
          projectId,
          timestamp: session.createdAt,
          type: "project update",
          title: "Brainstorm CPU session created",
          summary: `${session.title} generated ${session.ideas.length} ideas and ${session.outcomes.length} outcome candidates.`,
          linkedEntityIds: [session.id],
          source: "Brainstorm CPU",
        },
      ],
    });
    return session;
  };

  const updateBrainstorm = (projectId: string, session: BrainstormSession) => {
    const project = findProject(projectId);
    if (!project) return;
    updateProject({
      ...project,
      brainstorms: (project.brainstorms ?? []).map((item) =>
        item.id === session.id ? { ...session, updatedAt: now() } : item,
      ),
    });
  };

  const convert = (
    projectId: string,
    sessionId: string,
    converter: (project: Project, session: BrainstormSession) => Project,
  ) => {
    const project = findProject(projectId);
    const session = project?.brainstorms?.find((item) => item.id === sessionId);
    if (!project || !session) return;
    updateProject(converter(project, session));
  };

  return {
    createBrainstorm,
    updateBrainstorm,
    convertBrainstormToFeature: (projectId: string, sessionId: string) =>
      convert(projectId, sessionId, addBrainstormFeatureToProject),
    convertBrainstormToDocumentation: (projectId: string, sessionId: string) =>
      convert(projectId, sessionId, addBrainstormDocumentationToProject),
    convertBrainstormToContextPack: (projectId: string, sessionId: string) =>
      convert(projectId, sessionId, addBrainstormContextPackToProject),
    convertBrainstormToBlueprintSeed: (projectId: string, sessionId: string) =>
      convert(projectId, sessionId, addBrainstormBlueprintSeedToProject),
    convertBrainstormToInitiative: (projectId: string, sessionId: string) =>
      convert(projectId, sessionId, addBrainstormInitiativeToProject),
  };
};
