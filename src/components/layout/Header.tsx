"use client";

import React from "react";
import { AlertCircle, AlertTriangle, Bell, Check, CheckCircle2, ChevronDown, Database, Info, Plus, SlidersHorizontal, Star, User } from "lucide-react";
import { useExperience, type SystemTone } from "@/shared/contexts/ExperienceContext";
import { cn } from "@/lib/utils";
import { BrandMark, ProjectTile } from "@/shared/components/ProjectSign";
import { Button } from "@/components/ui/button";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useOptionalProject } from "@/shared/contexts/ProjectContext";
import { CommandMenu } from "./CommandMenu";
import { Badge } from "@/components/ui/badge";
import { DesktopNavigation } from "./Navigation";
import { useIsMobile } from "@/hooks/use-mobile";
import { getProjectIdFromPath } from "@/shared/lib/navigation";
import { useBackendSystemReadinessData, usePortfolioControlPlaneData } from "@/shared/hooks/useProjectData";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/shared/contexts/AuthContext";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { projectEntryPath } from "@/shared/lib/routeRegistry";
import { formatMoment } from "@/shared/lib/formatMoment";

const readinessTone = {
  ready: "text-info",
  degraded: "text-warning",
  blocked: "text-destructive",
  unknown: "text-muted-foreground",
} as const;

const toneLabel: Record<SystemTone, string> = {
  running: "ProjectBrain werkt",
  waiting: "Wacht of herstelt",
  attention: "Jouw aandacht nodig",
  fault: "Fout of blokkade",
  idle: "Rust",
  unknown: "",
};
const readinessLabel = {
  ready: "Systeem gereed",
  degraded: "Controle nodig",
  blocked: "Geblokkeerd",
  unknown: "Controleren",
} as const;

const READ_NOTIFICATIONS_KEY = "projectbrain:notifications:read:v1";

const Header = () => {
  const { user, logout } = useAuth();
  const { motion, setMotion, presentation, setPresentation, tone, toneAction } = useExperience();
  const projectContext = useOptionalProject();
  const projects = React.useMemo(() => projectContext?.projects ?? [], [projectContext?.projects]);
  const headerNotifications = projectContext?.headerNotifications ?? [];
  const navigate = useNavigate();
  const location = useLocation();
  const [projectPickerOpen, setProjectPickerOpen] = React.useState(false);
  const [favoriteProjectIds, setFavoriteProjectIds] = React.useState<string[]>(() => {
    try {
      const stored = JSON.parse(window.localStorage.getItem("projectbrain.favoriteProjects.v1") ?? "[]") as unknown;
      return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string") : [];
    } catch {
      return [];
    }
  });
  const [readNotificationIds, setReadNotificationIds] = React.useState<string[]>(() => {
    try {
      const stored = JSON.parse(window.localStorage.getItem(READ_NOTIFICATIONS_KEY) ?? "[]") as unknown;
      return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string") : [];
    } catch {
      return [];
    }
  });
  const routeProjectId = getProjectIdFromPath(location.pathname);
  const routeProject = routeProjectId ? projects.find((project) => project.id === routeProjectId) : undefined;
  const activeProject = routeProjectId ? routeProject : projectContext?.activeProject;
  const isMobile = useIsMobile();
  const favoriteProjectIdSet = React.useMemo(() => new Set(favoriteProjectIds), [favoriteProjectIds]);
  const orderedProjects = React.useMemo(() => [...projects].sort((left, right) => {
    if (left.id === activeProject?.id) return -1;
    if (right.id === activeProject?.id) return 1;
    return Date.parse(right.updatedAt) - Date.parse(left.updatedAt) || left.name.localeCompare(right.name);
  }), [activeProject?.id, projects]);
  const favoriteProjects = orderedProjects.filter((project) => favoriteProjectIdSet.has(project.id));
  const recentProjects = orderedProjects.filter((project) => !favoriteProjectIdSet.has(project.id)).slice(0, 5);
  const remainingProjects = orderedProjects.filter((project) => !favoriteProjectIdSet.has(project.id) && !recentProjects.some((recent) => recent.id === project.id));
  const systemReadiness = useBackendSystemReadinessData();
  const portfolioResource = usePortfolioControlPlaneData();
  const portfolioData = portfolioResource.data;
  const reloadPortfolio = portfolioResource.reload;
  const readiness = systemReadiness.data;
  const isRuntimeUnavailable = !readiness && !systemReadiness.isLoading;
  const readinessStatus = readiness?.status ?? "unknown";
  const runtimeStatusLabel = isRuntimeUnavailable ? "Lokale modus" : readinessLabel[readinessStatus];
  const failingChecks = readiness?.checks.filter((check) => check.status === "fail") ?? [];
  const warningChecks = readiness?.checks.filter((check) => check.status === "warn") ?? [];
  React.useEffect(() => {
    const refreshVisibleState = () => {
      if (document.visibilityState === "visible") reloadPortfolio();
    };
    const timer = window.setInterval(refreshVisibleState, 60_000);
    document.addEventListener("visibilitychange", refreshVisibleState);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshVisibleState);
    };
  }, [reloadPortfolio]);
  const notifications = portfolioData?.notifications.map((notification) => ({
    ...notification,
    // Portfolio priorities describe the current state, not an event: they carry no moment of their own.
    time: notification.id.startsWith("priority:") ? undefined : formatMoment(notification.occurredAt),
  })) ?? headerNotifications.map((notification) => ({
    id: notification.id,
    severity: notification.icon === "alert" ? "warning" as const : notification.icon === "check" ? "info" as const : "info" as const,
    title: notification.title,
    description: notification.description,
    route: activeProject ? `/projects/${activeProject.id}/history` : "/projects",
    time: notification.time,
  }));
  const unreadNotifications = notifications.filter((notification) => !readNotificationIds.includes(notification.id));

  const persistReadNotifications = (ids: string[]) => {
    setReadNotificationIds(ids);
    try {
      window.localStorage.setItem(READ_NOTIFICATIONS_KEY, JSON.stringify(ids));
    } catch {
      // Reading notifications remains available for this session when storage is unavailable.
    }
  };

  const markNotificationRead = (notificationId: string) => {
    if (readNotificationIds.includes(notificationId)) return;
    persistReadNotifications([...readNotificationIds, notificationId]);
  };

  const selectProject = (project: (typeof projects)[number]) => {
    projectContext?.setActiveProject(project);
    projectContext?.setActiveProjectId(project.id);
    setProjectPickerOpen(false);
    navigate(projectEntryPath(project.id));
  };

  const toggleFavoriteProject = (projectId: string) => {
    setFavoriteProjectIds((current) => {
      const next = current.includes(projectId) ? current.filter((id) => id !== projectId) : [...current, projectId];
      try {
        window.localStorage.setItem("projectbrain.favoriteProjects.v1", JSON.stringify(next));
      } catch {
        // Favorites remain available for this session when storage is unavailable.
      }
      return next;
    });
  };

  const renderProjectItem = (project: (typeof projects)[number]) => (
    <CommandItem key={project.id} value={`${project.name} ${project.description} ${project.domain}`} onSelect={() => selectProject(project)} className="gap-2 py-2.5">
      <ProjectTile projectId={project.id} size={28} />
      <span className="min-w-0 flex-1 truncate">{project.name}</span>
      {activeProject?.id === project.id ? <Check size={14} className="text-primary" aria-label="Actief project" /> : null}
      <button
        type="button"
        className="flex min-h-11 min-w-11 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-foreground"
        aria-label={favoriteProjectIdSet.has(project.id) ? `${project.name} uit favorieten verwijderen` : `${project.name} aan favorieten toevoegen`}
        onClick={(event) => { event.preventDefault(); event.stopPropagation(); toggleFavoriteProject(project.id); }}
      >
        <Star size={14} fill={favoriteProjectIdSet.has(project.id) ? "currentColor" : "none"} />
      </button>
    </CommandItem>
  );

  return (
    <header className="pb-bar">
      <div className="flex min-w-0 flex-1 items-center gap-1 lg:gap-3">
        <Link to={projectBrainClientMode === "real" ? "/portfolio" : "/projects"} aria-label="ProjectBrain, naar het begin" className="flex h-11 w-9 shrink-0 items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-current"><BrandMark size={24} /></Link>
        <Popover open={projectPickerOpen} onOpenChange={setProjectPickerOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              className="h-10 min-w-0 max-w-[46vw] shrink-0 justify-start gap-2 px-2.5 text-[15px] font-semibold tracking-[-0.01em] max-lg:h-11 lg:max-w-[180px] xl:max-w-[240px]"
              aria-label={`Project kiezen. ${routeProject ? `Huidig project: ${routeProject.name}` : "Alle projecten"}`}
            >
              {routeProject ? <ProjectTile projectId={routeProject.id} size={22} /> : null}
              <span className="truncate">{routeProject?.name ?? (routeProjectId ? projectContext?.projectDataLoading ? "Project laden…" : projectContext?.projectDataError ? "Project niet geladen" : "Project niet gevonden" : "Alle projecten")}</span>
              <ChevronDown size={14} className="shrink-0" aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-[min(92vw,380px)] p-0">
            <Command>
              <CommandInput aria-label="Project zoeken" placeholder="Zoek op project, omschrijving of domein…" />
              <CommandList className="max-h-[min(60vh,420px)]">
                <CommandEmpty>Geen projecten gevonden.</CommandEmpty>
                {favoriteProjects.length ? <CommandGroup heading="Favorieten">{favoriteProjects.map(renderProjectItem)}</CommandGroup> : null}
                {favoriteProjects.length ? <CommandSeparator /> : null}
                {recentProjects.length ? <CommandGroup heading="Recent">{recentProjects.map(renderProjectItem)}</CommandGroup> : null}
                {remainingProjects.length ? <><CommandSeparator /><CommandGroup heading="Alle andere projecten">{remainingProjects.map(renderProjectItem)}</CommandGroup></> : null}
              </CommandList>
              <div className="border-t p-2">
                <Button variant="ghost" className="w-full justify-start gap-2 text-primary" onClick={() => { setProjectPickerOpen(false); navigate("/start"); }}>
                  <Plus size={15} /> Nieuw project starten
                </Button>
              </div>
            </Command>
          </PopoverContent>
        </Popover>

       {isMobile ? null : <DesktopNavigation />}
      </div>

      <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
        {tone !== "unknown" ? <span role="status" aria-live="polite" className="mr-1 hidden xl:inline-flex">
          {toneAction ? <Link to={toneAction.route} title={toneAction.label} className="pb-state" data-tone={tone}>
            <span className="pb-live-dot" data-live={tone === "running"} aria-hidden="true" />
            <span>{toneLabel[tone]}</span><span className="sr-only">: {toneAction.label}</span>
          </Link> : <span className="pb-state" data-tone={tone}>
            <span className="pb-live-dot" data-live={tone === "running"} aria-hidden="true" />
            <span>{toneLabel[tone]}</span>
          </span>}
        </span> : null}

        {projectContext ? <div className="shrink-0"><CommandMenu /></div> : null}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className={cn("h-10 w-10 max-lg:h-11 max-lg:w-11 max-sm:hidden", presentation && "bg-accent")} title="Weergave" aria-label={`Weergave: beweging ${motion ? "aan" : "uit"}, presentatiemodus ${presentation ? "aan" : "uit"}`}>
              <SlidersHorizontal aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel className="pb-label">Weergave</DropdownMenuLabel>
            <DropdownMenuCheckboxItem checked={motion} onCheckedChange={(checked) => setMotion(Boolean(checked))} onSelect={(event) => event.preventDefault()}>
              <span className="flex flex-col"><span>Beweging</span><span className="text-xs text-muted-foreground">Stromende lijnen en overgangen</span></span>
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked={presentation} onCheckedChange={(checked) => setPresentation(Boolean(checked))} onSelect={(event) => event.preventDefault()}>
              <span className="flex flex-col"><span>Presentatiemodus</span><span className="text-xs text-muted-foreground">Grotere tekst, alles zichtbaar</span></span>
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon" className="relative hidden h-10 w-10 lg:inline-flex" aria-label={`Runtimestatus: ${runtimeStatusLabel}`} title={`Runtime: ${runtimeStatusLabel}`}>
              <Database size={15} aria-hidden="true" />
              <span className={cn("absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-current", readinessTone[isRuntimeUnavailable ? "unknown" : readinessStatus])} aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-96 p-0" align="end">
            <div className="border-b p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-medium">Runtimestatus</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {isRuntimeUnavailable
                      ? "De frontend gebruikt lokale projectdata; backend-readiness is niet gekoppeld."
                      : "Live status van de server en de database."}
                  </p>
                </div>
                <Badge variant={readinessStatus === "ready" ? "default" : "outline"}>{runtimeStatusLabel}</Badge>
              </div>
            </div>
            <div className="space-y-3 p-4 text-sm">
              <div className="grid gap-2">
                <div className="pb-tile flex items-center justify-between p-3">
                  <p className="text-xs text-muted-foreground">Database</p>
                  <p className="font-semibold">{readiness?.database.reachable ? "bereikbaar" : "niet bevestigd"}</p>
                </div>
              </div>
              {isRuntimeUnavailable ? (
                <div className="pb-tile p-3 text-muted-foreground">
                  <p className="font-medium">Lokale voorbeeldmodus is actief.</p>
                  <p className="mt-1 text-xs">De interface blijft bruikbaar met lokale data. Start de backend voor live database-readiness.</p>
                </div>
              ) : (failingChecks.length > 0 || warningChecks.length > 0) ? (
                <div className="pb-tile p-3 text-foreground">
                  <p className="font-medium">{[failingChecks.length ? `${failingChecks.length} ${failingChecks.length === 1 ? "controle mislukt" : "controles mislukt"}` : "", warningChecks.length ? `${warningChecks.length} ${warningChecks.length === 1 ? "waarschuwing" : "waarschuwingen"}` : ""].filter(Boolean).join(", ")}</p>
                  <ul className="mt-1.5 space-y-1 text-xs text-muted-foreground">{[...failingChecks, ...warningChecks].slice(0, 4).map((check) => <li key={check.id}><span className="font-medium text-foreground">{check.label}</span>{check.detail ? `: ${check.detail}` : ""}</li>)}</ul>
                </div>
              ) : (
                <div className="pb-tile border-info/30 bg-info/5 p-3 text-foreground">
                  <p className="font-medium">De runtime reageert normaal.</p>
                  <p className="mt-1 text-xs">API, databaseprobe en readinesscontroles zijn groen.</p>
                </div>
              )}
              <div className="flex gap-2">
                <Button size="sm" variant="outline" className="flex-1" onClick={() => navigate(activeProject ? `/projects/${activeProject.id}/runtime` : "/projects")}>
                  <Database size={14} />
                  Runtimepagina
                </Button>
                <Button size="sm" variant="outline" className="flex-1" onClick={() => systemReadiness.reload()}>
                  Opnieuw controleren
                </Button>
              </div>
            </div>
          </PopoverContent>
        </Popover>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon" className="relative h-10 w-10 max-lg:h-11 max-lg:w-11" aria-label={unreadNotifications.length ? `Open meldingen (${unreadNotifications.length} ongelezen)` : "Open meldingen"}>
              <Bell size={15} aria-hidden="true" />
              {unreadNotifications.length > 0 ? <span aria-hidden="true" className="pb-num absolute -right-0.5 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-medium text-primary-foreground">{Math.min(unreadNotifications.length, 99)}</span> : null}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 p-0" align="end">
            <div className="border-b p-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-medium">Meldingen</h2>
                {unreadNotifications.length ? <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={() => persistReadNotifications(notifications.map((notification) => notification.id))}>Alles gelezen</Button> : null}
              </div>
            </div>
            <div className="max-h-[300px] overflow-y-auto">
              {notifications.length === 0 && <div className="p-4 text-xs text-muted-foreground">Geen open aandachtspunten. ProjectBrain blijft de portfolioflow bewaken.</div>}
              {notifications.map((notification) => {
                const Icon = notification.severity === "critical" ? AlertCircle : notification.severity === "warning" ? AlertTriangle : notification.id === "portfolio-healthy" ? CheckCircle2 : Info;
                const color = notification.severity === "critical" ? "text-destructive" : notification.severity === "warning" ? "text-primary" : "text-info";
                return (
                  <button type="button" key={notification.id} onClick={() => { markNotificationRead(notification.id); navigate(notification.route); }} className={`flex w-full gap-3 border-b p-4 text-left transition-colors last:border-0 hover:bg-muted/50 ${readNotificationIds.includes(notification.id) ? "opacity-65" : "bg-primary/[0.025]"}`}>
                    <Icon className={`mt-0.5 shrink-0 ${color}`} size={16} />
                    <div className="space-y-1">
                      <p className="text-sm font-medium leading-none">{notification.title}</p>
                      <p className="text-xs text-muted-foreground">{notification.description}</p>
                      {notification.time ? <p className="pb-num text-xs text-muted-foreground">{notification.time}</p> : null}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="border-t p-2 text-center">
              <Button variant="ghost" size="sm" className="w-full text-xs" onClick={() => navigate(projectBrainClientMode === "real" ? "/portfolio" : activeProject ? `/projects/${activeProject.id}/history` : "/projects")}>
                {projectBrainClientMode === "real" ? "Portfolio-actiewachtrij openen" : activeProject ? "Projectactiviteit openen" : "Projecten openen"}
              </Button>
            </div>
          </PopoverContent>
        </Popover>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-10 w-10 max-lg:h-11 max-lg:w-11" aria-label="Open accountmenu">
              <User size={15} aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>{user?.username ?? "Mijn account"}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate("/settings")}>Instellingen</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive" onClick={() => void logout()}>Afmelden</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
};

export default Header;
