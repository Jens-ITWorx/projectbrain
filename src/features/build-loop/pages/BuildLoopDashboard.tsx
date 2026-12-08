"use client";

import { useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, GitBranch, ListChecks, ShieldCheck, Workflow, Wrench } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { useProject } from "@/shared/contexts/ProjectContext";
import { getBuildLoopStatus } from "@/shared/lib/buildLoop";
import { getFirstTimeBuildLoopSteps } from "@/shared/lib/buildLoopWalkthrough";
import { getProjectReleaseReadiness } from "@/shared/lib/releaseReadiness";

const statusLabel = (status: string) => {
  if (status === "done") return "Gereed";
  if (status === "current") return "Actueel";
  if (status === "blocked") return "Geblokkeerd";
  return "Wacht";
};

const BuildLoopDashboard = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { findProjectById } = useProject();
  const project = projectId ? findProjectById(projectId) : undefined;

  if (!project || !projectId) return <ProjectRouteFallback projectId={projectId} />;

  const status = getBuildLoopStatus(project);
  const walkthroughSteps = getFirstTimeBuildLoopSteps(project);
  const releaseReadiness = getProjectReleaseReadiness(project);
  const blockingGaps = status.repoGaps.filter((gap) => gap.severity === "blocking");
  const highRisks = status.risks.filter((risk) => risk.level === "high");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Uitvoeringscyclus · technische details"
        subtitle="Expertweergave van ProjectBrains interne route van context naar repositorywerk, validatie en bewijs. Voor normaal gebruik hoef je dit scherm niet te openen."
        actions={<Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/workspace`)}><ArrowLeft size={14} />Terug naar opdracht</Button>}
      />

      <Card className="border-primary/30 bg-primary/5">
        <CardContent className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap gap-2"><Badge><Workflow size={13} />{status.phaseLabel}</Badge><Badge variant={status.recommendedAction.blocking ? "destructive" : "outline"}>{status.recommendedAction.blocking ? "Technisch geblokkeerd" : "Interne cyclus actief"}</Badge></div>
            <h2 className="mt-3 text-xl font-semibold">{status.recommendedAction.label}</h2>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{status.recommendedAction.description}</p>
            <p className="mt-2 text-xs text-muted-foreground">Dit is een interne aanbeveling voor diagnose. De gebruikersgerichte volgende stap wordt centraal bepaald door de opdracht- en beslisstatus, niet door deze Build Loop.</p>
          </div>
          <Button variant="outline" onClick={() => navigate(status.recommendedAction.route)}>Technische route openen <ArrowRight size={14} /></Button>
        </CardContent>
      </Card>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Technische uitvoeringsstatus">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Interne voortgang</p><p className="mt-1 text-2xl font-semibold">{status.progress}%</p><Progress value={status.progress} className="mt-2 h-2" /></CardContent></Card>
        <Card className={blockingGaps.length ? "border-destructive/40" : ""}><CardContent className="p-4"><p className="text-xs text-muted-foreground">Repositoryhiaten</p><p className="mt-1 text-2xl font-semibold">{status.repoGaps.length}</p><p className="text-xs text-muted-foreground">{blockingGaps.length} blokkerend</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Geslaagde controles</p><p className="mt-1 text-2xl font-semibold">{status.validationSummary.passed}</p><p className="text-xs text-muted-foreground">uit geregistreerd uitvoeringsbewijs</p></CardContent></Card>
        <Card className={highRisks.length ? "border-destructive/40" : ""}><CardContent className="p-4"><p className="text-xs text-muted-foreground">Hoog risico</p><p className="mt-1 text-2xl font-semibold">{highRisks.length}</p><p className="text-xs text-muted-foreground">{status.risks.length} technische signalen totaal</p></CardContent></Card>
      </section>

      <details className="rounded-xl border bg-card" open={Boolean(status.recommendedAction.blocking)}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl p-4 text-sm font-medium"><span className="flex items-center gap-2"><ListChecks size={17} />Interne fasen</span><Badge variant="outline">{walkthroughSteps.filter((step) => step.status === "done").length}/{walkthroughSteps.length} gereed</Badge></summary>
        <div className="grid gap-2 border-t p-4 md:grid-cols-2 xl:grid-cols-3">
          {walkthroughSteps.map((step, index) => <button key={step.id} type="button" onClick={() => navigate(step.route)} className={`rounded-lg border p-3 text-left transition hover:border-primary/50 ${step.status === "current" ? "border-primary bg-primary/5" : step.status === "done" ? "bg-emerald-50/50" : step.status === "blocked" ? "bg-muted/30" : "bg-background"}`}><div className="flex items-center justify-between gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-xs font-semibold">{index + 1}</span><Badge variant={step.status === "blocked" ? "destructive" : step.status === "done" ? "secondary" : "outline"}>{statusLabel(step.status)}</Badge></div><p className="mt-3 text-sm font-semibold">{step.label}</p><p className="mt-1 line-clamp-3 text-xs leading-5 text-muted-foreground">{step.what}</p></button>)}
        </div>
      </details>

      <details className="rounded-xl border bg-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl p-4 text-sm font-medium"><span className="flex items-center gap-2"><GitBranch size={17} />Repository, bewijs en risico's</span><Badge variant={status.risks.length ? "secondary" : "outline"}>{status.risks.length} signalen</Badge></summary>
        <div className="grid gap-4 border-t p-4 lg:grid-cols-2">
          <Card><CardHeader><CardTitle className="text-base">Repositorytoestand</CardTitle><CardDescription>Interne status die ProjectBrain gebruikt bij veilige uitvoering.</CardDescription></CardHeader><CardContent className="space-y-3 text-sm"><p>{status.latestRepoState?.summary ?? "Nog geen afzonderlijke repositorymomentopname geregistreerd."}</p><div className="flex flex-wrap gap-2"><Badge variant="outline">{status.repoGaps.length} hiaten</Badge><Badge variant="outline">{status.skillCoverage.activeCount} uitvoeringsprofielen</Badge></div>{status.repoGaps.slice(0, 6).map((gap) => <div key={gap.id} className="rounded-lg border p-3"><div className="flex items-center justify-between gap-2"><p className="font-semibold">{gap.title}</p><Badge variant={gap.severity === "blocking" ? "destructive" : "outline"}>{gap.severity}</Badge></div><p className="mt-1 text-xs text-muted-foreground">{gap.description}</p></div>)}</CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">Technische risico's</CardTitle><CardDescription>Deze signalen worden automatisch meegenomen in planning en validatie.</CardDescription></CardHeader><CardContent className="space-y-2">{status.risks.length ? status.risks.map((risk) => <button key={risk.id} type="button" onClick={() => navigate(risk.route)} className="w-full rounded-lg border p-3 text-left"><div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold">{risk.title}</p><Badge variant={risk.level === "high" ? "destructive" : "outline"}>{risk.level}</Badge></div><p className="mt-1 text-xs text-muted-foreground">{risk.description}</p></button>) : <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 text-sm"><CheckCircle2 size={16} className="mt-0.5 text-emerald-700" />Geen technisch Build Loop-risico gedetecteerd.</div>}</CardContent></Card>
        </div>
      </details>

      <details className="rounded-xl border bg-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl p-4 text-sm font-medium"><span className="flex items-center gap-2"><ShieldCheck size={17} />Releasegereedheid</span><Badge variant={releaseReadiness.verdict === "blocked" ? "destructive" : releaseReadiness.verdict === "watch" ? "secondary" : "outline"}>{releaseReadiness.score}%</Badge></summary>
        <div className="space-y-4 border-t p-4">
          <div className="rounded-lg border bg-muted/20 p-4"><p className="font-semibold">Alleen relevant wanneer de huidige opdracht daadwerkelijk release of deployment als doel heeft</p><p className="mt-1 text-sm text-muted-foreground">Releasegates bepalen niet langer de gewone volgende stap van een project. Ze blijven hier beschikbaar als specialistisch bewijs.</p></div>
          <div className="grid gap-2 md:grid-cols-2">{releaseReadiness.gates.map((gate) => <button key={gate.id} type="button" onClick={() => navigate(gate.route)} className="rounded-lg border p-3 text-left"><div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold">{gate.label}</p><Badge variant={gate.status === "block" ? "destructive" : "outline"}>{gate.status}</Badge></div><p className="mt-1 text-xs text-muted-foreground">{gate.detail}</p></button>)}</div>
          {releaseReadiness.validationCommands.length ? <details className="rounded-lg border"><summary className="cursor-pointer p-3 text-sm font-medium">Validatiecommando's</summary><div className="space-y-1 border-t p-3">{releaseReadiness.validationCommands.map((command) => <code key={command} className="block rounded bg-muted px-2 py-1 text-xs">{command}</code>)}</div></details> : null}
        </div>
      </details>

      <details className="rounded-xl border bg-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl p-4 text-sm font-medium"><span className="flex items-center gap-2"><Wrench size={17} />Recente technische gebeurtenissen</span><Badge variant="outline">{status.recentEvents.length}</Badge></summary>
        <div className="grid gap-2 border-t p-4 md:grid-cols-2 xl:grid-cols-3">{status.recentEvents.map((event) => <button key={event.id} type="button" onClick={() => navigate(event.route)} className="rounded-lg border p-3 text-left"><p className="text-sm font-semibold">{event.title}</p><p className="mt-1 line-clamp-3 text-xs text-muted-foreground">{event.summary}</p><p className="mt-2 text-[11px] text-muted-foreground">{event.timestamp}</p></button>)}{!status.recentEvents.length ? <p className="text-sm text-muted-foreground">Geen recente technische gebeurtenissen.</p> : null}</div>
      </details>

      {status.recommendedAction.blocking ? <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50/40 p-4 text-sm"><AlertTriangle size={17} className="mt-0.5 text-amber-700" /><div><p className="font-semibold">Technische blokkade gedetecteerd</p><p className="mt-1 text-muted-foreground">De gebruikersgerichte opdrachtcockpit bepaalt of dit werkelijk menselijke tussenkomst vereist. Een intern ontbrekend artefact is op zichzelf geen reden meer om de gebruiker te onderbreken.</p></div></div> : null}
    </div>
  );
};

export default BuildLoopDashboard;
