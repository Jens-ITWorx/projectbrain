export type ProjectSortMode = "recommended" | "updated" | "health" | "blockers" | "name";
export type ProjectFilterMode = "all" | "attention" | "working" | "waiting" | "blocked" | "ready";

export const readProjectListView = (params: URLSearchParams) => {
  const sort = params.get("sort");
  const filter = params.get("filter");
  return {
    query: params.get("q") ?? "",
    sort: (["recommended", "updated", "health", "blockers", "name"].includes(sort ?? "") ? sort : "recommended") as ProjectSortMode,
    filter: (["all", "attention", "working", "waiting", "blocked", "ready"].includes(filter ?? "") ? filter : "all") as ProjectFilterMode,
  };
};

export const updateProjectListView = (params: URLSearchParams, changes: Partial<{ q: string; sort: ProjectSortMode; filter: ProjectFilterMode }>) => {
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(changes)) {
    if (!value || (key === "sort" && value === "recommended") || (key === "filter" && value === "all")) next.delete(key);
    else next.set(key, value);
  }
  return next;
};

export const projectMatchesQuery = (project: { id: string; name: string; description: string; domain: string }, query: string) => {
  const text = `${project.id} ${project.name} ${project.description} ${project.domain}`.toLocaleLowerCase();
  return query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean).every((word) => text.includes(word));
};
