"use client";

import { useMemo, useState } from "react";
import { ClipboardCopy, FileText, PackagePlus, RefreshCw, TerminalSquare } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient } from "@/shared/api/realClient";
import {
  useProjectCodexTasksData,
  useProjectCurrentStateReportsData,
  useProjectHandoffBundlesData,
  useProjectOperatingLogData,
  useProjectProjectUpdatesData,
} from "@/shared/hooks/useProjectData";
import { useOperationRuntime } from "@/features/operations/lib/operationRuntime";
import { toast } from "sonner";

type RuntimeDeliveryPersistencePilotProps = {
  projectId: string;
  compact?: boolean;
};

const copy = async (text: string) => {
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) return false;
  await navigator.clipboard.writeText(text);
  return true;
};

const RuntimeDeliveryPersistencePilot = ({ projectId, compact = false }: RuntimeDeliveryPersistencePilotProps) => {
  const isRealMode = projectBrainClientMode === "real";
  const runtime = useOperationRuntime(projectId);
  const currentStateResource = useProjectCurrentStateReportsData(projectId);
  const handoffResource = useProjectHandoffBundlesData(projectId);
  const codexTaskResource = useProjectCodexTasksData(projectId);
  const updatesResource = useProjectProjectUpdatesData(projectId);
  const logResource = useProjectOperatingLogData(projectId);
  const [busyAction, setBusyAction] = useState<string | undefined>();
  const [markdownPreview, setMarkdownPreview] = useState("");

  const currentStateReports = isRealMode ? currentStateResource.data ?? [] : [];
  const handoffBundles = isRealMode ? handoffResource.data ?? [] : runtime.handoffBundles;
  const codexTasks = codexTaskResource.data ?? [];
  const projectUpdates = updatesResource.data ?? [];
  const operatingLog = logResource.data ?? [];
  const latestHandoff = handoffBundles[0];
  const latestHandoffContextPackId = latestHandoff
    ? "primaryContextPackId" in latestHandoff
      ? latestHandoff.primaryContextPackId
      : "contextSelection" in latestHandoff
        ? latestHandoff.contextSelection?.primaryContextPackId
        : undefined
    : undefined;
  const latestCodexTask = codexTasks[0];

  const reloadAll = () => {
    currentStateResource.reload();
    handoffResource.reload();
    codexTaskResource.reload();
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
      toast.error(error instanceof Error ? error.message : "Unknown P7 runtime delivery error");
    } finally {
      setBusyAction(undefined);
    }
  };

  const generateCurrentState = () => runAction("Current State generated", async () => {
    if (!isRealMode) {
      toast.info("Local mode uses the existing local Current State panel. Switch to real mode for persistent P7 generation.");
      return;
    }
    await realClient.runtimeV7.generateCurrentStateReport(projectId);
  });

  const createHandoff = () => runAction("Handoff bundle created", async () => {
    if (isRealMode) {
      await realClient.runtimeV7.createHandoffBundle(projectId, {
        target: "codex-task",
        title: "P7 runtime delivery handoff",
        includeAcceptedTruth: true,
        includeProjectUpdates: true,
        includeOperatingLog: true,
        autoSelectContext: true,
        selectionIntent: "Create a Codex-ready P7 persistence handoff with accepted truth, operating-log history, validation gates and do-not-break rules.",
      });
      return;
    }
    runtime.createHandoffBundle("codex-task", "P7 local runtime delivery handoff");
  });

  const createCodexTask = () => runAction("Codex task created", async () => {
    if (!latestHandoff) throw new Error("Create a handoff bundle first.");
    if (isRealMode) {
      await realClient.runtimeV7.createCodexTaskFromHandoff(projectId, latestHandoff.id, {
        goal: "Implement the next ProjectBrain persistence increment from the P7 handoff.",
        validationCommands: ["pnpm run validate:all", "pnpm run audit:runtime", "pnpm run audit:release"],
        autoSelectContext: true,
        selectionIntent: "Implement the next ProjectBrain persistence increment from the selected P7 handoff context.",
      });
      return;
    }
    toast.info("Local Codex task preview is available in Codex Task Preview. Persistent Codex tasks require real mode.");
  });

  const importCodexOutput = () => runAction("Codex output imported", async () => {
    if (!isRealMode) {
      runtime.addReviewItem({
        type: "documentation update",
        title: "Review local Codex output import",
        description: "Local preview import. Persistent import requires P7 real mode.",
        source: "p7-local-preview",
        priority: "important",
        confidence: 70,
        evidenceStrength: "medium",
        suggestedAction: "Review output before accepting any truth.",
      });
      return;
    }
    if (!latestCodexTask) throw new Error("Create a Codex task first.");
    await realClient.runtimeV7.importCodexOutput(projectId, latestCodexTask.id, {
      sourceRun: `frontend-p7-${Date.now().toString(36)}`,
      summary: "Manual frontend P7 import of build output into Review Queue.",
      outputText: "Paste real build output here in a later full integration. This pilot proves the persistence path.",
    });
  });

  const latestMarkdown = useMemo(() => latestHandoff?.markdown ?? "", [latestHandoff]);

  const exportSummary = async () => {
    const markdown = [
      "# ProjectBrain P7 Runtime Delivery Persistence",
      "",
      `Project: ${projectId}`,
      `Mode: ${isRealMode ? "Live data" : "Mock/local"}`,
      `Generated: ${new Date().toISOString()}`,
      "",
      "## Counts",
      `- Current State reports: ${currentStateReports.length}`,
      `- Handoff bundles: ${handoffBundles.length}`,
      `- Codex tasks: ${codexTasks.length}`,
      `- Project updates: ${projectUpdates.length}`,
      `- Operating Log entries: ${operatingLog.length}`,
      "",
      "## Latest handoff",
      latestHandoff ? latestHandoff.markdown : "- None yet.",
    ].join("\n");
    setMarkdownPreview(markdown);
    const copied = await copy(markdown).catch(() => false);
    toast[copied ? "success" : "info"](copied ? "P7 delivery summary copied." : "Clipboard unavailable; preview shown.");
  };

  const hasError = currentStateResource.error || handoffResource.error || codexTaskResource.error || updatesResource.error || logResource.error;
  const loading = currentStateResource.isLoading || handoffResource.isLoading || codexTaskResource.isLoading;

  return (
    <Card className="border-violet-200/70">
      <CardHeader>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <TerminalSquare size={18} /> Runtime Delivery Persistence Pilot
            </CardTitle>
            <CardDescription>
              Drives P7: Current State → Handoff Bundle → Codex Task → output import back to Review Queue.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={isRealMode ? "default" : "outline"}>{isRealMode ? "Live data" : "Local runtime"}</Badge>
            <Badge variant="outline">{loading ? "loading" : "ready"}</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {hasError ? (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            One or more P7 resources failed to load. Check backend URL, database mode and smoke:p7.
          </div>
        ) : null}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5 text-sm">
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Current State</p><p className="text-2xl font-semibold">{currentStateReports.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Handoffs</p><p className="text-2xl font-semibold">{handoffBundles.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Codex tasks</p><p className="text-2xl font-semibold">{codexTasks.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Project updates</p><p className="text-2xl font-semibold">{projectUpdates.length}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Operating Log</p><p className="text-2xl font-semibold">{operatingLog.length}</p></div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={generateCurrentState} disabled={Boolean(busyAction)}><RefreshCw size={14} className="mr-2" />Generate Current State</Button>
          <Button size="sm" variant="outline" onClick={createHandoff} disabled={Boolean(busyAction)}><PackagePlus size={14} className="mr-2" />Create Handoff</Button>
          <Button size="sm" variant="outline" onClick={createCodexTask} disabled={Boolean(busyAction) || !latestHandoff}>Create Codex Task</Button>
          <Button size="sm" variant="outline" onClick={importCodexOutput} disabled={Boolean(busyAction) || (!latestCodexTask && isRealMode)}>Import Codex Output</Button>
          <Button size="sm" variant="outline" onClick={exportSummary}><ClipboardCopy size={14} className="mr-2" />Export P7 summary</Button>
        </div>

        {busyAction ? <p className="text-xs text-muted-foreground">Running: {busyAction}</p> : null}

        {(latestHandoffContextPackId || latestCodexTask?.contextPackId) ? (
          <div className="rounded-md border border-primary/30 bg-primary/5 p-3 text-sm">
            <p className="font-medium">Automatic context selection is attached to the delivery path</p>
            <p className="mt-1 text-muted-foreground">
              Handoff context: {latestHandoffContextPackId ?? "none"} · Codex task context: {latestCodexTask?.contextPackId ?? "none"}
            </p>
          </div>
        ) : null}

        {!compact && latestHandoff ? (
          <div className="rounded-md border bg-muted/30 p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium">Latest handoff markdown</p>
              <Button size="sm" variant="ghost" onClick={() => { setMarkdownPreview(latestMarkdown); void copy(latestMarkdown); }}><FileText size={14} className="mr-2" />Copy</Button>
            </div>
            <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap text-xs text-muted-foreground">{latestMarkdown}</pre>
          </div>
        ) : null}

        {markdownPreview && !compact ? (
          <div className="rounded-md border bg-muted/30 p-3 text-sm">
            <p className="font-medium">P7 export preview</p>
            <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap text-xs text-muted-foreground">{markdownPreview}</pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeDeliveryPersistencePilot;
