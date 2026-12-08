"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, ClipboardCopy, Play, TimerReset } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { Textarea } from "@/components/ui/textarea";
import { showSuccess } from "@/utils/toast";
import { useOperationRuntime } from "../lib/operationRuntime";

type RuntimeWorkSessionPanelProps = {
  projectId?: string;
  compact?: boolean;
};

const RuntimeWorkSessionPanel = ({ projectId, compact = false }: RuntimeWorkSessionPanelProps) => {
  const runtime = useOperationRuntime(projectId);
  const [resultSummary, setResultSummary] = useState("Completed the selected runtime work item and updated the local execution trace.");
  const [markdownPreview, setMarkdownPreview] = useState("");

  const activeSessions = runtime.workSessions.filter((item) => item.status === "active");
  const completedSessions = runtime.workSessions.filter((item) => item.status === "completed");
  const topTodo = runtime.todoItems.find((item) => item.status !== "done");
  const topReview = runtime.reviewItems.find((item) => !item.reviewStatus || item.reviewStatus === "pending");
  const unhandoffedTruth = runtime.truthItems.find((truth) => !runtime.handoffBundles.some((bundle) => bundle.sourceTruthItemIds.includes(truth.id)));

  const nextAction = useMemo(() => {
    if (topTodo) return { title: topTodo.title, objective: topTodo.description, source: "todo" as const, linkedEntityIds: [topTodo.id, ...topTodo.linkedEntityIds] };
    if (topReview) return { title: `Review: ${topReview.title}`, objective: topReview.suggestedAction, source: "review" as const, linkedEntityIds: [topReview.id] };
    if (unhandoffedTruth) return { title: `Create handoff for ${unhandoffedTruth.title}`, objective: "Turn accepted truth into a context/Codex handoff bundle.", source: "trace" as const, linkedEntityIds: [unhandoffedTruth.id] };
    return { title: "Runtime maintenance sweep", objective: "Inspect current state, export runtime markdown and keep the project ready for P2/P3.", source: "manual" as const, linkedEntityIds: [] };
  }, [topTodo, topReview, unhandoffedTruth]);

  const startNextSession = () => {
    const session = runtime.startWorkSession(nextAction);
    showSuccess(session ? "Runtime work session started." : "Could not start runtime work session.");
  };

  const completeFirstSession = () => {
    const session = activeSessions[0];
    if (!session) return;
    runtime.completeWorkSession(session.id, resultSummary);
    showSuccess("Runtime work session completed.");
  };

  const copyMarkdown = async () => {
    const markdown = runtime.exportWorkSessionMarkdown();
    setMarkdownPreview(markdown);
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Work session markdown copied.");
    } catch {
      showSuccess("Work session markdown prepared; clipboard unavailable.");
    }
  };

  return (
    <Card className="border-l-4 border-l-sky-500">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Play size={18} />
              Runtime Work Sessions
            </CardTitle>
            <CardDescription>
              Turn the top execution queue item into an active work session, then complete it to update todos and the operating log.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge>{activeSessions.length} active</Badge>
            <Badge variant="outline">{completedSessions.length} completed</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-[1fr_340px]"}`}>
          <div className="space-y-3">
            <div className="rounded-md border bg-muted/20 p-3 text-sm">
              <p className="font-medium">Suggested next work session</p>
              <p className="mt-1 text-muted-foreground">{nextAction.title}</p>
              <p className="mt-2 text-xs text-muted-foreground">{nextAction.objective}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge variant="secondary">{nextAction.source}</Badge>
                <Badge variant="outline">{nextAction.linkedEntityIds.length} linked item(s)</Badge>
              </div>
            </div>

            {activeSessions.length ? (
              <div className="space-y-2">
                {activeSessions.slice(0, 4).map((session) => (
                  <div key={session.id} className="rounded-md border bg-background p-3 text-sm">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-medium">{session.title}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{session.objective}</p>
                      </div>
                      <Badge variant="default">active</Badge>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                No active work session. Start the suggested session to make the next runtime action explicit and traceable.
              </div>
            )}
          </div>

          {!compact ? (
            <div className="space-y-3 rounded-md border bg-muted/20 p-3">
              <Button size="sm" className="w-full justify-start" onClick={startNextSession}>
                <Play size={14} className="mr-2" />
                Start next work session
              </Button>
              <Textarea value={resultSummary} onChange={(event) => setResultSummary(event.target.value)} rows={4} />
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={completeFirstSession} disabled={!activeSessions.length}>
                <CheckCircle2 size={14} className="mr-2" />
                Complete active session
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={copyMarkdown}>
                <ClipboardCopy size={14} className="mr-2" />
                Export sessions
              </Button>
              <div className="rounded-md border bg-background p-3 text-xs text-muted-foreground">
                <TimerReset size={13} className="mr-1 inline" />
                Completing a session marks linked todos done and writes an Operating Log entry.
              </div>
            </div>
          ) : null}
        </div>

        {markdownPreview ? (
          <div className="rounded-md border bg-muted/20 p-3">
            <p className="text-sm font-medium">Work session markdown preview</p>
            <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-background p-3 text-xs">{markdownPreview}</pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeWorkSessionPanel;
