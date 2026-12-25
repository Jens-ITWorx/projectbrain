"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowRight, CheckCircle2, ChevronDown, History, Loader2 } from "lucide-react";
import { Button, InfoHint, PageHeader, Progress } from "@/components/ui";
import { DeliveryLine } from "@/shared/components/DeliveryLine";
import { singleDeliveryStages } from "@/shared/lib/deliveryStages";
import { SystemToneReporter, useExperience, type SystemTone } from "@/shared/contexts/ExperienceContext";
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

const pullRequestLabel: Record<string, string> = { open: "open", closed: "gesloten", merged: "samengevoegd" };

const ProjectOverview = () => {
  const navigate = useNavigate();
  const { openInspector } = useExperience();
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
  const currentWorkError = workError ?? (durableGraphUnavailable ? "De werkplanning is tijdelijk niet beschikbaar." : undefined);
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
  // The inbox is the authority; a missing side source does not make its answer uncertain.
  const attentionUnconfirmed = hasCanonicalAttention ? Boolean(liveAttention.error) : Boolean(attentionError);
  const attentionCount = hasCanonicalAttention ? liveAttention.data.total : attention.total + (workState.autoHumanBlocker ? 1 : 0);
  const attentionLoading = projectBrainClientMode === "real" && !hasCanonicalAttention && !attentionError && (liveAttention.data === undefined || liveReviews.data === undefined || liveInitiatives.data === undefined);
  const currentState = getLatestCurrentStateReportForProject(project.id);
  const operatingLog = [...(project.starterOperatingLog ?? []), ...getOperatingLogForProject(project.id)].slice(0, 5);
  const completedDeliveries = deliveries.filter((delivery) => delivery.spec.status === "verified" || delivery.spec.status === "released").sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt));
  const latestResult = completedDeliveries[0];
  const currentRisks = project.resourceCounts?.activeFindings ?? currentState?.currentRisks.length ?? 0;
  const healthPresentation = getProjectHealthPresentation(project);

  // The line shows the same delivery the work state talks about, never just the latest one.
  const lineDelivery = workState.currentDelivery ?? latestResult;
  const unconfirmed = Boolean(loadingWork || currentWorkError || attentionUnavailable);
  // The overview cannot be its own next step.
  const staysHere = !unconfirmed && workState.primaryRoute === projectRoutePath(project.id, "overview");
  const primary = staysHere ? { label: "Activiteit volgen", route: projectRoutePath(project.id, "activity") } : { label: workState.primaryLabel, route: workState.primaryRoute };
  const stateTone = unconfirmed ? "idle" : workState.kind === "needs_user" ? "human" : workState.kind === "blocked" ? "signal" : workState.lifecycle === "running" ? "system" : "idle";
  const nextTone: SystemTone = unconfirmed ? "unknown" : workState.kind === "needs_user" ? "attention" : workState.kind === "blocked" ? "fault" : workState.kind === "ready" ? "idle" : workState.lifecycle === "running" ? "running" : "waiting";
  const toneText = { human: "text-warning", signal: "text-destructive", system: "text-info", idle: "text-muted-foreground" }[stateTone];
  const recentItems = operatingLog.filter((entry) => !latestResult || entry.title !== latestResult.title).slice(0, latestResult ? 3 : 4);

  // Only what the project data actually says; no row claims a connection it cannot show.
  const spec = lineDelivery?.spec;
  const repositories = project.resourceCounts?.repositories ?? project.repositoryIntakes?.length ?? 0;
  const checks = spec?.validationResults ?? [];
  const connections = [
    { name: "Code", route: projectBrainClientMode === "real" ? `/projects/${project.id}/develop` : `/projects/${project.id}/repo-builder`, state: spec?.pullRequest ? `Pull request ${spec.pullRequest.number}, ${pullRequestLabel[spec.pullRequest.state] ?? spec.pullRequest.state}` : spec?.branch ? `Werkt op ${spec.branch}` : repositories ? `${repositories} ${repositories === 1 ? "repository" : "repository's"} gekoppeld` : "Nog geen repository gekoppeld" },
    { name: "Uitvoerder", route: `/projects/${project.id}/auto`, state: autoState ? workState.autoWorking ? "Werkt nu aan dit project" : autoState.enabled ? "Auto aan, nu niet bezig" : "Auto staat uit voor dit project" : loadingWork ? "Laden" : "Geen status beschikbaar" },
    { name: "Controles", route: projectRoutePath(project.id, "results"), state: checks.length ? `${checks.filter((check) => check.status === "passed").length} van ${checks.length} geslaagd` : unconfirmed ? "Geen status beschikbaar" : "Nog geen controles gedraaid" },
    { name: "Kennis", route: `/projects/${project.id}/knowledge`, state: project.resourceCounts?.knowledge ? `${project.resourceCounts.knowledge} kennisitems, met bron en versheid` : "Bronnen, regels en beslissingen" },
  ];

  return <div className="space-y-8">
    <SystemToneReporter tone={nextTone} />
    <PageHeader
      kicker={<>Bijgewerkt {new Date(project.lastSync).toLocaleString("nl-BE", { dateStyle: "medium", timeStyle: "short" })}</>}
      title={project.name}
      actions={<Button variant="outline" onClick={() => navigate(projectRoutePath(project.id, "activity"))}><History size={14} />Activiteit</Button>}
    >{lineDelivery ? <><DeliveryLine projectId={project.id} label={`Voortgang van ${lineDelivery.title}`} stages={singleDeliveryStages(lineDelivery.spec.status, lineDelivery.spec.pullRequest ? "review" : lineDelivery.spec.validationResults.length ? "validation" : "execution", workState.lifecycle === "recovering")} /><p className="mt-4 truncate text-sm">{workState.currentDelivery ? "Opdracht: " : "Laatste resultaat: "}<Link to={`/projects/${project.id}/initiatives/${lineDelivery.id}`} className="font-medium underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground">{lineDelivery.title}</Link></p></>
      : loadingWork ? <div className="pb-shimmer h-24 rounded-full" aria-label="Projectlijn laden" /> : null}</PageHeader>

    {currentWorkError ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm"><span>{currentWorkError} <span className="text-muted-foreground">Opgeslagen werk blijft behouden.</span></span><Button size="sm" variant="outline" onClick={() => void Promise.all([loadWork(), operatingSystem.refresh()])}>Opnieuw laden</Button></div> : null}

    <section className="pb-panel overflow-hidden !p-0" aria-labelledby="work-state-title">
      <div className={`${stateTone === "human" ? "pb-you !rounded-none !border-x-0 !border-t-0" : ""} flex flex-col gap-5 p-6 sm:!p-7 lg:flex-row lg:items-start lg:justify-between`}>
        <div className="min-w-0">
          <p className={`flex items-center gap-2 text-sm font-medium ${toneText}`}>{loadingWork ? <Loader2 size={13} className="animate-spin" /> : <span className="pb-live-dot" data-live={stateTone === "system"} aria-hidden="true" />}{workState.label}</p>
          <h2 id="work-state-title" className="mt-2 max-w-3xl text-xl font-semibold leading-snug tracking-[-0.018em]">{workState.headline}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">{workState.detail}</p>
          {!unconfirmed && !workState.currentDelivery && workState.totalCommittedWorkCount > 0 ? <div className="mt-4 flex max-w-xl items-center gap-3"><Progress value={Math.round(workState.completedWorkCount / workState.totalCommittedWorkCount * 100)} className="flex-1" aria-label="Afgerond werk" /><span className="pb-num text-xs text-muted-foreground">{workState.completedWorkCount} van {workState.totalCommittedWorkCount} werkitems klaar</span></div> : null}
          {!unconfirmed && workState.lifecycle !== "running" && workState.lifecycle !== "ready" && workState.lifecycle !== "done" ? <button type="button" onClick={() => openInspector({ id: "why-nothing", kicker: project.name, title: "Waarom gebeurt er niets?", body: <WhyNothingHappening diagnosis={workState.diagnosis} /> })} className="mt-3 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Waarom gebeurt er niets?</button> : null}
        </div>
        {currentWorkError ? null : <Button className={stateTone === "human" ? "pb-you-action shrink-0 self-start" : "shrink-0 self-start"} onClick={() => attentionUnavailable ? void Promise.all([loadWork(), operatingSystem.refresh()]) : navigate(primary.route)} disabled={loadingWork}>{primary.label} <ArrowRight size={14} /></Button>}
      </div>
      <div className={`grid gap-6 p-6 sm:px-8 md:grid-cols-3 ${stateTone === "human" ? "" : "border-t"}`}>
        <div className="min-w-0"><p className="pb-label">Nu</p><p className="mt-1 text-sm [overflow-wrap:anywhere]">{unconfirmed ? "Niet bevestigd" : workState.lifecycle === "running" ? workState.currentItem?.title ?? workState.currentDelivery?.title ?? "Uitvoering actief" : "Niets in uitvoering"}</p>{!unconfirmed && workState.lifecycle === "running" && workState.currentPhase && workState.currentItem ? <p className="mt-1 truncate text-[13px] text-muted-foreground">Fase: {workState.currentPhase.title}</p> : null}</div>
        <div className="min-w-0"><p className="pb-label">Hierna</p>{workState.nextExpectedAction ? <p className="mt-1 text-sm leading-6">{workState.nextExpectedAction}</p> : <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">Nog niet bepaald<InfoHint label="Waarom nog niet bepaald?">ProjectBrain bepaalt de volgende veilige stap zodra de actuele toestand dat toelaat.</InfoHint></p>}</div>
        <div className="min-w-0"><p className="pb-label">Jij</p>{attentionLoading ? <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={13} className="animate-spin" />Controleren…</p> : attentionUnconfirmed ? <p className="mt-1 text-sm text-muted-foreground">Niet bevestigd</p> : attentionCount ? <button type="button" onClick={() => navigate(projectRoutePath(project.id, "attention"))} className="group mt-1 flex items-center gap-2 text-left text-sm font-medium text-warning hover:underline"><span>{attentionCount} {attentionCount === 1 ? "punt wacht" : "punten wachten"} op jou</span> <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" /></button> : <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground"><CheckCircle2 size={14} className="text-info" />Geen actie nodig</p>}</div>
      </div>
    </section>

    <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
    <section className="pb-section" aria-labelledby="recent-title">
      <div className="pb-section-head"><h2 id="recent-title" className="pb-section-title">Recent</h2><button type="button" onClick={() => navigate(projectRoutePath(project.id, "activity"))} className="text-xs text-muted-foreground hover:text-foreground">Alle activiteit <ArrowRight size={12} className="inline" /></button></div>
      <div className="divide-y divide-border/70 border-y border-border/70">
        {latestResult ? <button type="button" onClick={() => navigate(`/projects/${project.id}/initiatives/${latestResult.id}`)} className="pb-row grid w-full grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-3 px-1 py-3 text-left"><CheckCircle2 size={14} className="text-info" /><span className="block min-w-0 truncate text-sm">{latestResult.title}<span className="pb-quiet text-xs text-muted-foreground"> · geverifieerd resultaat</span></span><span className="pb-num text-xs text-muted-foreground">{new Date(latestResult.updatedAt).toLocaleString("nl-BE", { dateStyle: "short", timeStyle: "short" })}</span></button> : null}
        {recentItems.map((entry) => <div key={entry.id} tabIndex={0} className="pb-row grid grid-cols-[16px_minmax(0,1fr)] items-center gap-3 px-1 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50" aria-hidden="true" /><span className="block min-w-0 truncate text-sm" title={entry.summary}>{entry.title}<span className="pb-quiet text-xs text-muted-foreground"> · {entry.summary}</span></span></div>)}
        {!latestResult && !recentItems.length ? <p className="px-1 py-4 text-sm text-muted-foreground">{unconfirmed ? "Recente activiteit kon niet worden bevestigd." : "Er is nog geen recente activiteit vastgelegd."}</p> : null}
      </div>
    </section>
    <section className="pb-section" aria-labelledby="connected-title">
      <div className="pb-section-head"><h2 id="connected-title" className="pb-section-title">Verbonden met</h2></div>
      <ul className="divide-y border-t">{connections.map((row) => <li key={row.name}><Link to={row.route} className="pb-row grid grid-cols-[92px_minmax(0,1fr)] items-baseline gap-3 py-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className="text-muted-foreground">{row.name}</span><span className="min-w-0 truncate">{row.state}</span></Link></li>)}</ul>
    </section>
    </div>

    <section className="pb-section" aria-labelledby="details-title">
      <div className="pb-section-head"><h2 id="details-title" className="pb-section-title">Meer over dit project</h2></div>
      <div className="divide-y divide-border/70 border-y border-border/70">
        <details className="group"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-1 py-3 text-sm hover:text-foreground">Projectbesturing en vooruitblik<ChevronDown size={14} className="text-muted-foreground transition-transform group-open:rotate-180" /></summary><div className="pb-4"><ProjectOperatingSystemPanel projectId={project.id} operatingSystem={operatingSystem} /></div></details>
        <details className="group"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-1 py-3 text-sm hover:text-foreground">Projectrichting en technische toestand<ChevronDown size={14} className="text-muted-foreground transition-transform group-open:rotate-180" /></summary><div className="grid gap-5 pb-5 pt-1 lg:grid-cols-2"><div><p className="pb-label">Hoofddoel</p><p className="mt-1 text-sm leading-6">{project.workspaceState?.primaryObjective ?? project.dna.goals[0] ?? project.description}</p></div><div><p className="pb-label">Projectgezondheid</p><p className="mt-1 text-sm leading-6 text-muted-foreground">{healthPresentation.label} · {healthPresentation.detail}</p></div><div><p className="pb-label">Technische signalen</p><p className="mt-1 text-sm text-muted-foreground">{currentRisks ? `${currentRisks} actief · ProjectBrain bepaalt zelf of menselijke aandacht nodig is.` : "Geen actieve repositorybevindingen."}</p>{currentRisks ? <Button className="mt-3" size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/findings`)}><AlertTriangle size={13} />Bevindingen</Button> : null}</div><div><p className="pb-label">Technische status</p><p className="mt-1 text-sm text-muted-foreground">{currentState?.works.slice(0, 3).join(" · ") || "Geen aanvullende toestandsanalyse beschikbaar."}</p></div></div></details>
      </div>
    </section>
  </div>;
};

export default ProjectOverview;
