"use client";

import React from "react";
import { AlertCircle, AlertTriangle, Bell, Check, CheckCircle2, ChevronDown, Database, FolderKanban, Info, Plus, Server, Star, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocation, useNavigate } from "react-router-dom";
import { useOptionalProject } from "@/shared/contexts/ProjectContext";
import { CommandMenu } from "./CommandMenu";
import { Badge } from "@/components/ui/badge";
import { getNavigationBreadcrumbs, getNavigationItemForPath, getProjectIdFromPath } from "@/shared/lib/navigation";
import { useBackendSystemReadinessData, usePortfolioControlPlaneData } from "@/shared/hooks/useProjectData";
import {
  DropdownMenu,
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

const readinessTone = {
  ready: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300",
  degraded: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300",
  blocked: "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300",
  unknown: "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
} as const;

const readinessLabel = {
  ready: "Systeem gereed",
  degraded: "Controle nodig",
  blocked: "Geblokkeerd",
  unknown: "Controleren",
} as const;

const workflowLabel = {
  Home: "Overzicht",
  Blueprint: "Ontwerp",
  Intake: "Invoer",
  Knowledge: "Kennis",
  Delivery: "Uitvoering",
  System: "Systeem",
} as const;

const READ_NOTIFICATIONS_KEY = "projectbrain:notifications:read:v1";

const Header = () => {
  const { user, logout } = useAuth();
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
  const navigationProjectId = routeProjectId;
  const favoriteProjectIdSet = React.useMemo(() => new Set(favoriteProjectIds), [favoriteProjectIds]);
  const orderedProjects = React.useMemo(() => [...projects].sort((left, right) => {
    if (left.id === activeProject?.id) return -1;
    if (right.id === activeProject?.id) return 1;
    return Date.parse(right.updatedAt) - Date.parse(left.updatedAt) || left.name.localeCompare(right.name);
  }), [activeProject?.id, projects]);
  const favoriteProjects = orderedProjects.filter((project) => favoriteProjectIdSet.has(project.id));
  const recentProjects = orderedProjects.filter((project) => !favoriteProjectIdSet.has(project.id)).slice(0, 5);
  const remainingProjects = orderedProjects.filter((project) => !favoriteProjectIdSet.has(project.id) && !recentProjects.some((recent) => recent.id === project.id));
  const currentNavigationItem = getNavigationItemForPath(location.pathname, navigationProjectId);
  const breadcrumbs = getNavigationBreadcrumbs(location.pathname, navigationProjectId, routeProject?.name);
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
    time: new Date(notification.occurredAt).toLocaleString("nl-BE", { dateStyle: "short", timeStyle: "short" }),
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
      <FolderKanban size={15} className="shrink-0 text-muted-foreground" />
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
    <header className="sticky top-0 z-10 flex min-h-16 items-center justify-between gap-2 border-b bg-background/88 px-2 py-2 backdrop-blur-md sm:px-4 lg:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-4">
        <Popover open={projectPickerOpen} onOpenChange={setProjectPickerOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              className="h-11 min-w-0 max-w-[34vw] justify-start gap-2 px-2 font-semibold sm:max-w-[240px] sm:px-3"
              aria-label={`Project kiezen. ${routeProject ? `Huidig project: ${routeProject.name}` : "Alle projecten"}`}
            >
              <span className="truncate">{routeProject?.name ?? (routeProjectId ? "Project niet gevonden" : "Alle projecten")}</span>
              <ChevronDown size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" />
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

        {currentNavigationItem ? (
          <div className="min-w-0 flex-1 border-l pl-2 xl:hidden">
            <p className="truncate text-xs font-semibold sm:text-sm">
              {currentNavigationItem.shortLabel ?? currentNavigationItem.label}
            </p>
          </div>
        ) : null}

        {currentNavigationItem && (
          <div className="hidden min-w-0 border-l pl-4 xl:block">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-[10px] uppercase tracking-wide">
                {workflowLabel[currentNavigationItem.workflow]}
              </Badge>
              <p className="truncate text-sm font-semibold">{currentNavigationItem.label}</p>
            </div>
            <nav aria-label="Broodkruimel" className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
              {breadcrumbs.map((crumb, index) => (
                <React.Fragment key={`${crumb.path}-${index}`}>
                  {index > 0 && <span aria-hidden="true" className="text-muted-foreground">/</span>}
                  <button
                    type="button"
                    onClick={() => navigate(crumb.path)}
                    className="truncate hover:text-foreground"
                    aria-label={`Ga naar ${crumb.label}`}
                  >
                    {crumb.label}
                  </button>
                </React.Fragment>
              ))}
            </nav>
          </div>
        )}

        {projectContext ? <div className="w-11 shrink-0 md:min-w-[180px] md:max-w-md md:flex-1">
          <CommandMenu />
        </div> : null}
      </div>

      <div className="flex items-center gap-1 sm:gap-2">
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" className={`hidden h-9 gap-2 rounded-full border px-3 text-xs font-medium lg:inline-flex ${readinessTone[readinessStatus]}`}>
              <Server size={15} aria-hidden="true" />
              <span>{runtimeStatusLabel}</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-96 p-0" align="end">
            <div className="border-b p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold">Runtimestatus</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {isRuntimeUnavailable
                      ? "De frontend gebruikt lokale projectdata; backend-readiness is niet gekoppeld."
                      : "Live status van backend, database en migraties."}
                  </p>
                </div>
                <Badge variant={readinessStatus === "ready" ? "default" : "outline"}>{runtimeStatusLabel}</Badge>
              </div>
            </div>
            <div className="space-y-3 p-4 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Databron</p>
                  <p className="font-semibold">{readiness?.dataSource ?? "unknown"}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Database</p>
                  <p className="font-semibold">{readiness?.database.reachable ? "bereikbaar" : "niet bevestigd"}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Projecten</p>
                  <p className="font-semibold">{readiness?.database.projectCount ?? "niet gekoppeld"}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Migraties</p>
                  <p className="font-semibold">{readiness?.database.migrationCount ?? "niet gekoppeld"}</p>
                </div>
              </div>
              {isRuntimeUnavailable ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <p className="font-medium">Lokale voorbeeldmodus is actief.</p>
                  <p className="mt-1 text-xs">De interface blijft bruikbaar met lokale data. Start de backend voor live database-readiness.</p>
                </div>
              ) : (failingChecks.length > 0 || warningChecks.length > 0) ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                  <p className="font-medium">Aandacht nodig</p>
                  <p className="mt-1 text-xs">{failingChecks.length} mislukte controles, {warningChecks.length} waarschuwingen.</p>
                </div>
              ) : (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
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
            <Button variant="ghost" size="icon" className="relative h-11 w-11" aria-label={unreadNotifications.length ? `Open meldingen (${unreadNotifications.length} ongelezen)` : "Open meldingen"}>
              <Bell size={18} aria-hidden="true" />
              {unreadNotifications.length > 0 ? <span aria-hidden="true" className="absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full border-2 border-background bg-primary px-1 text-[10px] font-semibold text-primary-foreground">{Math.min(unreadNotifications.length, 99)}</span> : null}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 p-0" align="end">
            <div className="border-b p-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold">Meldingen</h2>
                {unreadNotifications.length ? <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={() => persistReadNotifications(notifications.map((notification) => notification.id))}>Alles gelezen</Button> : null}
              </div>
            </div>
            <div className="max-h-[300px] overflow-y-auto">
              {notifications.length === 0 && <div className="p-4 text-xs text-muted-foreground">Geen open aandachtspunten. ProjectBrain blijft de portfolioflow bewaken.</div>}
              {notifications.map((notification) => {
                const Icon = notification.severity === "critical" ? AlertCircle : notification.severity === "warning" ? AlertTriangle : notification.id === "portfolio-healthy" ? CheckCircle2 : Info;
                const color = notification.severity === "critical" ? "text-red-600" : notification.severity === "warning" ? "text-amber-600" : "text-blue-600";
                return (
                  <button type="button" key={notification.id} onClick={() => { markNotificationRead(notification.id); navigate(notification.route); }} className={`flex w-full gap-3 border-b p-4 text-left transition-colors last:border-0 hover:bg-muted/50 ${readNotificationIds.includes(notification.id) ? "opacity-65" : "bg-primary/[0.025]"}`}>
                    <Icon className={`mt-0.5 shrink-0 ${color}`} size={16} />
                    <div className="space-y-1">
                      <p className="text-sm font-medium leading-none">{notification.title}</p>
                      <p className="text-xs text-muted-foreground">{notification.description}</p>
                      <p className="text-[10px] text-muted-foreground">{notification.time}</p>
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
            <Button variant="ghost" size="icon" className="h-11 w-11 rounded-full" aria-label="Open accountmenu">
              <User size={18} aria-hidden="true" />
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
