"use client";

import * as React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Activity, ArrowRight, Bot, CheckSquare, FileText, History, ListTodo, RefreshCw, Search, ShieldAlert, Sparkles } from "lucide-react";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, CommandShortcut } from "@/components/ui/command";
import { useProject } from "@/shared/contexts/ProjectContext";
import { getNavigationGroups, getProjectIdFromPath, type NavigationItem } from "@/shared/lib/navigation";
import { getCommandResultKey, rankCommandResults, rankNavigationItems } from "./commandMenuSearch";
import { getProjectOperatingStep } from "@/shared/lib/projectOperatingStep";

const NavigationCommandItem = ({ item, onSelect }: { item: NavigationItem; onSelect: (path: string) => void }) => {
  const Icon = item.icon;
  return <CommandItem value={`${item.workflow} ${item.label} ${item.description} ${item.searchTerms ?? ""}`} onSelect={() => onSelect(item.path)}><Icon className="mr-2 h-4 w-4" /><div className="min-w-0"><span className="block truncate">{item.label}</span><span className="block truncate text-xs text-muted-foreground">{item.description}</span></div></CommandItem>;
};

export function CommandMenu() {
  const [open, setOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const { projects, searchProjectResults, searchGlobalResults } = useProject();
  const navigationProjectId = getProjectIdFromPath(location.pathname);
  const isSearching = searchQuery.trim().length > 0;
  const navigationGroups = React.useMemo(() => getNavigationGroups(navigationProjectId), [navigationProjectId]);
  const routeProject = React.useMemo(() => projects.find((project) => project.id === navigationProjectId), [navigationProjectId, projects]);
  const projectNameById = React.useMemo(() => new Map(projects.map((project) => [project.id, project.name])), [projects]);
  const nextStep = React.useMemo(() => routeProject ? getProjectOperatingStep(routeProject) : undefined, [routeProject]);
  const projectResults = React.useMemo(() => open && isSearching && navigationProjectId ? searchProjectResults(navigationProjectId) : [], [isSearching, navigationProjectId, open, searchProjectResults]);
  const allGlobalResults = React.useMemo(() => open && isSearching ? searchGlobalResults() : [], [isSearching, open, searchGlobalResults]);
  const activeProjectResultKeys = React.useMemo(() => new Set(projectResults.map(getCommandResultKey)), [projectResults]);
  const rankedProjectResults = React.useMemo(() => rankCommandResults(projectResults, searchQuery, 16), [projectResults, searchQuery]);
  const globalResults = React.useMemo(() => rankCommandResults(allGlobalResults, searchQuery, 10, activeProjectResultKeys), [activeProjectResultKeys, allGlobalResults, searchQuery]);
  const navigationSearchItems = React.useMemo(() => {
    if (!isSearching) return [];
    const uniqueItems = navigationGroups
      .flatMap((group) => group.items)
      .filter((item, index, items) => items.findIndex((candidate) => candidate.path === item.path) === index);
    return rankNavigationItems(uniqueItems, searchQuery, 8);
  }, [isSearching, navigationGroups, searchQuery]);

  React.useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); event.stopPropagation(); setOpen((value) => !value); }
    };
    window.addEventListener("keydown", down, { capture: true });
    return () => window.removeEventListener("keydown", down, { capture: true });
  }, []);

  const runCommand = (command: () => void) => { setOpen(false); setSearchQuery(""); command(); };
  const navigateTo = (path: string) => runCommand(() => navigate(path));
  const handleOpenChange = (value: boolean) => { setOpen(value); if (!value) setSearchQuery(""); };
  const searchPlaceholder = navigationProjectId ? "Zoek op repo, review, contextpack, historiek, bron of skill…" : "Zoek project, pagina, instelling of route…";
  const navigationSearchGroup = navigationSearchItems.length ? <CommandGroup heading="Beste overeenkomsten">{navigationSearchItems.map((item) => <NavigationCommandItem key={item.path} item={item} onSelect={navigateTo} />)}</CommandGroup> : null;

  return <>
    <button onClick={() => { setSearchQuery(""); setOpen(true); }} aria-label="Open zoek- en opdrachtenmenu" className="relative inline-flex h-11 w-11 items-center justify-center rounded-md border bg-muted/50 p-0 text-sm font-normal text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:w-full md:max-w-md md:justify-start md:px-3"><Search className="h-4 w-4 shrink-0 md:mr-2" /><span className="hidden truncate md:inline">Zoek of voer een projectactie uit…</span><kbd className="pointer-events-none absolute right-1.5 top-2.5 hidden h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium lg:flex"><span className="text-xs">Ctrl</span>+K</kbd></button>
    <CommandDialog open={open} onOpenChange={handleOpenChange}>
      <CommandInput value={searchQuery} onValueChange={setSearchQuery} placeholder={searchPlaceholder} aria-label="Zoek pagina's, projectitems en opdrachten" />
      <CommandList>
        <CommandEmpty>Geen resultaten gevonden.</CommandEmpty>
        {!isSearching ? <>
          {nextStep ? <CommandGroup heading={`Volgende stap in ${routeProject?.name ?? "project"}`}><CommandItem value={`volgende stap ${nextStep.label} ${nextStep.description}`} onSelect={() => navigateTo(nextStep.route)}><ArrowRight className="mr-2 h-4 w-4 text-primary" /><div className="min-w-0"><span className="block truncate font-medium">{nextStep.label}</span><span className="block truncate text-xs text-muted-foreground">{nextStep.description}</span></div></CommandItem></CommandGroup> : null}
          {navigationProjectId ? <><CommandSeparator /><CommandGroup heading="Dit project"><CommandItem value="overview current state project" onSelect={() => navigateTo(`/projects/${navigationProjectId}`)}><Bot className="mr-2 h-4 w-4" />Projectoverzicht</CommandItem><CommandItem value="assignment opdracht geven work" onSelect={() => navigateTo(`/projects/${navigationProjectId}/workspace`)}><ListTodo className="mr-2 h-4 w-4" />Opdracht geven</CommandItem><CommandItem value="attention decision blocker human" onSelect={() => navigateTo(`/projects/${navigationProjectId}/attention`)}><CheckSquare className="mr-2 h-4 w-4" />Jouw aandacht</CommandItem><CommandItem value="activity running execution" onSelect={() => navigateTo(`/projects/${navigationProjectId}/activity`)}><Activity className="mr-2 h-4 w-4" />Actieve uitvoering & activiteit</CommandItem><CommandItem value="results delivered proof" onSelect={() => navigateTo(`/projects/${navigationProjectId}/results`)}><History className="mr-2 h-4 w-4" />Laatste resultaten</CommandItem><CommandItem value="auto pause resume recovery" onSelect={() => navigateTo(`/projects/${navigationProjectId}/auto`)}><RefreshCw className="mr-2 h-4 w-4" />Auto Mode</CommandItem><CommandItem value="diagnostics system health" onSelect={() => navigateTo(`/projects/${navigationProjectId}/runtime`)}><ShieldAlert className="mr-2 h-4 w-4" />Systeemstatus</CommandItem></CommandGroup></> : <CommandGroup heading="ProjectBrain"><CommandItem value="portfolio home" onSelect={() => navigateTo("/portfolio")}><Bot className="mr-2 h-4 w-4" />Home</CommandItem><CommandItem value="projects existing" onSelect={() => navigateTo("/projects")}><Search className="mr-2 h-4 w-4" />Projecten</CommandItem><CommandItem value="new project start" onSelect={() => navigateTo("/start")}><Sparkles className="mr-2 h-4 w-4" />Nieuw project</CommandItem><CommandItem value="system diagnostics" onSelect={() => navigateTo("/platform#portfolio-diagnostics")}><ShieldAlert className="mr-2 h-4 w-4" />Platformdiagnose</CommandItem></CommandGroup>}
          <CommandSeparator /><CommandGroup heading="Project wisselen"><CommandItem value="projects switch project list" onSelect={() => navigateTo("/projects")}><Search className="mr-2 h-4 w-4" /><span>Bestaande projecten openen</span><CommandShortcut>Projecten</CommandShortcut></CommandItem><CommandItem value="start new project" onSelect={() => navigateTo("/start")}><Sparkles className="mr-2 h-4 w-4" /><span>Nieuw project starten</span><CommandShortcut>Start</CommandShortcut></CommandItem></CommandGroup>
        </> : <>
          {navigationSearchGroup}
          {rankedProjectResults.length ? <><CommandSeparator /><CommandGroup heading="In dit project">{rankedProjectResults.map((result) => <CommandItem key={`${result.type}-${result.id}`} value={`${result.type} ${result.label} ${result.description}`} onSelect={() => navigateTo(result.route)}><FileText className="mr-2 h-4 w-4" /><div className="min-w-0"><span className="block truncate">{result.label}</span><span className="block truncate text-xs text-muted-foreground">{result.description}</span></div></CommandItem>)}</CommandGroup></> : null}
          {globalResults.length ? <><CommandSeparator /><CommandGroup heading={navigationProjectId ? "Andere projecten" : "Projectresultaten"}>{globalResults.map((result) => <CommandItem key={`global-${result.projectId}-${result.type}-${result.id}`} value={`${result.projectId} ${result.label} ${result.description}`} onSelect={() => navigateTo(result.route)}><Search className="mr-2 h-4 w-4" /><div className="min-w-0"><span className="block truncate">{result.label}</span><span className="block truncate text-xs text-muted-foreground">{projectNameById.get(result.projectId) ?? "Project"}</span></div></CommandItem>)}</CommandGroup></> : null}
        </>}
      </CommandList>
    </CommandDialog>
  </>;
}
