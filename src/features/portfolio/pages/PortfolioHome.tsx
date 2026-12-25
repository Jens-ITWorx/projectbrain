"use client";

import { getUserFacingError } from "@/shared/lib/userFacingError";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, ChevronDown, ChevronRight, Plus, RefreshCw, Star } from "lucide-react";
import { Button, PageHeader } from "@/components/ui";
import { NetworkMap } from "@/shared/components/NetworkMap";
import { SidebarConnections } from "@/components/layout/SidebarEcosystem";
import { ProjectTile } from "@/shared/components/ProjectSign";
import { buildNetworkLines, networkHeadline } from "@/shared/lib/networkMap";
import { updatePortfolioSnapshot, usePortfolioControlPlaneData } from "@/shared/hooks/usePortfolioSnapshot";
import { SectionHead } from "@/shared/components/SectionHead";
import { deliveryStageDefinitions, portfolioDeliveryStages } from "@/shared/lib/deliveryStages";
import { deliveryStatusLabels } from "@/shared/lib/deliveryStatusLabels";
import { useExperience, useReportSystemTone, type SystemTone } from "@/shared/contexts/ExperienceContext";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient, type SavedView } from "@/shared/api/realClient";
import { PortfolioSavedViews } from "@/features/portfolio/components/PortfolioSavedViews";
import { PortfolioExecutionPulse } from "@/features/portfolio/components/PortfolioExecutionPulse";
import { PortfolioPulseSummary } from "@/features/portfolio/components/PortfolioPulseSummary";
import { getPortfolioHumanAttention } from "@/shared/lib/portfolioAttention";
import { getProjectIdFromPath } from "@/shared/lib/navigation";
import { projectEntryPath } from "@/shared/lib/routeRegistry";
import { applyPortfolioView } from "@/shared/lib/portfolioViews";
import { formatFindingTimestamp, getFindingEvidenceAge } from "@/shared/lib/findingEvidenceAge";
import { classifySnapshotFreshness } from "@/shared/lib/runnerStatisticsPresentation";
import { useVisibleClock } from "@/shared/hooks/useVisibleClock";
import { formatMoment } from "@/shared/lib/formatMoment";
import { portfolioSystemStatus } from "@/shared/lib/portfolioStatus";

const shortDate = (value: string) => formatMoment(value);
/** The last real change to a project; the repository sync time only when nothing else is known. */
const lastActivity = (project: { updatedAt?: string; lastSync: string }) => project.updatedAt ?? project.lastSync;

const MAP_LIMIT = 8;
const REST_LIMIT = 16;

const PortfolioHome = () => {
  const [searchParams] = useSearchParams();
  const [moreOpen, setMoreOpen] = useState(false);
  const { data: controlPlane, error, isLoading: loading, reload } = usePortfolioControlPlaneData();
  const [allLines, setAllLines] = useState(false);
  const [savedViews, setSavedViews] = useState<SavedView[]>([]);
  const [viewsLoading, setViewsLoading] = useState(projectBrainClientMode === "real");
  const [viewsSaving, setViewsSaving] = useState(false);
  const [viewsError, setViewsError] = useState<string>();
  const [pinUpdating, setPinUpdating] = useState<string>();
  const clockNow = useVisibleClock();
  const { inspector, openInspector } = useExperience();
  const [selectedStage, setSelectedStage] = useState<string>();

  const loadSavedViews = useCallback(async () => {
    if (projectBrainClientMode !== "real") return;
    setViewsLoading(true);
    try { setSavedViews((await realClient.portfolio.listSavedViews()).data.items); setViewsError(undefined); }
    catch (cause) { setViewsError(getUserFacingError(cause, "Opgeslagen weergaven konden niet worden geladen.")); }
    finally { setViewsLoading(false); }
  }, []);
  useEffect(() => { void loadSavedViews(); }, [loadSavedViews]);

  const saveView = async (name: string, filters: Record<string, unknown>) => {
    if (viewsSaving) return false;
    if (savedViews.some((view) => view.scope === "portfolio" && view.name.localeCompare(name, undefined, { sensitivity: "accent" }) === 0)) { setViewsError(`De weergave “${name}” bestaat al.`); return false; }
    setViewsSaving(true);
    try { const created = await realClient.portfolio.createSavedView({ name, filters }); setSavedViews((current) => [created.data, ...current.filter((view) => view.id !== created.data.id)]); setViewsError(undefined); return true; }
    catch (cause) { setViewsError(getUserFacingError(cause, "Weergave kon niet worden opgeslagen.")); return false; }
    finally { setViewsSaving(false); }
  };
  const updateView = async (viewId: string, name: string, filters: Record<string, unknown>) => {
    if (viewsSaving) return false;
    if (savedViews.some((view) => view.id !== viewId && view.scope === "portfolio" && view.name.localeCompare(name, undefined, { sensitivity: "accent" }) === 0)) { setViewsError(`De weergave “${name}” bestaat al.`); return false; }
    setViewsSaving(true);
    try { const updated = await realClient.portfolio.updateSavedView(viewId, { name, filters }); setSavedViews((current) => current.map((view) => view.id === viewId ? updated.data : view)); setViewsError(undefined); return true; }
    catch (cause) { setViewsError(getUserFacingError(cause, "Weergave kon niet worden bijgewerkt.")); return false; }
    finally { setViewsSaving(false); }
  };
  const removeView = async (viewId: string) => {
    try { await realClient.portfolio.deleteSavedView(viewId); setSavedViews((current) => current.filter((view) => view.id !== viewId)); setViewsError(undefined); }
    catch (cause) { setViewsError(getUserFacingError(cause, "Weergave kon niet worden verwijderd.")); }
  };
  const toggleProjectPin = async (projectId: string) => {
    if (pinUpdating) return;
    const pinned = !(controlPlane?.pinnedProjectIds ?? []).includes(projectId);
    setPinUpdating(projectId);
    try {
      const result = await realClient.portfolio.setProjectPinned(projectId, pinned);
      updatePortfolioSnapshot((current) => ({ ...current, pinnedProjectIds: pinned ? Array.from(new Set([...current.pinnedProjectIds, result.data.projectId])) : current.pinnedProjectIds.filter((id) => id !== result.data.projectId) }));
    } catch (cause) { setViewsError(getUserFacingError(cause, "Project kon niet worden vastgezet.")); }
    finally { setPinUpdating(undefined); }
  };

  const selectedView = useMemo(() => {
    const viewId = searchParams.get("view");
    return viewId ? savedViews.find((view) => view.id === viewId) : undefined;
  }, [savedViews, searchParams]);
  const visibleControlPlane = useMemo(() => controlPlane ? applyPortfolioView(controlPlane, selectedView) : undefined, [controlPlane, selectedView]);
  const humanAttention = useMemo(() => getPortfolioHumanAttention(visibleControlPlane?.priorities ?? []), [visibleControlPlane]);
  const attentionFreshness = classifySnapshotFreshness({ generatedAt: visibleControlPlane?.generatedAt, failed: Boolean(error) }, clockNow);
  const attentionUnavailable = Boolean(error || (visibleControlPlane && attentionFreshness !== "current"));
  const attentionTimestamp = visibleControlPlane?.generatedAt && Number.isFinite(Date.parse(visibleControlPlane.generatedAt))
    ? shortDate(visibleControlPlane.generatedAt)
    : "tijdstip onbekend";
  const attentionActions = humanAttention.actions.slice(0, 4);
  const recentProjects = useMemo(() => [...(visibleControlPlane?.projects ?? [])]
    .sort((left, right) => Number((visibleControlPlane?.pinnedProjectIds ?? []).includes(right.id)) - Number((visibleControlPlane?.pinnedProjectIds ?? []).includes(left.id)) || Date.parse(lastActivity(right)) - Date.parse(lastActivity(left)))
    .slice(0, 6), [visibleControlPlane?.pinnedProjectIds, visibleControlPlane?.projects]);
  const signalProjects = useMemo(() => (visibleControlPlane?.projects ?? []).filter((project) => project.activeFindingCount > 0 || project.healthStatus !== "healthy").sort((left, right) => left.health - right.health), [visibleControlPlane?.projects]);
  const commandCenterSections = visibleControlPlane?.sections;
  const networkLines = useMemo(() => visibleControlPlane ? buildNetworkLines(visibleControlPlane) : [], [visibleControlPlane]);
  const shownLines = allLines ? networkLines : networkLines.slice(0, MAP_LIMIT);
  const restingProjects = useMemo(() => { const underway = new Set(networkLines.map((line) => line.projectId)); return (visibleControlPlane?.projects ?? []).filter((project) => !underway.has(project.id)).sort((left, right) => Number(Boolean(right.attentionCount)) - Number(Boolean(left.attentionCount)) || left.name.localeCompare(right.name)); }, [networkLines, visibleControlPlane?.projects]);
  const delivered = (commandCenterSections?.recentlyDelivered ?? []).slice(0, 6);
  const secondaryLanes = commandCenterSections ? ([
    ["stalled", "Geen voortgang"], ["atRisk", "Risico"], ["releaseReady", "Klaar voor release"], ["needsDeployment", "Wacht op bewijs"],
  ] as const).map(([key, label]) => ({ key, label, items: commandCenterSections[key] })).filter((lane) => lane.items.length) : [];

  const deliveryLine = useMemo(() => visibleControlPlane ? portfolioDeliveryStages(visibleControlPlane.deliveries.byStatus) : undefined, [visibleControlPlane]);
  const status = useMemo(() => visibleControlPlane ? portfolioSystemStatus(visibleControlPlane, networkLines) : undefined, [networkLines, visibleControlPlane]);
  const stuckLines = status?.stuck ?? [];
  const quietLines = networkLines.filter((line) => line.tone === "holding").length;
  // The header shows the shared portfolio status; Home only overrides it when its own data cannot be trusted.
  const homeTone: SystemTone | undefined = !controlPlane ? (error ? "fault" : undefined) : attentionUnavailable ? "unknown" : undefined;
  useReportSystemTone(homeTone);

  const openStage = (index: number) => {
    const definition = deliveryStageDefinitions[index];
    const stage = deliveryLine?.stages[index];
    if (!stage) return;
    const byStatus = visibleControlPlane?.deliveries.byStatus ?? {};
    setSelectedStage(stage.id);
    openInspector({
      id: `stage-${stage.id}`,
      title: `${stage.label}: ${stage.count ?? 0}`,
      body: <div className="space-y-5">
        <p className="leading-6 text-muted-foreground">{stage.detail}</p>
        <div><p className="pb-label">Opbouw per status</p><dl className="mt-2 divide-y divide-border/70 border-y border-border/70">{(definition?.statuses ?? []).map((status) => <div key={status} className="flex items-center justify-between py-2"><dt className="text-[13px]">{deliveryStatusLabels[status]}</dt><dd className="pb-num text-[13px]">{byStatus[status] ?? 0}</dd></div>)}</dl></div>
        <p className="text-xs leading-5 text-muted-foreground">Telling uit dezelfde momentopname als de rest van Home ({attentionTimestamp}).</p>
      </div>,
    });
  };

  if (projectBrainClientMode !== "real") return <Navigate to="/projects" replace />;

  const stationIndex = inspector?.id.startsWith("stage-") ? deliveryStageDefinitions.findIndex((stage) => stage.id === selectedStage) : undefined;
  const [firstAction, ...otherActions] = attentionActions;

  return <div className="min-w-0 space-y-9">
    <PageHeader
      kicker={controlPlane ? <span className={attentionUnavailable ? "text-destructive" : undefined}>Bijgewerkt {attentionTimestamp}</span> : undefined}
      title={controlPlane ? networkHeadline(networkLines.length - stuckLines.length - quietLines, attentionUnavailable ? 0 : humanAttention.total, stuckLines.length, quietLines) : error ? "Je projecten zijn niet bereikbaar" : "Je projecten laden"}
      actions={<><Button aria-label="Home bijwerken" variant="outline" onClick={() => void reload()} disabled={loading}><RefreshCw size={14} className={loading ? "animate-spin" : ""} />Bijwerken</Button><Button asChild><Link to="/start"><Plus size={15} />Nieuw project</Link></Button></>}
    />

    {error ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm"><span><span className="text-destructive">Home is tijdelijk niet volledig beschikbaar.</span> <span className="text-muted-foreground">{error}{controlPlane ? " De laatst bekende gegevens blijven zichtbaar." : ""}</span></span><Button size="sm" variant="outline" onClick={() => void reload()}>Opnieuw proberen</Button></div> : null}
    {selectedView ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card px-4 py-3"><p className="min-w-0 text-sm"><span className="text-muted-foreground">Opgeslagen weergave: </span>{selectedView.name}</p><Button asChild size="sm" variant="outline"><Link to="/portfolio">Alle projecten tonen</Link></Button></div> : null}

    {loading && !controlPlane ? <div className="space-y-5" aria-label="Portfoliostatus laden"><div className="pb-shimmer h-[380px] rounded-[14px]" /><div className="grid gap-5 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]"><div className="pb-shimmer h-44 rounded-[14px]" /><div className="pb-shimmer h-44 rounded-[14px]" /></div></div> : null}

    {controlPlane ? <>
      <section className="pb-panel sm:!p-7" aria-label="Netkaart: projecten onderweg">
        {shownLines.length ? <NetworkMap lines={shownLines} counts={deliveryStageDefinitions.map((_, index) => deliveryLine?.stages[index]?.count ?? 0)} selectedStation={stationIndex} onStation={openStage} />
          : <div className="flex flex-col items-start gap-4 px-2 py-8 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-lg font-semibold">Er is nu geen werk onderweg</p><p className="mt-1 max-w-xl text-muted-foreground">Geef een opdracht in een project. Het verschijnt hier als een lijn en rijdt van akkoord naar bewezen resultaat.</p></div><Button asChild variant="outline"><Link to="/projects">Project kiezen</Link></Button></div>}
        {networkLines.length > MAP_LIMIT ? <button type="button" className="mt-3 rounded-md px-1 py-1 text-sm text-muted-foreground hover:text-foreground" aria-expanded={allLines} onClick={() => setAllLines((current) => !current)}>{allLines ? "Minder lijnen tonen" : `Alle ${networkLines.length} lijnen tonen`}</button> : null}
        {controlPlane.connections ? <div className="mt-5 border-t pt-4"><SidebarConnections inline /></div> : null}
      </section>

      <div className="grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
        <section aria-label="Jouw aandacht">
          {attentionUnavailable ? <div className="pb-panel"><h2 id="attention-title" className="flex items-center gap-2 text-lg font-semibold"><AlertTriangle size={17} className="text-destructive" />{attentionFreshness === "last-known" ? "Aandacht niet actueel" : "Aandacht onbekend"}</h2><p className="mt-1 text-muted-foreground">{error ? "Bijwerken is mislukt" : "De gegevens zijn verouderd"}. Laatst bekend: {attentionTimestamp}. Werk Home bij om te zien of iets op jou wacht.</p></div>
            : firstAction ? <div className="pb-you flex flex-col items-start"><p className="mb-2 flex items-center gap-2 text-[13px] font-medium text-warning"><span className="pb-live-dot" aria-hidden="true" />Jij bent aan zet</p><h2 id="attention-title" className="text-xl font-semibold leading-snug tracking-[-0.018em]">{firstAction.label}</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">{firstAction.description}</p><Button asChild className="pb-you-action mt-4"><Link to={firstAction.route}>{firstAction.actionLabel}</Link></Button>
              {otherActions.length ? <ul className="mt-5 w-full border-t pt-2">{otherActions.map((action) => <li key={action.id}><Link to={action.route} title={action.description} className="flex min-h-11 items-center justify-between gap-3 rounded-md py-1 text-sm font-medium underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-current">{action.label}<ChevronRight size={16} className="shrink-0" /></Link></li>)}</ul> : null}</div>
            : status?.youLines.length ? <div className="pb-you flex flex-col items-start"><p className="mb-2 flex items-center gap-2 text-[13px] font-medium text-warning"><span className="pb-live-dot" aria-hidden="true" />Jij bent aan zet</p><h2 id="attention-title" className="text-xl font-semibold leading-snug tracking-[-0.018em]">{status.youLines.length === 1 ? `${status.youLines[0].name} wacht op jou` : `${status.youLines.length} projecten wachten op jou`}</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">{status.youLines[0].work}</p><Button asChild className="pb-you-action mt-4"><Link to={status.youLines[0].route}>Bekijken</Link></Button></div>
            : stuckLines.length ? <div className="pb-panel"><h2 id="attention-title" className="text-lg font-semibold">{stuckLines.length === 1 ? "Eén opdracht is vastgelopen" : `${stuckLines.length} opdrachten zijn vastgelopen`}</h2><p className="mt-1 text-muted-foreground">Er is geen beslissing van jou nodig om verder te werken, maar deze opdrachten gaan niet vanzelf verder. Kies per opdracht een vervolgopdracht of laat ze rusten.</p><ul className="mt-3 divide-y border-t">{stuckLines.slice(0, 3).map((line) => <li key={line.projectId}><Link to={line.route} className="pb-row flex items-center gap-3 py-2 text-sm"><ProjectTile projectId={line.projectId} size={24} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{line.name}</span><span className="block truncate text-muted-foreground">{line.work}</span></span>{line.updatedAt ? <time dateTime={line.updatedAt} className="pb-num shrink-0 text-xs text-muted-foreground">{shortDate(line.updatedAt)}</time> : null}</Link></li>)}</ul>{stuckLines.length > 3 ? <Link to="/projects?filter=blocked" className="mt-2 inline-block text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">Alle {stuckLines.length} bekijken</Link> : null}</div>
            : <div className="pb-panel"><h2 id="attention-title" className="text-lg font-semibold">Niets wacht op jou</h2><p className="mt-1 text-muted-foreground">ProjectBrain lost wachttijd en nieuwe pogingen zelf op. Zodra jij iets moet kiezen, staat het hier.</p></div>}
        </section>
        <section aria-labelledby="rest-title">
          <SectionHead id="rest-title" title="In rust" aside={restingProjects.length > REST_LIMIT ? <Link to="/projects" className="text-[13px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">Alle {restingProjects.length} tonen</Link> : null} />
          {restingProjects.length ? <ul className="pb-rest">{restingProjects.slice(0, REST_LIMIT).map((project) => <li key={project.id} className="min-w-0"><Link to={projectEntryPath(project.id)}><ProjectTile projectId={project.id} size={28} /><span className="truncate text-sm font-medium" title={project.name}>{project.name}</span>{project.attentionCount ? <span className="ml-auto h-2 w-2 shrink-0 rounded-full bg-warning" title="Wacht op jou"><span className="sr-only">wacht op jou</span></span> : null}</Link></li>)}</ul> : <p className="text-muted-foreground">{networkLines.length ? "Alle projecten in deze weergave zijn onderweg." : selectedView ? "Geen projecten passen in deze weergave." : "Nog geen projecten."}</p>}
        </section>
      </div>

      <div className="grid gap-x-14 gap-y-10 lg:grid-cols-2">
        <section aria-labelledby="delivered-title" className="min-w-0">
          <SectionHead id="delivered-title" title="Laatst opgeleverd" />
          {delivered.length ? <ul className="divide-y border-t">{delivered.map((item) => { const slug = getProjectIdFromPath(item.route) ?? item.id; return <li key={item.id}><Link to={item.route} className="pb-row flex items-center gap-3 py-2.5"><ProjectTile projectId={slug} size={32} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{item.title}</span><span className="block truncate text-sm text-muted-foreground">{item.summary || (visibleControlPlane?.projects.find((project) => project.id === slug)?.name ?? slug)}</span></span><time dateTime={item.updatedAt} className="pb-num shrink-0 text-sm text-muted-foreground">{shortDate(item.updatedAt)}</time></Link></li>; })}</ul> : <p className="text-muted-foreground">Nog niets opgeleverd in deze weergave.</p>}
        </section>
        <section aria-labelledby="projects-title" className="min-w-0">
          <SectionHead id="projects-title" title="Vastgezet en recent gewijzigd" aside={<Link to="/projects" className="text-sm text-muted-foreground hover:text-foreground">Alle projecten</Link>} />
          {recentProjects.length ? <ul className="divide-y border-t">{recentProjects.map((project) => { const pinned = Boolean(visibleControlPlane?.pinnedProjectIds.includes(project.id)); return <li key={project.id} className="pb-row flex items-center gap-2"><Link to={projectEntryPath(project.id)} className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3"><ProjectTile projectId={project.id} size={32} /><span className="min-w-0 flex-1 truncate font-medium">{project.name}</span><time dateTime={lastActivity(project)} title="Laatste wijziging aan dit project" className="pb-num shrink-0 text-sm text-muted-foreground">{shortDate(lastActivity(project))}</time></Link><Button size="icon" variant="ghost" aria-label={`${pinned ? "Maak los" : "Zet vast"} ${project.name}`} aria-pressed={pinned} onClick={() => void toggleProjectPin(project.id)} disabled={pinUpdating === project.id}><Star size={15} className={pinned ? "fill-current" : "text-muted-foreground"} /></Button></li>; })}</ul> : <p className="text-muted-foreground">{selectedView ? "Geen projecten passen in deze weergave." : "Nog geen projecten."}</p>}
        </section>
      </div>

      <section className="pb-section" aria-labelledby="more-title">
        <SectionHead id="more-title" title="Meer" />
        <div className="divide-y divide-border/70 border-y border-border/70">
          {signalProjects.length ? <details className="pb-scope group"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-1 py-3 text-[15px]"><span>Technische signalen <span className="pb-num text-muted-foreground">({signalProjects.length})</span> </span><ChevronDown size={14} className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180" /></summary><div className="grid gap-x-8 pb-4 md:grid-cols-2">{signalProjects.map((project) => { const signal = project.topSignal; const age = getFindingEvidenceAge(signal?.sourceCompletedAt); return <Link key={project.id} to={`/projects/${project.id}/findings${signal ? `?finding=${encodeURIComponent(signal.id)}` : ""}`} className="pb-row block min-w-0 border-b border-border/60 px-1 py-2.5"><span className="flex items-center justify-between gap-2"><span className="truncate text-[13px]">{project.name}</span><span className="pb-num text-xs text-muted-foreground">{project.activeFindingCount}</span></span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{signal?.message ?? "Technisch signaal beschikbaar."}</span>{age.isOld ? <span className="mt-0.5 block text-xs text-muted-foreground">Ouder bronbewijs · actuele toestand verifiëren</span> : signal ? <span className="pb-num mt-0.5 block text-xs text-muted-foreground">Laatst gezien {formatFindingTimestamp(signal.lastSeenAt)}</span> : null}</Link>; })}</div></details> : null}
          <details className="pb-scope group" onToggle={(event) => setMoreOpen(event.currentTarget.open)}><summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-1 py-3 text-[15px]">Uitvoering, inzichten en opgeslagen weergaven<ChevronDown size={14} className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180" /></summary><div className="space-y-6 pb-5">{secondaryLanes.length ? <div className="grid gap-x-8 gap-y-5 md:grid-cols-2 xl:grid-cols-4">{secondaryLanes.map((lane) => <div key={lane.key} className="min-w-0"><p className="flex items-center justify-between border-b pb-2"><span className="pb-label">{lane.label}</span><span className="pb-num text-xs text-muted-foreground">{lane.items.length}</span></p><ul className="divide-y divide-border/60">{lane.items.map((item) => <li key={item.id}><Link to={item.route} className="pb-row block px-1 py-2"><span className="block truncate text-[13px]">{item.title}</span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{item.summary}</span></Link></li>)}</ul></div>)}</div> : null}{moreOpen ? <PortfolioExecutionPulse /> : null}<PortfolioSavedViews selectedViewId={selectedView?.id} views={savedViews} loading={viewsLoading} saving={viewsSaving} error={viewsError} onSave={saveView} onUpdate={updateView} onRemove={removeView} />{moreOpen ? <PortfolioPulseSummary /> : null}</div></details>
          <Link to="/platform" className="pb-row flex items-center justify-between gap-3 px-1 py-3 text-[15px]"><span className="flex items-center gap-2">Platformbeheer <span className="text-sm text-muted-foreground">onboarding, runners en diagnose</span></span><ChevronRight size={15} className="text-muted-foreground" /></Link>
        </div>
      </section>
    </> : null}
  </div>;
};

export default PortfolioHome;
