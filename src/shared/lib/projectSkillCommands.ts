import type { Project, ProjectSkillSelection } from "./model";
import { applyRecommendedSkillsToProject, getActiveProjectSkills, getSkillNames, mergeProjectSkillSelection } from "./codexSkills";

type Dependencies = { findProject: (projectId: string) => Project | undefined; updateProject: (project: Project) => void; now?: () => string };

export const createProjectSkillCommands = ({ findProject, updateProject, now: clock = () => new Date().toISOString() }: Dependencies) => {
  const setProjectSkillEnabled = (projectId: string, skillId: string, enabled: boolean, notes?: string) => {
    const project = findProject(projectId);
    if (!project) return false;
    const now = clock();
    const nextProject = mergeProjectSkillSelection(project, skillId, enabled, "manual", notes);
    updateProject({ ...nextProject, starterOperatingLog: [...(nextProject.starterOperatingLog ?? []), {
      id: `log-skill-${skillId}-${enabled ? "enabled" : "disabled"}-${now}`, projectId, timestamp: now, type: "project update",
      title: enabled ? "Codex skill enabled" : "Codex skill disabled", summary: `${getSkillNames([skillId])[0]} was ${enabled ? "enabled" : "disabled"} for this project.`, linkedEntityIds: [skillId], source: "Skill Library",
    }] });
    return true;
  };

  const applyRecommendedProjectSkills = (projectId: string) => {
    const project = findProject(projectId);
    if (!project) return false;
    const now = clock();
    const nextProject = applyRecommendedSkillsToProject(project);
    const activeSkills = getActiveProjectSkills(nextProject);
    updateProject({ ...nextProject, starterOperatingLog: [...(nextProject.starterOperatingLog ?? []), {
      id: `log-skill-recommended-${now}`, projectId, timestamp: now, type: "project update", title: "Recommended Codex skills applied",
      summary: `${activeSkills.length} active Codex skills now guide Repo Builder, Prompt Builder and Execution Center.`, linkedEntityIds: activeSkills.map((skill) => skill.id), source: "Skill Library",
    }] });
    return true;
  };

  const updateProjectSkillSelection = (projectId: string, selection: ProjectSkillSelection) => {
    const project = findProject(projectId);
    if (!project || !selection.skillId.trim()) return false;
    updateProject({ ...project, codexSkills: [{ ...selection, updatedAt: clock() }, ...(project.codexSkills ?? []).filter((item) => item.skillId !== selection.skillId)] });
    return true;
  };

  return { setProjectSkillEnabled, applyRecommendedProjectSkills, updateProjectSkillSelection };
};
