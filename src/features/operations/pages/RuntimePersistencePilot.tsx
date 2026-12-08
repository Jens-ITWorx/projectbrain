"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  ClipboardCopy,
  Database,
  FileCheck2,
  ListChecks,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient } from "@/shared/api/realClient";
import {
  useProjectAcceptedTruthData,
  useProjectOperatingLogData,
  useProjectProjectUpdatesData,
  useProjectReviewQueueData,
} from "@/shared/hooks/useProjectData";
import { useOperationRuntime } from "@/features/operations/lib/operationRuntime";
import { toast } from "sonner";

type RuntimePersistencePilotProps = {
  projectId: string;
  compact?: boolean;
};

const writeClipboard = async (text: string) => {
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) return false;
  await navigator.clipboard.writeText(text);
  return true;
};

const statusLabel = (isRealMode: boolean) => (isRealMode ? "Live data" : "Local runtime");

const RuntimePersistencePilot = ({ projectId, compact = false }: RuntimePersistencePilotProps) => {
  const isRealMode = projectBrainClientMode === "real";
  const runtime = useOperationRuntime(projectId);
  const reviewResource = useProjectReviewQueueData(projectId);
  const truthResource = useProjectAcceptedTruthData(projectId);
  const updatesResource = useProjectProjectUpdatesData(projectId);
  const logResource = useProjectOperatingLogData(projectId);
  const [busyAction, setBusyAction] = useState<string | undefined>();
  const [markdownPreview, setMarkdownPreview] = useState("");

  const reviewItems = useMemo(
    () => (isRealMode ? reviewResource.data ?? [] : runtime.reviewItems),
    [isRealMode, reviewResource.data, runtime.reviewItems],
  );
  const truthItems = useMemo(
    () => (isRealMode ? truthResource.data ?? [] : runtime.truthItems),
    [isRealMode, runtime.truthItems, truthResource.data],
  );
  const projectUpdates = useMemo(
    () => (isRealMode ? updatesResource.data ?? [] : runtime.projectUpdates),
    [isRealMode, runtime.projectUpdates, updatesResource.data],
  );
  const operatingLog = useMemo(
    () => (isRealMode ? logResource.data ?? [] : runtime.operatingLog),
    [isRealMode, logResource.data, runtime.operatingLog],
  );

  const materializableReviews = useMemo(
    () =>
      reviewItems.filter((item) => {
        const reviewStatus = (item as { reviewStatus?: string }).reviewStatus;
        return reviewStatus === "accepted" || reviewStatus === "merged" || reviewStatus === "converted" || item.attribution.approvalState === "approved";
      }),
    [reviewItems],
  );

  const materializedReviewIds = useMemo(
    () => new Set(truthItems.map((item) => item.sourceReviewItemId)),
    [truthItems],
  );

  const unmaterializedReviews = useMemo(
    () => materializableReviews.filter((item) => !materializedReviewIds.has(item.id)),
    [materializableReviews, materializedReviewIds],
  );

  const updateTruthIds = useMemo(
    () => new Set(projectUpdates.map((item) => item.sourceTruthItemId)),
    [projectUpdates],
  );

  const truthWithoutUpdate = useMemo(
    () => truthItems.filter((item) => !updateTruthIds.has(item.id)),
    [truthItems, updateTruthIds],
  );

  const readyUpdates = useMemo(
    () => projectUpdates.filter((item) => item.status !== "applied"),
    [projectUpdates],
  );

  const reloadAll = () => {
    reviewResource.reload();
    truthResource.reload();
    updatesResource.reload();
    logResource.reload();
  };

  const runAction = async (label: string, action: () => Promise<void> | void) => {
    setBusyAction(label);
    try {
      await action();
      toast.success(label);
      reloadAll();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown runtime persistence error";
      toast.error(message);
    } finally {
      setBusyAction(undefined);
    }
  };

  const materializeNextTruth = () =>
    runAction("Accepted truth materialized", async () => {
      if (isRealMode) {
        const nextReview = unmaterializedReviews[0] ?? materializableReviews[0] ?? reviewItems[0];
        if (!nextReview) throw new Error("No Review Queue item available to materialize.");
        await realClient.runtimePersistence.materializeReviewItemAsTruth(projectId, nextReview.id);
        return;
      }
      const nextReview = runtime.reviewItems.find((item) => item.attribution.approvalState === "approved") ?? runtime.reviewItems[0];
      if (!nextReview) throw new Error("No local Review Queue item available to accept.");
      runtime.decideReviewItem(nextReview.id, "accepted", "Runtime Persistence Pilot local acceptance.");
    });

  const prepareProjectUpdates = () =>
    runAction("Project updates prepared", async () => {
      if (isRealMode) {
        if (!truthWithoutUpdate.length) throw new Error("No accepted truth without project update found.");
        await Promise.all(
          truthWithoutUpdate.map((item) => realClient.runtimePersistence.createProjectUpdateFromTruth(projectId, item.id)),
        );
        return;
      }
      const created = runtime.materializeAcceptedTruth();
      if (!created.length) toast.info("No new local accepted truth to materialize.");
    });

  const applyReadyUpdates = () =>
    runAction("Ready project updates applied", async () => {
      if (!readyUpdates.length) throw new Error("No ready project updates available.");
      if (isRealMode) {
        await Promise.all(readyUpdates.map((item) => realClient.runtimePersistence.applyProjectUpdate(projectId, item.id)));
        return;
      }
      readyUpdates.forEach((item) => runtime.applyProjectUpdate(item.id));
    });

  const addManualLogEntry = () =>
    runAction("Operating Log entry created", async () => {
      if (isRealMode) {
        await realClient.runtimePersistence.createOperatingLogEntry(projectId, {
          type: "project update",
          title: "Runtime Persistence Pilot manual note",
          summary: "Manual Operating Log entry created through the P6 real-mode frontend pilot.",
          linkedEntityIds: readyUpdates.slice(0, 3).map((item) => item.id),
          source: "frontend-runtime-persistence-pilot",
          importance: readyUpdates.length ? "important" : "normal",
        });
        return;
      }
      runtime.addOperatingLog(
        "Runtime Persistence Pilot manual note",
        "Manual Operating Log entry created through the local runtime pilot.",
        readyUpdates.slice(0, 3).map((item) => item.id),
        "project update",
      );
    });

  const exportMarkdown = async () => {
    const markdown = [
      "# ProjectBrain Runtime Persistence Pilot",
      "",
      `Project: ${projectId}`,
      `Data source: ${statusLabel(isRealMode)}`,
      `Generated: ${new Date().toISOString()}`,
      "",
      "## Counts",
      `- Review items: ${reviewItems.length}`,
      `- Materializable reviews: ${materializableReviews.length}`,
      `- Accepted truth: ${truthItems.length}`,
      `- Project updates: ${projectUpdates.length}`,
      `- Ready updates: ${readyUpdates.length}`,
      `- Operating Log entries: ${operatingLog.length}`,
      "",
      "## Latest accepted truth",
      ...(truthItems.slice(0, 8).map((item) => `- ${item.title} (${item.kind}, ${item.confidence}%)`) || []),
      truthItems.length ? "" : "- None yet.",
      "## Latest project updates",
      ...(projectUpdates.slice(0, 8).map((item) => `- ${item.title} (${item.targetArea}, ${item.status})`) || []),
      projectUpdates.length ? "" : "- None yet.",
      "## Latest Operating Log",
      ...(operatingLog.slice(0, 8).map((item) => `- ${item.timestamp} — ${item.title} (${item.type})`) || []),
      operatingLog.length ? "" : "- None yet.",
    ].join("\n");
    setMarkdownPreview(markdown);
    const copied = await writeClipboard(markdown).catch(() => false);
    toast[copied ? "success" : "info"](copied ? "Runtime persistence summary copied." : "Clipboard unavailable; preview shown.");
  };

  const hasErrors = reviewResource.error || truthResource.error || updatesResource.error || logResource.error;
  const loading = reviewResource.isLoading || truthResource.isLoading || updatesResource.isLoading || logResource.isLoading;

  return (
    <Card className="border-sky-200/70">
      <CardHeader>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Database size={18} /> Runtime Persistence Pilot
            </CardTitle>
            <CardDescription>
              Drives the P6 flow from UI: Review decision → Accepted Truth → Project Update → Operating Log.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={isRealMode ? "default" : "outline"}>{statusLabel(isRealMode)}</Badge>
            {loading ? <Badge variant="secondary">loading</Badge> : null}
            <Button size="sm" variant="outline" onClick={reloadAll}>
              <RefreshCw size={14} className="mr-2" /> Reload
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {hasErrors ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            Real-mode persistence read failed: {[reviewResource.error, truthResource.error, updatesResource.error, logResource.error]
              .filter(Boolean)
              .map((error) => error?.message)
              .join(" | ")}
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-5 text-sm">
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Review items</p><p className="text-2xl font-semibold">{reviewItems.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Materializable</p><p className="text-2xl font-semibold">{unmaterializedReviews.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Accepted truth</p><p className="text-2xl font-semibold">{truthItems.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Ready updates</p><p className="text-2xl font-semibold">{readyUpdates.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Operating log</p><p className="text-2xl font-semibold">{operatingLog.length}</p></div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={materializeNextTruth} disabled={Boolean(busyAction)}>
            <ShieldCheck size={14} className="mr-2" /> Materialize truth
          </Button>
          <Button size="sm" variant="outline" onClick={prepareProjectUpdates} disabled={Boolean(busyAction)}>
            <ListChecks size={14} className="mr-2" /> Prepare updates
          </Button>
          <Button size="sm" variant="outline" onClick={applyReadyUpdates} disabled={Boolean(busyAction)}>
            <FileCheck2 size={14} className="mr-2" /> Apply ready
          </Button>
          <Button size="sm" variant="outline" onClick={addManualLogEntry} disabled={Boolean(busyAction)}>
            <CheckCircle2 size={14} className="mr-2" /> Add log note
          </Button>
          <Button size="sm" variant="outline" onClick={exportMarkdown}>
            <ClipboardCopy size={14} className="mr-2" /> Export status
          </Button>
        </div>

        {busyAction ? <p className="text-xs text-muted-foreground">Running: {busyAction}…</p> : null}

        <div className="grid gap-3 lg:grid-cols-3">
          <div className="rounded-md border p-3 text-sm">
            <p className="mb-2 font-semibold">Latest accepted truth</p>
            {(compact ? truthItems.slice(0, 3) : truthItems.slice(0, 6)).map((item) => (
              <div key={item.id} className="mb-2 rounded-md bg-muted/30 p-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{item.title}</span>
                  <Badge variant="outline">{item.kind}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{item.summary}</p>
              </div>
            ))}
            {!truthItems.length ? <p className="text-xs text-muted-foreground">No accepted truth yet.</p> : null}
          </div>

          <div className="rounded-md border p-3 text-sm">
            <p className="mb-2 font-semibold">Latest project updates</p>
            {(compact ? projectUpdates.slice(0, 3) : projectUpdates.slice(0, 6)).map((item) => (
              <div key={item.id} className="mb-2 rounded-md bg-muted/30 p-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{item.title}</span>
                  <Badge variant={item.status === "applied" ? "default" : "outline"}>{item.status}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Target: {item.targetArea} · Evidence: {item.evidenceStrength}</p>
              </div>
            ))}
            {!projectUpdates.length ? <p className="text-xs text-muted-foreground">No project updates yet.</p> : null}
          </div>

          <div className="rounded-md border p-3 text-sm">
            <p className="mb-2 font-semibold">Latest Operating Log</p>
            {(compact ? operatingLog.slice(0, 3) : operatingLog.slice(0, 6)).map((item) => (
              <div key={item.id} className="mb-2 rounded-md bg-muted/30 p-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{item.title}</span>
                  <Badge variant="outline">{item.type}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{item.summary}</p>
              </div>
            ))}
            {!operatingLog.length ? <p className="text-xs text-muted-foreground">No Operating Log entries yet.</p> : null}
          </div>
        </div>

        {markdownPreview ? (
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
            {markdownPreview}
          </pre>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimePersistencePilot;
