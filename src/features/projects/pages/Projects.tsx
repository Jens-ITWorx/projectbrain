"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Activity, ArrowRight, Bot, CheckCircle2, ChevronDown, CircleAlert, Database, RefreshCw, Search, ShieldCheck, Sparkles } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from "@/components/ui";
import { useProject } from "@/shared/contexts/ProjectContext";
import { realClient } from "@/shared/api/realClient";
import type { AutonomyProjectRuntime, PortfolioRuntime } from "@/shared/api/portfolioTypes";
import type { Project } from "@/shared/lib/model";
import { resolveProjectListOperatingState } from "@/shared/lib/projectAutonomyStatus";
import { getProjectOperatingStep } from "@/shared/lib/projectOperatingStep";
import { formatProjectUpdatedAt, getProjectDomainLabel, getProjectHealthPresentation } from "@/shared/lib/projectPresentation";
import { projectEntryPath } from "@/shared/lib/routeRegistry";
import { readProjectListView, updateProjectListView, projectMatchesQuery, type ProjectSortMode, type ProjectFilterMode } from "@/shared/lib/projectListView";

const PROJECT_PAGE_SIZE = 16;
const projectSortOptions: Array<{ id: ProjectSortMode; label: string }> = [
  { id: "recommended", label: "Aanbevolen" }, { id: "updated", label: "Recent" }, { id: "health", label: "Gezondheid" }, { id: "blockers", label: "Blokkades" }, { id: "name", label: "Naam" },
];
const projectFilterOptions: Array<{ id: ProjectFilterMode; label: string }> = [
  { id: "all", label: "Alle" }, { id: "attention", label: "Jouw aandacht" }, { id: "working", label: "ProjectBrain werkt" }, { id: "blocked", label: "Geblokkeerd" }, { id: "ready", label: "Gereed" },
];

const Projects = () => {
  const navigate = useNavigate();
  const { projects, setActiveProjectId, activeProjectId, projectDataMode, projectDataLoading, projectDataError, reloadProjectData } = useProject();
  const [searchParams, setSearchParams] = useSearchParams();
  const { sort: projectSortMode, filter: projectFilterMode, query: projectQuery } = readProjectListView(searchParams);
  const [visibleProjectCount, setVisibleProjectCount] = useState(PROJECT_PAGE_SIZE);
  const [runtime, setRuntime] = useState<PortfolioRuntime>();
  const [runtimeLoading, setRuntimeLoading] = useState(projectDataMode === "real");
  const [runtimeError, setRuntimeError] = useState<string>();

  const loadRuntime = useCallback(async (silent = false) => {
    if (projectDataMode !== "real") { setRuntime(undefined); setRuntimeError(undefined); setRuntimeLoading(false); return; }
    if (!silent) setRuntimeLoading(true);
    try { setRuntime((await realClient.portfolio.getRuntime()).data); setRuntimeError(undefined); }
    catch (error) { setRuntimeError(error instanceof Error ? error.message : "Live uitvoeringsstatus kon niet worden geladen."); }
    finally { if (!silent) setRuntimeLoading(false); }
  }, [projectDataMode]);
  useEffect(() => { void loadRuntime(); }, [loadRuntime]);
  useEffect(() => { if (projectDataMode !== "real") return; const interval = window.setInterval(() => { if (document.visibilityState === "visible") void loadRuntime(true); }, 30_000); return () => window.clearInterval(interval); }, [loadRuntime, projectDataMode]);

  const autoByProject = useMemo(() => {
    const map = new Map<string, AutonomyProjectRuntime>();
    for (const auto of runtime?.autonomy.projects ?? []) { map.set(auto.projectId, auto); map.set(auto.projectSlug, auto); }
    return map;
  }, [runtime]);

  const enrichedProjects = useMemo(() => projects.map((project) => {
    const baseStep = getProjectOperatingStep(project);
    const auto = autoByProject.get(project.id);
    const operatingState = resolveProjectListOperatingState(project.id, baseStep, auto);
    const healthPresentation = getProjectHealthPresentation(project);
    const isActive = activeProjectId === project.id;
    const relevanceScore = (isActive ? 1_000 : 0) + (project.status === "active" ? 150 : 0) + operatingState.scoreBoost;
    const blockerScore = Number(operatingState.humanAttention) * 1_000 + Number(operatingState.tone === "blocked") * 500 + Number(auto?.stalled) * 250;
    return { auto, healthPresentation, isActive, operatingState, project, relevanceScore, blockerScore };
  }), [activeProjectId, autoByProject, projects]);

  const portfolioStats = useMemo(() => ({ activeProjects: projects.filter((project) => project.status === "active").length, attentionProjects: enrichedProjects.filter((item) => item.operatingState.humanAttention).length, workingProjects: enrichedProjects.filter((item) => item.operatingState.working).length, stalledProjects: enrichedProjects.filter((item) => item.auto?.stalled).length }), [enrichedProjects, projects]);

  const sortedProjects = useMemo(() => {
    const selected = enrichedProjects.filter(({ project }) => projectMatchesQuery(project, projectQuery)).filter(({ operatingState }) => {
      if (projectFilterMode === "attention") return operatingState.humanAttention;
      if (projectFilterMode === "working") return operatingState.working;
      if (projectFilterMode === "blocked") return operatingState.tone === "blocked";
      if (projectFilterMode === "ready") return operatingState.tone === "ready" && !operatingState.working;
      return true;
    });
    return selected.sort((a, b) => {
      if (projectSortMode === "updated") return Date.parse(b.project.updatedAt) - Date.parse(a.project.updatedAt) || a.project.name.localeCompare(b.project.name);
      if (projectSortMode === "health") return a.project.health - b.project.health || b.relevanceScore - a.relevanceScore;
      if (projectSortMode === "blockers") return b.blockerScore - a.blockerScore || b.relevanceScore - a.relevanceScore;
      if (projectSortMode === "name") return a.project.name.localeCompare(b.project.name);
      return b.relevanceScore - a.relevanceScore || a.project.name.localeCompare(b.project.name);
    });
  }, [enrichedProjects, projectFilterMode, projectQuery, projectSortMode]);

  const isDefaultView = !projectQuery.trim() && projectFilterMode === "all";
  const currentProject = isDefaultView ? sortedProjects.find((item) => item.isActive) ?? sortedProjects[0] : undefined;
  const otherProjects = currentProject ? sortedProjects.filter((item) => item.project.id !== currentProject.project.id) : sortedProjects;
  const visibleOtherProjects = otherProjects.slice(0, visibleProjectCount);
  const remainingProjectCount = Math.max(0, otherProjects.length - visibleOtherProjects.length);

  const updateProjectQuery = (query: string) => { setSearchParams((previous) => updateProjectListView(previous, { q: query }), { replace: true }); setVisibleProjectCount(PROJECT_PAGE_SIZE); };
  const updateProjectSortMode = (mode: ProjectSortMode) => { setSearchParams((previous) => updateProjectListView(previous, { sort: mode }), { replace: true }); setVisibleProjectCount(PROJECT_PAGE_SIZE); };
  const updateProjectFilterMode = (mode: ProjectFilterMode) => { setSearchParams((previous) => updateProjectListView(previous, { filter: mode }), { replace: true }); setVisibleProjectCount(PROJECT_PAGE_SIZE); };
  const clearSelection = () => {
    setSearchParams((previous) => updateProjectListView(previous, { q: "", filter: "all" }), { replace: true });
    setVisibleProjectCount(PROJECT_PAGE_SIZE);
  };
  const openProject = (project: Project) => { setActiveProjectId(project.id); navigate(projectEntryPath(project.id)); };
  const refreshAll = () => { void reloadProjectData(); void loadRuntime(); };
  const refreshing = projectDataLoading || runtimeLoading;

  return <div className="space-y-6">
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-6 lg:flex-row lg:items-center lg:justify-between" aria-labelledby="portfolio-title"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className="gap-2"><ShieldCheck size={14} />Projecten</Badge><Badge variant={projectDataMode === "real" ? "default" : "secondary"}><Database size={13} />{projectDataMode === "real" ? "Live" : "Lokale projectdata"}</Badge><Badge variant="secondary">{portfolioStats.activeProjects} actief</Badge></div><h1 id="portfolio-title" className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">Projectcatalogus</h1><p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">Zoek en open projecten. Home doet portfolio-triage; hier blijft per project alleen de dominante operating state plus één uitzondering zichtbaar.</p>{projectDataError ? <p className="mt-3 text-sm text-destructive">{projectDataError}</p> : null}{runtimeError ? <p className="mt-2 text-xs text-amber-700">Live Auto-status is tijdelijk niet volledig beschikbaar. {runtimeError}</p> : null}</div><div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row"><Button className="w-full sm:w-auto" variant="outline" onClick={refreshAll} disabled={refreshing}><RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />{refreshing ? "Bijwerken…" : "Bijwerken"}</Button><Button className="w-full sm:w-auto" onClick={() => navigate("/start")}><Sparkles size={16} />Nieuw project</Button></div></section>

    {currentProject ? <section className={`grid gap-4 rounded-xl border p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center ${currentProject.operatingState.humanAttention ? "border-amber-300 bg-amber-50/20" : currentProject.auto?.stalled ? "border-amber-300 bg-amber-50/10" : "border-primary/25 bg-primary/[0.035]"}`}><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><Badge>{activeProjectId === currentProject.project.id ? "Ga verder waar je stopte" : "Aanbevolen"}</Badge>{currentProject.operatingState.humanAttention ? <Badge variant="destructive">Jouw aandacht</Badge> : currentProject.auto?.stalled ? <Badge variant="outline">Auto stilgevallen</Badge> : null}</div><h2 className="mt-3 text-xl font-semibold">{currentProject.project.name}</h2><p className="mt-2 font-medium">{currentProject.operatingState.label}</p><p className="mt-1 text-sm text-muted-foreground">{currentProject.operatingState.description}</p></div><Button size="lg" onClick={() => openProject(currentProject.project)}>Open project <ArrowRight size={16} /></Button></section> : null}

    <details className="group rounded-xl border bg-card" open={Boolean(projectQuery.trim() || projectFilterMode !== "all" || projectSortMode !== "recommended") || undefined}><summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3"><span className="flex items-center gap-2 text-sm font-semibold"><Search size={16} />Zoeken en filteren</span><ChevronDown size={15} className="transition-transform group-open:rotate-180" /></summary><section className="space-y-3 border-t p-3 sm:p-4"><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input value={projectQuery} onChange={(event) => updateProjectQuery(event.target.value)} placeholder="Zoek op naam, beschrijving of domein…" className="pl-9" aria-label="Projecten zoeken" /></div><div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between"><div className="flex flex-wrap gap-2" role="group" aria-label="Projecten filteren"><span className="self-center text-xs font-semibold uppercase text-muted-foreground">Filter</span>{projectFilterOptions.map((option) => <Button key={option.id} type="button" size="sm" variant={projectFilterMode === option.id ? "default" : "outline"} onClick={() => updateProjectFilterMode(option.id)} aria-pressed={projectFilterMode === option.id}>{option.label}</Button>)}</div><div className="flex flex-wrap gap-2" role="group" aria-label="Projecten sorteren"><span className="self-center text-xs font-semibold uppercase text-muted-foreground">Sorteren</span>{projectSortOptions.map((option) => <Button key={option.id} type="button" size="sm" variant={projectSortMode === option.id ? "default" : "outline"} onClick={() => updateProjectSortMode(option.id)} aria-pressed={projectSortMode === option.id}>{option.label}</Button>)}</div></div></section></details>

    {visibleOtherProjects.length ? <section className="space-y-3" aria-labelledby="other-projects-title"><div><h2 id="other-projects-title" className="text-xl font-semibold">{currentProject ? "Andere projecten" : "Projecten"}</h2><p className="mt-1 text-sm text-muted-foreground">Compact overzicht; technische details verschijnen pas na openen.</p></div><div className="divide-y rounded-xl border bg-card">{visibleOtherProjects.map(({ auto, healthPresentation, operatingState, project }) => {
      const exception = operatingState.humanAttention ? { label: "Jouw aandacht", tone: "destructive" as const, detail: operatingState.rationale } : auto?.stalled ? { label: "Auto stilgevallen", tone: "outline" as const, detail: "Werk staat klaar, maar verwachte executorprogressie ontbreekt." } : (project.resourceCounts?.criticalFindings ?? 0) > 0 ? { label: `${project.resourceCounts?.criticalFindings} kritiek`, tone: "outline" as const, detail: "Technisch signaal; alleen handelen wanneer ProjectBrain dit als menselijke beslissing classificeert." } : undefined;
      return <button key={project.id} type="button" onClick={() => openProject(project)} className="grid w-full gap-3 p-4 text-left transition hover:bg-muted/30 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] md:items-center"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="truncate font-semibold">{project.name}</p><Badge variant="outline">{getProjectDomainLabel(project.domain)}</Badge></div><p className="mt-1 truncate text-xs text-muted-foreground">Bijgewerkt {formatProjectUpdatedAt(project.lastSync)}</p></div><div className="min-w-0"><p className="truncate text-sm font-medium">{operatingState.label}</p><p className="mt-1 truncate text-xs text-muted-foreground">{operatingState.description}</p></div><div className="flex items-center justify-between gap-2 md:justify-end">{exception ? <Badge variant={exception.tone} title={exception.detail}>{exception.label}</Badge> : <Badge variant="secondary" title={healthPresentation.detail}>{healthPresentation.label}</Badge>}<ArrowRight size={14} /></div></button>;
    })}</div>{remainingProjectCount > 0 ? <div className="text-center"><Button variant="outline" onClick={() => setVisibleProjectCount((count) => count + PROJECT_PAGE_SIZE)}>Volgende {Math.min(PROJECT_PAGE_SIZE, remainingProjectCount)} tonen <ChevronDown size={15} /></Button></div> : null}</section> : sortedProjects.length === 0 ? <Card className="border-dashed"><CardHeader><CardTitle>{projects.length ? "Geen projecten in deze selectie" : "Nog geen projecten"}</CardTitle><CardDescription>{projects.length ? "Wis de zoekopdracht of kies een andere filter." : "Start een nieuw project om de catalogus te vullen."}</CardDescription></CardHeader><CardContent>{projects.length ? <Button variant="outline" onClick={clearSelection}>Selectie wissen</Button> : <Button onClick={() => navigate("/start")}><Sparkles size={16} />Eerste project starten</Button>}</CardContent></Card> : null}

    {projects.length ? <section className="grid gap-3 sm:grid-cols-4" aria-label="Portfoliosamenvatting"><Card><CardContent className="p-3"><p className="flex items-center gap-2 text-xs text-muted-foreground"><CircleAlert size={14} />Menselijke aandacht</p><p className="mt-1 text-xl font-semibold">{portfolioStats.attentionProjects}</p></CardContent></Card><Card><CardContent className="p-3"><p className="flex items-center gap-2 text-xs text-muted-foreground"><Activity size={14} />In uitvoering</p><p className="mt-1 text-xl font-semibold">{portfolioStats.workingProjects}</p></CardContent></Card><Card><CardContent className="p-3"><p className="flex items-center gap-2 text-xs text-muted-foreground"><Bot size={14} />Auto stilstand</p><p className="mt-1 text-xl font-semibold">{portfolioStats.stalledProjects}</p></CardContent></Card><Card><CardContent className="p-3"><p className="flex items-center gap-2 text-xs text-muted-foreground"><CheckCircle2 size={14} />In beheer</p><p className="mt-1 text-xl font-semibold">{projects.length}</p></CardContent></Card></section> : null}
  </div>;
};

export default Projects;
