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
  const [resultSummary, setResultSummary] = useState("Het geselecteerde werkitem is afgerond en het lokale uitvoeringsspoor is bijgewerkt.");
  const [markdownPreview, setMarkdownPreview] = useState("");

  const activeSessions = runtime.workSessions.filter((item) => item.status === "active");
  const completedSessions = runtime.workSessions.filter((item) => item.status === "completed");
  const topTodo = runtime.todoItems.find((item) => item.status !== "done");
  const topReview = runtime.reviewItems.find((item) => !item.reviewStatus || item.reviewStatus === "pending");
  const unhandoffedTruth = runtime.truthItems.find((truth) => !runtime.handoffBundles.some((bundle) => bundle.sourceTruthItemIds.includes(truth.id)));

  const nextAction = useMemo(() => {
    if (topTodo) return { title: topTodo.title, objective: topTodo.description, source: "todo" as const, linkedEntityIds: [topTodo.id, ...topTodo.linkedEntityIds] };
    if (topReview) return { title: `Review: ${topReview.title}`, objective: topReview.suggestedAction, source: "review" as const, linkedEntityIds: [topReview.id] };
    if (unhandoffedTruth) return { title: `Overdracht maken voor ${unhandoffedTruth.title}`, objective: "Zet vastgestelde projectkennis om in een context- of Codex-overdrachtspakket.", source: "trace" as const, linkedEntityIds: [unhandoffedTruth.id] };
    return { title: "Onderhoudsronde van het systeem", objective: "Bekijk de huidige toestand, exporteer markdown van het systeem en houd het project klaar voor P2/P3.", source: "manual" as const, linkedEntityIds: [] };
  }, [topTodo, topReview, unhandoffedTruth]);

  const startNextSession = () => {
    const session = runtime.startWorkSession(nextAction);
    showSuccess(session ? "Werksessie gestart." : "Kon de werksessie niet starten.");
  };

  const completeFirstSession = () => {
    const session = activeSessions[0];
    if (!session) return;
    runtime.completeWorkSession(session.id, resultSummary);
    showSuccess("Werksessie afgerond.");
  };

  const copyMarkdown = async () => {
    const markdown = runtime.exportWorkSessionMarkdown();
    setMarkdownPreview(markdown);
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Markdown van werksessie gekopieerd.");
    } catch {
      showSuccess("Markdown van werksessie voorbereid; klembord niet beschikbaar.");
    }
  };

  return (
    <Card className="">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Play size={18} />
              Werksessies van het systeem
            </CardTitle>
            <CardDescription>
              Maak van het bovenste item in de uitvoeringswachtrij een actieve werksessie en rond die af om todo's en logboek bij te werken.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge>{activeSessions.length} actief</Badge>
            <Badge variant="outline">{completedSessions.length} afgerond</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-[1fr_340px]"}`}>
          <div className="space-y-3">
            <div className="pb-tile p-3 text-sm">
              <p className="font-medium">Voorgestelde volgende werksessie</p>
              <p className="mt-1 text-muted-foreground">{nextAction.title}</p>
              <p className="mt-2 text-xs text-muted-foreground">{nextAction.objective}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge variant="secondary">{nextAction.source}</Badge>
                <Badge variant="outline">{nextAction.linkedEntityIds.length} gekoppelde {nextAction.linkedEntityIds.length === 1 ? "item" : "items"}</Badge>
              </div>
            </div>

            {activeSessions.length ? (
              <div className="space-y-2">
                {activeSessions.slice(0, 4).map((session) => (
                  <div key={session.id} className="pb-tile p-3 text-sm">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-medium">{session.title}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{session.objective}</p>
                      </div>
                      <Badge variant="default">actief</Badge>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                Geen actieve werksessie. Start de voorgestelde sessie om de volgende actie expliciet en traceerbaar te maken.
              </div>
            )}
          </div>

          {!compact ? (
            <div className="pb-tile space-y-3 p-3">
              <Button size="sm" className="w-full justify-start" onClick={startNextSession}>
                <Play size={14} className="mr-2" />
                Volgende werksessie starten
              </Button>
              <Textarea value={resultSummary} onChange={(event) => setResultSummary(event.target.value)} rows={4} />
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={completeFirstSession} disabled={!activeSessions.length}>
                <CheckCircle2 size={14} className="mr-2" />
                Actieve sessie afronden
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={copyMarkdown}>
                <ClipboardCopy size={14} className="mr-2" />
                Sessies exporteren
              </Button>
              <div className="pb-tile p-3 text-xs text-muted-foreground">
                <TimerReset size={13} className="mr-1 inline" />
                Een sessie afronden vinkt gekoppelde todo's af en schrijft een logboekitem.
              </div>
            </div>
          ) : null}
        </div>

        {markdownPreview ? (
          <div className="pb-tile p-3">
            <p className="text-sm font-medium">Voorbeeld van werksessie-markdown</p>
            <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-background p-3 text-xs">{markdownPreview}</pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeWorkSessionPanel;
