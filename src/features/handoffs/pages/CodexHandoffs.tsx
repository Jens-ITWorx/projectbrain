"use client";

import { labRoutesAvailable } from "@/shared/lib/labRoutes";
import { valueLabel } from "@/shared/lib/valueLabels";
import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Archive, ClipboardCopy, Download, FileArchive, FileCode2, GitBranch, MessageCircleWarning, MessageSquareText, PackageCheck, ShieldCheck, Sparkles, Table2, TerminalSquare, Workflow } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Textarea } from "@/components/ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { PageHeader } from "@/components/ui/PageHeader";
import { BuildLoopActionRail } from "@/shared/components/BuildLoopActionRail";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { ActionGroup } from "@/shared/components/ActionGroup";
import { useProject } from "@/shared/contexts/ProjectContext";
import type { CodexHandoff, HandoffReviewDecision } from "@/shared/lib/model";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient, type RealHandoffBundle } from "@/shared/api/realClient";
import { useProjectCodexTasksData, useProjectHandoffBundlesData } from "@/shared/hooks/useProjectData";
import { formatCodexHandoffMarkdown } from "@/shared/lib/codexHandoff";
import { formatHandoffReviewMarkdown } from "@/shared/lib/handoffReview";
import { getSkillNames } from "@/shared/lib/codexSkills";
import { getBuildLoopModuleExplanation } from "@/shared/lib/buildLoopWalkthrough";
import { formatCodexSessionPackMarkdown } from "@/shared/lib/codexSessionPack";
import { downloadCodexSessionPackBundle, downloadCodexSessionPackZip } from "@/shared/lib/codexSessionPackExport";
import { showSuccess } from "@/utils/toast";

const downloadText = (filename: string, content: string) => {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

const scoreClass = (score: number) =>
  score >= 90 ? "border-info/30 bg-info/10" :
  score >= 75 ? "border-info/30 bg-info/10" :
  score >= 55 ? "border-warning/30 bg-warning/10" :
  "border-destructive/30 bg-destructive/10";

const handoffStage = (handoff: CodexHandoff, hasReview: boolean, hasFeedback: boolean) => {
  if (hasFeedback) return "feedback vastgelegd";
  if (hasReview) return "klaar om uit te voeren";
  if (handoff.qualityScore.score >= 75) return "impact beoordelen";
  return "prompt verbeteren";
};

const liveBundleTargetLabel: Record<RealHandoffBundle["target"], string> = {
  "context-pack": "Contextpakket",
  "codex-task": "Codex-taak",
  "current-state": "Huidige toestand",
};

const CodexHandoffs = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { findProjectById, generateCodexHandoff, archiveCodexHandoff, generateCodexSessionPack, createBrowserBridgeSession, generateHandoffReview, updateHandoffReviewDecision, archiveHandoffReview } = useProject();
  const project = projectId ? findProjectById(projectId) : undefined;
  const isRealMode = projectBrainClientMode === "real";
  const liveBundles = useProjectHandoffBundlesData(projectId);
  const liveCodexTasks = useProjectCodexTasksData(projectId);
  const handoffs = useMemo(() => (project?.codexHandoffs ?? []).filter((handoff) => !handoff.archived), [project]);
  const [selectedId, setSelectedId] = useState(handoffs[0]?.id ?? "");
  const [reviewerNotes, setReviewerNotes] = useState("");
  const selected = handoffs.find((handoff) => handoff.id === selectedId) ?? handoffs[0];

  if (!project || !projectId) return <ProjectRouteFallback projectId={projectId} />;

  const repoGaps = (project.repositoryIntakes ?? [])
    .filter((intake) => intake.status !== "archived")
    .flatMap((intake) => intake.gaps.map((gap) => ({ ...gap, intakeTitle: intake.title })));
  const deliveryPackages = (project.repoDeliveryPackages ?? []).filter((item) => item.status !== "archived");
  const workPlans = (project.repoWorkPlans ?? []).filter((item) => item.status !== "archived");
  const snapshots = (project.repoStateSnapshots ?? []).filter((item) => item.status !== "archived");
  const selectedReview = selected ? (project.handoffReviews ?? []).find((review) => review.handoffId === selected.id && !review.archived) : undefined;
  const feedbackItems = (project.codexExecutionFeedback ?? []).filter((feedback) => !feedback.archived);
  const selectedFeedback = selected ? feedbackItems.find((feedback) => feedback.linkedHandoffId === selected.id) : undefined;
  const sessionPacks = (project.codexSessionPacks ?? []).filter((pack) => !pack.archived);
  const selectedSessionPack = selected ? sessionPacks.find((pack) => pack.linkedHandoffId === selected.id) : undefined;
  const moduleExplanation = getBuildLoopModuleExplanation("codex-handoffs");
  const selectedReviewApproved = selectedReview?.decision === "approved";
  const selectedQualityFactors = selected ? [
    {
      label: "Bronbereik",
      state: selected.sourceType && selected.source.id ? "ready" : "missing",
      detail: selected.sourceType && selected.source.id ? `${selected.sourceType} bron is gekoppeld.` : "Koppel een leveringspakket, werkplan, repositorymomentopname of repositoryhiaat.",
    },
    {
      label: "Toegestane bestanden",
      state: selected.allowedFiles.length ? "ready" : "missing",
      detail: selected.allowedFiles.length ? `${selected.allowedFiles.length} toegestane bestand(en) begrenzen Codex.` : "Voeg toegestane bestanden toe zodat Codex een duidelijke bewerkingsgrens heeft.",
    },
    {
      label: "Controlematrix",
      state: selected.validationMatrix.length ? "ready" : "missing",
      detail: selected.validationMatrix.length ? `${selected.validationMatrix.length} commando('s) moeten worden teruggerapporteerd.` : "Voeg exacte controlecommando's toe vóór de uitvoering.",
    },
    {
      label: "Rollbackplan",
      state: selected.rollbackPlan.length ? "ready" : "missing",
      detail: selected.rollbackPlan.length ? `${selected.rollbackPlan.length} rollbackstap(pen) zijn opgenomen.` : "Voeg rollbacknotities toe voor riskante wijzigingen.",
    },
    {
      label: "Impactbeoordeling",
      state: selectedReviewApproved ? "ready" : selectedReview ? "beoordeling nodig" : "missing",
      detail: selectedReviewApproved ? "Impactbeoordeling is goedgekeurd." : selectedReview ? `Beslissing over de impactbeoordeling is ${selectedReview.decision}.` : "Maak een impactbeoordeling en keur die goed vóór het uitvoeren.",
    },
    {
      label: "Feedbackpad",
      state: selectedSessionPack ? "ready" : "missing",
      detail: selectedSessionPack ? "Het sessiepakket bevat een feedbacksjabloon en controleplan." : "Maak een sessiepakket voordat je Codex uitvoert.",
    },
  ] : [];

  const createHandoff = (sourceType: CodexHandoff["sourceType"], sourceId: string) => {
    const handoff = generateCodexHandoff(project.id, { sourceType, sourceId });
    if (handoff) {
      setSelectedId(handoff.id);
      showSuccess("Codex-overdracht gemaakt");
    }
  };

  const copyHandoff = async (handoff: CodexHandoff | undefined = selected) => {
    if (!handoff) return;
    try {
      await navigator.clipboard?.writeText(handoff.promptText);
      showSuccess("Codex-prompt gekopieerd");
    } catch {
      showSuccess("Prompt voorbereid; klembord niet beschikbaar");
    }
  };

  const downloadHandoff = (handoff: CodexHandoff | undefined = selected) => {
    if (!handoff) return;
    downloadText(`${project.id}-${handoff.id}.md`, formatCodexHandoffMarkdown(handoff));
    showSuccess("Codex-overdracht gedownload");
  };

  const createSessionPack = () => {
    if (!selected) return;
    const pack = generateCodexSessionPack(project.id, selected.id);
    if (pack) showSuccess("Sessiepakket gemaakt");
  };

  const copySessionPack = async () => {
    const pack = selectedSessionPack ?? (selected ? generateCodexSessionPack(project.id, selected.id) : undefined);
    if (!pack) return;
    await navigator.clipboard?.writeText(formatCodexSessionPackMarkdown(pack));
    showSuccess("Sessiepakket gekopieerd");
  };

  const downloadSessionPack = () => {
    const pack = selectedSessionPack ?? (selected ? generateCodexSessionPack(project.id, selected.id) : undefined);
    if (!pack) return;
    downloadText(`${project.id}-${pack.id}.md`, formatCodexSessionPackMarkdown(pack));
    showSuccess("Sessiepakket gedownload");
  };

  const downloadSessionBundle = () => {
    const pack = selectedSessionPack ?? (selected ? generateCodexSessionPack(project.id, selected.id) : undefined);
    if (!pack) return;
    downloadCodexSessionPackBundle(pack);
    showSuccess("Bestanden van sessiepakket geëxporteerd");
  };

  const downloadSessionZip = () => {
    const pack = selectedSessionPack ?? (selected ? generateCodexSessionPack(project.id, selected.id) : undefined);
    if (!pack) return;
    downloadCodexSessionPackZip(pack);
    showSuccess("Zip van sessiepakket gedownload");
  };

  const runViaBrowserBridge = () => {
    const pack = selectedSessionPack ?? (selected ? generateCodexSessionPack(project.id, selected.id) : undefined);
    if (!pack) return;
    const session = createBrowserBridgeSession(project.id, pack.id, "chatgpt");
    if (session) {
      showSuccess("Browserkoppeling voorbereid vanuit overdracht");
      navigate(`/projects/${project.id}/browser-bridge`);
    }
  };

  const archiveSelected = () => {
    if (!selected) return;
    archiveCodexHandoff(project.id, selected.id);
    setSelectedId("");
    showSuccess("Codex-overdracht gearchiveerd");
  };

  const refreshImpactReview = () => {
    if (!selected) return;
    const review = generateHandoffReview(project.id, selected.id);
    if (review) {
      setReviewerNotes(review.reviewerNotes);
      showSuccess("Impactbeoordeling gemaakt");
    }
  };

  const copyImpactReview = async () => {
    if (!selectedReview) return;
    await navigator.clipboard?.writeText(formatHandoffReviewMarkdown(selectedReview));
    showSuccess("Impactbeoordeling gekopieerd");
  };

  const downloadImpactReview = () => {
    if (!selectedReview) return;
    downloadText(`${project.id}-${selectedReview.id}.md`, formatHandoffReviewMarkdown(selectedReview));
    showSuccess("Impactbeoordeling gedownload");
  };

  const decideReview = (decision: HandoffReviewDecision) => {
    if (!selectedReview) return;
    updateHandoffReviewDecision(project.id, selectedReview.id, decision, reviewerNotes);
    showSuccess(`Impactbeoordeling gemarkeerd als ${decision}`);
  };

  const averageScore = handoffs.length ? Math.round(handoffs.reduce((sum, item) => sum + item.qualityScore.score, 0) / handoffs.length) : 0;

  const createLiveBackendHandoff = async () => {
    if (!projectId) return;
    const response = await realClient.runtimeV7.createHandoffBundle(projectId, {
      target: "codex-task",
      title: `Codex-overdracht voor ${project.name}`,
      includeAcceptedTruth: true,
      includeProjectUpdates: true,
      includeOperatingLog: true,
      autoSelectContext: true,
      selectionIntent: "Bereid de volgende Codex-overdracht voor de uitvoering voor op basis van vastgestelde projectkennis, projectupdates en het Logboek.",
    });
    await liveBundles.reload();
    showSuccess(`Live overdracht in de backend gemaakt: ${response.data.title}`);
  };

  const createLiveCodexTask = async (bundle: RealHandoffBundle) => {
    if (!projectId) return;
    const response = await realClient.runtimeV7.createCodexTaskFromHandoff(projectId, bundle.id, {
      goal: `Implement ${bundle.title}`,
      validationCommands: ["pnpm exec tsc --noEmit", "pnpm run lint", "pnpm run build", "pnpm run audit:all"],
      autoSelectContext: true,
      selectionIntent: bundle.title,
    });
    await liveBundles.reload();
    await liveCodexTasks.reload();
    showSuccess(`Live Codex-taak gemaakt: ${response.data.goal}`);
  };

  const copyLiveHandoff = async (bundle: RealHandoffBundle) => {
    await navigator.clipboard?.writeText(bundle.markdown);
    showSuccess("Live overdracht uit de backend gekopieerd");
  };

  const downloadLiveHandoff = (bundle: RealHandoffBundle) => {
    downloadText(`${project.id}-${bundle.id}.md`, bundle.markdown);
    showSuccess("Live overdracht uit de backend gedownload");
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Overdrachten"
        subtitle="Gecontroleerde buildinstructies met toegestane bestanden, verboden wijzigingen, controlematrix, rollback, profielinstructies en verplicht rapportformaat."
        actions={
          <div className="flex flex-wrap gap-2 sm:justify-end">
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/execution-feedback`)}>
              <MessageCircleWarning size={14} className="mr-2" />Uitvoeringsresultaat
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
              <Workflow size={14} className="mr-2" />Bekijken in Uitvoeringscyclus
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/repo-builder`)}>
              <PackageCheck size={14} className="mr-2" />Repositorybouwer openen
            </Button>
            {selected ? (
              <Button size="sm" variant="outline" onClick={() => copyHandoff()}>
                <ClipboardCopy size={14} className="mr-2" />Volgende Codex-prompt kopiëren
              </Button>
            ) : (
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/repo-builder`)}>
                <TerminalSquare size={14} className="mr-2" />Bron van overdracht voorbereiden
              </Button>
            )}
          </div>
        }
      />

      <BuildLoopActionRail
        projectId={project.id}
        activeStep="handoff"
        handoffCount={(isRealMode ? liveBundles.data?.length ?? 0 : handoffs.length)}
        sessionPackCount={sessionPacks.length}
        feedbackCount={feedbackItems.length}
        reviewCount={(project.handoffReviews ?? []).filter((review) => !review.archived).length}
        title="Het volgende leverbare Codex-deel voorbereiden"
        description="Maak de overdracht, beoordeel de verwachte impact, verpak die voor Codex en breng het resultaat daarna terug via Uitvoeringsresultaat en Beoordelingen."
      />

      <section className="grid gap-3 md:grid-cols-5">
        <Card className=""><CardHeader className="pb-2"><CardDescription>Actieve overdrachten</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{handoffs.length}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Gemiddelde kwaliteit</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{averageScore}%</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Waarschuwingen</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{handoffs.reduce((sum, item) => sum + item.warnings.length, 0)}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Impactbeoordelingen</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{(project.handoffReviews ?? []).filter((review) => !review.archived).length}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Feedbackitems</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{feedbackItems.length}</CardContent></Card>
      </section>

      <Card className="">
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle>Pad voor live overdrachten uit de backend</CardTitle>
              <CardDescription>
                Echte modus voor releasebewijs: maak opgeslagen overdrachtspakketten en Codex-taken in de backend vanuit vastgestelde projectkennis, projectupdates en het Logboek.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant={isRealMode ? "default" : "outline"}>{isRealMode ? "Live gegevens" : "Lokale planning"}</Badge>
              {isRealMode ? <Button size="sm" variant="outline" onClick={() => liveBundles.reload()}>Live pakketten opnieuw laden</Button> : null}
              {isRealMode ? <Button size="sm" onClick={createLiveBackendHandoff}>Live overdracht maken</Button> : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {!isRealMode ? (
            <div className="rounded-lg border border-dashed bg-muted/20 p-4 text-muted-foreground">
              De lokale planningsmodus houdt uitgebreide overdrachten van de Repositorybouwer in de browser en projecttoestand. Schakel over naar VITE_PROJECTBRAIN_CLIENT_MODE=real om opgeslagen overdrachtspakketten uit de backend te gebruiken.
            </div>
          ) : liveBundles.isLoading ? (
            <div className="pb-tile p-4 text-muted-foreground">Live overdrachten uit de backend laden...</div>
          ) : liveBundles.error ? (
            <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-destructive">{liveBundles.error.message}</div>
          ) : (liveBundles.data ?? []).length ? (
            <div className="grid gap-3 lg:grid-cols-2">
              {(liveBundles.data ?? []).slice(0, 6).map((bundle) => (
                <div key={bundle.id} className="pb-tile p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{bundle.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{liveBundleTargetLabel[bundle.target]} | {valueLabel(bundle.status)} | {valueLabel(bundle.approvalState)}</p>
                    </div>
                    <Badge>{bundle.qualityScore}%</Badge>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-muted-foreground">
                    <span>{bundle.sourceTruthItemIds.length} vastgestelde kennis</span>
                    <span>{bundle.sourceProjectUpdateIds.length} updates</span>
                    <span>{bundle.sourceOperatingLogEntryIds.length} logboekitems</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => copyLiveHandoff(bundle)}><ClipboardCopy size={14} className="mr-2" />Kopiëren</Button>
                    <Button size="sm" variant="outline" onClick={() => downloadLiveHandoff(bundle)}><Download size={14} className="mr-2" />Downloaden</Button>
                    <Button size="sm" variant="outline" onClick={() => createLiveCodexTask(bundle)}><TerminalSquare size={14} className="mr-2" />Codex-taak maken</Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed p-4 text-muted-foreground">
              Nog geen live overdrachtspakketten in de backend. Maak er een nadat je beoordelingsitems hebt geaccepteerd of projectupdates hebt gemaakt.
            </div>
          )}
          {isRealMode ? (
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline">{liveBundles.data?.length ?? 0} live pakket(ten)</Badge>
              <Badge variant="outline">{liveCodexTasks.data?.length ?? 0} live Codex-taken</Badge>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="">
        <CardHeader>
          <CardTitle>{moduleExplanation.title}</CardTitle>
          <CardDescription>
            Gebruik dit wanneer {moduleExplanation.useWhen} Resultaat: {moduleExplanation.outputs} Volgende stap: {moduleExplanation.nextStep}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-4">
          {[
            ["Overdracht maken", handoffs.length ? "ready" : "next"],
            ["Impact beoordelen", (project.handoffReviews ?? []).some((review) => !review.archived) ? "ready" : "next"],
            [sessionPacks.length ? "Sessiepakket klaar" : "Sessiepakket voorbereiden", sessionPacks.length ? "ready" : "next"],
            ["In Codex uitvoeren", (project.handoffReviews ?? []).some((review) => !review.archived && review.decision === "approved") && sessionPacks.length ? "ready" : "blocked"],
            ["Feedback toevoegen", feedbackItems.length ? "ready" : "next"],
          ].map(([label, state]) => (
            <div key={label} className="pb-tile p-3 text-sm">
              <Badge variant={state === "ready" ? "secondary" : state === "blocked" ? "outline" : "default"}>{state}</Badge>
              <p className="mt-2 font-semibold">{label}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="border-dashed bg-transparent shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2"><ShieldCheck size={18} /> Kwaliteitspoort van de overdracht</CardTitle>
          <CardDescription>
            Een overdracht is pas klaar voor Codex wanneer bronbereik, impactbeoordeling, controlecommando's, rollback en feedbackopvang zichtbaar zijn.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-5">
          {[
            ["1. Bron", deliveryPackages.length || repoGaps.length || workPlans.length || snapshots.length ? "ready" : "needed"],
            ["2. Prompt", selected ? "ready" : "needed"],
            ["3. Impactbeoordeling", selectedReview ? selectedReview.decision : "next"],
            ["4. Sessiepakket", selectedSessionPack ? "ready" : "next"],
            ["5. Feedback", selectedFeedback ? "captured" : "na de uitvoering"],
          ].map(([label, state]) => (
            <div key={label} className="pb-tile p-3 text-sm">
              <Badge variant={state === "ready" || state === "captured" || state === "approved" ? "secondary" : "outline"}>{state}</Badge>
              <p className="mt-2 font-semibold">{label}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2"><ShieldCheck size={18} /> Preflight van productieoverdracht</CardTitle>
          <CardDescription>
            Bevestig voordat je Codex uitvoert dat de gekozen overdracht een afgebakende taak heeft, een goedgekeurde of bewust beoordeelde impact, uitvoerbare controle, rollbacknotities, een sessiepakket en een feedbackroute.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-3 xl:grid-cols-6">
          {[
            ["Prompt", selected ? "ready" : "missing", selected?.title ?? "Kies of genereer een overdracht."],
            ["Toegestane bestanden", selected?.allowedFiles.length ? "bounded" : "missing", selected ? `${selected.allowedFiles.length} ${selected.allowedFiles.length === 1 ? "file" : "files"}` : "Geen overdracht gekozen."],
            ["Impactbeoordeling", selectedReviewApproved ? "approved" : selectedReview ? "reviewed" : "missing", selectedReview ? selectedReview.decision : "Maak een beoordeling vóór de uitvoering."],
            ["Validation", selected?.validationMatrix.length ? "ready" : "missing", selected ? `${selected.validationMatrix.length} ${selected.validationMatrix.length === 1 ? "commando" : "commando's"}` : "Geen overdracht gekozen."],
            ["Session pack", selectedSessionPack ? "ready" : "needed", selectedSessionPack ? selectedSessionPack.title : "Maak een pakket vóór het uitvoeren."],
            ["Feedbackroute", selectedFeedback ? "captured" : "ready", selectedFeedback ? selectedFeedback.evidenceStatus : "Gebruik Uitvoeringsresultaat na de uitvoering."],
          ].map(([label, state, detail]) => (
            <div key={label} className="pb-tile p-3 text-sm">
              <Badge variant={state === "ready" || state === "bounded" || state === "approved" || state === "captured" ? "secondary" : "outline"}>{state}</Badge>
              <p className="mt-2 font-semibold">{label}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="bg-warning/10">
        <CardHeader>
          <CardTitle>Betrouwbaarheidschecklist voor overdracht</CardTitle>
          <CardDescription>
            Factoren voor de kwaliteitsscore zijn bronbereik, toegestane bestanden, controlematrix, rollbackplan, goedgekeurde impactbeoordeling en feedbackpad. De impactbeoordeling van de overdracht is een gesimuleerde impacttabel en geen echte git-diff. Hoofdpad: prompt kopiëren, impact beoordelen, het pakket maken en daarna feedback vastleggen. Het downloaden van de zip met instructies en scripts en andere exports blijft secundair; risicovolle acties blijven gescheiden.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-3">
          {[
            ["Eerst het bereik", "Kies een leveringspakket, werkplan, repositorymomentopname of repositoryhiaat voordat je de prompt maakt."],
            ["Beoordelen vóór het uitvoeren", "Maak een impactbeoordeling en keur die goed voordat je de prompt in Codex gebruikt."],
            ["Waarschuwing voor concept-sessiepakket", "Vroege pakketten kunnen waarborgen laten zien, maar voer Codex niet uit vanuit een niet-goedgekeurd pakket."],
          ].map(([label, detail]) => (
            <div key={label} className="pb-tile p-3 text-sm">
              <p className="font-semibold">{label}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Sparkles size={18} /> Overdracht genereren</CardTitle>
          <CardDescription>Maak een gecontroleerde Codex-buildinstructie vanuit een leveringspakket, werkplan, momentopname van de repositorytoestand of repositoryhiaat.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 lg:grid-cols-2">
          {deliveryPackages.slice(0, 4).map((item) => (
            <button key={item.id} type="button" onClick={() => createHandoff("delivery-package", item.id)} className="rounded-lg border bg-background p-3 text-left transition hover:border-primary/50">
              <div className="flex items-start justify-between gap-2"><p className="font-semibold">{item.title}</p><Badge>levering</Badge></div>
              <p className="mt-1 text-xs text-muted-foreground">{item.fileManifest.length} bestanden - {item.validationCommands.length} controlecommando's</p>
            </button>
          ))}
          {workPlans.slice(0, 3).map((item) => (
            <button key={item.id} type="button" onClick={() => createHandoff("work-plan", item.id)} className="rounded-lg border bg-background p-3 text-left transition hover:border-primary/50">
              <div className="flex items-start justify-between gap-2"><p className="font-semibold">{item.title}</p><Badge variant="secondary">werkplan</Badge></div>
              <p className="mt-1 text-xs text-muted-foreground">{item.roadmapItems.length} roadmapitems - volgende {item.recommendedNextPackageId ?? "niet ingesteld"}</p>
            </button>
          ))}
          {snapshots.slice(0, 2).map((item) => (
            <button key={item.id} type="button" onClick={() => createHandoff("repo-state-snapshot", item.id)} className="rounded-lg border bg-background p-3 text-left transition hover:border-primary/50">
              <div className="flex items-start justify-between gap-2"><p className="font-semibold">{item.title}</p><Badge variant="outline">repositorytoestand</Badge></div>
              <p className="mt-1 text-xs text-muted-foreground">{item.plannedFiles.length} bestanden - {item.gaps.length} hiaten</p>
            </button>
          ))}
          {repoGaps.slice(0, 6).map((gap) => (
            <button key={gap.id} type="button" onClick={() => createHandoff("repo-gap", gap.id)} className="rounded-lg border bg-background p-3 text-left transition hover:border-primary/50">
              <div className="flex items-start justify-between gap-2"><p className="font-semibold">{gap.title}</p><Badge variant={gap.severity === "blocking" ? "destructive" : "outline"}>{gap.severity}</Badge></div>
              <p className="mt-1 text-xs text-muted-foreground">{gap.intakeTitle} - grens van geïmporteerd bewijs</p>
            </button>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><TerminalSquare size={18} /> Bestaande overdrachten</CardTitle>
            <CardDescription>Kies de veiligste volgende Codex-prompt.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {handoffs.length ? handoffs.map((handoff) => (
              <button key={handoff.id} type="button" onClick={() => setSelectedId(handoff.id)} className={`w-full rounded-lg border p-3 text-left transition hover:border-primary/50 ${selected?.id === handoff.id ? "border-primary" : "bg-background"}`}>
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold">{handoff.title}</p>
                  <Badge>{handoff.qualityScore.score}%</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{valueLabel(handoff.sourceType)} - {handoff.allowedFiles.length} bestanden - {handoff.warnings.length} {handoff.warnings.length === 1 ? "waarschuwing" : "waarschuwingen"}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {(project.handoffReviews ?? []).some((review) => review.handoffId === handoff.id && !review.archived) ? "impactbeoordeling klaar" : "geen impactbeoordeling"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {feedbackItems.find((feedback) => feedback.linkedHandoffId === handoff.id)?.evidenceStatus ?? "geen feedback"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {sessionPacks.find((pack) => pack.linkedHandoffId === handoff.id) ? "sessiepakket klaar" : "geen sessiepakket"}
                </p>
                <p className="mt-1 text-xs font-medium text-primary">
                  Fase: {handoffStage(
                    handoff,
                    (project.handoffReviews ?? []).some((review) => review.handoffId === handoff.id && !review.archived),
                    feedbackItems.some((feedback) => feedback.linkedHandoffId === handoff.id),
                  )}
                </p>
              </button>
            )) : (
              <div className="space-y-3 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                <p>Nog geen overdracht. Maak een leveringspakket in de Repositorybouwer, maak daarna een Codex-overdracht, beoordeel de impact, voer die uit in Codex en voeg uitvoeringsresultaat toe.</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/repo-builder`)}>
                    Repositorybouwer openen
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
                    Stap van de uitvoeringscyclus bekijken
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {selected ? (
          <section className="space-y-4">
            <Card className={scoreClass(selected.qualityScore.score)}>
              <CardHeader>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <CardTitle>{selected.title}</CardTitle>
                    <CardDescription>{selected.objective}</CardDescription>
                  </div>
                  <Badge className="w-fit">{selected.qualityScore.score}% - {selected.qualityScore.grade}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline">{selected.sourceType}</Badge>
                  {getSkillNames(selected.linkedSkillIds).slice(0, 8).map((name) => <Badge key={name} variant="secondary">{name}</Badge>)}
                </div>
                {selected.warnings.length ? (
                  <div className="rounded-lg border border-warning/30 bg-background p-3 text-warning">
                    <p className="font-semibold">Waarschuwingen</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5">{selected.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
                  </div>
                ) : null}
                <Card className="bg-background/80">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Factoren van de kwaliteitsscore</CardTitle>
                    <CardDescription>
                      Dit legt uit waarom de overdracht scoort {selected.qualityScore.score}% en wat je moet herstellen voordat je de overdracht als Codex-invoer gebruikt.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                    {selectedQualityFactors.map((factor) => (
                      <div key={factor.label} className="pb-tile p-3">
                        <Badge variant={factor.state === "ready" ? "secondary" : factor.state === "missing" ? "destructive" : "outline"}>{factor.state}</Badge>
                        <p className="mt-2 text-sm font-semibold">{factor.label}</p>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">{factor.detail}</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
                {!selectedReviewApproved ? (
                  <div className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
                    <p className="font-semibold">Waarschuwing voor concept-sessiepakket</p>
                    <p className="mt-1">
                      Je kunt vroeg een sessiepakket maken om waarborgen te bekijken, maar beschouw het als concept totdat de impactbeoordeling is goedgekeurd. Voer Codex niet uit vanuit een niet-goedgekeurd pakket.
                    </p>
                  </div>
                ) : null}
                <ActionGroup
                  primary={
                    <>
                      <Button size="sm" onClick={() => copyHandoff(selected)} aria-label={`Codex-prompt kopiëren voor ${selected.title}`}>
                        <ClipboardCopy size={14} className="mr-2" />Prompt kopiëren
                      </Button>
                      <Button size="sm" variant="outline" onClick={refreshImpactReview} aria-label={`${selectedReview ? "Refresh" : "Generate"} impactbeoordeling voor ${selected.title}`}>
                        <Table2 size={14} className="mr-2" />{selectedReview ? "Impactbeoordeling vernieuwen" : "Impactbeoordeling maken"}
                      </Button>
                      <Button size="sm" variant="outline" onClick={createSessionPack} aria-label={`${selectedSessionPack ? "Refresh" : "Create"} sessiepakket voor ${selected.title}`}>
                        <PackageCheck size={14} className="mr-2" />{selectedSessionPack ? "Sessiepakket vernieuwen" : "Sessiepakket maken"}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/execution-feedback`)} aria-label={`${selectedFeedback ? "Open" : "Add"} uitvoeringsresultaat voor ${selected.title}`}>
                        <MessageCircleWarning size={14} className="mr-2" />{selectedFeedback ? "Feedback openen" : "Uitvoeringsresultaat toevoegen"}
                      </Button>
                      {labRoutesAvailable ? <Button size="sm" variant="outline" onClick={runViaBrowserBridge} aria-label={`Voer ${selected.title} uit via de browserkoppeling`}>
                        <MessageSquareText size={14} className="mr-2" />Uitvoeren via Browserkoppeling
                      </Button> : null}
                    </>
                  }
                  secondary={
                    <>
                      <Button size="sm" variant="outline" onClick={() => downloadHandoff(selected)} aria-label={`Download ${selected.title} markdown`}>
                        <Download size={14} className="mr-2" />Markdown downloaden
                      </Button>
                      <Button size="sm" variant="outline" disabled={!selectedSessionPack} onClick={() => navigate(`/projects/${project.id}/session-packs`)} aria-label={`Sessiepakket openen voor ${selected.title}`}>
                        <PackageCheck size={14} className="mr-2" />Sessiepakket openen
                      </Button>
                      <Button size="sm" variant="outline" onClick={copySessionPack} aria-label={`Sessiepakket kopiëren voor ${selected.title}`}>
                        <ClipboardCopy size={14} className="mr-2" />Sessiepakket kopiëren
                      </Button>
                      <Button size="sm" variant="outline" onClick={downloadSessionPack} aria-label={`Markdown van sessiepakket downloaden voor ${selected.title}`}>
                        <Download size={14} className="mr-2" />Sessiepakket downloaden
                      </Button>
                      <Button size="sm" variant="outline" onClick={downloadSessionZip} aria-label={`Zip met instructies en scripts downloaden voor ${selected.title}`}>
                        <FileArchive size={14} className="mr-2" />Zip met instructies en scripts downloaden
                      </Button>
                      <Button size="sm" variant="outline" onClick={downloadSessionBundle} aria-label={`Bestanden van sessiepakket exporteren voor ${selected.title}`}>
                        <FileArchive size={14} className="mr-2" />Bestanden van sessiepakket exporteren
                      </Button>
                    </>
                  }
                  danger={
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button size="sm" variant="outline" aria-label={`Archive ${selected.title}`}>
                          <Archive size={14} className="mr-2" />Archiveren
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Deze Codex-overdracht archiveren?</AlertDialogTitle>
                          <AlertDialogDescription>
                            De overdracht verdwijnt uit de actieve lijst. Gekoppelde sessiepakketten, feedback en geschiedenis blijven beschikbaar waar ze al bestaan.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Overdracht behouden</AlertDialogCancel>
                          <AlertDialogAction onClick={archiveSelected}>Overdracht archiveren</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  }
                  note="Hoofdpad: prompt kopiëren, impact beoordelen, het pakket maken en daarna feedback vastleggen. Exports zijn secundair bewijs en overdrachtsartefacten."
                />
                <div className="pb-tile p-3 text-sm text-muted-foreground">
                  Een sessiepakket is gecontroleerde invoer voor een Codex-buildsessie, geen back-up van een repository. Gebruik Zip downloaden voor het gecontroleerde overdrachtspakket of Bestanden van sessiepakket exporteren om de markdown-overdracht, het JSON-pakket, de manifesten, het controleplan, het rollbackplan, de README en het feedbacksjabloon apart te downloaden.
                </div>
                {selectedFeedback ? (
                  <div className="pb-tile p-3">
                    <p className="font-semibold">Feedbackstatus: {selectedFeedback.evidenceStatus}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{selectedFeedback.outcome} - {selectedFeedback.changedFiles.length} opgegeven gewijzigde bestanden - {selectedFeedback.validationResults.length} controleresultaat/-resultaten</p>
                    {selectedFeedback.warnings.length ? <p className="mt-2 text-xs text-warning">{selectedFeedback.warnings.slice(0, 2).join(" ")}</p> : null}
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <Card className="">
              <CardHeader>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2"><Table2 size={18} /> Impactbeoordeling van overdracht</CardTitle>
                    <CardDescription>
                      Dit is een door ProjectBrain afgeleide impactsimulatie, geen echte git-diff.
                    </CardDescription>
                  </div>
                  <Badge className="w-fit">{selectedReview ? selectedReview.decision : "beoordeling nodig"}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                {!selectedReview ? (
                  <div className="rounded-lg border border-dashed p-4 text-muted-foreground">
                    Maak een impactbeoordeling vóór de uitvoering om gesimuleerde bestanden, risico, controledekking en rollbackdekking te bekijken.
                  </div>
                ) : (
                  <>
                    <div className="grid gap-3 md:grid-cols-4">
                      <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Hoogste risico</p><p className="text-xl font-semibold">{selectedReview.riskSummary.highestRisk}</p></div>
                      <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Controle</p><p className="text-xl font-semibold">{selectedReview.validationCoverage.coverageScore}%</p></div>
                      <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Rollback</p><p className="text-xl font-semibold">{selectedReview.rollbackCoverage.coverageScore}%</p></div>
                      <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Aanbevolen</p><p className="text-xl font-semibold">{selectedReview.recommendedReviewDecision}</p></div>
                    </div>
                    {selectedReview.missingSafeguards.length ? (
                      <div className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-warning">
                        <p className="font-semibold">Ontbrekende waarborgen</p>
                        <ul className="mt-2 list-disc space-y-1 pl-5">{selectedReview.missingSafeguards.map((item) => <li key={item}>{item}</li>)}</ul>
                      </div>
                    ) : null}
                    <div className="pb-tile p-3 text-foreground">
                      <p className="font-semibold">Gesimuleerde impacttabel, geen echte git-diff</p>
                      <p className="mt-1">
                        Deze bestandsimpact is afgeleid van de overdrachtsbron en de toestand van ProjectBrain. Controleer ze tegen de echte Codex-uitvoer voordat je uitvoeringsbewijs accepteert.
                      </p>
                    </div>
                    <div className="grid gap-3 md:hidden" aria-label="Kaarten voor impactbeoordeling op mobiel">
                      {selectedReview.simulatedFileImpacts.map((impact) => (
                        <div key={impact.path} className="pb-tile p-3 text-xs">
                          <div className="flex items-start justify-between gap-3">
                            <p className="min-w-0 break-all font-mono font-semibold text-foreground">{impact.path}</p>
                            <Badge variant={impact.riskLevel === "high" ? "destructive" : impact.riskLevel === "medium" ? "default" : "secondary"}>{impact.riskLevel}</Badge>
                          </div>
                          <div className="mt-3 grid grid-cols-2 gap-2 text-muted-foreground">
                            <div>
                              <p className="text-[11px]">Actie</p>
                              <p className="text-foreground">{impact.action}</p>
                            </div>
                            <div>
                              <p className="text-[11px]">Zekerheid</p>
                              <p className="text-foreground">{impact.confidence}%</p>
                            </div>
                          </div>
                          <p className="mt-3 text-muted-foreground">{impact.expectedChangeSummary}</p>
                        </div>
                      ))}
                    </div>
                    <div className="hidden overflow-auto rounded-lg border md:block" aria-label="Tabel voor impactbeoordeling op desktop">
                      <table className="w-full min-w-[720px] text-left text-xs">
                        <thead className="bg-muted/60">
                          <tr>
                            <th className="p-2">Bestand</th>
                            <th className="p-2">Actie</th>
                            <th className="p-2">Risico</th>
                            <th className="p-2">Zekerheid</th>
                            <th className="p-2">Verwachte wijziging</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedReview.simulatedFileImpacts.map((impact) => (
                            <tr key={impact.path} className="border-t">
                              <td className="p-2 font-mono">{impact.path}</td>
                              <td className="p-2">{impact.action}</td>
                              <td className="p-2"><Badge variant={impact.riskLevel === "high" ? "destructive" : impact.riskLevel === "medium" ? "default" : "secondary"}>{impact.riskLevel}</Badge></td>
                              <td className="p-2">{impact.confidence}%</td>
                              <td className="p-2">{impact.expectedChangeSummary}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <Textarea value={reviewerNotes || selectedReview.reviewerNotes} onChange={(event) => setReviewerNotes(event.target.value)} placeholder="Notities van de beoordelaar vóór de uitvoering..." className="min-h-24" />
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={copyImpactReview}><ClipboardCopy size={14} className="mr-2" />Beoordeling kopiëren</Button>
                      <Button size="sm" variant="outline" onClick={downloadImpactReview}><Download size={14} className="mr-2" />Beoordeling downloaden</Button>
                      <Button size="sm" variant="outline" onClick={() => decideReview("approved")}>Goedkeuren</Button>
                      <Button size="sm" variant="outline" onClick={() => decideReview("needs-changes")}>Wijzigingen nodig</Button>
                      <Button size="sm" variant="outline" onClick={() => decideReview("rejected")}>Afwijzen</Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button size="sm" variant="outline">
                            <Archive size={14} className="mr-2" />Beoordeling archiveren
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Deze impactbeoordeling archiveren?</AlertDialogTitle>
                            <AlertDialogDescription>
                              De impactbeoordeling verdwijnt uit het actieve beoordelingspad van deze overdracht. Maak een nieuwe beoordeling als de overdracht opnieuw moet worden gecontroleerd.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Beoordeling behouden</AlertDialogCancel>
                            <AlertDialogAction onClick={() => archiveHandoffReview(project.id, selectedReview.id)}>
                              Beoordeling archiveren
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card><CardHeader><CardTitle className="text-sm">Toegestane bestanden</CardTitle></CardHeader><CardContent className="space-y-1 text-xs">{selected.allowedFiles.slice(0, 18).map((file) => <p key={file} className="font-mono">{file}</p>)}</CardContent></Card>
              <Card><CardHeader><CardTitle className="text-sm">Verboden wijzigingen</CardTitle></CardHeader><CardContent className="space-y-1 text-xs">{selected.forbiddenFiles.slice(0, 10).map((file) => <p key={file}>{file}</p>)}</CardContent></Card>
              <Card><CardHeader><CardTitle className="flex items-center gap-2 text-sm"><ShieldCheck size={15} /> Controlematrix</CardTitle></CardHeader><CardContent className="space-y-1 text-xs">{selected.validationMatrix.map((item) => <p key={item.id}><code>{item.command}</code> - {item.source}</p>)}</CardContent></Card>
              <Card><CardHeader><CardTitle className="flex items-center gap-2 text-sm"><GitBranch size={15} /> Rollback</CardTitle></CardHeader><CardContent className="space-y-1 text-xs">{selected.rollbackPlan.map((item) => <p key={item}>- {item}</p>)}</CardContent></Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><FileCode2 size={18} /> Gegenereerde prompt</CardTitle>
                <CardDescription>De prompt is bewust expliciet: bereik, veiligheid, controle, rollback en rapportformaat zijn allemaal opgenomen.</CardDescription>
              </CardHeader>
              <CardContent>
                <Textarea readOnly value={selected.promptText} className="min-h-[520px] font-mono text-xs" />
              </CardContent>
            </Card>
          </section>
        ) : null}
      </div>
    </div>
  );
};

export default CodexHandoffs;
