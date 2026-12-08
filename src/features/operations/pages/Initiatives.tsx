"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowRight, CheckCircle2, ClipboardCheck, Database, Loader2, RefreshCw, ShieldAlert } from "lucide-react";
import { Badge, Button, Card, CardContent } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { getInitiativesForProject, getReviewQueueItemsForProject } from "@/shared/lib/projectbrainSelectors";
import { useProjectAttentionData, useProjectInitiativesData, useProjectReviewQueueData } from "@/shared/hooks/useProjectData";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { autonomyApi, type AutoModeState } from "@/shared/api/autonomyApi";
import { useProject } from "@/shared/contexts/ProjectContext";
import { getCurrentProjectHumanBlocker, getInitiativeAttentionReason, getProjectAttentionSummary, getReviewAttentionReason } from "@/shared/lib/projectAttention";
import { classifySnapshotFreshness } from "@/shared/lib/runnerStatisticsPresentation";
import { useVisibleClock } from "@/shared/hooks/useVisibleClock";

const initiativeStatusLabels: Record<string, string> = {
  proposed: "Beslissing nodig",
  planned: "Voorbereid",
  active: "ProjectBrain werkt",
  complete: "Klaar",
  paused: "Gepauzeerd",
};

const attentionKindLabels: Record<string, string> = {
  decision: "Beslissing",
  approval: "Goedkeuring",
  conflict: "Waarheidsconflict",
  escalated_recovery: "Herstelkeuze",
  capability: "Toegang of capability",
  acceptance: "Acceptatie",
};

const Initiatives = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { projects } = useProject();
  const project = projects.find((item) => item.id === projectId);
  const localInitiatives = useMemo(() => projectId ? getInitiativesForProject(projectId) : [], [projectId]);
  const initiativesData = useProjectInitiativesData(projectId, localInitiatives);
  const reviewsData = useProjectReviewQueueData(projectId);
  const canonicalAttentionData = useProjectAttentionData(projectId);
  const [autoState, setAutoState] = useState<{ projectId: string; state: AutoModeState }>();
  const [autoLoading, setAutoLoading] = useState(projectBrainClientMode === "real");
  const [autoResuming, setAutoResuming] = useState(false);
  const [autoError, setAutoError] = useState<string>();
  const autoRequest = useRef(0);
  const clockNow = useVisibleClock();
  const initiatives = initiativesData.data ?? localInitiatives;
  const isRealMode = projectBrainClientMode === "real";
  const rawReviewItems = isRealMode
    ? reviewsData.data ?? []
    : projectId ? [...(project?.starterReviewItems ?? []), ...getReviewQueueItemsForProject(projectId)] : [];
  const attention = getProjectAttentionSummary({ initiatives, reviewItems: rawReviewItems });

  const loadAuto = useCallback(async () => {
    const request = ++autoRequest.current;
    const requestedProject = projectId;
    if (!projectId || !isRealMode) {
      setAutoState(undefined);
      setAutoLoading(false);
      setAutoError(undefined);
      return;
    }
    setAutoLoading(true);
    try {
      const state = await autonomyApi.get(projectId);
      if (request === autoRequest.current) {
        setAutoState({ projectId: requestedProject, state });
        setAutoError(undefined);
      }
    } catch (error) {
      if (request === autoRequest.current) setAutoError(error instanceof Error ? error.message : "Auto-status kon niet worden geladen.");
    } finally {
      if (request === autoRequest.current) setAutoLoading(false);
    }
  }, [isRealMode, projectId]);

  useEffect(() => { void loadAuto(); }, [loadAuto]);

  const { decisionItems, blockedItems, reviewItems } = attention;
  const autoHumanBlocker = getCurrentProjectHumanBlocker(autoState, projectId);
  const hasCanonicalAttention = isRealMode && canonicalAttentionData.data !== undefined;
  const canonicalItems = canonicalAttentionData.data?.items ?? [];
  const totalAttention = hasCanonicalAttention ? canonicalAttentionData.data?.total ?? 0 : attention.total + (autoHumanBlocker ? 1 : 0);
  const activeItems = initiatives.filter((initiative) => initiative.status === "active" || initiative.status === "planned");
  const attentionError = canonicalAttentionData.error ?? initiativesData.error ?? reviewsData.error;
  const attentionSourcesFailed = Boolean(attentionError || autoError);
  const attentionFreshness = classifySnapshotFreshness({ generatedAt: canonicalAttentionData.data?.generatedAt, failed: attentionSourcesFailed }, clockNow);
  const attentionLoading = isRealMode && !attentionSourcesFailed && (canonicalAttentionData.isLoading || initiativesData.isLoading || reviewsData.isLoading || autoLoading);
  const attentionUnavailable = isRealMode && (attentionSourcesFailed || (hasCanonicalAttention && attentionFreshness !== "current"));
  const attentionMustNotClaimCurrent = attentionUnavailable || attentionLoading;
  const attentionTimeLabel = canonicalAttentionData.data?.generatedAt && Number.isFinite(Date.parse(canonicalAttentionData.data.generatedAt))
    ? new Date(canonicalAttentionData.data.generatedAt).toLocaleString("nl-BE")
    : "tijdstip onbekend";
  const attentionStatusMessage = !hasCanonicalAttention
    ? "ProjectBrain toont daarom geen misleidende nulstand."
    : attentionFreshness === "last-known"
      ? `Laatst bekende inbox gegenereerd ${attentionTimeLabel}.`
      : `Het bronmoment (${attentionTimeLabel}) kon niet als actueel worden bevestigd.`;
  const reloadAttention = () => void Promise.all([canonicalAttentionData.reload(), initiativesData.reload(), reviewsData.reload(), loadAuto()]);

  const resumeAuto = async () => {
    if (!projectId || autoResuming) return;
    const requestedProject = projectId;
    const request = ++autoRequest.current;
    setAutoResuming(true);
    setAutoError(undefined);
    try {
      const state = await autonomyApi.resume(projectId);
      if (request === autoRequest.current) setAutoState({ projectId: requestedProject, state });
      await Promise.all([canonicalAttentionData.reload(), initiativesData.reload(), reviewsData.reload()]);
    } catch (error) {
      if (request === autoRequest.current) setAutoError(error instanceof Error ? error.message : "Auto Mode kon niet worden hervat.");
    } finally {
      setAutoResuming(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Jouw aandacht"
        subtitle="Eén inbox voor beslissingen, menselijke blokkades en kennisreviews die ProjectBrain niet verantwoord zelf kan afhandelen. Technische retries blijven hier bewust buiten."
        actions={isRealMode ? <Button size="sm" variant="outline" onClick={reloadAttention} disabled={initiativesData.isLoading || reviewsData.isLoading || canonicalAttentionData.isLoading || autoLoading || autoResuming}><RefreshCw size={14} className={initiativesData.isLoading || reviewsData.isLoading || canonicalAttentionData.isLoading || autoLoading ? "mr-2 animate-spin" : "mr-2"} />Bijwerken</Button> : undefined}
      />

      <Card className={attentionLoading || attentionUnavailable ? "border-dashed" : totalAttention ? "border-amber-300 bg-amber-50/30" : "border-emerald-300 bg-emerald-50/30"}>
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className={`rounded-full p-2 ${attentionLoading || attentionUnavailable ? "bg-muted text-muted-foreground" : totalAttention ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>{attentionLoading ? <Loader2 size={20} className="animate-spin" /> : attentionUnavailable ? <AlertTriangle size={20} /> : totalAttention ? <ClipboardCheck size={20} /> : <CheckCircle2 size={20} />}</span>
            <div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Menselijke tussenkomst</p><h2 className="mt-1 text-xl font-semibold">{attentionLoading ? "Actuele aandachtspunten controleren…" : attentionUnavailable ? "Aandacht niet actueel" : totalAttention ? `${totalAttention} item(s) vragen jouw aandacht` : "Niets wacht op jou"}</h2><p className="mt-1 max-w-2xl text-sm text-muted-foreground">{attentionLoading ? "ProjectBrain vergelijkt beslissingen, blokkades, Auto Mode en kennisreviews voordat het een resultaat toont." : attentionUnavailable ? `De actuele bronnen konden niet worden bevestigd. ${attentionStatusMessage}` : totalAttention ? "ProjectBrain heeft deze items bewust niet autonoom beslist. Technische storingen met automatische retry tellen hier niet mee." : "ProjectBrain kan binnen de huidige scope zelfstandig verder. Je hoeft geen technische approval te geven."}</p></div>
          </div>
          {attentionUnavailable ? <Button variant="outline" onClick={reloadAttention} disabled={initiativesData.isLoading || reviewsData.isLoading || canonicalAttentionData.isLoading || autoLoading || autoResuming}><RefreshCw size={14} />Opnieuw controleren</Button> : !attentionLoading && !totalAttention ? <Button onClick={() => navigate(`/projects/${projectId}/workspace`)}>Nieuwe opdracht <ArrowRight size={14} /></Button> : null}
        </CardContent>
      </Card>

      {attentionError || autoError ? <Card className="border-destructive/40"><CardContent className="p-5"><p className="font-semibold text-destructive">De beslisinbox kon niet volledig worden geladen.</p><p className="mt-1 text-sm text-muted-foreground">Er wordt geen misleidende nulstand getoond zolang een gegevensbron ontbreekt. {attentionError?.message ?? autoError}</p><Button className="mt-3" variant="outline" size="sm" onClick={reloadAttention}>Opnieuw proberen</Button></CardContent></Card> : null}

      {hasCanonicalAttention ? (
        <section className="space-y-3" aria-labelledby="canonical-attention-title">
          <div><h2 id="canonical-attention-title" className="flex items-center gap-2 text-lg font-semibold"><ClipboardCheck size={18} />Actieve aandacht</h2><p className="mt-1 text-sm text-muted-foreground">ProjectBrain groepeert beslissingen, approvals, kennisconflicten en geëscaleerd herstel op één oorzaak.</p></div>
          {canonicalItems.length ? <div className="space-y-2">{canonicalItems.map((item) => <Card key={item.id} className={item.severity === "critical" ? "border-destructive/40" : "border-amber-300"}><CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><div className="flex flex-wrap gap-2"><Badge variant={item.severity === "critical" ? "destructive" : "default"}>{attentionKindLabels[item.kind] ?? "Actie"}</Badge>{item.severity === "warning" ? <Badge variant="outline">Belangrijk</Badge> : null}{attentionMustNotClaimCurrent ? <Badge variant="outline">{attentionFreshness === "last-known" ? "Laatst bekend" : "Tijdstip onbekend"}</Badge> : null}</div><p className="mt-2 font-semibold">{item.title}</p><p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{item.summary}</p>{item.actionable !== false ? <p className="mt-2 text-xs font-medium text-amber-800">Waarom jij? Dit item kan niet veilig zonder jouw keuze, toegang of expliciete bevestiging worden afgehandeld.</p> : null}{attentionMustNotClaimCurrent && item.actionable !== false ? <p className="mt-2 text-xs text-muted-foreground">Controleer eerst de actuele inbox voordat je deze opgeslagen actie uitvoert.</p> : null}</div>{item.actionable === false ? null : attentionMustNotClaimCurrent ? null : <Button variant={item.severity === "critical" ? "destructive" : "default"} onClick={() => navigate(item.route)}>Openen <ArrowRight size={14} /></Button>}</CardContent></Card>)}</div> : attentionMustNotClaimCurrent ? <Card className="border-dashed"><CardContent className="p-5 text-sm text-muted-foreground">Actuele aandachtspunten zijn onbekend; een lege inbox is niet bevestigd.</CardContent></Card> : <Card className="border-dashed"><CardContent className="flex items-start gap-3 p-5"><CheckCircle2 size={18} className="mt-0.5 text-emerald-700" /><div><p className="font-semibold">Geen menselijke acties</p><p className="mt-1 text-sm text-muted-foreground">Technische retries, wachten op externe systemen en gewone uitvoering worden automatisch beheerd.</p></div></CardContent></Card>}
        </section>
      ) : null}

      {!hasCanonicalAttention && !attentionMustNotClaimCurrent && (blockedItems.length || autoHumanBlocker) ? (
        <section className="space-y-3" aria-labelledby="blocked-attention-title">
          <div><h2 id="blocked-attention-title" className="flex items-center gap-2 text-lg font-semibold"><ShieldAlert size={18} className="text-destructive" />Geblokkeerd</h2><p className="mt-1 text-sm text-muted-foreground">Alleen blokkades waarvoor echt jouw beslissing, toegang of herstelactie nodig is.</p></div>
          {autoHumanBlocker ? <Card className="border-destructive/40"><CardContent className="flex flex-col gap-4 p-4"><div><div className="flex flex-wrap gap-2"><Badge variant="destructive">Autonome uitvoering geblokkeerd</Badge><Badge variant="outline">Menselijke actie</Badge></div><p className="mt-2 font-semibold">ProjectBrain kan dit niet verantwoord zelf oplossen</p><p className="mt-1 text-sm text-muted-foreground">{autoHumanBlocker.reason}</p><p className="mt-2 text-xs font-medium text-destructive">Waarom jij? De backend heeft positieve aanwijzingen gevonden voor credentials, autorisatie, destructief risico of een echte owner/productkeuze. Een gewone runner-, CI-, netwerk- of providerfout komt hier niet terecht.</p></div><div className="flex flex-col gap-2 sm:flex-row"><Button variant="destructive" onClick={() => void resumeAuto()} disabled={autoResuming}>{autoResuming ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}{autoResuming ? "Hervatten…" : "Ik heb dit opgelost — hervatten"}</Button><Button variant="outline" onClick={() => navigate(`/projects/${projectId}/auto`)}>Technische details <ArrowRight size={14} /></Button></div></CardContent></Card> : null}
          {blockedItems.map((initiative) => <Card key={initiative.id} className="border-destructive/40"><CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"><div><Badge variant="destructive">Geblokkeerd</Badge><p className="mt-2 font-semibold">{initiative.title}</p><p className="mt-1 text-sm text-muted-foreground">{initiative.intent}</p><p className="mt-2 text-xs font-medium text-destructive">Waarom jij? {getInitiativeAttentionReason(initiative)}</p></div><Button variant="destructive" onClick={() => navigate(`/projects/${projectId}/initiatives/${initiative.id}`)}>Bekijken <ArrowRight size={14} /></Button></CardContent></Card>)}
        </section>
      ) : null}

      {!hasCanonicalAttention && !attentionUnavailable ? <section className="space-y-3" aria-labelledby="decisions-title">
        <div><h2 id="decisions-title" className="flex items-center gap-2 text-lg font-semibold"><ClipboardCheck size={18} />Beslissingen</h2><p className="mt-1 text-sm text-muted-foreground">Alleen product-, scope- of risicokeuzes die niet veilig automatisch kunnen worden afgeleid.</p></div>
        {decisionItems.map((initiative) => (
          <Card key={initiative.id} className="border-amber-300">
            <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0"><div className="flex flex-wrap gap-2"><Badge>{initiativeStatusLabels[initiative.status] ?? "Beslissing nodig"}</Badge><Badge variant="outline">{initiative.priority}</Badge>{initiative.sourceType === "chatgpt_feature_delivery" ? <Badge variant="secondary">ProjectBrain-opdracht</Badge> : null}</div><p className="mt-2 font-semibold">{initiative.title}</p><p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{initiative.intent}</p><p className="mt-2 text-xs font-medium text-amber-800">Waarom jij? {getInitiativeAttentionReason(initiative)}</p></div>
              <Button onClick={() => navigate(`/projects/${projectId}/initiatives/${initiative.id}`)}>Beslissing openen <ArrowRight size={14} /></Button>
            </CardContent>
          </Card>
        ))}
        {!attentionLoading && !decisionItems.length ? <Card className="border-dashed"><CardContent className="flex items-start gap-3 p-5"><CheckCircle2 size={18} className="mt-0.5 text-emerald-700" /><div><p className="font-semibold">Geen product- of risicobeslissingen</p><p className="mt-1 text-sm text-muted-foreground">Normale plannen en veilige repositorywijzigingen hoeven niet handmatig te worden goedgekeurd.</p></div></CardContent></Card> : null}
      </section> : null}

      {!hasCanonicalAttention && !attentionMustNotClaimCurrent && reviewItems.length ? (
        <section className="space-y-3" aria-labelledby="knowledge-reviews-title">
          <div><h2 id="knowledge-reviews-title" className="flex items-center gap-2 text-lg font-semibold"><AlertTriangle size={18} />Kennis die bevestiging vraagt</h2><p className="mt-1 text-sm text-muted-foreground">Voorstellen die de blijvende projectkennis veranderen. Dit staat los van normale code-uitvoering.</p></div>
          <Card><CardContent className="space-y-2 p-4">{reviewItems.slice(0, 5).map((item) => <div key={item.id} className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold">{item.title}</p><p className="mt-1 text-xs text-muted-foreground">{item.description}</p><p className="mt-2 text-xs font-medium text-amber-800">Waarom jij? {getReviewAttentionReason(item)}</p></div><div className="flex shrink-0 items-center gap-2"><Badge variant="outline">{item.priority}</Badge><Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/review-queue?reviewItemId=${encodeURIComponent(item.id)}`)}>Beoordelen <ArrowRight size={14} /></Button></div></div>)}{reviewItems.length > 5 ? <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/review-queue`)}>Alle {reviewItems.length} kennisreviews openen <ArrowRight size={14} /></Button> : null}</CardContent></Card>
        </section>
      ) : null}

      <details className="rounded-xl border bg-card">
        <summary className="cursor-pointer list-none p-4 text-sm font-medium">Technische planning en werk in uitvoering</summary>
        <div className="space-y-3 border-t p-4">
          <p className="text-sm text-muted-foreground">Dit is diagnostische informatie. ProjectBrain beheert normale planning, Auto-retries en uitvoering zelf.</p>
          {activeItems.map((initiative) => attentionMustNotClaimCurrent ? <div key={initiative.id} className="rounded-lg border p-3"><p className="font-semibold">{initiative.title}</p><p className="mt-1 text-xs text-muted-foreground">Opgeslagen planning · actuele inbox niet bevestigd</p></div> : <button key={initiative.id} type="button" onClick={() => navigate(`/projects/${projectId}/initiatives/${initiative.id}`)} className="flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left"><span className="min-w-0"><span className="block truncate font-semibold">{initiative.title}</span><span className="mt-1 block text-xs text-muted-foreground">{initiativeStatusLabels[initiative.status] ?? initiative.status}</span></span><ArrowRight size={14} /></button>)}
          {!activeItems.length ? <p className="text-sm text-muted-foreground">Geen technische werkitems in uitvoering.</p> : null}
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><Database size={14} />{isRealMode ? "Live ProjectBrain-data" : "Lokale voorbeelddata"}</div>
        </div>
      </details>
    </div>
  );
};

export default Initiatives;
