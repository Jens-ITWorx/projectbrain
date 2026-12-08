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
  <div className="rounded-md border p-3">
    <p className="text-xs font-semibold uppercase text-muted-foreground">{label}</p>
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
      action("Codex Task copied", "Copied full task text to clipboard");
    } catch {
      action("Codex Task copy prepared", "Clipboard unavailable; task text is shown in preview activity");
    }
  };

  const createRuntimeCodexHandoff = () => {
    const bundle = createHandoffBundle("codex-task", `Codex handoff for ${task?.goal ?? "current task"}`, autoSelection ? {
      primaryContextPackId: autoPrimaryContextPackId,
      selectedContextPackIds: autoSelection.selectedContextPackIds,
      decisionSummary: autoSelection.decisionSummary,
      candidateCount: autoSelection.candidates.length,
    } : undefined);
    if (bundle) {
      action("Codex handoff created", `Created ${bundle.title} with ${bundle.qualityScore}% quality`);
    } else {
      action("Codex handoff not created", "No project runtime available for handoff creation");
    }
  };

  const importOutput = () => {
    const capture = addCapture({
      type: "codex output",
      content: `Codex output import for ${task?.goal ?? "current task"}. Validate changed files, decisions, regressions and lessons before project truth updates.`,
    });
    if (capture) {
      addReviewItem({
        type: "documentation update",
        title: `Review imported Codex output for ${task?.goal ?? "task"}`,
        description: "Imported Codex output should be reviewed for changed features, regressions, decisions and memory-rule candidates.",
        source: "codex-task-preview",
        priority: "important",
        confidence: 78,
        evidenceStrength: "medium",
        linkedCaptureItemId: capture.id,
      });
      addOperatingLog("Codex output imported", `Codex output capture ${capture.id} queued for Review Queue.`, [capture.id], "codex run");
    }
    action("Codex output import queued", "Imported output as Capture and Review Queue runtime preview");
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <CardTitle>Codex Task Export Preview</CardTitle>
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">{task?.approvalState ?? "pending"}</Badge>
            <Badge variant="secondary">preview only - no Codex integration</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {field("Goal", task?.goal)}
        <div className="rounded-md border border-primary/30 bg-primary/5 p-3 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-medium">Automatic context for this Codex task</p>
              <CardDescription className="mt-1">The task preview now uses the same deterministic selector as Context Packs, so the exported handoff carries the best matching pack instead of relying only on the manually active pack.</CardDescription>
            </div>
            <Badge variant="outline">{selectionState.isLoading ? "scoring" : `${autoSelection?.candidates.length ?? 0} candidate(s)`}</Badge>
          </div>
          <p className="mt-2 text-muted-foreground">
            Primary: <span className="font-medium text-foreground">{autoPrimaryContextPackId ?? "No context pack selected"}</span>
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
          {field("Context pack", autoPrimaryContextPackId)}
          {field("Constraints", task?.constraints)}
          {field("Relevant files", task?.relevantFiles)}
          {field("Do-not-break rules", task?.doNotBreakRules)}
          {field("Validation commands", task?.validationCommands)}
          {field("Expected report format", task?.expectedReportFormat)}
        </div>
        {field("Output import instructions", task?.outputImportInstructions)}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={copyTask}>
            <ClipboardCopy size={14} className="mr-2" />
            Copy task
          </Button>
          <Button size="sm" variant="outline" onClick={createRuntimeCodexHandoff}>
            <PackagePlus size={14} className="mr-2" />
            Create runtime handoff
          </Button>
          <Button size="sm" variant="outline" onClick={() => action("Codex Task preview saved as template", "Saved as reusable task template preview")}>
            <Save size={14} className="mr-2" />
            Save as template preview
          </Button>
          <Button size="sm" variant="outline" onClick={importOutput}>
            <FileDown size={14} className="mr-2" />
            Import Codex output preview
          </Button>
        </div>
        {latestCodexHandoff ? (
          <div className="rounded-md border border-primary/30 bg-primary/5 p-3 text-sm">
            <p className="font-medium">Runtime handoff attached</p>
            <p className="mt-1 text-muted-foreground">
              {latestCodexHandoff.title} · {latestCodexHandoff.qualityScore}% quality · {latestCodexHandoff.sourceTruthItemIds.length} accepted truth item(s)
              {latestCodexHandoff.contextSelection?.primaryContextPackId ? ` · context ${latestCodexHandoff.contextSelection.primaryContextPackId}` : ""}
            </p>
          </div>
        ) : null}
        {copiedText ? (
          <div className="rounded-md border bg-muted/30 p-3 text-sm">
            <p className="font-medium">Copied task text preview</p>
            <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-xs text-muted-foreground">{copiedText}</pre>
          </div>
        ) : null}
        <div className="rounded-md border bg-muted/30 p-3 text-sm">
          <p className="font-medium">Preview activity</p>
          {activity.length ? activity.map((item) => <p key={item} className="text-muted-foreground">{item}</p>) : (
            <p className="text-muted-foreground">No task preview action yet.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default CodexTaskPreview;
