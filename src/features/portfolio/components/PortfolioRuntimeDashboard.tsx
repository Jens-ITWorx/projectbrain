import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Bot, CheckCircle2, ExternalLink, GitPullRequest, Loader2, RefreshCw, Server } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { realClient, type PortfolioRuntime } from "@/shared/api/realClient";
import {
  latestCompletedRuntimeJobByRunner,
  runtimeJobGroups,
  runtimeJobLabel,
  runtimeQueueExplanation,
  runtimeWaitLabel,
  runtimeRunnerCapacity,
  runtimeRunnerCapacityPresentation,
} from "@/shared/lib/activityRuntimePresentation";
import { projectEntryPath } from "@/shared/lib/routeRegistry";
import { RunnerStatisticsPanel } from "./RunnerStatisticsPanel";
import { RuntimeJobCard, RuntimeJobLane } from "./RuntimeJobLane";
import { classifySnapshotFreshness, isLatestSnapshotRequest } from "@/shared/lib/runnerStatisticsPresentation";
import { useVisibleClock } from "@/shared/hooks/useVisibleClock";

type ExtendedAutonomyProject = {
  projectId: string;
  projectSlug: string;
  projectName: string;
  enabled: boolean;
  status: "off" | "blocked" | "completed" | "running" | "waiting_roadmap";
  pendingWorkCount: number;
  completedWorkCount: number;
  maxWorkItemsPerRun: number;
  maxRunMinutes: number;
  activeWorkKind?: string;
  leaseExpiresAt?: string;
  blockerReason?: string;
  blockerKind?: "human" | "retryable";
  retryAt?: string;
  executorStatus?: "idle" | "working" | "degraded" | "stale" | "offline";
  executorLastSeenAt?: string;
  executorRunId?: string;
  lastProgressAt?: string;
  stalled?: boolean;
};

type ExtendedAutonomyRuntime = Omit<PortfolioRuntime["autonomy"], "counts" | "projects"> & {
  counts: PortfolioRuntime["autonomy"]["counts"] & { stalledProjects?: number };
  projects?: ExtendedAutonomyProject[];
};

export const PortfolioRuntimeDashboard = () => {
  const [runtime, setRuntime] = useState<PortfolioRuntime>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string>();
  const [lastSuccessAt, setLastSuccessAt] = useState<number>();
  const clockNow = useVisibleClock();
  const mountedRef = useRef(true);
  const requestSequenceRef = useRef(0);
  const pollAfterRef = useRef(15_000);
  const pollInFlightRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const load = useCallback(async (silent = false) => {
    const requestSequence = ++requestSequenceRef.current;
    if (!silent) setRefreshing(true);
    try {
      const nextRuntime = (await realClient.portfolio.getRuntime()).data;
      if (!mountedRef.current || !isLatestSnapshotRequest(requestSequence, requestSequenceRef.current)) return;
      setRuntime(nextRuntime);
      setLastSuccessAt(Date.now());
      pollAfterRef.current = Math.min(Math.max(nextRuntime.pollAfterMs, 4_000), 60_000);
      setError(undefined);
    } catch (caught) {
      if (mountedRef.current && isLatestSnapshotRequest(requestSequence, requestSequenceRef.current)) setError(caught instanceof Error ? caught.message : "Runnerstatus kon niet worden geladen.");
    } finally {
      if (mountedRef.current && isLatestSnapshotRequest(requestSequence, requestSequenceRef.current)) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    const schedule = () => { if (!stopped) timer = window.setTimeout(tick, pollAfterRef.current); };
    const tick = async () => {
      if (pollInFlightRef.current) return;
      pollInFlightRef.current = true;
      try { if (document.visibilityState === "visible") await load(true); }
      finally { pollInFlightRef.current = false; schedule(); }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      if (timer !== undefined) window.clearTimeout(timer);
      void tick();
    };
    schedule();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      stopped = true;
      if (timer !== undefined) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [load]);

  const groups = useMemo(() => runtimeJobGroups(runtime?.jobs ?? []), [runtime?.jobs]);
  const latestCompletedByRunner = useMemo(() => latestCompletedRuntimeJobByRunner(runtime?.jobs ?? []), [runtime?.jobs]);
  const capacity = useMemo(() => runtimeRunnerCapacity(runtime?.runners ?? []), [runtime?.runners]);
  const activeTotal = runtime ? runtime.counts.running + runtime.counts.runnable + runtime.counts.dependencyBlocked : 0;
  const autonomy = runtime?.autonomy as ExtendedAutonomyRuntime | undefined;
  const connectedAutoExecutors = autonomy?.executors?.filter((executor) => executor.status !== "stale") ??
    (autonomy?.executor && autonomy.executor.status !== "stale" ? [autonomy.executor] : []);
  const stalledProjects = autonomy?.counts.stalledProjects ?? 0;
  const stalledAutoProjects = (autonomy?.projects ?? []).filter((project) => project.stalled);
  const retryingProjects = (autonomy?.projects ?? []).filter((project) => project.blockerKind === "retryable").length;
  const claimHealth = runtime?.claimHealth;
  const claimDiagnoses = useMemo(() => new Map((claimHealth?.jobs ?? []).map((diagnosis) => [diagnosis.jobId, diagnosis])), [claimHealth?.jobs]);
  const runnerInventoryComplete = claimHealth?.runnerInventoryComplete === true;
  const capacityDisplay = runtimeRunnerCapacityPresentation(capacity, runnerInventoryComplete);
  const oldestPollingStallWait = claimHealth?.oldestClaimableWaitSeconds ? runtimeWaitLabel(claimHealth.oldestClaimableWaitSeconds) : "onbekend";
  const sourceTimestamp = runtime ? Date.parse(runtime.generatedAt) : Number.NaN;
  const freshness = classifySnapshotFreshness({ generatedAt: runtime?.generatedAt, receivedAt: lastSuccessAt, failed: Boolean(error), unavailable: runtime?.availability === "unavailable", stale: runtime?.availability === "stale" }, clockNow);
  const snapshotStale = runtime !== undefined && freshness !== "current";

  return <Card id="portfolio-runners" className="scroll-mt-24">
    <CardHeader>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2"><Bot size={18} /> Uitvoering en runners</CardTitle>
          <CardDescription>Live capaciteit en jobflow zijn operationele toestand; alleen low-level runnerdetails blijven technische diagnose.</CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={refreshing}>
          <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} /> {refreshing ? "Vernieuwen…" : "Vernieuwen"}
        </Button>
      </div>
    </CardHeader>
    <CardContent className="space-y-5">
      {error ? <p className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive" role="alert">De live update mislukte; {freshness === "last-known" ? "de laatst bekende status blijft zichtbaar" : "de actuele uitvoeringsstatus is onbekend"}. {error}</p> : null}
      {loading && !runtime ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={15} className="animate-spin" /> Uitvoeringsstatus laden…</p> : null}
      {!runtime && !loading ? <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground" role="status">Uitvoeringsstatus onbekend. Er is nog geen bevestigde momentopname beschikbaar.</p> : null}
      {runtime && snapshotStale ? <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950" role="status"><p>{freshness === "last-known" ? "Laatste bekende uitvoeringsstatus" : "Uitvoeringsstatus onbekend"}: {runtime.generatedAt && Number.isFinite(sourceTimestamp) ? new Date(sourceTimestamp).toLocaleString("nl-BE") : lastSuccessAt ? new Date(lastSuccessAt).toLocaleString("nl-BE") : "tijdstip onbekend"}. Deze momentopname is verouderd of een nieuwe refresh mislukte; actuele uitvoering en vrije capaciteit zijn onbekend.</p>{freshness === "last-known" ? <details className="mt-2"><summary className="cursor-pointer font-medium">Momentopname bekijken</summary><p className="mt-1 text-xs">Op dat moment: {runtime.counts.running} actieve, {runtime.counts.runnable} klaarstaande en {runtime.counts.dependencyBlocked} afhankelijkheidsgeblokkeerde jobs; {runtime.runners.length} runners waargenomen.</p></details> : null}</div> : null}
      {runtime && !snapshotStale && autonomy ? <>
        <section className={`space-y-3 rounded-xl border p-4 ${stalledProjects ? "border-amber-300 bg-amber-50/40" : "border-primary/25 bg-primary/5"}`} aria-labelledby="autonomy-runtime-heading">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h3 id="autonomy-runtime-heading" className="flex items-center gap-2 font-semibold"><Bot size={17} />Auto-status</h3><p className="mt-1 text-sm text-muted-foreground">Auto aan is niet hetzelfde als uitvoering actief: executorverbinding en voortgang worden apart gecontroleerd.</p></div>
            <Badge variant={stalledProjects ? "destructive" : connectedAutoExecutors.length ? "secondary" : "outline"}>{stalledProjects ? `${stalledProjects} stilgevallen` : connectedAutoExecutors.length ? `${connectedAutoExecutors.length} uitvoerder${connectedAutoExecutors.length === 1 ? "" : "s"} recent gezien` : "Geen recente uitvoerder"}</Badge>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <div className="rounded-lg border bg-background p-3"><strong className="text-2xl">{autonomy.counts.activeProjects}</strong><p className="text-xs text-muted-foreground">werkelijk in uitvoering</p></div>
            <div className="rounded-lg border bg-background p-3"><strong className="text-2xl">{autonomy.counts.claimableProjects}</strong><p className="text-xs text-muted-foreground">klaar om te claimen</p></div>
            <div className="rounded-lg border bg-background p-3"><strong className="text-2xl">{autonomy.counts.pendingWorkItems}</strong><p className="text-xs text-muted-foreground">open werkitems</p></div>
            <div className="rounded-lg border bg-background p-3"><strong className="text-2xl">{retryingProjects}</strong><p className="text-xs text-muted-foreground">automatisch herstel</p></div>
            <div className={stalledProjects ? "rounded-lg border border-amber-400 bg-amber-50 p-3" : "rounded-lg border bg-background p-3"}><strong className="text-2xl">{stalledProjects}</strong><p className="text-xs text-muted-foreground">zonder verwachte voortgang</p></div>
          </div>

          {stalledAutoProjects.length ? <div className="space-y-2 rounded-lg border border-amber-300 bg-background p-3">
            <p className="flex items-center gap-2 text-sm font-semibold"><AlertTriangle size={15} />Auto staat aan, maar deze projecten gaan niet verder</p>
            <div className="grid gap-2 md:grid-cols-2">{stalledAutoProjects.slice(0, 6).map((project) => <Link key={project.projectId} to={projectEntryPath(project.projectId)} className="flex items-center justify-between gap-3 rounded-md border p-3 text-sm transition hover:border-primary/40"><span className="min-w-0"><span className="block truncate font-medium">{project.projectName}</span><span className="mt-1 block text-xs text-muted-foreground">{project.pendingWorkCount} open · uitvoerder {project.executorStatus ?? "onbekend"}{project.executorLastSeenAt ? ` · laatst ${new Date(project.executorLastSeenAt).toLocaleString("nl-BE")}` : ""}</span></span><ExternalLink size={13} className="shrink-0" /></Link>)}</div>
          </div> : null}

          {!connectedAutoExecutors.length && autonomy.counts.pendingWorkItems ? <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">Werk blijft veilig bewaard, maar er wordt niets uitgevoerd zolang geen geplande ChatGPT-uitvoerder een recente heartbeat meldt.</p> : connectedAutoExecutors.length ? <p className="text-xs text-muted-foreground">{connectedAutoExecutors.map((executor) => `${executor.activeProjectId ?? "portfolio"}: ${executor.status} · ${new Date(executor.lastSeenAt).toLocaleString("nl-BE")}`).join(" · ")}</p> : null}
        </section>

        <section className="space-y-4 rounded-xl border bg-muted/10 p-4" aria-labelledby="runner-capacity-heading">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h3 id="runner-capacity-heading" className="flex items-center gap-2 font-semibold"><Server size={16} />Runnercapaciteit en jobflow</h3><p className="mt-1 text-sm text-muted-foreground">Wat nu draait, wat uitvoerbaar is en of er capaciteit beschikbaar is.</p></div>
            <Badge variant={activeTotal ? "secondary" : "outline"}>{activeTotal} niet afgerond</Badge>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <div className="rounded-lg border border-primary/25 bg-primary/5 p-3"><strong className="text-2xl">{runtime.counts.running}</strong><p className="text-xs text-muted-foreground">nu bezig</p></div>
            <div className="rounded-lg border p-3"><strong className="text-2xl">{runtime.counts.runnable}</strong><p className="text-xs text-muted-foreground">wacht op runner</p></div>
            <div className="rounded-lg border p-3"><strong className="text-2xl">{runtime.counts.dependencyBlocked}</strong><p className="text-xs text-muted-foreground">wacht op eerdere job</p></div>
            <div className="rounded-lg border p-3"><strong className="text-2xl">{capacityDisplay.value}</strong><p className="text-xs text-muted-foreground">{capacityDisplay.label}</p></div>
            <div className="rounded-lg border p-3"><strong className="text-lg capitalize">{runtime.worker?.status ?? "niet actief"}</strong><p className="text-xs text-muted-foreground">analyseworker</p></div>
          </div>

          {runtime.runnerStatistics ? <RunnerStatisticsPanel statistics={runtime.runnerStatistics} /> : null}

          <div className={`rounded-lg border p-3 text-sm ${runtime.counts.runnable ? "border-amber-300 bg-amber-50 text-amber-950" : "bg-muted/30 text-muted-foreground"}`}>
            {runtimeQueueExplanation(runtime.counts.runnable, runtime.counts.dependencyBlocked, capacity.idle, runnerInventoryComplete, capacity.online)}
          </div>

          {claimHealth && !claimHealth.coverage.complete ? <div role="status" className="rounded-lg border border-amber-300 bg-amber-50/70 p-3 text-sm text-amber-950">
            <p className="font-semibold">Runner claim-health: scan onvolledig</p>
            <p className="mt-1 text-xs leading-5">{claimHealth.coverage.observed} queued jobs onderzocht{claimHealth.coverage.total === null ? "; het totaal is onbekend" : ` van ${claimHealth.coverage.total}`}. Bevindingen en wachttijden hieronder gelden alleen voor de onderzochte jobs; over de overige jobs is geen conclusie mogelijk.</p>
          </div> : null}

          {claimHealth && !claimHealth.runnerInventoryComplete ? <div role="status" className="rounded-lg border border-amber-300 bg-amber-50/70 p-3 text-sm text-amber-950">
            <p className="font-semibold">Runner claim-health: runnerinventaris niet beschikbaar</p>
            <p className="mt-1 text-xs leading-5">Wachtende jobs zijn zichtbaar, maar labels en capaciteit kunnen niet betrouwbaar worden vastgesteld. Er wordt daarom geen labelmismatch of pollingstall afgeleid.</p>
          </div> : null}

          {claimHealth?.counts.pollingStalled ? <div className="rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><p className="flex items-center gap-2 font-semibold"><AlertTriangle size={15} />Runner claim-health: polling gestald</p>
              <p className="mt-1 text-xs leading-5">{claimHealth.coverage.complete ? "" : "Minstens "}{claimHealth.counts.pollingStalled} wachtende {claimHealth.counts.pollingStalled === 1 ? "job heeft" : "jobs hebben"} een compatibele vrije runner maar {claimHealth.counts.pollingStalled === 1 ? "wordt" : "worden"} niet geclaimd. Langste waargenomen claimbare wachttijd: {oldestPollingStallWait}.</p></div>
              <Badge variant="secondary">Herstel: AppOps runner fleet</Badge>
            </div>
            <p className="mt-2 text-xs leading-5">ProjectBrain detecteert de stall maar herstart geen nog draaiende runner rechtstreeks. Capaciteit, runnerstart/stop en herstel blijven bij de governed AppOps runner-fleetcontroller.</p>
          </div> : claimHealth?.counts.labelBlocked ? <div className="rounded-lg border border-amber-300 bg-amber-50/70 p-3 text-sm text-amber-950">
            <p className="font-semibold">Runner claim-health: geen labelmatch</p>
            <p className="mt-1 text-xs leading-5">{claimHealth.coverage.complete ? "" : "Minstens "}{claimHealth.counts.labelBlocked} wachtende {claimHealth.counts.labelBlocked === 1 ? "job heeft" : "jobs hebben"} geen compatibele online runner. Vergelijk de vereiste joblabels met de runnerlabels hieronder.</p>
          </div> : null}

          <div className="rounded-lg border bg-background p-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-sm font-semibold">Volgorde vóór dispatch beheren</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">Gitea-jobs die hier al als <strong>wacht op runner</strong> staan zijn downstream en alleen-lezen. Versleep de ProjectBrain-wachtrij in Auto Mode om te bepalen welk klaar werk als volgende wordt aangeboden; dependencies blijven altijd leidend.</p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {(autonomy?.projects ?? []).filter((project) => project.enabled && project.pendingWorkCount > 0).slice(0, 3).map((project) => <Button key={project.projectId} variant="outline" size="sm" asChild><Link to={`/projects/${project.projectSlug}/auto`}>{project.projectName} wachtrij</Link></Button>)}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold">Runners</h4>
              <span className="text-xs text-muted-foreground">{capacity.busy} bezig · {capacity.idle} vrij · {capacity.disabled} uitgeschakeld</span>
            </div>
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3" aria-label="Runnerstatussen">
              {runtime.runners.map((runner) => {
                const activeJob = groups.running.find((job) => job.runnerName === runner.name);
                const lastJob = latestCompletedByRunner[runner.name];
                const labels = runner.labels;
                return <div key={runner.id} className="rounded-lg border bg-background p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold [overflow-wrap:anywhere]">{runner.name}</p><p className="mt-1 break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">{activeJob ? `${activeJob.repository ?? "Repository"} · ${activeJob.currentStep ?? activeJob.name}` : runner.disabled ? "Uitgeschakeld" : runner.busy ? "Actieve job wordt opgevolgd" : runner.status === "online" || runner.status === "observed" ? "Beschikbaar voor geschikt werk" : runner.status}</p></div>
                    <Badge className="shrink-0" variant={runner.disabled ? "outline" : runner.busy ? "default" : runner.status === "online" || runner.status === "observed" ? "secondary" : "outline"}>{runner.disabled ? "uit" : runner.busy ? "bezig" : runner.status === "online" || runner.status === "observed" ? "vrij" : runner.status}</Badge>
                  </div>
                  {labels.length ? <div className="mt-2 flex min-w-0 flex-wrap gap-1" aria-label={`Capaciteiten van ${runner.name}`}>{labels.map((label) => <Badge key={label} variant="outline" className="max-w-full whitespace-normal text-[10px] font-normal [overflow-wrap:anywhere]">{label}</Badge>)}</div> : <p className="mt-2 text-[11px] text-muted-foreground">Geen runnerlabels gerapporteerd.</p>}
                  {!activeJob && lastJob ? <p className="mt-2 truncate text-[11px] text-muted-foreground" title={`${lastJob.repository ?? "Repository"} · ${lastJob.name}`}>Laatst: {lastJob.repository ?? "Repository"} · {runtimeJobLabel(lastJob)} · {new Date(lastJob.completedAt ?? lastJob.startedAt ?? lastJob.createdAt).toLocaleString("nl-BE")}</p> : null}
                </div>;
              })}
              {!runtime.runners.length ? <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">Geen runnerinventaris beschikbaar.</p> : null}
            </div>
          </div>

          {runtime.warning ? <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">Runnerstatus is {runtime.availability}: {runtime.warning}</p> : null}

          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-base font-semibold">Actuele jobs</h4>
              <Badge variant={activeTotal ? "secondary" : "outline"}>{activeTotal} niet afgerond</Badge>
            </div>
            {!activeTotal ? <p className="flex items-center gap-2 rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground"><CheckCircle2 size={15} /> Er zijn geen actieve of wachtende jobs.</p> : null}
            <RuntimeJobLane state="running" jobs={groups.running} defaultExpanded />
            <RuntimeJobLane state="runnable" jobs={groups.runnable} claimDiagnoses={claimDiagnoses} defaultExpanded />
            <RuntimeJobLane state="dependency-blocked" jobs={groups.dependencyBlocked} />
          </div>
        </section>

        {groups.completed.length ? <details className="rounded-lg border">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-3 text-sm font-medium"><span className="flex items-center gap-2"><GitPullRequest size={15} /> Recente afgeronde jobs</span><Badge variant="outline">{groups.completed.length}</Badge></summary>
          <div className="min-w-0 space-y-2 border-t p-3">{groups.completed.map((job) => <RuntimeJobCard key={job.id} job={job} />)}</div>
        </details> : null}

        <p className="text-xs text-muted-foreground">Laatst gecontroleerd {new Date(runtime.generatedAt).toLocaleString("nl-BE")} · automatische update elke {Math.round(runtime.pollAfterMs / 1_000)} seconden zolang er werk actief is.</p>
      </> : null}
    </CardContent>
  </Card>;
};
