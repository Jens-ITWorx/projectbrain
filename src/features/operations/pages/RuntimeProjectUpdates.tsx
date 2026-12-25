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
    toast.success(created.length ? `${created.length} ${created.length === 1 ? "projectupdate" : "projectupdates"} voorbereid op basis van vastgestelde projectkennis.` : "Geen nieuwe vastgestelde projectkennis om aan te maken.");
  };

  const applyAllReady = () => {
    if (!readyUpdates.length) {
      toast.info("Geen gereedstaande projectupdates om toe te passen.");
      return;
    }
    readyUpdates.forEach((item) => runtime.applyProjectUpdate(item.id));
    toast.success(`${readyUpdates.length} ${readyUpdates.length === 1 ? "projectupdate" : "projectupdates"} als toegepast gemarkeerd.`);
  };

  const exportMarkdown = async () => {
    const markdown = runtime.exportProjectUpdatesMarkdown();
    const copied = await writeClipboard(markdown).catch(() => false);
    setExportPreview(markdown);
    toast[copied ? "success" : "info"](copied ? "Projectupdates als markdown gekopieerd." : "Klembord niet beschikbaar; markdown-voorbeeld getoond.");
  };

  return (
    <Card className="border-info/30">
      <CardHeader>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <PackageCheck size={18} /> Projectupdates van het systeem
            </CardTitle>
            <CardDescription>
              Zet lokaal vastgestelde projectkennis om in concrete projectupdates, voordat opslag in een database bestaat.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={createUpdates}>
              <RefreshCw size={14} className="mr-2" /> Voorbereiden vanuit projectkennis
            </Button>
            <Button size="sm" variant="outline" onClick={applyAllReady}>
              <CheckCircle2 size={14} className="mr-2" /> Gereedstaande toepassen
            </Button>
            <Button size="sm" variant="outline" onClick={exportMarkdown}>
              <ClipboardCopy size={14} className="mr-2" /> Updates exporteren
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 text-sm">
          <div className="pb-tile p-3">
            <p className="text-xs text-muted-foreground">Vastgestelde projectkennis</p>
            <p className="text-2xl font-semibold">{runtime.truthItems.length}</p>
          </div>
          <div className="pb-tile p-3">
            <p className="text-xs text-muted-foreground">Niet aangemaakt</p>
            <p className="text-2xl font-semibold">{unmaterializedTruth.length}</p>
          </div>
          <div className="pb-tile p-3">
            <p className="text-xs text-muted-foreground">Klare updates</p>
            <p className="text-2xl font-semibold">{readyUpdates.length}</p>
          </div>
          <div className="pb-tile p-3">
            <p className="text-xs text-muted-foreground">Toegepaste updates</p>
            <p className="text-2xl font-semibold">{appliedUpdates.length}</p>
          </div>
        </div>

        <div className="pb-tile p-3 text-sm">
          <div className="mb-2 flex items-center gap-2 font-semibold">
            <Layers size={15} /> Waarom dit telt
          </div>
          <p className="text-muted-foreground">
            Beoordelingsbeslissingen leveren vastgestelde projectkennis op. Dit paneel bereidt die kennis voor als expliciete updates voor functies, bugs, taken, kennis, geheugen of documentatie, zodat de latere doorsnede met database een duidelijk doel heeft.
          </p>
        </div>

        <div className="space-y-2">
          {(compact ? runtime.projectUpdates.slice(0, 5) : runtime.projectUpdates).map((item) => (
            <div key={item.id} className="pb-tile p-3 text-sm">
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
                  <FileCheck2 size={14} className="mr-2" /> Markeren als toegepast
                </Button>
              </div>
            </div>
          ))}
          {!runtime.projectUpdates.length && (
            <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
              Nog geen projectupdates voorbereid. Keur een item in Beoordelingen goed of zet het om en bereid daarna updates voor vanuit vastgestelde projectkennis.
            </p>
          )}
        </div>

        {exportPreview && (
          <div className="pb-tile p-3">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">Markdown-voorbeeld</p>
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap text-xs">{exportPreview}</pre>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default RuntimeProjectUpdates;
