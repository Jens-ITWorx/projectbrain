"use client";

import { ClipboardCopy, FileDown, PackagePlus, PlayCircle, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { showSuccess } from "@/utils/toast";
import { useOperationRuntime } from "../lib/operationRuntime";

type RuntimeMissionControlProps = {
  projectId?: string;
  compact?: boolean;
};

const runtimeSummaryMarkdown = (runtime: ReturnType<typeof useOperationRuntime>) => {
  const latestHandoff = runtime.handoffBundles[0];
  const latestTruth = runtime.truthItems[0];
  const pendingReviews = runtime.reviewItems.filter((item) => !item.reviewStatus || item.reviewStatus === "pending");
  return [
    "# ProjectBrain Runtime Mission Control",
    "",
    `Generated: ${new Date().toISOString()}`,
    "",
    "## Runtime counters",
    `- Captures: ${runtime.captureItems.length}`,
    `- Review items: ${runtime.reviewItems.length}`,
    `- Pending reviews: ${pendingReviews.length}`,
    `- Accepted truth: ${runtime.truthItems.length}`,
    `- Handoff bundles: ${runtime.handoffBundles.length}`,
    `- Project updates: ${runtime.projectUpdates.length}`,
    `- Applied project updates: ${runtime.projectUpdates.filter((item) => item.status === "applied").length}`,
    `- AI action runs: ${runtime.aiActionRuns.length}`,
    `- Operating log entries: ${runtime.operatingLog.length}`,
    `- Open todos: ${runtime.todoItems.filter((item) => item.status !== "done").length}`,
    "",
    "## Latest accepted truth",
    latestTruth ? `- [${latestTruth.kind}] ${latestTruth.title}: ${latestTruth.summary}` : "- None yet.",
    "",
    "## Latest handoff",
    latestHandoff ? `- ${latestHandoff.title} (${latestHandoff.target}, ${latestHandoff.qualityScore}% quality)` : "- None yet.",
    latestHandoff?.markdown ? "" : undefined,
    latestHandoff?.markdown ? "## Latest handoff markdown" : undefined,
    latestHandoff?.markdown,
  ].filter(Boolean).join("\n");
};

const RuntimeMissionControl = ({ projectId, compact = false }: RuntimeMissionControlProps) => {
  const runtime = useOperationRuntime(projectId);
  const pendingReviews = runtime.reviewItems.filter((item) => !item.reviewStatus || item.reviewStatus === "pending");
  const latestHandoff = runtime.handoffBundles[0];
  const latestCodexHandoff = runtime.handoffBundles.find((bundle) => bundle.target === "codex-task");
  const latestTruth = runtime.truthItems[0];
  const readyUpdates = runtime.projectUpdates.filter((item) => item.status !== "applied");
  const appliedUpdates = runtime.projectUpdates.filter((item) => item.status === "applied");
  const readyForCodex = Boolean(latestCodexHandoff || runtime.truthItems.length);
  const readyForState = Boolean(runtime.truthItems.length || runtime.operatingLog.length);
  const openTodos = runtime.todoItems.filter((item) => item.status !== "done");

  const runGuidedSlice = () => {
    const result = runtime.runGuidedVerticalSlice();
    showSuccess(result?.message ?? "Guided runtime slice could not be created");
  };

  const prepareProjectUpdates = () => {
    const created = runtime.materializeAcceptedTruth();
    showSuccess(created.length ? `${created.length} project update(s) prepared from accepted truth` : "No new accepted truth to prepare");
  };

  const applyReadyProjectUpdates = () => {
    if (!readyUpdates.length) {
      showSuccess("No ready project updates to apply");
      return;
    }
    readyUpdates.forEach((item) => runtime.applyProjectUpdate(item.id));
    showSuccess(`${readyUpdates.length} project update(s) marked applied`);
  };

  const createCodexHandoff = () => {
    if (!runtime.truthItems.length) {
      showSuccess("Accept or convert a review item before creating a Codex handoff");
      return;
    }
    const bundle = runtime.createHandoffBundle("codex-task", "Mission Control Codex handoff");
    showSuccess(bundle ? `${bundle.title} created` : "Codex handoff could not be created");
  };

  const exportMissionMarkdown = async () => {
    const markdown = runtimeSummaryMarkdown(runtime);
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Mission Control markdown copied");
    } catch {
      showSuccess("Mission Control markdown prepared; clipboard unavailable in this browser context");
    }
  };

  const importCodexOutput = () => {
    const capture = runtime.addCapture({
      type: "codex output",
      content: "Codex output import from Mission Control. Review changed files, regressions, decisions, documentation updates and memory-rule candidates before accepting project truth.",
    });
    if (capture) {
      runtime.addReviewItem({
        type: "documentation update",
        title: "Review Mission Control Codex output import",
        description: "Imported Codex output should be reviewed before it becomes project memory, documentation or accepted truth.",
        source: "mission-control",
        priority: "important",
        confidence: 82,
        evidenceStrength: "medium",
        linkedCaptureItemId: capture.id,
      });
      runtime.addOperatingLog("Mission Control Codex output imported", `Capture ${capture.id} was queued for review from Mission Control.`, [capture.id], "codex run");
      showSuccess("Codex output queued for review");
    }
  };

  return (
    <Card className="border-l-4 border-l-emerald-500">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck size={18} />
              Runtime Mission Control
            </CardTitle>
            <CardDescription>
              One operational panel for proving Capture → Review → Accepted Truth → Handoff → Current State without leaving the cockpit.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge>{readyForCodex ? "Codex-ready" : "Needs accepted truth"}</Badge>
            <Badge variant="outline">{pendingReviews.length} pending</Badge>
            <Badge variant="secondary">{openTodos.length} todos</Badge>
            <Badge variant="outline">{readyUpdates.length} updates</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`grid gap-3 ${compact ? "grid-cols-2 md:grid-cols-4" : "grid-cols-2 md:grid-cols-4 xl:grid-cols-8"} text-sm`}>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Captures</p><p className="text-2xl font-semibold">{runtime.captureItems.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Pending</p><p className="text-2xl font-semibold">{pendingReviews.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Truth</p><p className="text-2xl font-semibold">{runtime.truthItems.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Handoffs</p><p className="text-2xl font-semibold">{runtime.handoffBundles.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Updates</p><p className="text-2xl font-semibold">{runtime.projectUpdates.length}</p></div>
          {!compact ? <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">AI runs</p><p className="text-2xl font-semibold">{runtime.aiActionRuns.length}</p></div> : null}
          {!compact ? <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Trace</p><p className="text-2xl font-semibold">{runtime.operatingLog.length}</p></div> : null}
          {!compact ? <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Open todos</p><p className="text-2xl font-semibold">{openTodos.length}</p></div> : null}
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <div className="rounded-md border bg-muted/30 p-3 text-sm">
            <p className="font-medium">Latest accepted truth</p>
            <p className="mt-1 text-muted-foreground">
              {latestTruth ? `${latestTruth.title} · ${latestTruth.kind} · ${latestTruth.confidence}% confidence` : "No accepted truth yet. Run the guided slice or accept a Review Queue item."}
            </p>
          </div>
          <div className="rounded-md border bg-muted/30 p-3 text-sm">
            <p className="font-medium">Latest handoff</p>
            <p className="mt-1 text-muted-foreground">
              {latestHandoff ? `${latestHandoff.title} · ${latestHandoff.target} · ${latestHandoff.qualityScore}% quality` : "No handoff yet. Create one from accepted truth."}
            </p>
          </div>
        </div>

        <div className="rounded-md border bg-muted/20 p-3 text-sm">
          <p className="font-medium">Project update readiness</p>
          <p className="mt-1 text-muted-foreground">{readyUpdates.length} ready update(s), {appliedUpdates.length} applied update(s). Prepare accepted truth into project updates before moving to persistent DB-backed flows.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={runGuidedSlice}>
            <PlayCircle size={14} className="mr-2" />
            Run full local flow
          </Button>
          <Button size="sm" variant="outline" onClick={prepareProjectUpdates} disabled={!runtime.truthItems.length}>
            <PackagePlus size={14} className="mr-2" />
            Prepare project updates
          </Button>
          <Button size="sm" variant="outline" onClick={applyReadyProjectUpdates} disabled={!readyUpdates.length}>
            <FileDown size={14} className="mr-2" />
            Apply ready updates
          </Button>
          <Button size="sm" variant="outline" onClick={createCodexHandoff} disabled={!runtime.truthItems.length}>
            <PackagePlus size={14} className="mr-2" />
            Create Codex handoff
          </Button>
          <Button size="sm" variant="outline" onClick={exportMissionMarkdown} disabled={!readyForState}>
            <ClipboardCopy size={14} className="mr-2" />
            Copy mission markdown
          </Button>
          <Button size="sm" variant="outline" onClick={importCodexOutput}>
            <FileDown size={14} className="mr-2" />
            Import Codex output preview
          </Button>
        </div>

        {latestCodexHandoff ? (
          <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
            <p className="font-medium">Codex handoff is ready</p>
            <p className="mt-1 text-muted-foreground">
              {latestCodexHandoff.title} includes {latestCodexHandoff.sourceTruthItemIds.length} accepted truth item(s) and can be copied from Codex Task Preview.
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeMissionControl;
