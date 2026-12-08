import type { RunnerStatisticsSnapshot } from "@/shared/api/portfolioTypes";

type HistoryPoint = RunnerStatisticsSnapshot["history"][number];
type HistoryMetric = "activeJobs" | "queuedJobs" | "cpuUsed" | "memoryUsedBytes";
const MAX_CONTIGUOUS_HISTORY_GAP_MS = 5 * 60 * 1_000;

export type SnapshotFreshness = "current" | "last-known" | "unknown";
export const isLatestSnapshotRequest = (requestSequence: number, currentSequence: number) => requestSequence === currentSequence;

export const classifySnapshotFreshness = (input: { generatedAt?: string; receivedAt?: number; failed?: boolean; unavailable?: boolean; stale?: boolean; notConfigured?: boolean }, now = Date.now()): SnapshotFreshness => {
  const parsedGeneratedAt = input.generatedAt === undefined ? undefined : Date.parse(input.generatedAt);
  const sourceTime = input.generatedAt === undefined ? input.receivedAt : parsedGeneratedAt;
  if (sourceTime === undefined || !Number.isFinite(sourceTime) || sourceTime > now + 30_000) return "unknown";
  if (input.unavailable) return "unknown";
  if (input.notConfigured) return "unknown";
  if (input.stale || input.failed) return "last-known";
  return now - sourceTime > 120_000 ? "last-known" : "current";
};

export const formatRunnerDuration = (seconds: number | null | undefined): string => {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return "?";
  if (seconds < 60) return `${Math.round(seconds)} s`;
  if (seconds < 3_600) return `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} s`;
  const hours = Math.floor(seconds / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  return minutes ? `${hours} u ${minutes} min` : `${hours} u`;
};

export const formatRunnerBytes = (bytes: number | null | undefined): string => {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return "?";
  if (bytes < 1_024) return `${Math.round(bytes)} B`;
  const units = ["KiB", "MiB", "GiB", "TiB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1_024 && unit < units.length) { value /= 1_024; unit += 1; }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit - 1]}`;
};

export const runnerStatisticsFreshnessLabel = (
  status: RunnerStatisticsSnapshot["status"],
  generatedAt: string,
  now = Date.now(),
): string => {
  if (status === "not_configured") return "Niet geconfigureerd";
  if (status === "unavailable") return "Onbeschikbaar";
  const generatedMs = Date.parse(generatedAt);
  if (!Number.isFinite(generatedMs) || generatedMs > now + 30_000) return "Tijdstip onbekend";
  const ageSeconds = Math.max(0, Math.floor((now - generatedMs) / 1_000));
  if (ageSeconds > 120) return "Verouderd";
  if (status === "degraded") return `Gedeeltelijk · ${ageSeconds} s geleden`;
  return `${ageSeconds} s geleden`;
};

export const runnerStatisticsCoverageLabel = (coverage: RunnerStatisticsSnapshot["window"]["coverage"]): string => {
  if (coverage === "complete") return "Volledig venster";
  if (coverage === "bounded") return "Begrensde steekproef";
  return "Geen bruikbare steekproef";
};

export const runnerStatisticsSparklinePath = (
  history: HistoryPoint[],
  metric: HistoryMetric,
  width = 320,
  height = 48,
): string | null => {
  const values = history.map((point) => {
    const value = point[metric];
    const timestamp = Date.parse(point.at);
    return typeof value === "number" && Number.isFinite(value) && value >= 0 && Number.isFinite(timestamp) ? { timestamp, value } : null;
  });
  const observed = values.filter((point): point is { timestamp: number; value: number } => point !== null);
  if (!observed.length) return null;
  const max = Math.max(...observed.map((point) => point.value), 1);
  const validTimestamps = history.map((point) => Date.parse(point.at)).filter(Number.isFinite);
  const minTimestamp = Math.min(...validTimestamps);
  const span = Math.max(Math.max(...validTimestamps) - minTimestamp, 1);
  let activeSegment = false;
  let previousTimestamp: number | null = null;
  return values.map((point) => {
    if (!point) {
      activeSegment = false;
      previousTimestamp = null;
      return "";
    }
    if (previousTimestamp !== null && point.timestamp - previousTimestamp > MAX_CONTIGUOUS_HISTORY_GAP_MS) activeSegment = false;
    const x = ((point.timestamp - minTimestamp) / span) * width;
    const y = height - (point.value / max) * (height - 4) - 2;
    const command = activeSegment ? "L" : "M";
    activeSegment = true;
    previousTimestamp = point.timestamp;
    return `${command}${x.toFixed(1)},${y.toFixed(1)}`;
  }).filter(Boolean).join(" ");
};
