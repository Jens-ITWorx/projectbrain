"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Activity, ArrowRight, Bot, CheckCircle2, Database, GitBranch, RefreshCw, Server, ShieldAlert, ShieldCheck, Wrench } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, PageHeader } from "@/components/ui";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient, type PortfolioRuntime } from "@/shared/api/realClient";
import { useProject } from "@/shared/contexts/ProjectContext";
import { useBackendHealthData, useBackendSystemReadinessData } from "@/shared/hooks/useProjectData";
import { projectBrainBuildIdentityProvided, projectBrainBuildMetadataValues } from "@/shared/lib/buildMetadata";
import { runtimeRunnerCapacity } from "@/shared/lib/activityRuntimePresentation";

type CapabilityState = "available" | "degraded" | "unavailable" | "unknown";
type Capability = { label: string; state: CapabilityState; detail: string; route?: string };

const stateLabel: Record<CapabilityState, string> = {
  available: "Beschikbaar",
  degraded: "Beperkt",
  unavailable: "Niet beschikbaar",
  unknown: "Niet bevestigd",
};

const stateVariant = (state: CapabilityState) => state === "available" ? "secondary" : state === "unavailable" ? "destructive" : "outline";

const RuntimeReadiness = () => {
  const location = useLocation();
  const { activeProjectId, activeProject } = useProject();
  const backend = useBackendHealthData();
  const readiness = useBackendSystemReadinessData();
  const [runtime, setRuntime] = useState<PortfolioRuntime>();
  const [runtimeError, setRuntimeError] = useState<string>();
  const [runtimeLoading, setRuntimeLoading] = useState(projectBrainClientMode === "real");

  const loadRuntime = useCallback(async () => {
    if (projectBrainClientMode !== "real") {
      setRuntime(undefined);
      setRuntimeLoading(false);
      return;
    }
    setRuntimeLoading(true);
    try {
      setRuntime((await realClient.portfolio.getRuntime()).data);
      setRuntimeError(undefined);
    } catch (error) {
      setRuntimeError(error instanceof Error ? error.message : "Uitvoeringsstatus kon niet worden geladen.");
    } finally {
      setRuntimeLoading(false);
    }
  }, []);

  useEffect(() => { void loadRuntime(); }, [loadRuntime]);
  useEffect(() => {
    if (projectBrainClientMode !== "real") return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadRuntime();
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [loadRuntime]);

  const runnerCapacity = useMemo(() => runtimeRunnerCapacity(runtime?.runners ?? []), [runtime?.runners]);
  const system = readiness.data;
  const repositoryCheck = system?.checks.find((check) => check.id === "portfolio-control-plane");
  const capabilities: Capability[] = [
    {
      label: "ProjectBrain API",
      state: backend.data && !backend.error ? "available" : backend.error ? "unavailable" : "unknown",
      detail: backend.data ? `${backend.data.service} reageert vanuit ${backend.data.environment}.` : backend.error?.message ?? "Health-probe loopt nog.",
    },
    {
      label: "Database",
      state: system?.database.reachable ? "available" : system?.database.required ? "unavailable" : system ? "degraded" : "unknown",
      detail: system?.database.reachable ? `${system.database.migrationCount ?? "?"} migraties · ${system.database.projectCount ?? "?"} projecten.` : system?.database.error ?? "Databasebereikbaarheid is nog niet bevestigd.",
    },
    {
      label: "Repositories",
      state: repositoryCheck?.status === "pass" ? "available" : repositoryCheck?.status === "warn" ? "degraded" : repositoryCheck ? "unavailable" : "unknown",
      detail: repositoryCheck?.detail ?? "Repositorykoppelingen zijn nog niet door een actuele probe bevestigd.",
      route: "/platform#portfolio-repositories",
    },
    {
      label: "Runners",
      state: runtime?.availability === "live" && runnerCapacity.online > 0 ? "available" : runtime?.availability === "unavailable" ? "unavailable" : runtime ? "degraded" : "unknown",
      detail: runtime ? `${runnerCapacity.online}/${runnerCapacity.enabled} online · ${runnerCapacity.busy} bezig · ${runnerCapacity.idle} vrij.` : runtimeError ?? "Runnercapaciteit wordt nog geladen.",
      route: "/platform?focus=runners",
    },
    {
      label: "Analyse",
      state: system?.analysisWorker.status === "ready" ? "available" : system?.analysisWorker.status === "degraded" ? "degraded" : system ? "unavailable" : "unknown",
      detail: system?.analysisWorker.status === "ready" ? "Analyseworker meldt actuele beschikbaarheid." : "Analyseworker is beperkt of niet bevestigd.",
      route: "/platform#portfolio-diagnostics",
    },
    {
      label: "Autonome uitvoering",
      state: system?.autonomyExecutor.status === "ready" ? "available" : system?.autonomyExecutor.status === "degraded" ? "degraded" : system ? "unavailable" : "unknown",
      detail: system?.autonomyExecutor.status === "ready" ? "Autonome executor is beschikbaar voor claimbaar werk." : "Executorcapaciteit is beperkt of niet bevestigd.",
      route: activeProjectId ? `/projects/${activeProjectId}/auto` : "/projects",
    },
  ];

  const unavailable = capabilities.filter((item) => item.state === "unavailable").length;
  const degraded = capabilities.filter((item) => item.state === "degraded" || item.state === "unknown").length;
  const overall = unavailable ? "unavailable" : degraded ? "degraded" : "available";
  const overallTitle = overall === "available" ? "ProjectBrain is operationeel" : overall === "degraded" ? "ProjectBrain is gedeeltelijk beschikbaar" : "ProjectBrain heeft een operationeel probleem";
  const buildRevision = projectBrainBuildMetadataValues.find((item) => /commit|revision/i.test(item.label))?.value;
  const showAdvanced = location.hash === "#deep-diagnostics";

  const refreshAll = () => {
    backend.reload();
    readiness.reload();
    void loadRuntime();
  };

  return <div className="min-w-0 space-y-6 overflow-x-hidden">
    <PageHeader
      title="Systeemstatus"
      subtitle="Eerst de functionele beschikbaarheid van ProjectBrain. Ruwe probes, identifiers en specialistische diagnose blijven secundair."
      actions={<Button size="sm" variant="outline" onClick={refreshAll} disabled={backend.isLoading || readiness.isLoading || runtimeLoading}><RefreshCw size={14} className={(backend.isLoading || readiness.isLoading || runtimeLoading) ? "animate-spin" : ""} />Bijwerken</Button>}
    />

    <Card className={`min-w-0 overflow-hidden ${overall === "available" ? "border-emerald-300" : overall === "unavailable" ? "border-destructive/40" : "border-amber-300"}`}>
      <CardContent className="flex min-w-0 flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 gap-3">
          <span className="mt-0.5 shrink-0 rounded-full bg-muted p-2">{overall === "available" ? <CheckCircle2 size={20} className="text-emerald-700" /> : <ShieldAlert size={20} className={overall === "unavailable" ? "text-destructive" : "text-amber-700"} />}</span>
          <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Actuele platformtoestand</p><h2 className="mt-1 break-words text-xl font-semibold">{overallTitle}</h2><p className="mt-1 max-w-3xl break-words text-sm text-muted-foreground">{unavailable ? `${unavailable} kerncapability is niet beschikbaar.` : degraded ? `${degraded} capability is beperkt of nog niet bevestigd.` : "Alle zichtbare kerncapabilities zijn bevestigd."} Technische details veranderen deze gebruikersstatus niet zonder nieuwe probe.</p></div>
        </div>
        <Badge className="max-w-full shrink-0" variant={stateVariant(overall)}>{stateLabel[overall]}</Badge>
      </CardContent>
    </Card>

    <section className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="ProjectBrain-capabilities">
      {capabilities.map((item) => <Card key={item.label} className="min-w-0 overflow-hidden">
        <CardContent className="min-w-0 p-4">
          <div className="flex min-w-0 items-start justify-between gap-3"><div className="min-w-0"><p className="break-words font-semibold">{item.label}</p><p className="mt-1 break-words text-sm leading-5 text-muted-foreground [overflow-wrap:anywhere]">{item.detail}</p></div><Badge className="max-w-[45%] shrink-0 whitespace-normal text-center" variant={stateVariant(item.state)}>{stateLabel[item.state]}</Badge></div>
          {item.route ? <Button asChild size="sm" variant="ghost" className="mt-2 max-w-full px-0"><Link className="min-w-0" to={item.route}>Openen <ArrowRight size={13} /></Link></Button> : null}
        </CardContent>
      </Card>)}
    </section>

    <Card id="release-ops" className="min-w-0 overflow-hidden scroll-mt-24 border-primary/25">
      <CardHeader className="min-w-0"><CardTitle className="flex min-w-0 items-center gap-2"><GitBranch size={18} className="shrink-0" /><span className="break-words">Deployment & release</span></CardTitle><CardDescription className="break-words [overflow-wrap:anywhere]">ProjectBrain gebruikt één productiepad: protected-main push → signed runnerless webhook → exact-SHA managed validation → root-owned deployment controller → verified receipt.</CardDescription></CardHeader>
      <CardContent className="grid min-w-0 gap-3 md:grid-cols-3">
        <div className="min-w-0 overflow-hidden rounded-lg border p-3"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Bron</p><p className="mt-1 break-words font-semibold">Protected main</p><p className="mt-1 break-words text-xs text-muted-foreground">Geen Gitea Actions-job mag productie rechtstreeks muteren.</p></div>
        <div className="min-w-0 overflow-hidden rounded-lg border p-3"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Validatiecontract</p><p className="mt-1 break-words font-semibold [overflow-wrap:anywhere]">Managed validation / full (push)</p><p className="mt-1 break-words text-xs text-muted-foreground">De controller wacht op exact deze context voor dezelfde immutable revision.</p></div>
        <div className="min-w-0 overflow-hidden rounded-lg border p-3"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Running build</p><p className="mt-1 break-all font-semibold" title={buildRevision}>{projectBrainBuildIdentityProvided ? buildRevision ?? "Build metadata beschikbaar" : "Build-identiteit niet geïnjecteerd"}</p><p className="mt-1 break-words text-xs text-muted-foreground">Deployment geldt pas als bewezen wanneer een verified receipt/runtimebewijs aan de revision gekoppeld is.</p></div>
      </CardContent>
    </Card>

    <Card id="build-metadata" className="min-w-0 overflow-hidden scroll-mt-24">
      <CardHeader><CardTitle className="flex items-center gap-2"><Activity size={18} className="shrink-0" />Build-identiteit</CardTitle><CardDescription>Controleer welke build de browser rapporteert zonder een handmatige Tower-deployflow te suggereren.</CardDescription></CardHeader>
      <CardContent className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">{projectBrainBuildMetadataValues.map((item) => <div key={item.label} className="min-w-0 overflow-hidden rounded-lg border p-3"><div className="flex min-w-0 items-center justify-between gap-2"><p className="min-w-0 break-words text-xs font-semibold uppercase tracking-wide text-muted-foreground">{item.label}</p><Badge className="shrink-0" variant={item.provided ? "secondary" : "outline"}>{item.provided ? "Bevestigd" : "Ontbreekt"}</Badge></div><p className="mt-2 break-all font-mono text-xs">{item.value}</p></div>)}</CardContent>
    </Card>

    <div className="grid min-w-0 gap-4 lg:grid-cols-2">
      <Card id="product-audit" className="min-w-0 overflow-hidden scroll-mt-24"><CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck size={18} />Productkwaliteit</CardTitle><CardDescription>UX- en productbevindingen horen bij de actuele productaudit, niet bij runtime-internals.</CardDescription></CardHeader><CardContent><Button asChild variant="outline"><Link to={activeProjectId ? `/projects/${activeProjectId}/activity` : "/portfolio"}>Actuele projectactiviteit <ArrowRight size={14} /></Link></Button></CardContent></Card>
      <Card id="post-rc-rollback" className="min-w-0 overflow-hidden scroll-mt-24"><CardHeader><CardTitle className="flex items-center gap-2"><Wrench size={18} />Herstel & rollback</CardTitle><CardDescription>Rollback is een gecontroleerde operatoractie. De UI toont geen losse shellcommando’s als dagelijkse workflow.</CardDescription></CardHeader><CardContent><p className="break-words text-sm text-muted-foreground">Gebruik deployment evidence en de root-owned controllerstatus om rollback of herstel te beoordelen. Een release is pas veilig afgerond wanneer runtime-verificatie aanwezig is.</p></CardContent></Card>
    </div>

    <details id="deep-diagnostics" className="min-w-0 overflow-hidden scroll-mt-24 rounded-xl border bg-card" open={showAdvanced || undefined}>
      <summary className="flex min-w-0 cursor-pointer list-none items-center justify-between gap-3 p-4 font-semibold"><span className="flex min-w-0 items-center gap-2"><Server size={17} className="shrink-0" /><span className="break-words">Technische diagnose</span></span><span className="shrink-0 text-xs font-normal text-muted-foreground">Ruwe probes en identifiers</span></summary>
      <div className="grid min-w-0 gap-3 border-t p-4 md:grid-cols-2">
        <div className="min-w-0 overflow-hidden rounded-lg border p-3"><p className="flex items-center gap-2 font-semibold"><Database size={15} className="shrink-0" />Backend / database</p><p className="mt-2 break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">Clientmodus: {projectBrainClientMode}. Data source: {system?.dataSource ?? "onbekend"}. Database bereikbaar: {system?.database.reachable ? "ja" : "nee/niet bevestigd"}.</p></div>
        <div className="min-w-0 overflow-hidden rounded-lg border p-3"><p className="flex items-center gap-2 font-semibold"><Bot size={15} className="shrink-0" />Executors</p><p className="mt-2 break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">Runners: {runnerCapacity.total} totaal · {runnerCapacity.online} online · {runnerCapacity.busy} bezig. Auto executor: {system?.autonomyExecutor.status ?? "onbekend"}.</p></div>
        <div className="min-w-0 overflow-hidden rounded-lg border p-3 md:col-span-2"><p className="font-semibold">Actief project</p><p className="mt-2 break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">{activeProject?.name ?? activeProjectId ?? "Geen actief project"}. Gebruik Activity voor live uitvoering, Auto Mode voor scheduling/recovery en Results voor bewezen oplevering.</p></div>
      </div>
    </details>
  </div>;
};

export default RuntimeReadiness;
