"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
import { getUserFacingError } from "@/shared/lib/userFacingError";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowRight, CheckCircle2, ClipboardCheck, Database, Loader2, RefreshCw, ShieldAlert } from "lucide-react";
import { Badge, Button, Card, CardContent, InfoHint } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { getInitiativesForProject, getReviewQueueItemsForProject } from "@/shared/lib/projectbrainSelectors";
import { useProjectAttentionData, useProjectInitiativesData, useProjectReviewQueueData } from "@/shared/hooks/useProjectData";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { autonomyApi, type AutoModeState } from "@/shared/api/autonomyApi";
import { useProject } from "@/shared/contexts/ProjectContext";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { getCurrentProjectHumanBlocker, getInitiativeAttentionReason, getProjectAttentionSummary, getReviewAttentionReason } from "@/shared/lib/projectAttention";
import { classifySnapshotFreshness } from "@/shared/lib/runnerStatisticsPresentation";
import { useVisibleClock } from "@/shared/hooks/useVisibleClock";

const initiativeStatusLabels: Record<string, string> = {
  proposed: "Beslissing nodig",
  planned: "Voorbereid",
  active: "In de planning",
  complete: "Klaar",
  paused: "Gepauzeerd",
};

const attentionKindLabels: Record<string, string> = {
  decision: "Beslissing",
  approval: "Goedkeuring",
  conflict: "Tegenstrijdige kennis",
  escalated_recovery: "Herstelkeuze",
  capability: "Toegang",
  acceptance: "Acceptatie",
};

const attentionActionLabels: Record<string, string> = {
  decision: "Beslissen",
  approval: "Plan beoordelen",
  conflict: "Kiezen wat klopt",
  escalated_recovery: "Herstel kiezen",
  capability: "Toegang bekijken",
  acceptance: "Bevinding beoordelen",
};
const AUTO_BLOCKER_ID = "autonomy:human-blocker";

const Initiatives = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { projects, projectDataError, projectDataLoading } = useProject();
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
      if (request === autoRequest.current) setAutoError(getUserFacingError(error, "Auto-status kon niet worden geladen."));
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
      if (request === autoRequest.current) setAutoError(getUserFacingError(error, "Auto Mode kon niet worden hervat."));
    } finally {
      setAutoResuming(false);
    }
  };

  // Like the other project pages: without a loaded project there is no inbox to show honestly.
  if (!project && (projectDataError || projectDataLoading)) return <ProjectRouteFallback projectId={projectId} />;

  return (
    <div className="space-y-6">
      <PageHeader
        kicker={project?.name ?? "Project"}
        title="Jouw aandacht"
        subtitle="Alleen beslissingen en blokkades die ProjectBrain niet verantwoord zelf kan afhandelen."
        actions={isRealMode ? <Button size="sm" variant="outline" onClick={reloadAttention} disabled={initiativesData.isLoading || reviewsData.isLoading || canonicalAttentionData.isLoading || autoLoading || autoResuming}><RefreshCw size={14} className={initiativesData.isLoading || reviewsData.isLoading || canonicalAttentionData.isLoading || autoLoading ? "mr-2 animate-spin" : "mr-2"} />Bijwerken</Button> : undefined}
      />

      {hasCanonicalAttention && canonicalItems.length && !attentionUnavailable && !attentionLoading ? null : <Card className={attentionLoading || attentionUnavailable ? "border-dashed" : totalAttention ? "pb-you !p-0" : ""}>
        <CardContent className="pb-scope flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className={`mt-1 ${attentionLoading || attentionUnavailable ? "text-muted-foreground" : totalAttention ? "text-warning" : "text-info"}`}>{attentionLoading ? <Loader2 size={16} className="animate-spin" /> : attentionUnavailable ? <AlertTriangle size={16} /> : totalAttention ? <ClipboardCheck size={16} /> : <CheckCircle2 size={16} />}</span>
            <div><div className="flex items-center gap-1"><h2 className="text-xl font-semibold">{attentionLoading ? "Actuele aandachtspunten controleren…" : attentionUnavailable ? "Aandacht niet actueel" : totalAttention ? `${totalAttention} ${totalAttention === 1 ? "item vraagt" : "items vragen"} jouw aandacht` : "Niets wacht op jou"}</h2><InfoHint label="Toelichting">{attentionLoading ? "ProjectBrain vergelijkt beslissingen, blokkades, Auto Mode en kennisreviews voordat het een resultaat toont." : attentionUnavailable ? `De actuele bronnen konden niet worden bevestigd. ${attentionStatusMessage}` : totalAttention ? "ProjectBrain heeft deze items bewust niet autonoom beslist. Technische storingen met automatische retry tellen hier niet mee." : "ProjectBrain kan binnen de huidige scope zelfstandig verder. Je hoeft geen technische approval te geven."}</InfoHint></div></div>
          </div>
          {attentionUnavailable && !(attentionError || autoError) ? <Button variant="outline" onClick={reloadAttention} disabled={initiativesData.isLoading || reviewsData.isLoading || canonicalAttentionData.isLoading || autoLoading || autoResuming}><RefreshCw size={14} />Opnieuw controleren</Button> : !attentionLoading && !totalAttention ? <Button onClick={() => navigate(`/projects/${projectId}/workspace`)}>Nieuwe opdracht <ArrowRight size={14} /></Button> : null}
        </CardContent>
      </Card>}

      {attentionError || autoError ? <Card className="border-destructive/40"><CardContent className="p-5"><p className="font-semibold text-destructive">Niet alles kon worden geladen.</p><p className="mt-1 text-sm text-muted-foreground">Een deel van de gegevens ontbreekt, dus het aantal kan nog wijzigen.{autoError ? ` ${autoError}` : ""}</p><Button className="mt-3" variant="outline" size="sm" onClick={reloadAttention}>Opnieuw proberen</Button></CardContent></Card> : null}

      {hasCanonicalAttention && (canonicalItems.length || attentionMustNotClaimCurrent) ? (
        <section className="space-y-3" aria-labelledby="canonical-attention-title">
          <div className="flex items-center gap-1"><h2 id="canonical-attention-title" className="pb-section-title">{canonicalItems.length && !attentionMustNotClaimCurrent ? `${totalAttention} ${totalAttention === 1 ? "item vraagt" : "items vragen"} jouw aandacht` : "Wat op jou wacht"}</h2><InfoHint label="Uitleg bij deze sectie">Eén punt per oorzaak: goedkeuringen, keuzes, tegenstrijdige kennis, toegang en herstel dat niet automatisch kan.</InfoHint></div>
          {canonicalItems.length ? <ul className={`${attentionMustNotClaimCurrent ? "pb-panel" : "pb-you"} !p-0 divide-y`}>{canonicalItems.map((item) => {
            const selfRoute = item.route === `/projects/${projectId}/attention`;
            const locked = attentionMustNotClaimCurrent || item.actionable === false;
            return <li key={item.id} className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground"><span className="font-medium text-warning">{attentionKindLabels[item.kind] ?? "Actie"}</span>{item.severity === "critical" ? <span className="text-foreground">Dringend</span> : null}{attentionMustNotClaimCurrent ? <span>{attentionFreshness === "last-known" ? "Laatst bekend" : "Tijdstip onbekend"}</span> : null}<time dateTime={item.createdAt} className="pb-num">{new Date(item.createdAt).toLocaleString("nl-BE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time></p><p className="mt-1 text-base font-semibold">{item.title}</p><p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{item.summary}</p>{attentionMustNotClaimCurrent && item.actionable !== false ? <p className="mt-2 text-xs text-muted-foreground">Werk eerst de inbox bij voor je deze actie uitvoert.</p> : null}</div>
              {locked ? null : <div className="flex shrink-0 flex-wrap gap-2">{item.id === AUTO_BLOCKER_ID ? <Button onClick={() => void resumeAuto()} disabled={autoResuming}>{autoResuming ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}{autoResuming ? "Hervatten…" : "Opgelost, hervatten"}</Button> : null}{selfRoute ? null : <Button variant={item.id === AUTO_BLOCKER_ID ? "outline" : "default"} onClick={() => navigate(item.route)}>{attentionActionLabels[item.kind] ?? "Openen"} <ArrowRight size={14} /></Button>}</div>}</li>;
          })}</ul> : attentionMustNotClaimCurrent ? <Card className="border-dashed"><CardContent className="p-5 text-sm text-muted-foreground">Actuele aandachtspunten zijn onbekend; een lege inbox is niet bevestigd.</CardContent></Card> : null}
        </section>
      ) : null}

      {!hasCanonicalAttention && !attentionMustNotClaimCurrent && (blockedItems.length || autoHumanBlocker) ? (
        <section className="space-y-3" aria-labelledby="blocked-attention-title">
          <div className="flex items-center gap-1"><h2 id="blocked-attention-title" className="pb-section-title">Wacht op jou</h2></div>
          {autoHumanBlocker ? <Card><CardContent className="pb-scope flex flex-col gap-4 p-4"><div><div className="flex flex-wrap gap-2"><Badge variant="outline">Uitvoering wacht op jou</Badge></div><p className="mt-2 flex items-center gap-1 font-medium">ProjectBrain kan dit niet verantwoord zelf oplossen<InfoHint label="Waarom jij?">De backend heeft duidelijke aanwijzingen gevonden voor inloggegevens, autorisatie, destructief risico of een echte keuze van de eigenaar of over het product. Een gewone fout van de runner, CI, het netwerk of de provider komt hier niet terecht.</InfoHint></p><p className="mt-1 text-sm text-muted-foreground">{autoHumanBlocker.reason}</p></div><div className="flex flex-col gap-2 sm:flex-row"><Button onClick={() => void resumeAuto()} disabled={autoResuming}>{autoResuming ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}{autoResuming ? "Hervatten…" : "Ik heb dit opgelost — hervatten"}</Button><Button variant="outline" onClick={() => navigate(`/projects/${projectId}/auto`)}>Technische details <ArrowRight size={14} /></Button></div></CardContent></Card> : null}
          {blockedItems.map((initiative) => <Card key={initiative.id}><CardContent className="pb-scope flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"><div><Badge variant="destructive">Geblokkeerd</Badge><p className="mt-2 flex items-center gap-1 font-medium">{initiative.title}<InfoHint label="Waarom jij?">{getInitiativeAttentionReason(initiative)}</InfoHint></p><p className="mt-1 text-sm text-muted-foreground">{initiative.intent}</p></div><Button onClick={() => navigate(`/projects/${projectId}/initiatives/${initiative.id}`)}>Bekijken <ArrowRight size={14} /></Button></CardContent></Card>)}
        </section>
      ) : null}

      {!hasCanonicalAttention && !attentionUnavailable && (decisionItems.length || attentionLoading || !totalAttention) ? <section className="space-y-3" aria-labelledby="decisions-title">
        <div className="flex items-center gap-1"><h2 id="decisions-title" className="pb-section-title">Beslissingen</h2></div>
        {decisionItems.map((initiative) => (
          <Card key={initiative.id} className="border-primary/30">
            <CardContent className="pb-scope flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0"><div className="flex flex-wrap gap-2"><Badge>{initiativeStatusLabels[initiative.status] ?? "Beslissing nodig"}</Badge><Badge variant="outline">{valueLabel(initiative.priority)}</Badge>{initiative.sourceType === "chatgpt_feature_delivery" ? <Badge variant="secondary">ProjectBrain-opdracht</Badge> : null}</div><p className="mt-2 flex items-center gap-1 font-medium">{initiative.title}<InfoHint label="Waarom jij?">{getInitiativeAttentionReason(initiative)}</InfoHint></p><p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{initiative.intent}</p></div>
              <Button onClick={() => navigate(`/projects/${projectId}/initiatives/${initiative.id}`)}>Beslissing openen <ArrowRight size={14} /></Button>
            </CardContent>
          </Card>
        ))}
        {!attentionLoading && !decisionItems.length ? <Card className="border-dashed"><CardContent className="pb-scope flex items-start gap-3 p-5"><CheckCircle2 size={18} className="mt-0.5 text-info" /><div><p className="flex items-center gap-1 font-medium">Geen product- of risicobeslissingen<InfoHint label="Uitleg">Normale plannen en veilige repositorywijzigingen hoeven niet handmatig te worden goedgekeurd.</InfoHint></p></div></CardContent></Card> : null}
      </section> : null}

      {!hasCanonicalAttention && !attentionMustNotClaimCurrent && reviewItems.length ? (
        <section className="space-y-3" aria-labelledby="knowledge-reviews-title">
          <div className="flex items-center gap-1"><h2 id="knowledge-reviews-title" className="pb-section-title">Kennis die bevestiging vraagt</h2><InfoHint label="Uitleg bij deze sectie">Voorstellen die de blijvende projectkennis veranderen. Dit staat los van normale code-uitvoering.</InfoHint></div>
          <Card><CardContent className="divide-y divide-border/70 px-4 py-1">{reviewItems.slice(0, 5).map((item) => <div key={item.id} className="pb-row pb-scope flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="flex items-center gap-1 font-medium">{item.title}<InfoHint label="Wat en waarom jij?">{item.description} Waarom jij? {getReviewAttentionReason(item)}</InfoHint></p></div><div className="flex shrink-0 items-center gap-2"><Badge variant="outline" className="pb-quiet">{valueLabel(item.priority)}</Badge><Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/review-queue?reviewItemId=${encodeURIComponent(item.id)}`)}>Beoordelen <ArrowRight size={14} /></Button></div></div>)}{reviewItems.length > 5 ? <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/review-queue`)}>Alle {reviewItems.length} kennisbeoordelingen openen <ArrowRight size={14} /></Button> : null}</CardContent></Card>
        </section>
      ) : null}

      <details className="rounded-xl border bg-card">
        <summary className="cursor-pointer list-none p-4 text-sm font-medium">Technische planning en werk in uitvoering</summary>
        <div className="space-y-3 border-t p-4">
          <p className="text-sm text-muted-foreground">Dit is diagnostische informatie. ProjectBrain beheert normale planning, Auto-retries en uitvoering zelf.</p>
          {activeItems.map((initiative) => attentionMustNotClaimCurrent ? <div key={initiative.id} className="pb-tile p-3"><p className="font-semibold">{initiative.title}</p><p className="mt-1 text-xs text-muted-foreground">Opgeslagen planning · actuele inbox niet bevestigd</p></div> : <button key={initiative.id} type="button" onClick={() => navigate(`/projects/${projectId}/initiatives/${initiative.id}`)} className="flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left"><span className="min-w-0"><span className="block truncate font-semibold">{initiative.title}</span><span className="mt-1 block text-xs text-muted-foreground">{initiativeStatusLabels[initiative.status] ?? initiative.status}</span></span><ArrowRight size={14} /></button>)}
          {!activeItems.length ? <p className="text-sm text-muted-foreground">Geen technische werkitems in uitvoering.</p> : null}
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><Database size={14} />{isRealMode ? "Live ProjectBrain-data" : "Lokale voorbeelddata"}</div>
        </div>
      </details>
    </div>
  );
};

export default Initiatives;
