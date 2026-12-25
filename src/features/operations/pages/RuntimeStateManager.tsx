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
    { label: "Vastleggingen", value: runtime.captureItems.length },
    { label: "Beoordelingen", value: runtime.reviewItems.length },
    { label: "AI-uitvoeringen", value: runtime.aiActionRuns.length },
    { label: "Vastgestelde projectkennis", value: runtime.truthItems.length },
    { label: "Projectupdates", value: runtime.projectUpdates.length },
    { label: "Overdrachten", value: runtime.handoffBundles.length },
    { label: "Open taken", value: runtime.todoItems.filter((item) => item.status !== "done").length },
    { label: "Logboekitems", value: runtime.operatingLog.length },
  ], [runtime.aiActionRuns.length, runtime.captureItems.length, runtime.handoffBundles.length, runtime.operatingLog.length, runtime.projectUpdates.length, runtime.reviewItems.length, runtime.todoItems, runtime.truthItems.length]);

  const exportRuntime = async () => {
    const exported = runtime.exportRuntime();
    setPayload(exported);
    setLastAction("Lokale runtime-JSON geëxporteerd");
    try {
      await navigator.clipboard?.writeText(exported);
      showSuccess("Lokale runtime-JSON geëxporteerd en gekopieerd");
    } catch {
      showSuccess("Lokale runtime-JSON hieronder geëxporteerd");
    }
  };


  const exportMarkdown = async () => {
    const exported = runtime.exportRuntimeMarkdown();
    setPayload(exported);
    setLastAction("Samenvatting van lokale runtime als markdown geëxporteerd");
    try {
      await navigator.clipboard?.writeText(exported);
      showSuccess("Samenvatting van lokale runtime als markdown gekopieerd");
    } catch {
      showSuccess("Samenvatting van lokale runtime als markdown hieronder geëxporteerd");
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
    setLastAction("Lokale runtime teruggezet naar de beginstatus van het project");
    showSuccess("Lokale runtime teruggezet");
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Lokale runtime-status</CardTitle>
            <CardDescription>
              {compact
                ? "Exporteer of reset de gedeelde lokale stroom Vastleggen → Beoordelingen → AI-operaties zonder de backend aan te raken."
                : "Exporteer, importeer of reset de gedeelde lokale stroom Vastleggen → Beoordelingen → AI-operaties zonder de backend aan te raken."}
            </CardDescription>
          </div>
          <Badge variant="outline">localStorage · per project</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
          {counts.map((item) => (
            <div key={item.label} className="pb-tile p-3 text-sm">
              <p className="text-xs text-muted-foreground">{item.label}</p>
              <p className="text-2xl font-semibold">{item.value}</p>
            </div>
          ))}
        </div>

        {!compact ? (
          <Textarea
            value={payload}
            onChange={(event) => setPayload(event.target.value)}
            placeholder="Plak hier geëxporteerde ProjectBrain-runtime-JSON, exporteer JSON of maak een markdownsamenvatting."
            className="min-h-32 font-mono text-xs"
          />
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={exportRuntime}>
            <Download size={14} className="mr-2" />
            JSON exporteren
          </Button>
          <Button size="sm" variant="outline" onClick={exportMarkdown}>
            <FileText size={14} className="mr-2" />
            Markdown exporteren
          </Button>
          {!compact ? (
            <Button size="sm" variant="outline" onClick={importRuntime} disabled={!payload.trim()}>
              <Upload size={14} className="mr-2" />
              JSON importeren
            </Button>
          ) : null}
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="sm" variant="outline">
                <RotateCcw size={14} className="mr-2" />
                Lokale runtime resetten
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Lokale runtime-status resetten?</AlertDialogTitle>
                <AlertDialogDescription>
                  Hiermee zet je de lokale runtime van het project terug naar de beginstatus. Exporteer eerst JSON als je de huidige vastleggingen, beoordelingen, overdrachten of logboekitems wilt bewaren.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Huidige status behouden</AlertDialogCancel>
                <AlertDialogAction onClick={resetRuntime}>
                  Lokale runtime resetten
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>

        {compact && payload ? (
          <div className="pb-tile p-3 text-sm">
            <p className="font-medium">Voorbeeld van export</p>
            <pre className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap text-xs text-muted-foreground">{payload}</pre>
          </div>
        ) : null}

        {lastAction ? <p className="text-sm text-muted-foreground">Laatste actie: {lastAction}</p> : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeStateManager;
