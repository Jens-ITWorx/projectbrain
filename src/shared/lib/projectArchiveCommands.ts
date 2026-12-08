import type { Project } from "./model";

type ArchiveField =
  | "repoExpansionBriefs"
  | "repoBlueprints"
  | "repoDeliveryPackages"
  | "repositoryIntakes"
  | "codexHandoffs"
  | "codexSessionPacks"
  | "handoffReviews"
  | "codexExecutionFeedback"
  | "repoStateSnapshots"
  | "repoWorkPlans";

type ArchiveDescriptor = {
  field: ArchiveField;
  marker: "status" | "archived";
  title: string;
  summary: (entityId: string) => string;
  source: string;
  logType?: "project update" | "codex-session-pack";
  logPrefix?: string;
};

type Dependencies = {
  findProject: (projectId: string) => Project | undefined;
  updateProject: (project: Project) => void;
  now?: () => string;
  nonce?: () => string;
};

const descriptors = {
  repoExpansionBrief: {
    field: "repoExpansionBriefs", marker: "status", title: "Repo expansion brief archived",
    summary: (id) => `${id} was archived from active repo-builder expansion recommendations.`, source: "Repo Builder",
  },
  repoBlueprint: {
    field: "repoBlueprints", marker: "status", title: "Repo blueprint archived",
    summary: (id) => `${id} was archived from active repo-builder recommendations.`, source: "Repo Builder",
  },
  repoDeliveryPackage: {
    field: "repoDeliveryPackages", marker: "status", title: "Repo delivery package archived",
    summary: (id) => `${id} was archived from active repo-builder delivery packages.`, source: "Repo Builder",
  },
  repositoryIntake: {
    field: "repositoryIntakes", marker: "status", title: "Repository intake archived",
    summary: (id) => `${id} was archived from active repository intake evidence.`, source: "Repo Builder",
  },
  codexHandoff: {
    field: "codexHandoffs", marker: "archived", title: "Codex handoff archived",
    summary: (id) => `${id} was archived from active Codex handoffs.`, source: "Codex Handoff Quality Engine",
  },
  codexSessionPack: {
    field: "codexSessionPacks", marker: "archived", title: "Codex session pack archived",
    summary: (id) => id, source: "Session Packs", logType: "codex-session-pack", logPrefix: "session-pack-archive-log",
  },
  handoffReview: {
    field: "handoffReviews", marker: "archived", title: "Handoff impact review archived",
    summary: (id) => `${id} was archived from active handoff impact reviews.`, source: "Handoff Review & Diff Simulation",
  },
  codexExecutionFeedback: {
    field: "codexExecutionFeedback", marker: "archived", title: "Execution feedback archived",
    summary: (id) => `${id} was archived from active execution feedback evidence.`, source: "Codex Execution Feedback Intake",
  },
  repoStateSnapshot: {
    field: "repoStateSnapshots", marker: "status", title: "Repo state snapshot archived",
    summary: (id) => `${id} was archived from active repo state snapshots.`, source: "Repo Builder",
  },
  repoWorkPlan: {
    field: "repoWorkPlans", marker: "status", title: "Repo work plan archived",
    summary: (id) => `${id} was archived from active repo-builder work plans.`, source: "Repo Builder",
  },
} satisfies Record<string, ArchiveDescriptor>;

export const createProjectArchiveCommands = ({
  findProject,
  updateProject,
  now = () => new Date().toISOString(),
  nonce = () => Date.now().toString(36),
}: Dependencies) => {
  const archive = (projectId: string, entityId: string, descriptor: ArchiveDescriptor) => {
    const project = findProject(projectId);
    if (!project) return false;
    const collection = (project[descriptor.field] ?? []) as Array<{ id: string; updatedAt?: string; status?: string; archived?: boolean }>;
    const existing = collection.find((entity) => entity.id === entityId);
    if (!existing) return false;
    const timestamp = now();
    const nextCollection = collection.map((entity) => entity.id === entityId
      ? { ...entity, ...(descriptor.marker === "status" ? { status: "archived" } : { archived: true }), updatedAt: timestamp }
      : entity);
    updateProject({
      ...project,
      [descriptor.field]: nextCollection,
      starterOperatingLog: [...(project.starterOperatingLog ?? []), {
        id: `${descriptor.logPrefix ?? "log-archive"}-${entityId}-${nonce()}`,
        projectId,
        timestamp,
        type: descriptor.logType ?? "project update",
        title: descriptor.title,
        summary: descriptor.summary(entityId),
        linkedEntityIds: [entityId],
        source: descriptor.source,
      }],
      ...(descriptor.field === "codexSessionPacks" ? { updatedAt: timestamp } : {}),
    } as Project);
    return true;
  };

  return {
    archiveRepoExpansionBrief: (projectId: string, id: string) => archive(projectId, id, descriptors.repoExpansionBrief),
    archiveRepoBlueprint: (projectId: string, id: string) => archive(projectId, id, descriptors.repoBlueprint),
    archiveRepoDeliveryPackage: (projectId: string, id: string) => archive(projectId, id, descriptors.repoDeliveryPackage),
    archiveRepositoryIntake: (projectId: string, id: string) => archive(projectId, id, descriptors.repositoryIntake),
    archiveCodexHandoff: (projectId: string, id: string) => archive(projectId, id, descriptors.codexHandoff),
    archiveCodexSessionPack: (projectId: string, id: string) => archive(projectId, id, descriptors.codexSessionPack),
    archiveHandoffReview: (projectId: string, id: string) => archive(projectId, id, descriptors.handoffReview),
    archiveCodexExecutionFeedback: (projectId: string, id: string) => archive(projectId, id, descriptors.codexExecutionFeedback),
    archiveRepoStateSnapshot: (projectId: string, id: string) => archive(projectId, id, descriptors.repoStateSnapshot),
    archiveRepoWorkPlan: (projectId: string, id: string) => archive(projectId, id, descriptors.repoWorkPlan),
  };
};
