const DAY_MS = 24 * 60 * 60 * 1000;
export const OLD_FINDING_EVIDENCE_DAYS = 7;

function validTimestamp(value?: string): number | undefined {
  if (!value?.trim()) return undefined;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : undefined;
}

/** Observation is a scan time, never a substitute for the source event time. */
export function getFindingEvidenceAge(completedAt?: string, now = Date.now()) {
  const timestamp = validTimestamp(completedAt);
  if (timestamp === undefined || !Number.isFinite(now) || timestamp > now) {
    return { ageLabel: "Ouderdom onbekend", isOld: false, completedAt: undefined };
  }
  const elapsed = now - timestamp;
  const days = Math.floor(elapsed / DAY_MS);
  return {
    ageLabel: days === 0 ? "Minder dan 1 dag oud" : `${days} ${days === 1 ? "dag" : "dagen"} oud`,
    isOld: elapsed > OLD_FINDING_EVIDENCE_DAYS * DAY_MS,
    completedAt: new Date(timestamp).toISOString(),
  };
}

export function formatFindingTimestamp(value?: string): string {
  const timestamp = validTimestamp(value);
  return timestamp === undefined ? "Onbekend" : new Date(timestamp).toLocaleString("nl-BE");
}

export function latestObservedOccurrence<T extends { observed: boolean; createdAt: string }>(occurrences?: T[]): T | undefined {
  return occurrences?.filter((occurrence) => occurrence.observed).reduce<T | undefined>((latest, occurrence) => {
    if (!latest) return occurrence;
    return (validTimestamp(occurrence.createdAt) ?? -Infinity) > (validTimestamp(latest.createdAt) ?? -Infinity) ? occurrence : latest;
  }, undefined);
}
