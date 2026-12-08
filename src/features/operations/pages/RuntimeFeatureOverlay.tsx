"use client";

import { useMemo, useState } from "react";
import { ClipboardCopy, FileCheck2, GitBranchPlus, Layers3, RefreshCw } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { toast } from "sonner";
import { useOperationRuntime } from "@/features/operations/lib/operationRuntime";

type RuntimeFeatureOverlayProps = {
  projectId: string;
  compact?: boolean;
};

const writeClipboard = async (text: string) => {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  return false;
};

const targetLabels: Record<string, string> = {
  feature: "Feature candidate",
  bug: "Bug candidate",
  task: "Task candidate",
  decision: "Decision candidate",
  "memory-rule": "Memory rule",
  documentation: "Documentation update",
  knowledge: "Knowledge item",
  risk: "Risk item",
  assumption: "Assumption",
  "open-question": "Open question",
};

const RuntimeFeatureOverlay = ({ projectId, compact = false }: RuntimeFeatureOverlayProps) => {
  const runtime = useOperationRuntime(projectId);
  const [markdownPreview, setMarkdownPreview] = useState("");

  const featureUpdates = useMemo(
    () => runtime.projectUpdates.filter((item) => item.targetArea === "feature-map"),
    [runtime.projectUpdates],
  );

  const featureTruth = useMemo(
    () => runtime.truthItems.filter((item) => item.kind === "feature"),
    [runtime.truthItems],
  );

  const unappliedFeatureUpdates = featureUpdates.filter((item) => item.status !== "applied");
  const visibleUpdates = compact ? featureUpdates.slice(0, 4) : featureUpdates;

  const prepareFeatureUpdates = () => {
    const existingTruthIds = new Set(runtime.projectUpdates.map((item) => item.sourceTruthItemId));
    const created = featureTruth.filter((item) => !existingTruthIds.has(item.id));
    runtime.materializeAcceptedTruth();
    toast.success(
      created.length
        ? `${created.length} feature-map update(s) prepared from accepted truth.`
        : "No new feature accepted truth to prepare.",
    );
  };

  const applyFeatureUpdates = () => {
    if (!unappliedFeatureUpdates.length) {
      toast.info("No feature-map updates are waiting to be applied.");
      return;
    }
    unappliedFeatureUpdates.forEach((item) => runtime.applyProjectUpdate(item.id));
    toast.success(`${unappliedFeatureUpdates.length} feature-map update(s) marked applied.`);
  };

  const createFeatureHandoff = () => {
    if (!featureTruth.length) {
      toast.info("Accept a feature candidate in Review Queue before creating a feature handoff.");
      return;
    }
    const bundle = runtime.createCustomHandoffBundle({
      title: "Feature-map implementation handoff",
      target: "context-pack",
      sourceTruthItemIds: featureTruth.map((item) => item.id),
      sourceReviewItemIds: featureTruth.map((item) => item.sourceReviewItemId),
      markdown: [
        "# Feature-map Implementation Handoff",
        "",
        "Use this handoff to update the real Feature Map after review-approved changes.",
        "",
        "## Accepted feature truth",
        ...featureTruth.map((item) => `- ${item.title}: ${item.summary}`),
        "",
        "## Ready feature-map updates",
        ...(featureUpdates.length ? featureUpdates.map((item) => `- [${item.status}] ${item.title}: ${item.summary}`) : ["- No materialized feature-map updates yet."]),
      ].join("\n"),
      qualityScore: Math.min(96, 70 + featureTruth.length * 8 + featureUpdates.length * 4),
    });
    toast.success(`Feature handoff created: ${bundle.title}`);
  };

  const exportFeatureOverlay = async () => {
    const markdown = [
      "# Runtime Feature Overlay",
      "",
      `Project: ${projectId}`,
      `Generated: ${new Date().toISOString()}`,
      "",
      "## Accepted feature truth",
      ...(featureTruth.length ? featureTruth.map((item) => `- ${item.title} (${item.confidence}% / ${item.evidenceStrength}): ${item.summary}`) : ["- No accepted feature truth yet."]),
      "",
      "## Feature-map updates",
      ...(featureUpdates.length ? featureUpdates.map((item) => `- [${item.status}] ${item.title} -> ${item.targetArea}: ${item.summary}`) : ["- No feature-map project updates prepared yet."]),
    ].join("\n");
    const copied = await writeClipboard(markdown).catch(() => false);
    setMarkdownPreview(markdown);
    toast[copied ? "success" : "info"](copied ? "Runtime feature overlay copied." : "Clipboard unavailable; Markdown preview shown.");
  };

  return (
    <Card className="border-sky-200/70 bg-sky-50/30">
      <CardHeader>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <GitBranchPlus size={18} /> Runtime Feature Overlay
            </CardTitle>
            <CardDescription>
              Connects review-approved local truth to the Feature Map before database-backed project updates are enabled.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={prepareFeatureUpdates}>
              <RefreshCw size={14} className="mr-2" /> Prepare updates
            </Button>
            <Button size="sm" variant="outline" onClick={applyFeatureUpdates}>
              <FileCheck2 size={14} className="mr-2" /> Apply ready
            </Button>
            <Button size="sm" variant="outline" onClick={createFeatureHandoff}>
              <Layers3 size={14} className="mr-2" /> Create handoff
            </Button>
            <Button size="sm" variant="outline" onClick={exportFeatureOverlay}>
              <ClipboardCopy size={14} className="mr-2" /> Export
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-md border bg-background/80 p-3">
            <p className="text-xs text-muted-foreground">Feature truth</p>
            <p className="text-2xl font-semibold">{featureTruth.length}</p>
          </div>
          <div className="rounded-md border bg-background/80 p-3">
            <p className="text-xs text-muted-foreground">Ready updates</p>
            <p className="text-2xl font-semibold">{unappliedFeatureUpdates.length}</p>
          </div>
          <div className="rounded-md border bg-background/80 p-3">
            <p className="text-xs text-muted-foreground">Applied updates</p>
            <p className="text-2xl font-semibold">{featureUpdates.filter((item) => item.status === "applied").length}</p>
          </div>
        </div>

        <div className="space-y-2">
          {visibleUpdates.map((item) => (
            <div key={item.id} className="rounded-md border bg-background/90 p-3 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{item.title}</p>
                  <p className="text-muted-foreground">{item.summary}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant={item.status === "applied" ? "default" : "secondary"}>{item.status}</Badge>
                  <Badge variant="outline">{targetLabels[item.kind] ?? item.kind}</Badge>
                  <Badge variant="outline">{item.confidence}%</Badge>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={item.status === "applied"} onClick={() => runtime.applyProjectUpdate(item.id)}>
                  <FileCheck2 size={14} className="mr-2" /> Mark applied
                </Button>
              </div>
            </div>
          ))}
          {!featureUpdates.length && (
            <p className="rounded-md border border-dashed bg-background/70 p-3 text-sm text-muted-foreground">
              No Feature Map overlay yet. Accept a feature candidate in Review Queue, then prepare updates from accepted truth.
            </p>
          )}
        </div>

        {markdownPreview && (
          <div className="rounded-md border bg-muted/40 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Markdown preview</p>
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap text-xs">{markdownPreview}</pre>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default RuntimeFeatureOverlay;
