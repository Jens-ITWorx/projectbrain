import type { ComponentType } from "react";
import {
  Activity,
  BookOpen,
  Bot,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Dna,
  FileCode2,
  FileText,
  GitBranch,
  History,
  House,
  LayoutGrid,
  Library,
  Network,
  ScanSearch,
  Server,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Workflow,
} from "lucide-react";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { projectRoutePath, projectRouteRegistry, type ProjectRouteKey } from "@/shared/lib/routeRegistry";

export type NavigationItem = {
  icon: ComponentType<{ size?: number; className?: string; "aria-hidden"?: boolean | "true" | "false" }>;
  label: string;
  path: string;
  description: string;
  workflow: "Home" | "Blueprint" | "Intake" | "Knowledge" | "Delivery" | "System";
  shortLabel?: string;
  searchTerms?: string;
};

export type NavigationGroup = {
  id: string;
  label: string;
  description: string;
  level: "primary" | "advanced";
  items: NavigationItem[];
};

const projectBase = (projectId: string | undefined) => (projectId ? `/projects/${projectId}` : "/projects");

const primaryProjectIcons: Record<ProjectRouteKey, NavigationItem["icon"]> = {
  overview: House,
  workspace: Bot,
  attention: ClipboardCheck,
  results: CheckCircle2,
  activity: History,
};

export const getProjectIdFromPath = (pathname: string): string | undefined => {
  const encodedProjectId = pathname.match(/^\/projects\/([^/]+)/)?.[1];
  if (!encodedProjectId || encodedProjectId === "new") return undefined;
  try { return decodeURIComponent(encodedProjectId); } catch { return encodedProjectId; }
};

export const isNavigationPathActive = (pathname: string, itemPath: string) =>
  pathname === itemPath || pathname.startsWith(`${itemPath}/`);

export const getPrimaryPathNavigationItems = (projectId: string | undefined): NavigationItem[] => {
  if (!projectId) {
    return [
      ...(projectBrainClientMode === "real" ? [{ icon: House, label: "Home", shortLabel: "Home", path: "/portfolio", description: "Zie wat jouw aandacht nodig heeft, waar ProjectBrain aan werkt en wat recent klaar is.", workflow: "Home" as const }] : []),
      { icon: LayoutGrid, label: "Projecten", shortLabel: "Projecten", path: "/projects", description: "Open of doorzoek je projecten.", workflow: "Home" as const },
      { icon: Compass, label: "Nieuw project", shortLabel: "Nieuw", path: "/start", description: "Start een project vanuit een idee, bron of bestaande repository.", workflow: "Home" as const },
    ];
  }

  return (Object.keys(projectRouteRegistry) as ProjectRouteKey[]).map((key) => {
    const route = projectRouteRegistry[key];
    return {
      icon: primaryProjectIcons[key],
      label: route.label,
      shortLabel: route.shortLabel,
      path: projectRoutePath(projectId, key),
      description: route.description,
      workflow: route.workflow,
    };
  });
};

export const getNavigationGroups = (projectId: string | undefined): NavigationGroup[] => {
  const base = projectBase(projectId);
  if (!projectId) {
    return [
      {
        id: "home",
        label: "ProjectBrain",
        description: "Dagelijks gebruik.",
        level: "primary",
        items: getPrimaryPathNavigationItems(undefined),
      },
      {
        id: "application",
        label: "Beheer",
        description: "Applicatie- en integratie-instellingen.",
        level: "primary",
        items: [{ icon: Settings, label: "Instellingen", path: "/settings", description: "Beheer ProjectBrain en zijn verbindingen.", workflow: "System" }],
      },
    ];
  }

  return [
    {
      id: "command-center",
      label: "Project",
      description: "Van opdracht naar resultaat.",
      level: "primary",
      items: getPrimaryPathNavigationItems(projectId),
    },
    {
      id: "project-management",
      label: "Andere projecten",
      description: "Wissel van project of start iets nieuws.",
      level: "primary",
      items: [
        { icon: LayoutGrid, label: "Alle projecten", shortLabel: "Projecten", path: "/projects", description: "Doorzoek en open je projecten.", workflow: "Home" },
        { icon: Compass, label: "Nieuw project", shortLabel: "Nieuw", path: "/start", description: "Start iets nieuws of koppel een bestaande repository.", workflow: "Home" },
      ],
    },
    {
      id: "project-knowledge",
      label: "Kennis",
      description: "Onderliggende bronnen en kennis die ProjectBrain normaal automatisch beheert.",
      level: "advanced",
      items: [
        { icon: Brain, label: "Projectkennis", shortLabel: "Kennis", path: `${base}/knowledge`, description: "Wat ProjectBrain over dit project weet, met bron, versheid en tegenstrijdigheden.", searchTerms: "Knowledge Vault kennisbank conflict", workflow: "Knowledge" },
        { icon: Library, label: "Extra bronnen", shortLabel: "Bronnen", path: `${base}/source-library`, description: "Aanvullende documenten, tekst en ander materiaal naast de gekoppelde repository.", searchTerms: "Source Library sources bronmateriaal", workflow: "Intake" },
        { icon: BookOpen, label: "Documentatie", path: `${base}/documentation`, description: "Bekijk de documentatie die ProjectBrain gebruikt en bijwerkt.", workflow: "Knowledge" },
        { icon: Dna, label: "Project-DNA", shortLabel: "DNA", path: `${base}/dna`, description: "Doelen, grenzen, principes en identiteit van het project.", workflow: "Knowledge" },
        { icon: Network, label: "Architectuur", path: `${base}/architecture`, description: "Technische systeemstructuur en afhankelijkheden.", workflow: "Knowledge" },
        { icon: FileText, label: "Functiekaart", shortLabel: "Functies", path: `${base}/features`, description: "Technische functies en implementatiescope.", workflow: "Knowledge" },
      ],
    },
    {
      id: "technical-delivery",
      label: "Techniek",
      description: "Repository-, analyse- en orchestratiedetails voor expertgebruik en diagnose.",
      level: "advanced",
      items: [
        { icon: Bot, label: "Auto Mode-beheer", shortLabel: "Auto", path: `${base}/auto`, description: "Diagnoseer de autonome roadmap, executor, leases, retries en runlimieten.", searchTerms: "Auto Mode autonomous roadmap automation", workflow: "Delivery" },
        { icon: FileCode2, label: "Repository", shortLabel: "Repo", path: projectBrainClientMode === "real" ? `${base}/develop` : `${base}/repo-builder`, description: "Bekijk bestanden, branches, tests en pull requests.", workflow: "Delivery" },
        { icon: ScanSearch, label: "Repositoryanalyses", shortLabel: "Analyses", path: `${base}/analysis-jobs`, description: "Bekijk technische analysejobs en hun resultaten.", workflow: "System" },
        { icon: ShieldAlert, label: "Bevindingen", path: `${base}/findings`, description: "Technische problemen en onderzoeksbewijs uit repositoryanalyses.", workflow: "Delivery" },
        { icon: Workflow, label: "Uitvoeringscyclus", shortLabel: "Cyclus", path: `${base}/build-loop`, description: "Expertweergave van de interne ProjectBrain-buildloop.", searchTerms: "Uitvoeringscyclus", workflow: "Delivery" },
        { icon: Terminal, label: "Uitvoeringsprofielen", shortLabel: "Profielen", path: `${base}/skills`, description: "Technische bouw-, test- en documentatieprofielen.", searchTerms: "skills Codex", workflow: "Delivery" },
        { icon: GitBranch, label: "Overdrachten", path: `${base}/handoffs`, description: "Interne overdrachten en begrensde uitvoeringspakketten.", workflow: "Delivery" },
      ],
    },
    {
      id: "technical-system",
      label: "Systeem",
      description: "Operationele gezondheid, releasebewijs en audits.",
      level: "advanced",
      items: [
        { icon: Server, label: "Systeemstatus", shortLabel: "Systeem", path: `${base}/runtime`, description: "Database-, API-, container- en deploymentstatus.", workflow: "System" },
        { icon: ShieldCheck, label: "Release", path: `${base}/release`, description: "Releasegereedheid en technisch opleverbewijs.", workflow: "System" },
        { icon: Activity, label: "Audit", path: `${base}/audit`, description: "Diepgaand technisch audit- en validatiebewijs.", workflow: "System" },
        { icon: Settings, label: "Instellingen", path: "/settings", description: "Beheer ProjectBrain en zijn integraties.", workflow: "System" },
      ],
    },
  ];
};

export const getFlatNavigationItems = (projectId: string | undefined) => getNavigationGroups(projectId).flatMap((group) => group.items);
export const getPrimaryNavigationGroups = (projectId: string | undefined) => getNavigationGroups(projectId).filter((group) => group.level === "primary");
export const getAdvancedNavigationGroups = (projectId: string | undefined) => getNavigationGroups(projectId).filter((group) => group.level === "advanced");

export const getNavigationItemForPath = (pathname: string, projectId: string | undefined) => {
  const normalizedPathname = pathname.replace(/\/$/, "");
  if (projectId && normalizedPathname.startsWith(`/projects/${projectId}/initiatives`)) {
    return getPrimaryPathNavigationItems(projectId).find((item) => item.path.endsWith("/attention"));
  }
  if (projectId && normalizedPathname.startsWith(`/projects/${projectId}/history-technical`)) {
    return getPrimaryPathNavigationItems(projectId).find((item) => item.path.endsWith("/history"));
  }
  return getFlatNavigationItems(projectId)
    .filter((item) => {
      const normalizedItemPath = item.path.replace(/\/$/, "");
      return normalizedPathname === normalizedItemPath || normalizedPathname.startsWith(`${normalizedItemPath}/`);
    })
    .sort((a, b) => b.path.length - a.path.length)[0];
};

export const getPrimaryMobileNavigation = (projectId: string | undefined) => {
  if (!projectId) {
    return [
      ...(projectBrainClientMode === "real" ? [{ icon: House, label: "Home", path: "/portfolio", description: "Home", workflow: "Home" as const }] : []),
      { icon: LayoutGrid, label: "Projecten", path: "/projects", description: "Projecten", workflow: "Home" as const },
      { icon: Compass, label: "Nieuw", path: "/start", description: "Nieuw project", workflow: "Home" as const },
      { icon: Settings, label: "Instellingen", path: "/settings", description: "Instellingen", workflow: "System" as const },
    ];
  }
  return getPrimaryPathNavigationItems(projectId).map((item) => ({ ...item, label: item.shortLabel ?? item.label }));
};

/** Project pages that are reachable by link but have no place in the menu. */
const unlistedProjectPages: Record<string, string> = {
  relationships: "Relaties", "source-library-technical": "Bronnen", brainstorm: "Brainstorm", capture: "Vastleggen", "review-queue": "Beoordelingen", "ai-actions": "AI-acties", blueprint: "Blauwdruk", develop: "Ontwikkelen", "operating-log": "Logboek", "context-packs": "Contextpakketten", execution: "Uitvoering", "execution-feedback": "Uitvoeringsresultaat", "session-packs": "Sessiepakketten", "browser-bridge": "Browserkoppeling", insights: "Inzichten", checks: "Controles", "review-board": "Controles", memory: "Geheugenregels", "memory-rules": "Geheugenregels", prompts: "Promptbouwer", builds: "Bouwlogboek", "build-journal": "Bouwlogboek", "regression-memory": "Regressies", regressions: "Regressies", snapshots: "Momentopnamen", tasks: "Taken", bugs: "Bugs", decisions: "Beslissingen",
};

/** Pages without a menu entry stay findable through search. */
export const getUnlistedNavigationItems = (projectId: string | undefined): NavigationItem[] => {
  if (!projectId) return [];
  const labels = new Set<string>();
  return Object.entries(unlistedProjectPages).flatMap(([segment, label]) => {
    if (labels.has(label) || segment === "source-library-technical") return [];
    labels.add(label);
    return [{ icon: FileText, label, path: `${projectBase(projectId)}/${segment}`, description: "Technische pagina van dit project.", searchTerms: segment, workflow: "System" as const }];
  });
};

export const getNavigationBreadcrumbs = (pathname: string, projectId: string | undefined, projectName?: string) => {
  const normalizedPathname = pathname.replace(/\/$/, "");
  if (normalizedPathname === "/portfolio") return [{ label: "Home", path: "/portfolio" }];
  if (normalizedPathname === "/platform") return [{ label: "Platformbeheer", path: "/platform" }];
  if (normalizedPathname === "/projects") return [{ label: "Projecten", path: "/projects" }];
  if (normalizedPathname === "/start") return [{ label: "Nieuw project", path: "/start" }];
  if (normalizedPathname === "/projects/new") return [
    { label: "Projecten", path: "/projects" },
    { label: "Project instellen", path: "/projects/new" },
  ];

  const matchedItem = getNavigationItemForPath(pathname, projectId);
  const unlistedPage = projectId ? unlistedProjectPages[normalizedPathname.split("/")[3] ?? ""] : undefined;
  // A single opdracht is its own page; Jouw aandacht is only one of the ways to reach it.
  const isRequest = projectId !== undefined && normalizedPathname.startsWith(`/projects/${projectId}/initiatives/`);
  const breadcrumbs = [
    { label: "Projecten", path: "/projects" },
    projectId ? { label: projectName ?? "Project", path: projectRoutePath(projectId, "overview") } : undefined,
    isRequest ? { label: "Opdracht", path: normalizedPathname } : matchedItem && matchedItem.path !== "/projects" ? { label: matchedItem.label, path: matchedItem.path } : unlistedPage ? { label: unlistedPage, path: normalizedPathname } : undefined,
  ].filter(Boolean) as Array<{ label: string; path: string }>;

  return breadcrumbs.filter((crumb, index) => breadcrumbs.findIndex((candidate) => candidate.path === crumb.path) === index);
};
