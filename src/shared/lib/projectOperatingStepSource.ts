import type { Project } from "@/shared/lib/model";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { getInitiativesForProject, getReviewQueueItemsForProject } from "@/shared/lib/projectbrainSelectors";
import { getProjectOperatingStep } from "@/shared/lib/projectOperatingStep";

/**
 * Resolves a project's operating step from the same attention sources that
 * Overzicht and Jouw aandacht use. In local (demo) mode those pages also count
 * the local review queue and local initiatives; without this the catalogue
 * and the sidebar could report "ProjectBrain werkt" while the project itself
 * shows open decisions.
 */
export const getProjectOperatingStepFromSources = (project: Project) => {
  if (projectBrainClientMode === "real" || project.resourceCounts?.attentionItems !== undefined) return getProjectOperatingStep(project);
  return getProjectOperatingStep({
    ...project,
    initiatives: project.initiatives ?? getInitiativesForProject(project.id),
    starterReviewItems: [...(project.starterReviewItems ?? []), ...getReviewQueueItemsForProject(project.id)],
  });
};
