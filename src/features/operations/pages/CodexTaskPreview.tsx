"use client";

import { useMemo, useState } from "react";
import { ClipboardCopy, FileDown, PackagePlus, Save } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { useProjectContextPackSelectionData } from "@/shared/hooks/useProjectData";
import type { CodexTask } from "@/shared/lib/model";
import { showSuccess } from "@/utils/toast";
import { useOperationRuntime } from "../lib/operationRuntime";

type CodexTaskPreviewProps = {
  task?: CodexTask;
};

const field = (label: string, value: string | string[] | undefined) => (
  <div className="pb-tile p-3">
    <p className="text-xs font-semibold text-muted-foreground">{label}</p>
    {Array.isArray(value) ? (
      <div className="mt-2 space-y-1">
        {value.map((item) => <p key={item} className="text-sm">- {item}</p>)}
      </div>
    ) : (
      <p className="mt-2 text-sm text-muted-foreground">{value ?? "Not set"}</p>
    )}
  </div>
);

const taskText = (task?: CodexTask, handoffMarkdown?: string, contextPackId?: string) => [
  "# Codex Task",
  "",
  `Goal: ${task?.goal ?? "Not set"}`,
  `Context Pack: ${contextPackId ?? task?.contextPackId ?? "Not set"}`,
  "",
  "## Constraints",
  ...((task?.constraints ?? []).length ? (task?.constraints ?? []).map((item) => `- ${item}`) : ["- Not set"]),
  "",
  "## Relevant Files",
  ...((task?.relevantFiles ?? []).length ? (task?.relevantFiles ?? []).map((item) => `- ${item}`) : ["- Not set"]),
  "",
  "## Validation Commands",
  ...((task?.validationCommands ?? []).length ? (task?.validationCommands ?? []).map((item) => `- ${item}`) : ["- Not set"]),
  "",
  "## Expected Report",
  task?.expectedReportFormat ?? "Not set",
  "",
  "## Output Import Instructions",
  task?.outputImportInstructions ?? "Not set",
  "",
  handoffMarkdown ? "## Runtime Handoff Context" : "",
  handoffMarkdown ?? "",
].filter(Boolean).join("\n");

const CodexTaskPreview = ({ task }: CodexTaskPreviewProps) => {
  const [activity, setActivity] = useState<string[]>([]);
  const [copiedText, setCopiedText] = useState<string | undefined>();
  const selectionRequest = useMemo(() => ({
    mode: "codex" as const,
    intent: task?.goal ?? "Create a Codex task from the current runtime handoff and preserve review-before-truth semantics.",
    maxPacks: 3,
  }), [task?.goal]);
  const selectionState = useProjectContextPackSelectionData(task?.projectId, selectionRequest, task?.contextPackId);
  const autoSelection = selectionState.data;
  const autoPrimaryContextPackId = autoSelection?.primaryContextPackId ?? task?.contextPackId;
  const { addCapture, addReviewItem, addOperatingLog, createHandoffBundle, handoffBundles } = useOperationRuntime(task?.projectId);
  const latestCodexHandoff = handoffBundles.find((bundle) => bundle.target === "codex-task");

  const action = (label: string, message: string) => {
    setActivity((items) => [`${new Date().toLocaleTimeString()} - ${message}`, ...items].slice(0, 4));
    showSuccess(label);
  };

  const copyTask = async () => {
    const text = taskText(task, latestCodexHandoff?.markdown, autoPrimaryContextPackId);
    setCopiedText(text);
    try {
      await navigator.clipboard?.writeText(text);
      action("Codex-taak gekopieerd", "Volledige tekst van de taak naar het klembord gekopieerd");
    } catch {
      action("Kopie van Codex-taak voorbereid", "Klembord niet beschikbaar; de tekst van de taak staat in de voorbeeldactiviteit");
    }
  };

  const createRuntimeCodexHandoff = () => {
    const bundle = createHandoffBundle("codex-task", `Codex-overdracht voor ${task?.goal ?? "huidige taak"}`, autoSelection ? {
      primaryContextPackId: autoPrimaryContextPackId,
      selectedContextPackIds: autoSelection.selectedContextPackIds,
      decisionSummary: autoSelection.decisionSummary,
      candidateCount: autoSelection.candidates.length,
    } : undefined);
    if (bundle) {
      action("Codex-overdracht gemaakt", `Gemaakt: ${bundle.title} with ${bundle.qualityScore}% kwaliteit`);
    } else {
      action("Codex-overdracht niet gemaakt", "Geen projectsysteem beschikbaar om een overdracht te maken");
    }
  };

  const importOutput = () => {
    const capture = addCapture({
      type: "codex output",
      content: `Import van Codex-uitvoer voor ${task?.goal ?? "huidige taak"}. Controleer gewijzigde bestanden, beslissingen, regressies en lessen voordat de vastgestelde projectkennis wordt bijgewerkt.`,
    });
    if (capture) {
      addReviewItem({
        type: "documentation update",
        title: `Beoordeel geïmporteerde Codex-uitvoer voor ${task?.goal ?? "task"}`,
        description: "Geïmporteerde Codex-uitvoer moet worden beoordeeld op gewijzigde functies, regressies, beslissingen en kandidaten voor geheugenregels.",
        source: "codex-task-preview",
        priority: "important",
        confidence: 78,
        evidenceStrength: "medium",
        linkedCaptureItemId: capture.id,
      });
      addOperatingLog("Codex-uitvoer geïmporteerd", `Vastlegging van Codex-uitvoer ${capture.id} klaargezet voor Beoordelingen.`, [capture.id], "codex run");
    }
    action("Import van Codex-uitvoer in wachtrij gezet", "Uitvoer geïmporteerd als vastlegging en voorbeeld voor Beoordelingen");
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <CardTitle>Voorbeeld van export van Codex-taak</CardTitle>
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">{task?.approvalState ?? "pending"}</Badge>
            <Badge variant="secondary">alleen voorbeeld, geen Codex-koppeling</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {field("Goal", task?.goal)}
        <div className="pb-tile p-3 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-medium">Automatische context voor deze Codex-taak</p>
              <CardDescription className="mt-1">Het taakvoorbeeld gebruikt nu dezelfde vaste selectie als contextpakketten. De geëxporteerde overdracht bevat zo het best passende pakket in plaats van alleen het handmatig actieve pakket.</CardDescription>
            </div>
            <Badge variant="outline">{selectionState.isLoading ? "scoring" : `${autoSelection?.candidates.length ?? 0} ${(autoSelection?.candidates.length ?? 0) === 1 ? "candidate" : "candidates"}`}</Badge>
          </div>
          <p className="mt-2 text-muted-foreground">
            Primair: <span className="font-medium text-foreground">{autoPrimaryContextPackId ?? "Geen contextpakket gekozen"}</span>
          </p>
          {autoSelection?.decisionSummary ? <p className="mt-1 text-muted-foreground">{autoSelection.decisionSummary}</p> : null}
          {autoSelection?.candidates.slice(0, 3).length ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {autoSelection.candidates.slice(0, 3).map((candidate) => (
                <Badge key={candidate.contextPackId} variant="secondary">{candidate.title} · {candidate.score}</Badge>
              ))}
            </div>
          ) : null}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {field("Contextpakket", autoPrimaryContextPackId)}
          {field("Constraints", task?.constraints)}
          {field("Relevante bestanden", task?.relevantFiles)}
          {field("Regels om niet te breken", task?.doNotBreakRules)}
          {field("Controlecommando's", task?.validationCommands)}
          {field("Verwacht rapportformaat", task?.expectedReportFormat)}
        </div>
        {field("Instructies voor het importeren van uitvoer", task?.outputImportInstructions)}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={copyTask}>
            <ClipboardCopy size={14} className="mr-2" />
            Taak kopiëren
          </Button>
          <Button size="sm" variant="outline" onClick={createRuntimeCodexHandoff}>
            <PackagePlus size={14} className="mr-2" />
            Systeemoverdracht maken
          </Button>
          <Button size="sm" variant="outline" onClick={() => action("Voorbeeld van Codex-taak opgeslagen als sjabloon", "Opgeslagen als voorbeeld van herbruikbaar taaksjabloon")}>
            <Save size={14} className="mr-2" />
            Opslaan als sjabloonvoorbeeld
          </Button>
          <Button size="sm" variant="outline" onClick={importOutput}>
            <FileDown size={14} className="mr-2" />
            Voorbeeld van Codex-uitvoer importeren
          </Button>
        </div>
        {latestCodexHandoff ? (
          <div className="pb-tile p-3 text-sm">
            <p className="font-medium">Systeemoverdracht gekoppeld</p>
            <p className="mt-1 text-muted-foreground">
              {latestCodexHandoff.title} · {latestCodexHandoff.qualityScore}% kwaliteit · {latestCodexHandoff.sourceTruthItemIds.length} {latestCodexHandoff.sourceTruthItemIds.length === 1 ? "item" : "items"} met vastgestelde projectkennis
              {latestCodexHandoff.contextSelection?.primaryContextPackId ? ` · context ${latestCodexHandoff.contextSelection.primaryContextPackId}` : ""}
            </p>
          </div>
        ) : null}
        {copiedText ? (
          <div className="pb-tile p-3 text-sm">
            <p className="font-medium">Voorbeeld van gekopieerde taaktekst</p>
            <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-xs text-muted-foreground">{copiedText}</pre>
          </div>
        ) : null}
        <div className="pb-tile p-3 text-sm">
          <p className="font-medium">Voorbeeldactiviteit</p>
          {activity.length ? activity.map((item) => <p key={item} className="text-muted-foreground">{item}</p>) : (
            <p className="text-muted-foreground">Nog geen actie in het taakvoorbeeld.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default CodexTaskPreview;
