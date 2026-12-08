"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { Activity, AlertTriangle, ArrowRight, Bot, CheckCircle2, ChevronDown, FolderGit2, GitBranch, Loader2, PlayCircle, RefreshCw, Server, ShieldAlert, Sparkles, Square, UsersRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/shared/contexts/AuthContext";
import { useProject } from "@/shared/contexts/ProjectContext";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient, type PortfolioAnalysisJob, type PortfolioAnalysisResult, type PortfolioControlPlane, type PortfolioReconciliation, type PortfolioRepositoryRecord } from "@/shared/api/realClient";
import { PortfolioRuntimeDashboard } from "../components/PortfolioRuntimeDashboard";
import { ProjectBrainDiagnostics } from "../components/ProjectBrainDiagnostics";

const statusCopy: Record<PortfolioRepositoryRecord["status"], string> = {
  discovered: "Onboarding nodig",
  onboarded: "Gekoppeld",
  excluded: "Uitgesloten",
  unavailable: "Niet bereikbaar",
};
const activeJobStatuses = new Set(["queued", "running"]);

const PortfolioCommandCenter = () => {
  const { toast } = useToast();
  const { user } = useAuth();
  const { reloadProjectData } = useProject();
  const [searchParams, setSearchParams] = useSearchParams();
  const [controlPlane, setControlPlane] = useState<PortfolioControlPlane>();
  const [preview, setPreview] = useState<PortfolioReconciliation>();
  const [analysisJob, setAnalysisJob] = useState<PortfolioAnalysisJob>();
  const [analysisResults, setAnalysisResults] = useState<PortfolioAnalysisResult[]>([]);
  const [resultsCursor, setResultsCursor] = useState<string>();
  const [resultsJobId, setResultsJobId] = useState<string>();
  const [loadingResults, setLoadingResults] = useState(false);
  const [busy, setBusy] = useState<"load" | "preview" | "apply" | "scan" | "cancel" | "exclude">();
  const [error, setError] = useState<string>();
  const [exclusionTarget, setExclusionTarget] = useState<string>();
  const [exclusionReason, setExclusionReason] = useState("");
  const [visibleRepositoryCount, setVisibleRepositoryCount] = useState(6);
  const [analysisExpanded, setAnalysisExpanded] = useState(searchParams.get("focus") === "analysis");
  const isReal = projectBrainClientMode === "real";
  const selectedJobId = searchParams.get("analysis") ?? controlPlane?.analysis.activeJobId ?? controlPlane?.analysis.latestJob?.id;
  const focus = searchParams.get("focus");
  const analysisIsActive = Boolean(analysisJob && activeJobStatuses.has(analysisJob.status));

  const load = useCallback(async (quiet = false) => {
    if (!isReal) return;
    if (!quiet) setBusy("load");
    setError(undefined);
    try { setControlPlane((await realClient.portfolio.getControlPlane()).data); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Het portfolio kon niet worden geladen."); }
    finally { if (!quiet) setBusy(undefined); }
  }, [isReal]);

  const refreshAnalysis = useCallback(async (jobId: string) => {
    try { setAnalysisJob((await realClient.portfolio.getAnalysisJob(jobId)).data.job); }
    catch { /* Een verlopen job mag de rest van de control-plane niet blokkeren. */ }
  }, []);

  const loadResults = useCallback(async (jobId: string, cursor?: string, append = false) => {
    setLoadingResults(true);
    try {
      const page = (await realClient.portfolio.getAnalysisResults(jobId, { cursor, pageSize: 8, characterBudget: 16_000 })).data;
      setAnalysisResults((current) => append ? [...current, ...page.items] : page.items);
      setResultsCursor(page.nextCursor);
      setResultsJobId(jobId);
      setAnalysisJob(page.job);
    } catch (caught) {
      toast({ title: "Analyseresultaten niet beschikbaar", description: caught instanceof Error ? caught.message : "Onbekende fout", variant: "destructive" });
    } finally { setLoadingResults(false); }
  }, [toast]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (selectedJobId) void refreshAnalysis(selectedJobId); }, [refreshAnalysis, selectedJobId]);
  useEffect(() => {
    const refreshVisibleState = () => {
      if (document.visibilityState !== "visible") return;
      void load(true);
      if (selectedJobId && analysisIsActive) void refreshAnalysis(selectedJobId);
    };
    const timer = window.setInterval(refreshVisibleState, analysisIsActive ? 5_000 : 30_000);
    document.addEventListener("visibilitychange", refreshVisibleState);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshVisibleState);
    };
  }, [analysisIsActive, load, refreshAnalysis, selectedJobId]);
  useEffect(() => {
    if (!analysisJob || activeJobStatuses.has(analysisJob.status) || resultsJobId === analysisJob.id) return;
    void loadResults(analysisJob.id);
  }, [analysisJob, loadResults, resultsJobId]);
  useEffect(() => {
    if (!focus) return;
    window.setTimeout(() => document.getElementById(`portfolio-${focus}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }, [focus]);
  useEffect(() => {
    if (analysisIsActive || focus === "analysis") setAnalysisExpanded(true);
  }, [analysisIsActive, focus]);

  const previewReconciliation = async () => {
    setBusy("preview");
    try { setPreview((await realClient.portfolio.reconcile({ dryRun: true })).data); }
    catch (caught) { toast({ title: "Voorcontrole mislukt", description: caught instanceof Error ? caught.message : "Onbekende fout", variant: "destructive" }); }
    finally { setBusy(undefined); }
  };

  const applyReconciliation = async () => {
    if (!preview) return;
    setBusy("apply");
    try {
      const repositoryFullNames = preview.candidates?.map((candidate) => candidate.fullName).sort() ?? [];
      if (preview.candidateCount > 0 && repositoryFullNames.length !== preview.candidateCount) {
        setPreview(undefined);
        toast({ title: "Nieuwe voorcontrole nodig", description: "De gecontroleerde repositories konden niet eenduidig worden vastgezet. Voer de voorcontrole opnieuw uit voordat je wijzigingen toepast.", variant: "destructive" });
        return;
      }
      const currentPreview = (await realClient.portfolio.reconcile({ dryRun: true })).data;
      const previewSignature = JSON.stringify({
        candidates: (preview.candidates ?? []).map((candidate) => `${candidate.fullName}:${candidate.action}:${candidate.accessMode}`).sort(),
        candidateCount: preview.candidateCount,
        policyCandidateCount: preview.policyCandidateCount,
        webhookCandidateCount: preview.webhookCandidateCount,
      });
      const currentSignature = JSON.stringify({
        candidates: (currentPreview.candidates ?? []).map((candidate) => `${candidate.fullName}:${candidate.action}:${candidate.accessMode}`).sort(),
        candidateCount: currentPreview.candidateCount,
        policyCandidateCount: currentPreview.policyCandidateCount,
        webhookCandidateCount: currentPreview.webhookCandidateCount,
      });
      if (previewSignature !== currentSignature) {
        setPreview(currentPreview);
        toast({ title: "Voorcontrole is gewijzigd", description: "De repositorytoestand veranderde sinds je vorige controle. Bekijk de bijgewerkte aantallen en bevestig daarna opnieuw." });
        return;
      }

      const result = (await realClient.portfolio.reconcile({
        dryRun: false,
        repositoryFullNames: repositoryFullNames.length ? repositoryFullNames : undefined,
      })).data;
      toast({ title: "Portfolio bijgewerkt", description: `${result.onboardedCount} repository(s) gekoppeld, ${result.policyAlignedCount} beleid(en) en ${result.webhookAlignedCount} webhook(s) afgestemd; ${result.failedCount + result.webhookFailedCount} mislukt.` });
      setPreview(undefined);
      await Promise.all([load(), reloadProjectData()]);
    } catch (caught) { toast({ title: "Onboarding mislukt", description: caught instanceof Error ? caught.message : "Onbekende fout", variant: "destructive" }); }
    finally { setBusy(undefined); }
  };

  const startAnalysis = async () => {
    setBusy("scan");
    try {
      const result = (await realClient.portfolio.startAnalysis()).data;
      setAnalysisResults([]); setResultsCursor(undefined); setResultsJobId(undefined);
      setSearchParams({ analysis: result.job.id, focus: "analysis" });
      await Promise.all([load(), refreshAnalysis(result.job.id)]);
      toast({ title: result.deduplicated ? "Analyse loopt al" : "Portfolioanalyse gestart", description: "Voortgang en resultaten blijven zichtbaar in deze cockpit." });
    } catch (caught) { toast({ title: "Analyse kon niet starten", description: caught instanceof Error ? caught.message : "Onbekende fout", variant: "destructive" }); }
    finally { setBusy(undefined); }
  };

  const cancelAnalysis = async () => {
    if (!analysisJob) return;
    setBusy("cancel");
    try {
      setAnalysisJob((await realClient.portfolio.cancelAnalysis(analysisJob.id)).data.job);
      toast({ title: "Annulering aangevraagd", description: "De worker stopt veilig na de lopende repositorystap." });
    } catch (caught) { toast({ title: "Annuleren mislukt", description: caught instanceof Error ? caught.message : "Onbekende fout", variant: "destructive" }); }
    finally { setBusy(undefined); }
  };

  const excludeRepository = async () => {
    if (!exclusionTarget || exclusionReason.trim().length < 3) return;
    setBusy("exclude");
    try {
      await realClient.portfolio.excludeRepository(exclusionTarget, exclusionReason.trim());
      setExclusionTarget(undefined); setExclusionReason("");
      await load();
    } catch (caught) { toast({ title: "Uitsluiting mislukt", description: caught instanceof Error ? caught.message : "Onbekende fout", variant: "destructive" }); }
    finally { setBusy(undefined); }
  };

  const atRiskProjects = useMemo(() => (controlPlane?.projects ?? [])
    .filter((project) => project.healthStatus !== "healthy")
    .sort((left, right) => left.health - right.health)
    .slice(0, 8), [controlPlane]);
  const discovered = controlPlane?.repositories.filter((repository) => repository.status === "discovered") ?? [];
  const visibleDiscovered = discovered.slice(0, visibleRepositoryCount);
  const hiddenRepositoryCount = Math.max(0, discovered.length - visibleDiscovered.length);
  const visiblePriorities = useMemo(() => {
    if (!controlPlane) return [];
    let duplicateRemoved = false;
    return controlPlane.priorities.filter((priority) => {
      if (!duplicateRemoved && priority.route === controlPlane.nextAction.route) {
        duplicateRemoved = true;
        return false;
      }
      return true;
    });
  }, [controlPlane]);
  const criticalRoute = controlPlane?.priorities.find((priority) => priority.id === "critical-findings" || priority.id === "regressions")?.route ?? "/projects";
  const approvalRoute = controlPlane?.priorities.find((priority) => priority.id === "approvals")?.route ?? "/projects";
  const progress = analysisJob?.progressTotal ? Math.round(analysisJob.progressCurrent / analysisJob.progressTotal * 100) : 0;

  if (!isReal) return <Navigate to="/projects" replace />;

  return <div className="space-y-6">
    <section className="flex flex-col gap-4 border-b pb-6 lg:flex-row lg:items-end lg:justify-between" aria-labelledby="portfolio-command-title">
      <div className="max-w-3xl"><div className="flex flex-wrap gap-2"><Badge><Bot size={13} /> Centrale control plane</Badge>{controlPlane?.autoOnboardEnabled ? <Badge variant="secondary"><Sparkles size={13} /> Nieuwe repositories automatisch gekoppeld</Badge> : null}</div><h1 id="portfolio-command-title" className="mt-3 text-3xl font-semibold tracking-tight">Wat vraagt nu je aandacht?</h1><p className="mt-2 text-sm leading-6 text-muted-foreground">ProjectBrain kiest de volgende actie. Specialistische modules blijven beschikbaar, maar staan niet langer in de weg van je dagelijkse flow.</p></div>
      <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => void load()} disabled={Boolean(busy)}><RefreshCw size={15} className={busy === "load" ? "animate-spin" : ""} /> Vernieuwen</Button>{user?.role === "owner" ? <Button onClick={() => void startAnalysis()} disabled={Boolean(busy)}><PlayCircle size={15} /> Portfolio analyseren</Button> : null}</div>
    </section>

    {error ? <Card className="border-destructive"><CardHeader><CardTitle className="text-destructive">Portfolio tijdelijk niet beschikbaar</CardTitle><CardDescription>{error}</CardDescription></CardHeader><CardContent><Button variant="outline" onClick={() => void load()}>Opnieuw proberen</Button></CardContent></Card> : null}
    {busy === "load" && !controlPlane ? <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="animate-spin" size={16} /> Centrale toestand laden…</div> : null}

    {controlPlane ? <>
      <Card className={controlPlane.nextAction.severity === "critical" ? "border-red-300" : "border-primary/30"}>
        <CardContent className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between"><div className="flex gap-3"><div className="mt-0.5 rounded-full bg-primary/10 p-2 text-primary"><ArrowRight size={20} /></div><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Beste volgende actie</p><h2 className="mt-1 text-lg font-semibold">{controlPlane.nextAction.label}</h2><p className="mt-1 max-w-2xl text-sm text-muted-foreground">{controlPlane.nextAction.description}</p></div></div><Button asChild><Link to={controlPlane.nextAction.route}>{controlPlane.nextAction.actionLabel}<ArrowRight size={15} /></Link></Button></CardContent>
      </Card>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Portfolio kernsignalen">
        <Link to="/portfolio?focus=repositories"><Card className="h-full transition hover:border-primary/40"><CardContent className="flex items-center gap-3 p-4"><FolderGit2 className="text-primary" /><div><strong className="text-xl">{controlPlane.coverage.onboardedRepositories}/{controlPlane.coverage.visibleRepositories}</strong><p className="text-xs text-muted-foreground">repositories centraal beheerd</p></div></CardContent></Card></Link>
        <Link to={criticalRoute}><Card className={`h-full transition hover:border-primary/40 ${controlPlane.findings.bySeverity.critical ? "border-red-300" : ""}`}><CardContent className="flex items-center gap-3 p-4"><ShieldAlert className="text-red-600" /><div><strong className="text-xl">{controlPlane.findings.bySeverity.critical}</strong><p className="text-xs text-muted-foreground">kritiek · {controlPlane.findings.openIssues} open issues</p></div></CardContent></Card></Link>
        <Link to={approvalRoute}><Card className="h-full transition hover:border-primary/40"><CardContent className="flex items-center gap-3 p-4"><CheckCircle2 className="text-amber-600" /><div><strong className="text-xl">{controlPlane.deliveries.awaitingApproval}</strong><p className="text-xs text-muted-foreground">plannen wachten op jou</p></div></CardContent></Card></Link>
        <Link to="/portfolio?focus=analysis"><Card className="h-full transition hover:border-primary/40"><CardContent className="flex items-center gap-3 p-4"><Server className="text-emerald-600" /><div><strong className="text-xl capitalize">{controlPlane.analysis.workerStatus}</strong><p className="text-xs text-muted-foreground">analyseworker · {analysisJob ? `${progress}%` : "idle"}</p></div></CardContent></Card></Link>
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <Card><CardHeader><CardTitle className="flex items-center gap-2"><AlertTriangle size={18} /> Actiewachtrij</CardTitle><CardDescription>De primaire actie staat hierboven; hier zie je alleen de overige beslissingen.</CardDescription></CardHeader><CardContent className="space-y-2">{visiblePriorities.length ? visiblePriorities.map((priority) => <Link key={priority.id} to={priority.route} className="flex items-center justify-between gap-3 rounded-lg border p-3 transition hover:border-primary/40 hover:bg-muted/30"><div><p className="font-medium">{priority.label}</p><p className="mt-1 text-xs text-muted-foreground">{priority.description}</p></div><div className="flex items-center gap-2"><Badge variant={priority.severity === "critical" ? "destructive" : "secondary"}>{priority.count}</Badge><ArrowRight size={15} className="text-muted-foreground" /></div></Link>) : <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 size={16} /> Geen andere urgente portfolioacties.</div>}</CardContent></Card>
        <Card id="portfolio-repositories"><CardHeader><CardTitle className="flex items-center gap-2"><UsersRound size={18} /> Wat wordt beheerd?</CardTitle><CardDescription>Projectgeheugens en repositories zijn verwant, maar niet hetzelfde.</CardDescription></CardHeader><CardContent className="space-y-3"><div className="grid grid-cols-2 gap-3"><div className="rounded-lg border p-3"><strong className="text-2xl">{controlPlane.coverage.repositoryBackedProjects}</strong><p className="text-xs text-muted-foreground">projecten met repository</p></div><div className="rounded-lg border p-3"><strong className="text-2xl">{controlPlane.coverage.standaloneProjects}</strong><p className="text-xs text-muted-foreground">interne/zelfstandige projectgeheugens</p></div></div><p className="text-xs leading-5 text-muted-foreground">Totaal {controlPlane.coverage.projects} ProjectBrain-projecten en {controlPlane.coverage.visibleRepositories} zichtbare Gitea-repositories. Een zelfstandig project kan documentatie of intern werk bevatten zonder eigen repository.</p><Button asChild variant="outline" size="sm"><Link to="/projects">Projectlijst openen</Link></Button></CardContent></Card>
      </section>

      <PortfolioRuntimeDashboard />

      <ProjectBrainDiagnostics />

      <details id="portfolio-analysis" className="group rounded-xl border bg-card" open={analysisExpanded} onToggle={(event) => setAnalysisExpanded(event.currentTarget.open)}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-xl p-5 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
          <span className="min-w-0">
            <span className="flex items-center gap-2 text-lg font-semibold"><Activity size={18} /> Portfolioanalyse</span>
            <span className="mt-1 block line-clamp-2 text-sm text-muted-foreground">{analysisJob?.summaryText ?? controlPlane.analysis.latestJob?.summaryText ?? "Open voor analysevoortgang en resultaten."}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2"><Badge variant={analysisIsActive ? "default" : "secondary"}>{analysisIsActive ? `${progress}% actief` : analysisJob?.status ?? "gesloten"}</Badge><ChevronDown size={17} className="transition-transform group-open:rotate-180" aria-hidden="true" /></span>
        </summary>
        <div className="space-y-4 border-t p-5">
          {analysisJob ? <><div className="flex items-center justify-between gap-3 text-sm"><span className="font-medium capitalize">{analysisJob.status}</span><span className="text-muted-foreground">{analysisJob.progressCurrent}/{analysisJob.progressTotal} repositories</span></div><Progress value={progress} /><div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><div className="rounded-lg bg-muted p-3"><strong>{progress}%</strong><p className="text-xs text-muted-foreground">voortgang</p></div><div className="rounded-lg bg-muted p-3"><strong>{analysisJob.summaryJson?.succeeded ?? 0}</strong><p className="text-xs text-muted-foreground">geslaagd</p></div><div className="rounded-lg bg-muted p-3"><strong>{analysisJob.summaryJson?.findingCount ?? 0}</strong><p className="text-xs text-muted-foreground">bevindingen</p></div><div className="rounded-lg bg-muted p-3"><strong>{analysisJob.summaryJson?.failed ?? 0}</strong><p className="text-xs text-muted-foreground">mislukt</p></div></div>{activeJobStatuses.has(analysisJob.status) && user?.role === "owner" ? <Button variant="destructive" size="sm" disabled={busy === "cancel"} onClick={() => void cancelAnalysis()}><Square size={14} /> Veilig stoppen</Button> : null}</> : <p className="text-sm text-muted-foreground">Nog geen analysejob geselecteerd.</p>}
          {loadingResults ? <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={16} className="animate-spin" /> Resultaten laden…</div> : null}
          {analysisResults.length ? <div className="space-y-2"><h3 className="text-sm font-semibold">Resultaten</h3>{analysisResults.map((result) => <Link key={`${result.repositoryId}-${result.repository}`} to={result.projectSlug ? `/projects/${result.projectSlug}/findings` : "/portfolio"} className="flex items-center justify-between gap-3 rounded-lg border p-3 transition hover:border-primary/40"><div><p className="text-sm font-medium">{result.repository}</p><p className="mt-1 text-xs text-muted-foreground">{result.summary ?? result.errorCode ?? result.status}</p></div><Badge variant={result.status === "succeeded" ? "secondary" : "destructive"}>{result.findingCount} findings</Badge></Link>)}{resultsCursor && analysisJob ? <Button variant="outline" size="sm" onClick={() => void loadResults(analysisJob.id, resultsCursor, true)}>Volgende resultaten laden</Button> : null}</div> : null}
        </div>
      </details>

      <Card id="portfolio-onboarding">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><GitBranch size={18} /> Repository-onboarding</CardTitle>
          <CardDescription>{discovered.length ? `${discovered.length} repository(s) zijn ontdekt maar nog niet gekoppeld.` : "Alle zichtbare repositories hebben een duurzame beslissing."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {visibleDiscovered.map((repository) => (
            <div key={repository.id} className="rounded-lg border p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0"><p className="truncate font-medium">{repository.fullName}</p><p className="text-xs text-muted-foreground">{repository.defaultBranch} · {repository.canPush ? "lezen/schrijven" : "alleen-lezen"}</p></div>
                <Badge variant="outline">{statusCopy[repository.status]}</Badge>
              </div>
              {user?.role === "owner" ? <div className="mt-2"><Button size="sm" variant="ghost" onClick={() => { setExclusionTarget(repository.id); setExclusionReason(""); }}>Bewust uitsluiten</Button></div> : null}
              {exclusionTarget === repository.id ? <div className="mt-2 flex flex-col gap-2 sm:flex-row"><Input value={exclusionReason} onChange={(event) => setExclusionReason(event.target.value)} placeholder="Reden voor duurzame uitsluiting…" /><Button size="sm" variant="destructive" disabled={exclusionReason.trim().length < 3 || busy === "exclude"} onClick={() => void excludeRepository()}>Bevestig</Button></div> : null}
            </div>
          ))}
          {hiddenRepositoryCount ? (
            <Button variant="outline" size="sm" onClick={() => setVisibleRepositoryCount((count) => count + 12)}>
              Nog {Math.min(12, hiddenRepositoryCount)} repositories tonen <ChevronDown size={14} />
            </Button>
          ) : null}
          {user?.role === "owner" ? (
            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
              <Button variant="outline" onClick={() => void previewReconciliation()} disabled={Boolean(busy)}>{busy === "preview" ? <Loader2 size={15} className="animate-spin" /> : null} Voorcontrole</Button>
              {preview ? <span className="text-xs text-muted-foreground" role="status">Gecontroleerd: {preview.candidateCount} repo(s), {preview.policyCandidateCount} beleid(en), {preview.webhookCandidateCount} webhook(s).</span> : null}
              {preview && (preview.candidateCount > 0 || preview.webhookCandidateCount > 0 || preview.policyCandidateCount > 0) ? <Button onClick={() => void applyReconciliation()} disabled={Boolean(busy)}>{busy === "apply" ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} Gecontroleerde wijzigingen toepassen</Button> : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {atRiskProjects.length ? <Card><CardHeader><CardTitle>Projecten met technische signalen</CardTitle><CardDescription>Deze repositorybevindingen zijn controleerbaar en tellen niet automatisch als menselijke aandacht.</CardDescription></CardHeader><CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">{atRiskProjects.map((project) => <Link key={project.id} to={`/projects/${project.id}/findings`} className="rounded-lg border p-3 transition hover:border-primary/50"><div className="flex items-center justify-between gap-2"><p className="truncate font-medium">{project.name}</p><Badge variant={project.healthStatus === "risk" || project.healthStatus === "blocked" ? "destructive" : "secondary"}>{project.healthStatus === "risk" || project.healthStatus === "blocked" ? "Technisch risico" : "Technisch signaal"}</Badge></div><p className="mt-2 text-xs text-muted-foreground">{project.activeFindingCount} actief · {project.criticalFindingCount} kritiek · {project.regressedFindingCount} teruggekeerd</p></Link>)}</CardContent></Card> : null}
    </> : null}
  </div>;
};

export default PortfolioCommandCenter;
