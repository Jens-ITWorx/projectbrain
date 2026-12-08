import { Activity, Bot, CheckCircle2, ExternalLink, GitBranch, Loader2, RefreshCw, ServerCog } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button } from "@/components/ui";
import { httpClient } from "@/shared/api/httpClient";
import type { RuntimeJob, RuntimeRunner } from "@/shared/api/portfolioTypes";
import { getActivityOperationSections, runtimeJobDetail, runtimeJobLabel, runtimeRunnerCapacity } from "@/shared/lib/activityRuntimePresentation";
import { summarizeHumanBlocker, summarizeTechnicalBlocker } from "@/shared/lib/operationalCopy";
import { apiPaths } from "@projectbrain/contracts";

type LiveActivity = {
  id: string;
  type: "delivery" | "repository" | "project" | "operating-log" | "analysis" | "finding" | "runner-job" | "autonomy";
  title: string;
  description: string;
  status?: string;
  actor?: string;
  repository?: string;
  branch?: string;
  url?: string;
  createdAt: string;
};
type ScopedRuntimeJob = RuntimeJob & { runId: number; labels: string[]; scope: "project" | "portfolio" };
type ActivitySnapshot = {
  items: LiveActivity[];
  runtime: {
    availability: "live" | "stale" | "unavailable";
    warning?: string;
    runners: RuntimeRunner[];
    jobs: ScopedRuntimeJob[];
    activeJobCount: number;
    queuedJobCount: number;
    dependencyBlockedJobCount: number;
    worker?: { status: string; instanceId: string; activeJobId?: string; detail?: string; lastSeenAt: string };
    autonomy: { executor?: { status: "idle" | "working" | "degraded" | "stale"; instanceId: string; activeProjectId?: string; lastSeenAt: string; detail?: string }; executors?: Array<{ status: "idle" | "working" | "degraded" | "stale"; instanceId: string; activeProjectId?: string; lastSeenAt: string; detail?: string }>; project?: { enabled: boolean; status: string; pendingWorkCount: number; completedWorkCount: number; maxWorkItemsPerRun: number; maxRunMinutes: number; activeWorkKind?: string; blockerKind?: "human" | "retryable"; blockerReason?: string } };
    generatedAt: string;
  };
  stateVersion: string;
  pollAfterMs: number;
};
type UnchangedActivitySnapshot = { unchanged: true; stateVersion: string; pollAfterMs: number };

const failureStatuses = new Set(["failed", "failure", "denied", "cancelled"]);
const outcomeTypes = new Set<LiveActivity["type"]>(["delivery", "project", "finding", "operating-log"]);
const itemIcon = (type: LiveActivity["type"]) => type === "repository" || type === "runner-job" ? <GitBranch size={15} /> : type === "delivery" || type === "analysis" || type === "autonomy" ? <Bot size={15} /> : <Activity size={15} />;
const formatTime = (value?: string) => value ? new Date(value).toLocaleString("nl-BE") : "tijd onbekend";

const JobRow = ({ job, compact = false }: { job: ScopedRuntimeJob; compact?: boolean }) => <div className="rounded-lg border px-3 py-3">
  <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><p className="truncate font-semibold">{job.name}</p><p className="mt-1 text-sm text-muted-foreground">{runtimeJobDetail(job)}</p></div><Badge variant={failureStatuses.has(job.conclusion ?? job.status) ? "destructive" : "secondary"}>{runtimeJobLabel(job)}</Badge></div>
  {!compact ? <p className="mt-2 text-xs text-muted-foreground">Sinds {formatTime(job.createdAt)}{job.runnerName ? ` · uitgevoerd door ${job.runnerName}` : ""}{job.totalSteps ? ` · ${job.completedSteps}/${job.totalSteps} stappen` : ""}</p> : null}
  <a className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline" href={job.url} target="_blank" rel="noreferrer">Open Gitea-bewijs <ExternalLink size={12} /></a>
</div>;

export const LiveActivityStream = ({ projectId }: { projectId: string }) => {
  const [snapshot, setSnapshot] = useState<ActivitySnapshot>();
  const [error, setError] = useState<Error>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [visibleItems, setVisibleItems] = useState(12);
  const pollAfterRef = useRef(15_000);
  const stateVersionRef = useRef<string | undefined>(undefined);
  const requestSequenceRef = useRef(0);
  const pollInFlightRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);
  const load = useCallback(async (silent = false) => {
    if (!projectId) return;
    const requestSequence = ++requestSequenceRef.current;
    if (!silent) setRefreshing(true);
    try {
      const query = stateVersionRef.current ? `?stateVersion=${encodeURIComponent(stateVersionRef.current)}` : "";
      const response = await httpClient.get<ActivitySnapshot | UnchangedActivitySnapshot>(`${apiPaths.projectActivityRuntime(encodeURIComponent(projectId))}${query}`);
      if (!mountedRef.current || requestSequence !== requestSequenceRef.current) return;
      pollAfterRef.current = Math.min(Math.max(response.data.pollAfterMs, 4_000), 60_000);
      if ("unchanged" in response.data) { setError(undefined); return; }
      stateVersionRef.current = response.data.stateVersion; setSnapshot(response.data); setError(undefined);
    } catch (nextError) { if (mountedRef.current && requestSequence === requestSequenceRef.current) setError(nextError instanceof Error ? nextError : new Error("Onbekende fout bij het laden van activiteit.")); }
    finally { if (mountedRef.current && requestSequence === requestSequenceRef.current) { setLoading(false); if (!silent) setRefreshing(false); } }
  }, [projectId]);
  useEffect(() => { setLoading(true); setVisibleItems(12); stateVersionRef.current = undefined; void load(); }, [load]);
  useEffect(() => {
    let stopped = false; let timer: number | undefined;
    const schedule = () => { if (!stopped) timer = window.setTimeout(tick, pollAfterRef.current); };
    const tick = async () => { if (pollInFlightRef.current) return; pollInFlightRef.current = true; try { if (document.visibilityState === "visible") await load(true); } finally { pollInFlightRef.current = false; schedule(); } };
    const onVisibilityChange = () => { if (document.visibilityState !== "visible") return; if (timer !== undefined) window.clearTimeout(timer); void tick(); };
    schedule(); document.addEventListener("visibilitychange", onVisibilityChange);
    return () => { stopped = true; if (timer !== undefined) window.clearTimeout(timer); document.removeEventListener("visibilitychange", onVisibilityChange); };
  }, [load]);

  const items = snapshot?.items ?? [];
  const runtime = snapshot?.runtime;
  const projectExecutor = runtime?.autonomy.executors?.find((executor) => executor.activeProjectId === projectId) ?? runtime?.autonomy.executor;
  const projectJobs = runtime?.jobs.filter((job) => job.scope === "project") ?? [];
  const operational = getActivityOperationSections(projectJobs);
  const runnerCapacity = runtimeRunnerCapacity(runtime?.runners ?? []);
  const autoProject = runtime?.autonomy.project;
  const hasLiveExecution = operational.active.length > 0 || Boolean(autoProject?.activeWorkKind);
  const recoveryMessage = autoProject?.blockerKind === "retryable" ? summarizeTechnicalBlocker(autoProject.blockerReason) : undefined;
  const waitingMessage = operational.waitingForRunner.length ? `${operational.waitingForRunner.length} ${operational.waitingForRunner.length === 1 ? "uitvoering wacht" : "uitvoeringen wachten"} op een beschikbare runner. ProjectBrain volgt dit automatisch op.` : operational.waitingForDependency.length ? `${operational.waitingForDependency.length} ${operational.waitingForDependency.length === 1 ? "stap wacht" : "stappen wachten"} op eerdere veilige stappen.` : undefined;
  const recentOutcomes = items.filter((item) => outcomeTypes.has(item.type) && item.type !== "runner-job").slice(0, 4);

  return <div className="space-y-5">
    <section aria-labelledby="active-executions-title" className="rounded-xl border border-primary/30 bg-card"><div className="flex flex-wrap items-start justify-between gap-3 border-b p-4"><div><h2 id="active-executions-title" className="flex items-center gap-2 text-lg font-semibold"><Bot size={18} />Actieve uitvoeringen</h2><p className="mt-1 text-sm text-muted-foreground">Wat ProjectBrain nu doet. Technische jobdetails blijven bewijs, niet de hoofdcontext.</p></div><Button size="sm" variant="outline" onClick={() => void load()} disabled={refreshing}>{refreshing ? <Loader2 size={14} className="mr-2 animate-spin" /> : <RefreshCw size={14} className="mr-2" />}Bijwerken</Button></div><div className="space-y-3 p-4" aria-live="polite">{error ? <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">De actuele update mislukte. De laatst bevestigde toestand blijft zichtbaar.</p> : null}{loading && !snapshot ? <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={15} className="animate-spin" />Actuele uitvoering laden…</div> : null}{hasLiveExecution ? <>{autoProject?.activeWorkKind ? <div className="rounded-lg border border-primary/25 bg-primary/5 p-3"><p className="font-semibold">ProjectBrain werkt autonoom aan {autoProject.activeWorkKind}</p><p className="mt-1 text-sm text-muted-foreground">{autoProject.pendingWorkCount} werkitem(s) blijven open.</p></div> : null}{operational.active.slice(0, 3).map((job) => <JobRow key={job.id} job={job} />)}</> : !loading && snapshot ? <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-4"><CheckCircle2 size={17} className="mt-0.5 text-emerald-700" /><div><p className="font-semibold">Geen actieve uitvoering</p><p className="mt-1 text-sm text-muted-foreground">{waitingMessage ?? "Er draait nu geen werk voor dit project."}</p></div></div> : null}</div></section>

    {recoveryMessage || waitingMessage ? <section className="rounded-xl border bg-card p-4"><h2 className="text-base font-semibold">Wachtend of automatisch herstel</h2>{recoveryMessage ? <p className="mt-2 text-sm text-muted-foreground">{recoveryMessage} ProjectBrain probeert dit automatisch opnieuw; je hoeft niets te doen.</p> : null}{waitingMessage ? <p className="mt-2 text-sm text-muted-foreground">{waitingMessage}</p> : null}</section> : null}
    {(operational.waitingForRunner.length || operational.waitingForDependency.length) ? <section className="rounded-xl border bg-card p-4"><h2 className="text-base font-semibold">Hierna</h2><p className="mt-1 text-sm text-muted-foreground">Een beperkte vooruitblik; geen technische workflowgrafiek.</p><div className="mt-3 space-y-2">{[...operational.waitingForRunner, ...operational.waitingForDependency].slice(0, 3).map((job) => <JobRow key={job.id} job={job} compact />)}</div></section> : null}

    {recentOutcomes.length ? <section className="rounded-xl border bg-card p-4"><h2 className="text-base font-semibold">Recent resultaat</h2><p className="mt-1 text-sm text-muted-foreground">Betekenisvolle projectuitkomsten staan vóór afgeronde technische jobs.</p><div className="mt-3 grid gap-2 md:grid-cols-2">{recentOutcomes.map((item) => <div key={item.id} className="rounded-lg border px-3 py-3"><div className="flex items-start gap-2"><CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-700" /><div><p className="text-sm font-semibold">{item.title}</p><p className="mt-1 text-xs text-muted-foreground">{item.description}</p><p className="mt-1 text-xs text-muted-foreground">{formatTime(item.createdAt)}</p></div></div>{item.url ? <a className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline" href={item.url} target="_blank" rel="noreferrer">Open bewijs <ExternalLink size={12} /></a> : null}</div>)}</div></section> : null}

    {operational.recentCompleted.length ? <details className="rounded-xl border bg-card"><summary className="cursor-pointer list-none p-4 text-sm font-semibold">Recente technische uitvoering ({operational.recentCompleted.length})</summary><div className="space-y-2 border-t p-4">{operational.recentCompleted.slice(0, 6).map((job) => <JobRow key={job.id} job={job} compact />)}</div></details> : null}

    <details className="rounded-xl border bg-card"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 text-sm font-semibold"><span>Geschiedenis{items.length ? ` (${items.length})` : ""}</span><span className="text-xs font-normal text-muted-foreground">Tijdlijn en bewijs</span></summary><div className="space-y-3 border-t p-4">{!loading && !error && items.length === 0 ? <p className="text-sm text-muted-foreground">Nog geen duurzame uitvoeringsactiviteit voor dit project.</p> : null}<div className="space-y-2" role="feed" aria-label="Projectgeschiedenis">{items.slice(0, visibleItems).map((item, index) => <article key={item.id} aria-posinset={index + 1} aria-setsize={items.length} className="flex gap-3 rounded-lg border p-3"><span className="mt-0.5 rounded-md bg-muted p-2">{itemIcon(item.type)}</span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{item.title}</p>{item.status ? <Badge variant={failureStatuses.has(item.status) ? "destructive" : "outline"}>{item.status}</Badge> : null}</div><p className="mt-1 break-words text-sm text-muted-foreground">{item.description}</p><p className="mt-1 text-xs text-muted-foreground">{formatTime(item.createdAt)}</p>{item.actor || item.branch || item.repository ? <details className="mt-2 text-xs text-muted-foreground"><summary className="cursor-pointer">Technische details</summary><p className="mt-1 break-words">{[item.repository, item.branch, item.actor].filter(Boolean).join(" · ")}</p></details> : null}</div></article>)}</div>{items.length > visibleItems ? <Button size="sm" variant="outline" onClick={() => setVisibleItems((current) => Math.min(current + 12, items.length))}>Toon 12 oudere gebeurtenissen</Button> : null}</div></details>

    <details className="rounded-xl border bg-card"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl p-4"><span className="flex min-w-0 items-center gap-3"><ServerCog size={18} className="shrink-0 text-muted-foreground" /><span><span className="block font-semibold">Technische uitvoeringsdetails</span><span className="block text-xs font-normal text-muted-foreground">Runners, queues, workerstatus en ruwe jobinformatie.</span></span></span>{runtime ? <Badge variant={runtime.availability === "live" ? "secondary" : "outline"}>{runtime.availability === "live" ? "Actueel" : "Niet actueel"}</Badge> : null}</summary><div className="space-y-4 border-t p-4">{runtime?.autonomy.project ? <div className="rounded-lg border p-3"><p className="font-semibold">Auto Mode</p><p className="mt-1 text-sm text-muted-foreground">{runtime.autonomy.project.pendingWorkCount} open · {runtime.autonomy.project.completedWorkCount} afgerond{runtime.autonomy.project.blockerReason ? ` · ${runtime.autonomy.project.blockerKind === "human" ? summarizeHumanBlocker(runtime.autonomy.project.blockerReason) : summarizeTechnicalBlocker(runtime.autonomy.project.blockerReason)}` : ""}</p><p className="mt-2 text-xs text-muted-foreground">Uitvoerder: {projectExecutor && projectExecutor.status !== "stale" ? `${projectExecutor.status} · heartbeat ${formatTime(projectExecutor.lastSeenAt)}` : "niet verbonden"}</p></div> : null}<div className="grid gap-3 sm:grid-cols-3"><div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Runners online</p><p className="text-2xl font-semibold">{runnerCapacity.online}/{runnerCapacity.total}</p></div><div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Runners vrij</p><p className="text-2xl font-semibold">{runnerCapacity.idle}</p></div><div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Analyseworker</p><p className="truncate text-lg font-semibold">{runtime?.worker?.status ?? "niet gemeld"}</p></div></div></div></details>
  </div>;
};
