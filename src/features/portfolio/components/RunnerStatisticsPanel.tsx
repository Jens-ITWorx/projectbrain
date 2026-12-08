import { useEffect, useState } from "react";
import { Activity, Clock3, Cpu, HardDrive, Server } from "lucide-react";
import { Badge } from "@/components/ui";
import type { PortfolioRunnerStatistics } from "@/shared/api/portfolioTypes";
import { classifySnapshotFreshness, formatRunnerBytes, formatRunnerDuration, runnerStatisticsCoverageLabel, runnerStatisticsFreshnessLabel, runnerStatisticsSparklinePath } from "@/shared/lib/runnerStatisticsPresentation";

const timestamp = (value: string | null | undefined) => value && Number.isFinite(Date.parse(value))
  ? new Date(value).toLocaleString("nl-BE")
  : "?";

const statusVariant = (status: PortfolioRunnerStatistics["appOps"]["status"], freshness: "current" | "last-known" | "unknown") => status === "unavailable" ? "destructive" : freshness === "last-known" || freshness === "unknown" ? "outline" : status === "healthy" ? "secondary" : status === "degraded" || status === "not_configured" ? "outline" : "destructive";

const Sparkline = ({ label, points, suffix }: { label: string; points: string | null; suffix?: string }) => <div className="rounded-lg border bg-background p-3">
  <p className="text-xs font-medium">{label}</p>
  {points ? <svg className="mt-2 h-12 w-full overflow-visible text-primary" viewBox="0 0 320 48" role="img" aria-label={`${label} historiek${suffix ? ` (${suffix})` : ""}`}>
    <path d={points} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg> : <p className="mt-2 text-xs text-muted-foreground">Geen sample beschikbaar</p>}
</div>;

export const RunnerStatisticsPanel = ({ statistics }: { statistics: PortfolioRunnerStatistics }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const update = () => { if (document.visibilityState === "visible") setNow(Date.now()); };
    const timer = window.setInterval(update, 15_000);
    document.addEventListener("visibilitychange", update);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", update); };
  }, []);
  const { appOps, appOpsSource, appOpsWarning, giteaFallback } = statistics;
  const appOpsFreshness = classifySnapshotFreshness({ generatedAt: appOps.generatedAt, failed: appOps.status === "unavailable", notConfigured: appOps.status === "not_configured" }, now);
  const authoritative = (appOps.status === "healthy" || appOps.status === "degraded") && appOpsFreshness === "current";
  const metrics = [
    { id: "activeJobs" as const, label: "Actieve jobs" },
    { id: "queuedJobs" as const, label: "Jobs in wachtrij" },
    { id: "cpuUsed" as const, label: "CPU gebruikt" },
    { id: "memoryUsedBytes" as const, label: "Geheugen gebruikt" },
  ];

  return <section className="space-y-4 rounded-xl border bg-muted/10 p-4" aria-labelledby="runner-statistics-heading">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 id="runner-statistics-heading" className="flex items-center gap-2 font-semibold"><Activity size={17} />ITWorx CI-profielen</h3>
        <p className="mt-1 text-xs text-muted-foreground">Profielstatistieken komen uit de alleen-lezen AppOps-bron. Gitea blijft een aparte, begrensde waarneming.</p></div>
      <Badge variant={statusVariant(appOps.status, appOpsFreshness)}>{appOps.status === "unavailable" ? "AppOps onbeschikbaar" : appOps.status === "healthy" && appOpsFreshness === "current" ? "AppOps live" : appOps.status === "degraded" && appOpsFreshness === "current" ? "AppOps gedeeltelijk" : appOpsFreshness === "last-known" ? "AppOps laatst bekend" : appOpsFreshness === "unknown" && (appOps.status === "healthy" || appOps.status === "degraded") ? "AppOps tijdstip onbekend" : appOps.status === "not_configured" ? (appOpsSource === "appops" ? "CI-profielen nog niet actief" : "AppOps niet gekoppeld") : "AppOps onbeschikbaar"}</Badge>
    </div>

    {appOpsWarning ? <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">{appOpsWarning}</p> : null}

    {authoritative ? <>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border bg-background p-3"><p className="flex items-center gap-1 text-xs text-muted-foreground"><Cpu size={13} />CPU-budget</p><strong>{appOps.budget.cpuLimit === null ? "?" : `${appOps.budget.cpuLimit} vCPU`}</strong><p className="text-[11px] text-muted-foreground">gereserveerd: {appOps.budget.reservedCpu === null ? "?" : `${appOps.budget.reservedCpu} vCPU`}</p></div>
        <div className="rounded-lg border bg-background p-3"><p className="flex items-center gap-1 text-xs text-muted-foreground"><HardDrive size={13} />Geheugenbudget</p><strong>{formatRunnerBytes(appOps.budget.memoryLimitBytes)}</strong><p className="text-[11px] text-muted-foreground">gereserveerd: {formatRunnerBytes(appOps.budget.reservedMemoryBytes)}</p></div>
        <div className="rounded-lg border bg-background p-3"><p className="flex items-center gap-1 text-xs text-muted-foreground"><Server size={13} />Parallelle limiet</p><strong>{appOps.budget.activeJobs === null || appOps.budget.activeJobLimit === null ? "?" : `${appOps.budget.activeJobs} / ${appOps.budget.activeJobLimit}`}</strong><p className="text-[11px] text-muted-foreground">zware jobs: {appOps.budget.heavyJobs === null || appOps.budget.heavyJobLimit === null ? "?" : `${appOps.budget.heavyJobs} / ${appOps.budget.heavyJobLimit}`}</p></div>
        <div className="rounded-lg border bg-background p-3"><p className="flex items-center gap-1 text-xs text-muted-foreground"><HardDrive size={13} />Hostruimte</p><strong>{appOps.host.cpuBusyPercent === null ? "?" : `${appOps.host.cpuBusyPercent.toFixed(1)}% CPU`}</strong><p className="text-[11px] text-muted-foreground">vrij geheugen: {formatRunnerBytes(appOps.host.availableMemoryBytes)} · cache: {formatRunnerBytes(appOps.host.cacheFreeBytes)}</p></div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4" aria-label="Runnerresourcehistoriek">
        {metrics.map((metric) => <Sparkline key={metric.id} label={metric.label} points={runnerStatisticsSparklinePath(appOps.history, metric.id)} />)}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1"><Clock3 size={12} />AppOps bijgewerkt {runnerStatisticsFreshnessLabel(appOps.status, appOps.generatedAt)}</span>
        <span>{runnerStatisticsCoverageLabel(appOps.window.coverage)} · {appOps.window.completedJobs} afgeronde jobs · {appOps.window.samples} samples</span>
        <span>Venster {timestamp(appOps.window.startAt)} – {timestamp(appOps.window.endAt)}</span>
      </div>

      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3" aria-label="CI-runnerprofielen">
        {appOps.profiles.map((profile) => <article key={profile.id} className="min-w-0 rounded-lg border bg-background p-3">
          <div className="flex items-start justify-between gap-2"><div className="min-w-0"><h4 className="break-words text-sm font-semibold">{profile.displayName}</h4><p className="mt-1 break-words text-xs text-muted-foreground">{profile.runnerName ?? "Runner onbekend"}</p></div><Badge variant={profile.status === "ready" || profile.status === "online" ? "secondary" : "outline"}>{profile.status}</Badge></div>
          {profile.reason ? <p className="mt-2 break-words text-xs text-amber-800">{profile.reason}</p> : null}
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <p>Wachtrij <strong>{profile.queueDepth ?? "?"}</strong></p><p>Actief <strong>{profile.activeJobs ?? "?"}</strong></p>
            <p>Oudste wachtrijjob sinds aanmaak <strong>{formatRunnerDuration(profile.oldestQueuedSeconds)}</strong></p><p>Laatste duur <strong>{formatRunnerDuration(profile.lastDurationSeconds)}</strong></p>
            <p>Jobaanmaak → start p50 / p95 <strong>{formatRunnerDuration(profile.p50WaitSeconds)} / {formatRunnerDuration(profile.p95WaitSeconds)}</strong></p>
            <p>Duur p50 / p95 <strong>{formatRunnerDuration(profile.p50DurationSeconds)} / {formatRunnerDuration(profile.p95DurationSeconds)}</strong></p>
            <p>CPU <strong>{profile.cpuUsed === null ? "?" : `${profile.cpuUsed} vCPU`} / {profile.cpuLimit === null ? "?" : `${profile.cpuLimit} vCPU`}</strong></p>
            <p>Geheugen <strong>{formatRunnerBytes(profile.memoryUsedBytes)} / {formatRunnerBytes(profile.memoryLimitBytes)}</strong></p>
          </div>
        </article>)}
        {!appOps.profiles.length ? <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">Geen profielmetingen beschikbaar.</p> : null}
      </div>
    </> : <p role="status" className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">Er zijn geen betrouwbare AppOps-budget- of profielmetingen. De aparte Gitea-waarneming hieronder toont alleen wat in de huidige API-steekproef is gezien.</p>}

    <details className="rounded-lg border bg-background">
      <summary className="cursor-pointer list-none p-3 text-sm font-medium">Gitea-waarneming <span className="ml-2 text-xs font-normal text-muted-foreground">{giteaFallback.availability} · {giteaFallback.jobs.queuedCoverage === "complete" ? "wachtrij volledig gescand" : giteaFallback.jobs.queuedCoverage === "bounded" ? "wachtrijsteekproef begrensd" : "wachtrij onbekend"}</span></summary>
      <div className="space-y-3 border-t p-3">
        <p className="text-xs text-muted-foreground">{giteaFallback.runners.observed} runners gezien ({giteaFallback.runners.busyObserved} bezig, {giteaFallback.runners.disabledObserved} uitgeschakeld{giteaFallback.runners.inventoryComplete ? "; inventaris volledig" : "; inventaris onvolledig"}). Jobs gezien: {giteaFallback.jobs.runningObserved} actief, {giteaFallback.jobs.queuedObserved} wachtend, {giteaFallback.jobs.dependencyBlockedObserved} afhankelijkheidsblokkades. Niet aan profiel toegewezen: {giteaFallback.jobs.unattributedObserved.total} gezien ({giteaFallback.jobs.unattributedObserved.queued} wachtend, {giteaFallback.jobs.unattributedObserved.running} actief; {giteaFallback.jobs.unattributedCoverage === "unavailable" ? "onbeschikbare" : "begrensde"} waarneming). Dit zijn waarnemingen uit Gitea, geen hostbudget of volledige jobhistoriek.</p>
        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          {giteaFallback.profiles.map((profile) => <div key={profile.id} className="rounded-lg border p-3">
            <h4 className="text-sm font-semibold">{profile.displayName}</h4>
            <p className="mt-1 text-xs text-muted-foreground">Wachtrij {profile.queueDepth === null ? `? (${profile.queueObserved} gezien)` : profile.queueDepth} · actief gezien {profile.activeJobsObserved} · oudste waargenomen wachtrijjob sinds aanmaak {formatRunnerDuration(profile.oldestQueuedSeconds)}</p>
            <p className="mt-1 text-xs text-muted-foreground">Laatste duur {formatRunnerDuration(profile.lastDurationSeconds)} · p50/p95 duur {formatRunnerDuration(profile.p50DurationSeconds)} / {formatRunnerDuration(profile.p95DurationSeconds)} · {profile.samples} terminale sample(s)</p>
            <p className="mt-1 text-[11px] text-muted-foreground">Meetperiode {timestamp(profile.window.startAt)} – {timestamp(profile.window.endAt)} · {runnerStatisticsCoverageLabel(profile.window.coverage)}</p>
          </div>)}
        </div>
        <p className="text-[11px] text-muted-foreground">Gitea-snapshot {timestamp(giteaFallback.generatedAt)}; terminale jobstatistieken gebruiken alleen geldige waargenomen timestamps en de nieuwste bekende poging per job.</p>
      </div>
    </details>
  </section>;
};
