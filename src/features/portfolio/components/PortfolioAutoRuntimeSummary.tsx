import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Bot, CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { realClient, type PortfolioRuntime } from "@/shared/api/realClient";
import type { AutonomyProjectRuntime } from "@/shared/api/portfolioTypes";
import { isAutoProjectExecutionConfirmed, isAutoRuntimeSnapshotCurrent, presentAutoRuntimeProject } from "@/shared/lib/autoRuntimeSummaryPresentation";

const rank = (project: AutonomyProjectRuntime) => {
  if (project.lifecycle === "needs_user" || project.blockerKind === "human") return 0;
  if (project.stalled) return 1;
  if (project.lifecycle === "recovering" || project.blockerKind === "retryable") return 2;
  if (project.lifecycle === "running" || project.activeWorkKind) return 3;
  if (project.pendingWorkCount) return 4;
  return 5;
};

export const PortfolioAutoRuntimeSummary = () => {
  const [runtime, setRuntime] = useState<PortfolioRuntime>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string>();
  const [checkedAt, setCheckedAt] = useState(Date.now);
  const mountedRef = useRef(true);
  const pollAfterRef = useRef(20_000);

  useEffect(() => {
    mountedRef.current = true;
    const timer = window.setInterval(() => setCheckedAt(Date.now()), 10_000);
    return () => { mountedRef.current = false; window.clearInterval(timer); };
  }, []);

  const load = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const next = (await realClient.portfolio.getRuntime()).data;
      if (!mountedRef.current) return;
      setRuntime(next);
      pollAfterRef.current = Math.min(Math.max(next.pollAfterMs, 10_000), 60_000);
      setError(undefined);
    } catch (caught) {
      if (mountedRef.current) setError(caught instanceof Error ? caught.message : "Auto-status kon niet worden geladen.");
    } finally {
      if (mountedRef.current) {
        setCheckedAt(Date.now());
        setLoading(false);
        if (!silent) setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    const tick = async () => {
      if (!stopped && document.visibilityState === "visible") await load(true);
      if (!stopped) timer = window.setTimeout(tick, pollAfterRef.current);
    };
    timer = window.setTimeout(tick, pollAfterRef.current);
    return () => { stopped = true; if (timer !== undefined) window.clearTimeout(timer); };
  }, [load]);

  const snapshotCurrent = Boolean(runtime && !error && isAutoRuntimeSnapshotCurrent(runtime, checkedAt));
  const connectedExecutors = snapshotCurrent ? runtime?.autonomy.executors?.filter((executor) => executor.status !== "stale" && Number.isFinite(Date.parse(executor.lastSeenAt)) && Date.parse(executor.lastSeenAt) <= checkedAt) ?? [] : [];
  const enabledProjects = runtime?.autonomy.projects.filter((project) => project.enabled && project.status !== "off") ?? [];
  const confirmedProjects = snapshotCurrent && runtime ? enabledProjects.filter((project) => isAutoProjectExecutionConfirmed(project, runtime, checkedAt)) : [];
  const humanBlocked = enabledProjects.filter((project) => project.blockerKind === "human").length;
  const retrying = enabledProjects.filter((project) => project.blockerKind === "retryable").length;
  const stalled = enabledProjects.filter((project) => project.stalled).length;
  const projects = useMemo(() => [...(runtime?.autonomy.projects ?? [])]
    .filter((project) => project.enabled && project.status !== "off" && (project.blockerKind || project.stalled || project.activeWorkKind || project.pendingWorkCount))
    .sort((left, right) => rank(left) - rank(right) || right.pendingWorkCount - left.pendingWorkCount || left.projectName.localeCompare(right.projectName))
    .slice(0, 6), [runtime?.autonomy.projects]);

  return <Card>
    <CardHeader>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><CardTitle className="flex items-center gap-2"><Bot size={18} />Autonome uitvoering</CardTitle><CardDescription>Wat Auto Mode werkelijk doet, zonder runner- en CI-details door de dagelijkse Home te mengen.</CardDescription></div>
        <Button size="sm" variant="outline" onClick={() => void load()} disabled={refreshing}><RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />Bijwerken</Button>
      </div>
    </CardHeader>
    <CardContent className="space-y-4">
      {error ? <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">{runtime ? "De laatst bekende Auto-status blijft zichtbaar; actuele uitvoering is onbekend." : "Auto-status niet beschikbaar; actuele uitvoering is onbekend."} {error}</div> : null}
      {loading && !runtime ? <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={15} className="animate-spin" />Auto-status laden…</div> : null}
      {runtime ? <>
        {!snapshotCurrent ? <p role="status" className="text-sm text-amber-800 dark:text-amber-300">Actuele uitvoering onbekend. De bewaarde snapshot bevestigt geen live-activiteit.</p> : null}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <div className="rounded-lg border border-primary/25 bg-primary/5 p-3"><strong className="text-2xl">{snapshotCurrent ? confirmedProjects.length : "—"}</strong><p className="text-xs text-muted-foreground">bevestigd autonoom actief</p></div>
          <div className="rounded-lg border p-3"><strong className="text-2xl">{enabledProjects.reduce((total, project) => total + project.pendingWorkCount, 0)}</strong><p className="text-xs text-muted-foreground">open werkitems bij ingeschakelde projecten</p></div>
          <div className={stalled ? "rounded-lg border border-amber-300 bg-amber-50/50 p-3" : "rounded-lg border p-3"}><strong className="text-2xl">{stalled}</strong><p className="text-xs text-muted-foreground">zonder verwachte progressie</p></div>
          <div className={retrying ? "rounded-lg border border-amber-300/70 p-3" : "rounded-lg border p-3"}><strong className="text-2xl">{retrying}</strong><p className="text-xs text-muted-foreground">wachten op technisch herstel</p></div>
          <div className={humanBlocked ? "rounded-lg border border-destructive/40 p-3" : "rounded-lg border p-3"}><strong className="text-2xl">{humanBlocked}</strong><p className="text-xs text-muted-foreground">menselijke Auto-acties</p></div>
        </div>

        <div className="flex flex-col gap-3 rounded-lg border bg-muted/20 p-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold">{!snapshotCurrent ? "Uitvoerderstatus onbekend" : connectedExecutors.length ? `${connectedExecutors.length} uitvoerder${connectedExecutors.length === 1 ? "" : "s"} recent gezien` : "Geen recente Auto-uitvoerder"}</p><p className="mt-1 text-sm text-muted-foreground">Een heartbeat bewijst bereikbaarheid, geen uitvoering. Uitgeschakelde projecten worden niet automatisch hervat.</p></div><Badge variant="secondary">{!snapshotCurrent ? "Onbekend" : connectedExecutors.length ? "Recent gezien" : "Niet recent gezien"}</Badge></div>

        {projects.length ? <div className="grid gap-2 lg:grid-cols-2">{projects.map((project) => { const state = presentAutoRuntimeProject(project, confirmedProjects.includes(project)); return <Link key={project.projectId} to={state.route} className="flex items-start justify-between gap-3 rounded-lg border p-3 transition hover:border-primary/40 hover:bg-muted/30"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="truncate font-semibold">{project.projectName}</p><Badge variant={state.variant}>{state.label}</Badge></div><p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">{state.description}</p></div><ArrowRight size={14} className="mt-1 shrink-0" /></Link>; })}</div> : snapshotCurrent ? <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-4"><CheckCircle2 size={17} className="mt-0.5 text-emerald-700" /><div><p className="font-semibold">Geen autonome wachtrij</p><p className="mt-1 text-sm text-muted-foreground">Er zijn momenteel geen ingeschakelde projecten met open Auto-werk.</p></div></div> : null}

        <div className="flex flex-col gap-3 rounded-lg border border-dashed p-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-medium">Technische uitvoeringsdiagnose</p><p className="mt-1 text-xs text-muted-foreground">Runnercapaciteit, Gitea Actions, dependency queues en workerstatus horen bij platformbeheer, niet bij de dagelijkse Home.</p></div><Button asChild size="sm" variant="outline"><Link to="/platform?focus=runners">Platformbeheer <ArrowRight size={13} /></Link></Button></div>
      </> : null}
    </CardContent>
  </Card>;
};
