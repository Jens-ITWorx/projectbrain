"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
import { useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { labRoutesAvailable } from "@/shared/lib/labRoutes";
import { Archive, ClipboardCopy, Download, FileCode2, GitBranch, MessageSquareText, PackageCheck, RotateCcw, ShieldCheck, Sparkles, Table2, Workflow } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Textarea } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { BuildLoopActionRail } from "@/shared/components/BuildLoopActionRail";
import { ConfirmActionButton } from "@/shared/components/ConfirmActionButton";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { useProject } from "@/shared/contexts/ProjectContext";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient } from "@/shared/api/realClient";
import { useProjectCodexTasksData, useProjectReviewQueueData } from "@/shared/hooks/useProjectData";
import type { CodexExecutionFeedback, CodexExecutionEvidenceStatus } from "@/shared/lib/model";
import {
  compareFeedbackToHandoff,
  formatExecutionFeedbackMarkdown,
  parseCodexExecutionReport,
} from "@/shared/lib/codexExecutionFeedback";
import { formatCodexSessionPackMarkdown } from "@/shared/lib/codexSessionPack";
import { formatFeedbackTemplateMarkdown, formatImportableFeedbackTemplate } from "@/shared/lib/codexSessionPackExport";
import { downloadTextFile } from "@/shared/lib/downloads";
import { getBuildLoopModuleExplanation } from "@/shared/lib/buildLoopWalkthrough";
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

const statusVariant = (status: CodexExecutionEvidenceStatus) =>
  status === "accepted" ? "secondary" : status === "rejected" ? "destructive" : status === "needs-review" ? "default" : "outline";

const outcomeTone = (outcome: CodexExecutionFeedback["outcome"]) =>
  outcome === "success" ? "bg-info/10" :
  outcome === "failed" ? "bg-destructive/10" :
  outcome === "partial" ? "bg-warning/10" :
  "bg-muted/20";

const sampleReport = [
  "Summary: Codex completed the requested handoff and kept the work inside the intended scope.",
  "",
  "Changed files:",
  "- modified src/features/example/pages/Example.tsx - wired the reviewed flow",
  "- created docs/EXAMPLE_VALIDATION.md - recorded validation evidence",
  "",
  "Validation:",
  "- pnpm exec tsc --noEmit passed",
  "- pnpm run lint passed",
  "- pnpm run build passed",
  "",
  "Warnings or residual risks:",
  "- No warnings or residual risks reported.",
  "",
  "What was not changed:",
  "- No backend, Docker, database, Vite middleware, auth, uploads or AI calls.",
].join("\n");

const feedbackEvidenceExamples = [
  {
    label: "Goed releasebewijs",
    tone: "Release-ready",
    detail: "Bevat gewijzigde bestanden, exacte controlecommando's met geslaagde uitvoer, resterende risico's en een expliciet afgebakend niet-gewijzigd bereik.",
  },
  {
    label: "Opvolging door beoordelaar nodig",
    tone: "Beoordeling nodig",
    detail: "Bevat gewijzigde bestanden, maar de controle-uitvoer is onvolledig, waarschuwingen zijn vaag of verwachte bestanden komen niet overeen met de overdracht.",
  },
  {
    label: "Onvoldoende bewijs",
    tone: "Niet afsluiten",
    detail: "Zegt alleen dat de taak klaar is, zonder commando's, uitvoerfragmenten, lijst van gewijzigde bestanden of grens van wat niet is gewijzigd.",
  },
];

const releaseBlockingEvidenceFields = [
  "Gewijzigde bestanden met actie en bereik.",
  "Exacte controlecommando's en geslaagd- of mislukt-resultaat.",
  "Samenvatting van de uitvoer per controlecommando.",
  "Waarschuwingen, resterende risico's of expliciet geen.",
  "Wat bewust niet is gewijzigd.",
];

const ExecutionFeedback = () => {
  const { projectId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isRealMode = projectBrainClientMode === "real";
  const liveCodexTasks = useProjectCodexTasksData(projectId);
  const liveReviewQueue = useProjectReviewQueueData(projectId);
  const {
    findProjectById,
    saveCodexExecutionFeedback,
    updateCodexExecutionFeedbackStatus,
    archiveCodexExecutionFeedback,
    createFollowUpHandoffFromFeedback,
    createExecutionFeedbackFromBridge,
  } = useProject();
  const project = projectId ? findProjectById(projectId) : undefined;
  const handoffs = useMemo(() => (project?.codexHandoffs ?? []).filter((handoff) => !handoff.archived), [project]);
  const sessionPacks = useMemo(() => (project?.codexSessionPacks ?? []).filter((pack) => !pack.archived), [project]);
  const feedbackItems = useMemo(() => (project?.codexExecutionFeedback ?? []).filter((feedback) => !feedback.archived), [project]);
  const initialSessionPackId = searchParams.get("sessionPackId") ?? "";
  const initialBridgeSessionId = searchParams.get("bridgeSessionId") ?? "";
  const initialCodexTaskId = searchParams.get("codexTaskId") ?? "";
  const initialFeedbackId = searchParams.get("feedbackId") ?? "";
  const initialEvidenceStatus = searchParams.get("evidenceStatus") as CodexExecutionEvidenceStatus | null;
  const openedFromReleaseEvidenceLane = Boolean(initialFeedbackId || initialEvidenceStatus || searchParams.get("intent") === "capture");
  const initialSessionPack = sessionPacks.find((pack) => pack.id === initialSessionPackId);
  const initialFeedback =
    feedbackItems.find((feedback) => feedback.id === initialFeedbackId) ??
    feedbackItems.find((feedback) => initialEvidenceStatus && feedback.evidenceStatus === initialEvidenceStatus);
  const [selectedHandoffId, setSelectedHandoffId] = useState(handoffs[0]?.id ?? "");
  const [selectedSessionPackId, setSelectedSessionPackId] = useState(initialSessionPack?.id ?? "");
  const [selectedBridgeSessionId, setSelectedBridgeSessionId] = useState(initialBridgeSessionId);
  const [selectedLiveCodexTaskId, setSelectedLiveCodexTaskId] = useState(initialCodexTaskId);
  const [lastLiveImportMessage, setLastLiveImportMessage] = useState("");
  const [selectedFeedbackId, setSelectedFeedbackId] = useState(initialFeedback?.id ?? feedbackItems[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [rawReport, setRawReport] = useState("");
  const [notes, setNotes] = useState("");
  const [showParsedDetails, setShowParsedDetails] = useState(false);

  if (!project || !projectId) return <ProjectRouteFallback projectId={projectId} />;

  const selectedSessionPack = sessionPacks.find((pack) => pack.id === selectedSessionPackId);
  const bridgeSessions = (project.browserBridgeSessions ?? []).filter((session) => !session.archived);
  const selectedBridgeSession = bridgeSessions.find((session) => session.id === selectedBridgeSessionId) ?? bridgeSessions.find((session) => session.responseText && !session.linkedFeedbackId);
  const selectedHandoff = selectedSessionPack
    ? handoffs.find((handoff) => handoff.id === selectedSessionPack.linkedHandoffId) ?? handoffs.find((handoff) => handoff.id === selectedHandoffId)
    : handoffs.find((handoff) => handoff.id === selectedHandoffId);
  const selectedReview = selectedHandoff ? (project.handoffReviews ?? []).find((review) => review.handoffId === selectedHandoff.id && !review.archived) : undefined;
  const selectedFeedback = feedbackItems.find((feedback) => feedback.id === selectedFeedbackId) ?? feedbackItems[0];
  const liveTaskOptions = liveCodexTasks.data ?? [];
  const selectedLiveTask = liveTaskOptions.find((task) => task.id === selectedLiveCodexTaskId) ?? liveTaskOptions[0];
  const parsedPreview = rawReport.trim() ? parseCodexExecutionReport(rawReport, project, selectedHandoff) : undefined;
  const previewChangedFiles = parsedPreview?.changedFiles ?? [];
  const previewValidationResults = parsedPreview?.validationResults ?? [];
  const previewWarnings = parsedPreview?.warnings ?? [];
  const previewUnresolvedIssues = parsedPreview?.unresolvedIssues ?? [];
  const previewFollowUps = parsedPreview?.followUps ?? [];
  const comparison = selectedFeedback
    ? compareFeedbackToHandoff(project, selectedFeedback, project.codexHandoffs?.find((handoff) => handoff.id === selectedFeedback.linkedHandoffId), project.handoffReviews?.find((review) => review.id === selectedFeedback.linkedHandoffReviewId))
    : undefined;
  const moduleExplanation = getBuildLoopModuleExplanation("execution-feedback");

  const saveFeedback = () => {
    const feedback = saveCodexExecutionFeedback(project.id, {
      title,
      rawReport,
      linkedHandoffId: selectedHandoff?.id,
      linkedHandoffReviewId: selectedSessionPack?.linkedHandoffReviewId ?? selectedReview?.id,
      linkedDeliveryPackageId: selectedSessionPack?.linkedDeliveryPackageId ?? selectedHandoff?.linkedDeliveryPackageId,
      linkedWorkPlanId: selectedSessionPack?.linkedWorkPlanId ?? selectedHandoff?.linkedWorkPlanId,
      linkedRepoStateSnapshotId: selectedSessionPack?.linkedRepoStateSnapshotId ?? selectedHandoff?.linkedRepoStateSnapshotId,
      notes,
    });
    if (feedback) {
      setSelectedFeedbackId(feedback.id);
      setRawReport("");
      setTitle("");
      setShowParsedDetails(false);
      showSuccess("Uitvoeringsresultaat opgeslagen");
    }
  };

  const importLiveCodexOutput = async () => {
    if (!projectId || !selectedLiveTask || !rawReport.trim()) return;
    const summary = title.trim() || parsedPreview?.summary || rawReport.split("\n").find((line) => line.trim())?.trim() || "Import van uitvoeringsresultaat van Codex";
    const response = await realClient.runtimeV7.importCodexOutput(projectId, selectedLiveTask.id, {
      summary,
      outputText: rawReport,
      sourceRun: selectedLiveTask.id,
    });
    await liveCodexTasks.reload();
    await liveReviewQueue.reload();
    setLastLiveImportMessage(response.data.mutation.message);
    setShowParsedDetails(false);
    showSuccess(response.data.mutation.message);
  };

  const parseFeedbackPreview = () => {
    if (!parsedPreview) return;
    setShowParsedDetails(true);
    showSuccess(`Verwerkt ${previewChangedFiles.length} ${previewChangedFiles.length === 1 ? "bestand" : "bestanden"}, ${previewValidationResults.length} controleresultaat/-resultaten`);
  };

  const setEvidenceStatus = (status: CodexExecutionEvidenceStatus) => {
    if (!selectedFeedback) return;
    updateCodexExecutionFeedbackStatus(project.id, selectedFeedback.id, status, notes || selectedFeedback.notes);
    showSuccess(`Uitvoeringsresultaat gemarkeerd als ${status}`);
  };

  const copyFeedback = async () => {
    if (!selectedFeedback) return;
    await navigator.clipboard?.writeText(formatExecutionFeedbackMarkdown(selectedFeedback));
    showSuccess("Uitvoeringsresultaat gekopieerd");
  };

  const downloadFeedback = () => {
    if (!selectedFeedback) return;
    downloadText(`${project.id}-${selectedFeedback.id}.md`, formatExecutionFeedbackMarkdown(selectedFeedback));
    showSuccess("Uitvoeringsresultaat gedownload");
  };

  const copySessionPackTemplate = async () => {
    if (!selectedSessionPack) return;
    await navigator.clipboard?.writeText([
      formatCodexSessionPackMarkdown(selectedSessionPack),
      "",
      "# Feedback template",
      formatFeedbackTemplateMarkdown(selectedSessionPack),
    ].join("\n"));
    showSuccess("Feedbacksjabloon van het sessiepakket gekopieerd");
  };

  const downloadSessionPackTemplate = () => {
    if (!selectedSessionPack) return;
    downloadTextFile(`${project.id}-${selectedSessionPack.id}-feedback-template.md`, formatFeedbackTemplateMarkdown(selectedSessionPack), "text/markdown;charset=utf-8");
    showSuccess("Feedbacksjabloon van het sessiepakket gedownload");
  };

  const insertSessionPackTemplate = () => {
    if (!selectedSessionPack) return;
    setRawReport(formatImportableFeedbackTemplate(selectedSessionPack));
    setShowParsedDetails(false);
    showSuccess("Feedbacksjabloon ingevoegd");
  };

  const importBridgeResponse = () => {
    if (!selectedBridgeSession) return;
    const feedback = createExecutionFeedbackFromBridge(project.id, selectedBridgeSession.id);
    if (feedback) {
      setSelectedFeedbackId(feedback.id);
      setSelectedBridgeSessionId(selectedBridgeSession.id);
      showSuccess("Antwoord van de browserkoppeling geïmporteerd als feedback die beoordeeld moet worden");
    }
  };

  const createFollowUp = () => {
    if (!selectedFeedback) return;
    const handoff = createFollowUpHandoffFromFeedback(project.id, selectedFeedback.id);
    if (handoff) {
      showSuccess("Vervolgoverdracht gemaakt");
      navigate(`/projects/${project.id}/handoffs`);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Uitvoeringsresultaat"
        subtitle="Geplakte Codex-rapporten zijn door de gebruiker aangeleverd uitvoeringsbewijs. Vergelijk ze met de verwachte impact van de overdracht en sluit de uitvoeringscyclus af zonder te doen alsof het actuele git-waarheid is."
        actions={
          <div className="flex flex-wrap gap-2 sm:justify-end">
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>
              <GitBranch size={14} className="mr-2" />Overdrachten openen
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
              <Workflow size={14} className="mr-2" />Terug naar Uitvoeringscyclus
            </Button>
            {labRoutesAvailable ? <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/browser-bridge`)}>
              <MessageSquareText size={14} className="mr-2" />Browserkoppeling
            </Button> : null}
            <Button size="sm" variant="outline" onClick={() => {
              setRawReport(sampleReport);
              setShowParsedDetails(false);
            }}>
              <Sparkles size={14} className="mr-2" />Voorbeeld laden
            </Button>
          </div>
        }
      />

      {openedFromReleaseEvidenceLane ? (
        <Card className="">
          <CardHeader>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">Geopend vanuit de releasebewijsbaan</Badge>
              <Badge variant="outline">
                {initialEvidenceStatus ? `${initialEvidenceStatus} bewijscontext` : "Context voor het vastleggen van uitvoeringsresultaat"}
              </Badge>
            </div>
            <CardTitle className="mt-3 flex items-center gap-2">
              <ShieldCheck size={18} /> Context van uitvoeringsbewijs
            </CardTitle>
            <CardDescription>
              Deze pagina is geopend vanuit de releasebewijsbaan zodat je Codex-uitvoeringsbewijs kunt bekijken of vastleggen voordat je het als releasebewijs gebruikt.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      <BuildLoopActionRail
        projectId={project.id}
        activeStep="execution-feedback"
        handoffCount={handoffs.length}
        sessionPackCount={sessionPacks.length}
        feedbackCount={isRealMode ? liveCodexTasks.data?.filter((task) => task.status === "imported").length ?? feedbackItems.length : feedbackItems.length}
        reviewCount={isRealMode ? liveReviewQueue.data?.length ?? 0 : feedbackItems.filter((feedback) => feedback.evidenceStatus === "needs-review" || feedback.evidenceStatus === "draft").length}
        title="Codex-uitvoer terugbrengen naar ProjectBrain"
        description="Plak of importeer hier het uiteindelijke Codex-rapport en stuur het resulterende bewijs daarna naar Beoordelingen voordat het geaccepteerde projecttoestand wordt."
      />

      <Card className="">
        <CardHeader>
          <CardTitle>Grens van uitvoeringsbewijs</CardTitle>
          <CardDescription>
            Geplakte Codex-rapporten zijn door de gebruiker aangeleverd uitvoeringsbewijs. Geaccepteerde feedback werkt de uit ProjectBrain afgeleide repositorytoestand bij, niet de actuele git- of bestandssysteemtoestand.
          </CardDescription>
        </CardHeader>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Card>
          <CardHeader>
            <CardTitle>Voorbeelden van bewijs</CardTitle>
            <CardDescription>
              Gebruik deze voorbeelden voordat je feedback opslaat. Goed bewijs laat een beoordelaar een uitvoeringscyclus afsluiten zonder te moeten raden wat Codex echt heeft gewijzigd.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-3">
            {feedbackEvidenceExamples.map((example) => (
              <div key={example.label} className="pb-tile p-3 text-sm">
                <Badge variant={example.tone === "Release-ready" ? "secondary" : example.tone === "Niet afsluiten" ? "destructive" : "outline"}>{example.tone}</Badge>
                <p className="mt-3 font-semibold">{example.label}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{example.detail}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="bg-warning/10">
          <CardHeader>
            <CardTitle>Velden die de release blokkeren</CardTitle>
            <CardDescription>
              Ontbrekende velden houden bewijs in concept of in beoordeling tot de operator bewijs toevoegt.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {releaseBlockingEvidenceFields.map((field) => (
              <div key={field} className="pb-tile flex gap-2 p-2">
                <ShieldCheck size={15} className="mt-0.5 shrink-0 text-warning" />
                <span>{field}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card className="">
        <CardHeader>
          <CardTitle>{moduleExplanation.title}</CardTitle>
          <CardDescription>
            Gebruik dit wanneer {moduleExplanation.useWhen} Resultaat: {moduleExplanation.outputs} Volgende stap: {moduleExplanation.nextStep}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-4">
          {[
            ["Codex-rapport plakken", rawReport.trim() || feedbackItems.length ? "ready" : "next"],
            ["Controle vastleggen", parsedPreview?.validationResults?.length || selectedFeedback?.validationResults.length ? "ready" : "next"],
            ["Repositorytoestand afleiden", selectedFeedback ? "ready" : "blocked"],
            ["Vervolgoverdracht maken", selectedFeedback?.followUps.length ? "next" : "ready"],
          ].map(([label, state]) => (
            <div key={label} className="pb-tile p-3 text-sm">
              <Badge variant={state === "ready" ? "secondary" : state === "blocked" ? "outline" : "default"}>{state}</Badge>
              <p className="mt-2 font-semibold">{label}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="">
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle>Import van live Codex-uitvoer uit de backend</CardTitle>
              <CardDescription>
                Echte modus: koppel geplakte Codex-uitvoer aan een opgeslagen Codex-taak in de backend en stuur die naar Beoordelingen voordat het vastgestelde projectkennis kan worden.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant={isRealMode ? "default" : "outline"}>{isRealMode ? "Live gegevens" : "Lokaal bewijs"}</Badge>
              {isRealMode ? <Button size="sm" variant="outline" onClick={() => liveCodexTasks.reload()}>Taken opnieuw laden</Button> : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {!isRealMode ? (
            <div className="rounded-lg border border-dashed bg-muted/20 p-4 text-muted-foreground">
              De lokale modus slaat verwerkte feedback op in de projecttoestand. Zet VITE_PROJECTBRAIN_CLIENT_MODE op real om uitvoer te importeren via Codex-taken in de backend.
            </div>
          ) : liveCodexTasks.isLoading ? (
            <div className="pb-tile p-4 text-muted-foreground">Live Codex-taken uit de backend laden...</div>
          ) : liveCodexTasks.error ? (
            <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-destructive">{liveCodexTasks.error.message}</div>
          ) : liveTaskOptions.length ? (
            <>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Live Codex-taak uit de backend</span>
                <select
                  value={selectedLiveTask?.id ?? ""}
                  onChange={(event) => setSelectedLiveCodexTaskId(event.target.value)}
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                >
                  {liveTaskOptions.map((task) => (
                    <option key={task.id} value={task.id}>{task.goal} ({valueLabel(task.status)})</option>
                  ))}
                </select>
              </label>
              {selectedLiveTask ? (
                <div className="pb-tile grid gap-2 p-3 text-xs text-muted-foreground md:grid-cols-4">
                  <span>Status: <span className="text-foreground">{valueLabel(selectedLiveTask.status)}</span></span>
                  <span>Goedkeuring: <span className="text-foreground">{valueLabel(selectedLiveTask.approvalState)}</span></span>
                  <span>Context: <span className="text-foreground">{selectedLiveTask.contextPackId ?? "auto"}</span></span>
                  <span>Controles: <span className="text-foreground">{selectedLiveTask.validationCommands.length}</span></span>
                </div>
              ) : null}
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" disabled={!rawReport.trim() || !selectedLiveTask} onClick={importLiveCodexOutput}>
                  Importeren naar Beoordelingen in de backend
                </Button>
                <Badge variant="outline">{liveCodexTasks.data?.length ?? 0} live taken</Badge>
                <Badge variant="outline">{liveReviewQueue.data?.length ?? 0} {(liveReviewQueue.data?.length ?? 0) === 1 ? "beoordelingsitem" : "beoordelingsitems"}</Badge>
              </div>
              {lastLiveImportMessage ? (
                <div className="pb-tile p-3 text-info">
                  {lastLiveImportMessage}
                </div>
              ) : null}
            </>
          ) : (
            <div className="rounded-lg border border-dashed p-4 text-muted-foreground">
              Nog geen Codex-taken in de backend. Maak er een via het live overdrachtspad voordat je uitvoer importeert.
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="">
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><MessageSquareText size={18} /> Importeren uit browserkoppeling</CardTitle>
              <CardDescription>
                Importeer een geplakt browserantwoord van ChatGPT of Codex als conceptbewijs. Geen API-kosten, gebruikt je browsersessie, en beoordeling blijft nodig voor acceptatie.
              </CardDescription>
            </div>
            <Badge className="w-fit" variant="secondary">{bridgeSessions.length} {bridgeSessions.length === 1 ? "koppelingssessie" : "koppelingssessies"}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {bridgeSessions.length ? (
            <>
              <label className="space-y-1">
                <span className="font-medium">Sessie van browserkoppeling</span>
                <select
                  value={selectedBridgeSession?.id ?? selectedBridgeSessionId}
                  onChange={(event) => setSelectedBridgeSessionId(event.target.value)}
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                >
                  {bridgeSessions.map((session) => (
                    <option key={session.id} value={session.id}>{session.title} ({valueLabel(session.status)})</option>
                  ))}
                </select>
              </label>
              {selectedBridgeSession ? (
                <div className="pb-tile p-3">
                  <div className="flex flex-wrap gap-2">
                    <Badge>{selectedBridgeSession.target}</Badge>
                    <Badge variant="outline">{selectedBridgeSession.status}</Badge>
                    <Badge variant={selectedBridgeSession.linkedFeedbackId ? "secondary" : "outline"}>
                      {selectedBridgeSession.linkedFeedbackId ? "feedback gemaakt" : "feedback niet gemaakt"}
                    </Badge>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {selectedBridgeSession.responseText ? selectedBridgeSession.responseText.slice(0, 220) : "Nog geen geplakt antwoord. Open de Browserkoppeling om eerst het browserantwoord te plakken."}
                  </p>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={!selectedBridgeSession?.responseText || Boolean(selectedBridgeSession.linkedFeedbackId)} onClick={importBridgeResponse}>
                  Importeren als feedback die beoordeeld moet worden
                </Button>
                {labRoutesAvailable ? <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/browser-bridge`)}>
                  Browserkoppeling openen
                </Button> : null}
              </div>
            </>
          ) : (
            <div className="rounded-lg border border-dashed bg-background p-4 text-muted-foreground">
              Nog geen sessies van de browserkoppeling. Bereid er een voor vanuit een sessiepakket, voer die handmatig uit in ChatGPT of Codex en plak het antwoord hier terug.
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <section className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><FileCode2 size={18} /> Codex-rapport inlezen</CardTitle>
              <CardDescription>Plak het uiteindelijke Codex-rapport, de gewijzigde bestanden en de controle-uitvoer na een buildronde.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                <label className="space-y-1 text-sm">
                  <span className="font-medium">Titel</span>
                  <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Uitvoeringsfeedback V103" className="h-10 w-full rounded-md border bg-background px-3 text-sm" />
                </label>
                <label className="space-y-1 text-sm">
                  <span className="font-medium">Gekoppelde overdracht</span>
                  <select value={selectedHandoffId} onChange={(event) => setSelectedHandoffId(event.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
                    <option value="">Geen overdrachtskoppeling</option>
                    {handoffs.map((handoff) => <option key={handoff.id} value={handoff.id}>{handoff.title}</option>)}
                  </select>
                </label>
              </div>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Gekoppeld sessiepakket</span>
                <select
                  value={selectedSessionPackId}
                  onChange={(event) => {
                    const packId = event.target.value;
                    setSelectedSessionPackId(packId);
                    const pack = sessionPacks.find((item) => item.id === packId);
                    if (pack) setSelectedHandoffId(pack.linkedHandoffId);
                  }}
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                >
                  <option value="">Geen sessiepakketkoppeling</option>
                  {sessionPacks.map((pack) => <option key={pack.id} value={pack.id}>{pack.title}</option>)}
                </select>
              </label>
              {selectedSessionPack ? (
                <Card className="">
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-base"><PackageCheck size={16} /> Feedbackgrens van het sessiepakket</CardTitle>
                    <CardDescription>Gebruik dit sjabloon nadat je het exacte sessiepakket in Codex hebt uitgevoerd.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <div className="flex flex-wrap gap-2">
                      <Badge>{selectedSessionPack.qualityScore.score}% pakket</Badge>
                      <Badge variant="outline">{selectedSessionPack.validationPlan.requiredCommands.length} controles</Badge>
                      <Badge variant={selectedSessionPack.warnings.length ? "destructive" : "secondary"}>{selectedSessionPack.warnings.length} {selectedSessionPack.warnings.length === 1 ? "waarschuwing" : "waarschuwingen"}</Badge>
                    </div>
                    <pre className="pb-tile max-h-44 overflow-auto whitespace-pre-wrap p-3 text-xs text-muted-foreground">{formatFeedbackTemplateMarkdown(selectedSessionPack)}</pre>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={insertSessionPackTemplate}>Dit feedbacksjabloon gebruiken</Button>
                      <Button size="sm" variant="outline" onClick={copySessionPackTemplate}><ClipboardCopy size={14} className="mr-2" />Sjabloon kopiëren</Button>
                      <Button size="sm" variant="outline" onClick={downloadSessionPackTemplate}><Download size={14} className="mr-2" />Sjabloon downloaden</Button>
                      <Button size="sm" variant="outline" onClick={insertSessionPackTemplate}>Sjabloon in rapportveld invoegen</Button>
                      <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/session-packs`)}>Sessiepakketten openen</Button>
                    </div>
                  </CardContent>
                </Card>
              ) : null}
              {selectedHandoff ? (
                <div className="pb-tile p-3 text-sm">
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline">{selectedHandoff.sourceType}</Badge>
                    <Badge variant={selectedReview?.decision === "approved" ? "secondary" : "default"}>{selectedReview ? `review ${selectedReview.decision}` : "geen impactbeoordeling"}</Badge>
                    <Badge variant="outline">{selectedHandoff.allowedFiles.length} verwachte bestanden</Badge>
                    <Badge variant="outline">{selectedHandoff.validationMatrix.length} controlecommando's</Badge>
                  </div>
                </div>
              ) : null}
              <Textarea
                value={rawReport}
                onChange={(event) => {
                  setRawReport(event.target.value);
                  setShowParsedDetails(false);
                }}
                placeholder={selectedSessionPack ? "Plak het Codex-rapport dat uit dit sessiepakket is gemaakt, inclusief gewijzigde bestanden, controle-uitvoer, waarschuwingen en notities over wat niet is gewijzigd..." : "Plak het uiteindelijke Codex-rapport, gewijzigde bestanden, controle-uitvoer, waarschuwingen en notities over wat niet is gewijzigd..."}
                className="min-h-[300px] font-mono text-xs"
              />
              <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Notities van de beoordelaar bij dit bewijs..." className="min-h-20" />
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={!rawReport.trim()} onClick={saveFeedback}>Feedback opslaan</Button>
                <Button size="sm" variant="outline" disabled={!rawReport.trim()} onClick={parseFeedbackPreview}>Feedback verwerken</Button>
              </div>
            </CardContent>
          </Card>

          {parsedPreview ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Table2 size={18} /> Voorbeeld van verwerking</CardTitle>
                <CardDescription>
                  Heuristische verwerking vóór het opslaan. Gebruik Feedback verwerken om uitgepakte bestanden, controles, risico's en vervolgacties te bekijken.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 md:grid-cols-4">
                  <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Uitkomst</p><p className="text-xl font-semibold">{parsedPreview.outcome}</p></div>
                  <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Gewijzigde bestanden</p><p className="text-xl font-semibold">{previewChangedFiles.length}</p></div>
                  <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Controle</p><p className="text-xl font-semibold">{previewValidationResults.length}</p></div>
                  <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Volledigheid</p><p className="text-xl font-semibold">{parsedPreview.completenessScore}%</p></div>
                </div>
                {showParsedDetails ? (
                  <div className="grid gap-3 lg:grid-cols-2">
                    <div className="pb-tile p-3">
                      <p className="font-semibold">Impact van uitgepakte bestanden</p>
                      {previewChangedFiles.length ? (
                        <ul className="mt-2 space-y-2 text-xs">
                          {previewChangedFiles.slice(0, 8).map((file) => (
                            <li key={file.path} className="pb-tile p-2">
                              <code>{file.path}</code>
                              <p className="mt-1 text-muted-foreground">{file.action} - {valueLabel(file.riskLevel)} risico - verwacht {file.matchesExpectedImpact ? "yes" : "no"}</p>
                            </li>
                          ))}
                        </ul>
                      ) : <p className="mt-2 text-sm text-muted-foreground">Er zijn geen gewijzigde bestanden gedetecteerd. Voeg vóór het opslaan een sectie met gewijzigde bestanden toe als dit een codeoverdracht was.</p>}
                    </div>
                    <div className="pb-tile p-3">
                      <p className="font-semibold">Controlebewijs</p>
                      {previewValidationResults.length ? (
                        <ul className="mt-2 space-y-2 text-xs">
                          {previewValidationResults.slice(0, 8).map((item) => (
                            <li key={item.command} className="pb-tile p-2">
                              <div className="flex items-start justify-between gap-2">
                                <code>{item.command}</code>
                                <Badge variant={item.status === "failed" ? "destructive" : item.status === "passed" ? "secondary" : "outline"}>{item.status}</Badge>
                              </div>
                              <p className="mt-1 text-muted-foreground">{item.outputSnippet}</p>
                            </li>
                          ))}
                        </ul>
                      ) : <p className="mt-2 text-sm text-muted-foreground">Er zijn geen controlecommando's gedetecteerd. Voeg de exacte commando's en resultaten toe voordat je bewijs accepteert.</p>}
                    </div>
                    <div className="pb-tile p-3">
                      <p className="font-semibold">Waarschuwingen en openstaande punten</p>
                      {[...previewWarnings, ...previewUnresolvedIssues].length ? (
                        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                          {[...previewWarnings, ...previewUnresolvedIssues].slice(0, 8).map((item) => <li key={item}>{item}</li>)}
                        </ul>
                      ) : <p className="mt-2 text-sm text-muted-foreground">Er zijn geen waarschuwingen of onopgeloste problemen gedetecteerd.</p>}
                    </div>
                    <div className="pb-tile p-3">
                      <p className="font-semibold">Voorgestelde vervolgacties</p>
                      {previewFollowUps.length ? (
                        <ul className="mt-2 space-y-2 text-sm">
                          {previewFollowUps.slice(0, 6).map((item) => (
                            <li key={item.id} className="pb-tile p-2">
                              <p className="font-medium">{item.title}</p>
                              <p className="mt-1 text-xs text-muted-foreground">{item.suggestedAction}</p>
                            </li>
                          ))}
                        </ul>
                      ) : <p className="mt-2 text-sm text-muted-foreground">Uit dit voorbeeld volgt geen vervolgoverdracht.</p>}
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </section>

        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Opgeslagen feedback</CardTitle>
              <CardDescription>{feedbackItems.length} actieve {feedbackItems.length === 1 ? "feedbackrecord" : "feedbackrecords"}.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {feedbackItems.length ? feedbackItems.map((feedback) => (
                <button key={feedback.id} type="button" onClick={() => setSelectedFeedbackId(feedback.id)} className={`w-full rounded-lg border p-3 text-left transition hover:border-primary/50 ${selectedFeedback?.id === feedback.id ? "border-primary" : "bg-background"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{feedback.title}</p>
                    <Badge variant={statusVariant(feedback.evidenceStatus)}>{feedback.evidenceStatus}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{feedback.outcome} - {feedback.changedFiles.length} bestanden - {feedback.validationResults.length} controles</p>
                </button>
              )) : (
                <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                  Nog geen uitvoeringsresultaat vastgelegd. Plak het uiteindelijke Codex-rapport nadat je een goedgekeurde overdracht hebt uitgevoerd; ProjectBrain behandelt het als door de gebruiker aangeleverd uitvoeringsbewijs en leidt vervolghiaten af.
                </div>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>

      {selectedFeedback ? (
        <section className="space-y-4">
          <Card className={outcomeTone(selectedFeedback.outcome)}>
            <CardHeader>
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <CardTitle>{selectedFeedback.title}</CardTitle>
                  <CardDescription>{selectedFeedback.summary}</CardDescription>
                </div>
                <Badge className="w-fit" variant={statusVariant(selectedFeedback.evidenceStatus)}>{selectedFeedback.evidenceStatus}</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="grid gap-3 md:grid-cols-5">
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Uitkomst</p><p className="text-xl font-semibold">{selectedFeedback.outcome}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Volledigheid</p><p className="text-xl font-semibold">{selectedFeedback.completenessScore}%</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Bestanden</p><p className="text-xl font-semibold">{selectedFeedback.changedFiles.length}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Controle</p><p className="text-xl font-semibold">{selectedFeedback.validationResults.length}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Vervolgacties</p><p className="text-xl font-semibold">{selectedFeedback.followUps.length}</p></div>
              </div>
              {comparison?.unresolvedSafeguards.length ? (
                <div className="rounded-lg border border-warning/30 bg-background p-3 text-warning">
                  <p className="font-semibold">Waarschuwingen over afwijkingen</p>
                  <ul className="mt-2 list-disc space-y-1 pl-5">{comparison.unresolvedSafeguards.map((item) => <li key={item}>{item}</li>)}</ul>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={copyFeedback}><ClipboardCopy size={14} className="mr-2" />Markdown kopiëren</Button>
                <Button size="sm" variant="outline" onClick={downloadFeedback}><Download size={14} className="mr-2" />Downloaden</Button>
                <Button size="sm" variant="outline" onClick={() => setEvidenceStatus("accepted")}><ShieldCheck size={14} className="mr-2" />Bewijs accepteren</Button>
                <Button size="sm" variant="outline" onClick={() => setEvidenceStatus("needs-review")}>Beoordeling nodig</Button>
                <Button size="sm" variant="outline" onClick={() => setEvidenceStatus("rejected")}>Afwijzen</Button>
                <Button size="sm" variant="outline" disabled={!selectedFeedback.followUps.length} onClick={createFollowUp}><RotateCcw size={14} className="mr-2" />Vervolgoverdracht maken</Button>
                <ConfirmActionButton
                  title="Dit uitvoeringsresultaat archiveren?"
                  description="De feedback verdwijnt uit de actieve lijst. Geaccepteerde projectkennis en geschiedenis blijven beschikbaar waar ze al bestaan."
                  confirmLabel="Feedback archiveren"
                  cancelLabel="Feedback behouden"
                  onConfirm={() => archiveCodexExecutionFeedback(project.id, selectedFeedback.id)}
                  buttonProps={{ size: "sm", variant: "outline" }}
                >
                  <Archive size={14} className="mr-2" />Archiveren
                </ConfirmActionButton>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Opgegeven gewijzigde bestanden</CardTitle></CardHeader>
              <CardContent className="overflow-auto">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="bg-muted/60"><tr><th className="p-2">Pad</th><th className="p-2">Actie</th><th className="p-2">Risico</th><th className="p-2">Verwacht</th></tr></thead>
                  <tbody>{selectedFeedback.changedFiles.map((file) => (
                    <tr key={file.path} className="border-t"><td className="p-2 font-mono">{file.path}</td><td className="p-2">{file.action}</td><td className="p-2"><Badge variant={file.riskLevel === "high" ? "destructive" : "outline"}>{file.riskLevel}</Badge></td><td className="p-2">{file.matchesExpectedImpact ? "yes" : "no"}</td></tr>
                  ))}</tbody>
                </table>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Controleresultaten</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                {selectedFeedback.validationResults.map((item) => (
                  <div key={item.command} className="pb-tile p-3">
                    <div className="flex items-start justify-between gap-2"><code className="text-xs">{item.command}</code><Badge variant={item.status === "failed" ? "destructive" : item.status === "passed" ? "secondary" : "outline"}>{item.status}</Badge></div>
                    <p className="mt-2 text-xs text-muted-foreground">{item.outputSnippet}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Vervolgacties</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                {selectedFeedback.followUps.length ? selectedFeedback.followUps.map((item) => (
                  <div key={item.id} className="pb-tile p-3">
                    <p className="font-semibold">{item.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{item.reason}</p>
                    <p className="mt-2 text-xs">{item.suggestedAction}</p>
                  </div>
                )) : <p className="text-muted-foreground">Geen vervolgacties afgeleid.</p>}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Ruw bewijs</CardTitle></CardHeader>
              <CardContent><pre className="pb-tile max-h-96 overflow-auto whitespace-pre-wrap p-3 text-xs">{selectedFeedback.rawReport}</pre></CardContent>
            </Card>
          </div>
        </section>
      ) : null}
    </div>
  );
};

export default ExecutionFeedback;
