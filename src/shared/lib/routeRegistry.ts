export type ProjectRouteKey = "overview" | "workspace" | "attention" | "results" | "activity";

export type ProjectRouteDefinition = {
  key: ProjectRouteKey;
  segment: string;
  label: string;
  shortLabel: string;
  description: string;
  workflow: "Home" | "Delivery" | "System";
};

/**
 * The five human-facing project destinations are defined once here. Technical
 * modules may still have their own routes, but they must not redefine the
 * product's primary project navigation.
 */
export const projectRouteRegistry: Readonly<Record<ProjectRouteKey, ProjectRouteDefinition>> = Object.freeze({
  overview: {
    key: "overview",
    segment: "overview",
    label: "Overzicht",
    shortLabel: "Overzicht",
    description: "Zie waar het project staat, wat ProjectBrain doet en wat jouw aandacht nodig heeft.",
    workflow: "Home",
  },
  workspace: {
    key: "workspace",
    segment: "workspace",
    label: "Opdracht geven",
    shortLabel: "Opdracht",
    description: "Vertel in gewone taal wat ProjectBrain moet onderzoeken, bouwen, herstellen of verbeteren.",
    workflow: "Home",
  },
  attention: {
    key: "attention",
    segment: "attention",
    label: "Jouw aandacht",
    shortLabel: "Aandacht",
    description: "Alleen beslissingen en blokkades waarvoor ProjectBrain jou echt nodig heeft.",
    workflow: "Delivery",
  },
  results: {
    key: "results",
    segment: "results",
    label: "Resultaten",
    shortLabel: "Resultaten",
    description: "Bekijk afgerond werk, controles en wat er concreet veranderd is.",
    workflow: "Delivery",
  },
  activity: {
    key: "activity",
    segment: "history",
    label: "Activiteit",
    shortLabel: "Activiteit",
    description: "Volg in gewone taal wat ProjectBrain heeft uitgevoerd.",
    workflow: "System",
  },
});

export const projectRoutePath = (projectId: string, key: ProjectRouteKey) =>
  `/projects/${encodeURIComponent(projectId)}/${projectRouteRegistry[key].segment}`;

export const projectEntryPath = (projectId: string) => `/projects/${encodeURIComponent(projectId)}`;

/** Older expert modules that only hold local sample data and are switched off against a real backend. */
const labSegments = new Set(["ai-actions", "browser-bridge", "checks", "review-board", "builds", "build-journal", "regression-memory", "regressions", "snapshots", "tasks", "bugs", "decisions"]);
export const isLabRoute = (path: string) => labSegments.has(path.split(/[?#]/)[0].split("/")[3] ?? "");

export const projectRoutePattern = (key: ProjectRouteKey) =>
  `/projects/:projectId/${projectRouteRegistry[key].segment}`;
