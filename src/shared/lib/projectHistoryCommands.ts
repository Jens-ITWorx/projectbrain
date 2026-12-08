import type { Project, ReleaseArchiveRecord, ReviewDecisionReceiptRecord } from "./model";

type Dependencies = {
  findProject: (projectId: string) => Project | undefined;
  updateProject: (project: Project) => void;
  now?: () => string;
  makeLogId?: (historyEntryId: string) => string;
};

export const createProjectHistoryCommands = ({ findProject, updateProject, now: clock = () => new Date().toISOString(), makeLogId = (historyEntryId) => `log-history-delete-${historyEntryId}-${Date.now().toString(36)}` }: Dependencies) => {
  const deleteProjectHistoryEntry = (projectId: string, historyEntryId: string) => {
    const project = findProject(projectId);
    if (!project || !historyEntryId.trim() || project.hiddenHistoryEntryIds?.includes(historyEntryId)) return false;
    const now = clock();
    updateProject({ ...project, hiddenHistoryEntryIds: [...(project.hiddenHistoryEntryIds ?? []), historyEntryId], starterOperatingLog: [...(project.starterOperatingLog ?? []), {
      id: makeLogId(historyEntryId), projectId, timestamp: now, type: "project update", title: "History entry removed",
      summary: `History entry ${historyEntryId} was removed from the visible project history feed. Source data remains available in its original module.`, linkedEntityIds: [historyEntryId], source: "Project History",
    }] });
    return true;
  };

  const recordReviewDecisionReceipt = (projectId: string, receipt: ReviewDecisionReceiptRecord) => {
    const project = findProject(projectId);
    if (!project || !receipt.id.trim() || !receipt.reviewItemId.trim()) return false;
    const now = clock();
    const storedReceipt = { ...receipt, projectId, createdAt: receipt.createdAt || now };
    updateProject({ ...project,
      reviewDecisionReceipts: [storedReceipt, ...(project.reviewDecisionReceipts ?? []).filter((item) => item.id !== receipt.id)].slice(0, 80),
      starterOperatingLog: [...(project.starterOperatingLog ?? []), { id: `log-${receipt.id}`, projectId, timestamp: storedReceipt.createdAt, type: "review decision receipt", title: "Review decision receipt recorded", summary: `${receipt.summary}. ${receipt.nextStep}`, linkedEntityIds: [receipt.id, receipt.reviewItemId], source: "Review Queue" }], updatedAt: now,
    });
    return true;
  };

  const saveReleaseArchiveRecord = (projectId: string, record: ReleaseArchiveRecord) => {
    const project = findProject(projectId);
    if (!project || !record.id.trim()) return undefined;
    const now = clock();
    const archiveRecord: ReleaseArchiveRecord = { ...record, projectId, updatedAt: now, createdAt: record.createdAt || now };
    updateProject({ ...project,
      releaseArchiveRecords: [archiveRecord, ...(project.releaseArchiveRecords ?? []).filter((item) => item.id !== archiveRecord.id)].slice(0, 30),
      starterOperatingLog: [...(project.starterOperatingLog ?? []), { id: `log-${archiveRecord.id}`, projectId, timestamp: archiveRecord.updatedAt, type: "release archive", title: "Release archive saved", summary: `${archiveRecord.verdictLabel}: ${archiveRecord.summary}`, linkedEntityIds: [archiveRecord.id, ...archiveRecord.evidenceRecordIds], source: "Project History" }], updatedAt: now,
    });
    return archiveRecord;
  };

  return { deleteProjectHistoryEntry, recordReviewDecisionReceipt, saveReleaseArchiveRecord };
};
