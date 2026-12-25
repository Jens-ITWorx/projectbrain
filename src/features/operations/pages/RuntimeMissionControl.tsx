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
    showSuccess(result?.message ?? "Begeleide doorsnede kon niet worden gemaakt");
  };

  const prepareProjectUpdates = () => {
    const created = runtime.materializeAcceptedTruth();
    showSuccess(created.length ? `${created.length} ${created.length === 1 ? "projectupdate" : "projectupdates"} voorbereid op basis van vastgestelde projectkennis` : "Geen nieuwe vastgestelde projectkennis om voor te bereiden");
  };

  const applyReadyProjectUpdates = () => {
    if (!readyUpdates.length) {
      showSuccess("Geen klare projectupdates om toe te passen");
      return;
    }
    readyUpdates.forEach((item) => runtime.applyProjectUpdate(item.id));
    showSuccess(`${readyUpdates.length} ${readyUpdates.length === 1 ? "projectupdate" : "projectupdates"} als toegepast gemarkeerd`);
  };

  const createCodexHandoff = () => {
    if (!runtime.truthItems.length) {
      showSuccess("Accepteer of zet eerst een beoordelingsitem om voordat je een Codex-overdracht maakt");
      return;
    }
    const bundle = runtime.createHandoffBundle("codex-task", "Codex-overdracht van controlepaneel");
    showSuccess(bundle ? `${bundle.title} created` : "Codex-overdracht kon niet worden gemaakt");
  };

  const exportMissionMarkdown = async () => {
    const markdown = runtimeSummaryMarkdown(runtime);
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Markdown van controlepaneel gekopieerd");
    } catch {
      showSuccess("Markdown van controlepaneel voorbereid; klembord niet beschikbaar in deze browser");
    }
  };

  const importCodexOutput = () => {
    const capture = runtime.addCapture({
      type: "codex output",
      content: "Import van Codex-uitvoer vanuit het controlepaneel. Beoordeel gewijzigde bestanden, regressies, beslissingen, documentatie-updates en kandidaten voor geheugenregels voordat je projectkennis accepteert.",
    });
    if (capture) {
      runtime.addReviewItem({
        type: "documentation update",
        title: "Beoordeel import van Codex-uitvoer uit controlepaneel",
        description: "Geïmporteerde Codex-uitvoer moet worden beoordeeld voordat het projectgeheugen, documentatie of vastgestelde projectkennis wordt.",
        source: "mission-control",
        priority: "important",
        confidence: 82,
        evidenceStrength: "medium",
        linkedCaptureItemId: capture.id,
      });
      runtime.addOperatingLog("Codex-uitvoer uit controlepaneel geïmporteerd", `Vastlegging ${capture.id} is vanuit het controlepaneel klaargezet voor beoordeling.`, [capture.id], "codex run");
      showSuccess("Codex-uitvoer klaargezet voor beoordeling");
    }
  };

  return (
    <Card className="">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck size={18} />
              Controlepaneel
            </CardTitle>
            <CardDescription>
              Eén paneel om de keten Vastleggen → Beoordeling → Vastgestelde projectkennis → Overdracht → Codex of Huidige toestand te bewijzen zonder de cockpit te verlaten.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge>{readyForCodex ? "Codex-ready" : "Vastgestelde projectkennis nodig"}</Badge>
            <Badge variant="outline">{pendingReviews.length} openstaand</Badge>
            <Badge variant="secondary">{openTodos.length} taken</Badge>
            <Badge variant="outline">{readyUpdates.length} updates</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`grid gap-3 ${compact ? "grid-cols-2 md:grid-cols-4" : "grid-cols-2 md:grid-cols-4 xl:grid-cols-8"} text-sm`}>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Vastleggingen</p><p className="text-2xl font-semibold">{runtime.captureItems.length}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">In afwachting</p><p className="text-2xl font-semibold">{pendingReviews.length}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Projectkennis</p><p className="text-2xl font-semibold">{runtime.truthItems.length}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Overdrachten</p><p className="text-2xl font-semibold">{runtime.handoffBundles.length}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Updates</p><p className="text-2xl font-semibold">{runtime.projectUpdates.length}</p></div>
          {!compact ? <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">AI-uitvoeringen</p><p className="text-2xl font-semibold">{runtime.aiActionRuns.length}</p></div> : null}
          {!compact ? <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Spoor</p><p className="text-2xl font-semibold">{runtime.operatingLog.length}</p></div> : null}
          {!compact ? <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Open taken</p><p className="text-2xl font-semibold">{openTodos.length}</p></div> : null}
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <div className="pb-tile p-3 text-sm">
            <p className="font-medium">Laatste vastgestelde projectkennis</p>
            <p className="mt-1 text-muted-foreground">
              {latestTruth ? `${latestTruth.title} · ${latestTruth.kind} · ${latestTruth.confidence}% zekerheid` : "Nog geen vastgestelde projectkennis. Voer de begeleide doorsnede uit of accepteer een item in Beoordelingen."}
            </p>
          </div>
          <div className="pb-tile p-3 text-sm">
            <p className="font-medium">Laatste overdracht</p>
            <p className="mt-1 text-muted-foreground">
              {latestHandoff ? `${latestHandoff.title} · ${latestHandoff.target} · ${latestHandoff.qualityScore}% kwaliteit` : "Nog geen overdracht. Maak er een van vastgestelde projectkennis."}
            </p>
          </div>
        </div>

        <div className="pb-tile p-3 text-sm">
          <p className="font-medium">Gereedheid van projectupdates</p>
          <p className="mt-1 text-muted-foreground">{readyUpdates.length} klare {readyUpdates.length === 1 ? "update" : "updates"}, {appliedUpdates.length} toegepaste {appliedUpdates.length === 1 ? "update" : "updates"}. Bereid vastgestelde projectkennis voor als projectupdates voordat je overstapt op blijvende stromen met database.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={runGuidedSlice}>
            <PlayCircle size={14} className="mr-2" />
            Volledige lokale flow uitvoeren
          </Button>
          <Button size="sm" variant="outline" onClick={prepareProjectUpdates} disabled={!runtime.truthItems.length}>
            <PackagePlus size={14} className="mr-2" />
            Projectupdates voorbereiden
          </Button>
          <Button size="sm" variant="outline" onClick={applyReadyProjectUpdates} disabled={!readyUpdates.length}>
            <FileDown size={14} className="mr-2" />
            Klare updates toepassen
          </Button>
          <Button size="sm" variant="outline" onClick={createCodexHandoff} disabled={!runtime.truthItems.length}>
            <PackagePlus size={14} className="mr-2" />
            Codex-overdracht maken
          </Button>
          <Button size="sm" variant="outline" onClick={exportMissionMarkdown} disabled={!readyForState}>
            <ClipboardCopy size={14} className="mr-2" />
            Markdown van controlepaneel kopiëren
          </Button>
          <Button size="sm" variant="outline" onClick={importCodexOutput}>
            <FileDown size={14} className="mr-2" />
            Voorbeeld van Codex-uitvoer importeren
          </Button>
        </div>

        {latestCodexHandoff ? (
          <div className="pb-tile p-3 text-sm">
            <p className="font-medium">Codex-overdracht is klaar</p>
            <p className="mt-1 text-muted-foreground">
              {latestCodexHandoff.title} bevat {latestCodexHandoff.sourceTruthItemIds.length} {latestCodexHandoff.sourceTruthItemIds.length === 1 ? "item" : "items"} met vastgestelde projectkennis en kan worden gekopieerd uit het voorbeeld van de Codex-taak.
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeMissionControl;
