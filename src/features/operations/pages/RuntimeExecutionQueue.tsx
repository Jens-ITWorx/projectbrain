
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
      kind: "Blocked gate",
      priority: "critical" as const,
      action: () => runtime.createTodosFromDeliveryGaps(),
      actionLabel: "Create gate todo",
    })),
    ...openTodos.slice(0, 6).map((todo) => ({
      id: todo.id,
      label: todo.title,
      description: todo.description,
      kind: `Todo · ${todo.source}`,
      priority: todo.priority,
      action: () => runtime.toggleTodo(todo.id, true),
      actionLabel: "Mark done",
    })),
    ...pendingReviews.slice(0, 4).map((review) => ({
      id: review.id,
      label: review.title,
      description: review.suggestedAction || review.description,
      kind: `Review · ${review.type}`,
      priority: review.priority,
      action: () => runtime.decideReviewItem(review.id, "accepted", "Accepted from Runtime Execution Queue."),
      actionLabel: "Accept",
    })),
    ...acceptedTruthWithoutHandoff.slice(0, 3).map((truth) => ({
      id: truth.id,
      label: truth.title,
      description: "Accepted truth exists but is not yet included in a handoff bundle.",
      kind: `Truth · ${truth.kind}`,
      priority: "important" as const,
      action: () => runtime.createHandoffBundle("codex-task", `Codex handoff for ${truth.title}`),
      actionLabel: "Create handoff",
    })),
  ].slice(0, 10);

  const runExecutionBurst = () => {
    const createdGateTodos = runtime.createTodosFromDeliveryGaps().length;
    const createdTraceTodos = runtime.createTodosFromTraceGaps().length;
    const createdReviewTodos = runtime.createTodosFromPendingReviews().length;
    if (runtime.truthItems.length) runtime.createHandoffBundle("codex-task", "Execution queue Codex handoff");
    showSuccess(`Execution burst prepared: ${createdGateTodos + createdTraceTodos + createdReviewTodos} todo(s) and latest handoff refreshed.`);
  };

  const markTopTodoDone = () => {
    const top = openTodos[0];
    if (!top) {
      showSuccess("No open todo to mark done.");
      return;
    }
    runtime.toggleTodo(top.id, true);
    showSuccess(`Marked done: ${top.title}`);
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
      showSuccess("Runtime execution queue copied");
    } catch {
      showSuccess("Runtime execution queue prepared; clipboard unavailable");
    }
  };

  return (
    <Card className="border-l-4 border-l-violet-500">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Route size={18} />
              Runtime Execution Queue
            </CardTitle>
            <CardDescription>
              Prioritized execution control for todos, blocked gates, trace gaps, pending reviews and accepted truth awaiting handoff.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={blockedGates.length ? "destructive" : "secondary"}>{blockedGates.length} blocked</Badge>
            <Badge>{openTodos.length} open todos</Badge>
            <Badge variant="outline">{traceGaps.length} trace gaps</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 xl:grid-cols-[1fr_320px]"}`}>
          <div className="space-y-2">
            {nextItems.length ? nextItems.map((item) => (
              <div key={item.id} className="rounded-md border bg-background p-3 text-sm">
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
                No execution items are currently blocking the local runtime loop. Create captures, reviews or delivery gate todos to continue.
              </div>
            )}
          </div>

          {!compact ? (
            <div className="space-y-3 rounded-md border bg-muted/20 p-3">
              <div>
                <p className="text-sm font-medium">Execution controls</p>
                <p className="text-xs text-muted-foreground">Use these to turn gaps into work, complete the top item and export the queue for handoff.</p>
              </div>
              <Button size="sm" className="w-full justify-start" onClick={runExecutionBurst}>
                <PlayCircle size={14} className="mr-2" />
                Prepare execution burst
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={markTopTodoDone}>
                <CheckCircle2 size={14} className="mr-2" />
                Mark top todo done
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={copyMarkdown}>
                <ClipboardCopy size={14} className="mr-2" />
                Export execution queue
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={() => runtime.createHandoffBundle("codex-task", "Execution queue handoff")}>
                <Sparkles size={14} className="mr-2" />
                Create execution handoff
              </Button>
            </div>
          ) : null}
        </div>

        {markdownPreview ? (
          <div className="rounded-md border bg-muted/20 p-3">
            <p className="text-sm font-medium">Execution queue markdown preview</p>
            <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded bg-background p-3 text-xs">{markdownPreview}</pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeExecutionQueue;
