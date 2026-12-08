export const initialLocalState = <T>(realMode: boolean, readLocal: () => T[]): T[] =>
  realMode ? [] : readLocal();

export const selectProjectsForMode = <T>(realMode: boolean, realProjects: T[], localProjects: T[], fixtureProjects: T[]): T[] => {
  if (realMode) return realProjects;
  const localIds = new Set(localProjects.map((item) => (item as { id?: unknown }).id));
  return [...fixtureProjects.map((item) => localProjects.find((local) => (local as { id?: unknown }).id === (item as { id?: unknown }).id) ?? item), ...localProjects.filter((item) => !fixtureProjects.some((fixture) => (fixture as { id?: unknown }).id === (item as { id?: unknown }).id && localIds.has((item as { id?: unknown }).id)))];
};
