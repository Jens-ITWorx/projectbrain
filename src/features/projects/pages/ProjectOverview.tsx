"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowRight, CheckCircle2, Clock, History, Loader2 } from "lucide-react";
import { Badge, Button, Card, CardContent, PageHeader, Progress } from "@/components/ui";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { useProject } from "@/shared/contexts/ProjectContext";
import { useProjectAttentionData, useProjectInitiativesData, useProjectReviewQueueData } from "@/shared/hooks/useProjectData";
import { getInitiativesForProject, getLatestCurrentStateReportForProject, getOperatingLogForProject, getReviewQueueItemsForProject } from "@/shared/lib/projectbrainSelectors";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient } from "@/shared/api/realClient";
import { autonomyApi, type AutoModeState } from "@/shared/api/autonomyApi";
import type { FeatureDelivery } from "@/shared/lib/featureDeliveryModel";
import { getProjectAttentionSummary } from "@/shared/lib/projectAttention";
import { getProjectHealthPresentation } from "@/shared/lib/projectPresentation";
import { resolveProjectWorkState } from "@/shared/lib/projectWorkState";
import { projectRoutePath } from "@/shared/lib/routeRegistry";
import { WhyNothingHappening } from "@/shared/components/WhyNothingHappening";
import { ProjectOperatingSystemPanel } from "@/features/projects/components/ProjectOperatingSystemPanel";
import { useProjectOperatingSystem } from "@/features/projects/hooks/useProjectOperatingSystem";

const workToneClass = (kind: ReturnType<typeof resolveProjectWorkState>["kind"]) => {
  if (kind === "needs_user" || kind === "blocked") return "border-destructive/50";
  if (kind === "retrying") return "border-amber-300";
  if (kind === "working" || kind === "waiting_external" || kind === "queued") return "border-primary/30";
  return "border-emerald-300";
};

const ProjectOverview = () => {
  const navigate = useNavigate();
  const { projectId } = useParams();
  const { projects } = useProject();
  const project = projects.find((item) => item.id === projectId);
  const localInitiatives = useMemo(() => projectId ? getInitiativesForProject(projectId) : [], [projectId]);
  const liveInitiatives = useProjectInitiativesData(projectId, localInitiatives);
  const liveReviews = useProjectReviewQueueData(projectId);
  const liveAttention = useProjectAttentionData(projectId);
  const [deliveries, setDeliveries] = useState<FeatureDelivery[]>([]);
  const [autoState, setAutoState] = useState<AutoModeState>();
  const [loadingWork, setLoadingWork] = useState(projectBrainClientMode === "real");
  const [workError, setWorkError] = useState<string>();
  const operatingSystem = useProjectOperatingSystem(projectId);
  const loadGeneration = useRef(0);

  const loadWork = useCallback(async () => {
    if (!projectId || projectBrainClientMode !== "real") { setLoadingWork(false); return; }
    const generation = ++loadGeneration.current;
    setLoadingWork(true);
    const [deliveryResult, autoResult] = await Promise.allSettled([
      realClient.initiatives.listFeatureDeliveries(projectId).then((response) => response.data),
      autonomyApi.get(projectId),
    ]);
    if (generation !== loadGeneration.current) return;
    if (deliveryResult.status === "fulfilled") setDeliveries(deliveryResult.value);
    if (autoResult.status === "fulfilled") setAutoState(autoResult.value);
    const failed = [deliveryResult.status === "rejected" ? "opdrachten" : "", autoResult.status === "rejected" ? "Auto-status" : ""].filter(Boolean);
    setWorkError(failed.length ? `Niet alle werkstatus kon worden geladen (${failed.join(" en ")}).` : undefined);
    setLoadingWork(false);
  }, [projectId]);

  useEffect(() => { void loadWork(); return () => { loadGeneration.current += 1; }; }, [loadWork]);
  useEffect(() => {
    if (!projectId || projectBrainClientMode !== "real") return;
    const interval = window.setInterval(() => { if (document.visibilityState === "visible") void loadWork(); }, 20_000);
    return () => window.clearInterval(interval);
  }, [loadWork, projectId]);

  if (!project) return <ProjectRouteFallback projectId={projectId} />;

  const rawReviewItems = projectBrainClientMode === "real" ? liveReviews.data ?? [] : [...(project.starterReviewItems ?? []), ...getReviewQueueItemsForProject(project.id)];
  const attention = getProjectAttentionSummary({ initiatives: projectBrainClientMode === "real" ? liveInitiatives.data ?? [] : project.initiatives ?? localInitiatives, reviewItems: rawReviewItems });
  const hasCanonicalAttention = projectBrainClientMode === "real" && liveAttention.data !== undefined;
  const durableGraphUnavailable = projectBrainClientMode === "real" && operatingSystem.loaded && operatingSystem.graphUnavailable;
  const currentWorkError = workError ?? (durableGraphUnavailable ? "De duurzame werkgraph is tijdelijk niet beschikbaar." : undefined);
  const attentionError = liveAttention.error ?? liveReviews.error ?? liveInitiatives.error ?? currentWorkError;
  const attentionUnavailable = projectBrainClientMode === "real" && Boolean(attentionError) && !hasCanonicalAttention;
  const effectiveAttentionCount = hasCanonicalAttention ? liveAttention.data.total : attention.total;
  const resolvedWork = resolveProjectWorkState(project.id, deliveries, autoState, {
    attentionRequired: effectiveAttentionCount > 0,
    attentionCount: effectiveAttentionCount,
    attentionDetail: `${effectiveAttentionCount} aandachtspunt${effectiveAttentionCount === 1 ? " wacht" : "en wachten"} op afhandeling.`,
    workGraph: operatingSystem.graph,
    completionStatus: operatingSystem.completion?.status,
  });
  const workState = loadingWork || currentWorkError || attentionUnavailable ? { ...resolvedWork,
    label: loadingWork ? "Controleren…" : "Status niet beschikbaar",
    headline: loadingWork ? "De actuele werkstatus wordt geladen." : "De actuele werkstatus kon niet worden bevestigd.",
    detail: "ProjectBrain toont geen lege wachtrij of afgerond werk zolang actuele gegevens ontbreken.",
    primaryLabel: "Opnieuw proberen", progress: undefined,
  } : resolvedWork;
  const attentionCount = hasCanonicalAttention ? liveAttention.data.total : attention.total + (workState.autoHumanBlocker ? 1 : 0);
  const attentionLoading = projectBrainClientMode === "real" && !attentionError && (liveAttention.data === undefined || liveReviews.data === undefined || liveInitiatives.data === undefined);
  const currentState = getLatestCurrentStateReportForProject(project.id);
  const operatingLog = [...(project.starterOperatingLog ?? []), ...getOperatingLogForProject(project.id)].slice(0, 5);
  const completedDeliveries = deliveries.filter((delivery) => delivery.spec.status === "verified" || delivery.spec.status === "released").sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt));
  const latestResult = completedDeliveries[0];
  const currentRisks = project.resourceCounts?.activeFindings ?? currentState?.currentRisks.length ?? 0;
  const healthPresentation = getProjectHealthPresentation(project);

  return <div className="space-y-6">
    <PageHeader title={project.name} subtitle="Waar staat dit project nu, wat gebeurt hierna en is jouw actie nodig?" actions={<Badge variant="outline" className="gap-2 bg-background"><Clock size={14} />Bijgewerkt {new Date(project.lastSync).toLocaleString("nl-BE")}</Badge>} />

    {currentWorkError ? <Card className="border-amber-300"><CardContent className="p-4 text-sm text-amber-950">{currentWorkError} Opgeslagen werk blijft behouden; probeer opnieuw te laden.</CardContent></Card> : null}

    <Card className={currentWorkError || loadingWork ? "border-dashed" : workToneClass(workState.kind)}>
      <CardContent className="space-y-5 p-5">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><Badge>{workState.label}</Badge>{autoState ? <Badge variant="outline">Auto {autoState.enabled ? "aan" : "uit"}</Badge> : null}</div><h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">{workState.headline}</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{workState.detail}</p>{workState.progress !== undefined ? <div className="mt-4 flex max-w-xl items-center gap-3"><Progress value={workState.progress} className="h-2 flex-1" /><span className="text-xs text-muted-foreground">{workState.progress}%</span></div> : null}</div>
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row"><Button onClick={() => currentWorkError ? void Promise.all([loadWork(), operatingSystem.refresh()]) : navigate(workState.primaryRoute)} disabled={loadingWork}>{workState.primaryLabel} <ArrowRight size={15} /></Button>{latestResult ? <Button variant="outline" onClick={() => navigate(projectRoutePath(project.id, "results"))}>Laatste resultaat</Button> : null}</div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-lg border bg-background/60 p-3"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Nu</p><p className="mt-1 font-medium">{workState.currentItem?.title ?? workState.currentPhase?.title ?? (workState.lifecycle === "running" ? "Uitvoering actief" : "Geen actieve uitvoering")}</p>{workState.currentPhase && workState.currentItem ? <p className="mt-1 text-xs text-muted-foreground">Fase: {workState.currentPhase.title}</p> : null}</div>
          <div className="rounded-lg border bg-background/60 p-3"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Hierna</p><p className="mt-1 text-sm">{workState.nextExpectedAction ?? "ProjectBrain bepaalt de volgende veilige stap zodra de actuele toestand dat toelaat."}</p></div>
          <div className={`rounded-lg border p-3 ${attentionCount ? "border-amber-300 bg-amber-50/30" : "bg-background/60"}`}><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Jij</p>{attentionLoading ? <p className="mt-1 flex items-center gap-2 text-sm"><Loader2 size={14} className="animate-spin" />Controleren…</p> : attentionError ? <p className="mt-1 text-sm text-destructive">Aandacht niet bevestigd</p> : attentionCount ? <><p className="mt-1 font-semibold">{attentionCount} beslissing{attentionCount === 1 ? "" : "en"} nodig</p><Button className="mt-2 px-0" size="sm" variant="ghost" onClick={() => navigate(projectRoutePath(project.id, "attention"))}>Bekijken <ArrowRight size={13} /></Button></> : <p className="mt-1 flex items-center gap-2 text-sm"><CheckCircle2 size={14} className="text-emerald-700" />Geen actie nodig</p>}</div>
        </div>
        {!loadingWork && !currentWorkError && workState.lifecycle !== "running" ? <WhyNothingHappening diagnosis={workState.diagnosis} /> : null}
      </CardContent>
    </Card>

    <Card>
      <CardContent className="space-y-3 p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold">Recent</p><p className="text-sm text-muted-foreground">Resultaten wegen zwaarder dan gewone technische gebeurtenissen.</p></div><Button size="sm" variant="outline" onClick={() => navigate(projectRoutePath(project.id, "activity"))}>Alle activiteit</Button></div>
        <div className="grid gap-2 md:grid-cols-2">
          {latestResult ? <button type="button" onClick={() => navigate(`/projects/${project.id}/initiatives/${latestResult.id}`)} className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 text-left"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-700" /><span className="min-w-0"><span className="block font-semibold">{latestResult.title}</span><span className="mt-1 block text-xs text-muted-foreground">Geverifieerd resultaat · {new Date(latestResult.updatedAt).toLocaleString("nl-BE")}</span></span></button> : null}
          {operatingLog.filter((entry) => !latestResult || entry.title !== latestResult.title).slice(0, latestResult ? 3 : 4).map((entry) => <div key={entry.id} className="rounded-lg border p-3"><p className="text-sm font-semibold">{entry.title}</p><p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">{entry.summary}</p></div>)}
          {!latestResult && !operatingLog.length ? <p className="text-sm text-muted-foreground md:col-span-2">Er is nog geen recente activiteit vastgelegd.</p> : null}
        </div>
      </CardContent>
    </Card>

    <details className="rounded-xl border bg-card"><summary className="cursor-pointer list-none p-4 text-sm font-medium">Projectbesturing en vooruitblik</summary><div className="border-t p-4"><ProjectOperatingSystemPanel projectId={project.id} operatingSystem={operatingSystem} /></div></details>

    <details className="rounded-xl border bg-card"><summary className="cursor-pointer list-none p-4 text-sm font-medium">Projectrichting en technische toestand</summary><div className="grid gap-4 border-t p-4 lg:grid-cols-2"><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Hoofddoel</p><p className="mt-2 text-sm leading-6">{project.workspaceState?.primaryObjective ?? project.dna.goals[0] ?? project.description}</p></div><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Projectgezondheid</p><p className="mt-2 text-sm leading-6 text-muted-foreground">{healthPresentation.label} · {healthPresentation.detail}</p></div><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Technische signalen</p><p className="mt-2 text-sm text-muted-foreground">{currentRisks ? `${currentRisks} actief · ProjectBrain bepaalt zelf of menselijke aandacht nodig is.` : "Geen actieve repositorybevindingen."}</p>{currentRisks ? <Button className="mt-3" size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/findings`)}><AlertTriangle size={13} />Bevindingen</Button> : null}</div><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Technische status</p><p className="mt-2 text-sm text-muted-foreground">{currentState?.works.slice(0, 3).join(" · ") || "Geen aanvullende toestandsanalyse beschikbaar."}</p></div></div></details>
  </div>;
};

export default ProjectOverview;
