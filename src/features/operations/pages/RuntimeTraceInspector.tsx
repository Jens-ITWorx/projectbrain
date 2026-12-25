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
  if (stage === "handoff") return "Overdracht gereed";
  if (stage === "truth") return "Vastgestelde projectkennis";
  if (stage === "review") return "Beoordeling in afwachting";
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
      showSuccess("Trace als markdown gekopieerd");
    } catch {
      showSuccess("Trace als markdown voorbereid; klembord niet beschikbaar in deze browser");
    }
  };

  const createSuggestedHandoff = () => {
    if (!runtime.truthItems.length) {
      showSuccess("Keur een item in Beoordelingen goed of zet het om voordat je een traceoverdracht maakt");
      return;
    }
    const bundle = runtime.createHandoffBundle("codex-task", "Codex-overdracht voor trace");
    showSuccess(bundle ? "Traceoverdracht aangemaakt" : "Traceoverdracht kon niet worden aangemaakt");
  };

  const runGuidedSlice = () => {
    const result = runtime.runGuidedVerticalSlice();
    showSuccess(result?.message ?? "Begeleide trace kon niet worden aangemaakt");
  };

  return (
    <Card className="">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <GitCommitVertical size={18} />
              Traceinspecteur
            </CardTitle>
            <CardDescription>
              Toont of lokaal werk daadwerkelijk is doorgegaan van vastleggen naar beoordelen, vastgestelde projectkennis, overdracht en trace.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge>{runtime.runtimeTraceRows.length} {runtime.runtimeTraceRows.length === 1 ? "tracerij" : "tracerijen"}</Badge>
            <Badge variant="outline">{handoffReady} klaar voor overdracht</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 text-sm">
          <div className="pb-tile p-3">
            <p className="text-xs text-muted-foreground">Alleen vastgelegd</p>
            <p className="text-2xl font-semibold">{capturedOnly}</p>
          </div>
          <div className="pb-tile p-3">
            <p className="text-xs text-muted-foreground">Beoordeling in afwachting</p>
            <p className="text-2xl font-semibold">{reviewPending}</p>
          </div>
          <div className="pb-tile p-3">
            <p className="text-xs text-muted-foreground">Vastgestelde projectkennis</p>
            <p className="text-2xl font-semibold">{truthReady}</p>
          </div>
          <div className="pb-tile p-3">
            <p className="text-xs text-muted-foreground">Overdracht gereed</p>
            <p className="text-2xl font-semibold">{handoffReady}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={runGuidedSlice}>
            <PlayCircle size={14} className="mr-2" />
            Voorbeeldtrace aanmaken
          </Button>
          <Button size="sm" variant="outline" onClick={createSuggestedHandoff} disabled={!runtime.truthItems.length}>
            <PackagePlus size={14} className="mr-2" />
            Traceoverdracht maken
          </Button>
          <Button size="sm" variant="outline" onClick={copyTrace} disabled={!runtime.runtimeTraceRows.length}>
            <ClipboardCopy size={14} className="mr-2" />
            Trace-markdown kopiëren
          </Button>
        </div>

        {rows.length ? (
          <div className="space-y-3">
            {rows.map((row) => (
              <div key={row.id} className="pb-tile p-3 text-sm">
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
                  <span>Vastlegging: {row.captureId ?? "—"}</span>
                  <span>Beoordeling: {row.reviewItemId ?? "—"}</span>
                  <span>Projectkennis: {row.truthItemId ?? "—"}</span>
                  <span>Overdracht: {row.handoffBundleId ?? "—"}</span>
                  <span>Logs: {row.logCount}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
            Nog geen tracerijen. Voeg een vastlegging toe, start Mission Control of maak een begeleid voorbeeld van een trace.
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default RuntimeTraceInspector;
