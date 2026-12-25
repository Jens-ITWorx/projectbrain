"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
import { getUserFacingError } from "@/shared/lib/userFacingError";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AlertTriangle, ClipboardCopy, ExternalLink, GitBranch, GitMerge, History, Route, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { BuildLoopActionRail } from "@/shared/components/BuildLoopActionRail";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { Textarea } from "@/components/ui/textarea";
import { useOperationRuntime, type RuntimeReviewItem } from "../lib/operationRuntime";
import { ReviewApprovalStateGuide } from "../lib/ReviewApprovalStateGuide";
import { getReviewImpact, isSmokeReviewItem, reviewActions } from "../lib/reviewQueuePresentation";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient, type ReviewQueueActionResult } from "@/shared/api/realClient";
import {
  useProjectAcceptedTruthData,
  useProjectCurrentStateReportsData,
  useProjectOperatingLogData,
  useProjectProjectUpdatesData,
  useProjectReviewQueueData,
} from "@/shared/hooks/useProjectData";
import { useProject } from "@/shared/contexts/ProjectContext";
import { getBuildLoopModuleExplanation } from "@/shared/lib/buildLoopWalkthrough";
import { guidedSessionClosureLabels } from "@/shared/lib/evidenceClosure";
import { ReviewActionPanel } from "../components/ReviewActionPanel";
import {
  getGuidedSessionForFollowUpReviewItem,
  getGuidedSessionRoutingState,
  guidedSessionHistoryLink,
  guidedSessionRoutingLabels,
} from "@/shared/lib/evidenceRouting";
import {
  buildReviewActionClarity,
  buildReviewDecisionReceipt,
  formatReviewDecisionReceiptMarkdown,
  reviewDecisionReceiptHistoryLink,
  type ReviewDecisionReceipt,
  type ReviewDecisionReceiptAction,
  type ReviewActionClarity,
} from "@/shared/lib/reviewDecisionReceipt";
import { showError, showSuccess } from "@/utils/toast";

const priorities = ["all", "critical", "important", "normal", "low"] as const;
const convertTargets = ["Feature", "Bug", "Task", "Memory Rule", "Decision"] as const;
const priorityLabels: Record<(typeof priorities)[number], string> = {
  all: "Alles",
  critical: "Kritiek",
  important: "Belangrijk",
  normal: "Normaal",
  low: "Laag",
};
const reviewStatusLabel = (status: string) => ({
  pending: "Te beoordelen",
  accepted: "Geaccepteerd",
  edited: "Bewerkt",
  rejected: "Afgewezen",
  merged: "Samengevoegd",
  converted: "Omgezet",
}[status] ?? status);

const ReviewQueue = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isRealMode = projectBrainClientMode === "real";
  const [priority, setPriority] = useState<(typeof priorities)[number]>("all");
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const [decisionState, setDecisionState] = useState<Record<string, string>>({});
  const [draftEdit, setDraftEdit] = useState("");
  const [mergeTarget, setMergeTarget] = useState("");
  const [convertTarget, setConvertTarget] = useState<(typeof convertTargets)[number]>("Feature");
  const [markdownPreview, setMarkdownPreview] = useState<string | undefined>();
  const [lastActionResult, setLastActionResult] = useState<ReviewQueueActionResult | undefined>();
  const [lastClosureResult, setLastClosureResult] = useState<string | undefined>();
  const [lastGuidedFollowUpResult, setLastGuidedFollowUpResult] = useState<string | undefined>();
  const [lastDecisionReceipt, setLastDecisionReceipt] = useState<ReviewDecisionReceipt | undefined>();
  const [selectedReviewAction, setSelectedReviewAction] = useState<ReviewDecisionReceiptAction>("Accept");
  const [closingReview, setClosingReview] = useState(false);
  const [actionInFlight, setActionInFlight] = useState(false);
  const [bulkConfirm, setBulkConfirm] = useState(false);
  const { reviewItems, decideReviewItem, captureItems, operatingLog, truthItems } = useOperationRuntime(projectId);
  const { findProjectById, decideStarterReviewItem, updateGuidedWorkSessionClosure, recordReviewDecisionReceipt } = useProject();
  const project = projectId ? findProjectById(projectId) : undefined;
  const realReviews = useProjectReviewQueueData(projectId);
  const realTruth = useProjectAcceptedTruthData(projectId);
  const realUpdates = useProjectProjectUpdatesData(projectId);
  const realOperatingLog = useProjectOperatingLogData(projectId);
  const realCurrentState = useProjectCurrentStateReportsData(projectId);
  const requestedReviewItemId = searchParams.get("reviewItemId") ?? undefined;

  const selectReviewItem = (itemId: string | undefined) => {
    setSelectedId(itemId);
    const next = new URLSearchParams(searchParams);
    if (itemId) next.set("reviewItemId", itemId);
    else next.delete("reviewItemId");
    setSearchParams(next, { replace: true });
  };

  const projectItems = useMemo(() => {
    if (isRealMode) return (realReviews.data ?? []) as RuntimeReviewItem[];
    const starterItems = (project?.starterReviewItems ?? []).map((item) => ({
      ...item,
      reviewStatus: item.attribution?.approvalState ?? "pending" as const,
    }));
    const runtimeItems = reviewItems.filter((item) => item.projectId === projectId);
    const starterIds = new Set(starterItems.map((item) => item.id));
    return [...starterItems, ...runtimeItems.filter((item) => !starterIds.has(item.id))] as RuntimeReviewItem[];
  }, [isRealMode, realReviews.data, reviewItems, projectId, project]);
  const items = useMemo(() => {
    const releaseItems = projectItems.filter((item) => !isSmokeReviewItem(item));
    const visibleItems = releaseItems.length ? releaseItems : projectItems;
    return priority === "all" ? visibleItems : visibleItems.filter((item) => item.priority === priority);
  }, [priority, projectItems]);
  const hiddenSmokeItemCount = projectItems.filter(isSmokeReviewItem).length;
  const selectedItem = items.find((item) => item.id === selectedId) ?? items[0];
  const openedFromReviewItemRoute = Boolean(requestedReviewItemId && selectedItem?.id === requestedReviewItemId);
  const selectedGuidedSession = getGuidedSessionForFollowUpReviewItem(project, selectedItem);
  const selectedGuidedSessionRoutingState = selectedGuidedSession ? getGuidedSessionRoutingState(selectedGuidedSession) : undefined;
  const categories = Array.from(new Set(items.map((item) => item.type)));
  const itemDecisionStatus = (item: RuntimeReviewItem) => {
    const localDecision = decisionState[item.id]?.toLowerCase();
    if (localDecision?.includes("accept")) return "accepted";
    if (localDecision?.includes("reject")) return "rejected";
    if (localDecision?.includes("merge")) return "merged";
    if (localDecision?.includes("convert")) return "converted";
    if (localDecision?.includes("edit")) return isRealMode ? "pending" : "edited";
    return item.reviewStatus ?? "pending";
  };
  const selectedDecisionStatus = selectedItem ? itemDecisionStatus(selectedItem) : "pending";
  const selectedReviewIsFinal = ["accepted", "rejected", "merged", "converted"].includes(selectedDecisionStatus);
  const pendingItems = items.filter((item) => itemDecisionStatus(item) === "pending");
  const selectedBlueprint = (selectedItem as RuntimeReviewItem & { blueprint?: { graphId?: string; nodeId?: string; outputPath?: string; contextPackId?: string; selectedContextPackIds?: string[] } } | undefined)?.blueprint;
  const selectedImpact = getReviewImpact(selectedItem);
  const moduleExplanation = getBuildLoopModuleExplanation("review-queue");
  const canCloseSelectedReview = Boolean(isRealMode && projectId && selectedItem && selectedDecisionStatus !== "rejected");
  const selectedActionClarity = useMemo<ReviewActionClarity[]>(() => (
    selectedItem
      ? reviewActions.map((label) => buildReviewActionClarity({
          item: selectedItem,
          action: label,
          mode: isRealMode ? "real-backend" : "local-runtime",
          guidedSession: selectedGuidedSession,
        }))
      : []
  ), [isRealMode, selectedGuidedSession, selectedItem]);
  const activeActionClarity =
    selectedActionClarity.find((clarity) => clarity.action === selectedReviewAction) ??
    selectedActionClarity[0];
  const lastDecisionReceiptHistoryRoute =
    projectId && lastDecisionReceipt
      ? reviewDecisionReceiptHistoryLink(projectId, lastDecisionReceipt.id)
      : undefined;
  const latestSavedDecisionReceipt = project?.reviewDecisionReceipts?.[0];
  const latestSavedDecisionReceiptHistoryRoute =
    projectId && latestSavedDecisionReceipt
      ? reviewDecisionReceiptHistoryLink(projectId, latestSavedDecisionReceipt.id)
      : undefined;

  useEffect(() => {
    if (!requestedReviewItemId) return;
    const requestedItemExists = projectItems.some((item) => item.id === requestedReviewItemId);
    if (requestedItemExists) {
      setPriority("all");
      setSelectedId(requestedReviewItemId);
    }
  }, [projectItems, requestedReviewItemId]);

  useEffect(() => {
    setDraftEdit(selectedItem?.description ?? "");
    setMergeTarget("");
  }, [selectedItem?.id, selectedItem?.description]);

  if (!project || !projectId) return <ProjectRouteFallback projectId={projectId} />;

  const exportVisibleReviews = async () => {
    const markdown = [
      `# ProjectBrain Review Queue`,
      ``,
      `Project: ${projectId ?? "unknown"}`,
      `Prioriteitsfilter: ${priority}`,
      `Generated: ${new Date().toISOString()}`,
      ``,
      ...items.map((item) => `- [${item.priority}] ${item.title} (${item.type})\n  Source: ${item.source} | Confidence: ${item.confidence}% | Evidence: ${item.evidenceStrength} | Status: ${item.reviewStatus ?? "pending"}\n  ${item.description}`),
    ].join("\n");
    setMarkdownPreview(markdown);
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Markdown van Beoordelingen gekopieerd");
    } catch {
      showSuccess("Markdown van Beoordelingen hieronder voorbereid");
    }
  };

  const copyDecisionReceipt = async () => {
    if (!lastDecisionReceipt) return;
    const markdown = formatReviewDecisionReceiptMarkdown(lastDecisionReceipt);
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Bewijs van beoordelingsbeslissing gekopieerd");
    } catch {
      setMarkdownPreview(markdown);
      showSuccess("Bewijs van beoordelingsbeslissing hieronder voorbereid");
    }
  };

  const publishDecisionReceipt = (receipt: ReviewDecisionReceipt) => {
    setLastDecisionReceipt(receipt);
    if (projectId) recordReviewDecisionReceipt(projectId, receipt);
  };

  const acceptVisiblePending = async () => {
    const pending = items.filter((item) => !item.reviewStatus || item.reviewStatus === "pending");
    if (!bulkConfirm) {
      setBulkConfirm(true);
      showSuccess(`Bevestig bulkacceptatie van ${pending.length} zichtbare openstaande ${pending.length === 1 ? "item" : "items"}. Klik opnieuw om toe te passen.`);
      return;
    }
    if (isRealMode && projectId) {
      setActionInFlight(true);
      try {
        await Promise.all(pending.map((item) =>
          realClient.reviewQueue.acceptReviewItem(projectId, item.id, "In bulk geaccepteerd uit de zichtbare selectie in Beoordelingen"),
        ));
        await realReviews.reload();
        setBulkConfirm(false);
        showSuccess(`${pending.length} zichtbare ${pending.length === 1 ? "beoordelingsitem" : "beoordelingsitems"} geaccepteerd via de backend`);
      } catch (error) {
        showError(getUserFacingError(error, "Niet alle zichtbare beoordelingen konden worden geaccepteerd."));
      } finally {
        setActionInFlight(false);
      }
      return;
    }
    pending.forEach((item) => {
      if (projectId && (project?.starterReviewItems ?? []).some((starter) => starter.id === item.id)) {
        decideStarterReviewItem(projectId, item.id, "accepted", "In bulk geaccepteerd uit de zichtbare selectie in Beoordelingen");
      } else {
        decideReviewItem(item.id, "accepted", "In bulk geaccepteerd uit de zichtbare selectie in Beoordelingen");
      }
    });
    setBulkConfirm(false);
    showSuccess(`${pending.length} zichtbare ${pending.length === 1 ? "beoordelingsitem" : "beoordelingsitems"} geaccepteerd in de lokale modus`);
  };

  const syncGuidedFollowUpAfterReviewAction = (label: ReviewDecisionReceiptAction, extra: string) => {
    if (!projectId || !selectedGuidedSession) return false;
    const closureState =
      ["Accept", "Merge", "Convert"].includes(label) ? "accepted" :
      label === "Reject" ? "rejected" :
      label === "Edit" ? "follow-up" :
      undefined;
    if (!closureState) return false;
    const updated = updateGuidedWorkSessionClosure(projectId, selectedGuidedSession.id, {
      closureState,
      closureNote: `Beoordelingen ${label.toLowerCase()}${extra}.`,
    });
    if (updated) {
      setLastGuidedFollowUpResult(
        `Begeleid bewijs is nu ${guidedSessionClosureLabels[closureState].toLowerCase()} vanuit deze opvolging in Beoordelingen.`,
      );
      return true;
    }
    return false;
  };

  const action = async (label: ReviewDecisionReceiptAction) => {
    if (!selectedItem) return;
    if (selectedReviewIsFinal) {
      showError(`Deze beoordeling heeft al de definitieve status '${selectedDecisionStatus}'.`);
      return;
    }
    if (label === "Merge" && !mergeTarget.trim()) {
      showError("Geef het exacte ID van een bestaand projectitem op voordat je samenvoegt.");
      return;
    }
    const extra =
      label === "Edit" ? ` met bewerkt concept: ${draftEdit || selectedItem.description}` :
      label === "Merge" ? ` into ${mergeTarget}` :
      label === "Convert" ? ` as ${convertTarget}` :
      "";

    if (isRealMode && projectId) {
      setActionInFlight(true);
      try {
        let response: ReviewQueueActionResult;
        if (label === "Accept") response = (await realClient.reviewQueue.acceptReviewItem(projectId, selectedItem.id, `${label}${extra}`)).data;
        else if (label === "Reject") response = (await realClient.reviewQueue.rejectReviewItem(projectId, selectedItem.id, `${label}${extra}`)).data;
        else if (label === "Merge") response = (await realClient.reviewQueue.mergeReviewItem(projectId, selectedItem.id, mergeTarget.trim(), `${label}${extra}`)).data as ReviewQueueActionResult;
        else if (label === "Convert") response = (await realClient.reviewQueue.convertReviewItem(projectId, selectedItem.id, convertTarget, `${label}${extra}`)).data as ReviewQueueActionResult;
        else {
          const updated = (await realClient.reviewQueue.updateReviewItem(projectId, selectedItem.id, { description: draftEdit.trim() || selectedItem.description })).data;
          response = {
            success: true,
            message: `Beoordelingsitem '${updated.id}' is bewerkt. Het blijft openstaan totdat een definitieve beslissing is toegepast.`,
            updatedEntityId: updated.id,
            affectedEntities: [updated.id],
          };
        }
        setDecisionState((state) => ({ ...state, [selectedItem.id]: `${label}${extra}` }));
        setLastActionResult(response);
        syncGuidedFollowUpAfterReviewAction(label, extra);
        publishDecisionReceipt(buildReviewDecisionReceipt({
          projectId,
          item: selectedItem,
          action: label,
          decisionDetail: extra,
          mode: "real-backend",
          guidedSession: selectedGuidedSession,
          backendMessages: [response.message, response.initiativeSync?.message].filter(Boolean) as string[],
          materializedTruthId: response.initiativeSync?.acceptedTruthId,
          initiativeFeatureId: response.initiativeSync?.featureId,
        }));
        await realReviews.reload();
        showSuccess(response.initiativeSync?.message ?? response.message);
      } catch (error) {
        showError(getUserFacingError(error, `${label} kon niet worden opgeslagen.`));
      } finally {
        setActionInFlight(false);
      }
      return;
    }

    const nextStatus: Parameters<typeof decideReviewItem>[1] =
      label === "Accept" ? "accepted" :
      label === "Reject" ? "rejected" :
      label === "Merge" ? "merged" :
      label === "Convert" ? "converted" :
      label === "Edit" ? "edited" :
      "pending";
    setDecisionState((state) => ({ ...state, [selectedItem.id]: `${label}${extra}` }));
    if (projectId && (project?.starterReviewItems ?? []).some((starter) => starter.id === selectedItem.id)) {
      const syncedGuidedFollowUp = syncGuidedFollowUpAfterReviewAction(label, extra);
      if (!syncedGuidedFollowUp) {
        decideStarterReviewItem(projectId, selectedItem.id, nextStatus, `${label}${extra}`);
      }
      publishDecisionReceipt(buildReviewDecisionReceipt({
        projectId,
        item: selectedItem,
        action: label,
        decisionDetail: extra,
        mode: "local-runtime",
        guidedSession: selectedGuidedSession,
        backendMessages: syncedGuidedFollowUp ? [`Begeleide bewijsopvolging bijgewerkt vanuit ${label}.`] : [],
      }));
      showSuccess(
        syncedGuidedFollowUp
          ? `${label} heeft de begeleide bewijsopvolging afgehandeld en de Projectgeschiedenis bijgewerkt`
          : `${label} opgeslagen in de beoordelingen en het logboek van het startproject`,
      );
      return;
    }
    decideReviewItem(selectedItem.id, nextStatus, `${label}${extra}`);
    const syncedGuidedFollowUp = syncGuidedFollowUpAfterReviewAction(label, extra);
    publishDecisionReceipt(buildReviewDecisionReceipt({
      projectId: projectId ?? selectedItem.projectId,
      item: selectedItem,
      action: label,
      decisionDetail: extra,
      mode: "local-runtime",
      guidedSession: selectedGuidedSession,
      backendMessages: syncedGuidedFollowUp ? [`Begeleide bewijsopvolging bijgewerkt vanuit ${label}.`] : [],
    }));
    showSuccess(`${label} opgeslagen in de gedeelde lokale toestand${["Accept", "Merge", "Convert"].includes(label) ? "en het lokale register van projectkennis" : ""}`);
  };

  const closeSelectedReviewIntoState = async () => {
    if (!projectId || !selectedItem) return;
    setClosingReview(true);
    try {
      let acceptedMessage = "";
      const currentStatus = itemDecisionStatus(selectedItem);
      if (!["accepted", "converted", "merged"].includes(currentStatus)) {
        const acceptResult = (await realClient.reviewQueue.acceptReviewItem(
          projectId,
          selectedItem.id,
          "Geaccepteerd via de RC-afsluiting voordat de vastgestelde projectkennis wordt vastgelegd.",
        )).data;
        acceptedMessage = acceptResult.message;
      }

      const truthResult = (await realClient.runtimePersistence.materializeReviewItemAsTruth(projectId, selectedItem.id)).data;
      const truthId = truthResult.createdEntityId;
      let updateMessage = "Er is geen projectupdate gemaakt.";
      let applyMessage = "Er is geen projectupdate toegepast.";
      let projectUpdateId = "";
      let appliedProjectUpdateId = "";

      if (truthId) {
        const updateResult = (await realClient.runtimePersistence.createProjectUpdateFromTruth(projectId, truthId)).data;
        updateMessage = updateResult.message;
        projectUpdateId = updateResult.createdEntityId ?? updateResult.updatedEntityId ?? "";
        if (updateResult.createdEntityId) {
          const applyResult = (await realClient.runtimePersistence.applyProjectUpdate(projectId, updateResult.createdEntityId)).data;
          applyMessage = applyResult.message;
          appliedProjectUpdateId = applyResult.updatedEntityId ?? updateResult.createdEntityId;
        }
      }

      syncGuidedFollowUpAfterReviewAction("Accept", "via live afsluiting");

      await realClient.runtimeV7.generateCurrentStateReport(projectId);
      await Promise.all([
        realReviews.reload(),
        realTruth.reload(),
        realUpdates.reload(),
        realOperatingLog.reload(),
        realCurrentState.reload(),
      ]);

      const summary = [acceptedMessage, truthResult.message, updateMessage, applyMessage]
        .filter(Boolean)
        .join(" ");
      setLastClosureResult(summary);
      publishDecisionReceipt(buildReviewDecisionReceipt({
        projectId,
        item: selectedItem,
        action: "Accept",
        decisionDetail: "Geaccepteerd en afgesloten in de projectstatus van de backend.",
        mode: "real-backend",
        guidedSession: selectedGuidedSession,
        backendMessages: [acceptedMessage, truthResult.message, updateMessage, applyMessage].filter(Boolean),
        materializedTruthId: truthId,
        projectUpdateId,
        appliedProjectUpdateId,
      }));
      showSuccess("Beoordeling afgesloten in de projectstatus van de backend.");
    } catch (error) {
      showError(getUserFacingError(error, "De beoordeling kon niet in de projectstatus worden afgesloten."));
    } finally {
      setClosingReview(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="order-1">
        <PageHeader
          title="Te beoordelen"
          subtitle="Beoordeel voorstellen één voor één voordat ze onderdeel worden van de projectwaarheid."
        />
      </div>

      <details className="group order-4 rounded-xl border bg-card shadow-sm">
        <summary className="cursor-pointer list-none rounded-xl p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold">Proces, bewijs en beheer</p>
              <p className="text-sm text-muted-foreground">Open de flow, statussen, receipts, bulkacties en export wanneer je extra context nodig hebt.</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline">{items.length} zichtbaar</Badge>
              <Badge variant={pendingItems.length ? "default" : "secondary"}>{pendingItems.length} open</Badge>
              <span className="text-sm font-medium text-primary group-open:hidden">Openen</span>
              <span className="hidden text-sm font-medium text-primary group-open:inline">Sluiten</span>
            </div>
          </div>
        </summary>
        <div className="space-y-6 border-t p-4">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={exportVisibleReviews}>
              <ClipboardCopy size={14} className="mr-2" /> Zichtbare beoordelingen exporteren
            </Button>
            <Button size="sm" variant={bulkConfirm ? "destructive" : "outline"} disabled={actionInFlight || pendingItems.length === 0} onClick={acceptVisiblePending}>
              {bulkConfirm ? "Bulkacceptatie bevestigen" : "Zichtbare open items accepteren"}
            </Button>
          </div>

      {openedFromReviewItemRoute ? (
        <Card className="">
          <CardHeader>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">Geopend vanuit herstel van bewijs</Badge>
              <Badge variant="outline">Routecontext van beoordelingsitem</Badge>
            </div>
            <CardTitle className="mt-3 flex items-center gap-2">
              <Route size={18} /> Herstelcontext van beoordelingsitem
            </CardTitle>
            <CardDescription>
              Dit item in Beoordelingen is geopend vanuit een opgeslagen beslissingsbewijs. Bekijk de huidige status, het bewijsspoor en de volgende veilige actie voordat je een nieuwe beslissing toepast.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      <BuildLoopActionRail
        projectId={projectId}
        activeStep="review-queue"
        handoffCount={0}
        feedbackCount={isRealMode ? realReviews.data?.length ?? 0 : 0}
        reviewCount={items.length}
        truthCount={isRealMode ? realTruth.data?.length ?? 0 : truthItems.length}
        currentStateCount={isRealMode ? realCurrentState.data?.length ?? 0 : 0}
        title="Bewijs afsluiten in projectstatus"
        description="Beoordelingen is de poort: accepteer geïmporteerd bewijs, leg projectkennis vast, pas een projectupdate toe en vernieuw de Huidige toestand."
      />

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <div>
            <p className="font-semibold">Gegevensbron van Beoordelingen</p>
            <p className="text-muted-foreground">{isRealMode ? "In live modus worden beoordelingsbeslissingen naar de backend gestuurd en wordt de lijst opnieuw geladen." : "Lokale modus: beoordelingsbeslissingen blijven in de opslag van je browser."}</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={isRealMode ? "default" : "outline"}>{isRealMode ? "Live gegevens" : "Lokale modus"}</Badge>
            {isRealMode ? <Button size="sm" variant="outline" onClick={() => realReviews.reload()}>Opnieuw laden</Button> : null}
          </div>
        </CardContent>
      </Card>

      {isRealMode && realReviews.isLoading ? (
        <Card><CardContent className="p-4 text-sm text-muted-foreground">Beoordelingen laden...</CardContent></Card>
      ) : null}
      {isRealMode && realReviews.error ? (
        <Card className="border-destructive"><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-destructive"><span>Beoordelingen konden niet worden geladen: {realReviews.error.message}</span><Button size="sm" variant="outline" onClick={() => realReviews.reload()}>Opnieuw proberen</Button></CardContent></Card>
      ) : null}

      {bulkConfirm ? (
        <Card className="bg-warning/10">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle size={18} />
              Bulkacceptatie wacht op bevestiging
            </CardTitle>
            <CardDescription>
              Als je opnieuw op Zichtbare open items accepteren drukt, wordt elk zichtbaar openstaand beoordelingsitem in het huidige filter goedgekeurd.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm md:grid-cols-3">
            <div className="pb-tile p-3">
              <p className="text-xs text-muted-foreground">Zichtbaar openstaand</p>
              <p className="text-2xl font-semibold">{pendingItems.length}</p>
            </div>
            <div className="pb-tile p-3">
              <p className="text-xs text-muted-foreground">Opslagmodus</p>
              <p className="font-semibold">{isRealMode ? "live gegevens van de backend" : "lokaal in de browser"}</p>
            </div>
            <div className="pb-tile p-3">
              <p className="text-xs text-muted-foreground">Veiligere optie</p>
              <p className="font-semibold">Kies één item en bekijk eerst de impact van de actie.</p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <ReviewApprovalStateGuide title="Legenda van goedkeuringsstatus" pendingDescription="Conceptsuggestie. Het is nog geen vastgestelde projectkennis." />

      <Card className="">
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle>Live afsluiten van beoordeling</CardTitle>
              <CardDescription>
                Koppeling in live modus: accepteer de gekozen beoordeling, leg vastgestelde projectkennis vast, bereid een projectupdate voor of pas die toe en genereer daarna de huidige toestand opnieuw.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant={isRealMode ? "default" : "outline"}>{isRealMode ? "Live gegevens" : "Lokale modus"}</Badge>
              {isRealMode ? <Button size="sm" variant="outline" onClick={() => realTruth.reload()}>Afsluitstatus opnieuw laden</Button> : null}
              {isRealMode ? (
                <Button size="sm" disabled={!canCloseSelectedReview || closingReview} onClick={closeSelectedReviewIntoState}>
                  {closingReview ? "Bezig met afsluiten…" : "Gekozen beoordeling accepteren en afsluiten"}
                </Button>
              ) : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {!isRealMode ? (
            <div className="rounded-lg border border-dashed bg-muted/20 p-4 text-muted-foreground">
              De lokale modus gebruikt nog het register in de browser. Zet VITE_PROJECTBRAIN_CLIENT_MODE=real om geïmporteerde beoordelingen af te sluiten in de projectkennis van de backend en de huidige toestand.
            </div>
          ) : (
            <>
              <div className="grid gap-2 md:grid-cols-4">
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Vastgestelde projectkennis</p><p className="text-2xl font-semibold">{realTruth.data?.length ?? 0}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Projectupdates</p><p className="text-2xl font-semibold">{realUpdates.data?.length ?? 0}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Logboek</p><p className="text-2xl font-semibold">{realOperatingLog.data?.length ?? 0}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Huidige toestand</p><p className="text-2xl font-semibold">{realCurrentState.data?.length ?? 0}</p></div>
              </div>
              <div className="pb-tile p-3 text-muted-foreground">
                Gekozen beoordeling: <span className="font-medium text-foreground">{selectedItem?.title ?? "none"}</span>. Deze actie is een expliciete goedkeuring door de beoordelaar; Codex-uitvoer wordt pas na beoordeling vastgestelde projectkennis.
              </div>
              {lastClosureResult ? (
                <div className="pb-tile p-3 text-info">
                  {lastClosureResult}
                </div>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      {hiddenSmokeItemCount ? (
        <Card className="border-dashed bg-transparent shadow-none">
          <CardContent className="flex flex-col gap-2 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold">Releaselijst is gefilterd</p>
              <p className="text-muted-foreground">{hiddenSmokeItemCount} interne {hiddenSmokeItemCount === 1 ? "controle-item" : "controle-items"} verborgen voor de normale beoordelingsflow.</p>
            </div>
            <Badge variant="outline">intern bewijs bewaard</Badge>
          </CardContent>
        </Card>
      ) : null}

      {selectedItem ? (
        <Card className="">
          <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-semibold">Huidige beoordeling</p>
              <p className="truncate text-sm text-muted-foreground">{selectedItem.title}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant={itemDecisionStatus(selectedItem) === "pending" ? "outline" : "secondary"}>
                Huidige status: {itemDecisionStatus(selectedItem)}
              </Badge>
              <Badge variant={itemDecisionStatus(selectedItem) === "pending" ? "destructive" : "secondary"}>
                Poort naar projectkennis: {itemDecisionStatus(selectedItem) === "pending" ? "nog geen projectkennis" : "kan projectkennis bijwerken"}
              </Badge>
              <Button size="sm" variant="outline" onClick={() => document.getElementById("review-action-panel")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
                Impact van beoordelingsactie
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {latestSavedDecisionReceipt && latestSavedDecisionReceiptHistoryRoute ? (
        <Card className="">
          <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">Laatste beslissing opgeslagen</Badge>
                <Badge variant={latestSavedDecisionReceipt.mode === "real-backend" ? "default" : "outline"}>
                  {latestSavedDecisionReceipt.mode === "real-backend" ? "opgeslagen in backend" : "lokale modus"}
                </Badge>
                <Badge variant="outline">{latestSavedDecisionReceipt.statusLabel}</Badge>
              </div>
              <p className="mt-2 truncate text-sm font-semibold">{latestSavedDecisionReceipt.summary}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Herstelpunt: voor deze beslissing in Beoordelingen is al een bewijs opgeslagen, zodat je het bewijsspoor opnieuw kunt openen of terug kunt naar het oorspronkelijke beoordelingsitem.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button size="sm" onClick={() => navigate(latestSavedDecisionReceiptHistoryRoute)}>
                <History size={14} className="mr-2" /> Opgeslagen bewijs openen
              </Button>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/review-queue?reviewItemId=${encodeURIComponent(latestSavedDecisionReceipt.reviewItemId)}`)}>
                <Route size={14} className="mr-2" /> Beoordelingsitem
              </Button>
              <Button size="sm" variant="ghost" onClick={() => navigate(`/projects/${projectId}/workspace`)}>
                Werkruimte
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {lastDecisionReceipt ? (
        <Card className="" aria-live="polite">
          <CardHeader>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck size={18} />
                  Beslissingsbewijs
                </CardTitle>
                <CardDescription>
                  Wat er veranderde na de laatste beslissing in Beoordelingen, waar het bewijs staat en wat je hierna doet.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">{lastDecisionReceipt.statusLabel}</Badge>
                <Badge variant={lastDecisionReceipt.mode === "real-backend" ? "default" : "outline"}>
                  {lastDecisionReceipt.mode === "real-backend" ? "opgeslagen in backend" : "lokale modus"}
                </Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="grid gap-2 md:grid-cols-3">
              <div className="pb-tile p-3">
                <p className="text-xs text-muted-foreground">Beslissing</p>
                <p className="font-semibold">{lastDecisionReceipt.summary}</p>
              </div>
              <div className="pb-tile p-3">
                <p className="text-xs text-muted-foreground">Zekerheid</p>
                <p className="font-semibold">{lastDecisionReceipt.confidenceLabel}</p>
              </div>
              <div className="pb-tile p-3">
                <p className="text-xs text-muted-foreground">Betrokken gebieden</p>
                <p className="font-semibold">{lastDecisionReceipt.affectedAreas.join(", ")}</p>
              </div>
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              <div className="pb-tile p-3">
                <p className="font-medium">Wat is er veranderd</p>
                <ul className="mt-2 space-y-1 text-xs leading-5 text-muted-foreground">
                  {lastDecisionReceipt.stateDelta.map((item) => <li key={item}>- {item}</li>)}
                </ul>
              </div>
              <div className="pb-tile p-3">
                <p className="font-medium">Bewijsspoor</p>
                <ul className="mt-2 space-y-1 text-xs leading-5 text-muted-foreground">
                  {lastDecisionReceipt.proofTrail.map((item) => <li key={item}>- {item}</li>)}
                </ul>
              </div>
            </div>
            <div className="pb-tile p-3">
              <p className="font-medium">Volgende veilige actie</p>
              <p className="mt-1 text-muted-foreground">{lastDecisionReceipt.nextStep}</p>
              <p className="mt-2 text-xs text-muted-foreground">{lastDecisionReceipt.riskNote}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {lastDecisionReceiptHistoryRoute ? (
                <Button size="sm" onClick={() => navigate(lastDecisionReceiptHistoryRoute)}>
                  <History size={14} className="mr-2" /> Opgeslagen bewijs openen
                </Button>
              ) : null}
              {lastDecisionReceipt.routes.filter((route) => route.route !== lastDecisionReceiptHistoryRoute).map((route) => (
                <Button key={`${route.intent}-${route.route}`} size="sm" variant={route.intent === "continue" ? "default" : "outline"} onClick={() => navigate(route.route)}>
                  {route.label}
                </Button>
              ))}
              <Button size="sm" variant="outline" onClick={copyDecisionReceipt}>
                <ClipboardCopy size={14} className="mr-2" /> Bewijs kopiëren
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {selectedGuidedSession ? (
        <Card className="">
          <CardHeader>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <History size={18} />
                  Begeleide bewijsopvolging
                </CardTitle>
                <CardDescription>
                  Dit beoordelingsitem is doorgestuurd vanuit de Projectgeschiedenis. Handel het hier af en ga daarna terug naar het bewijsspoor of de werkruimte zonder context te verliezen.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">{guidedSessionClosureLabels[selectedGuidedSession.closureState ?? "needs-review"]}</Badge>
                {selectedGuidedSessionRoutingState ? (
                  <Badge variant={selectedGuidedSessionRoutingState === "review-follow-up" ? "default" : "outline"}>
                    {guidedSessionRoutingLabels[selectedGuidedSessionRoutingState]}
                  </Badge>
                ) : null}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="grid gap-2 md:grid-cols-3">
              <div className="pb-tile p-3">
                <p className="text-xs text-muted-foreground">Bronsessie</p>
                <p className="truncate font-semibold">{selectedGuidedSession.title}</p>
              </div>
              <div className="pb-tile p-3">
                <p className="text-xs text-muted-foreground">Checklist</p>
                <p className="font-semibold">{selectedGuidedSession.completedChecklistIds.length}/{selectedGuidedSession.checklist.length} voltooid</p>
              </div>
              <div className="pb-tile p-3">
                <p className="text-xs text-muted-foreground">Gerouteerd op</p>
                <p className="font-semibold">{selectedGuidedSession.routedAt ? new Date(selectedGuidedSession.routedAt).toLocaleString() : "Nog niet gerouteerd"}</p>
              </div>
            </div>
            <div className="pb-tile p-3">
              <p className="text-xs font-medium text-muted-foreground">Bewijsnotitie</p>
              <p className="mt-1 leading-6">{selectedGuidedSession.evidenceNote}</p>
            </div>
            {selectedGuidedSession.closureNote || selectedGuidedSession.routingNote ? (
              <div className="pb-tile p-3">
                <p className="text-xs font-medium text-muted-foreground">Afsluit- en routeringsnotitie</p>
                <p className="mt-1 leading-6">{selectedGuidedSession.closureNote || selectedGuidedSession.routingNote}</p>
              </div>
            ) : null}
            {lastGuidedFollowUpResult ? (
              <div className="pb-tile p-3 text-info">
                {lastGuidedFollowUpResult}
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => navigate(guidedSessionHistoryLink(projectId, selectedGuidedSession.id))}>
                <ExternalLink size={14} className="mr-2" /> Bewijs openen in Geschiedenis
              </Button>
              <Button size="sm" variant="outline" onClick={() => navigate(selectedGuidedSession.route || `/projects/${projectId}/workspace`)}>
                <Route size={14} className="mr-2" /> Bronroute openen
              </Button>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/workspace`)}>
                Terug naar Werkruimte
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card className="">
        <CardHeader>
          <CardTitle>{moduleExplanation.title}</CardTitle>
          <CardDescription>
            Gebruik dit wanneer {moduleExplanation.useWhen} Resultaat: {moduleExplanation.outputs} Volgende stap: {moduleExplanation.nextStep}
          </CardDescription>
        </CardHeader>
      </Card>

      <Card className="bg-warning/10">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck size={18} />
            Beoordelen vóór projectkennis
          </CardTitle>
          <CardDescription>AI-uitvoer kan suggesties doen, maar alleen geaccepteerde, bewerkte, samengevoegde of omgezette beoordelingsitems werken ProjectBrain bij.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-7">
          <div className="pb-tile p-3">
            <p className="text-xs text-muted-foreground">Openstaande suggesties</p>
            <p className="text-2xl font-semibold">{pendingItems.length}</p>
          </div>
          <div className="pb-tile p-3">
            <p className="text-xs text-muted-foreground">Critical</p>
            <p className="text-2xl font-semibold">{items.filter((item) => item.priority === "critical").length}</p>
          </div>
          <div className="pb-tile p-3">
            <p className="text-xs text-muted-foreground">Controle nodig</p>
            <p className="text-2xl font-semibold">{pendingItems.filter((item) => item.verificationState !== "verified").length}</p>
          </div>
          <div className="pb-tile p-3">
            <p className="text-xs text-muted-foreground">Beheercategorieën</p>
            <div className="mt-2 flex flex-wrap gap-1">{categories.map((category) => <Badge key={category} variant="secondary">{category}</Badge>)}</div>
          </div>
          <div className="pb-tile p-3">
            <p className="text-xs text-muted-foreground">Gekoppelde vastleggingen</p>
            <p className="text-2xl font-semibold">{captureItems.filter((item) => item.projectId === projectId && item.flowState === "sent_to_review").length}</p>
          </div>
          <div className="pb-tile p-3">
            <p className="text-xs text-muted-foreground">Logboek</p>
            <p className="text-2xl font-semibold">{operatingLog.length}</p>
          </div>
          <div className="pb-tile p-3">
            <p className="text-xs text-muted-foreground">Vastgestelde projectkennis</p>
            <p className="text-2xl font-semibold">{truthItems.length}</p>
          </div>
        </CardContent>
      </Card>

        </div>
      </details>

      <div className="order-2 flex h-auto flex-col gap-2 rounded-xl border bg-card p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <div>
          <p className="text-sm font-semibold">Beoordelingswerk</p>
          <p className="text-xs text-muted-foreground">{pendingItems.length} van {items.length} zichtbare items wachten op een beslissing.</p>
        </div>
        <div className="flex max-w-full flex-nowrap justify-start gap-1 overflow-x-auto rounded-md bg-muted p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filter de reviewlijst op prioriteit">
        {priorities.map((item) => (
          <Button key={item} type="button" size="sm" variant={priority === item ? "default" : "ghost"} className="capitalize" aria-pressed={priority === item} onClick={() => setPriority(item)}>
            {priorityLabels[item]}
          </Button>
        ))}
        </div>
      </div>

      {markdownPreview ? (
        <div className="order-4">
          <Card>
            <CardHeader>
              <CardTitle>Voorbeeld van reviewexport</CardTitle>
              <CardDescription>Markdownoverzicht van de huidige selectie.</CardDescription>
            </CardHeader>
            <CardContent>
              <pre className="pb-tile max-h-72 overflow-auto whitespace-pre-wrap p-3 text-xs text-muted-foreground">{markdownPreview}</pre>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <div className="order-3 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-4">
          {(!isRealMode || (!realReviews.isLoading && !realReviews.error)) && items.length === 0 ? (
            <Card><CardContent className="p-6 text-sm text-muted-foreground">Geen beoordelingen gevonden. Pas het prioriteitsfilter aan of voeg nieuw bewijs toe via Vastleggen.</CardContent></Card>
          ) : null}
          {items.map((item) => (
            <Card
              key={item.id}
              role="button"
              tabIndex={0}
              aria-pressed={item.id === selectedItem?.id}
              className={item.id === selectedItem?.id ? "cursor-pointer border-primary bg-primary/[0.03]" : "cursor-pointer transition-colors hover:border-primary/50"}
              onClick={() => selectReviewItem(item.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  selectReviewItem(item.id);
                }
              }}
            >
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">{item.title}</CardTitle>
                    <CardDescription>{item.type} · bron: {item.source}</CardDescription>
                  </div>
                    <div className="flex flex-wrap gap-2 sm:justify-end">
                      {(item as RuntimeReviewItem & { blueprint?: unknown }).blueprint ? <Badge variant="secondary">Blueprint</Badge> : null}
                      <Badge variant="outline">{item.confidence}% zekerheid</Badge>
                      <Badge variant={item.priority === "critical" ? "destructive" : "outline"}>{item.priority}</Badge>
                    </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="line-clamp-2 text-sm text-muted-foreground">{item.description}</p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant={itemDecisionStatus(item) === "pending" ? "default" : "secondary"}>{reviewStatusLabel(itemDecisionStatus(item))}</Badge>
                  <span>{valueLabel(item.evidenceStrength)} bewijs</span>
                  <span aria-hidden="true">·</span>
                  <span>{valueLabel(item.verificationState)}</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="order-first h-fit lg:order-none lg:sticky lg:top-24">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <GitMerge size={18} />
              Beoordelingsbeslissing
            </CardTitle>
            <CardDescription>Controleer het voorstel en pas daarna bewust één beslissing toe.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {selectedItem ? (
              <>
                <div>
                  <p className="text-sm font-semibold">{selectedItem.title}</p>
                  <p className="text-sm text-muted-foreground">{selectedItem.description}</p>
                </div>
                {selectedReviewIsFinal ? (
                  <div className="pb-tile p-3 text-sm">
                    <p className="font-medium">Definitieve beslissing: {reviewStatusLabel(selectedDecisionStatus)}</p>
                    <p className="mt-1 text-muted-foreground">Dit item is alleen-lezen; een definitieve beslissing kan niet worden overschreven.</p>
                  </div>
                ) : null}
                {selectedGuidedSession ? (
                  <div className="pb-tile p-3 text-sm">
                    <p className="font-medium">Bron van begeleid bewijs</p>
                    <p className="mt-1 text-muted-foreground">
                      Vervolg op {selectedGuidedSession.title}. Accepteren, samenvoegen of omzetten neemt het bewijs op; afwijzen bewaart het alleen voor audit.
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => navigate(guidedSessionHistoryLink(projectId, selectedGuidedSession.id))}>
                        <History size={14} className="mr-2" /> Bewijs in geschiedenis
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => navigate(selectedGuidedSession.route || `/projects/${projectId}/workspace`)}>
                        <Route size={14} className="mr-2" /> Bron openen
                      </Button>
                    </div>
                  </div>
                ) : null}
                {selectedActionClarity.length && activeActionClarity ? (
                  <ReviewActionPanel
                    actionClarity={selectedActionClarity}
                    activeActionClarity={activeActionClarity}
                    actionInFlight={actionInFlight}
                    isRealMode={isRealMode}
                    selectedAction={selectedReviewAction}
                    selectedReviewIsFinal={selectedReviewIsFinal}
                    onApply={() => action(selectedReviewAction)}
                    onOpenHistory={() => navigate(`/projects/${projectId}/history`)}
                    onSelectAction={setSelectedReviewAction}
                  />
                ) : null}
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="pb-tile p-2"><p className="text-xs text-muted-foreground">Prioriteit</p><p>{priorityLabels[selectedItem.priority as (typeof priorities)[number]] ?? selectedItem.priority}</p></div>
                  <div className="pb-tile p-2"><p className="text-xs text-muted-foreground">Zekerheid</p><p>{selectedItem.confidence}%</p></div>
                  <div className="pb-tile p-2"><p className="text-xs text-muted-foreground">Bewijs</p><p>{valueLabel(selectedItem.evidenceStrength)}</p></div>
                  <div className="pb-tile p-2"><p className="text-xs text-muted-foreground">Verificatie</p><p>{valueLabel(selectedItem.verificationState)}</p></div>
                  <div className="pb-tile p-2"><p className="text-xs text-muted-foreground">Bron</p><p>{selectedItem.source}</p></div>
                  <div className="pb-tile p-2"><p className="text-xs text-muted-foreground">Contextpakket</p><p>{selectedBlueprint?.contextPackId ?? selectedItem.linkedContextPackId ?? "cp-widefrog-core"}</p></div>
                </div>
                {selectedItem.source === "initiative_center" ? (
                  <div className="pb-tile p-3 text-sm">
                    <p className="font-medium">Beoordeling gekoppeld aan opdracht</p>
                    <p className="mt-1 text-muted-foreground">Als je deze kandidaat accepteert, kan die in de Functiekaart worden opgenomen en teruggekoppeld aan de bijbehorende roadmap-opdracht.</p>
                  </div>
                ) : null}
                {selectedBlueprint ? (
                  <div className="pb-tile p-3 text-sm">
                    <p className="font-medium">Beoordeling gekoppeld aan Blauwdruk</p>
                    <p className="mt-1 text-muted-foreground">Accepteren of afwijzen wordt teruggesynchroniseerd naar het knooppunt in Blauwdruk en kan afhankelijke documenten als verouderd markeren.</p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <div><p className="text-xs text-muted-foreground">Grafiek</p><p className="truncate">{selectedBlueprint.graphId ?? "unknown"}</p></div>
                      <div><p className="text-xs text-muted-foreground">Knooppunt</p><p className="truncate">{selectedBlueprint.nodeId ?? "unknown"}</p></div>
                      <div className="sm:col-span-2"><p className="text-xs text-muted-foreground">Repositorypad</p><p className="break-all">{selectedBlueprint.outputPath ?? "niet ingesteld"}</p></div>
                    </div>
                  </div>
                ) : null}
                {lastActionResult?.initiativeSync ? (
                  <div className="pb-tile p-3 text-sm">
                    <div className="flex items-center gap-2 font-medium"><GitBranch size={14} /> Resultaat van opdrachtsynchronisatie</div>
                    <p className="mt-1 text-muted-foreground">{lastActionResult.initiativeSync.message}</p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <div><p className="text-xs text-muted-foreground">Functie</p><p className="truncate">{lastActionResult.initiativeSync.featureId ?? "niet vastgelegd"}</p></div>
                      <div><p className="text-xs text-muted-foreground">Vastgestelde projectkennis</p><p className="truncate">{lastActionResult.initiativeSync.acceptedTruthId ?? "niet gemaakt"}</p></div>
                    </div>
                    {lastActionResult.initiativeSync.featureId ? (
                      <Button size="sm" variant="outline" className="mt-3" onClick={() => navigate(`/projects/${projectId}/features?initiativeId=${lastActionResult.initiativeSync?.initiativeId ?? ""}`)}>Functies van opdracht openen</Button>
                    ) : null}
                  </div>
                ) : null}
                <div className="pb-tile p-3 text-sm">
                  <p className="font-medium">Bij acceptatie kan dit:</p>
                  <ul className="mt-2 space-y-1 text-xs leading-5 text-muted-foreground">
                    {selectedImpact.map((impact) => <li key={impact}>- {impact}</li>)}
                  </ul>
                </div>
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Bewerking voorbereiden</span>
                  <Textarea
                    value={draftEdit}
                    onChange={(event) => setDraftEdit(event.target.value)}
                    placeholder={selectedItem.description}
                    className="min-h-24"
                    disabled={selectedReviewIsFinal || actionInFlight}
                  />
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Doel voor samenvoegen</span>
                    <input
                      value={mergeTarget}
                      onChange={(event) => setMergeTarget(event.target.value)}
                      className="h-10 w-full rounded-md border bg-background px-3"
                      placeholder="Exact ID van bestaand item"
                      disabled={selectedReviewIsFinal || actionInFlight}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Omzetten naar</span>
                    <select
                      value={convertTarget}
                      onChange={(event) => setConvertTarget(event.target.value as typeof convertTarget)}
                      className="h-10 w-full rounded-md border bg-background px-3"
                      disabled={selectedReviewIsFinal || actionInFlight}
                    >
                      {convertTargets.map((target) => <option key={target}>{target}</option>)}
                    </select>
                  </label>
                </div>
                <div className="pb-tile p-3 text-sm">
                  <p className="font-medium">Voorbeeld van beslissing</p>
                  <p className="text-muted-foreground">{decisionState[selectedItem.id] ?? "Wacht op een beslissing."}</p>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Geen review geselecteerd.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default ReviewQueue;
