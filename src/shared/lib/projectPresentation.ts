import type { Project } from "@/shared/lib/model";

const DISPOSABLE_PROJECT_PATTERN = /\b(smoke|disposable|test project|proof project)\b/i;

export const isDisposableProject = (project: Pick<Project, "name" | "description">) =>
  DISPOSABLE_PROJECT_PATTERN.test(`${project.name} ${project.description}`);

export const getProjectHealthPresentation = (
  project: Pick<Project, "health" | "healthStatus" | "resourceCounts">,
) => {
  const activeFindings = project.resourceCounts?.activeFindings ?? 0;
  const criticalFindings = project.resourceCounts?.criticalFindings ?? 0;
  const warningFindings = project.resourceCounts?.warningFindings ?? 0;
  const regressedFindings = project.resourceCounts?.regressedFindings ?? 0;

  if (project.healthStatus === "blocked") {
    return {
      label: "Geblokkeerd",
      detail: "Er is een blokkade die eerst opgelost moet worden.",
      tone: "text-red-700 bg-red-50 border-red-200 dark:bg-red-950/25 dark:text-red-300 dark:border-red-900",
    };
  }
  if (project.healthStatus === "risk") {
    const parts = [
      criticalFindings ? `${criticalFindings} kritiek` : "",
      regressedFindings ? `${regressedFindings} teruggekeerd` : "",
    ].filter(Boolean);
    return {
      label: "Technisch risico",
      detail: activeFindings
        ? `${activeFindings} actieve technische bevinding${activeFindings === 1 ? "" : "en"}${parts.length ? ` · ${parts.join(" · ")}` : ""}.`
        : "Er is een technisch risicosignaal, maar geen menselijke beslissing vereist.",
      tone: "text-red-700 bg-red-50 border-red-200 dark:bg-red-950/25 dark:text-red-300 dark:border-red-900",
    };
  }
  if (project.healthStatus === "warn") {
    return {
      label: "Technisch signaal",
      detail: activeFindings
        ? `${activeFindings} actieve technische bevinding${activeFindings === 1 ? "" : "en"}${warningFindings ? ` · ${warningFindings} waarschuwing${warningFindings === 1 ? "" : "en"}` : ""}.`
        : "Er is een technisch signaal, maar geen menselijke beslissing vereist.",
      tone: "text-amber-700 bg-amber-50 border-amber-200 dark:bg-amber-950/25 dark:text-amber-300 dark:border-amber-900",
    };
  }
  return {
    label: "Geen actuele problemen",
    detail: "Er zijn momenteel geen operationele problemen gedetecteerd.",
    tone: "text-emerald-700 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/25 dark:text-emerald-300 dark:border-emerald-900",
  };
};

const domainLabels: Record<string, string> = {
  general: "Algemeen",
  project: "Project",
  "software-development": "Softwareontwikkeling",
  gitea: "Gitea-repository",
  "release-smoke": "Releasetest",
};

export const getProjectDomainLabel = (domain: string) =>
  domainLabels[domain.toLowerCase()] ?? domain
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());

export const formatProjectUpdatedAt = (value: string, now = Date.now()) => {
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) return "onbekend";
  const elapsed = Math.max(0, now - timestamp);
  const days = Math.floor(elapsed / 86_400_000);
  if (days === 0) return "vandaag";
  if (days === 1) return "gisteren";
  if (days < 30) return `${days} dagen geleden`;
  return new Date(timestamp).toLocaleDateString("nl-BE", { day: "numeric", month: "short", year: "numeric" });
};
