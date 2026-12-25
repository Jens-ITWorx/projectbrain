import type { Project } from "@/shared/lib/model";
import { formatMoment } from "./formatMoment";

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
      tone: "text-destructive bg-destructive/10 border-destructive/30 ",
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
      tone: "text-destructive bg-destructive/10 border-destructive/30 ",
    };
  }
  if (project.healthStatus === "warn") {
    return {
      label: "Technisch signaal",
      detail: activeFindings
        ? `${activeFindings} actieve technische bevinding${activeFindings === 1 ? "" : "en"}${warningFindings ? ` · ${warningFindings} waarschuwing${warningFindings === 1 ? "" : "en"}` : ""}.`
        : "Er is een technisch signaal, maar geen menselijke beslissing vereist.",
      tone: "text-warning bg-warning/10 border-warning/30 ",
    };
  }
  return {
    label: "Geen actuele problemen",
    detail: "Er zijn momenteel geen operationele problemen gedetecteerd.",
    tone: "text-info bg-info/10 border-info/30 ",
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

/** Same notation as Home and the notifications: "17 dec, 02:24", with the year when it is not this year. */
export const formatProjectUpdatedAt = (value: string, now = Date.now()) => formatMoment(value, new Date(now));
