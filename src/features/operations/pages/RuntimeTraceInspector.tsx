"use client";

import { ClipboardCopy, GitCommitVertical, PackagePlus, PlayCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { showSuccess } from "@/utils/toast";
import { useOperationRuntime } from "../lib/operationRuntime";

type RuntimeTraceInspectorProps = {
  projectId?: string;
  compact?: boolean;
};

const stageLabel = (stage: string) => {
  if (stage === "handoff") return "Handoff ready";
  if (stage === "truth") return "Accepted truth";
  if (stage === "review") return "Review pending";
  if (stage === "captured") return "Captured";
  return "Traced";
};

const stageVariant = (stage: string): "default" | "secondary" | "outline" => {
  if (stage === "handoff" || stage === "truth") return "default";
  if (stage === "review") return "secondary";
  return "outline";
};

const RuntimeTraceInspector = ({ projectId, compact = false }: RuntimeTraceInspectorProps) => {
  const runtime = useOperationRuntime(projectId);
  const rows = compact ? runtime.runtimeTraceRows.slice(0, 6) : runtime.runtimeTraceRows;
  const handoffReady = runtime.runtimeTraceRows.filter((row) => row.stage === "handoff").length;
  const truthReady = runtime.runtimeTraceRows.filter((row) => row.stage === "truth").length;
  const reviewPending = runtime.runtimeTraceRows.filter((row) => row.stage === "review").length;
  const capturedOnly = runtime.runtimeTraceRows.filter((row) => row.stage === "captured").length;

  const copyTrace = async () => {
    const markdown = runtime.exportRuntimeTraceMarkdown();
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Runtime trace markdown copied");
    } catch {
      showSuccess("Runtime trace markdown prepared; clipboard unavailable in this browser context");
    }
  };

  const createSuggestedHandoff = () => {
    if (!runtime.truthItems.length) {
      showSuccess("Accept or convert a Review Queue item before creating a trace handoff");
      return;
    }
    const bundle = runtime.createHandoffBundle("codex-task", "Runtime trace Codex handoff");
    showSuccess(bundle ? "Runtime trace handoff created" : "Trace handoff could not be created");
  };

  const runGuidedSlice = () => {
    const result = runtime.runGuidedVerticalSlice();
    showSuccess(result?.message ?? "Guided runtime trace could not be created");
  };

  return (
    <Card className="border-l-4 border-l-sky-500">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <GitCommitVertical size={18} />
              Runtime Trace Inspector
            </CardTitle>
            <CardDescription>
              Shows whether local runtime work has actually moved from capture to review, accepted truth, handoff and trace.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge>{runtime.runtimeTraceRows.length} trace row(s)</Badge>
            <Badge variant="outline">{handoffReady} handoff-ready</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 text-sm">
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Captured only</p>
            <p className="text-2xl font-semibold">{capturedOnly}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Pending review</p>
            <p className="text-2xl font-semibold">{reviewPending}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Accepted truth</p>
            <p className="text-2xl font-semibold">{truthReady}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Handoff ready</p>
            <p className="text-2xl font-semibold">{handoffReady}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={runGuidedSlice}>
            <PlayCircle size={14} className="mr-2" />
            Seed trace example
          </Button>
          <Button size="sm" variant="outline" onClick={createSuggestedHandoff} disabled={!runtime.truthItems.length}>
            <PackagePlus size={14} className="mr-2" />
            Create trace handoff
          </Button>
          <Button size="sm" variant="outline" onClick={copyTrace} disabled={!runtime.runtimeTraceRows.length}>
            <ClipboardCopy size={14} className="mr-2" />
            Copy trace markdown
          </Button>
        </div>

        {rows.length ? (
          <div className="space-y-3">
            {rows.map((row) => (
              <div key={row.id} className="rounded-md border p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{row.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{row.nextAction}</p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Badge variant={stageVariant(row.stage)}>{stageLabel(row.stage)}</Badge>
                    {row.confidence !== undefined ? <Badge variant="outline">{row.confidence}%</Badge> : null}
                    {row.evidenceStrength ? <Badge variant="secondary">{row.evidenceStrength}</Badge> : null}
                  </div>
                </div>
                <div className="mt-3 grid gap-2 text-xs text-muted-foreground md:grid-cols-5">
                  <span>Capture: {row.captureId ?? "—"}</span>
                  <span>Review: {row.reviewItemId ?? "—"}</span>
                  <span>Truth: {row.truthItemId ?? "—"}</span>
                  <span>Handoff: {row.handoffBundleId ?? "—"}</span>
                  <span>Logs: {row.logCount}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
            No trace rows yet. Add a capture, run Mission Control, or seed a guided trace example.
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default RuntimeTraceInspector;
