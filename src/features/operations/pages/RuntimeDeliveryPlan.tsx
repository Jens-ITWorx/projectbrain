"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ClipboardCopy, Gauge, ListChecks, PlusCircle, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { showSuccess } from "@/utils/toast";
import { useOperationRuntime } from "../lib/operationRuntime";

type RuntimeDeliveryPlanProps = {
  projectId?: string;
  compact?: boolean;
};

const statusLabel = {
  done: "Done",
  in_progress: "In progress",
  blocked: "Blocked",
} as const;

const RuntimeDeliveryPlan = ({ projectId, compact = false }: RuntimeDeliveryPlanProps) => {
  const runtime = useOperationRuntime(projectId);
  const [markdownPreview, setMarkdownPreview] = useState("");

  const gates = runtime.runtimeDeliveryGates;
  const doneCount = gates.filter((gate) => gate.status === "done").length;
  const blockedCount = gates.filter((gate) => gate.status === "blocked").length;
  const overall = gates.length ? Math.round(gates.reduce((total, gate) => total + gate.progress, 0) / gates.length) : 0;
  const nextGate = useMemo(
    () => gates.find((gate) => gate.status === "blocked") ?? gates.find((gate) => gate.status !== "done") ?? gates[0],
    [gates],
  );

  const createGateTodos = () => {
    const created = runtime.createTodosFromDeliveryGaps();
    showSuccess(created.length ? `${created.length} delivery gate todo(s) created` : "No new delivery gate todos needed");
  };

  const createTraceTodos = () => {
    const created = runtime.createTodosFromTraceGaps();
    showSuccess(created.length ? `${created.length} trace gap todo(s) created` : "No new trace gap todos needed");
  };

  const copyPlan = async () => {
    const markdown = runtime.exportDeliveryPlanMarkdown();
    setMarkdownPreview(markdown);
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Runtime delivery plan copied");
    } catch {
      showSuccess("Runtime delivery plan prepared; clipboard unavailable");
    }
  };

  return (
    <Card className="border-l-4 border-l-emerald-500">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Gauge size={18} />
              Runtime Delivery Plan
            </CardTitle>
            <CardDescription>
              Convert runtime gaps, delivery gates and trace issues into executable checklist work.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge>{overall}% runtime delivery</Badge>
            <Badge variant="outline">{doneCount}/{gates.length} gates done</Badge>
            {blockedCount ? <Badge variant="destructive">{blockedCount} blocked</Badge> : <Badge variant="secondary">No blocked gates</Badge>}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 xl:grid-cols-[1fr_340px]"}`}>
          <div className="space-y-2">
            {gates.map((gate) => (
              <div key={gate.id} className="rounded-md border p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {gate.status === "done" ? (
                        <CheckCircle2 size={16} className="text-green-600" />
                      ) : gate.status === "blocked" ? (
                        <AlertTriangle size={16} className="text-destructive" />
                      ) : (
                        <ShieldCheck size={16} className="text-muted-foreground" />
                      )}
                      <p className="font-medium">{gate.title}</p>
                      <Badge variant={gate.status === "blocked" ? "destructive" : gate.status === "done" ? "secondary" : "outline"}>{statusLabel[gate.status]}</Badge>
                      <Badge variant="outline">{gate.progress}%</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{gate.description}</p>
                    <p className="mt-2 text-xs"><span className="font-medium">Next:</span> {gate.nextAction}</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => runtime.completeDeliveryGate(gate.id)}>
                    Mark done
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {!compact ? (
            <div className="space-y-3 rounded-md border bg-muted/20 p-3">
              <div>
                <p className="text-sm font-medium">Next best action</p>
                <p className="text-xs text-muted-foreground">Use the delivery plan to avoid broadening scope before the runtime gates are green.</p>
              </div>
              {nextGate ? (
                <div className="rounded-md border bg-background p-3 text-sm">
                  <p className="font-medium">{nextGate.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{nextGate.nextAction}</p>
                </div>
              ) : null}
              <div className="grid gap-2">
                <Button size="sm" onClick={createGateTodos}>
                  <PlusCircle size={14} className="mr-2" />
                  Create gate todos
                </Button>
                <Button size="sm" variant="outline" onClick={createTraceTodos}>
                  <ListChecks size={14} className="mr-2" />
                  Create trace-gap todos
                </Button>
                <Button size="sm" variant="outline" onClick={copyPlan}>
                  <ClipboardCopy size={14} className="mr-2" />
                  Export delivery plan
                </Button>
              </div>
            </div>
          ) : null}
        </div>

        {markdownPreview ? (
          <div className="rounded-md border bg-muted/20 p-3">
            <p className="text-sm font-medium">Delivery plan markdown preview</p>
            <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded bg-background p-3 text-xs">{markdownPreview}</pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeDeliveryPlan;
