import type { HealthLevel } from "../types/api.js";

type HealthInput = {
  repositoryFindings: ReadonlyArray<{ severity: string; status: string }>;
  giteaRepositories: ReadonlyArray<{ syncStatus: string }>;
};

/** Recurrence is retained as evidence and a score penalty, not a severity upgrade. */
export const projectHealth = (project: HealthInput) => {
  const activeFindings = project.repositoryFindings.filter((finding) => !["resolved", "suppressed"].includes(finding.status));
  const criticalCount = activeFindings.filter((finding) => finding.severity === "critical").length;
  const warningCount = activeFindings.filter((finding) => finding.severity === "warning").length;
  const regressedCount = activeFindings.filter((finding) => finding.status === "regressed").length;
  const unavailableRepositoryCount = project.giteaRepositories.filter((repository) => repository.syncStatus !== "ready").length;
  const repositoryPenalty = Math.min(40, unavailableRepositoryCount * 20);
  const findingPenalty = Math.min(80, criticalCount * 25 + warningCount * 5 + regressedCount * 15);
  const score = Math.max(0, 100 - repositoryPenalty - findingPenalty);
  const healthStatus: HealthLevel = criticalCount > 0 || score < 50
    ? "risk"
    : warningCount > 0 || regressedCount > 0 || unavailableRepositoryCount > 0
      ? "warn"
      : "healthy";
  return { score, healthStatus, activeFindingCount: activeFindings.length, criticalCount, warningCount, regressedCount };
};
