import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, AlertTriangle, ArrowRight, CheckCircle2, Clock3, Loader2, RefreshCw, Server } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { realClient, type PortfolioRuntime } from "@/shared/api/realClient";
import type { RuntimeJob, RuntimeRunner } from "@/shared/api/portfolioTypes";
import { oldestRunnableRuntimeJob, runtimeJobGroups, runtimeJobLabel, runtimeRunnerCapacity } from "@/shared/lib/activityRuntimePresentation";
import { RuntimeJobLane } from "./RuntimeJobLane";

const onlineRunner = (runner: RuntimeRunner) => !runner.disabled && (runner.status === "online" || runner.status === "observed");

const runnerState = (runner: RuntimeRunner) => {
  if (runner.disabled) return { label: "Uitgeschakeld", variant: "outline" as const };
  if (runner.busy) return { label: "Bezig", variant: "default" as const };
  if (onlineRunner(runner)) return { label: "Beschikbaar", variant: "secondary" as const };
  return { label: runner.status || "Offline", variant: "outline" as const };
};

const activeJobForRunner = (runner: RuntimeRunner, jobs: RuntimeJob[]) => jobs.find((job) =>
  job.queueState === "running" && job.runnerName === runner.name,
);

export const PortfolioExecutionPulse = () => {
  const [runtime, setRuntime] = useState<PortfolioRuntime>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string>();
  const mountedRef = useRef(true);
  const pollAfterRef = useRef(15_000);
  const pollInFlightRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const load = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const next = (await realClient.portfolio.getRuntime()).data;
      if (!mountedRef.current) return;
      setRuntime(next);
      pollAfterRef.current = Math.min(Math.max(next.pollAfterMs, 4_000), 60_000);
      setError(undefined);
    } catch (caught) {
      if (mountedRef.current) setError(caught instanceof Error ? caught.message : "Uitvoeringsstatus kon niet worden geladen.");
    } finally {
      if (mountedRef.current) {
        setLoading(false);
        if (!silent) setRefreshing(false);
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
  const capacity = useMemo(() => runtimeRunnerCapacity(runtime?.runners ?? []), [runtime?.runners]);
  const runners = useMemo(() => [...(runtime?.runners ?? [])].sort((left, right) => Number(right.busy) - Number(left.busy) || Number(onlineRunner(right)) - Number(onlineRunner(left)) || left.name.localeCompare(right.name)), [runtime?.runners]);
  const oldestRunnableJob = oldestRunnableRuntimeJob(runtime?.jobs ?? []);
  const connectedAutoExecutors = runtime?.autonomy.executors?.filter((executor) => executor.status !== "stale")
    ?? (runtime?.autonomy.executor && runtime.autonomy.executor.status !== "stale" ? [runtime.autonomy.executor] : []);
  const queuePreviewTitle = oldestRunnableJob
    ? "Eerst getoond in wachtrij"
    : runtime?.counts.runnable
      ? "Wachtende jobs buiten dit overzicht"
      : runtime?.counts.dependencyBlocked
        ? "Geen job wacht op een runner"
        : connectedAutoExecutors.length
          ? "Autonome uitvoerders verbonden"
          : "Geen job wacht op een runner";
  const queuePreviewDetail = oldestRunnableJob
    ? `${oldestRunnableJob.repository ?? "Repository"} · ${oldestRunnableJob.name} · ${runtimeJobLabel(oldestRunnableJob)}`
    : runtime?.counts.runnable
      ? `${runtime.counts.runnable} job(s) wachten op een runner, maar staan niet in dit overzicht.`
      : runtime?.counts.dependencyBlocked
        ? `${runtime.counts.dependencyBlocked} job(s) wachten op een eerdere stap.`
        : connectedAutoExecutors.length
          ? `${connectedAutoExecutors.length} Auto-uitvoerder(s) recent gezien · ${runtime?.autonomy.counts.pendingWorkItems ?? 0} open Auto-werkitems`
          : "Er staat geen job klaar om door een runner opgepakt te worden.";
  const executionMismatch = Boolean(runtime && runtime.counts.runnable > 0 && capacity.idle > 0);

  return <Card className={runtime?.availability === "unavailable" || executionMismatch ? "border-amber-300" : "border-primary/25"}>
    <CardHeader className="pb-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2"><Activity size={18} />Uitvoering nu</CardTitle>
          <CardDescription>Runnercapaciteit, actieve jobs en wachtrij in één operationeel overzicht.</CardDescription>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={refreshing}><RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />Bijwerken</Button>
          <Button asChild size="sm" variant="outline"><Link to="/platform?focus=runners">Alle uitvoering <ArrowRight size={13} /></Link></Button>
        </div>
      </div>
    </CardHeader>
    <CardContent className="space-y-4">
      {error ? <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">Live refresh mislukt. De laatst bekende uitvoeringsstatus blijft zichtbaar. {error}</div> : null}
      {loading && !runtime ? <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={15} className="animate-spin" />Runner- en jobstatus laden…</div> : null}
      {runtime ? <>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border bg-background p-3"><strong className="text-2xl">{capacity.online}/{capacity.enabled}</strong><p className="text-xs text-muted-foreground">runners online · {capacity.idle} vrij</p></div>
          <div className="rounded-lg border border-primary/25 bg-primary/5 p-3"><strong className="text-2xl">{runtime.counts.running}</strong><p className="text-xs text-muted-foreground">jobs nu bezig</p></div>
          <div className={runtime.counts.runnable ? "rounded-lg border border-amber-300/70 p-3" : "rounded-lg border p-3"}><strong className="text-2xl">{runtime.counts.runnable}</strong><p className="text-xs text-muted-foreground">klaar voor een runner</p></div>
          <div className="rounded-lg border p-3"><strong className="text-2xl">{runtime.counts.dependencyBlocked}</strong><p className="text-xs text-muted-foreground">wachten op eerdere stap</p></div>
        </div>

        {runtime.warning ? <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"><AlertTriangle size={16} className="mt-0.5 shrink-0" /><span>Uitvoeringsmonitoring is {runtime.availability}: {runtime.warning}</span></div> : null}
        {executionMismatch ? <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50/70 p-3 text-sm text-amber-950"><Clock3 size={16} className="mt-0.5 shrink-0" /><span>{runtime.counts.runnable} job{runtime.counts.runnable === 1 ? " staat" : "s staan"} klaar terwijl {capacity.idle} runner{capacity.idle === 1 ? " vrij is" : "s vrij zijn"}. Een vrije runner kan nog ongeschikte labels of capabilities hebben; ProjectBrain blijft de dispatch volgen.</span></div> : null}

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.65fr)]">
          <section className="space-y-2" aria-labelledby="portfolio-active-jobs">
            <div className="flex items-center justify-between gap-2"><h3 id="portfolio-active-jobs" className="text-sm font-semibold">Actieve jobs</h3><Badge variant={groups.running.length ? "default" : "outline"}>{groups.running.length}</Badge></div>
            {groups.running.length ? <RuntimeJobLane state="running" jobs={groups.running} defaultExpanded /> : <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-700" /><div className="min-w-0"><p className="text-sm font-semibold">Geen job actief</p><p className="mt-1 break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">{runtime.counts.runnable ? `${runtime.counts.runnable} job(s) staan klaar voor dispatch.` : runtime.counts.dependencyBlocked ? "Open werk wacht op een eerdere veilige stap." : "Er staat momenteel geen Gitea Actions-werk in de uitvoeringswachtrij."}</p></div></div>}
            <RuntimeJobLane state="runnable" jobs={groups.runnable} />
            <RuntimeJobLane state="dependency-blocked" jobs={groups.dependencyBlocked} />
          </section>

          <section className="space-y-2" aria-labelledby="portfolio-runner-capacity">
            <div className="flex items-center justify-between gap-2"><h3 id="portfolio-runner-capacity" className="text-sm font-semibold">Runners</h3><span className="text-xs text-muted-foreground">{capacity.busy} bezig · {capacity.idle} vrij</span></div>
            <div className="space-y-2">{runners.slice(0, 6).map((runner) => {
              const state = runnerState(runner);
              const job = activeJobForRunner(runner, groups.running);
              return <div key={runner.id} className="flex min-w-0 flex-wrap items-start justify-between gap-3 rounded-lg border px-3 py-2.5">
                <div className="min-w-0 flex-1"><p className="flex min-w-0 items-start gap-2 break-words text-sm font-semibold [overflow-wrap:anywhere]"><Server size={14} className="mt-0.5 shrink-0" />{runner.name}</p><p className="mt-1 break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">{job ? `${job.repository ?? "Repository"} · ${job.currentStep ?? job.name}` : state.label === "Beschikbaar" ? "Klaar voor geschikt werk" : state.label}</p></div>
                <Badge className="shrink-0" variant={state.variant}>{state.label}</Badge>
              </div>;
            })}{!runners.length ? <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">Geen runnerinventaris beschikbaar.</p> : null}</div>
          </section>
        </div>

        <div className="flex flex-col gap-3 rounded-lg border bg-muted/20 p-3 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0"><p className="font-semibold">{queuePreviewTitle}</p><p className="mt-1 truncate text-sm text-muted-foreground">{queuePreviewDetail}</p><p className="mt-1 text-xs text-muted-foreground">Gitea kiest welke geschikte job wordt uitgevoerd. Dit overzicht is alleen-lezen en toont de oudste aanmaaktijd eerst.</p></div>
          <Badge variant="secondary">{runtime.availability === "live" ? `Actueel · ${new Date(runtime.generatedAt).toLocaleTimeString("nl-BE", { hour: "2-digit", minute: "2-digit" })}` : runtime.availability}</Badge>
        </div>
      </> : null}
    </CardContent>
  </Card>;
};
