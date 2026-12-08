"use client";

import { useMemo, useState } from "react";
import { Download, FileText, RotateCcw, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { showError, showSuccess } from "@/utils/toast";
import { useOperationRuntime } from "../lib/operationRuntime";

type RuntimeStateManagerProps = {
  projectId?: string;
  compact?: boolean;
};

const RuntimeStateManager = ({ projectId, compact = false }: RuntimeStateManagerProps) => {
  const runtime = useOperationRuntime(projectId);
  const [payload, setPayload] = useState("");
  const [lastAction, setLastAction] = useState<string | undefined>();

  const counts = useMemo(() => [
    { label: "Captures", value: runtime.captureItems.length },
    { label: "Reviews", value: runtime.reviewItems.length },
    { label: "AI runs", value: runtime.aiActionRuns.length },
    { label: "Accepted truth", value: runtime.truthItems.length },
    { label: "Project updates", value: runtime.projectUpdates.length },
    { label: "Handoffs", value: runtime.handoffBundles.length },
    { label: "Open todos", value: runtime.todoItems.filter((item) => item.status !== "done").length },
    { label: "Log entries", value: runtime.operatingLog.length },
  ], [runtime.aiActionRuns.length, runtime.captureItems.length, runtime.handoffBundles.length, runtime.operatingLog.length, runtime.projectUpdates.length, runtime.reviewItems.length, runtime.todoItems, runtime.truthItems.length]);

  const exportRuntime = async () => {
    const exported = runtime.exportRuntime();
    setPayload(exported);
    setLastAction("Exported local runtime JSON");
    try {
      await navigator.clipboard?.writeText(exported);
      showSuccess("Local runtime JSON exported and copied");
    } catch {
      showSuccess("Local runtime JSON exported below");
    }
  };


  const exportMarkdown = async () => {
    const exported = runtime.exportRuntimeMarkdown();
    setPayload(exported);
    setLastAction("Exported local runtime Markdown summary");
    try {
      await navigator.clipboard?.writeText(exported);
      showSuccess("Local runtime Markdown summary copied");
    } catch {
      showSuccess("Local runtime Markdown summary exported below");
    }
  };

  const importRuntime = () => {
    const result = runtime.importRuntime(payload);
    setLastAction(result.message);
    if (result.ok) showSuccess(result.message);
    else showError(result.message);
  };

  const resetRuntime = () => {
    runtime.resetRuntime();
    setPayload("");
    setLastAction("Local runtime reset to seeded project state");
    showSuccess("Local runtime reset");
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Local Runtime State</CardTitle>
            <CardDescription>
              {compact
                ? "Export or reset the shared local Capture -> Review -> AI Ops runtime without touching the backend."
                : "Export, import or reset the shared local Capture -> Review -> AI Ops runtime without touching the backend."}
            </CardDescription>
          </div>
          <Badge variant="outline">localStorage · project-scoped</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
          {counts.map((item) => (
            <div key={item.label} className="rounded-md border p-3 text-sm">
              <p className="text-xs text-muted-foreground">{item.label}</p>
              <p className="text-2xl font-semibold">{item.value}</p>
            </div>
          ))}
        </div>

        {!compact ? (
          <Textarea
            value={payload}
            onChange={(event) => setPayload(event.target.value)}
            placeholder="Paste exported ProjectBrain runtime JSON here, export JSON, or generate a Markdown summary."
            className="min-h-32 font-mono text-xs"
          />
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={exportRuntime}>
            <Download size={14} className="mr-2" />
            Export JSON
          </Button>
          <Button size="sm" variant="outline" onClick={exportMarkdown}>
            <FileText size={14} className="mr-2" />
            Export Markdown
          </Button>
          {!compact ? (
            <Button size="sm" variant="outline" onClick={importRuntime} disabled={!payload.trim()}>
              <Upload size={14} className="mr-2" />
              Import JSON
            </Button>
          ) : null}
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="sm" variant="outline">
                <RotateCcw size={14} className="mr-2" />
                Reset local runtime
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Reset local runtime state?</AlertDialogTitle>
                <AlertDialogDescription>
                  This restores the project-scoped local runtime to its seeded state. Export JSON first if you want to keep current captures, reviews, handoffs or operating log entries.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep current state</AlertDialogCancel>
                <AlertDialogAction onClick={resetRuntime}>
                  Reset local runtime
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>

        {compact && payload ? (
          <div className="rounded-md border bg-muted/30 p-3 text-sm">
            <p className="font-medium">Export preview</p>
            <pre className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap text-xs text-muted-foreground">{payload}</pre>
          </div>
        ) : null}

        {lastAction ? <p className="text-sm text-muted-foreground">Last action: {lastAction}</p> : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeStateManager;
