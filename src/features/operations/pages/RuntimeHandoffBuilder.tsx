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
  "context-pack": "Concept van contextpakket",
  "codex-task": "Overdracht van Codex-taak",
  "current-state": "Overdracht van Huidige toestand",
};

const RuntimeHandoffBuilder = ({ projectId, compact = false }: RuntimeHandoffBuilderProps) => {
  const [target, setTarget] = useState<RuntimeHandoffBundle["target"]>("context-pack");
  const [title, setTitle] = useState("Overdracht van werkruimte");
  const [selectedBundleId, setSelectedBundleId] = useState<string | undefined>();
  const [previewMarkdown, setPreviewMarkdown] = useState<string | undefined>();
  const selectionRequest = useMemo(() => ({
    mode: target === "codex-task" ? "codex" as const : target === "current-state" ? "validation" as const : "workspace" as const,
    intent: `${title}. Bouw een ${target} overdracht op basis van vastgestelde projectkennis, vastleggingen, openstaande beoordelingen en logboekgeschiedenis.`,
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
    showSuccess(`${targetLabels[target]} gemaakt vanuit lokale toestand`);
  };

  const copyLatest = async () => {
    if (!latestBundle) {
      showSuccess("Maak eerst een overdrachtsbundel");
      return;
    }
    setPreviewMarkdown(latestBundle.markdown);
    try {
      await navigator.clipboard?.writeText(latestBundle.markdown);
      showSuccess("Markdown van overdracht gekopieerd");
    } catch {
      showSuccess("Markdown van overdracht hieronder voorbereid");
    }
  };

  const sendLatestToReview = () => {
    if (!latestBundle) {
      showSuccess("Maak eerst een overdrachtsbundel");
      return;
    }
    addReviewItem({
      type: "documentation update",
      title: `Review ${latestBundle.title}`,
      description: `Overdrachtsbundel ${latestBundle.id} moet worden beoordeeld voordat het goedgekeurde context of documentatie wordt.`,
      source: `handoff:${latestBundle.target}`,
      priority: latestBundle.qualityScore < 70 ? "important" : "normal",
      confidence: latestBundle.qualityScore,
      evidenceStrength: latestBundle.sourceTruthItemIds.length ? "strong" : "medium",
      suggestedAction: "Controleer of de bundel compleet is en neem goedgekeurde delen op in een contextpakket of Codex-taak.",
    });
    showSuccess("Overdrachtsbundel naar Beoordelingen gestuurd");
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <PackagePlus size={18} />
              Overdrachtsbouwer
            </CardTitle>
            <CardDescription>
              Bouwt een overdracht met context uit vastgestelde projectkennis, openstaande beoordelingen, vastleggingen en logboekgeschiedenis.
            </CardDescription>
          </div>
          <Badge variant="outline">{handoffBundles.length} {handoffBundles.length === 1 ? "bundel" : "bundels"}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 text-sm">
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Vastgestelde projectkennis</p><p className="text-2xl font-semibold">{truthItems.length}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Openstaande beoordelingen</p><p className="text-2xl font-semibold">{pendingReviews.length}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Vastleggingen</p><p className="text-2xl font-semibold">{captureItems.length}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Kwaliteitsbasis</p><p className="text-2xl font-semibold">{truthItems.length ? "Klaar" : "Draft"}</p></div>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_220px]">
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="h-10 rounded-md border bg-background px-3 text-sm"
            placeholder="Titel van overdracht"
          />
          <select
            value={target}
            onChange={(event) => setTarget(event.target.value as RuntimeHandoffBundle["target"])}
            className="h-10 rounded-md border bg-background px-3 text-sm"
          >
            {Object.entries(targetLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>

        <div className="pb-tile p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">Automatische context gekoppeld</p>
            <Badge variant="outline">{selectionState.isLoading ? "scoring" : `${autoSelection?.candidates.length ?? 0} ${(autoSelection?.candidates.length ?? 0) === 1 ? "candidate" : "candidates"}`}</Badge>
          </div>
          <p className="mt-1 text-muted-foreground">
            Primair pakket: <span className="font-medium text-foreground">{autoSelection?.primaryContextPackId ?? "none"}</span>
          </p>
          {autoSelection?.decisionSummary ? <p className="mt-1 text-muted-foreground">{autoSelection.decisionSummary}</p> : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={createBundle}>
            <FileText size={14} className="mr-2" />
            Overdrachtsbundel maken
          </Button>
          <Button size="sm" variant="outline" onClick={copyLatest}>
            <ClipboardCopy size={14} className="mr-2" />
            Laatste markdown kopiëren
          </Button>
          <Button size="sm" variant="outline" onClick={sendLatestToReview}>
            Laatste naar Beoordelingen sturen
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
                    <Badge variant="outline">{bundle.qualityScore}% kwaliteit</Badge>
                    {bundle.contextSelection?.primaryContextPackId ? <Badge variant="secondary">{bundle.contextSelection.primaryContextPackId}</Badge> : null}
                  </div>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Projectkennis: {bundle.sourceTruthItemIds.length} · Beoordelingen: {bundle.sourceReviewItemIds.length} · Vastleggingen: {bundle.sourceCaptureItemIds.length}
                </p>
              </button>
            ))}
          </div>
        ) : (
          <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
            Nog geen overdrachtsbundels. Accepteer beoordelingsitems als lokale projectkennis en maak daarna een context- of Codex-overdracht.
          </div>
        )}

        {previewMarkdown && !compact ? (
          <div className="pb-tile p-3 text-sm">
            <p className="font-medium">Markdown-voorbeeld van overdracht</p>
            <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap text-xs text-muted-foreground">{previewMarkdown}</pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeHandoffBuilder;
