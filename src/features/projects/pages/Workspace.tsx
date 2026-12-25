"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
import { getUserFacingError } from "@/shared/lib/userFacingError";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useProjectAttentionData } from "@/shared/hooks/useProjectData";
import { deliveryStageDefinitions } from "@/shared/lib/deliveryStages";
import { stationOwners } from "@/shared/lib/networkMap";
import { projectRoutePath } from "@/shared/lib/routeRegistry";
import { ArrowRight, CircleAlert, Copy, ListTodo, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { Badge, Button, InfoHint, PageHeader, Textarea } from "@/components/ui";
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
  { label: "Nieuwe functie", text: "Bouw een kleine, waardevolle feature die de belangrijkste gebruikersflow merkbaar verbetert. Onderzoek zelf de repository, voer veilige wijzigingen autonoom uit en valideer het resultaat." },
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
  const attention = useProjectAttentionData(projectId);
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

  const attentionCount = attention.data?.total ?? project.resourceCounts?.attentionItems ?? 0;
  const workState = resolveProjectWorkState(project.id, deliveries, autoState, { attentionRequired: attentionCount > 0, attentionCount, attentionDetail: `${attentionCount} ${attentionCount === 1 ? "punt wacht" : "punten wachten"} op jou.` });
  const connectorReady = Boolean(status?.reachable && status.mcpEnabled);
  const capability = getCapabilityPresentation({ projectDataReady: projectDataMode === "real", connectorReady, repositoryLinked: Boolean(repository), repositoryWritable: repository?.accessMode === "read_write", validationReady: undefined });
  const policy = delegationPolicies[defaultDelegationMode];
  const canQueue = projectDataMode === "real";
  // Why the primary action is unavailable, said next to it instead of leaving a dead button.
  const submitBlockedReason = !canQueue
    ? "Je bekijkt lokale voorbeelddata. Opdrachten geven kan pas met de ProjectBrain-backend."
    : idea.trim().length > 0 && idea.trim().length < 3 ? "Beschrijf iets uitgebreider wat je wilt bereiken." : "";
  const hasExistingWork = workState.kind !== "ready";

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
      showSuccess(queued.autoModeEnabled ? "Opdracht staat vooraan in de wachtrij." : "Opdracht bewaard. Ze start zodra je Auto Mode aanzet.");
      await loadWorkspace(false);
    } catch (error) { showError(getUserFacingError(error, "De opdracht kon niet in ProjectBrain worden opgeslagen.")); }
    finally { setSubmitting(false); }
  };
  const focusIdea = () => { const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches; ideaRef.current?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" }); ideaRef.current?.focus({ preventScroll: true }); };

  return <div className="space-y-6">
    <PageHeader title="Wat wil je dat ProjectBrain bereikt?" subtitle="Beschrijf het gewenste resultaat in gewone taal. ProjectBrain kiest context, technische route en validatie zelf." kicker={`${policy.label}${autoState ? `, Auto Mode ${autoState.enabled ? "aan" : "uit"}` : ""}`} />
    <section className="pb-panel sm:!p-8" aria-label="Nieuwe opdracht">
      <div className="flex flex-col gap-6 xl:grid xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        <div className="space-y-5">

          {!loading && !loadError && hasExistingWork ? <div className={`rounded-xl border p-4 ${workState.kind === "needs_user" ? "border-warning/35 bg-warning/5" : workState.kind === "blocked" ? "border-destructive/35 bg-destructive/5" : "bg-muted/40"}`}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><p className={`text-[13px] font-medium ${workState.kind === "needs_user" ? "text-warning" : workState.kind === "blocked" ? "text-destructive" : workState.lifecycle === "running" ? "text-info" : "text-muted-foreground"}`}>{workState.label}</p><p className="mt-1 font-semibold">{workState.headline}</p><p className="mt-1 text-sm text-muted-foreground">{workState.detail}</p><p className="mt-2 text-xs text-muted-foreground">Een nieuwe opdracht krijgt voorrang op ouder gepland werk. Lopend werk blijft bestaan.</p></div><Button size="sm" variant="outline" onClick={() => navigate(workState.primaryRoute)}>{workState.kind === "needs_user" ? "Jouw aandacht bekijken" : "Huidig werk bekijken"} <ArrowRight size={13} /></Button></div>
          </div> : null}

          <div className="pb-scope space-y-3"><div className="flex items-center justify-between gap-2"><span className="flex items-center gap-1"><label htmlFor="project-request" className="text-sm font-medium">Jouw opdracht</label><InfoHint label="Wat gebeurt er met je opdracht?">Nieuwe opdrachten worden bewaard; ProjectBrain onderbreekt alleen bij een echte menselijke beslissing.</InfoHint></span><span className={`pb-num text-xs text-muted-foreground ${idea.length ? "" : "pb-quiet"}`}>{idea.length}/1200</span></div><Textarea ref={ideaRef} id="project-request" aria-describedby="project-request-help" value={idea} maxLength={1200} onChange={(event) => setIdea(event.target.value)} className="min-h-44 resize-y !text-base leading-7" placeholder="Bijvoorbeeld: maak de onboarding eenvoudiger voor iemand die het platform nog nooit gebruikt heeft. Onderzoek zelf wat daarvoor nodig is en voer veilige verbeteringen autonoom uit." /><p id="project-request-help" className="sr-only">Nieuwe opdrachten worden bewaard; ProjectBrain onderbreekt alleen bij een echte menselijke beslissing.</p><div className="flex flex-wrap gap-2" aria-label="Voorbeelden">{ideaStarters.map((starter) => <button key={starter.label} type="button" onClick={() => { setIdea(starter.text); requestAnimationFrame(focusIdea); }} className="workspace-starter-chip"><Sparkles size={13} />{starter.label}</button>)}</div></div>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap"><Button size="lg" data-page-primary="true" aria-describedby={submitBlockedReason ? "submit-blocked-reason" : undefined} disabled={Boolean(submitBlockedReason) || idea.trim().length < 3 || submitting} title={!submitBlockedReason && !idea.trim() ? "Beschrijf eerst wat je wilt bereiken" : undefined} onClick={() => void submitToProjectBrain()}>{submitting ? <Loader2 size={16} className="animate-spin" /> : <ListTodo size={16} />}Aan ProjectBrain geven</Button><Button size="lg" variant="outline" disabled={!idea.trim()} onClick={() => void copyPrompt()}><Copy size={16} />Opdracht kopiëren</Button></div>
          {submitBlockedReason ? <p id="submit-blocked-reason" className="flex items-start gap-2 text-xs leading-5 text-muted-foreground"><CircleAlert size={14} className="mt-0.5 shrink-0" />{submitBlockedReason}</p> : null}
          {canQueue && autoState && !autoState.enabled ? <p className="flex items-start gap-2 text-sm leading-6 text-muted-foreground"><CircleAlert size={15} className="mt-1 shrink-0" /><span>Auto Mode staat uit voor dit project. Je opdracht wordt bewaard en start pas als je Auto aanzet. <Link to={`/projects/${projectId}/auto`} className="text-foreground underline underline-offset-4">Auto Mode openen</Link></span></p> : null}
          {canQueue && autoState?.enabled && (!connectorReady || !repository) ? <p className="flex items-start gap-2 text-sm leading-6 text-muted-foreground"><CircleAlert size={15} className="mt-1 shrink-0" />Je opdracht wordt wel opgeslagen. Automatische uitvoering wacht op de noodzakelijke projectverbindingen.</p> : null}
        </div>

        <aside className="pb-tile p-5" aria-label="Beheerstatus" aria-busy={loading}>
          <div className="flex items-start justify-between gap-3"><div><p className="pb-label flex items-center gap-1">Kan ProjectBrain dit uitvoeren?{loading ? null : <InfoHint label="Toelichting bij de beheerstatus" className="-my-1">{capability.detail}</InfoHint>}</p><h2 className="mt-1 text-lg font-normal">{loading ? "Controleren…" : capability.headline}</h2></div><Button size="icon" variant="ghost" onClick={() => void loadWorkspace(true)} disabled={loading} aria-label="Status opnieuw controleren"><RefreshCw size={16} className={loading ? "animate-spin" : ""} /></Button></div>{loading ? <p className="mt-2 text-sm leading-6 text-muted-foreground">ProjectBrain controleert de actuele verbindingen.</p> : null}
          <div className="mt-4 divide-y border-y text-sm"><div className="flex items-center justify-between gap-2 py-3"><span>Projectgegevens</span><Badge variant={projectDataMode === "real" ? "default" : "secondary"}>{projectDataMode === "real" ? "gereed" : "voorbeeld"}</Badge></div><div className="flex items-center justify-between gap-2 py-3"><span>AI-samenwerking</span><Badge variant={connectorReady ? "default" : "secondary"}>{connectorReady ? "gereed" : "niet gereed"}</Badge></div><div className="flex items-center justify-between gap-2 py-3"><span>Projectcode</span><Badge variant={repository ? "default" : "secondary"}>{repository ? repository.accessMode === "read_write" ? "lezen + wijzigen" : "alleen lezen" : "niet gekoppeld"}</Badge></div></div>
          {loadError ? <div role="alert" className="mt-3 flex items-start gap-2 rounded-lg border bg-muted/40 p-3 text-[13px] leading-5 text-muted-foreground"><CircleAlert size={14} className="mt-0.5 shrink-0" />{loadError}</div> : null}
          <details className="mt-1"><summary className="cursor-pointer py-3 text-sm font-medium">Technische details</summary><div className="space-y-2 pb-1 text-sm text-muted-foreground"><p>Repository: <span className="font-mono">{repository?.fullName ?? "niet gekoppeld"}</span></p><p>AI-connector: {connectorReady ? "bereikbaar" : "niet bereikbaar"}</p><p>Werkstatus: {valueLabel(workState.kind)} · {workState.autoOpenItems} {workState.autoOpenItems === 1 ? "Auto-item" : "Auto-items"} open.</p>{autoState ? <Button size="sm" variant="ghost" className="px-0" onClick={() => navigate(`/projects/${projectId}/auto`)}>Auto-diagnose openen <ArrowRight size={13} /></Button> : null}</div></details>
        </aside>
      </div>
    </section>

    {queuedInstruction ? <div role="status" className="pb-tile p-4"><p className="font-semibold">Opdracht opgeslagen</p><p className="mt-1 text-sm">{queuedInstruction}</p><Button className="mt-3" variant="outline" onClick={() => navigate(projectRoutePath(project.id, "overview"))}>Volgen op het overzicht <ArrowRight size={14} /></Button></div> : null}

    <details className="rounded-xl border bg-card"><summary className="cursor-pointer list-none p-4 text-sm font-medium">Hoe werkt een opdracht?</summary><ol className="grid gap-x-6 gap-y-4 border-t p-4 sm:grid-cols-2 lg:grid-cols-3">{deliveryStageDefinitions.map((stage, index) => <li key={stage.id} className="flex gap-3"><span className="pb-num grid h-6 w-6 shrink-0 place-items-center rounded-full border text-xs text-muted-foreground" aria-hidden="true">{index + 1}</span><div><p className="text-sm font-medium">{stage.label} <span className="font-normal text-muted-foreground">{stationOwners[index]}</span></p><p className="mt-0.5 text-sm leading-6 text-muted-foreground">{stage.detail}</p></div></li>)}</ol></details>
  </div>;
};

export default Workspace;
