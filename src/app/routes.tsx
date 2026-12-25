import React from "react";
import { Link, Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { ProjectProvider, useProject } from "@/shared/contexts/ProjectContext";
import AppLayout from "@/components/layout/AppLayout";
import Projects from "@/features/projects/pages/Projects";
import NotFound from "@/shared/pages/NotFound";
import { Button } from "@/components/ui/button";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { resolveProjectResume } from "@/shared/lib/projectResume";
import { projectRoutePath, projectRoutePattern } from "@/shared/lib/routeRegistry";
import { resetApplicationScroll } from "./scrollReset";

const GuidedStart = React.lazy(() => import("@/features/start/pages/GuidedStart"));
const ProjectSetupFlow = React.lazy(() => import("@/features/projects/pages/FirstRunProjectWizard"));
const ProjectOverview = React.lazy(() => import("@/features/projects/pages/ProjectOverview"));
const Workspace = React.lazy(() => import("@/features/projects/pages/Workspace"));
const ProjectResults = React.lazy(() => import("@/features/projects/pages/ProjectResults"));
const ProjectDNA = React.lazy(() => import("@/features/projects/pages/ProjectDNA"));
const RuntimeReadiness = React.lazy(() => import("@/features/projects/pages/RuntimeReadiness"));
const RepositoryAnalysisJobs = React.lazy(() => import("@/features/operations/pages/RepositoryAnalysisJobs"));
const FindingInbox = React.lazy(() => import("@/features/operations/pages/FindingInbox"));
const Insights = React.lazy(() => import("@/features/insights/pages/Insights"));
const ContextPacks = React.lazy(() => import("@/features/context-packs/pages/ContextPacks"));
const FeatureMap = React.lazy(() => import("@/features/features/pages/FeatureMap"));
const FeatureDetail = React.lazy(() => import("@/features/features/pages/FeatureDetail"));
const AIReview = React.lazy(() => import("@/features/checks/pages/AIReview"));
const MemoryRules = React.lazy(() => import("@/features/memory/pages/MemoryRules"));
const PromptGenerator = React.lazy(() => import("@/features/prompts/pages/PromptGenerator"));
const BuildJournal = React.lazy(() => import("@/features/builds/pages/BuildJournal"));
const RegressionMemory = React.lazy(() => import("@/features/regression/pages/RegressionMemory"));
const Tasks = React.lazy(() => import("@/features/tasks/pages/Tasks"));
const Bugs = React.lazy(() => import("@/features/bugs/pages/Bugs"));
const Decisions = React.lazy(() => import("@/features/decisions/pages/Decisions"));
const Relationships = React.lazy(() => import("@/features/relationships/pages/RelationshipGraph"));
const KnowledgeVault = React.lazy(() => import("@/features/knowledge/pages/KnowledgeVault"));
const ArchitectureMap = React.lazy(() => import("@/features/architecture/pages/ArchitectureMap"));
const Snapshots = React.lazy(() => import("@/features/snapshots/pages/Snapshots"));
const SnapshotDetail = React.lazy(() => import("@/features/snapshots/pages/SnapshotDetail"));
const CaptureCenter = React.lazy(() => import("@/features/operations/pages/CaptureCenter"));
const ReviewQueue = React.lazy(() => import("@/features/operations/pages/ReviewQueue"));
const AIActionCenter = React.lazy(() => import("@/features/operations/pages/AIActionCenter"));
const Initiatives = React.lazy(() => import("@/features/operations/pages/Initiatives"));
const InitiativeDetail = React.lazy(() => import("@/features/operations/pages/InitiativeDetail"));
const DocumentationHub = React.lazy(() => import("@/features/operations/pages/DocumentationHub"));
const ExtraSources = React.lazy(() => import("@/features/source-library/pages/ExtraSources"));
const SourceLibrary = React.lazy(() => import("@/features/source-library/pages/SourceLibrary"));
const ProjectActivity = React.lazy(() => import("@/features/history/pages/ProjectActivity"));
const ProjectHistory = React.lazy(() => import("@/features/history/pages/ProjectHistory"));
const ReleaseCenter = React.lazy(() => import("@/features/release/pages/ReleaseCenter"));
const ExecutionCenter = React.lazy(() => import("@/features/execution/pages/ExecutionCenter"));
const ExecutionFeedback = React.lazy(() => import("@/features/execution-feedback/pages/ExecutionFeedback"));
const BuildLoopDashboard = React.lazy(() => import("@/features/build-loop/pages/BuildLoopDashboard"));
const AutoMode = React.lazy(() => import("@/features/autonomy/pages/AutoMode"));
const SessionPacks = React.lazy(() => import("@/features/session-packs/pages/SessionPacks"));
const BrowserBridge = React.lazy(() => import("@/features/browser-bridge/pages/BrowserBridge"));
const SkillLibrary = React.lazy(() => import("@/features/skills/pages/SkillLibrary"));
const CodexHandoffs = React.lazy(() => import("@/features/handoffs/pages/CodexHandoffs"));
const BlueprintEngine = React.lazy(() => import("@/features/blueprint/pages/BlueprintEngine"));
const RepoBuilder = React.lazy(() => import("@/features/repo-builder/pages/RepoBuilder"));
const DevelopmentWorkbench = React.lazy(() => import("@/features/development/pages/DevelopmentWorkbench"));
const ProjectAuditCenter = React.lazy(() => import("@/features/audit/pages/ProjectAuditCenter"));
const BrainstormLab = React.lazy(() => import("@/features/brainstorm/pages/BrainstormLab"));
const OperatingLog = React.lazy(() => import("@/features/operations/pages/OperatingLog"));
const Settings = React.lazy(() => import("@/features/settings/pages/Settings"));
const PortfolioHome = React.lazy(() => import("@/features/portfolio/pages/PortfolioHome"));
const PortfolioCommandCenter = React.lazy(() => import("@/features/portfolio/pages/PortfolioCommandCenter"));

const RouteLoadingFallback = () => (
  <div className="space-y-4" aria-label="ProjectBrain-pagina laden">
    <div className="rounded-lg border border-dashed bg-muted/20 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="h-6 w-28 animate-pulse rounded-full bg-muted" />
        <div className="h-6 w-40 animate-pulse rounded-full bg-muted" />
      </div>
      <div className="mt-4 h-8 w-64 max-w-full animate-pulse rounded-md bg-muted" />
      <div className="mt-3 h-4 w-full max-w-2xl animate-pulse rounded-md bg-muted" />
      <p className="mt-4 text-sm text-muted-foreground">Project laden…</p>
    </div>
    <div className="grid gap-3 md:grid-cols-3">
      <div className="h-28 animate-pulse rounded-lg border bg-muted/40" />
      <div className="h-28 animate-pulse rounded-lg border bg-muted/40" />
      <div className="h-28 animate-pulse rounded-lg border bg-muted/40" />
    </div>
  </div>
);

const lazyElement = (page: React.ReactNode) => <React.Suspense fallback={<RouteLoadingFallback />}>{page}</React.Suspense>;
const ProjectPageScope = ({ children }: { children: React.ReactNode }) => {
  const { projectId } = useParams();
  return <React.Fragment key={projectId}>{lazyElement(children)}</React.Fragment>;
};
const projectElement = (page: React.ReactNode) => <AppLayout><ProjectPageScope>{page}</ProjectPageScope></AppLayout>;

const LocalLabBoundary = ({ children }: { children: React.ReactNode }) => {
  const { projectId } = useParams();
  if (projectBrainClientMode !== "real") return children;
  return <section className="pb-panel mx-auto max-w-2xl">
    <h1 className="text-xl font-semibold tracking-[-0.02em]">Deze module is uitgeschakeld</h1>
    <p className="mt-2 text-sm leading-6 text-muted-foreground">Ze werkt alleen met lokale voorbeeldgegevens. Om te vermijden dat iets bewaard lijkt terwijl dat niet zo is, staat ze uit op een echte ProjectBrain.</p>
    <div className="mt-5 flex flex-wrap gap-2"><Button asChild><Link to={projectRoutePath(projectId ?? "", "overview")}>Naar het overzicht</Link></Button><Button asChild variant="outline"><Link to={projectRoutePath(projectId ?? "", "activity")}>Activiteit bekijken</Link></Button></div>
  </section>;
};
const labElement = (page: React.ReactNode) => projectElement(<LocalLabBoundary>{page}</LocalLabBoundary>);

const ScrollToTop = () => {
  const location = useLocation();
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const main = document.querySelector('[data-projectbrain-main="true"]');
      let focusMain = false;
      try {
        focusMain = window.sessionStorage.getItem("projectbrain.route-visited.v1") === "true";
        window.sessionStorage.setItem("projectbrain.route-visited.v1", "true");
      } catch {
        // A blocked session store should not prevent the page from loading.
      }
      resetApplicationScroll(main instanceof HTMLElement ? main : undefined, window, focusMain);
    });
    return () => cancelAnimationFrame(frame);
  }, [location.pathname]);
  return null;
};

const ProjectRouteSync = () => {
  const location = useLocation();
  const { activeProjectId, projects, setActiveProjectId } = useProject();
  const routeProjectId = React.useMemo(() => {
    const match = location.pathname.match(/^\/projects\/([^/]+)/);
    const projectId = match?.[1] ? decodeURIComponent(match[1]) : "";
    return projectId && projectId !== "new" ? projectId : "";
  }, [location.pathname]);
  const routeProjectExists = React.useMemo(() => projects.some((project) => project.id === routeProjectId), [projects, routeProjectId]);
  React.useEffect(() => {
    if (routeProjectId && routeProjectExists && routeProjectId !== activeProjectId) setActiveProjectId(routeProjectId);
  }, [activeProjectId, routeProjectExists, routeProjectId, setActiveProjectId]);
  return null;
};

const ProjectHomeRedirect = () => {
  const { projectId } = useParams();
  const { projects, projectDataLoading } = useProject();
  const project = projects.find((item) => item.id === projectId);
  const [loading, setLoading] = React.useState(projectBrainClientMode === "real");
  const [route, setRoute] = React.useState<string>();
  const loadGeneration = React.useRef(0);

  React.useEffect(() => {
    if (projectDataLoading) return;
    const generation = ++loadGeneration.current;
    if (!projectId || !project) {
      setLoading(false);
      setRoute(undefined);
      return;
    }
    if (projectBrainClientMode !== "real") {
      setRoute(resolveProjectResume({ projectId, project }).route);
      setLoading(false);
      return;
    }

    setLoading(true);
    void Promise.allSettled([
      import("@/shared/api/realClient").then(({ realClient }) => realClient.initiatives.listFeatureDeliveries(projectId).then((response) => response.data)),
      import("@/shared/api/autonomyApi").then(({ autonomyApi }) => autonomyApi.get(projectId)),
    ]).then(([deliveryResult, autoResult]) => {
      if (generation !== loadGeneration.current) return;
      const deliveries = deliveryResult.status === "fulfilled" ? deliveryResult.value : [];
      const autoState = autoResult.status === "fulfilled" ? autoResult.value : undefined;
      const attentionCount = project.resourceCounts?.attentionItems ?? 0;
      setRoute(resolveProjectResume({
        projectId,
        project,
        deliveries,
        autoState,
        attentionRequired: attentionCount > 0 ? true : undefined,
        attentionDetail: attentionCount ? `${attentionCount} aandachtspunt${attentionCount === 1 ? " wacht" : "en wachten"} op afhandeling.` : undefined,
      }).route);
      setLoading(false);
    });
    return () => { loadGeneration.current += 1; };
  }, [project, projectDataLoading, projectId]);

  if (projectDataLoading || loading) return <RouteLoadingFallback />;
  if (!project) return <ProjectRouteFallback projectId={projectId} />;
  return <Navigate to={route ?? projectRoutePath(project.id, "overview")} replace />;
};

const DefaultHomeRedirect = () => {
  const { activeProjectId, projectDataLoading } = useProject();
  if (projectDataLoading) return <RouteLoadingFallback />;
  if (projectBrainClientMode === "real") return <Navigate to="/portfolio" replace />;
  if (activeProjectId) return <Navigate to={projectRoutePath(activeProjectId, "workspace")} replace />;
  return <Navigate to="/projects" replace />;
};

export const AppRoutes = () => (
  <ProjectProvider>
    <ScrollToTop />
    <ProjectRouteSync />
    <Routes>
      <Route path="/" element={<DefaultHomeRedirect />} />
      <Route path="/start" element={projectElement(lazyElement(<GuidedStart />))} />
      <Route path="/portfolio" element={projectElement(<PortfolioHome />)} />
      <Route path="/platform" element={projectElement(<PortfolioCommandCenter />)} />
      <Route path="/projects" element={projectElement(<Projects />)} />
      <Route path="/projects/new" element={projectElement(<ProjectSetupFlow />)} />
      <Route path="/projects/:projectId" element={<ProjectHomeRedirect />} />
      <Route path={projectRoutePattern("workspace")} element={projectElement(<Workspace />)} />
      <Route path={projectRoutePattern("overview")} element={projectElement(<ProjectOverview />)} />
      <Route path={projectRoutePattern("attention")} element={projectElement(<Initiatives />)} />
      <Route path={projectRoutePattern("results")} element={projectElement(<ProjectResults />)} />
      <Route path="/projects/:projectId/dna" element={projectElement(<ProjectDNA />)} />
      <Route path="/projects/:projectId/runtime" element={projectElement(<RuntimeReadiness />)} />
      <Route path="/projects/:projectId/analysis-jobs" element={projectElement(<RepositoryAnalysisJobs />)} />
      <Route path="/projects/:projectId/findings" element={projectElement(<FindingInbox />)} />
      <Route path="/projects/:projectId/context-packs" element={projectElement(<ContextPacks />)} />
      <Route path="/projects/:projectId/context-packs/:packId" element={projectElement(<ContextPacks />)} />
      <Route path="/projects/:projectId/capture" element={projectElement(<CaptureCenter />)} />
      <Route path="/projects/:projectId/source-library" element={projectElement(<ExtraSources />)} />
      <Route path="/projects/:projectId/source-library-technical" element={projectElement(<SourceLibrary />)} />
      <Route path="/projects/:projectId/brainstorm" element={projectElement(<BrainstormLab />)} />
      <Route path="/projects/:projectId/review-queue" element={projectElement(<ReviewQueue />)} />
      <Route path="/projects/:projectId/ai-actions" element={labElement(<AIActionCenter />)} />
      <Route path="/projects/:projectId/initiatives" element={projectElement(<Initiatives />)} />
      <Route path="/projects/:projectId/initiatives/:initiativeId" element={projectElement(<InitiativeDetail />)} />
      <Route path="/projects/:projectId/documentation" element={projectElement(<DocumentationHub />)} />
      <Route path="/projects/:projectId/blueprint" element={projectElement(<BlueprintEngine />)} />
      <Route path="/projects/:projectId/repo-builder" element={projectElement(<RepoBuilder />)} />
      <Route path="/projects/:projectId/develop" element={projectElement(<DevelopmentWorkbench />)} />
      <Route path="/projects/:projectId/audit" element={projectElement(<ProjectAuditCenter />)} />
      <Route path="/projects/:projectId/operating-log" element={projectElement(<OperatingLog />)} />
      <Route path={projectRoutePattern("activity")} element={projectElement(<ProjectActivity />)} />
      <Route path="/projects/:projectId/history-technical" element={projectElement(<ProjectHistory />)} />
      <Route path="/projects/:projectId/release" element={projectElement(<ReleaseCenter />)} />
      <Route path="/projects/:projectId/build-loop" element={projectElement(<BuildLoopDashboard />)} />
      <Route path="/projects/:projectId/auto" element={projectElement(<AutoMode />)} />
      <Route path="/projects/:projectId/execution" element={projectElement(<ExecutionCenter />)} />
      <Route path="/projects/:projectId/execution-feedback" element={projectElement(<ExecutionFeedback />)} />
      <Route path="/projects/:projectId/session-packs" element={projectElement(<SessionPacks />)} />
      <Route path="/projects/:projectId/browser-bridge" element={labElement(<BrowserBridge />)} />
      <Route path="/projects/:projectId/codex-handoffs" element={projectElement(<CodexHandoffs />)} />
      <Route path="/projects/:projectId/handoffs" element={projectElement(<CodexHandoffs />)} />
      <Route path="/projects/:projectId/skills" element={projectElement(<SkillLibrary />)} />
      <Route path="/projects/:projectId/insights" element={projectElement(<Insights />)} />
      <Route path="/projects/:projectId/knowledge" element={projectElement(<KnowledgeVault />)} />
      <Route path="/projects/:projectId/architecture" element={projectElement(<ArchitectureMap />)} />
      <Route path="/projects/:projectId/features" element={projectElement(<FeatureMap />)} />
      <Route path="/projects/:projectId/features/:featureId" element={projectElement(<FeatureDetail />)} />
      <Route path="/projects/:projectId/checks" element={labElement(<AIReview />)} />
      <Route path="/projects/:projectId/review-board" element={labElement(<AIReview />)} />
      <Route path="/projects/:projectId/memory" element={projectElement(<MemoryRules />)} />
      <Route path="/projects/:projectId/memory-rules" element={projectElement(<MemoryRules />)} />
      <Route path="/projects/:projectId/prompts" element={projectElement(<PromptGenerator />)} />
      <Route path="/projects/:projectId/builds" element={labElement(<BuildJournal />)} />
      <Route path="/projects/:projectId/build-journal" element={labElement(<BuildJournal />)} />
      <Route path="/projects/:projectId/regression-memory" element={labElement(<RegressionMemory />)} />
      <Route path="/projects/:projectId/regressions" element={labElement(<RegressionMemory />)} />
      <Route path="/projects/:projectId/relationships" element={projectElement(<Relationships />)} />
      <Route path="/projects/:projectId/snapshots" element={labElement(<Snapshots />)} />
      <Route path="/projects/:projectId/snapshots/:snapshotId" element={labElement(<SnapshotDetail />)} />
      <Route path="/projects/:projectId/tasks" element={labElement(<Tasks />)} />
      <Route path="/projects/:projectId/bugs" element={labElement(<Bugs />)} />
      <Route path="/projects/:projectId/decisions" element={labElement(<Decisions />)} />
      <Route path="/settings" element={projectElement(<Settings />)} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  </ProjectProvider>
);
