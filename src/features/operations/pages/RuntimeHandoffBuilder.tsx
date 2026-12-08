"use client";

import { useMemo, useState } from "react";
import { ClipboardCopy, FileText, PackagePlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { useProjectContextPackSelectionData } from "@/shared/hooks/useProjectData";
import { useOperationRuntime, type RuntimeHandoffBundle } from "../lib/operationRuntime";
import { showSuccess } from "@/utils/toast";

type RuntimeHandoffBuilderProps = {
  projectId?: string;
  compact?: boolean;
};

const targetLabels: Record<RuntimeHandoffBundle["target"], string> = {
  "context-pack": "Context Pack draft",
  "codex-task": "Codex Task handoff",
  "current-state": "Current State handoff",
};

const RuntimeHandoffBuilder = ({ projectId, compact = false }: RuntimeHandoffBuilderProps) => {
  const [target, setTarget] = useState<RuntimeHandoffBundle["target"]>("context-pack");
  const [title, setTitle] = useState("Workspace runtime handoff");
  const [selectedBundleId, setSelectedBundleId] = useState<string | undefined>();
  const [previewMarkdown, setPreviewMarkdown] = useState<string | undefined>();
  const selectionRequest = useMemo(() => ({
    mode: target === "codex-task" ? "codex" as const : target === "current-state" ? "validation" as const : "workspace" as const,
    intent: `${title}. Build a ${target} handoff from runtime truth, captures, pending reviews and operating history.`,
    maxPacks: 3,
  }), [target, title]);
  const selectionState = useProjectContextPackSelectionData(projectId, selectionRequest);
  const autoSelection = selectionState.data;

  const {
    captureItems,
    reviewItems,
    truthItems,
    handoffBundles,
    createHandoffBundle,
    addReviewItem,
  } = useOperationRuntime(projectId);

  const pendingReviews = reviewItems.filter((item) => !item.reviewStatus || item.reviewStatus === "pending");
  const latestBundle = handoffBundles.find((item) => item.id === selectedBundleId) ?? handoffBundles[0];
  const visibleBundles = compact ? handoffBundles.slice(0, 3) : handoffBundles;

  const createBundle = () => {
    const bundle = createHandoffBundle(target, title, autoSelection ? {
      primaryContextPackId: autoSelection.primaryContextPackId,
      selectedContextPackIds: autoSelection.selectedContextPackIds,
      decisionSummary: autoSelection.decisionSummary,
      candidateCount: autoSelection.candidates.length,
    } : undefined);
    if (!bundle) return;
    setSelectedBundleId(bundle.id);
    setPreviewMarkdown(bundle.markdown);
    showSuccess(`${targetLabels[target]} created from local runtime state`);
  };

  const copyLatest = async () => {
    if (!latestBundle) {
      showSuccess("Create a handoff bundle first");
      return;
    }
    setPreviewMarkdown(latestBundle.markdown);
    try {
      await navigator.clipboard?.writeText(latestBundle.markdown);
      showSuccess("Handoff markdown copied");
    } catch {
      showSuccess("Handoff markdown prepared below");
    }
  };

  const sendLatestToReview = () => {
    if (!latestBundle) {
      showSuccess("Create a handoff bundle first");
      return;
    }
    addReviewItem({
      type: "documentation update",
      title: `Review ${latestBundle.title}`,
      description: `Handoff bundle ${latestBundle.id} should be reviewed before it becomes approved context or documentation.`,
      source: `handoff:${latestBundle.target}`,
      priority: latestBundle.qualityScore < 70 ? "important" : "normal",
      confidence: latestBundle.qualityScore,
      evidenceStrength: latestBundle.sourceTruthItemIds.length ? "strong" : "medium",
      suggestedAction: "Review bundle completeness, then include approved sections in a Context Pack or Codex Task.",
    });
    showSuccess("Handoff bundle sent to Review Queue");
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <PackagePlus size={18} />
              Runtime Handoff Builder
            </CardTitle>
            <CardDescription>
              Builds a context-ready handoff from accepted truth, pending reviews, captures and operating history.
            </CardDescription>
          </div>
          <Badge variant="outline">{handoffBundles.length} bundle(s)</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 text-sm">
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Accepted truth</p><p className="text-2xl font-semibold">{truthItems.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Pending reviews</p><p className="text-2xl font-semibold">{pendingReviews.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Captures</p><p className="text-2xl font-semibold">{captureItems.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Quality base</p><p className="text-2xl font-semibold">{truthItems.length ? "Ready" : "Draft"}</p></div>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_220px]">
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="h-10 rounded-md border bg-background px-3 text-sm"
            placeholder="Handoff title"
          />
          <select
            value={target}
            onChange={(event) => setTarget(event.target.value as RuntimeHandoffBundle["target"])}
            className="h-10 rounded-md border bg-background px-3 text-sm"
          >
            {Object.entries(targetLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>

        <div className="rounded-md border border-primary/30 bg-primary/5 p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">Automatic context attached</p>
            <Badge variant="outline">{selectionState.isLoading ? "scoring" : `${autoSelection?.candidates.length ?? 0} candidate(s)`}</Badge>
          </div>
          <p className="mt-1 text-muted-foreground">
            Primary pack: <span className="font-medium text-foreground">{autoSelection?.primaryContextPackId ?? "none"}</span>
          </p>
          {autoSelection?.decisionSummary ? <p className="mt-1 text-muted-foreground">{autoSelection.decisionSummary}</p> : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={createBundle}>
            <FileText size={14} className="mr-2" />
            Create handoff bundle
          </Button>
          <Button size="sm" variant="outline" onClick={copyLatest}>
            <ClipboardCopy size={14} className="mr-2" />
            Copy latest markdown
          </Button>
          <Button size="sm" variant="outline" onClick={sendLatestToReview}>
            Send latest to Review Queue
          </Button>
        </div>

        {visibleBundles.length ? (
          <div className="space-y-2">
            {visibleBundles.map((bundle) => (
              <button
                key={bundle.id}
                type="button"
                onClick={() => {
                  setSelectedBundleId(bundle.id);
                  setPreviewMarkdown(bundle.markdown);
                }}
                className={`w-full rounded-md border p-3 text-left text-sm transition hover:bg-muted/40 ${bundle.id === latestBundle?.id ? "border-primary" : ""}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-semibold">{bundle.title}</p>
                  <div className="flex flex-wrap gap-1">
                    <Badge>{bundle.target}</Badge>
                    <Badge variant="outline">{bundle.qualityScore}% quality</Badge>
                    {bundle.contextSelection?.primaryContextPackId ? <Badge variant="secondary">{bundle.contextSelection.primaryContextPackId}</Badge> : null}
                  </div>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Truth: {bundle.sourceTruthItemIds.length} · Reviews: {bundle.sourceReviewItemIds.length} · Captures: {bundle.sourceCaptureItemIds.length}
                </p>
              </button>
            ))}
          </div>
        ) : (
          <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
            No handoff bundles yet. Accept review items into local truth, then create a context or Codex handoff.
          </div>
        )}

        {previewMarkdown && !compact ? (
          <div className="rounded-md border bg-muted/30 p-3 text-sm">
            <p className="font-medium">Handoff markdown preview</p>
            <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap text-xs text-muted-foreground">{previewMarkdown}</pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeHandoffBuilder;
