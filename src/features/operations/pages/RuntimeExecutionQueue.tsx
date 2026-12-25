
"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ClipboardCopy, ListChecks, PlayCircle, RefreshCcw, Route, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { showSuccess } from "@/utils/toast";
import { useOperationRuntime } from "../lib/operationRuntime";

const priorityRank = { critical: 0, important: 1, normal: 2, low: 3 } as const;

type RuntimeExecutionQueueProps = {
  projectId?: string;
  compact?: boolean;
};

const RuntimeExecutionQueue = ({ projectId, compact = false }: RuntimeExecutionQueueProps) => {
  const runtime = useOperationRuntime(projectId);
  const [markdownPreview, setMarkdownPreview] = useState("");

  const openTodos = useMemo(
    () => [...runtime.todoItems]
      .filter((item) => item.status !== "done")
      .sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] || a.createdAt.localeCompare(b.createdAt)),
    [runtime.todoItems],
  );
  const blockedGates = runtime.runtimeDeliveryGates.filter((gate) => gate.status === "blocked");
  const activeGates = runtime.runtimeDeliveryGates.filter((gate) => gate.status === "in_progress");
  const traceGaps = runtime.runtimeTraceRows.filter((row) => !row.handoffBundleId || !row.logCount);
  const pendingReviews = runtime.reviewItems.filter((item) => !item.reviewStatus || item.reviewStatus === "pending");
  const acceptedTruthWithoutHandoff = runtime.truthItems.filter(
    (truth) => !runtime.handoffBundles.some((bundle) => bundle.sourceTruthItemIds.includes(truth.id)),
  );

  const nextItems = [
    ...blockedGates.map((gate) => ({
      id: `gate-${gate.id}`,
      label: gate.title,
      description: gate.nextAction,
      kind: "Geblokkeerde poort",
      priority: "critical" as const,
      action: () => runtime.createTodosFromDeliveryGaps(),
      actionLabel: "Taak voor poort maken",
    })),
    ...openTodos.slice(0, 6).map((todo) => ({
      id: todo.id,
      label: todo.title,
      description: todo.description,
      kind: `Taak · ${todo.source}`,
      priority: todo.priority,
      action: () => runtime.toggleTodo(todo.id, true),
      actionLabel: "Markeren als klaar",
    })),
    ...pendingReviews.slice(0, 4).map((review) => ({
      id: review.id,
      label: review.title,
      description: review.suggestedAction || review.description,
      kind: `Beoordeling · ${review.type}`,
      priority: review.priority,
      action: () => runtime.decideReviewItem(review.id, "accepted", "Geaccepteerd vanuit de uitvoeringswachtrij."),
      actionLabel: "Accepteren",
    })),
    ...acceptedTruthWithoutHandoff.slice(0, 3).map((truth) => ({
      id: truth.id,
      label: truth.title,
      description: "Er is vastgestelde projectkennis die nog niet in een overdrachtsbundel zit.",
      kind: `Projectkennis · ${truth.kind}`,
      priority: "important" as const,
      action: () => runtime.createHandoffBundle("codex-task", `Codex-overdracht voor ${truth.title}`),
      actionLabel: "Overdracht maken",
    })),
  ].slice(0, 10);

  const runExecutionBurst = () => {
    const createdGateTodos = runtime.createTodosFromDeliveryGaps().length;
    const createdTraceTodos = runtime.createTodosFromTraceGaps().length;
    const createdReviewTodos = runtime.createTodosFromPendingReviews().length;
    if (runtime.truthItems.length) runtime.createHandoffBundle("codex-task", "Codex-overdracht van uitvoeringswachtrij");
    showSuccess(`Uitvoeringsreeks voorbereid: ${createdGateTodos + createdTraceTodos + createdReviewTodos} taak/taken en laatste overdracht vernieuwd.`);
  };

  const markTopTodoDone = () => {
    const top = openTodos[0];
    if (!top) {
      showSuccess("Geen open taak om als klaar te markeren.");
      return;
    }
    runtime.toggleTodo(top.id, true);
    showSuccess(`Gemarkeerd als klaar: ${top.title}`);
  };

  const copyMarkdown = async () => {
    const markdown = [
      "# ProjectBrain Runtime Execution Queue",
      "",
      `Project: ${projectId ?? "unknown"}`,
      `Generated: ${new Date().toISOString()}`,
      "",
      "## Summary",
      `- Open todos: ${openTodos.length}`,
      `- Blocked gates: ${blockedGates.length}`,
      `- Active gates: ${activeGates.length}`,
      `- Trace gaps: ${traceGaps.length}`,
      `- Pending reviews: ${pendingReviews.length}`,
      `- Accepted truth without handoff: ${acceptedTruthWithoutHandoff.length}`,
      "",
      "## Next Execution Items",
      ...(nextItems.length ? nextItems.map((item) => `- [${item.priority}] ${item.kind}: ${item.label} — ${item.description}`) : ["- None"]),
    ].join("\n");
    setMarkdownPreview(markdown);
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Uitvoeringswachtrij gekopieerd");
    } catch {
      showSuccess("Uitvoeringswachtrij voorbereid; klembord niet beschikbaar");
    }
  };

  return (
    <Card className="">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Route size={18} />
              Uitvoeringswachtrij
            </CardTitle>
            <CardDescription>
              Geprioriteerde sturing van taken, geblokkeerde poorten, traceerbaarheidshiaten, openstaande beoordelingen en vastgestelde projectkennis die op overdracht wacht.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={blockedGates.length ? "destructive" : "secondary"}>{blockedGates.length} geblokkeerd</Badge>
            <Badge>{openTodos.length} open taken</Badge>
            <Badge variant="outline">{traceGaps.length} traceerbaarheidshiaten</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 xl:grid-cols-[1fr_320px]"}`}>
          <div className="space-y-2">
            {nextItems.length ? nextItems.map((item) => (
              <div key={item.id} className="pb-tile p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {item.priority === "critical" ? <AlertTriangle size={15} className="text-destructive" /> : <ListChecks size={15} className="text-muted-foreground" />}
                      <p className="font-medium">{item.label}</p>
                      <Badge variant={item.priority === "critical" ? "destructive" : item.priority === "important" ? "default" : "outline"}>{item.priority}</Badge>
                      <Badge variant="secondary">{item.kind}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{item.description}</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={item.action}>{item.actionLabel}</Button>
                </div>
              </div>
            )) : (
              <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                Geen items blokkeren nu de lokale uitvoeringscyclus. Maak vastleggingen, beoordelingen of taken voor opleveringspoorten om verder te gaan.
              </div>
            )}
          </div>

          {!compact ? (
            <div className="pb-tile space-y-3 p-3">
              <div>
                <p className="text-sm font-medium">Uitvoeringsbesturing</p>
                <p className="text-xs text-muted-foreground">Gebruik deze om hiaten om te zetten in werk, het bovenste item af te ronden en de wachtrij te exporteren voor overdracht.</p>
              </div>
              <Button size="sm" className="w-full justify-start" onClick={runExecutionBurst}>
                <PlayCircle size={14} className="mr-2" />
                Uitvoeringsreeks voorbereiden
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={markTopTodoDone}>
                <CheckCircle2 size={14} className="mr-2" />
                Bovenste taak als klaar markeren
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={copyMarkdown}>
                <ClipboardCopy size={14} className="mr-2" />
                Uitvoeringswachtrij exporteren
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={() => runtime.createHandoffBundle("codex-task", "Overdracht van uitvoeringswachtrij")}>
                <Sparkles size={14} className="mr-2" />
                Uitvoeringsoverdracht maken
              </Button>
            </div>
          ) : null}
        </div>

        {markdownPreview ? (
          <div className="pb-tile p-3">
            <p className="text-sm font-medium">Markdown-voorbeeld van uitvoeringswachtrij</p>
            <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded bg-background p-3 text-xs">{markdownPreview}</pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeExecutionQueue;
