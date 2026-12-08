import { ReviewStatus, type Prisma, type ReviewQueueItem } from "@prisma/client";

type ReviewAttentionRecord = Pick<ReviewQueueItem, "status" | "source" | "sourceType" | "createdBy">;

const isSyntheticSource = (value: string | null | undefined) => value?.toLowerCase().includes("smoke") ?? false;

/** Pending test and seed artefacts are evidence, not owner decisions. */
export const reviewRequiresHumanAttention = (record: ReviewAttentionRecord) =>
  record.status === ReviewStatus.pending &&
  record.createdBy !== "seed" &&
  !isSyntheticSource(record.source) &&
  !isSyntheticSource(record.sourceType);

export const humanAttentionReviewWhere = {
  deletedAt: null,
  status: ReviewStatus.pending,
  NOT: [
    { createdBy: "seed" },
    { source: { contains: "smoke", mode: "insensitive" } },
    { sourceType: { contains: "smoke", mode: "insensitive" } },
  ],
} satisfies Prisma.ReviewQueueItemWhereInput;
