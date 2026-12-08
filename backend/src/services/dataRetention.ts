import { prisma } from "../db/prisma.js";

const DAY_MS = 24 * 60 * 60_000;
const DELETE_BATCH_SIZE = 1_000;

type IdRow = { id: string };
type BatchedDelete = (cutoff: Date) => Promise<IdRow[]>;

// Deletes in bounded batches so a first run on a large table never holds one
// long transaction or a huge id list in memory.
const deleteInBatches = async (findBatch: BatchedDelete, deleteIds: (ids: string[]) => Promise<unknown>, cutoff: Date) => {
  let deleted = 0;
  for (;;) {
    const rows = await findBatch(cutoff);
    if (!rows.length) return deleted;
    await deleteIds(rows.map((row) => row.id));
    deleted += rows.length;
    if (rows.length < DELETE_BATCH_SIZE) return deleted;
  }
};

export type RetentionResult = {
  expiredIdempotencyRecords: number;
  expiredAuthSessions: number;
  mcpAuditEvents: number;
  activityEvents: number;
  workGraphAuditEvents: number;
  diagnosticRuns: number;
  publishedOutboxEvents: number;
};

/**
 * Expired idempotency records and sessions are always removed: they carry no
 * evidence value once expired. Audit, activity and outbox history are kept
 * forever unless an operator opts in with PROJECTBRAIN_EVENT_RETENTION_DAYS,
 * which preserves the audit contract by default.
 */
export const pruneRetainedData = async (eventRetentionDays: number, now = new Date()): Promise<RetentionResult> => {
  const expiredBefore = new Date(now.getTime() - DAY_MS);
  const [expiredIdempotencyRecords, expiredAuthSessions] = await Promise.all([
    prisma.idempotencyRecord.deleteMany({ where: { expiresAt: { lt: expiredBefore } } }).then((result) => result.count),
    prisma.authSession.deleteMany({ where: { expiresAt: { lt: expiredBefore } } }).then((result) => result.count),
  ]);
  const result: RetentionResult = { expiredIdempotencyRecords, expiredAuthSessions, mcpAuditEvents: 0, activityEvents: 0, workGraphAuditEvents: 0, diagnosticRuns: 0, publishedOutboxEvents: 0 };
  if (eventRetentionDays <= 0) return result;

  const cutoff = new Date(now.getTime() - eventRetentionDays * DAY_MS);
  const select = { id: true } as const;
  result.mcpAuditEvents = await deleteInBatches(
    (before) => prisma.mcpAuditEvent.findMany({ where: { createdAt: { lt: before } }, select, take: DELETE_BATCH_SIZE }),
    (ids) => prisma.mcpAuditEvent.deleteMany({ where: { id: { in: ids } } }), cutoff);
  result.activityEvents = await deleteInBatches(
    (before) => prisma.activityEvent.findMany({ where: { createdAt: { lt: before } }, select, take: DELETE_BATCH_SIZE }),
    (ids) => prisma.activityEvent.deleteMany({ where: { id: { in: ids } } }), cutoff);
  result.workGraphAuditEvents = await deleteInBatches(
    (before) => prisma.workGraphAuditEvent.findMany({ where: { createdAt: { lt: before } }, select, take: DELETE_BATCH_SIZE }),
    (ids) => prisma.workGraphAuditEvent.deleteMany({ where: { id: { in: ids } } }), cutoff);
  result.diagnosticRuns = await deleteInBatches(
    (before) => prisma.diagnosticRun.findMany({ where: { createdAt: { lt: before } }, select, take: DELETE_BATCH_SIZE }),
    (ids) => prisma.diagnosticRun.deleteMany({ where: { id: { in: ids } } }), cutoff);
  result.publishedOutboxEvents = await deleteInBatches(
    (before) => prisma.outboxEvent.findMany({ where: { createdAt: { lt: before }, publishedAt: { not: null } }, select, take: DELETE_BATCH_SIZE }),
    (ids) => prisma.outboxEvent.deleteMany({ where: { id: { in: ids } } }), cutoff);
  return result;
};
