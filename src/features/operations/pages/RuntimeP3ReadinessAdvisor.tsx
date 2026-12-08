"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ClipboardCopy, Database, FileText, Rocket, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { showSuccess } from "@/utils/toast";
import { useOperationRuntime } from "../lib/operationRuntime";

type RuntimeP3ReadinessAdvisorProps = {
  projectId?: string;
  compact?: boolean;
};

const RuntimeP3ReadinessAdvisor = ({ projectId, compact = false }: RuntimeP3ReadinessAdvisorProps) => {
  const runtime = useOperationRuntime(projectId);
  const [markdownPreview, setMarkdownPreview] = useState("");

  const p2Gate = runtime.runtimeDeliveryGates.find((gate) => gate.id === "p2-database-smoke");
  const validationGate = runtime.runtimeDeliveryGates.find((gate) => gate.id === "local-validation");
  const verticalGate = runtime.runtimeDeliveryGates.find((gate) => gate.id === "vertical-slice-proof");
  const handoffGate = runtime.runtimeDeliveryGates.find((gate) => gate.id === "handoff-readiness");
  const p2Todos = runtime.todoItems.filter((todo) =>
    todo.title.toLowerCase().includes("p2") ||
    todo.description.toLowerCase().includes("smoke:p2") ||
    todo.linkedEntityIds.includes("p2-database-smoke"),
  );
  const openP2Todos = p2Todos.filter((todo) => todo.status !== "done");

  const readinessChecks = useMemo(() => [
    {
      id: "source-validation",
      title: "Source validation green",
      ok: validationGate?.status === "done",
      detail: validationGate?.status === "done" ? "Local validation gate is checked off." : "Run validate:all, audit:release, audit:runtime and doctor locally.",
    },
    {
      id: "p2-smoke",
      title: "P2 database smoke proven",
      ok: p2Gate?.status === "done",
      detail: p2Gate?.status === "done" ? "P2 gate is marked complete in local runtime." : "Run local Postgres, migrate, seed, smoke:p2 and smoke:p3 to re-prove parity.",
    },
    {
      id: "vertical-slice",
      title: "Vertical slice proof exists",
      ok: Boolean(verticalGate?.status === "done" || runtime.handoffBundles.length),
      detail: runtime.handoffBundles.length ? `${runtime.handoffBundles.length} handoff bundle(s) exist.` : "Run the guided local slice or create a context handoff.",
    },
    {
      id: "handoff",
      title: "Implementation handoff available",
      ok: Boolean(handoffGate?.status === "done" || runtime.handoffBundles.some((bundle) => bundle.target === "codex-task")),
      detail: runtime.handoffBundles.some((bundle) => bundle.target === "codex-task") ? "Codex-targeted handoff exists." : "Create a Codex handoff from accepted truth before extending database parity.",
    },
    {
      id: "blocking-todos",
      title: "No open P2 blockers",
      ok: openP2Todos.length === 0 && p2Todos.length > 0,
      detail: openP2Todos.length ? `${openP2Todos.length} P2-related todo(s) remain open.` : p2Todos.length ? "P2-related todos are complete." : "Create P2 gate todos and complete them with evidence.",
    },
  ], [handoffGate?.status, openP2Todos.length, p2Gate?.status, p2Todos.length, runtime.handoffBundles, validationGate?.status, verticalGate?.status]);

  const passedCount = readinessChecks.filter((check) => check.ok).length;
  const readinessScore = Math.round((passedCount / readinessChecks.length) * 100);
  const isParityProofReady = readinessChecks.every((check) => check.ok);

  const createP3Todos = () => {
    const todos = [
      runtime.addTodo({
        title: "Verify feature groups, features and evidence seed parity",
        description: "Re-run database seed parity for FeatureGroup, Feature and Evidence and capture smoke:p3 proof.",
        priority: "important",
        source: "gate",
        linkedEntityIds: ["p3-feature-evidence-parity"],
      }),
      runtime.addTodo({
        title: "Verify Feature/Evidence repository parity",
        description: "Confirm Prisma repositories still preserve fixture fallback and DTO envelope behavior.",
        priority: "important",
        source: "gate",
        linkedEntityIds: ["p3-feature-evidence-parity"],
      }),
      runtime.addTodo({
        title: "Run smoke:p3 database feature/evidence parity",
        description: "Prove feature groups, features, feature detail and evidence can be read from database mode.",
        priority: "important",
        source: "gate",
        linkedEntityIds: ["p3-feature-evidence-parity"],
      }),
    ].filter(Boolean);
    showSuccess(`${todos.length} parity verification todo(s) created.`);
  };

  const createP3Handoff = () => {
    const bundle = runtime.createHandoffBundle("codex-task", "Feature/Evidence database parity verification handoff");
    runtime.addTodo({
      title: "Use parity handoff for verification",
      description: "Use the generated handoff as the context source for re-verifying Feature/Evidence database parity.",
      priority: "normal",
      source: "handoff",
      linkedEntityIds: bundle ? [bundle.id] : ["p3-feature-evidence-parity"],
    });
    showSuccess("Parity verification handoff prepared.");
  };

  const exportReadiness = async () => {
    const markdown = [
      "# ProjectBrain Feature/Evidence Parity Proof Report",
      "",
      `Project: ${projectId ?? "unknown"}`,
      `Generated: ${new Date().toISOString()}`,
      `Readiness: ${readinessScore}%`,
      `Verdict: ${isParityProofReady ? "PARITY PROOF READY" : "PARITY PROOF INCOMPLETE"}`,
      "",
      "## Checks",
      ...readinessChecks.map((check) => `- [${check.ok ? "x" : " "}] ${check.title} — ${check.detail}`),
      "",
      "## Next Action",
      isParityProofReady
        ? "Use the existing P3 FeatureGroup / Feature / Evidence database parity path with fixture fallback preserved."
        : "Complete the missing checks above before extending database parity or claiming durable feature/evidence proof.",
      "",
      "## Scope Reminder",
      "- P3 covers database parity for FeatureGroup, Feature and Evidence.",
      "- No frontend switch by default.",
      "- No Vite middleware changes.",
      "- Fixture fallback remains available even when database mode is proven.",
    ].join("\n");
    setMarkdownPreview(markdown);
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Parity proof report copied");
    } catch {
      showSuccess("Parity proof report prepared; clipboard unavailable");
    }
  };

  return (
    <Card className="border-l-4 border-l-emerald-500">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Rocket size={18} />
              Feature/Evidence parity proof
            </CardTitle>
            <CardDescription>
              Verifies that the existing P3 Feature/Evidence database parity path is locally proven before more parity work is extended.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={isParityProofReady ? "default" : "secondary"}>{readinessScore}% proof</Badge>
            <Badge variant={isParityProofReady ? "default" : "destructive"}>{isParityProofReady ? "Parity proven" : "Proof incomplete"}</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-5"}`}>
          {readinessChecks.map((check) => (
            <div key={check.id} className="rounded-md border bg-background p-3 text-sm">
              <div className="flex items-center gap-2 font-medium">
                {check.ok ? <CheckCircle2 size={15} className="text-emerald-600" /> : <AlertTriangle size={15} className="text-amber-600" />}
                <span>{check.title}</span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{check.detail}</p>
            </div>
          ))}
        </div>

        <div className="rounded-md border bg-muted/20 p-3 text-sm">
          <div className="flex items-center gap-2 font-medium">
            <Database size={15} />
            Recommended next action
          </div>
          <p className="mt-1 text-muted-foreground">
            {isParityProofReady
              ? "Feature/Evidence parity can be trusted for database-mode reads while fixture fallback and mock mode remain intact."
              : "Do not extend database parity yet. Finish the incomplete checks, especially smoke:p2, smoke:p3 and the P2 evidence gate."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={createP3Todos}>Create parity proof todos</Button>
          <Button size="sm" variant="outline" onClick={createP3Handoff}>Create parity handoff</Button>
          <Button size="sm" variant="outline" onClick={exportReadiness}>
            <ClipboardCopy size={14} className="mr-2" />
            Export readiness
          </Button>
          <Button size="sm" variant="outline" onClick={() => runtime.completeDeliveryGate("p2-database-smoke")}>
            <ShieldCheck size={14} className="mr-2" />
            Mark P2 gate complete
          </Button>
        </div>

        {markdownPreview ? (
          <div className="rounded-md border bg-muted/20 p-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <FileText size={14} />
              Parity proof markdown preview
            </div>
            <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded bg-background p-3 text-xs">{markdownPreview}</pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeP3ReadinessAdvisor;
