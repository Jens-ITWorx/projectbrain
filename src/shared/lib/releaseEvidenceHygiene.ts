export type ReleaseEvidenceHygieneRecord = {
  id: string;
  capturedAt: string;
  source: string;
  status: string;
  verificationState: string;
  createdBy: string;
  command?: string;
};

export type ReleaseEvidenceRetentionClass = "operator-proof" | "smoke-proof" | "smoke-review";

const smokePattern = /\b(smoke|rc\d+)\b/i;

export const isReleaseEvidenceSmokeRecord = (record: ReleaseEvidenceHygieneRecord) =>
  smokePattern.test(record.source) ||
  smokePattern.test(record.createdBy) ||
  smokePattern.test(record.command ?? "");

export const getReleaseEvidenceRetentionClass = (record: ReleaseEvidenceHygieneRecord): ReleaseEvidenceRetentionClass => {
  if (!isReleaseEvidenceSmokeRecord(record)) return "operator-proof";
  return record.verificationState === "verified" || record.status === "verified" ? "smoke-proof" : "smoke-review";
};

export const releaseEvidenceRetentionLabels: Record<ReleaseEvidenceRetentionClass, string> = {
  "operator-proof": "Operator proof",
  "smoke-proof": "Smoke proof",
  "smoke-review": "Smoke review",
};

export const releaseEvidenceRetentionDescriptions: Record<ReleaseEvidenceRetentionClass, string> = {
  "operator-proof": "Keep as release evidence. This was captured by an operator or release procedure.",
  "smoke-proof": "Keep as automated verification evidence. It may be filtered separately from operator proof.",
  "smoke-review": "Review before relying on this record. The smoke source is visible, but verification is not final.",
};

export const buildReleaseEvidenceHygieneSummary = <TRecord extends ReleaseEvidenceHygieneRecord>(records: TRecord[]) => {
  const smokeRecords = records.filter(isReleaseEvidenceSmokeRecord);
  const operatorRecords = records.filter((record) => !isReleaseEvidenceSmokeRecord(record));
  const verifiedRecords = records.filter((record) => record.verificationState === "verified" || record.status === "verified");
  const sortedSmokeRecords = [...smokeRecords].sort(
    (left, right) => new Date(right.capturedAt).getTime() - new Date(left.capturedAt).getTime(),
  );

  return {
    totalRecords: records.length,
    verifiedRecords: verifiedRecords.length,
    smokeRecords,
    operatorRecords,
    smokeCount: smokeRecords.length,
    operatorCount: operatorRecords.length,
    latestSmokeRecord: sortedSmokeRecords[0],
    policySummary:
      "Keep verified smoke records as reproducible release proof, keep operator proof as audit evidence, and filter smoke records separately during review instead of deleting them.",
  };
};
