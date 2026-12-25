"use client";

import { getUserFacingError } from "@/shared/lib/userFacingError";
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
      toast.error(getUserFacingError(error, "Onbekende fout bij P7-oplevering"));
    } finally {
      setBusyAction(undefined);
    }
  };

  const generateCurrentState = () => runAction("Huidige toestand gegenereerd", async () => {
    if (!isRealMode) {
      toast.info("De lokale modus gebruikt het bestaande lokale paneel Huidige toestand. Schakel over naar live modus voor blijvende P7-generatie.");
      return;
    }
    await realClient.runtimeV7.generateCurrentStateReport(projectId);
  });

  const createHandoff = () => runAction("Overdrachtsbundel gemaakt", async () => {
    if (isRealMode) {
      await realClient.runtimeV7.createHandoffBundle(projectId, {
        target: "codex-task",
        title: "P7-overdracht van systeemoplevering",
        includeAcceptedTruth: true,
        includeProjectUpdates: true,
        includeOperatingLog: true,
        autoSelectContext: true,
        selectionIntent: "Create a Codex-ready P7 persistence handoff with accepted truth, operating-log history, validation gates and do-not-break rules.",
      });
      return;
    }
    runtime.createHandoffBundle("codex-task", "P7-overdracht van lokale systeemoplevering");
  });

  const createCodexTask = () => runAction("Codex-taak gemaakt", async () => {
    if (!latestHandoff) throw new Error("Maak eerst een overdrachtsbundel.");
    if (isRealMode) {
      await realClient.runtimeV7.createCodexTaskFromHandoff(projectId, latestHandoff.id, {
        goal: "Implement the next ProjectBrain persistence increment from the P7 handoff.",
        validationCommands: ["pnpm run validate:all", "pnpm run audit:runtime", "pnpm run audit:release"],
        autoSelectContext: true,
        selectionIntent: "Implement the next ProjectBrain persistence increment from the selected P7 handoff context.",
      });
      return;
    }
    toast.info("Het lokale voorbeeld van een Codex-taak staat in Voorbeeld van Codex-taak. Blijvende Codex-taken vereisen live modus.");
  });

  const importCodexOutput = () => runAction("Codex-uitvoer geïmporteerd", async () => {
    if (!isRealMode) {
      runtime.addReviewItem({
        type: "documentation update",
        title: "Lokale import van Codex-uitvoer beoordelen",
        description: "Lokale voorbeeldimport. Blijvende import vereist P7 in live modus.",
        source: "p7-local-preview",
        priority: "important",
        confidence: 70,
        evidenceStrength: "medium",
        suggestedAction: "Beoordeel de uitvoer voordat je projectkennis vaststelt.",
      });
      return;
    }
    if (!latestCodexTask) throw new Error("Maak eerst een Codex-taak.");
    await realClient.runtimeV7.importCodexOutput(projectId, latestCodexTask.id, {
      sourceRun: `frontend-p7-${Date.now().toString(36)}`,
      summary: "Handmatige P7-import van Codex- of build-uitvoer in Beoordelingen via de frontend.",
      outputText: "Plak hier in een latere volledige integratie echte Codex- of build-uitvoer. Deze pilot toont het opslagpad.",
    });
  });

  const latestMarkdown = useMemo(() => latestHandoff?.markdown ?? "", [latestHandoff]);

  const exportSummary = async () => {
    const markdown = [
      "# ProjectBrain P7 Runtime Delivery Persistence",
      "",
      `Project: ${projectId}`,
      `Mode: ${isRealMode ? "Live gegevens" : "Mock/local"}`,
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
    toast[copied ? "success" : "info"](copied ? "P7-opleveringssamenvatting gekopieerd." : "Klembord niet beschikbaar; voorbeeld getoond.");
  };

  const hasError = currentStateResource.error || handoffResource.error || codexTaskResource.error || updatesResource.error || logResource.error;
  const loading = currentStateResource.isLoading || handoffResource.isLoading || codexTaskResource.isLoading;

  return (
    <Card className="border-border">
      <CardHeader>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <TerminalSquare size={18} /> Pilot voor opslag van systeemoplevering
            </CardTitle>
            <CardDescription>
              Stuurt P7 aan: Huidige toestand → overdrachtsbundel → Codex-taak → import van uitvoer terug naar Beoordelingen.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={isRealMode ? "default" : "outline"}>{isRealMode ? "Live gegevens" : "Lokale modus"}</Badge>
            <Badge variant="outline">{loading ? "loading" : "ready"}</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {hasError ? (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            Een of meer P7-bronnen konden niet worden geladen. Controleer de backend-URL, de databasemodus en smoke:p7.
          </div>
        ) : null}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5 text-sm">
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Huidige toestand</p><p className="text-2xl font-semibold">{currentStateReports.length}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Overdrachten</p><p className="text-2xl font-semibold">{handoffBundles.length}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Codex-taken</p><p className="text-2xl font-semibold">{codexTasks.length}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Projectupdates</p><p className="text-2xl font-semibold">{projectUpdates.length}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Logboek</p><p className="text-2xl font-semibold">{operatingLog.length}</p></div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={generateCurrentState} disabled={Boolean(busyAction)}><RefreshCw size={14} className="mr-2" />Huidige toestand genereren</Button>
          <Button size="sm" variant="outline" onClick={createHandoff} disabled={Boolean(busyAction)}><PackagePlus size={14} className="mr-2" />Overdracht maken</Button>
          <Button size="sm" variant="outline" onClick={createCodexTask} disabled={Boolean(busyAction) || !latestHandoff}>Codex-taak maken</Button>
          <Button size="sm" variant="outline" onClick={importCodexOutput} disabled={Boolean(busyAction) || (!latestCodexTask && isRealMode)}>Codex-uitvoer importeren</Button>
          <Button size="sm" variant="outline" onClick={exportSummary}><ClipboardCopy size={14} className="mr-2" />P7-samenvatting exporteren</Button>
        </div>

        {busyAction ? <p className="text-xs text-muted-foreground">Bezig: {busyAction}</p> : null}

        {(latestHandoffContextPackId || latestCodexTask?.contextPackId) ? (
          <div className="pb-tile p-3 text-sm">
            <p className="font-medium">Automatische contextselectie hoort bij het opleveringspad</p>
            <p className="mt-1 text-muted-foreground">
              Overdrachtscontext: {latestHandoffContextPackId ?? "none"} · Context van Codex-taak: {latestCodexTask?.contextPackId ?? "none"}
            </p>
          </div>
        ) : null}

        {!compact && latestHandoff ? (
          <div className="pb-tile p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium">Markdown van laatste overdracht</p>
              <Button size="sm" variant="ghost" onClick={() => { setMarkdownPreview(latestMarkdown); void copy(latestMarkdown); }}><FileText size={14} className="mr-2" />Kopiëren</Button>
            </div>
            <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap text-xs text-muted-foreground">{latestMarkdown}</pre>
          </div>
        ) : null}

        {markdownPreview && !compact ? (
          <div className="pb-tile p-3 text-sm">
            <p className="font-medium">Voorbeeld van P7-export</p>
            <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap text-xs text-muted-foreground">{markdownPreview}</pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeDeliveryPersistencePilot;
