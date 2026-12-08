type RunnerCompatibilityShape = { disabled: boolean; status: string; busy: boolean; labels: string[] };
type JobLabelShape = { labels: string[] };

export const isOnlineRunner = (runner: RunnerCompatibilityShape) =>
  !runner.disabled && (runner.status === "online" || runner.status === "observed");

const normalizeLabel = (value: string) => value.trim().toLowerCase();

export const runnerMatchesJob = (runner: RunnerCompatibilityShape, job: JobLabelShape) => {
  const required = job.labels.map(normalizeLabel).filter(Boolean);
  if (!required.length) return true;
  const available = new Set(runner.labels.map(normalizeLabel).filter(Boolean));
  return required.every((label) => available.has(label));
};

export const hasCompatibleIdleRunner = (runners: RunnerCompatibilityShape[], job: JobLabelShape) =>
  runners.some((runner) => isOnlineRunner(runner) && !runner.busy && runnerMatchesJob(runner, job));
