"use client";

import { useState } from "react";
import { FileText, PackageCheck, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import type { CurrentStateReport } from "@/shared/lib/model";
import { showSuccess } from "@/utils/toast";
import { useOperationRuntime } from "../lib/operationRuntime";

type CurrentStatePanelProps = {
  report?: CurrentStateReport;
};

const lineList = (title: string, items: string[] = []) => (
  <div className="rounded-md border p-3">
    <p className="text-xs font-semibold uppercase text-muted-foreground">{title}</p>
    <div className="mt-2 space-y-1">
      {items.length ? items.map((item) => (
        <p key={item} className="text-sm">- {item}</p>
      )) : <p className="text-sm text-muted-foreground">No entries.</p>}
    </div>
  </div>
);

const CurrentStatePanel = ({ report }: CurrentStatePanelProps) => {
  const [regeneratedAt, setRegeneratedAt] = useState<string | undefined>();
  const [showMarkdown, setShowMarkdown] = useState(false);
  const [included, setIncluded] = useState(false);

  const generatedAt = regeneratedAt ?? report?.generatedAt ?? "not generated";
  const { captureItems, reviewItems, aiActionRuns, operatingLog, truthItems, handoffBundles, todoItems, projectUpdates, addReviewItem, addOperatingLog } = useOperationRuntime(report?.projectId);
  const unresolvedReviewItems = reviewItems.filter((item) => !item.reviewStatus || item.reviewStatus === "pending");

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <CardTitle className="flex items-center gap-2">
            <PackageCheck size={18} />
            Current State Report
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">{generatedAt}</Badge>
            <Badge variant={included ? "default" : "secondary"}>{included ? "included in context pack" : "not included"}</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-md border bg-muted/30 p-3 text-sm">
          <p className="font-medium">Active context pack</p>
          <p className="text-muted-foreground">{report?.activeContextPackId ?? "No active context pack linked."}</p>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8 text-sm">
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Runtime captures</p><p className="text-2xl font-semibold">{captureItems.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Pending reviews</p><p className="text-2xl font-semibold">{unresolvedReviewItems.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">AI runs</p><p className="text-2xl font-semibold">{aiActionRuns.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Accepted truth</p><p className="text-2xl font-semibold">{truthItems.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Handoffs</p><p className="text-2xl font-semibold">{handoffBundles.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Project updates</p><p className="text-2xl font-semibold">{projectUpdates.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Open todos</p><p className="text-2xl font-semibold">{todoItems.filter((item) => item.status !== "done").length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Operating log</p><p className="text-2xl font-semibold">{operatingLog.length}</p></div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {lineList("What exists", report?.exists)}
          {lineList("What works", report?.works)}
          {lineList("What is uncertain", report?.uncertain)}
          {lineList("What is broken", report?.broken)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
          {lineList("Current risks", report?.currentRisks)}
          {lineList("Pending review items", report?.pendingReviewItemIds)}
          {lineList("Local accepted truth", truthItems.slice(0, 8).map((item) => `${item.kind}: ${item.title}`))}
          {lineList("Runtime handoffs", handoffBundles.slice(0, 8).map((item) => `${item.target}: ${item.title} (${item.qualityScore}% quality)`))}
          {lineList("Project updates", projectUpdates.slice(0, 8).map((item) => `${item.status}: ${item.targetArea} / ${item.title}`))}
          {lineList("Open todos", todoItems.filter((item) => item.status !== "done").slice(0, 8).map((item) => `${item.priority}: ${item.title}`))}
          {lineList("Recommended next actions", report?.recommendedNextActions)}
        </div>
        {showMarkdown ? (
          <div className="rounded-md border bg-muted/30 p-3 text-sm">
            <p className="font-medium">Markdown export preview</p>
            <pre className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">{`# Current State

Generated: ${generatedAt}
Context Pack: ${report?.activeContextPackId ?? "none"}

## What works
${(report?.works ?? []).map((item) => `- ${item}`).join("\n")}

## Local accepted truth
${truthItems.map((item) => `- [${item.kind}] ${item.title}`).join("\n") || "- None"}

## Runtime handoffs
${handoffBundles.map((item) => `- [${item.target}] ${item.title} (${item.qualityScore}% quality)`).join("\n") || "- None"}

## Project updates
${projectUpdates.map((item) => `- [${item.status}] [${item.targetArea}] ${item.title}`).join("\n") || "- None"}

## Open todos
${todoItems.filter((item) => item.status !== "done").map((item) => `- [${item.priority}] ${item.title}`).join("\n") || "- None"}`}</pre>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() => {
              const timestamp = new Date().toLocaleString();
              setRegeneratedAt(timestamp);
              const reviewItem = addReviewItem({
                type: "documentation update",
                title: "Review regenerated Current State Report",
                description: "A regenerated Current State Report should be reviewed before it becomes approved project documentation.",
                source: "current-state-report",
                priority: "important",
                confidence: 82,
                evidenceStrength: "medium",
                suggestedAction: "Review the regenerated report, then include approved sections in the active Context Pack.",
              });
              addOperatingLog(
                "Current State regenerated",
                `Current State Report regenerated at ${timestamp} and queued for review.`,
                reviewItem ? [reviewItem.id] : [],
                "accepted AI suggestion",
              );
              showSuccess("Current state preview regenerated and queued for Review Queue");
            }}
          >
            <RefreshCw size={14} className="mr-2" />
            Regenerate preview
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setShowMarkdown((value) => !value);
              showSuccess("Markdown export preview prepared");
            }}
          >
            <FileText size={14} className="mr-2" />
            Export Markdown preview
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setIncluded(true);
              addOperatingLog(
                "Current State included in Context Pack",
                "Current State Report inclusion was previewed for the active Context Pack.",
                report?.id ? [report.id] : [],
                "accepted AI suggestion",
              );
              showSuccess("Report inclusion preview added to active Context Pack");
            }}
          >
            Include in Context Pack preview
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default CurrentStatePanel;
