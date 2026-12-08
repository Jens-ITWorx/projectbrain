import type { Dispatch, SetStateAction } from "react";
import { realClient } from "@/shared/api/realClient";
import type { Project } from "@/shared/lib/model";

type LiveProjectUpdateInput = {
  currentProject: Project;
  updatedProject: Project;
  setProjects: Dispatch<SetStateAction<Project[]>>;
  setError: Dispatch<SetStateAction<string | undefined>>;
  reload: () => Promise<void>;
};

const supportedKeys = new Set(["name", "description", "domain", "status", "updatedAt", "lastSync"]);

export const getUnsupportedLiveProjectChanges = (currentProject: Project, updatedProject: Project) =>
  Object.keys(updatedProject).filter((key) =>
    !supportedKeys.has(key) && JSON.stringify(updatedProject[key as keyof Project]) !== JSON.stringify(currentProject[key as keyof Project]),
  );

export const applyLiveProjectUpdate = ({ currentProject, updatedProject, setProjects, setError, reload }: LiveProjectUpdateInput) => {
  const unsupportedChange = getUnsupportedLiveProjectChanges(currentProject, updatedProject)[0];
  if (unsupportedChange) {
    setError(`'${unsupportedChange}' is a local-only project mutation and was not applied in live mode. Use the corresponding database-backed module action.`);
    return false;
  }
  setProjects((projects) => projects.map((item) => item.id === updatedProject.id ? updatedProject : item));
  setError(undefined);
  void (async () => {
    try {
      await realClient.projects.updateProject(updatedProject.id, { name: updatedProject.name, description: updatedProject.description, domain: updatedProject.domain, status: updatedProject.status });
      await reload();
    } catch (error) {
      setProjects((projects) => projects.map((item) => item.id === currentProject.id ? currentProject : item));
      setError(error instanceof Error ? `Project update could not be saved: ${error.message}` : "Project update could not be saved.");
    }
  })();
  return true;
};
