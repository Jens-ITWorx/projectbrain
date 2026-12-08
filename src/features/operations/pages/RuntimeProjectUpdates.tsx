"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, ClipboardCopy, FileCheck2, Layers, PackageCheck, RefreshCw } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { useOperationRuntime } from "@/features/operations/lib/operationRuntime";
import { toast } from "sonner";

type RuntimeProjectUpdatesProps = {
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

const RuntimeProjectUpdates = ({ projectId, compact = false }: RuntimeProjectUpdatesProps) => {
  const runtime = useOperationRuntime(projectId);
  const [exportPreview, setExportPreview] = useState("");

  const readyUpdates = useMemo(
    () => runtime.projectUpdates.filter((item) => item.status !== "applied"),
    [runtime.projectUpdates],
  );
  const appliedUpdates = useMemo(
    () => runtime.projectUpdates.filter((item) => item.status === "applied"),
    [runtime.projectUpdates],
  );
  const unmaterializedTruth = useMemo(() => {
    const materializedTruthIds = new Set(runtime.projectUpdates.map((item) => item.sourceTruthItemId));
    return runtime.truthItems.filter((item) => !materializedTruthIds.has(item.id));
  }, [runtime.projectUpdates, runtime.truthItems]);

  const createUpdates = () => {
    const created = runtime.materializeAcceptedTruth();
    toast.success(created.length ? `${created.length} project update(s) prepared from accepted truth.` : "No new accepted truth to materialize.");
  };

  const applyAllReady = () => {
    if (!readyUpdates.length) {
      toast.info("No ready project updates to apply.");
      return;
    }
    readyUpdates.forEach((item) => runtime.applyProjectUpdate(item.id));
    toast.success(`${readyUpdates.length} project update(s) marked applied.`);
  };

  const exportMarkdown = async () => {
    const markdown = runtime.exportProjectUpdatesMarkdown();
    const copied = await writeClipboard(markdown).catch(() => false);
    setExportPreview(markdown);
    toast[copied ? "success" : "info"](copied ? "Project updates copied as Markdown." : "Clipboard unavailable; Markdown preview shown.");
  };

  return (
    <Card className="border-emerald-200/70">
      <CardHeader>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <PackageCheck size={18} /> Runtime Project Updates
            </CardTitle>
            <CardDescription>
              Turns accepted local truth into concrete project updates before database-backed persistence exists.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={createUpdates}>
              <RefreshCw size={14} className="mr-2" /> Prepare from truth
            </Button>
            <Button size="sm" variant="outline" onClick={applyAllReady}>
              <CheckCircle2 size={14} className="mr-2" /> Apply ready
            </Button>
            <Button size="sm" variant="outline" onClick={exportMarkdown}>
              <ClipboardCopy size={14} className="mr-2" /> Export updates
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 text-sm">
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Accepted truth</p>
            <p className="text-2xl font-semibold">{runtime.truthItems.length}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Not materialized</p>
            <p className="text-2xl font-semibold">{unmaterializedTruth.length}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Ready updates</p>
            <p className="text-2xl font-semibold">{readyUpdates.length}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Applied updates</p>
            <p className="text-2xl font-semibold">{appliedUpdates.length}</p>
          </div>
        </div>

        <div className="rounded-lg border bg-muted/20 p-3 text-sm">
          <div className="mb-2 flex items-center gap-2 font-semibold">
            <Layers size={15} /> Why this matters
          </div>
          <p className="text-muted-foreground">
            Review decisions create accepted truth. This panel prepares that truth as explicit feature, bug, task,
            knowledge, memory or documentation updates so the later database-backed vertical slice has a clear target.
          </p>
        </div>

        <div className="space-y-2">
          {(compact ? runtime.projectUpdates.slice(0, 5) : runtime.projectUpdates).map((item) => (
            <div key={item.id} className="rounded-md border p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">{item.title}</p>
                  <p className="text-muted-foreground">{item.summary}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant={item.status === "applied" ? "default" : "secondary"}>{item.status}</Badge>
                  <Badge variant="outline">{item.targetArea}</Badge>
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
          {!runtime.projectUpdates.length && (
            <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
              No project updates prepared yet. Accept or convert a Review Queue item, then prepare updates from accepted truth.
            </p>
          )}
        </div>

        {exportPreview && (
          <div className="rounded-md border bg-muted/30 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Markdown preview</p>
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap text-xs">{exportPreview}</pre>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default RuntimeProjectUpdates;
