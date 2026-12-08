"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowRight, Bot, CheckCircle2, Clock, FolderKanban, Loader2, RefreshCw, Settings2, Sparkles, Star } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient, type PortfolioControlPlane, type SavedView } from "@/shared/api/realClient";
import { PortfolioSavedViews } from "@/features/portfolio/components/PortfolioSavedViews";
import { PortfolioExecutionPulse } from "@/features/portfolio/components/PortfolioExecutionPulse";
import { PortfolioPulseSummary } from "@/features/portfolio/components/PortfolioPulseSummary";
import { getPortfolioHumanAttention } from "@/shared/lib/portfolioAttention";
import { projectEntryPath } from "@/shared/lib/routeRegistry";
import { applyPortfolioView } from "@/shared/lib/portfolioViews";
import { formatFindingTimestamp, getFindingEvidenceAge } from "@/shared/lib/findingEvidenceAge";
import { classifySnapshotFreshness } from "@/shared/lib/runnerStatisticsPresentation";
import { useVisibleClock } from "@/shared/hooks/useVisibleClock";

const PortfolioHome = () => {
  const [searchParams] = useSearchParams();
  const [controlPlane, setControlPlane] = useState<PortfolioControlPlane>();
  const [savedViews, setSavedViews] = useState<SavedView[]>([]);
  const [viewsLoading, setViewsLoading] = useState(projectBrainClientMode === "real");
  const [viewsSaving, setViewsSaving] = useState(false);
  const [viewsError, setViewsError] = useState<string>();
  const [pinUpdating, setPinUpdating] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const controlPlaneRequest = useRef(0);
  const clockNow = useVisibleClock();

  const load = useCallback(async () => {
    const request = ++controlPlaneRequest.current;
    setLoading(true);
    try {
      const result = await realClient.portfolio.getControlPlane();
      if (request !== controlPlaneRequest.current) return;
      setControlPlane(result.data);
      setError(undefined);
    } catch (cause) {
      if (request === controlPlaneRequest.current) setError(cause instanceof Error ? cause.message : "Home kon niet volledig worden geladen.");
    } finally {
      if (request === controlPlaneRequest.current) setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const loadSavedViews = useCallback(async () => {
    if (projectBrainClientMode !== "real") return;
    setViewsLoading(true);
    try { setSavedViews((await realClient.portfolio.listSavedViews()).data.items); setViewsError(undefined); }
    catch (cause) { setViewsError(cause instanceof Error ? cause.message : "Opgeslagen weergaven konden niet worden geladen."); }
    finally { setViewsLoading(false); }
  }, []);
  useEffect(() => { void loadSavedViews(); }, [loadSavedViews]);

  const saveView = async (name: string, filters: Record<string, unknown>) => {
    if (viewsSaving) return false;
    if (savedViews.some((view) => view.scope === "portfolio" && view.name.localeCompare(name, undefined, { sensitivity: "accent" }) === 0)) { setViewsError(`De weergave “${name}” bestaat al.`); return false; }
    setViewsSaving(true);
    try { const created = await realClient.portfolio.createSavedView({ name, filters }); setSavedViews((current) => [created.data, ...current.filter((view) => view.id !== created.data.id)]); setViewsError(undefined); return true; }
    catch (cause) { setViewsError(cause instanceof Error ? cause.message : "Weergave kon niet worden opgeslagen."); return false; }
    finally { setViewsSaving(false); }
  };
  const updateView = async (viewId: string, name: string, filters: Record<string, unknown>) => {
    if (viewsSaving) return false;
    if (savedViews.some((view) => view.id !== viewId && view.scope === "portfolio" && view.name.localeCompare(name, undefined, { sensitivity: "accent" }) === 0)) { setViewsError(`De weergave “${name}” bestaat al.`); return false; }
    setViewsSaving(true);
    try { const updated = await realClient.portfolio.updateSavedView(viewId, { name, filters }); setSavedViews((current) => current.map((view) => view.id === viewId ? updated.data : view)); setViewsError(undefined); return true; }
    catch (cause) { setViewsError(cause instanceof Error ? cause.message : "Weergave kon niet worden bijgewerkt."); return false; }
    finally { setViewsSaving(false); }
  };
  const removeView = async (viewId: string) => {
    try { await realClient.portfolio.deleteSavedView(viewId); setSavedViews((current) => current.filter((view) => view.id !== viewId)); setViewsError(undefined); }
    catch (cause) { setViewsError(cause instanceof Error ? cause.message : "Weergave kon niet worden verwijderd."); }
  };
  const toggleProjectPin = async (projectId: string) => {
    if (pinUpdating) return;
    const pinned = !(controlPlane?.pinnedProjectIds ?? []).includes(projectId);
    setPinUpdating(projectId);
    try {
      const result = await realClient.portfolio.setProjectPinned(projectId, pinned);
      setControlPlane((current) => current ? { ...current, pinnedProjectIds: pinned ? Array.from(new Set([...current.pinnedProjectIds, result.data.projectId])) : current.pinnedProjectIds.filter((id) => id !== result.data.projectId) } : current);
    } catch (cause) { setViewsError(cause instanceof Error ? cause.message : "Project kon niet worden vastgezet."); }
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
    ? new Date(visibleControlPlane.generatedAt).toLocaleString("nl-BE")
    : "tijdstip onbekend";
  const attentionActions = humanAttention.actions.slice(0, 4);
  const recentProjects = useMemo(() => [...(visibleControlPlane?.projects ?? [])]
    .sort((left, right) => Number((visibleControlPlane?.pinnedProjectIds ?? []).includes(right.id)) - Number((visibleControlPlane?.pinnedProjectIds ?? []).includes(left.id)) || new Date(right.lastSync).getTime() - new Date(left.lastSync).getTime())
    .slice(0, 6), [visibleControlPlane?.pinnedProjectIds, visibleControlPlane?.projects]);
  const signalProjects = useMemo(() => (visibleControlPlane?.projects ?? []).filter((project) => project.activeFindingCount > 0 || project.healthStatus !== "healthy").sort((left, right) => left.health - right.health), [visibleControlPlane?.projects]);
  const commandCenterSections = visibleControlPlane?.sections;
  const operationalLanes = commandCenterSections ? ([
    ["running", "Nu bezig"],
    ["recovering", "Automatisch herstel"],
    ["recentlyDelivered", "Recent opgeleverd"],
  ] as const).map(([key, label]) => ({ key, label, items: commandCenterSections[key] })).filter((lane) => lane.items.length) : [];
  const secondaryLanes = commandCenterSections ? ([
    ["stalled", "Geen recente voortgang"], ["atRisk", "Risico"], ["releaseReady", "Klaar voor release"], ["needsDeployment", "Wacht op deployment"],
  ] as const).map(([key, label]) => ({ key, label, items: commandCenterSections[key] })).filter((lane) => lane.items.length) : [];

  if (projectBrainClientMode !== "real") return <Navigate to="/projects" replace />;

  return <div className="min-w-0 space-y-6">
    <section className="flex flex-col gap-4 border-b pb-6 lg:flex-row lg:items-end lg:justify-between">
      <div className="max-w-3xl"><Badge className="gap-2"><Bot size={13} /> Home</Badge><h1 className="mt-3 text-3xl font-semibold tracking-tight">Wat gebeurt er in je projecten?</h1><p className="mt-2 text-sm leading-6 text-muted-foreground">Eerst wat jij moet beslissen, daarna wat ProjectBrain nu uitvoert en welk resultaat net bereikt is.</p></div>
      <div className="flex flex-wrap gap-2"><Button asChild><Link to="/start"><Sparkles size={15} />Nieuw project</Link></Button><Button aria-label="Home bijwerken" variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw size={15} className={loading ? "animate-spin" : ""} />Bijwerken</Button></div>
    </section>

    {loading && !controlPlane ? <Card className="border-dashed"><CardContent className="flex items-center gap-2 p-5 text-sm text-muted-foreground"><Loader2 size={16} className="animate-spin" />Projectstatus laden…</CardContent></Card> : null}
    {error ? <Card className="border-destructive/40"><CardContent className="p-5"><p className="font-semibold text-destructive">Home is tijdelijk niet volledig beschikbaar</p><p className="mt-1 text-sm text-muted-foreground">{error}</p><Button className="mt-3" size="sm" variant="outline" onClick={() => void load()}>Opnieuw proberen</Button></CardContent></Card> : null}
    {selectedView ? <Card className="border-primary/30 bg-primary/5"><CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Opgeslagen weergave</p><p className="mt-1 break-words font-semibold">{selectedView.name}</p></div><Button asChild size="sm" variant="outline"><Link to="/portfolio">Alle projecten tonen</Link></Button></CardContent></Card> : null}

    {controlPlane ? <>
      <Card className={attentionUnavailable ? "border-dashed" : attentionActions.length ? "border-amber-300" : "border-emerald-300"}>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between"><div className="flex gap-3"><span className={`mt-0.5 rounded-full p-2 ${attentionUnavailable ? "bg-muted text-muted-foreground" : attentionActions.length ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>{attentionUnavailable ? <AlertTriangle size={20} /> : attentionActions.length ? <AlertTriangle size={20} /> : <CheckCircle2 size={20} />}</span><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Jouw aandacht</p><h2 className="mt-1 text-lg font-semibold">{attentionUnavailable ? attentionFreshness === "last-known" ? "Aandacht niet actueel" : "Aandacht onbekend" : humanAttention.total ? `${humanAttention.total} aandachtspunt(en)` : "Niets wacht op jou"}</h2><p className="mt-1 max-w-2xl text-sm text-muted-foreground">{attentionUnavailable ? `${error ? "Verversing mislukt" : "Momentopname verouderd of tijdstip niet betrouwbaar"} · laatst bekend ${attentionTimestamp}. De actuele inbox kan niet worden bevestigd.` : humanAttention.total ? "Alleen beslissingen die ProjectBrain niet verantwoord zelf kan nemen." : "Retries, CI-wachttijd en automatisch herstel blijven buiten jouw inbox."}</p></div></div>{!attentionUnavailable && attentionActions[0] ? <Button asChild><Link to={attentionActions[0].route}>{attentionActions[0].actionLabel}<ArrowRight size={15} /></Link></Button> : null}</div>
          {!attentionUnavailable && attentionActions.length > 1 ? <div className="grid gap-2 md:grid-cols-2">{attentionActions.slice(1).map((priority) => <Link key={priority.id} to={priority.route} className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm transition hover:border-primary/40"><span className="min-w-0"><span className="block truncate font-medium">{priority.label}</span><span className="mt-1 block truncate text-xs text-muted-foreground">{priority.description}</span></span><Badge variant={priority.severity === "critical" ? "destructive" : "outline"}>{priority.count}</Badge></Link>)}</div> : null}
        </CardContent>
      </Card>

      <PortfolioExecutionPulse />

      {commandCenterSections ? <Card><CardHeader className="pb-3"><CardTitle className="flex items-center gap-2"><Bot size={18} />Nu in je portfolio</CardTitle><CardDescription>Actief werk, automatische recovery en betekenisvolle recente opleveringen. Menselijke aandacht staat bewust alleen hierboven.</CardDescription></CardHeader><CardContent className="grid gap-5 md:grid-cols-3">{operationalLanes.map((lane) => <details key={lane.key} className="min-w-0 rounded-lg border p-3"><summary className="flex cursor-pointer items-center justify-between gap-2 text-sm font-semibold"><span className="min-w-0 break-words">{lane.label}</span><Badge variant="secondary" className="shrink-0">{lane.items.length}</Badge></summary><div className="mt-3 space-y-1.5">{lane.items.map((item) => <Link key={item.id} to={item.route} className="block min-w-0 rounded-md border px-2.5 py-2 text-sm transition hover:border-primary/40 hover:bg-muted/30"><p className="break-words font-medium">{item.title}</p><p className="mt-0.5 break-words text-xs text-muted-foreground">{item.summary}</p></Link>)}</div></details>)}{!operationalLanes.length ? <p className="text-sm text-muted-foreground md:col-span-3">Geen actieve uitvoering, recovery of nieuw resultaat in deze weergave.</p> : null}</CardContent></Card> : null}

      <Card><CardHeader><CardTitle className="flex items-center gap-2"><FolderKanban size={18} />Vastgezette en recente projecten</CardTitle><CardDescription>Open een project voor volledige status; Home blijft compact en portfolio-breed.</CardDescription></CardHeader><CardContent className="grid gap-2 md:grid-cols-2">{recentProjects.map((project) => { const pinned = Boolean(visibleControlPlane?.pinnedProjectIds.includes(project.id)); return <div key={project.id} className="flex items-center gap-1 rounded-lg border p-1 transition hover:border-primary/40 hover:bg-muted/30"><Link to={projectEntryPath(project.id)} className="flex min-w-0 flex-1 items-center justify-between gap-3 p-2"><div className="min-w-0"><p className="truncate font-semibold">{project.name}</p><p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><Clock size={12} />{new Date(project.lastSync).toLocaleString("nl-BE")}</p></div><ArrowRight size={14} /></Link><Button size="icon" variant="ghost" aria-label={`${pinned ? "Maak los" : "Zet vast"} ${project.name}`} onClick={() => void toggleProjectPin(project.id)} disabled={pinUpdating === project.id}><Star size={15} className={pinned ? "fill-amber-400 text-amber-600" : ""} /></Button></div>; })}{selectedView && !recentProjects.length ? <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground md:col-span-2">Geen projecten passen in deze weergave.</p> : null}<div className="md:col-span-2"><Button asChild size="sm" variant="outline"><Link to="/projects">Alle projecten</Link></Button></div></CardContent></Card>

      {signalProjects.length ? <details className="min-w-0 rounded-xl border bg-card"><summary className="cursor-pointer break-words p-4 text-sm font-medium">Technische signalen ({signalProjects.length}) — automatisch opgevolgd tenzij ProjectBrain jouw beslissing vraagt</summary><div className="grid gap-2 border-t p-4 md:grid-cols-2">{signalProjects.map((project) => { const signal = project.topSignal; const age = getFindingEvidenceAge(signal?.sourceCompletedAt); return <Link key={project.id} to={`/projects/${project.id}/findings${signal ? `?finding=${encodeURIComponent(signal.id)}` : ""}`} className="min-w-0 rounded-lg border p-3 transition hover:border-primary/40"><div className="flex items-start justify-between gap-2"><p className="min-w-0 break-words font-semibold">{project.name}</p><Badge variant="outline" className="shrink-0">{project.activeFindingCount}</Badge></div><p className="mt-1 break-words text-sm text-muted-foreground">{signal?.message ?? "Technisch signaal beschikbaar."}</p>{age.isOld ? <p className="mt-1 text-xs text-amber-700">Ouder bronbewijs · actuele toestand verifiëren</p> : signal ? <p className="mt-1 text-xs text-muted-foreground">Laatst gezien {formatFindingTimestamp(signal.lastSeenAt)}</p> : null}</Link>; })}</div></details> : null}

      <details className="min-w-0 rounded-xl border bg-card"><summary className="cursor-pointer break-words p-4 text-sm font-medium">Meer portfolio-inzichten en opgeslagen weergaven</summary><div className="space-y-5 border-t p-4">{secondaryLanes.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{secondaryLanes.map((lane) => <details key={lane.key} className="min-w-0 rounded-lg border p-3"><summary className="flex cursor-pointer items-center justify-between gap-2 text-sm font-semibold"><span className="min-w-0 break-words">{lane.label}</span><Badge variant="secondary" className="shrink-0">{lane.items.length}</Badge></summary><div className="mt-3 space-y-1.5">{lane.items.map((item) => <Link key={item.id} to={item.route} className="block min-w-0 rounded-md border px-2.5 py-2 text-sm"><p className="break-words font-medium">{item.title}</p><p className="mt-0.5 break-words text-xs text-muted-foreground">{item.summary}</p></Link>)}</div></details>)}</div> : null}<PortfolioSavedViews selectedViewId={selectedView?.id} views={savedViews} loading={viewsLoading} saving={viewsSaving} error={viewsError} onSave={saveView} onUpdate={updateView} onRemove={removeView} /><PortfolioPulseSummary /></div></details>

      <Card className="border-dashed"><CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"><div><p className="flex items-center gap-2 font-semibold"><Settings2 size={17} />Platformbeheer</p><p className="mt-1 max-w-2xl text-sm text-muted-foreground">Repository-onboarding, runnerlabels, raw Actions-details en technische diagnose blijven bereikbaar zonder Home te domineren.</p></div><Button asChild variant="outline"><Link to="/platform">Technische beheerweergave <ArrowRight size={14} /></Link></Button></CardContent></Card>
    </> : null}
  </div>;
};

export default PortfolioHome;
