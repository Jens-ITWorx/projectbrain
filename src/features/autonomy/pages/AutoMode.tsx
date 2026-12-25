"use client";

import { getUserFacingError } from "@/shared/lib/userFacingError";
import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowRight, BrainCircuit, CheckCircle2, ListTodo, RefreshCw, RotateCcw, Upload } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label, PageHeader, Progress, Switch, Textarea } from "@/components/ui";
import { autonomyApi, type AutoModePhase, type AutoModeState } from "@/shared/api/autonomyApi";
import { SortableWorkQueue } from "@/features/autonomy/components/SortableWorkQueue";
import { autoModeItemLabel, autoModePhaseLabel, autoModeStatusLabel, getAutoModeOperationalState } from "@/shared/lib/autoModePresentation";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient } from "@/shared/api/realClient";
import type { AutonomyProjectRuntime } from "@/shared/api/portfolioTypes";
import { summarizeHumanBlocker, summarizeTechnicalBlocker } from "@/shared/lib/operationalCopy";
import { autonomyProfileDefinitions, autonomyProfileOrder } from "@/shared/lib/autonomyProfiles";
import { showSuccess } from "@/utils/toast";

const phaseVariant = (phase: AutoModePhase) => phase.status === "completed" ? "default" : phase.status === "blocked" ? "destructive" : phase.status === "pending" ? "secondary" : "outline";
const readableError = (error: unknown) => getUserFacingError(error, "Onbekende fout.");

/** The exact report stays one click away: it says which access or test it is about. */
const BlockerReason = ({ reason }: { reason: string }) => <details className="mt-2 text-sm text-muted-foreground"><summary className="cursor-pointer hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Technische melding</summary><p className="mt-1.5 leading-6 [overflow-wrap:anywhere]">{reason}</p></details>;

const AutoMode = () => {
  const { projectId = "" } = useParams();
  const navigate = useNavigate();
  const [state, setState] = React.useState<AutoModeState>();
  const [executor, setExecutor] = React.useState<AutonomyProjectRuntime>();
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [queueSaving, setQueueSaving] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [roadmapTitle, setRoadmapTitle] = React.useState("");
  const [roadmapMarkdown, setRoadmapMarkdown] = React.useState("");
  const [confirmRoadmapReplacement, setConfirmRoadmapReplacement] = React.useState(false);
  const loadGeneration = React.useRef(0);
  const [policy, setPolicy] = React.useState({ profile: "normal" as AutoModeState["profile"], autoBrainstorm: true, maxBrainstormIterations: 5, maxConsecutiveFailures: 3, leaseMinutes: 30, maxWorkItemsPerRun: 8, maxRunMinutes: 45, maxRecoveryMinutes: 120 });

  const load = React.useCallback(async (preservePolicy = false) => {
    if (!projectId) return;
    const generation = ++loadGeneration.current;
    setLoading(true); setError(undefined);
    try {
      const next = await autonomyApi.get(projectId);
      if (generation !== loadGeneration.current) return;
      setState(next);
      if (!preservePolicy) setPolicy({ profile: next.profile ?? "normal", autoBrainstorm: next.autoBrainstorm, maxBrainstormIterations: next.maxBrainstormIterations, maxConsecutiveFailures: next.maxConsecutiveFailures, leaseMinutes: next.leaseMinutes, maxWorkItemsPerRun: next.maxWorkItemsPerRun, maxRunMinutes: next.maxRunMinutes, maxRecoveryMinutes: next.maxRecoveryMinutes });
      if (next.roadmap?.sourceMarkdown) { setRoadmapTitle((current) => current || next.roadmap?.title || ""); setRoadmapMarkdown((current) => current || next.roadmap?.sourceMarkdown || ""); }
    } catch (nextError) { if (generation === loadGeneration.current) setError(readableError(nextError)); }
    finally { if (generation === loadGeneration.current) setLoading(false); }
  }, [projectId]);
  React.useEffect(() => { void load(); return () => { loadGeneration.current += 1; }; }, [load]);

  const loadExecutor = React.useCallback(async () => {
    if (!projectId || projectBrainClientMode !== "real") return;
    try { setExecutor((await realClient.portfolio.getRuntime()).data.autonomy.projects.find((project) => project.projectSlug === projectId || project.projectId === projectId)); }
    catch { setExecutor(undefined); }
  }, [projectId]);
  React.useEffect(() => { void loadExecutor(); const interval = window.setInterval(() => { if (document.visibilityState === "visible") void loadExecutor(); }, 30_000); return () => window.clearInterval(interval); }, [loadExecutor]);

  const configure = async (patch: Parameters<typeof autonomyApi.configure>[1]) => {
    if (!projectId) return false;
    loadGeneration.current += 1; setLoading(false); setSaving(true); setError(undefined);
    try {
      const next = await autonomyApi.configure(projectId, patch); setState(next);
      if (patch.enabled === undefined) setPolicy({ profile: next.profile ?? "normal", autoBrainstorm: next.autoBrainstorm, maxBrainstormIterations: next.maxBrainstormIterations, maxConsecutiveFailures: next.maxConsecutiveFailures, leaseMinutes: next.leaseMinutes, maxWorkItemsPerRun: next.maxWorkItemsPerRun, maxRunMinutes: next.maxRunMinutes, maxRecoveryMinutes: next.maxRecoveryMinutes });
      return true;
    } catch (nextError) { setError(readableError(nextError)); return false; }
    finally { setSaving(false); }
  };

  const importRoadmap = async () => {
    if (!projectId || roadmapMarkdown.trim().length < 3) return;
    if (state?.roadmap && state.roadmap.sourceMarkdown.trim() === roadmapMarkdown.trim() && state.roadmap.title === roadmapTitle.trim()) { showSuccess("Deze roadmap is al opgeslagen. De voortgang blijft behouden."); return; }
    const replacesExistingRoadmap = Boolean(state?.roadmap && state.roadmap.sourceMarkdown.trim() !== roadmapMarkdown.trim());
    if (replacesExistingRoadmap && !confirmRoadmapReplacement) { setConfirmRoadmapReplacement(true); return; }
    loadGeneration.current += 1; setLoading(false); setSaving(true); setError(undefined);
    try { setState(await autonomyApi.importRoadmap(projectId, { ...(roadmapTitle.trim() ? { title: roadmapTitle.trim() } : {}), markdown: roadmapMarkdown })); setConfirmRoadmapReplacement(false); showSuccess("Roadmap opgeslagen"); }
    catch (nextError) { setError(readableError(nextError)); }
    finally { setSaving(false); }
  };
  const resume = async () => {
    if (!projectId) return;
    loadGeneration.current += 1; setLoading(false); setSaving(true); setError(undefined);
    try { setState(await autonomyApi.resume(projectId)); showSuccess("Auto Mode kan opnieuw werk claimen"); }
    catch (nextError) { setError(readableError(nextError)); }
    finally { setSaving(false); }
  };
  const savePolicy = async () => { if (await configure(policy)) showSuccess("Autonomiebeleid opgeslagen"); };

  const phases = React.useMemo(() => state?.roadmap?.phases ?? [], [state?.roadmap?.phases]);
  const items = React.useMemo(() => phases.flatMap((phase) => phase.items), [phases]);
  const completedItems = items.filter((item) => item.status === "completed").length;
  const openItems = items.filter((item) => item.status !== "completed");
  const progress = items.length ? Math.round((completedItems / items.length) * 100) : state?.status === "completed" ? 100 : 0;
  const activePhase = state?.roadmap ? phases[state.roadmap.currentPhaseIndex] : undefined;
  const inProgressItem = activePhase?.items.find((item) => item.status === "in_progress");
  const workIsRunning = Boolean(inProgressItem);
  const queueEntries = React.useMemo(() => {
    const completedIds = new Set(items.filter((item) => item.status === "completed").map((item) => item.id));
    return phases.flatMap((phase, phaseIndex) => phase.items.map((item, itemIndex) => ({
      item,
      phaseTitle: phase.title,
      phaseIndex,
      itemIndex,
      blockedReason: item.waitingExternal
        ? "wacht extern"
        : (item.dependsOn ?? []).some((dependencyId) => !completedIds.has(dependencyId))
          ? "wacht op eerder werk"
          : undefined,
    })))
      .filter((entry) => entry.item.status === "pending" && entry.item.scope !== "future" && entry.item.scope !== "stretch")
      .sort((left, right) => {
        const leftOrder = left.item.manualOrder;
        const rightOrder = right.item.manualOrder;
        if (typeof leftOrder === "number" || typeof rightOrder === "number") {
          if (typeof leftOrder !== "number") return 1;
          if (typeof rightOrder !== "number") return -1;
          if (leftOrder !== rightOrder) return leftOrder - rightOrder;
        }
        return left.phaseIndex - right.phaseIndex || left.itemIndex - right.itemIndex;
      });
  }, [items, phases]);
  const queueHasManualOrder = queueEntries.some((entry) => typeof entry.item.manualOrder === "number");
  const nextItem = queueHasManualOrder ? queueEntries.find((entry) => !entry.blockedReason)?.item : undefined;
  const operational = state ? getAutoModeOperationalState(state) : undefined;
  const policyDirty = Boolean(state && (state.profile !== policy.profile || state.autoBrainstorm !== policy.autoBrainstorm || state.maxBrainstormIterations !== policy.maxBrainstormIterations || state.maxConsecutiveFailures !== policy.maxConsecutiveFailures || state.leaseMinutes !== policy.leaseMinutes || state.maxWorkItemsPerRun !== policy.maxWorkItemsPerRun || state.maxRunMinutes !== policy.maxRunMinutes || state.maxRecoveryMinutes !== policy.maxRecoveryMinutes));
  const updatePolicyNumber = (key: "maxBrainstormIterations" | "maxConsecutiveFailures" | "leaseMinutes" | "maxWorkItemsPerRun" | "maxRunMinutes" | "maxRecoveryMinutes", value: string, minimum: number, maximum: number) => { const parsed = Number(value); if (Number.isFinite(parsed)) setPolicy((current) => ({ ...current, profile: "custom", [key]: Math.max(minimum, Math.min(maximum, Math.trunc(parsed))) })); };
  const selectProfile = (profile: AutoModeState["profile"]) => { const settings = autonomyProfileDefinitions[profile].settings; setPolicy((current) => settings ? ({ ...current, profile, ...settings }) : ({ ...current, profile: "custom" })); };

  const reorderQueue = async (itemIds: string[]) => {
    if (!projectId || !state?.roadmap || queueSaving) return;
    const previous = state;
    const positions = new Map(itemIds.map((id, index) => [id, index]));
    setState({
      ...state,
      roadmap: {
        ...state.roadmap,
        phases: state.roadmap.phases.map((phase) => ({
          ...phase,
          items: phase.items.map((item) => positions.has(item.id) ? { ...item, manualOrder: positions.get(item.id) } : item),
        })),
      },
    });
    setQueueSaving(true);
    setError(undefined);
    try {
      const next = await autonomyApi.reorderQueue(projectId, itemIds);
      loadGeneration.current += 1;
      setLoading(false);
      setState(next);
      showSuccess("Wachtrijvolgorde opgeslagen");
    } catch (nextError) {
      setState(previous);
      setError(readableError(nextError));
      void load(true);
    } finally {
      setQueueSaving(false);
    }
  };

  const resetQueueOrder = async () => {
    if (!projectId || !state?.roadmap || queueSaving) return;
    const previous = state;
    setState({
      ...state,
      roadmap: {
        ...state.roadmap,
        phases: state.roadmap.phases.map((phase) => ({
          ...phase,
          items: phase.items.map((item) => ({ ...item, manualOrder: undefined })),
        })),
      },
    });
    setQueueSaving(true);
    setError(undefined);
    try {
      const next = await autonomyApi.resetQueueOrder(projectId);
      loadGeneration.current += 1;
      setLoading(false);
      setState(next);
      showSuccess("Automatische prioritering hersteld");
    } catch (nextError) {
      setState(previous);
      setError(readableError(nextError));
      void load(true);
    } finally {
      setQueueSaving(false);
    }
  };

  React.useEffect(() => {
    if (!projectId) return;
    // Follow running work closely; an idle roadmap only needs a slow refresh.
    const interval = window.setInterval(() => { if (document.visibilityState === "visible" && !saving && !queueSaving && !policyDirty) void load(true); }, workIsRunning ? 10_000 : 30_000);
    return () => window.clearInterval(interval);
  }, [load, policyDirty, projectId, queueSaving, saving, workIsRunning]);

  const leaseActive = Boolean(state?.activeLease && Date.parse(state.activeLease.expiresAt) > Date.now());
  const executorSeen = executor?.executorLastSeenAt ? new Date(executor.executorLastSeenAt).toLocaleString("nl-BE", { dateStyle: "short", timeStyle: "short" }) : undefined;
  const executorFact = leaseActive ? { label: "Bezig", detail: "Een geplande ChatGPT-uitvoerder werkt aan dit project." }
    : !executor?.executorStatus ? { label: "Onbekend", detail: "Er is geen actueel signaal van een uitvoerder voor dit project." }
    : executor.executorStatus === "working" || executor.executorStatus === "idle" ? { label: "Verbonden", detail: `Laatst gezien ${executorSeen ?? "onlangs"}.` }
    : executor.executorStatus === "degraded" ? { label: "Beperkt verbonden", detail: `De uitvoerder meldt een probleem. Laatst gezien ${executorSeen ?? "onbekend"}.` }
    : { label: "Niet verbonden", detail: `${executorSeen ? `Laatst gezien ${executorSeen}. ` : ""}Werk start bij de volgende geplande ChatGPT-run.` };

  if (loading && !state) return <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">Auto Mode laden…</div>;

  return <div className="w-full min-w-0 max-w-full space-y-6 [overflow-wrap:anywhere] [&_button]:max-w-full max-sm:[&_button]:whitespace-normal">
    <PageHeader title="Auto Mode" subtitle="Hier bepaal je of ProjectBrain zelfstandig doorwerkt en zie je of dat nu ook echt gebeurt." actions={<><Button variant="outline" onClick={() => { void load(policyDirty); void loadExecutor(); }} disabled={loading || saving}><RefreshCw size={14} />Vernieuwen</Button><Button onClick={() => navigate(`/projects/${projectId}/workspace`)}><ListTodo size={14} />Opdracht geven</Button></>} />
    {error ? <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div> : null}

    {state && operational ? <section className="pb-panel !p-0" aria-label="Toestand van Auto Mode">
      <dl className="grid divide-y md:grid-cols-3 md:divide-x md:divide-y-0">
        <div className="p-5"><dt className="pb-label">Gewenst</dt><dd className="mt-2"><div className="flex items-center justify-between gap-3"><Label htmlFor="auto-mode-toggle" className="text-lg font-semibold">Auto {state.enabled ? "aan" : "uit"}</Label><Switch id="auto-mode-toggle" aria-label="Auto Mode" checked={state.enabled} disabled={saving} onCheckedChange={(enabled) => void configure({ enabled })} /></div><p className="mt-1 text-sm leading-6 text-muted-foreground">{state.pauseAfterCurrent ? "Pauzeert na het huidige werk." : state.enabled ? "ProjectBrain mag zelf veilig werk oppakken." : "Werk blijft bewaard maar start niet."}</p>{state.enabled ? <Button size="sm" variant="outline" className="mt-3" onClick={() => void configure({ pauseAfterCurrent: true })} disabled={saving || state.pauseAfterCurrent}>{state.pauseAfterCurrent ? "Pauze gepland" : "Pauzeer na huidig werk"}</Button> : null}</dd></div>
        <div className="p-5"><dt className="pb-label">Uitvoerder</dt><dd className="mt-2"><p className="text-lg font-semibold">{executorFact.label}</p><p className="mt-1 text-sm leading-6 text-muted-foreground">{executorFact.detail}</p></dd></div>
        <div className="p-5"><dt className="pb-label">Werk</dt><dd className="mt-2"><p className={`flex items-center gap-2 text-lg font-semibold ${operational.tone === "active" ? "text-info" : operational.tone === "blocked" ? "text-warning" : ""}`}>{operational.tone === "active" ? <span className="pb-live-dot" data-live="true" aria-hidden="true" /> : null}<span>{operational.label}</span></p><p className="mt-1 text-sm leading-6 text-muted-foreground">{operational.headline}</p></dd></div>
      </dl>
      <div className="grid gap-5 border-t p-5 md:grid-cols-3">
        <div className="min-w-0"><p className="pb-label">Nu</p><p className="mt-1 text-sm">{inProgressItem && leaseActive ? inProgressItem.title : leaseActive ? "Uitvoerder is bezig" : "Niets in uitvoering"}</p></div>
        <div className="min-w-0"><p className="pb-label">Hierna</p><p className="mt-1 text-sm">{nextItem?.title ?? (openItems.length ? queueHasManualOrder ? activePhase?.title ?? "Wordt bepaald" : "ProjectBrain kiest de volgende veilige stap" : "Geen open werk")}</p></div>
        <div className="min-w-0"><p className="pb-label">Voortgang</p>{items.length ? <><p className="pb-num mt-1 text-sm">{completedItems} van {items.length} werkitems klaar</p><Progress className="mt-2 h-1.5" value={progress} aria-valuetext={`${completedItems} van ${items.length} werkitems voltooid`} /></> : <p className="mt-1 text-sm text-muted-foreground">Nog geen werk gepland</p>}</div>
      </div>
      {operational.tone === "neutral" ? <p className="border-t px-5 py-4 text-sm leading-6 text-muted-foreground">{operational.detail}</p> : null}
    </section> : null}

    {state?.blocker?.kind === "retryable" ? <section className="pb-panel flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><h2 className="font-semibold">Herstelt automatisch</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">{summarizeTechnicalBlocker(state.blocker.reason)} Jij hoeft niets te doen.</p><BlockerReason reason={state.blocker.reason} />{state.blocker.retryAt ? <p className="mt-1 text-xs text-muted-foreground">Nieuwe poging vanaf {new Date(state.blocker.retryAt).toLocaleString("nl-BE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p> : null}</div><Button variant="outline" onClick={() => void resume()} disabled={saving}><RotateCcw size={14} />Nu opnieuw proberen</Button></section> : null}
    {state?.blocker?.kind === "human" ? <section className="pb-you flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><h2 className="font-semibold">Wacht op jouw beslissing of toegang</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">{summarizeHumanBlocker(state.blocker.reason)}</p><BlockerReason reason={state.blocker.reason} /></div><div className="flex max-w-full flex-wrap gap-2"><Button className="pb-you-action" onClick={() => navigate(`/projects/${projectId}/attention`)}>Jouw aandacht <ArrowRight size={14} /></Button><Button variant="outline" onClick={() => void resume()} disabled={saving}>Opgelost, hervatten</Button></div></section> : null}

    <details className="rounded-xl border bg-card"><summary className="cursor-pointer p-4 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">Roadmap en wachtrij</summary><div className="space-y-4 border-t p-4"><SortableWorkQueue entries={queueEntries} saving={queueSaving} manualOrdering={queueHasManualOrder} onReorder={(itemIds) => void reorderQueue(itemIds)} onReset={() => void resetQueueOrder()} /><div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div className="min-w-0"><p className="font-semibold">Afgesproken werk</p><p className="text-sm text-muted-foreground">{state?.roadmap ? `${openItems.length} open · ${completedItems}/${items.length} voltooid` : "Nog geen roadmap of opdrachten."}</p></div><span className="text-2xl font-bold tabular-nums">{progress}%</span></div>{phases.map((phase, index) => { const done = phase.items.filter((item) => item.status === "completed").length; return <div key={phase.id} className="pb-tile min-w-0 p-4"><div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0"><p className="font-semibold">{index + 1}. {phase.title}</p><p className="mt-1 text-sm text-muted-foreground">{phase.objective}</p></div><Badge variant={phaseVariant(phase)} className="max-w-full whitespace-normal [overflow-wrap:anywhere]">{autoModePhaseLabel[phase.status]}</Badge></div><p className="mt-2 text-xs text-muted-foreground">{done}/{phase.items.length} items</p>{phase.items.length ? <div className="mt-3 grid min-w-0 gap-2 md:grid-cols-2">{phase.items.map((item) => <div key={item.id} className="min-w-0 rounded-md bg-muted/35 px-3 py-2 text-sm"><div className="flex min-w-0 items-start gap-2">{item.status === "completed" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> : <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${item.status === "blocked" ? "bg-destructive" : item.status === "in_progress" ? "bg-primary" : "bg-muted-foreground/50"}`} />}<span className="min-w-0">{item.title}</span></div><p className="mt-1 pl-6 text-xs text-muted-foreground">{autoModeItemLabel[item.status]} · {item.attempts} {item.attempts === 1 ? "poging" : "pogingen"}</p></div>)}</div> : null}</div>; })}{!items.length ? <Button variant="outline" onClick={() => navigate(`/projects/${projectId}/workspace`)}>Opdracht geven <ArrowRight className="ml-2 h-4 w-4" /></Button> : null}</div></details>

    <details className="rounded-xl border bg-card"><summary className="cursor-pointer p-4 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">Autonomiebeleid en geavanceerde instellingen</summary><div className="grid min-w-0 gap-6 border-t p-4 xl:grid-cols-2"><Card className="min-w-0"><CardHeader><CardTitle>Autonomieprofiel</CardTitle><CardDescription>Routinewerk automatiseren zonder echte risico- of productbeslissingen te verbergen.</CardDescription></CardHeader><CardContent className="space-y-4"><div className="grid min-w-0 gap-2 sm:grid-cols-2">{autonomyProfileOrder.map((profile) => { const definition = autonomyProfileDefinitions[profile]; return <Button key={profile} type="button" variant={policy.profile === profile ? "default" : "outline"} className="h-auto min-h-16 w-full min-w-0 max-w-full justify-start whitespace-normal text-left [overflow-wrap:anywhere]" onClick={() => selectProfile(profile)}><span className="min-w-0"><span className="block font-semibold">{definition.label}</span><span className="mt-1 block text-xs font-normal opacity-80">{definition.description}</span></span></Button>; })}</div><details className="rounded-lg border"><summary className="cursor-pointer p-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">Geavanceerde grenzen</summary><div className="grid min-w-0 gap-4 border-t p-3 sm:grid-cols-2"><div className="min-w-0 space-y-2"><Label htmlFor="brainstorm-iterations">Max. brainstormrondes</Label><Input id="brainstorm-iterations" type="number" min={1} max={10} value={policy.maxBrainstormIterations} onChange={(event) => updatePolicyNumber("maxBrainstormIterations", event.target.value, 1, 10)} /></div><div className="min-w-0 space-y-2"><Label htmlFor="failure-limit">Pogingen voor langere pauze</Label><Input id="failure-limit" type="number" min={1} max={10} value={policy.maxConsecutiveFailures} onChange={(event) => updatePolicyNumber("maxConsecutiveFailures", event.target.value, 1, 10)} /></div><div className="min-w-0 space-y-2"><Label htmlFor="lease-minutes">Reservering per werkitem (min.)</Label><Input id="lease-minutes" type="number" min={5} max={120} value={policy.leaseMinutes} onChange={(event) => updatePolicyNumber("leaseMinutes", event.target.value, 5, 120)} /></div><div className="min-w-0 space-y-2"><Label htmlFor="run-items">Werkitems per run</Label><Input id="run-items" type="number" min={1} max={20} value={policy.maxWorkItemsPerRun} onChange={(event) => updatePolicyNumber("maxWorkItemsPerRun", event.target.value, 1, 20)} /></div><div className="min-w-0 space-y-2"><Label htmlFor="run-minutes">Looptijd per run</Label><Input id="run-minutes" type="number" min={5} max={55} value={policy.maxRunMinutes} onChange={(event) => updatePolicyNumber("maxRunMinutes", event.target.value, 5, 55)} /></div><div className="min-w-0 space-y-2"><Label htmlFor="recovery-minutes">Max. hersteltijd (min.)</Label><Input id="recovery-minutes" type="number" min={15} max={1440} value={policy.maxRecoveryMinutes} onChange={(event) => updatePolicyNumber("maxRecoveryMinutes", event.target.value, 15, 1440)} /></div><div className="flex min-w-0 items-center justify-between gap-4 sm:col-span-2"><div className="min-w-0"><Label htmlFor="auto-brainstorm">Verkennen na afgerond werk</Label><p className="text-xs text-muted-foreground">Zoek na concrete taken nog naar echte gaten.</p></div><Switch id="auto-brainstorm" checked={policy.autoBrainstorm} onCheckedChange={(checked) => setPolicy((current) => ({ ...current, profile: "custom", autoBrainstorm: checked }))} /></div></div></details><Button variant="outline" className="w-full" onClick={() => void savePolicy()} disabled={saving || !policyDirty}>Beleid opslaan</Button></CardContent></Card><Card className="min-w-0"><CardHeader><CardTitle>Roadmap handmatig importeren</CardTitle><CardDescription>Alleen voor geavanceerd beheer; gewone opdrachten gaan automatisch naar de duurzame wachtrij.</CardDescription></CardHeader><CardContent className="space-y-4"><div className="min-w-0 space-y-2"><Label htmlFor="roadmap-title">Titel</Label><Input id="roadmap-title" value={roadmapTitle} onChange={(event) => setRoadmapTitle(event.target.value)} /></div><div className="min-w-0 space-y-2"><Label htmlFor="roadmap-markdown">Roadmap</Label><Textarea id="roadmap-markdown" value={roadmapMarkdown} onChange={(event) => { setRoadmapMarkdown(event.target.value); setConfirmRoadmapReplacement(false); }} rows={10} className="max-w-full min-w-0 font-mono text-sm" /></div>{confirmRoadmapReplacement ? <div role="alert" className="min-w-0 rounded-lg border border-warning/30 bg-warning/10 p-4"><p className="font-semibold">Bestaande roadmap en voortgang vervangen?</p><div className="mt-3 flex max-w-full flex-wrap gap-2"><Button variant="destructive" onClick={() => void importRoadmap()} disabled={saving}>Definitief vervangen</Button><Button variant="outline" onClick={() => setConfirmRoadmapReplacement(false)}>Annuleren</Button></div></div> : <Button onClick={() => void importRoadmap()} disabled={saving || roadmapMarkdown.trim().length < 3}><Upload className="mr-2 h-4 w-4" />{state?.roadmap ? "Roadmap bijwerken" : "Roadmap importeren"}</Button>}</CardContent></Card></div></details>

    <details className="rounded-xl border bg-card"><summary className="cursor-pointer p-4 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"><BrainCircuit className="mr-2 inline-block h-5 w-5 align-text-bottom" />Technische autonome activiteit</summary><div className="border-t p-4">{state?.events.length ? <div className="space-y-3">{[...state.events].reverse().slice(0, 20).map((entry) => <div key={entry.id} className="min-w-0 border-b pb-3 last:border-0"><div className="flex min-w-0 flex-wrap items-center gap-2"><span className="min-w-0 text-sm font-medium">{entry.summary}</span><Badge variant="outline" className="max-w-full whitespace-normal text-[10px] [overflow-wrap:anywhere]">{entry.actor}</Badge></div><p className="mt-1 text-xs text-muted-foreground">{new Date(entry.at).toLocaleString("nl-BE")} · {entry.type}</p></div>)}</div> : <p className="text-sm text-muted-foreground">Nog geen autonome activiteit.</p>}</div></details>
  </div>;
};

export default AutoMode;
