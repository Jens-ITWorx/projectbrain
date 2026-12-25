"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
import { getUserFacingError } from "@/shared/lib/userFacingError";
import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Copy, FileCode2, GitBranch, GitPullRequest, Loader2, RotateCw, ShieldCheck, XCircle } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Textarea } from "@/components/ui";
import { DeliveryLine } from "@/shared/components/DeliveryLine";
import { singleDeliveryStages } from "@/shared/lib/deliveryStages";
import { PageHeader } from "@/components/ui/PageHeader";
import { getInitiativesForProject } from "@/shared/lib/projectbrainSelectors";
import { useProjectInitiativeData } from "@/shared/hooks/useProjectData";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient } from "@/shared/api/realClient";
import { showError, showSuccess } from "@/utils/toast";
import { getCurrentValidationResults, hasCurrentSourceReviewEvidence, hasExactHeadValidationEvidence, type FeatureDelivery, type FeatureDeliverySpec } from "@/shared/lib/featureDeliveryModel";
import { getDeliveryUserPresentation } from "@/shared/lib/userExperience";
import { getDeliveryHaltReason } from "@/shared/lib/deliveryHaltReason";
import { formatMoment } from "@/shared/lib/formatMoment";

const initiativeLabels: Record<string, string> = { proposed: "Beslissing nodig", planned: "Voorbereid", active: "In de planning", paused: "Gepauzeerd", complete: "Klaar" };

const InitiativeDetail = () => {
  const { projectId, initiativeId } = useParams();
  const navigate = useNavigate();
  const [isApproving, setIsApproving] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const localInitiative = useMemo(() => projectId && initiativeId ? getInitiativesForProject(projectId).find((item) => item.id === initiativeId) : undefined, [initiativeId, projectId]);
  const initiativeData = useProjectInitiativeData(projectId, initiativeId, localInitiative);
  const initiative = projectBrainClientMode === "real" ? initiativeData.data : initiativeData.data ?? localInitiative;
  const deliverySpec = initiative?.sourceType === "chatgpt_feature_delivery" && typeof initiative.metadata === "object" && initiative.metadata ? initiative.metadata as FeatureDeliverySpec : undefined;

  const delivery = useMemo<FeatureDelivery | undefined>(() => {
    if (!initiative || !deliverySpec || !projectId) return undefined;
    return {
      id: initiative.id,
      projectId,
      title: initiative.title,
      intent: initiative.intent,
      priority: initiative.priority,
      approvalState: initiative.approvalState ?? "approved",
      spec: deliverySpec,
      createdAt: initiative.createdAt ?? deliverySpec.updatedAt,
      updatedAt: initiative.updatedAt ?? deliverySpec.updatedAt,
    };
  }, [deliverySpec, initiative, projectId]);
  const presentation = delivery ? getDeliveryUserPresentation(delivery) : undefined;
  const explicitDecisionNeeded = Boolean(delivery && presentation?.userActionRequired);

  const copyChatGptPrompt = async () => {
    if (!initiative || !projectId) return;
    const prompt = deliverySpec
      ? `Gebruik ProjectBrain om opdracht '${initiative.id}' voor project '${projectId}' verder uit te voeren. Laad de actuele delivery en projectcontext. Werk autonoom verder wanneer de delivery geautoriseerd is: gebruik alleen de toegewezen veilige branch, respecteer scope en acceptatiecriteria, valideer de exacte branch-head en lever controleerbaar op. Onderbreek mij alleen voor een echte productkeuze, hoog risico, destructieve/onherroepelijke actie of niet-oplosbare ambiguïteit.`
      : `Gebruik ProjectBrain voor project '${projectId}' en werk deze opdracht verder uit: '${initiative.title}'. Gewenste uitkomst: ${initiative.intent}. Onderzoek zelf de repository en projectcontext, maak een afgebakende delivery en werk autonoom verder wanneer ProjectBrain dit volgens het risicobeleid autoriseert.`;
    try { await navigator.clipboard.writeText(prompt); showSuccess("Vervolgopdracht gekopieerd."); }
    catch { showError("De vervolgopdracht kon niet worden gekopieerd."); }
  };

  const approveDelivery = async () => {
    if (!projectId || !initiativeId) return;
    setIsApproving(true);
    try {
      await realClient.initiatives.approveFeatureDelivery(projectId, initiativeId);
      await initiativeData.reload();
      showSuccess("Beslissing vastgelegd. ProjectBrain kan verder.");
    } catch (cause) { showError(getUserFacingError(cause, "De beslissing kon niet worden opgeslagen.")); }
    finally { setIsApproving(false); }
  };

  const rejectDelivery = async () => {
    if (!projectId || !initiativeId || feedback.trim().length < 3) return;
    setIsRejecting(true);
    try {
      await realClient.initiatives.rejectFeatureDelivery(projectId, initiativeId, feedback.trim());
      await initiativeData.reload();
      setFeedback("");
      showSuccess("Je feedback is opgeslagen. ProjectBrain kan het plan herwerken.");
    } catch (cause) { showError(getUserFacingError(cause, "De feedback kon niet worden opgeslagen.")); }
    finally { setIsRejecting(false); }
  };

  if (initiativeData.isLoading && initiativeData.data === undefined) return <div className="space-y-6"><PageHeader title="Opdracht laden" subtitle="ProjectBrain haalt de actuele toestand op." /><Card className="border-dashed"><CardContent className="flex items-center gap-2 p-5 text-sm text-muted-foreground"><Loader2 size={16} className="animate-spin" />Actuele opdracht laden…</CardContent></Card></div>;
  if (initiativeData.error) return <div className="space-y-6"><PageHeader title="Opdracht niet beschikbaar" subtitle="ProjectBrain toont geen verouderde gegevens van een ander project." /><Card className="border-destructive/40"><CardContent className="space-y-3 p-5"><p className="text-sm text-destructive">{initiativeData.error.message}</p><Button onClick={() => initiativeData.reload()}><RotateCw size={14} className="mr-2" />Opnieuw proberen</Button></CardContent></Card></div>;
  if (!initiative) return <div className="space-y-6"><PageHeader title="Opdracht niet gevonden" subtitle="Deze opdracht bestaat niet meer of is niet beschikbaar." /><Button variant="outline" onClick={() => navigate(`/projects/${projectId}/attention`)}><ArrowLeft size={14} />Terug naar jouw aandacht</Button></div>;

  const currentValidationResults = deliverySpec ? getCurrentValidationResults(deliverySpec) : undefined;
  const passedChecks = currentValidationResults?.filter((item) => item.status === "passed").length;
  const failedChecks = currentValidationResults?.filter((item) => item.status === "failed").length;
  const exactHeadEvidence = deliverySpec ? hasExactHeadValidationEvidence(deliverySpec) : false;
  const currentSourceReviewEvidence = deliverySpec ? hasCurrentSourceReviewEvidence(deliverySpec) : false;
  const complete = deliverySpec ? ["verified", "released"].includes(deliverySpec.status) : initiative.status === "complete";
  const halt = deliverySpec ? getDeliveryHaltReason(deliverySpec, currentValidationResults) : undefined;
  // Without check results on this exact version the counters would read as "0 passed, 0 failed".
  const hasCurrentChecks = Boolean(currentValidationResults?.length);

  return (
    <div className="space-y-6">
      <PageHeader
        title={initiative.title}
        kicker={<>Opdracht, bijgewerkt {formatMoment(delivery?.updatedAt ?? initiative.updatedAt)}</>}
        actions={<div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/overview`)}><ArrowLeft size={14} />Overzicht</Button><Button size="sm" variant="outline" onClick={() => void copyChatGptPrompt()}><Copy size={14} />Vervolgopdracht</Button></div>}
      >{deliverySpec && projectId ? <DeliveryLine projectId={projectId} label={`Voortgang van ${initiative.title}`} stages={singleDeliveryStages(deliverySpec.status, deliverySpec.pullRequest ? "review" : deliverySpec.validationResults.length ? "validation" : "execution")} /> : null}</PageHeader>

      {explicitDecisionNeeded && deliverySpec ? null : <section className="pb-panel !p-0" aria-labelledby="request-state-title">
        <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <p className={`flex flex-wrap items-center gap-2 text-sm font-medium ${presentation?.state === "blocked" ? "text-destructive" : explicitDecisionNeeded ? "text-warning" : complete || presentation?.lifecycle === "running" ? "text-info" : "text-muted-foreground"}`}><span className="pb-live-dot" data-live={presentation?.lifecycle === "running"} aria-hidden="true" />{presentation?.label ?? initiativeLabels[initiative.status] ?? valueLabel(initiative.status)}<span className="font-normal text-muted-foreground">Prioriteit: {valueLabel(initiative.priority)}</span></p>
            <h2 id="request-state-title" className="mt-2 text-xl font-semibold leading-tight tracking-[-0.02em]">{presentation?.headline ?? "Voor deze opdracht is nog geen leveringsplan gemaakt."}</h2>
            {halt ? <><p className="mt-1.5 max-w-3xl text-sm leading-6"><span className="font-medium">Waarom: </span>{halt.reason}</p><p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{halt.next}</p></>
              : presentation ? <p className="mt-1.5 max-w-3xl text-sm leading-6 text-muted-foreground">{presentation.description}</p> : null}
          </div>
          {halt ? <div className="flex shrink-0 flex-wrap gap-2 self-start"><Button onClick={() => void copyChatGptPrompt()}><Copy size={14} />Vervolgopdracht kopiëren</Button>{halt.pullRequestUrl ? <Button asChild variant="outline"><a href={halt.pullRequestUrl} target="_blank" rel="noreferrer"><GitPullRequest size={14} />Pull request openen</a></Button> : null}</div> : null}
          {complete ? <Button className="shrink-0 self-start" onClick={() => navigate(`/projects/${projectId}/results`)}>Resultaat bekijken</Button> : null}
        </div>
      </section>}

      {explicitDecisionNeeded && deliverySpec ? (
        <Card className="pb-you !p-0">
          <CardHeader><CardTitle className="text-xl">Jouw beslissing is nodig</CardTitle><CardDescription>Het beleid laat dit plan niet automatisch door. Bekijk de uitkomst en de risico's; de technische details staan onderaan.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 lg:grid-cols-2"><div className="pb-tile p-4"><p className="text-xs font-semibold text-muted-foreground">Probleem</p><p className="mt-2 text-sm">{deliverySpec.problem}</p></div><div className="pb-tile p-4"><p className="text-xs font-semibold text-muted-foreground">Gewenste uitkomst</p><p className="mt-2 text-sm">{deliverySpec.desiredOutcome}</p></div></div>
            {deliverySpec.risks.length ? <div className="rounded-lg border border-warning/30 bg-background p-4"><p className="font-semibold">Waarom dit aandacht verdient</p><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">{deliverySpec.risks.map((risk) => <li key={risk}>{risk}</li>)}</ul></div> : null}
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end"><div className="flex-1"><label htmlFor="decision-feedback" className="text-sm font-medium">Wat moet anders? <span className="font-normal text-muted-foreground">Alleen nodig als je niet akkoord gaat.</span></label><Textarea id="decision-feedback" value={feedback} onChange={(event) => setFeedback(event.target.value)} className="mt-2 min-h-24" placeholder="Beschrijf de gewenste wijziging in gewone taal…" /></div><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={isRejecting || isApproving || feedback.trim().length < 3} onClick={() => void rejectDelivery()}>{isRejecting ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}Aanpassen</Button><Button className="pb-you-action" disabled={isApproving || isRejecting} onClick={() => void approveDelivery()}>{isApproving ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}Akkoord en verder</Button></div></div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader><CardTitle>Opdracht</CardTitle><CardDescription>De uitkomst waarop ProjectBrain de uitvoering afstemt.</CardDescription></CardHeader>
        <CardContent className="space-y-4"><p className="text-sm leading-6">{initiative.intent}</p>{deliverySpec ? <div className="grid gap-3 md:grid-cols-2"><div className="pb-tile p-4"><p className="text-xs font-semibold text-muted-foreground">Gewenst resultaat</p><p className="mt-2 text-sm">{deliverySpec.desiredOutcome}</p></div><div className="pb-tile p-4"><p className="text-xs font-semibold text-muted-foreground">Acceptatie</p><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">{deliverySpec.acceptanceCriteria.slice(0, 6).map((item) => <li key={item}>{item}</li>)}</ul></div></div> : null}</CardContent>
      </Card>

      {deliverySpec ? (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><CheckCircle2 size={18} />Uitvoering en bewijs</CardTitle><CardDescription>Wat ProjectBrain heeft gewijzigd en hoe het resultaat wordt gecontroleerd.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <div className={`grid gap-3 ${hasCurrentChecks ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}><div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Gewijzigde bestanden</p><p className="pb-num mt-1 text-xl font-semibold">{deliverySpec.changedFiles.length}</p></div>{hasCurrentChecks ? <><div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Controles geslaagd op deze versie</p><p className="pb-num mt-1 text-xl font-semibold">{passedChecks}</p></div><div className={`rounded-lg border p-3 ${failedChecks ? "border-destructive/40" : ""}`}><p className="text-xs text-muted-foreground">Controles mislukt op deze versie</p><p className="pb-num mt-1 text-xl font-semibold">{failedChecks}</p></div></> : <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Losse controles op deze versie</p><p className="mt-1 text-sm">{exactHeadEvidence ? "Niet apart vastgelegd; zie het CI-bewijs hieronder." : "Nog niet vastgelegd."}</p></div>}</div>
            {exactHeadEvidence && deliverySpec.validationEvidence ? <a href={deliverySpec.validationEvidence.url} target="_blank" rel="noreferrer" className="pb-tile flex items-center gap-2 p-4 text-sm text-info"><CheckCircle2 size={17} />CI in Gitea slaagde voor exact deze versie. Bekijk de run.</a> : null}
            {currentSourceReviewEvidence && deliverySpec.sourceReviewEvidence ? <div role="status" className="pb-tile p-4 text-sm text-info"><p className="flex items-center gap-2 font-semibold"><ShieldCheck size={17} />Beschermde bronreview en mergebeleid bevestigd voor deze PR.</p><p className="mt-2 break-words text-xs">PR #{deliverySpec.sourceReviewEvidence.pullRequestNumber} · {deliverySpec.sourceReviewEvidence.defaultBranch} · head {deliverySpec.sourceReviewEvidence.headSha.slice(0, 12)} · merge {deliverySpec.sourceReviewEvidence.mergeCommitSha.slice(0, 12)}</p><p className="mt-1 break-all text-xs text-muted-foreground">Beleid {deliverySpec.sourceReviewEvidence.policySha256} · gecontroleerd {formatMoment(deliverySpec.sourceReviewEvidence.verifiedAt)}. Dit bewijs betreft de beschermde bronbeoordeling en merge, geen Gitea Actions- of testresultaat.</p></div> : null}
            {deliverySpec.pullRequest ? <a href={deliverySpec.pullRequest.url} target="_blank" rel="noreferrer" className="pb-tile flex items-center gap-2 p-4 text-sm"><GitPullRequest size={17} />Codewijziging #{deliverySpec.pullRequest.number}: {deliverySpec.pullRequest.title}</a> : null}
          </CardContent>
        </Card>
      ) : null}

      <details className="rounded-xl border bg-card">
        <summary className="cursor-pointer list-none p-4 text-sm font-medium">Technische details</summary>
        <div className="space-y-4 border-t p-4">
          <div className="flex flex-wrap gap-2"><Badge variant="outline">status: {deliverySpec?.status ?? initiative.status}</Badge><Badge variant="outline">autorisatie: {initiative.approvalState ?? "niet van toepassing"}</Badge><Badge variant="outline">bron: {initiative.sourceType ?? "project"}</Badge></div>
          {deliverySpec ? <><div><p className="flex items-center gap-2 text-sm font-semibold"><GitBranch size={15} />Branch</p><p className="mt-1 break-all font-mono text-xs text-muted-foreground">{deliverySpec.branch ?? "nog niet toegewezen"}</p></div><div><p className="flex items-center gap-2 text-sm font-semibold"><FileCode2 size={15} />Implementatieplan</p><ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-muted-foreground">{deliverySpec.implementationPlan.map((item) => <li key={item}>{item}</li>)}</ol></div><div><p className="text-sm font-semibold">Controle</p><div className="mt-2 space-y-1">{deliverySpec.validationCommands.map((item) => <code key={item} className="block rounded bg-muted px-2 py-1 text-xs">{item}</code>)}</div></div><div><p className="text-sm font-semibold">Controlegeschiedenis</p><div className="mt-2 space-y-2">{deliverySpec.validationResults.length ? deliverySpec.validationResults.map((item, index) => <div key={`${item.command}-${item.headSha ?? "unbound"}-${index}`} className="pb-tile p-2 text-xs"><p className="font-medium">{item.command}: {valueLabel(item.status)}{item.provider ? ` · ${item.provider}` : ""}</p><p className="mt-1 text-muted-foreground">{item.scope === "current" ? "Huidige wijziging" : item.scope === "historical" ? "Historisch resultaat" : "Niet aan een wijziging gekoppeld"}{item.headSha ? ` · ${item.headSha.slice(0, 12)}` : ""}</p>{item.summary ? <p className="mt-1 text-muted-foreground">{item.summary}</p> : null}</div>) : <p className="text-xs text-muted-foreground">Geen validatieresultaten geregistreerd.</p>}</div></div>{deliverySpec.sourceReviewEvidence && !currentSourceReviewEvidence ? <div className="pb-tile p-3 text-xs"><p className="font-semibold">Bronreviewbewijs niet actueel bevestigd</p><p className="mt-1 text-muted-foreground">Het bewijs is niet volledig gekoppeld aan de huidige head en de gemergde pull request; behandel het als historisch of onbekend.</p><p className="mt-1 break-all font-mono text-muted-foreground">Head {deliverySpec.sourceReviewEvidence.headSha} · PR #{deliverySpec.sourceReviewEvidence.pullRequestNumber} · merge {deliverySpec.sourceReviewEvidence.mergeCommitSha}</p></div> : null}</> : null}
        </div>
      </details>
    </div>
  );
};

export default InitiativeDetail;
