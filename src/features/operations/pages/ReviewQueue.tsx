"use client";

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
      `Priority filter: ${priority}`,
      `Generated: ${new Date().toISOString()}`,
      ``,
      ...items.map((item) => `- [${item.priority}] ${item.title} (${item.type})\n  Source: ${item.source} | Confidence: ${item.confidence}% | Evidence: ${item.evidenceStrength} | Status: ${item.reviewStatus ?? "pending"}\n  ${item.description}`),
    ].join("\n");
    setMarkdownPreview(markdown);
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Review Queue markdown copied");
    } catch {
      showSuccess("Review Queue markdown prepared below");
    }
  };

  const copyDecisionReceipt = async () => {
    if (!lastDecisionReceipt) return;
    const markdown = formatReviewDecisionReceiptMarkdown(lastDecisionReceipt);
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Review decision receipt copied");
    } catch {
      setMarkdownPreview(markdown);
      showSuccess("Review decision receipt prepared below");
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
      showSuccess(`Confirm bulk accept for ${pending.length} visible pending item(s). Click again to apply.`);
      return;
    }
    if (isRealMode && projectId) {
      setActionInFlight(true);
      try {
        await Promise.all(pending.map((item) =>
          realClient.reviewQueue.acceptReviewItem(projectId, item.id, "Bulk accepted from visible Review Queue selection"),
        ));
        await realReviews.reload();
        setBulkConfirm(false);
        showSuccess(`${pending.length} visible review item(s) accepted through the backend`);
      } catch (error) {
        showError(error instanceof Error ? error.message : "The visible reviews could not all be accepted.");
      } finally {
        setActionInFlight(false);
      }
      return;
    }
    pending.forEach((item) => {
      if (projectId && (project?.starterReviewItems ?? []).some((starter) => starter.id === item.id)) {
        decideStarterReviewItem(projectId, item.id, "accepted", "Bulk accepted from visible Review Queue selection");
      } else {
        decideReviewItem(item.id, "accepted", "Bulk accepted from visible Review Queue selection");
      }
    });
    setBulkConfirm(false);
    showSuccess(`${pending.length} visible review item(s) accepted in local runtime`);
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
      closureNote: `Review Queue ${label.toLowerCase()}${extra}.`,
    });
    if (updated) {
      setLastGuidedFollowUpResult(
        `Guided evidence now ${guidedSessionClosureLabels[closureState].toLowerCase()} from this Review Queue follow-up.`,
      );
      return true;
    }
    return false;
  };

  const action = async (label: ReviewDecisionReceiptAction) => {
    if (!selectedItem) return;
    if (selectedReviewIsFinal) {
      showError(`This review already has the final status '${selectedDecisionStatus}'.`);
      return;
    }
    if (label === "Merge" && !mergeTarget.trim()) {
      showError("Enter the exact ID of an existing project entity before merging.");
      return;
    }
    const extra =
      label === "Edit" ? ` with edited draft: ${draftEdit || selectedItem.description}` :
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
            message: `Review item '${updated.id}' was edited. It remains pending until a final decision is applied.`,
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
        showError(error instanceof Error ? error.message : `${label} could not be persisted.`);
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
        backendMessages: syncedGuidedFollowUp ? [`Guided evidence follow-up updated from ${label}.`] : [],
      }));
      showSuccess(
        syncedGuidedFollowUp
          ? `${label} resolved the guided evidence follow-up and updated Project History`
          : `${label} persisted to the starter project review queue and operating log`,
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
      backendMessages: syncedGuidedFollowUp ? [`Guided evidence follow-up updated from ${label}.`] : [],
    }));
    showSuccess(`${label} persisted to shared local runtime state${["Accept", "Merge", "Convert"].includes(label) ? " and local truth ledger" : ""}`);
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
          "Accepted from RC closure flow before materializing accepted truth.",
        )).data;
        acceptedMessage = acceptResult.message;
      }

      const truthResult = (await realClient.runtimePersistence.materializeReviewItemAsTruth(projectId, selectedItem.id)).data;
      const truthId = truthResult.createdEntityId;
      let updateMessage = "No project update was created.";
      let applyMessage = "No project update was applied.";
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

      syncGuidedFollowUpAfterReviewAction("Accept", " through live closure");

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
        decisionDetail: "Accepted and closed into backend project state.",
        mode: "real-backend",
        guidedSession: selectedGuidedSession,
        backendMessages: [acceptedMessage, truthResult.message, updateMessage, applyMessage].filter(Boolean),
        materializedTruthId: truthId,
        projectUpdateId,
        appliedProjectUpdateId,
      }));
      showSuccess("Review closed into backend project state.");
    } catch (error) {
      showError(error instanceof Error ? error.message : "The review could not be closed into project state.");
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
              <ClipboardCopy size={14} className="mr-2" /> Zichtbare reviews exporteren
            </Button>
            <Button size="sm" variant={bulkConfirm ? "destructive" : "outline"} disabled={actionInFlight || pendingItems.length === 0} onClick={acceptVisiblePending}>
              {bulkConfirm ? "Bulkacceptatie bevestigen" : "Zichtbare open items accepteren"}
            </Button>
          </div>

      {openedFromReviewItemRoute ? (
        <Card className="border-l-4 border-l-emerald-500 bg-emerald-500/5">
          <CardHeader>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">Opened from receipt recovery</Badge>
              <Badge variant="outline">Review item route context</Badge>
            </div>
            <CardTitle className="mt-3 flex items-center gap-2">
              <Route size={18} /> Review item recovery context
            </CardTitle>
            <CardDescription>
              This Review Queue item was opened from a saved decision receipt. Inspect the current state, proof trail and next safe action before applying another decision.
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
        title="Close evidence into project state"
        description="Review Queue is the gate: accept imported evidence, materialize truth, apply a project update, and refresh Current State."
      />

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <div>
            <p className="font-semibold">Review Queue data source</p>
            <p className="text-muted-foreground">{isRealMode ? "Live data mode sends review decisions to the backend and reloads the queue." : "Local runtime mode: review decisions stay in browser storage."}</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={isRealMode ? "default" : "outline"}>{isRealMode ? "Live data" : "Local runtime"}</Badge>
            {isRealMode ? <Button size="sm" variant="outline" onClick={() => realReviews.reload()}>Reload</Button> : null}
          </div>
        </CardContent>
      </Card>

      {isRealMode && realReviews.isLoading ? (
        <Card><CardContent className="p-4 text-sm text-muted-foreground">Review Queue loading...</CardContent></Card>
      ) : null}
      {isRealMode && realReviews.error ? (
        <Card className="border-destructive"><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-destructive"><span>Review Queue could not be loaded: {realReviews.error.message}</span><Button size="sm" variant="outline" onClick={() => realReviews.reload()}>Try again</Button></CardContent></Card>
      ) : null}

      {bulkConfirm ? (
        <Card className="border-l-4 border-l-amber-500 bg-amber-500/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle size={18} />
              Bulk accept confirmation armed
            </CardTitle>
            <CardDescription>
              Pressing Accept visible pending again will approve every visible pending review item in the current filter.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm md:grid-cols-3">
            <div className="rounded-md border bg-background p-3">
              <p className="text-xs text-muted-foreground">Visible pending</p>
              <p className="text-2xl font-semibold">{pendingItems.length}</p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-xs text-muted-foreground">Persistence mode</p>
              <p className="font-semibold">{isRealMode ? "backend live data" : "browser-local runtime"}</p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-xs text-muted-foreground">Safer option</p>
              <p className="font-semibold">Select one item and review its action impact first.</p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <ReviewApprovalStateGuide title="Approval-state legend" pendingDescription="Draft suggestion. It is not project truth yet." />

      <Card className="border-l-4 border-l-emerald-500">
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle>Live review closure</CardTitle>
              <CardDescription>
                Real-mode bridge: accept the selected review, materialize accepted truth, prepare/apply a project update, then regenerate current state.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant={isRealMode ? "default" : "outline"}>{isRealMode ? "Live data" : "Local runtime"}</Badge>
              {isRealMode ? <Button size="sm" variant="outline" onClick={() => realTruth.reload()}>Reload closure state</Button> : null}
              {isRealMode ? (
                <Button size="sm" disabled={!canCloseSelectedReview || closingReview} onClick={closeSelectedReviewIntoState}>
                  {closingReview ? "Closing..." : "Accept + close selected review"}
                </Button>
              ) : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {!isRealMode ? (
            <div className="rounded-lg border border-dashed bg-muted/20 p-4 text-muted-foreground">
              Local runtime still uses the browser ledger. Switch `VITE_PROJECTBRAIN_CLIENT_MODE=real` to close imported reviews into backend truth and current state.
            </div>
          ) : (
            <>
              <div className="grid gap-2 md:grid-cols-4">
                <div className="rounded-md border bg-background p-3"><p className="text-xs text-muted-foreground">Accepted truth</p><p className="text-2xl font-semibold">{realTruth.data?.length ?? 0}</p></div>
                <div className="rounded-md border bg-background p-3"><p className="text-xs text-muted-foreground">Project updates</p><p className="text-2xl font-semibold">{realUpdates.data?.length ?? 0}</p></div>
                <div className="rounded-md border bg-background p-3"><p className="text-xs text-muted-foreground">Operating log</p><p className="text-2xl font-semibold">{realOperatingLog.data?.length ?? 0}</p></div>
                <div className="rounded-md border bg-background p-3"><p className="text-xs text-muted-foreground">Current state</p><p className="text-2xl font-semibold">{realCurrentState.data?.length ?? 0}</p></div>
              </div>
              <div className="rounded-lg border bg-muted/20 p-3 text-muted-foreground">
                Selected review: <span className="font-medium text-foreground">{selectedItem?.title ?? "none"}</span>. This action is explicit reviewer approval; Codex output still enters truth only after review.
              </div>
              {lastClosureResult ? (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-emerald-800">
                  {lastClosureResult}
                </div>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      {hiddenSmokeItemCount ? (
        <Card className="border-dashed bg-muted/20">
          <CardContent className="flex flex-col gap-2 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold">Release queue is filtered</p>
              <p className="text-muted-foreground">{hiddenSmokeItemCount} internal verification item(s) hidden from the normal reviewer flow.</p>
            </div>
            <Badge variant="outline">internal proof preserved</Badge>
          </CardContent>
        </Card>
      ) : null}

      {selectedItem ? (
        <Card className="border-l-4 border-l-primary bg-primary/5">
          <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-semibold">Current review</p>
              <p className="truncate text-sm text-muted-foreground">{selectedItem.title}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant={itemDecisionStatus(selectedItem) === "pending" ? "outline" : "secondary"}>
                Current state: {itemDecisionStatus(selectedItem)}
              </Badge>
              <Badge variant={itemDecisionStatus(selectedItem) === "pending" ? "destructive" : "secondary"}>
                Truth gate: {itemDecisionStatus(selectedItem) === "pending" ? "not truth yet" : "can update truth"}
              </Badge>
              <Button size="sm" variant="outline" onClick={() => document.getElementById("review-action-panel")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
                Review action impact
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {latestSavedDecisionReceipt && latestSavedDecisionReceiptHistoryRoute ? (
        <Card className="border-l-4 border-l-emerald-500 bg-emerald-500/5">
          <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">Last decision saved</Badge>
                <Badge variant={latestSavedDecisionReceipt.mode === "real-backend" ? "default" : "outline"}>
                  {latestSavedDecisionReceipt.mode === "real-backend" ? "backend persisted" : "local runtime"}
                </Badge>
                <Badge variant="outline">{latestSavedDecisionReceipt.statusLabel}</Badge>
              </div>
              <p className="mt-2 truncate text-sm font-semibold">{latestSavedDecisionReceipt.summary}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Recovery point: this Review Queue decision already has a saved receipt, so you can reopen the proof trail or return to the originating review item.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button size="sm" onClick={() => navigate(latestSavedDecisionReceiptHistoryRoute)}>
                <History size={14} className="mr-2" /> Open saved receipt
              </Button>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/review-queue?reviewItemId=${encodeURIComponent(latestSavedDecisionReceipt.reviewItemId)}`)}>
                <Route size={14} className="mr-2" /> Review item
              </Button>
              <Button size="sm" variant="ghost" onClick={() => navigate(`/projects/${projectId}/workspace`)}>
                Workspace
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {lastDecisionReceipt ? (
        <Card className="border-l-4 border-l-emerald-500 bg-emerald-500/5" aria-live="polite">
          <CardHeader>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck size={18} />
                  Decision receipt
                </CardTitle>
                <CardDescription>
                  What changed after the latest Review Queue decision, where the proof lives, and what to do next.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">{lastDecisionReceipt.statusLabel}</Badge>
                <Badge variant={lastDecisionReceipt.mode === "real-backend" ? "default" : "outline"}>
                  {lastDecisionReceipt.mode === "real-backend" ? "backend persisted" : "local runtime"}
                </Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="grid gap-2 md:grid-cols-3">
              <div className="rounded-md border bg-background p-3">
                <p className="text-xs text-muted-foreground">Decision</p>
                <p className="font-semibold">{lastDecisionReceipt.summary}</p>
              </div>
              <div className="rounded-md border bg-background p-3">
                <p className="text-xs text-muted-foreground">Confidence</p>
                <p className="font-semibold">{lastDecisionReceipt.confidenceLabel}</p>
              </div>
              <div className="rounded-md border bg-background p-3">
                <p className="text-xs text-muted-foreground">Affected areas</p>
                <p className="font-semibold">{lastDecisionReceipt.affectedAreas.join(", ")}</p>
              </div>
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              <div className="rounded-md border bg-background p-3">
                <p className="font-medium">What changed</p>
                <ul className="mt-2 space-y-1 text-xs leading-5 text-muted-foreground">
                  {lastDecisionReceipt.stateDelta.map((item) => <li key={item}>- {item}</li>)}
                </ul>
              </div>
              <div className="rounded-md border bg-background p-3">
                <p className="font-medium">Proof trail</p>
                <ul className="mt-2 space-y-1 text-xs leading-5 text-muted-foreground">
                  {lastDecisionReceipt.proofTrail.map((item) => <li key={item}>- {item}</li>)}
                </ul>
              </div>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="font-medium">Next safe action</p>
              <p className="mt-1 text-muted-foreground">{lastDecisionReceipt.nextStep}</p>
              <p className="mt-2 text-xs text-muted-foreground">{lastDecisionReceipt.riskNote}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {lastDecisionReceiptHistoryRoute ? (
                <Button size="sm" onClick={() => navigate(lastDecisionReceiptHistoryRoute)}>
                  <History size={14} className="mr-2" /> Open saved receipt
                </Button>
              ) : null}
              {lastDecisionReceipt.routes.filter((route) => route.route !== lastDecisionReceiptHistoryRoute).map((route) => (
                <Button key={`${route.intent}-${route.route}`} size="sm" variant={route.intent === "continue" ? "default" : "outline"} onClick={() => navigate(route.route)}>
                  {route.label}
                </Button>
              ))}
              <Button size="sm" variant="outline" onClick={copyDecisionReceipt}>
                <ClipboardCopy size={14} className="mr-2" /> Copy receipt
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {selectedGuidedSession ? (
        <Card className="border-l-4 border-l-sky-500 bg-sky-500/5">
          <CardHeader>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <History size={18} />
                  Guided evidence follow-up
                </CardTitle>
                <CardDescription>
                  This review item was routed from Project History. Resolve it here, then return to the evidence trail or workspace without losing context.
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
              <div className="rounded-md border bg-background p-3">
                <p className="text-xs text-muted-foreground">Source session</p>
                <p className="truncate font-semibold">{selectedGuidedSession.title}</p>
              </div>
              <div className="rounded-md border bg-background p-3">
                <p className="text-xs text-muted-foreground">Checklist</p>
                <p className="font-semibold">{selectedGuidedSession.completedChecklistIds.length}/{selectedGuidedSession.checklist.length} completed</p>
              </div>
              <div className="rounded-md border bg-background p-3">
                <p className="text-xs text-muted-foreground">Routed at</p>
                <p className="font-semibold">{selectedGuidedSession.routedAt ? new Date(selectedGuidedSession.routedAt).toLocaleString() : "Not routed yet"}</p>
              </div>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-xs font-medium text-muted-foreground">Evidence note</p>
              <p className="mt-1 leading-6">{selectedGuidedSession.evidenceNote}</p>
            </div>
            {selectedGuidedSession.closureNote || selectedGuidedSession.routingNote ? (
              <div className="rounded-md border bg-background p-3">
                <p className="text-xs font-medium text-muted-foreground">Closure and routing note</p>
                <p className="mt-1 leading-6">{selectedGuidedSession.closureNote || selectedGuidedSession.routingNote}</p>
              </div>
            ) : null}
            {lastGuidedFollowUpResult ? (
              <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3 text-emerald-800">
                {lastGuidedFollowUpResult}
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => navigate(guidedSessionHistoryLink(projectId, selectedGuidedSession.id))}>
                <ExternalLink size={14} className="mr-2" /> Open evidence in History
              </Button>
              <Button size="sm" variant="outline" onClick={() => navigate(selectedGuidedSession.route || `/projects/${projectId}/workspace`)}>
                <Route size={14} className="mr-2" /> Open source route
              </Button>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/workspace`)}>
                Return to Workspace
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card className="border-l-4 border-l-violet-500 bg-violet-50/40">
        <CardHeader>
          <CardTitle>{moduleExplanation.title}</CardTitle>
          <CardDescription>
            Use this when: {moduleExplanation.useWhen} Outputs: {moduleExplanation.outputs} Next step: {moduleExplanation.nextStep}
          </CardDescription>
        </CardHeader>
      </Card>

      <Card className="border-l-4 border-l-amber-500">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck size={18} />
            Review before truth
          </CardTitle>
          <CardDescription>AI output can suggest, but only accepted, edited, merged or converted review items update ProjectBrain.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-7">
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Pending suggestions</p>
            <p className="text-2xl font-semibold">{pendingItems.length}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Critical</p>
            <p className="text-2xl font-semibold">{items.filter((item) => item.priority === "critical").length}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Needs verification</p>
            <p className="text-2xl font-semibold">{pendingItems.filter((item) => item.verificationState !== "verified").length}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Governance categories</p>
            <div className="mt-2 flex flex-wrap gap-1">{categories.map((category) => <Badge key={category} variant="secondary">{category}</Badge>)}</div>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Capture links</p>
            <p className="text-2xl font-semibold">{captureItems.filter((item) => item.projectId === projectId && item.flowState === "sent_to_review").length}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Operating log</p>
            <p className="text-2xl font-semibold">{operatingLog.length}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Accepted truth</p>
            <p className="text-2xl font-semibold">{truthItems.length}</p>
          </div>
        </CardContent>
      </Card>

        </div>
      </details>

      <div className="order-2 flex h-auto flex-col gap-2 rounded-xl border bg-card p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <div>
          <p className="text-sm font-semibold">Reviewwerk</p>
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
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">{markdownPreview}</pre>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <div className="order-3 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-4">
          {(!isRealMode || (!realReviews.isLoading && !realReviews.error)) && items.length === 0 ? (
            <Card><CardContent className="p-6 text-sm text-muted-foreground">Geen reviews gevonden. Pas het prioriteitsfilter aan of voeg nieuw bewijs toe via het Capture Center.</CardContent></Card>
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
                    <div className="flex flex-wrap justify-end gap-2">
                      {(item as RuntimeReviewItem & { blueprint?: unknown }).blueprint ? <Badge variant="secondary">Blueprint</Badge> : null}
                      <Badge variant="outline">{item.confidence}% zeker</Badge>
                      <Badge variant={item.priority === "critical" ? "destructive" : "outline"}>{item.priority}</Badge>
                    </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="line-clamp-2 text-sm text-muted-foreground">{item.description}</p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant={itemDecisionStatus(item) === "pending" ? "default" : "secondary"}>{reviewStatusLabel(itemDecisionStatus(item))}</Badge>
                  <span>{item.evidenceStrength} bewijs</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.verificationState}</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="order-first h-fit border-l-4 border-l-primary lg:order-none lg:sticky lg:top-24">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <GitMerge size={18} />
              Reviewbeslissing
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
                  <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
                    <p className="font-medium">Definitieve beslissing: {reviewStatusLabel(selectedDecisionStatus)}</p>
                    <p className="mt-1 text-muted-foreground">Dit item is alleen-lezen; een definitieve beslissing kan niet worden overschreven.</p>
                  </div>
                ) : null}
                {selectedGuidedSession ? (
                  <div className="rounded-md border border-sky-500/30 bg-sky-500/5 p-3 text-sm">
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
                  <div className="rounded-md border p-2"><p className="text-xs text-muted-foreground">Prioriteit</p><p>{priorityLabels[selectedItem.priority as (typeof priorities)[number]] ?? selectedItem.priority}</p></div>
                  <div className="rounded-md border p-2"><p className="text-xs text-muted-foreground">Zekerheid</p><p>{selectedItem.confidence}%</p></div>
                  <div className="rounded-md border p-2"><p className="text-xs text-muted-foreground">Bewijs</p><p>{selectedItem.evidenceStrength}</p></div>
                  <div className="rounded-md border p-2"><p className="text-xs text-muted-foreground">Verificatie</p><p>{selectedItem.verificationState}</p></div>
                  <div className="rounded-md border p-2"><p className="text-xs text-muted-foreground">Bron</p><p>{selectedItem.source}</p></div>
                  <div className="rounded-md border p-2"><p className="text-xs text-muted-foreground">Contextpakket</p><p>{selectedBlueprint?.contextPackId ?? selectedItem.linkedContextPackId ?? "cp-widefrog-core"}</p></div>
                </div>
                {selectedItem.source === "initiative_center" ? (
                  <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
                    <p className="font-medium">Initiative-linked review</p>
                    <p className="mt-1 text-muted-foreground">Accepting this candidate can materialize it into the Feature Map and link it back to its roadmap initiative.</p>
                  </div>
                ) : null}
                {selectedBlueprint ? (
                  <div className="rounded-md border border-primary/30 bg-primary/5 p-3 text-sm">
                    <p className="font-medium">Blueprint-linked review</p>
                    <p className="mt-1 text-muted-foreground">Accept/reject syncs back to the Blueprint Engine node and can mark downstream docs stale.</p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <div><p className="text-xs text-muted-foreground">Graph</p><p className="truncate">{selectedBlueprint.graphId ?? "unknown"}</p></div>
                      <div><p className="text-xs text-muted-foreground">Node</p><p className="truncate">{selectedBlueprint.nodeId ?? "unknown"}</p></div>
                      <div className="sm:col-span-2"><p className="text-xs text-muted-foreground">Repo path</p><p className="break-all">{selectedBlueprint.outputPath ?? "not set"}</p></div>
                    </div>
                  </div>
                ) : null}
                {lastActionResult?.initiativeSync ? (
                  <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
                    <div className="flex items-center gap-2 font-medium"><GitBranch size={14} /> Initiative sync result</div>
                    <p className="mt-1 text-muted-foreground">{lastActionResult.initiativeSync.message}</p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <div><p className="text-xs text-muted-foreground">Feature</p><p className="truncate">{lastActionResult.initiativeSync.featureId ?? "not materialized"}</p></div>
                      <div><p className="text-xs text-muted-foreground">Accepted truth</p><p className="truncate">{lastActionResult.initiativeSync.acceptedTruthId ?? "not created"}</p></div>
                    </div>
                    {lastActionResult.initiativeSync.featureId ? (
                      <Button size="sm" variant="outline" className="mt-3" onClick={() => navigate(`/projects/${projectId}/features?initiativeId=${lastActionResult.initiativeSync?.initiativeId ?? ""}`)}>Open initiative features</Button>
                    ) : null}
                  </div>
                ) : null}
                <div className="rounded-md border bg-muted/30 p-3 text-sm">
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
                <div className="rounded-md border bg-muted/30 p-3 text-sm">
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
