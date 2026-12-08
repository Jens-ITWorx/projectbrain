"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowRight, Bot, CircleAlert, Copy, FileCode2, ListTodo, Loader2, RefreshCw, ShieldCheck, Sparkles } from "lucide-react";
import { Badge, Button, Progress, Textarea } from "@/components/ui";
import { useProject } from "@/shared/contexts/ProjectContext";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { giteaApi, type GiteaRepositoryLink, type GiteaStatus } from "@/shared/api/giteaApi";
import { autonomyApi, type AutoModeState } from "@/shared/api/autonomyApi";
import { realClient } from "@/shared/api/realClient";
import type { FeatureDelivery } from "@/shared/lib/featureDeliveryModel";
import { defaultDelegationMode, delegationPolicies, getCapabilityPresentation } from "@/shared/lib/userExperience";
import { resolveProjectWorkState } from "@/shared/lib/projectWorkState";
import { showError, showSuccess } from "@/utils/toast";

const ideaStarters = [
  { label: "Nieuwe feature", text: "Bouw een kleine, waardevolle feature die de belangrijkste gebruikersflow merkbaar verbetert. Onderzoek zelf de repository, voer veilige wijzigingen autonoom uit en valideer het resultaat." },
  { label: "Bug oplossen", text: "Onderzoek de fout, bepaal de oorzaak, herstel deze veilig en voeg passende regressiecontrole toe. Werk autonoom verder tenzij een echte product- of risicobeslissing nodig is." },
  { label: "UX verbeteren", text: "Bekijk de belangrijkste gebruikersflow als een nieuwe gebruiker, vereenvoudig de interactie en implementeer de verbetering responsive en toegankelijk." },
  { label: "Project nakijken", text: "Analyseer het project breed, rangschik concrete verbeteringen op impact en voer de veilige, duidelijke verbeteringen autonoom uit." },
] as const;

const loadProjectRepository = async (projectId: string) => {
  const repositories = await giteaApi.projectRepositories(projectId);
  return repositories.find((repository) => repository.isPrimary) ?? repositories[0] ?? null;
};

const Workspace = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { projects, projectDataMode } = useProject();
  const project = projects.find((item) => item.id === projectId);
  const ideaRef = useRef<HTMLTextAreaElement>(null);
  const [idea, setIdea] = useState("");
  const [status, setStatus] = useState<GiteaStatus>();
  const [repository, setRepository] = useState<GiteaRepositoryLink | null>(null);
  const [deliveries, setDeliveries] = useState<FeatureDelivery[]>([]);
  const [autoState, setAutoState] = useState<AutoModeState>();
  const [loading, setLoading] = useState(projectDataMode === "real");
  const [loadError, setLoadError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [queuedInstruction, setQueuedInstruction] = useState<string>();
  const loadGeneration = useRef(0);

  const loadWorkspace = useCallback(async (announce = false, silent = false) => {
    if (!projectId) return;
    const generation = ++loadGeneration.current;
    if (projectDataMode !== "real") {
      setStatus(undefined); setRepository(null); setDeliveries([]); setAutoState(undefined); setLoadError(undefined); setLoading(false);
      if (announce) showSuccess("Voorbeeldgegevens bijgewerkt.");
      return;
    }
    if (!silent) setLoading(true);
    const [statusResult, repositoryResult, deliveriesResult, autoResult] = await Promise.allSettled([
      giteaApi.status(), loadProjectRepository(projectId), realClient.initiatives.listFeatureDeliveries(projectId).then((response) => response.data), autonomyApi.get(projectId),
    ]);
    if (generation !== loadGeneration.current) return;
    setStatus(statusResult.status === "fulfilled" ? statusResult.value : undefined);
    setRepository(repositoryResult.status === "fulfilled" ? repositoryResult.value : null);
    setDeliveries(deliveriesResult.status === "fulfilled" ? deliveriesResult.value : []);
    setAutoState(autoResult.status === "fulfilled" ? autoResult.value : undefined);
    const failedParts = [statusResult.status === "rejected" ? "ProjectBrain-verbinding" : "", repositoryResult.status === "rejected" ? "projectcode" : "", deliveriesResult.status === "rejected" ? "actief werk" : "", autoResult.status === "rejected" ? "Auto-status" : ""].filter(Boolean);
    const nextError = failedParts.length ? `Niet alle actuele gegevens konden worden geladen (${failedParts.join(" en ")}).` : undefined;
    setLoadError(nextError);
    if (!silent) setLoading(false);
    if (announce) {
      if (nextError) showError(nextError);
      else showSuccess("Projectstatus bijgewerkt.");
    }
  }, [projectDataMode, projectId]);

  useEffect(() => { void loadWorkspace(false); return () => { loadGeneration.current += 1; }; }, [loadWorkspace]);
  useEffect(() => {
    if (projectDataMode !== "real") return;
    const interval = window.setInterval(() => { if (document.visibilityState === "visible" && !submitting) void loadWorkspace(false, true); }, 20_000);
    return () => window.clearInterval(interval);
  }, [loadWorkspace, projectDataMode, submitting]);

  if (!project) return <ProjectRouteFallback projectId={projectId} />;

  const workState = resolveProjectWorkState(project.id, deliveries, autoState);
  const connectorReady = Boolean(status?.reachable && status.mcpEnabled);
  const capability = getCapabilityPresentation({ projectDataReady: projectDataMode === "real", connectorReady, repositoryLinked: Boolean(repository), repositoryWritable: repository?.accessMode === "read_write", validationReady: undefined });
  const policy = delegationPolicies[defaultDelegationMode];
  const canQueue = projectDataMode === "real";
  const hasExistingWork = workState.kind !== "ready" || Boolean(workState.recentResult);

  const copyPrompt = async () => {
    try { await navigator.clipboard.writeText(idea.trim()); showSuccess("Opdrachttekst gekopieerd."); }
    catch { showError("Kopiëren is niet gelukt. Controleer de browsertoegang tot het klembord."); }
  };
  const submitToProjectBrain = async () => {
    if (!canQueue || !projectId || idea.trim().length < 3 || submitting) return;
    setSubmitting(true); loadGeneration.current += 1; setLoading(false);
    try {
      const queued = await autonomyApi.enqueueTask(projectId, { instruction: idea.trim() });
      setQueuedInstruction(queued.task.title); setIdea(""); setAutoState(queued.state);
      showSuccess(queued.autoModeEnabled ? "Opdracht staat in de wachtrij en krijgt voorrang op oudere roadmaptaken." : "Opdracht staat duurzaam in de wachtrij. Auto staat momenteel uit.");
      await loadWorkspace(false);
    } catch (error) { showError(error instanceof Error ? error.message : "De opdracht kon niet in ProjectBrain worden opgeslagen."); }
    finally { setSubmitting(false); }
  };
  const focusIdea = () => { const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches; ideaRef.current?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" }); ideaRef.current?.focus({ preventScroll: true }); };

  return <div className="space-y-6">
    <section className="rounded-2xl border bg-card p-5 shadow-sm sm:p-7" aria-labelledby="workspace-title">
      <div className="flex flex-col gap-6 xl:grid xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2"><Badge className="gap-2"><Bot size={14} />Opdracht geven</Badge><Badge variant="outline">{project.name}</Badge><Badge variant="secondary">{policy.label}</Badge>{autoState ? <Badge variant={autoState.enabled ? "default" : "outline"}>Auto {autoState.enabled ? "aan" : "uit"}</Badge> : null}</div>
          <div className="max-w-3xl"><h1 id="workspace-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">Wat wil je dat ProjectBrain bereikt?</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Beschrijf het gewenste resultaat in gewone taal. ProjectBrain kiest context, technische route en validatie zelf.</p></div>

          {!loading && !loadError && hasExistingWork ? <div className={`rounded-xl border p-4 ${workState.kind === "needs_user" || workState.kind === "blocked" ? "border-amber-300 bg-amber-50/30" : "border-primary/25 bg-primary/5"}`}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Er loopt al werk</p><p className="mt-1 font-semibold">{workState.headline}</p><p className="mt-1 text-sm text-muted-foreground">{workState.detail}</p>{workState.progress !== undefined ? <div className="mt-3 flex max-w-lg items-center gap-3"><Progress value={workState.progress} className="h-1.5 flex-1" /><span className="text-xs text-muted-foreground">{workState.progress}%</span></div> : null}<p className="mt-2 text-xs text-muted-foreground">Een nieuwe opdracht wordt duurzaam toegevoegd en krijgt prioriteit boven oudere roadmaptaken; bestaand werk wordt niet stilletjes verwijderd.</p></div><Button size="sm" variant="outline" onClick={() => navigate(workState.primaryRoute)}>Huidig werk bekijken <ArrowRight size={13} /></Button></div>
          </div> : null}

          <div className="space-y-3"><div className="flex items-center justify-between gap-2"><label htmlFor="project-request" className="text-sm font-semibold">Jouw opdracht</label><span className="text-xs text-muted-foreground">{idea.length}/1200</span></div><Textarea ref={ideaRef} id="project-request" aria-describedby="project-request-help" value={idea} maxLength={1200} onChange={(event) => setIdea(event.target.value)} className="min-h-40 resize-y bg-background text-base leading-6" placeholder="Bijvoorbeeld: maak de onboarding eenvoudiger voor iemand die het platform nog nooit gebruikt heeft. Onderzoek zelf wat daarvoor nodig is en voer veilige verbeteringen autonoom uit." /><p id="project-request-help" className="text-xs text-muted-foreground">Nieuwe opdrachten worden bewaard; ProjectBrain onderbreekt alleen bij een echte menselijke beslissing.</p><div className="flex flex-wrap gap-2" aria-label="Voorbeelden">{ideaStarters.map((starter) => <button key={starter.label} type="button" onClick={() => { setIdea(starter.text); requestAnimationFrame(focusIdea); }} className="workspace-starter-chip"><Sparkles size={13} />{starter.label}</button>)}</div></div>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap"><Button size="lg" data-page-primary="true" disabled={!canQueue || idea.trim().length < 3 || submitting} onClick={() => void submitToProjectBrain()}>{submitting ? <Loader2 size={16} className="animate-spin" /> : <ListTodo size={16} />}Aan ProjectBrain geven</Button><Button size="lg" variant="outline" disabled={!idea.trim()} onClick={() => void copyPrompt()}><Copy size={16} />Opdracht kopiëren</Button></div>
          {!canQueue ? <p className="flex items-start gap-2 text-xs leading-5 text-muted-foreground"><CircleAlert size={14} className="mt-0.5 shrink-0 text-amber-600" />Je bekijkt lokale voorbeelddata. De duurzame takenlijst wordt actief met de ProjectBrain-backend.</p> : null}
          {canQueue && (!connectorReady || !repository) ? <p className="flex items-start gap-2 text-xs leading-5 text-muted-foreground"><CircleAlert size={14} className="mt-0.5 shrink-0 text-amber-600" />Je opdracht wordt wel opgeslagen. Automatische uitvoering wacht op de noodzakelijke projectverbindingen.</p> : null}
        </div>

        <aside className="rounded-xl border bg-muted/20 p-4" aria-label="Beheerstatus" aria-busy={loading}>
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Kan ProjectBrain dit uitvoeren?</p><h2 className="mt-1 text-lg font-semibold">{loading ? "Controleren…" : capability.headline}</h2></div><Button size="icon" variant="ghost" onClick={() => void loadWorkspace(true)} disabled={loading} aria-label="Status opnieuw controleren"><RefreshCw size={16} className={loading ? "animate-spin" : ""} /></Button></div><p className="mt-2 text-sm leading-6 text-muted-foreground">{loading ? "ProjectBrain controleert de actuele verbindingen." : capability.detail}</p>
          <div className="mt-4 space-y-2 text-sm"><div className="flex items-center justify-between gap-2 rounded-lg border bg-background p-3"><span>Projectgegevens</span><Badge variant={projectDataMode === "real" ? "default" : "secondary"}>{projectDataMode === "real" ? "gereed" : "voorbeeld"}</Badge></div><div className="flex items-center justify-between gap-2 rounded-lg border bg-background p-3"><span>AI-samenwerking</span><Badge variant={connectorReady ? "default" : "secondary"}>{connectorReady ? "gereed" : "niet gereed"}</Badge></div><div className="flex items-center justify-between gap-2 rounded-lg border bg-background p-3"><span>Projectcode</span><Badge variant={repository ? "default" : "secondary"}>{repository ? repository.accessMode === "read_write" ? "lezen + wijzigen" : "alleen lezen" : "niet gekoppeld"}</Badge></div></div>
          {loadError ? <div role="alert" className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"><CircleAlert size={14} className="mt-0.5 shrink-0" />{loadError}</div> : null}
          <details className="mt-3 rounded-lg border bg-background"><summary className="cursor-pointer list-none p-3 text-xs font-medium">Technische details</summary><div className="space-y-2 border-t p-3 text-xs text-muted-foreground"><p>Repository: <span className="font-mono">{repository?.fullName ?? "niet gekoppeld"}</span></p><p>AI-connector: {connectorReady ? "bereikbaar" : "niet bereikbaar"}</p><p>Work-state: {workState.kind} · {workState.autoOpenItems} Auto-item(s) open.</p>{autoState ? <Button size="sm" variant="ghost" className="px-0" onClick={() => navigate(`/projects/${projectId}/auto`)}>Auto-diagnose openen <ArrowRight size={13} /></Button> : null}</div></details>
        </aside>
      </div>
    </section>

    {queuedInstruction ? <div role="status" className="rounded-lg border border-emerald-300 bg-emerald-50/40 p-4"><p className="font-semibold">Opdracht opgeslagen</p><p className="mt-1 text-sm">{queuedInstruction}</p><Button className="mt-3" variant="outline" onClick={() => navigate(`/projects/${projectId}/auto`)}>Opgeslagen opdracht bekijken <ArrowRight size={14} /></Button></div> : null}

    <details className="rounded-xl border bg-card"><summary className="cursor-pointer list-none p-4 text-sm font-medium">Hoe werkt een opdracht?</summary><div className="grid gap-4 border-t p-4 lg:grid-cols-3"><div><p className="flex items-center gap-2 font-semibold"><Sparkles size={16} />1. Begrijpen</p><p className="mt-1 text-sm text-muted-foreground">ProjectBrain gebruikt repository en projectkennis om relevante context te bepalen.</p></div><div><p className="flex items-center gap-2 font-semibold"><FileCode2 size={16} />2. Uitvoeren</p><p className="mt-1 text-sm text-muted-foreground">Veilige uitvoering gaat door zonder routine-approvals.</p></div><div><p className="flex items-center gap-2 font-semibold"><ShieldCheck size={16} />3. Bewijzen</p><p className="mt-1 text-sm text-muted-foreground">Validatie, review en oplevering komen terug als één resultaat.</p></div></div></details>
  </div>;
};

export default Workspace;
