import { useCallback, useEffect, useMemo, useState } from "react";
import { Bot, Cloud, Database, GitBranch, LockKeyhole, RefreshCw, ShieldCheck, Wrench } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { realClient, type PortfolioRuntime } from "@/shared/api/realClient";
import { useBackendSystemReadinessData } from "@/shared/hooks/useProjectData";
import { runtimeRunnerCapacity } from "@/shared/lib/activityRuntimePresentation";
import { useProject } from "@/shared/contexts/ProjectContext";

export const ManagementOverview = () => {
  const readiness = useBackendSystemReadinessData();
  const { activeProjectId } = useProject();
  const [runtime, setRuntime] = useState<PortfolioRuntime>();
  const [runtimeError, setRuntimeError] = useState<string>();
  const loadRuntime = useCallback(async () => {
    try { setRuntime((await realClient.portfolio.getRuntime()).data); setRuntimeError(undefined); }
    catch (error) { setRuntimeError(error instanceof Error ? error.message : "Runtime niet beschikbaar"); }
  }, []);
  useEffect(() => { void loadRuntime(); }, [loadRuntime]);

  const capacity = useMemo(() => runtimeRunnerCapacity(runtime?.runners ?? []), [runtime?.runners]);
  const repositoryCheck = readiness.data?.checks.find((check) => check.id === "portfolio-control-plane");
  const systemRoute = activeProjectId ? `/projects/${activeProjectId}/runtime` : "/platform#portfolio-diagnostics";
  const autoRoute = activeProjectId ? `/projects/${activeProjectId}/auto` : "/projects";
  const areas = [
    { title: "Verbindingen", description: repositoryCheck?.detail ?? "Repository- en ChatGPT-verbindingen", status: repositoryCheck?.status === "pass" ? "Gezond" : repositoryCheck?.status === "warn" ? "Beperkt" : "Controleren", route: "/settings#connections", icon: GitBranch },
    { title: "Uitvoerders", description: runtime ? `${capacity.online}/${capacity.enabled} runners online · ${capacity.busy} bezig` : runtimeError ?? "Runnercapaciteit laden", status: runtime?.availability === "live" && capacity.online ? "Beschikbaar" : runtime ? "Beperkt" : "Controleren", route: "/platform?focus=runners", icon: Bot },
    { title: "Automatisering", description: runtime ? `${runtime.autonomy.counts.activeProjects} actief · ${runtime.autonomy.counts.pendingWorkItems} open werkitems` : "Auto Mode en herstel", status: readiness.data?.autonomyExecutor.status === "ready" ? "Beschikbaar" : readiness.data ? "Beperkt" : "Controleren", route: autoRoute, icon: RefreshCw },
    { title: "Opslag", description: readiness.data?.database.reachable ? `${readiness.data.database.projectCount ?? "?"} projecten · ${readiness.data.database.migrationCount ?? "?"} migraties` : readiness.data?.database.error ?? "Database nog niet bevestigd", status: readiness.data?.database.reachable ? "Gezond" : readiness.data ? "Probleem" : "Controleren", route: systemRoute, icon: Database },
    { title: "Back-up en herstel", description: "Herstelstatus en rollback via gecontroleerde operatorflow", status: "Operatorflow", route: `${systemRoute}#post-rc-rollback`, icon: Cloud },
    { title: "Beveiliging", description: "Identiteit, rechten en veilige wijzigingen", status: "Server-side", route: "/settings#identity", icon: LockKeyhole },
    { title: "Deployment", description: "Runnerless protected-main delivery met exact-SHA validation en verified receipt", status: "Runnerless", route: `${systemRoute}#release-ops`, icon: Wrench },
  ] as const;

  return <Card>
    <CardHeader className="pb-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2"><ShieldCheck size={18} />Beheerstatus</CardTitle><CardDescription>Waar mogelijk toont dit overzicht de actuele capability-status in plaats van alleen waar de instelling zich bevindt.</CardDescription></div><Button size="sm" variant="outline" onClick={() => { readiness.reload(); void loadRuntime(); }}><RefreshCw size={14} />Bijwerken</Button></div></CardHeader>
    <CardContent className="grid gap-x-5 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
      {areas.map(({ title, description, status, route, icon: Icon }) => <Link key={title} to={route} className="flex items-start gap-3 rounded-md border-b px-2 py-3 transition hover:border-primary/40 hover:bg-muted/30"><span className="rounded-md bg-muted p-2"><Icon size={16} /></span><span className="min-w-0 flex-1"><span className="block text-sm font-medium">{title}</span><span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{description}</span></span><Badge className="ml-auto shrink-0" variant={status === "Gezond" || status === "Beschikbaar" || status === "Runnerless" ? "secondary" : status === "Probleem" ? "destructive" : "outline"}>{status}</Badge></Link>)}
    </CardContent>
  </Card>;
};
