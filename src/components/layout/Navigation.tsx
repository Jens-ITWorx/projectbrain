"use client";

import React from "react";
import { NavLink, useLocation } from "react-router-dom";
import { ChevronDown, Menu, MoreHorizontal, SlidersHorizontal } from "lucide-react";
import { useOptionalProject } from "@/shared/contexts/ProjectContext";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { getAdvancedNavigationGroups, getNavigationItemForPath, getPrimaryMobileNavigation, getPrimaryNavigationGroups, getPrimaryPathNavigationItems, getProjectIdFromPath, isNavigationPathActive, type NavigationItem } from "@/shared/lib/navigation";
import { getProjectOperatingStepFromSources as getProjectOperatingStep } from "@/shared/lib/projectOperatingStepSource";
import { useReportBaseTone, type SystemTone } from "@/shared/contexts/ExperienceContext";
import { buildNetworkLines, type NetworkTone } from "@/shared/lib/networkMap";
import { projectRoutePath } from "@/shared/lib/routeRegistry";
import { usePortfolioControlPlaneData } from "@/shared/hooks/usePortfolioSnapshot";
import { portfolioSystemStatus } from "@/shared/lib/portfolioStatus";
import { BrandMark, ProjectTile } from "@/shared/components/ProjectSign";
import { SidebarConnections, SidebarProjects } from "@/components/layout/SidebarEcosystem";
import { readProjectJson, writeProjectJson } from "@/shared/lib/browserStorage";

const TECHNICAL_NAVIGATION_KEY = "projectbrain:navigation:technical-details";
const lineTone: Record<NetworkTone, SystemTone> = { you: "attention", stuck: "fault", moving: "running", holding: "waiting", waiting: "waiting" };
const flatGroups = ["home", "command-center", "application"];

const useActiveProject = () => {
  const projects = useOptionalProject()?.projects;
  const { pathname } = useLocation();
  const routeProjectId = getProjectIdFromPath(pathname);
  return { pathname, routeProjectId, activeProject: routeProjectId ? projects?.find((project) => project.id === routeProjectId) : undefined };
};

/**
 * Reports the base status of the open project. It never invents a next step: it repeats
 * the live portfolio line of this project, or a stored decision that waits for the owner;
 * everything else is for the page itself to confirm.
 */
export const NavigationToneReporter = () => {
  const { routeProjectId, activeProject } = useActiveProject();
  const { data: portfolio } = usePortfolioControlPlaneData();
  const step = activeProject ? getProjectOperatingStep(activeProject) : undefined;
  const liveTone = React.useMemo(() => {
    if (!portfolio || !routeProjectId) return undefined;
    const line = buildNetworkLines(portfolio).find((item) => item.projectId === routeProjectId);
    return line ? lineTone[line.tone] : "idle" as const;
  }, [portfolio, routeProjectId]);
  const tone: SystemTone | undefined = step?.tone === "watch" || step?.tone === "blocked" ? "attention" : liveTone;
  // Outside a project the whole portfolio speaks, from the same calculation as Home and Projecten.
  const portfolioStatus = React.useMemo(() => portfolio && !routeProjectId ? portfolioSystemStatus(portfolio, buildNetworkLines(portfolio)) : undefined, [portfolio, routeProjectId]);
  const projectAction = activeProject ? { label: tone === "attention" ? "Jouw aandacht bekijken" : "Overzicht openen", route: projectRoutePath(activeProject.id, tone === "attention" ? "attention" : "overview") } : undefined;
  useReportBaseTone(activeProject ? tone : portfolioStatus?.tone, activeProject ? projectAction : portfolioStatus?.action);
  return null;
};

const MenuLink = ({ item, onItemClick }: { item: NavigationItem; onItemClick: () => void }) => (
  <NavLink
    to={item.path}
    end={item.path === "/projects"}
    onClick={onItemClick}
    title={`${item.label} — ${item.description}`}
    className={({ isActive }) => cn("flex min-h-10 items-center gap-3 rounded-lg px-4 text-[15px] transition-colors max-lg:min-h-11", isActive ? "bg-accent font-medium" : "hover:bg-foreground/[0.07]")}
  >
    <item.icon size={17} className="shrink-0" aria-hidden="true" />
    <span className="min-w-0 flex-1 truncate">{item.label}</span>
  </NavLink>
);

/** Everything ProjectBrain offers, behind one button: daily pages, other projects and the technical modules. */
const MenuContent = ({ onItemClick }: { onItemClick: () => void }) => {
  const { pathname, routeProjectId, activeProject } = useActiveProject();
  const primaryGroups = getPrimaryNavigationGroups(routeProjectId);
  const technicalGroups = getAdvancedNavigationGroups(routeProjectId);
  const activePath = getNavigationItemForPath(pathname, routeProjectId)?.path;
  const activeTechnicalId = technicalGroups.find((group) => group.items.some((item) => item.path === activePath))?.id;
  const [technicalVisible, setTechnicalVisible] = React.useState(() => readProjectJson(TECHNICAL_NAVIGATION_KEY, false));
  const [closedGroups, setClosedGroups] = React.useState<Set<string>>(() => new Set());
  const groups = [...primaryGroups, ...(technicalVisible ? technicalGroups : technicalGroups.filter((group) => group.id === activeTechnicalId))];

  const toggleGroup = (groupId: string) => setClosedGroups((current) => {
    const next = new Set(current);
    if (next.has(groupId)) next.delete(groupId); else next.add(groupId);
    return next;
  });
  const toggleTechnical = () => {
    setTechnicalVisible(!technicalVisible);
    writeProjectJson(TECHNICAL_NAVIGATION_KEY, !technicalVisible);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center gap-3 px-6"><BrandMark size={24} /><span className="text-base font-semibold tracking-[-0.015em]">ProjectBrain</span></div>
      <nav aria-label="Hoofdnavigatie" className="flex-1 space-y-6 overflow-y-auto px-2 pb-6 pt-2">
        {activeProject ? <div className="flex items-center gap-3 px-4"><ProjectTile projectId={activeProject.id} size={32} /><span className="min-w-0 truncate text-base font-semibold tracking-[-0.015em]">{activeProject.name}</span></div> : null}
        {groups.map((group) => {
          const flat = flatGroups.includes(group.id);
          const open = flat || !closedGroups.has(group.id);
          return <section key={group.id}>
            {flat ? null : <button type="button" className="pb-label flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-4 text-left hover:text-foreground" onClick={() => toggleGroup(group.id)} aria-expanded={open}><span className="truncate">{group.label}</span><ChevronDown size={14} className={cn("shrink-0 transition-transform", open && "rotate-180")} /></button>}
            {open ? group.items.map((item) => <MenuLink key={item.path} item={item} onItemClick={onItemClick} />) : null}
          </section>;
        })}
        {routeProjectId ? null : <SidebarProjects onItemClick={onItemClick} />}
        {technicalGroups.length ? <button type="button" onClick={toggleTechnical} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-4 text-left text-[15px] hover:bg-foreground/[0.07]" aria-expanded={technicalVisible}>
          <SlidersHorizontal size={17} aria-hidden="true" />{technicalVisible ? "Technische details verbergen" : <span>Technische details<span className="sr-only"> tonen</span></span>}
        </button> : null}
      </nav>
      <SidebarConnections onItemClick={onItemClick} />
    </div>
  );
};

const NavigationMenu = ({ children }: { children: (open: boolean, props: React.ButtonHTMLAttributes<HTMLButtonElement> & { ref: React.Ref<HTMLButtonElement> }) => React.ReactNode }) => {
  const [open, setOpen] = React.useState(false);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  return <>
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent id="navigation-dialog" side="left" className="z-[60] w-[340px] max-w-[88vw] border-0 bg-background p-0" onCloseAutoFocus={(event) => { event.preventDefault(); buttonRef.current?.focus(); }}>
        <SheetHeader className="sr-only"><SheetTitle>Projectnavigatie</SheetTitle><SheetDescription>Kies een dagelijkse actie of open technische details.</SheetDescription></SheetHeader>
        <MenuContent onItemClick={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
    {children(open, { ref: buttonRef, type: "button", "aria-expanded": open, "aria-controls": "navigation-dialog", "aria-haspopup": "dialog", onClick: () => setOpen(true) })}
  </>;
};

/** Daily pages as tabs in the top bar. A technical page that is open gets its own tab, so you always see where you are. */
export const DesktopNavigation = () => {
  const { pathname, routeProjectId } = useActiveProject();
  const items = getPrimaryPathNavigationItems(routeProjectId);
  const active = getNavigationItemForPath(pathname, routeProjectId);
  const tabs = active && !items.some((item) => item.path === active.path) ? [...items, active] : items;
  return <nav aria-label="Hoofdnavigatie" className="flex min-w-0 items-center gap-0.5">
    {tabs.map((item) => <NavLink key={item.path} to={item.path} end={item.path === "/projects"} title={item.description} aria-label={item.label} data-active={item.path === active?.path} className="pb-tab">
      <span className="xl:hidden">{item.shortLabel ?? item.label}</span><span className="hidden xl:inline">{item.label}</span>
    </NavLink>)}
    <NavigationMenu>{(_, props) => <button {...props} aria-label="Meer" title="Alle onderdelen" className="pb-tab gap-2 !px-3"><Menu size={18} aria-hidden="true" /></button>}</NavigationMenu>
  </nav>;
};

export const MobileNavigation = () => {
  const { pathname, routeProjectId } = useActiveProject();
  const primaryItems = getPrimaryMobileNavigation(routeProjectId);
  const visibleItems = primaryItems.slice(0, 4);
  const elsewhere = !primaryItems.some((item) => isNavigationPathActive(pathname, item.path)) || primaryItems.slice(4).some((item) => isNavigationPathActive(pathname, item.path));
  const itemClass = (active: boolean) => cn("flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-xs font-medium", active ? "text-foreground" : "text-muted-foreground");
  return <nav aria-label="Mobiele hoofdnavigatie" className="fixed inset-x-0 bottom-0 z-50 bg-background px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2 shadow-[0_-1px_0_hsl(var(--border))]">
    <div className="mx-auto grid max-w-md grid-cols-5 gap-0.5">
      {visibleItems.map((item) => <NavLink key={item.path} to={item.path} end={item.path === "/projects"} className={({ isActive }) => itemClass(isActive)}><item.icon size={18} aria-hidden="true" /><span className="truncate">{item.label}</span></NavLink>)}
      <NavigationMenu>{(open, props) => <button {...props} aria-current={open || elsewhere ? "page" : undefined} className={itemClass(open || elsewhere)}><MoreHorizontal size={18} aria-hidden="true" /><span>Meer</span></button>}</NavigationMenu>
    </div>
  </nav>;
};
