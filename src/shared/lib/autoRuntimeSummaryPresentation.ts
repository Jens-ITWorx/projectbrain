import type { AutonomyProjectRuntime, PortfolioRuntime } from "@/shared/api/portfolioTypes";
import { summarizeHumanBlocker } from "@/shared/lib/operationalCopy";
import { projectEntryPath, projectRoutePath } from "@/shared/lib/routeRegistry";

// The server classifies executor freshness using its configured threshold. A
// client snapshot must itself remain recent before repeating that live claim.
const MAX_SNAPSHOT_AGE_MS = 120_000;

export const isAutoRuntimeSnapshotCurrent = (runtime: PortfolioRuntime, now = Date.now()) => {
  const generated = Date.parse(runtime.generatedAt);
  return runtime.availability === "live" && Number.isFinite(generated) && generated <= now && now - generated <= MAX_SNAPSHOT_AGE_MS;
};

export const isAutoProjectExecutionConfirmed = (project: AutonomyProjectRuntime, runtime: PortfolioRuntime, now = Date.now()) => {
  const seen = Date.parse(project.executorLastSeenAt ?? "");
  const expiry = Date.parse(project.leaseExpiresAt ?? "");
  return isAutoRuntimeSnapshotCurrent(runtime, now) && project.enabled && project.status === "running"
    && Boolean(project.activeWorkKind) && Boolean(project.activeRunId) && project.activeRunId === project.executorRunId
    && project.executorStatus === "working" && Number.isFinite(seen) && seen <= now && expiry > now;
};

export const presentAutoRuntimeProject = (project: AutonomyProjectRuntime, confirmed: boolean) => {
  const overview = projectEntryPath(project.projectId);
  if (!project.enabled || project.status === "off") return {
    label: "Uitgeschakeld", description: "Auto staat uit; bewaarde werkclaims of fouten betekenen geen actieve uitvoering.", route: overview, variant: "outline" as const,
  };
  if (project.blockerKind === "human") return {
    label: "Jouw aandacht", description: summarizeHumanBlocker(project.blockerReason), route: projectRoutePath(project.projectId, "attention"), variant: "destructive" as const,
  };
  if (confirmed) return {
    label: "Uitvoering bevestigd", description: `${project.pendingWorkCount} ${project.pendingWorkCount === 1 ? "werkitem" : "werkitems"} open · ${project.activeWorkKind}. Recente uitvoerder en geldige werkclaim bevestigd.`, route: projectRoutePath(project.projectId, "workspace"), variant: "default" as const,
  };
  if (project.blockerKind === "retryable") return {
    label: "Wacht op herstel", description: project.retryAt && Number.isFinite(Date.parse(project.retryAt)) ? `Retry mogelijk vanaf ${new Date(project.retryAt).toLocaleString("nl-BE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}; uitvoering is nog niet bevestigd.` : "Een technische retry is nodig; uitvoering is nog niet bevestigd.", route: overview, variant: "secondary" as const,
  };
  if (project.activeWorkKind) return {
    label: "Werkclaim, niet bevestigd", description: `${project.activeWorkKind} is geregistreerd, maar een actuele uitvoerder met dezelfde geldige werkclaim is niet bevestigd.`, route: overview, variant: "secondary" as const,
  };
  if (project.stalled) return {
    label: "Voortgang ontbreekt", description: `${project.pendingWorkCount} ${project.pendingWorkCount === 1 ? "werkitem" : "werkitems"} open, maar de uitvoerder meldt geen voortgang.`, route: overview, variant: "secondary" as const,
  };
  return { label: "In wachtrij", description: `${project.pendingWorkCount} ${project.pendingWorkCount === 1 ? "werkitem wacht" : "werkitems wachten"} op de volgende uitvoerder.`, route: projectRoutePath(project.projectId, "workspace"), variant: "outline" as const };
};
