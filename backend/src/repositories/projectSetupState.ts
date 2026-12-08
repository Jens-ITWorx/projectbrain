const persistedSetupKeys = [
  "activeContextPackId",
  "featureGroups",
  "memoryRules",
  "promptTemplates",
  "constraints",
  "principles",
  "firstRun",
  "starterContextPacks",
  "starterDocumentationItems",
  "starterReviewItems",
  "starterOperatingLog",
  "brainstorms",
  "codexSkills",
  "disabledCodexSkillIds",
  "workspaceState",
] as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const sanitizeProjectSetupState = (value: unknown): Record<string, unknown> => {
  if (!isRecord(value)) return {};

  return Object.fromEntries(
    persistedSetupKeys.flatMap((key) =>
      Object.prototype.hasOwnProperty.call(value, key) ? [[key, value[key]]] : [],
    ),
  );
};

export const projectSetupWorkspaceState = (value: unknown): Record<string, unknown> | undefined => {
  const setup = sanitizeProjectSetupState(value);
  return isRecord(setup.workspaceState) ? setup.workspaceState : undefined;
};

export const projectSetupActiveContextPackId = (value: unknown): string | undefined => {
  const setup = sanitizeProjectSetupState(value);
  return typeof setup.activeContextPackId === "string" && setup.activeContextPackId.trim()
    ? setup.activeContextPackId
    : undefined;
};

export const mergeProjectSetupState = <T extends Record<string, unknown>>(
  setupState: unknown,
  canonical: T,
): T => ({
  ...sanitizeProjectSetupState(setupState),
  ...canonical,
}) as T;
