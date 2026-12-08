const LAST_ACTIVE_PROJECT_STORAGE_KEY = "projectbrain.lastActiveProject.v1";

const readLastActiveProjectId = () => {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(LAST_ACTIVE_PROJECT_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
};

export const readActiveProjectIdFromLocation = () => {
  if (typeof window === "undefined") return "";
  const match = window.location.pathname.match(/^\/projects\/([^/]+)/);
  const projectId = match?.[1] ? decodeURIComponent(match[1]) : "";
  return projectId && projectId !== "new" ? projectId : readLastActiveProjectId();
};

export const rememberActiveProjectId = (projectId: string) => {
  if (!projectId || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LAST_ACTIVE_PROJECT_STORAGE_KEY, projectId);
  } catch {
    // The active project still works for this session when storage is unavailable.
  }
};
