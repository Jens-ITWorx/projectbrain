"use client";

import { buildNetworkLines } from "@/shared/lib/networkMap";
import { usePortfolioControlPlaneData } from "@/shared/hooks/usePortfolioSnapshot";
import { getUserFacingError } from "@/shared/lib/userFacingError";
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, ChevronDown, RefreshCw, Search, Sparkles } from "lucide-react";
import { Button, InfoHint, Input, PageHeader } from "@/components/ui";
import { AnimatedNumber } from "@/shared/components/AnimatedNumber";
import { ProjectTile } from "@/shared/components/ProjectSign";
import { projectSign } from "@/shared/lib/projectIdentity";
import { useExperience, useReportSystemTone } from "@/shared/contexts/ExperienceContext";
import { classifyProjectLens, countByLens, matchesLens, portfolioLensDescriptions, portfolioLensLabels, portfolioLensOrder, type PortfolioLensState } from "@/shared/lib/portfolioLens";
import { useProject } from "@/shared/contexts/ProjectContext";
import { realClient } from "@/shared/api/realClient";
import type { AutonomyProjectRuntime, PortfolioRuntime } from "@/shared/api/portfolioTypes";
import type { Project } from "@/shared/lib/model";
import { resolveProjectListOperatingState } from "@/shared/lib/projectAutonomyStatus";
import { getProjectOperatingStepFromSources as getProjectOperatingStep } from "@/shared/lib/projectOperatingStepSource";
import { formatProjectUpdatedAt, getProjectDomainLabel, getProjectHealthPresentation } from "@/shared/lib/projectPresentation";
import { projectEntryPath } from "@/shared/lib/routeRegistry";
import { readProjectListView, updateProjectListView, projectMatchesQuery, type ProjectSortMode, type ProjectFilterMode } from "@/shared/lib/projectListView";

const PROJECT_PAGE_SIZE = 16;
const projectSortOptions: Array<{ id: ProjectSortMode; label: string }> = [
  { id: "recommended", label: "Aanbevolen" }, { id: "updated", label: "Recent" }, { id: "health", label: "Gezondheid" }, { id: "blockers", label: "Blokkades" }, { id: "name", label: "Naam" },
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
  const [selectedProjectId, setSelectedProjectId] = useState<string>();
  const { inspector, openInspector } = useExperience();

  const loadRuntime = useCallback(async (silent = false) => {
    if (projectDataMode !== "real") { setRuntime(undefined); setRuntimeError(undefined); setRuntimeLoading(false); return; }
    if (!silent) setRuntimeLoading(true);
    try { setRuntime((await realClient.portfolio.getRuntime()).data); setRuntimeError(undefined); }
    catch (error) { setRuntimeError(getUserFacingError(error, "Live uitvoeringsstatus kon niet worden geladen.")); }
    finally { if (!silent) setRuntimeLoading(false); }
  }, [projectDataMode]);
  useEffect(() => { void loadRuntime(); }, [loadRuntime]);
  useEffect(() => { if (projectDataMode !== "real") return; const interval = window.setInterval(() => { if (document.visibilityState === "visible") void loadRuntime(true); }, 30_000); return () => window.clearInterval(interval); }, [loadRuntime, projectDataMode]);

  const { data: controlPlane } = usePortfolioControlPlaneData();
  const autoByProject = useMemo(() => {
    const map = new Map<string, AutonomyProjectRuntime>();
    for (const auto of runtime?.autonomy.projects ?? []) { map.set(auto.projectId, auto); map.set(auto.projectSlug, auto); }
    return map;
  }, [runtime]);

  const lineByProject = useMemo(() => new Map((controlPlane ? buildNetworkLines(controlPlane) : []).map((line) => [line.projectId, line])), [controlPlane]);

  const enrichedProjects = useMemo(() => projects.map((project) => {
    const baseStep = getProjectOperatingStep(project);
    const auto = autoByProject.get(project.id);
    const operatingState = resolveProjectListOperatingState(project.id, baseStep, auto, lineByProject.get(project.id));
    const healthPresentation = getProjectHealthPresentation(project);
    const isActive = activeProjectId === project.id;
    const relevanceScore = (isActive ? 1_000 : 0) + (project.status === "active" ? 150 : 0) + operatingState.scoreBoost;
    const blockerScore = Number(operatingState.humanAttention) * 1_000 + Number(operatingState.tone === "blocked") * 500 + Number(auto?.stalled) * 250;
    return { auto, healthPresentation, isActive, operatingState, project, relevanceScore, blockerScore };
  }), [activeProjectId, autoByProject, lineByProject, projects]);

  const searchedProjects = useMemo(() => enrichedProjects.filter(({ project }) => projectMatchesQuery(project, projectQuery)), [enrichedProjects, projectQuery]);

  const sortedProjects = useMemo(() => {
    const selected = searchedProjects.filter((item) => matchesLens(item, projectFilterMode));
    return selected.sort((a, b) => {
      if (projectSortMode === "updated") return Date.parse(b.project.updatedAt) - Date.parse(a.project.updatedAt) || a.project.name.localeCompare(b.project.name);
      if (projectSortMode === "health") return a.project.health - b.project.health || b.relevanceScore - a.relevanceScore;
      if (projectSortMode === "blockers") return b.blockerScore - a.blockerScore || b.relevanceScore - a.relevanceScore;
      if (projectSortMode === "name") return a.project.name.localeCompare(b.project.name);
      return b.relevanceScore - a.relevanceScore || a.project.name.localeCompare(b.project.name);
    });
  }, [projectFilterMode, projectSortMode, searchedProjects]);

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

  const lensCounts = useMemo(() => countByLens(searchedProjects), [searchedProjects]);
  const totalCounts = useMemo(() => countByLens(enrichedProjects), [enrichedProjects]);
  // With a load error and nothing loaded, zero counts would be false: the real number is unknown.
  const dataUnknown = Boolean(projectDataError) && !projects.length;
  const firstLoad = projectDataLoading && !projects.length;
  // The header shows the shared portfolio status; this page only overrides it when its own data failed.
  useReportSystemTone(dataUnknown ? "fault" : projectDataError ? "unknown" : undefined);
  /** The last real change: to the project itself or to its current work, never the repository sync time. */
  const lastActivity = (project: Project) => {
    const times = [Date.parse(project.updatedAt), Date.parse(lineByProject.get(project.id)?.updatedAt ?? "")].filter(Number.isFinite);
    return times.length ? new Date(Math.max(...times)).toISOString() : project.lastSync;
  };

  const showProjectInspector = (entry: (typeof enrichedProjects)[number]) => {
    const { auto, healthPresentation, operatingState, project } = entry;
    const lens = classifyProjectLens(entry);
    setSelectedProjectId(project.id);
    openInspector({
      id: `project-${project.id}`,
      kicker: `${getProjectDomainLabel(project.domain)} · ${portfolioLensLabels[lens]}`,
      title: project.name,
      body: <div className="space-y-5">
        <div>
          <p className="pb-label">Nu</p>
          <p className="mt-1.5 font-medium">{operatingState.label}</p>
          <p className="mt-1 leading-6 text-muted-foreground">{operatingState.description}</p>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-y py-4 text-sm">
          <div><dt className="pb-label">Gezondheid</dt><dd className="mt-1">{healthPresentation.label}</dd></div>
          <div><dt className="pb-label">Laatst gewijzigd</dt><dd className="pb-num mt-1">{formatProjectUpdatedAt(lastActivity(project))}</dd></div>
          <div><dt className="pb-label">Bevindingen</dt><dd className="pb-num mt-1">{project.resourceCounts?.activeFindings ?? 0}{project.resourceCounts?.criticalFindings ? <span className="text-destructive"> · {project.resourceCounts.criticalFindings} kritiek</span> : null}</dd></div>
          <div><dt className="pb-label">Auto</dt><dd className="mt-1">{auto ? (auto.stalled ? "Stilgevallen" : auto.lifecycle === "running" ? "Voert uit" : "Actief") : projectDataMode === "real" ? "Niet actief" : "Lokale data"}</dd></div>
        </dl>
        <div>
          <p className="pb-label">Waarom deze status</p>
          <p className="mt-1.5 leading-6 text-muted-foreground">{operatingState.rationale}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => openProject(project)}>Project openen <ArrowRight size={14} /></Button>
          {operatingState.route && operatingState.route !== projectEntryPath(project.id) ? <Button variant="outline" onClick={() => { setActiveProjectId(project.id); navigate(operatingState.route); }}>{operatingState.label}</Button> : null}
        </div>
      </div>,
    });
  };

  const lensToneClass: Record<PortfolioLensState, string> = { attention: "text-warning", blocked: "text-destructive", working: "text-info", waiting: "text-foreground/70", ready: "text-muted-foreground" };
  const lensBarClass: Record<PortfolioLensState, string> = { attention: "bg-warning", blocked: "bg-destructive", working: "bg-info", waiting: "bg-foreground/50", ready: "bg-muted-foreground/40" };

  return <div className="space-y-10">
    <PageHeader
      kicker={firstLoad ? <span>Projecten laden…</span> : <span className="inline-flex items-center gap-2">{dataUnknown ? <span className="text-destructive">Niet bereikbaar</span> : <span className={projectDataMode === "real" && !projectDataError ? "text-info" : ""}>{projectDataMode === "real" ? projectDataError ? "Deels geladen," : "Live," : "Lokale projectdata,"}</span>}<span className="pb-num">{dataUnknown ? "aantal onbekend" : `${totalCounts.all} projecten`}</span></span>}
      title="Projecten"
      subtitle="Zoek en open projecten. Per project zie je alleen wie nu aan zet is."
      actions={<><Button variant="outline" onClick={refreshAll} disabled={refreshing}><RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />{refreshing ? "Bijwerken…" : "Bijwerken"}</Button><Button onClick={() => navigate("/start")}><Sparkles size={14} />Nieuw project</Button></>}
    />

    {projectDataError && !dataUnknown ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm"><span><span className="font-medium text-destructive">Projectdata niet volledig geladen.</span> <span className="text-muted-foreground">{projectDataError}</span></span><Button size="sm" variant="outline" onClick={refreshAll}>Opnieuw proberen</Button></div> : null}
    {runtimeError && !projectDataError ? <p className="text-sm text-muted-foreground">Live Auto-status is tijdelijk niet volledig beschikbaar; de laatst bekende projectstatus blijft zichtbaar. {runtimeError}</p> : null}

    {currentProject ? <section className="pb-section" aria-labelledby="current-project-title">
      <div className="pb-section-head"><h2 id="current-project-title" className="pb-section-title">{activeProjectId === currentProject.project.id ? "Ga verder waar je stopte" : "Aanbevolen"}</h2></div>
      <div className="pb-ticket grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center" style={{ "--pb-livery": projectSign(currentProject.project.id).color } as CSSProperties}>
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-3">
            <ProjectTile projectId={currentProject.project.id} size={32} />
            <h3 className="truncate text-xl font-semibold leading-tight tracking-[-0.022em]">{currentProject.project.name}</h3>
            <span className="sr-only">{portfolioLensLabels[classifyProjectLens(currentProject)]}</span>
          </div>
          <p className="mt-1 flex items-center gap-1 pl-11 text-sm text-muted-foreground">{currentProject.operatingState.label}<InfoHint label={`Waarom: ${currentProject.operatingState.label}`}>{currentProject.operatingState.description}</InfoHint></p>
        </div>
        <div className="flex gap-2"><Button variant="outline" onClick={() => showProjectInspector(currentProject)}>Details</Button><Button onClick={() => openProject(currentProject.project)}>Project openen <ArrowRight size={14} /></Button></div>
      </div>
    </section> : null}

    <section className="pb-section" aria-labelledby="projects-title">
      <div className="pb-section-head flex-wrap">
        <h2 id="projects-title" className="pb-section-title">{currentProject ? "Andere projecten" : "Alle projecten"}</h2>
        <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative w-full sm:w-64"><Search className="absolute left-3.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input value={projectQuery} onChange={(event) => updateProjectQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape" && projectQuery) { event.preventDefault(); updateProjectQuery(""); } }} placeholder="Zoek naam of domein" className="h-9 rounded-lg pl-10 text-sm max-lg:h-11" aria-label="Projecten zoeken" /></div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground"><select value={projectSortMode} onChange={(event) => updateProjectSortMode(event.target.value as ProjectSortMode)} className="h-9 rounded-lg border border-input bg-card px-3 text-sm text-foreground max-lg:h-11" aria-label="Projecten sorteren">{projectSortOptions.map((option) => <option key={option.id} value={option.id} className="bg-popover">{option.label}</option>)}</select></label>
        </div>
      </div>

      <div className="space-y-2">
        <div className="pb-lens max-w-full overflow-x-auto" role="group" aria-label="Focus-lens: filter projecten op wie aan zet is">
          {(["all", ...portfolioLensOrder] as ProjectFilterMode[]).map((lens) => <button key={lens} type="button" aria-pressed={projectFilterMode === lens} onClick={() => updateProjectFilterMode(lens)} title={lens === "all" ? "Alle projecten" : portfolioLensDescriptions[lens as PortfolioLensState]}>
            {lens !== "all" ? <span className={`h-1.5 w-1.5 rounded-full ${lensBarClass[lens as PortfolioLensState]}`} aria-hidden="true" /> : null}
            {portfolioLensLabels[lens]}{dataUnknown || firstLoad ? <span className="pb-lens-count pb-num">–</span> : <AnimatedNumber value={lensCounts[lens]} className="pb-lens-count" />}
          </button>)}
        </div>
      </div>

      {visibleOtherProjects.length ? <div className="mt-5" role="table" aria-label="Projecten">
        <div role="row" className="hidden grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(0,0.7fr)_120px_32px] gap-4 border-b px-3 pb-2 md:grid">
          <span role="columnheader" className="pb-label">Project</span><span role="columnheader" className="pb-label">Aan zet</span><span role="columnheader" className="pb-label">Signaal</span><span role="columnheader" className="pb-label text-right">Laatst gewijzigd</span><span role="columnheader" className="sr-only">Openen</span>
        </div>
        <div role="rowgroup" className="divide-y divide-border/70">
          {visibleOtherProjects.map((entry) => {
            const { auto, healthPresentation, operatingState, project } = entry;
            const lens = classifyProjectLens(entry);
            const exception = auto?.stalled ? { label: "Auto stilgevallen", className: "text-destructive", detail: "Werk staat klaar, maar verwachte uitvoering ontbreekt." } : (project.resourceCounts?.criticalFindings ?? 0) > 0 ? { label: `${project.resourceCounts?.criticalFindings} kritiek`, className: "text-destructive", detail: "Technisch signaal; ProjectBrain volgt dit op tenzij jouw beslissing nodig is." } : project.healthStatus === "blocked" || project.healthStatus === "risk" ? { label: healthPresentation.label, className: "text-muted-foreground", detail: healthPresentation.detail } : { label: "", className: "", detail: healthPresentation.detail };
            return <div key={project.id} role="row" data-selected={selectedProjectId === project.id && Boolean(inspector) ? "true" : undefined} className="pb-row grid cursor-pointer grid-cols-[minmax(0,1fr)_32px] items-center gap-x-4 gap-y-1 px-3 py-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(0,0.7fr)_120px_32px]" onClick={() => showProjectInspector(entry)}>
              <span role="cell" className="flex min-w-0 items-center gap-3"><ProjectTile projectId={project.id} size={30} /><button type="button" className="block min-w-0 truncate text-left text-sm font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={(event) => { event.stopPropagation(); showProjectInspector(entry); }} aria-label={`Details van ${project.name}`} title="Details bekijken; open het project met de pijl">{project.name}</button><span className="pb-quiet pb-label hidden shrink-0 lg:inline">{getProjectDomainLabel(project.domain)}</span></span>
              <span role="cell" className="col-start-1 row-start-2 flex min-w-0 items-center gap-2 md:col-start-auto md:row-start-auto"><span className={`pb-live-dot ${lensToneClass[lens]}`} data-live={lens === "working"} aria-hidden="true" /><span className="min-w-0"><span className="block truncate text-sm" title={operatingState.description}>{operatingState.label}</span></span></span>
              <span role="cell" className={`hidden truncate text-sm md:block ${exception.className}`} title={exception.detail}>{exception.label}</span>
              <span role="cell" className="pb-num hidden text-right text-sm text-muted-foreground md:block" title="Laatste wijziging aan het project of zijn huidige opdracht">{formatProjectUpdatedAt(lastActivity(project))}</span>
              <span role="cell" className="row-span-2 flex justify-end md:row-span-1"><Link to={projectEntryPath(project.id)} onClick={(event) => { event.stopPropagation(); setActiveProjectId(project.id); }} className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-lg:h-11 max-lg:w-11" aria-label={`${project.name} openen`}><ArrowRight size={14} /></Link></span>
            </div>;
          })}
        </div>
        {remainingProjectCount > 0 ? <div className="mt-4 text-center"><Button variant="outline" onClick={() => setVisibleProjectCount((count) => count + PROJECT_PAGE_SIZE)}>Volgende {Math.min(PROJECT_PAGE_SIZE, remainingProjectCount)} tonen <ChevronDown size={14} /></Button></div> : null}
      </div> : projectDataLoading && !projects.length ? <div className="mt-5 space-y-px" aria-label="Projecten laden">{[0, 1, 2].map((row) => <div key={row} className="h-14 animate-pulse rounded-sm bg-muted/40" />)}</div> : <div role={dataUnknown ? "alert" : undefined} className={`mt-5 flex flex-col gap-3 rounded-xl bg-card px-5 py-8 sm:flex-row sm:items-center sm:justify-between ${dataUnknown ? "!bg-destructive/10" : ""}`}>
        <div><p className={`font-medium ${dataUnknown ? "text-destructive" : ""}`}>{dataUnknown ? "Projecten niet geladen" : !projects.length ? "Nog geen projecten" : sortedProjects.length ? "Geen andere projecten in deze lens" : "Geen projecten in deze selectie"}</p><p className="mt-1 text-sm text-muted-foreground">{dataUnknown ? `De catalogus is leeg omdat ProjectBrain niet bereikbaar is, niet omdat er geen projecten zijn. Melding: ${projectDataError}` : !projects.length ? "Start een nieuw project om de catalogus te vullen." : projectFilterMode !== "all" ? `De lens “${portfolioLensLabels[projectFilterMode]}” bevat ${lensCounts[projectFilterMode]} project${lensCounts[projectFilterMode] === 1 ? "" : "en"}${currentProject && sortedProjects.length ? ", hierboven getoond" : ""}.` : "Wis de zoekopdracht om alle projecten te zien."}</p></div>
        {dataUnknown ? <Button variant="outline" onClick={refreshAll}><RefreshCw size={14} />Opnieuw proberen</Button> : projects.length ? <Button variant="outline" onClick={clearSelection}>Selectie wissen</Button> : <Button onClick={() => navigate("/start")}><Sparkles size={14} />Eerste project starten</Button>}
      </div>}
    </section>
  </div>;
};

export default Projects;
