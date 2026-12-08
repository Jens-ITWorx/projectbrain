"use client";

import React from "react";
import { NavLink, useLocation } from "react-router-dom";
import { ArrowRight, Brain, ChevronDown, ChevronLeft, ChevronRight, MoreHorizontal, SlidersHorizontal } from "lucide-react";
import { useOptionalProject } from "@/shared/contexts/ProjectContext";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useIsCompactSidebar, useIsMobile } from "@/hooks/use-mobile";
import { getAdvancedNavigationGroups, getNavigationGroups, getNavigationItemForPath, getPrimaryMobileNavigation, getPrimaryNavigationGroups, getProjectIdFromPath, isNavigationPathActive, type NavigationItem } from "@/shared/lib/navigation";
import { getProjectOperatingStep } from "@/shared/lib/projectOperatingStep";
import { projectEntryPath } from "@/shared/lib/routeRegistry";
import { readProjectJson, writeProjectJson } from "@/shared/lib/browserStorage";

const TECHNICAL_NAVIGATION_KEY = "projectbrain:navigation:technical-details";

const NavigationLink = ({ item, isCollapsed, onItemClick }: { item: NavigationItem; isCollapsed?: boolean; onItemClick?: () => void }) => (
  <NavLink
    key={item.path}
    to={item.path}
    end={item.path === "/projects"}
    onClick={onItemClick}
    title={isCollapsed ? `${item.label} - ${item.description}` : undefined}
    aria-label={isCollapsed ? item.label : undefined}
    className={({ isActive }) => cn("group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors", isActive ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm" : "text-sidebar-foreground/86 hover:bg-sidebar-accent/55 hover:text-sidebar-accent-foreground")}
  >
    <item.icon size={18} className="shrink-0" aria-hidden="true" />
    {!isCollapsed ? <span className="min-w-0 flex-1"><span className="block truncate leading-tight">{item.label}</span><span className="mt-0.5 hidden truncate text-[10px] font-normal text-sidebar-foreground group-hover:text-sidebar-accent-foreground 2xl:block">{item.description}</span></span> : null}
  </NavLink>
);

const SidebarContent = ({ isCollapsed, onItemClick }: { isCollapsed?: boolean; onItemClick?: () => void }) => {
  const projectContext = useOptionalProject();
  const location = useLocation();
  const routeProjectId = getProjectIdFromPath(location.pathname);
  const activeProject = routeProjectId ? projectContext?.projects.find((project) => project.id === routeProjectId) : undefined;
  const groups = getNavigationGroups(routeProjectId);
  const primaryGroups = getPrimaryNavigationGroups(routeProjectId);
  const technicalGroups = getAdvancedNavigationGroups(routeProjectId);
  const staticProjectStep = activeProject ? getProjectOperatingStep(activeProject) : undefined;
  const sidebarAction = activeProject && (staticProjectStep?.tone === "blocked" || staticProjectStep?.tone === "watch")
    ? { label: staticProjectStep.label, route: staticProjectStep.route }
    : activeProject
      ? { label: "Actuele projectstatus bekijken", route: projectEntryPath(activeProject.id) }
      : undefined;
  const activeNavigationItem = getNavigationItemForPath(location.pathname, routeProjectId);
  const activeGroupId = groups.find((group) => group.items.some((item) => item.path === activeNavigationItem?.path))?.id;
  const activeTechnicalGroup = technicalGroups.find((group) => group.id === activeGroupId);
  const [technicalVisible, setTechnicalVisible] = React.useState(() => readProjectJson(TECHNICAL_NAVIGATION_KEY, false));
  const [expandedGroups, setExpandedGroups] = React.useState<Set<string>>(() => new Set(["command-center", "project-management", "home", "application", activeGroupId].filter(Boolean) as string[]));
  const visibleGroups = isCollapsed
    ? [...primaryGroups, ...(activeTechnicalGroup && activeNavigationItem ? [{ ...activeTechnicalGroup, items: activeTechnicalGroup.items.filter((item) => item.path === activeNavigationItem.path) }] : [])]
    : [...primaryGroups, ...(technicalVisible || activeTechnicalGroup ? technicalGroups : [])];

  React.useEffect(() => {
    if (!activeGroupId) return;
    setExpandedGroups((current) => current.has(activeGroupId) ? current : new Set([...current, activeGroupId]));
  }, [activeGroupId]);

  const toggleGroup = (groupId: string) => setExpandedGroups((current) => {
    const next = new Set(current);
    if (next.has(groupId)) next.delete(groupId); else next.add(groupId);
    return next;
  });

  const toggleTechnical = () => {
    const next = !technicalVisible;
    setTechnicalVisible(next);
    writeProjectJson(TECHNICAL_NAVIGATION_KEY, next);
    if (next) setExpandedGroups((current) => new Set([...current, ...technicalGroups.map((group) => group.id)]));
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b p-4">
        {!isCollapsed ? <div className="flex items-center gap-2 text-xl font-bold tracking-tight text-primary"><Brain className="h-6 w-6" /><span>ProjectBrain</span></div> : <Brain className="mx-auto h-8 w-8 text-primary" />}
      </div>

      <nav aria-label="Hoofdnavigatie" className="flex-1 space-y-3 overflow-y-auto px-2 py-3">
        {!isCollapsed && activeProject && sidebarAction ? (
          <section className="rounded-lg border border-primary/20 bg-primary/5 p-2">
            <p className="px-2 text-[10px] font-semibold uppercase tracking-wide text-primary">{staticProjectStep?.tone === "blocked" || staticProjectStep?.tone === "watch" ? "Jouw aandacht" : `Actueel · ${activeProject.name}`}</p>
            <NavLink to={sidebarAction.route} onClick={onItemClick} className="mt-1 flex items-center justify-between gap-2 rounded-md px-2 py-2 text-sm font-semibold text-sidebar-foreground transition-colors hover:bg-sidebar-accent">
              <span className="truncate">{sidebarAction.label}</span><ArrowRight size={14} className="shrink-0 text-primary" />
            </NavLink>
            {staticProjectStep?.tone !== "blocked" && staticProjectStep?.tone !== "watch" ? <p className="px-2 pb-1 text-[10px] leading-4 text-sidebar-foreground">Overzicht combineert opdrachten, Auto-status en menselijke aandacht live.</p> : null}
          </section>
        ) : null}

        {visibleGroups.map((group) => (
          <section key={group.id} className="space-y-1">
            {!isCollapsed ? <button type="button" className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-sidebar-foreground hover:bg-sidebar-accent/50" onClick={() => toggleGroup(group.id)} aria-expanded={expandedGroups.has(group.id)}><span>{group.label}</span><ChevronDown size={14} className={cn("transition-transform", expandedGroups.has(group.id) && "rotate-180")} /></button> : null}
            <div className={cn("space-y-1", !isCollapsed && !expandedGroups.has(group.id) && "hidden")}>{group.items.map((item) => <NavigationLink key={item.path} item={item} isCollapsed={isCollapsed} onItemClick={onItemClick} />)}</div>
          </section>
        ))}

        {!isCollapsed && technicalGroups.length ? (
          <button type="button" onClick={toggleTechnical} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-dashed px-3 py-2.5 text-left text-xs font-medium text-sidebar-foreground transition-colors hover:border-primary/40 hover:bg-sidebar-accent/50" aria-expanded={technicalVisible}>
            <span className="flex items-center gap-2"><SlidersHorizontal size={15} />{technicalVisible ? "Technische details verbergen" : "Technische details tonen"}</span>
            <span className="rounded bg-sidebar-accent px-1.5 py-0.5 text-[10px]">{technicalGroups.reduce((total, group) => total + group.items.length, 0)}</span>
          </button>
        ) : null}
      </nav>

      <div className="border-t p-2">
        {!isCollapsed ? <div className="flex items-center justify-between gap-2 rounded-lg bg-sidebar-accent/35 px-3 py-2"><div className="min-w-0"><p className="text-[10px] uppercase tracking-wide text-sidebar-foreground">Actief project</p><p className="truncate text-sm font-semibold text-sidebar-foreground">{activeProject?.name ?? "Geen project gekozen"}</p></div>{activeProject ? <NavLink to={projectEntryPath(activeProject.id)} aria-label={`Actuele status van ${activeProject.name} openen`} className="flex h-11 w-11 items-center justify-center rounded-md text-sidebar-foreground/80 hover:bg-sidebar-accent"><ArrowRight size={14} /></NavLink> : null}</div> : <div className="mx-auto h-2 w-2 rounded-full bg-primary" title={activeProject?.name ?? "Geen project"} />}
      </div>
    </div>
  );
};

const MobileBottomNavigation = () => {
  const location = useLocation();
  const routeProjectId = getProjectIdFromPath(location.pathname);
  const [isOpen, setIsOpen] = React.useState(false);
  const moreButtonRef = React.useRef<HTMLButtonElement>(null);
  const primaryItems = getPrimaryMobileNavigation(routeProjectId);
  const visibleItems = primaryItems.slice(0, 4);
  const hasPrimaryRouteMatch = primaryItems.some((item) => isNavigationPathActive(location.pathname, item.path));
  const isMoreActive = isOpen || !hasPrimaryRouteMatch || primaryItems.slice(4).some((item) => isNavigationPathActive(location.pathname, item.path));

  return (
    <>
      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetContent id="mobile-navigation-dialog" side="left" className="z-[60] w-80 max-w-[86vw] bg-sidebar p-0 lg:hidden" onCloseAutoFocus={(event) => { event.preventDefault(); moreButtonRef.current?.focus(); }}>
          <SheetHeader className="sr-only"><SheetTitle>Projectnavigatie</SheetTitle><SheetDescription>Kies een dagelijkse actie of open technische details.</SheetDescription></SheetHeader>
          <SidebarContent onItemClick={() => setIsOpen(false)} />
        </SheetContent>
      </Sheet>
      <nav aria-label="Mobiele hoofdnavigatie" className="fixed inset-x-0 bottom-0 z-50 border-t bg-background/95 px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2 shadow-[0_-8px_24px_rgba(15,23,42,0.10)] backdrop-blur lg:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
          {visibleItems.map((item) => <NavLink key={item.path} to={item.path} end={item.path === "/projects"} className={({ isActive }) => cn("flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[10px] font-medium", isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}><item.icon size={18} aria-hidden="true" /><span className="truncate">{item.label}</span></NavLink>)}
          <button ref={moreButtonRef} type="button" aria-expanded={isOpen} aria-controls="mobile-navigation-dialog" aria-haspopup="dialog" aria-current={isMoreActive ? "page" : undefined} onClick={() => setIsOpen(true)} className={cn("flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[10px] font-medium", isMoreActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}><MoreHorizontal size={18} /><span>Meer</span></button>
        </div>
      </nav>
    </>
  );
};

const Sidebar = () => {
  const [isCollapsed, setIsCollapsed] = React.useState(false);
  const isMobile = useIsMobile();
  const isCompactSidebar = useIsCompactSidebar();
  if (isMobile) return <MobileBottomNavigation />;
  const collapsed = isCompactSidebar || isCollapsed;
  return (
    <aside aria-label="Projectnavigatie" className={cn("sticky top-0 flex h-screen flex-col border-r bg-sidebar transition-all duration-300", collapsed ? "w-16" : "w-72")}>
      <SidebarContent isCollapsed={collapsed} />
      {!isCompactSidebar ? <Button variant="ghost" size="icon" onClick={() => setIsCollapsed((current) => !current)} className="absolute -right-3 top-20 z-20 h-6 w-6 rounded-full border bg-background shadow-sm" aria-label={collapsed ? "Navigatie uitklappen" : "Navigatie inklappen"}>{collapsed ? <ChevronRight size={12} /> : <ChevronLeft size={12} />}</Button> : null}
    </aside>
  );
};

export default Sidebar;
