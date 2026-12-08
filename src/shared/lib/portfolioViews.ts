import type { PortfolioControlPlane } from "@/shared/api/portfolioTypes";
import type { SavedView } from "@/shared/api/operatingSystemTypes";

type PortfolioSectionKey = Exclude<keyof NonNullable<PortfolioControlPlane["sections"]>, "autonomousCoverage">;

const emptySections = (sections: NonNullable<PortfolioControlPlane["sections"]>) => ({
  needsYou: [],
  running: [],
  recovering: [],
  stalled: [],
  atRisk: [],
  recentlyDelivered: [],
  releaseReady: [],
  needsDeployment: [],
  autonomousCoverage: sections.autonomousCoverage,
});

const projectIdsFromSection = (items: Array<{ id: string; projectId?: string }>) => new Set(
  items.flatMap((item) => {
    if (item.projectId) return [item.projectId];
    const match = item.id.match(/^(?:attention|running|recovering|stalled):(.+)$/);
    return match?.[1] ? [match[1]] : [];
  }),
);

/**
 * Applies a persisted view to the existing portfolio read model. A view is a
 * filter, not a second page or scheduler: the same canonical sections remain
 * visible and only their relevant lanes are narrowed.
 */
export const applyPortfolioView = (controlPlane: PortfolioControlPlane, view?: SavedView): PortfolioControlPlane => {
  if (!view || view.scope !== "portfolio") return controlPlane;
  const focus = typeof view.filtersJson.focus === "string" ? view.filtersJson.focus : "custom";
  const sections = controlPlane.sections;
  if (!sections) return controlPlane;

  const filteredSections = emptySections(sections);
  const copy = (key: PortfolioSectionKey) => { filteredSections[key] = sections[key]; };
  if (focus === "attention") copy("needsYou");
  else if (focus === "active") { copy("running"); copy("recovering"); }
  else if (focus === "risk" || focus === "security" || focus === "ux-debt") { copy("atRisk"); copy("stalled"); }
  else if (focus === "release-ready") copy("releaseReady");
  else if (focus === "needs-deployment") copy("needsDeployment");
  else if (focus === "recently-changed") copy("recentlyDelivered");
  else if (focus === "stale") copy("stalled");
  else if (focus === "pinned") {
    const pinned = new Set(controlPlane.pinnedProjectIds ?? []);
    const onlyPinned = <T extends { projectId?: string }>(items: T[]) => items.filter((item) => Boolean(item.projectId && pinned.has(item.projectId)));
    return {
      ...controlPlane,
      projects: controlPlane.projects.filter((project) => pinned.has(project.id)),
      sections: {
        ...sections,
        needsYou: onlyPinned(sections.needsYou),
        running: onlyPinned(sections.running),
        recovering: onlyPinned(sections.recovering),
        stalled: onlyPinned(sections.stalled),
        atRisk: onlyPinned(sections.atRisk),
        recentlyDelivered: onlyPinned(sections.recentlyDelivered),
        releaseReady: onlyPinned(sections.releaseReady),
        needsDeployment: onlyPinned(sections.needsDeployment),
      },
    };
  } else {
    return controlPlane;
  }

  const relevantIds = new Set([
    ...projectIdsFromSection(filteredSections.needsYou),
    ...projectIdsFromSection(filteredSections.running),
    ...projectIdsFromSection(filteredSections.recovering),
    ...projectIdsFromSection(filteredSections.stalled),
    ...projectIdsFromSection(filteredSections.recentlyDelivered),
    ...projectIdsFromSection(filteredSections.releaseReady),
    ...projectIdsFromSection(filteredSections.needsDeployment),
  ]);
  const projects = focus === "security"
    ? controlPlane.projects.filter((project) => project.activeFindingCount > 0 || project.criticalFindingCount > 0)
    : focus === "stale"
      ? controlPlane.projects.filter((project) => Date.now() - Date.parse(project.lastSync) > 24 * 60 * 60_000)
      : focus === "recently-changed"
        ? controlPlane.projects.filter((project) => Date.now() - Date.parse(project.lastSync) <= 7 * 24 * 60 * 60_000)
      : focus === "risk" || focus === "ux-debt"
        ? controlPlane.projects.filter((project) => project.healthStatus !== "healthy")
        : controlPlane.projects.filter((project) => relevantIds.has(project.id));

  return {
    ...controlPlane,
    projects,
    sections: { ...filteredSections },
  };
};
