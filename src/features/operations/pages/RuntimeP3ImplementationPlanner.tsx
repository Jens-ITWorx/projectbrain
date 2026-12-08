"use client";

import { useMemo, useState } from "react";
import { ClipboardCopy, Database, FileCode2, GitBranch, ListChecks, PlayCircle, ShieldCheck, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { showSuccess } from "@/utils/toast";
import { useOperationRuntime } from "../lib/operationRuntime";

const p3Steps = [
  {
    id: "p3-seed-feature-groups",
    title: "Seed FeatureGroup / Feature / Evidence",
    description: "Extend the idempotent seed so the WideFrog feature map and evidence set exist in PostgreSQL.",
    output: "backend/prisma/seed.ts",
    priority: "critical" as const,
  },
  {
    id: "p3-feature-repository",
    title: "Create feature/evidence repositories",
    description: "Add database repositories for feature groups, features, feature detail and evidence lookups.",
    output: "backend/src/repositories/featuresRepository.ts",
    priority: "critical" as const,
  },
  {
    id: "p3-r3-db-switch",
    title: "Gate R3 routes behind PROJECTBRAIN_DATA_SOURCE",
    description: "Keep fixture mode as default and use database repositories only when data source is database.",
    output: "backend/src/routes/features.ts + evidence.ts",
    priority: "important" as const,
  },
  {
    id: "p3-smoke-script",
    title: "Add smoke:p3 database parity check",
    description: "Smoke FeatureGroups, Features, FeatureDetail and Evidence in database mode before frontend real-mode work.",
    output: "backend/scripts/smoke-p3.mjs",
    priority: "important" as const,
  },
  {
    id: "p3-docs",
    title: "Document P3 parity and fallback behavior",
    description: "Document fixture/database parity, commands, limitations and explicit stop-gates before P4.",
    output: "docs/PERSISTENCE_P3_FEATURES_EVIDENCE_DB_PARITY.md",
    priority: "normal" as const,
  },
];

type RuntimeP3ImplementationPlannerProps = {
  projectId?: string;
  compact?: boolean;
};

const RuntimeP3ImplementationPlanner = ({ projectId, compact = false }: RuntimeP3ImplementationPlannerProps) => {
  const runtime = useOperationRuntime(projectId);
  const [markdownPreview, setMarkdownPreview] = useState("");

  const p2Gate = runtime.runtimeDeliveryGates.find((gate) => gate.id === "p2-database-smoke");
  const p2Ready = p2Gate?.status === "done";
  const existingTodoLinks = useMemo(() => new Set(runtime.todoItems.flatMap((item) => item.linkedEntityIds)), [runtime.todoItems]);
  const existingStepTodoCount = p3Steps.filter((step) => existingTodoLinks.has(step.id)).length;
  const completedStepTodoCount = p3Steps.filter((step) => runtime.todoItems.some((todo) => todo.linkedEntityIds.includes(step.id) && todo.status === "done")).length;
  const readinessScore = Math.round(((p2Ready ? 35 : 0) + (existingStepTodoCount / p3Steps.length) * 35 + (completedStepTodoCount / p3Steps.length) * 30));

  const buildMarkdown = () => [
    "# ProjectBrain Feature/Evidence Parity Reference Plan",
    "",
    `Project: ${projectId ?? "unknown"}`,
    `Generated: ${new Date().toISOString()}`,
    `P2 gate: ${p2Ready ? "ready" : "blocked"}`,
    `Readiness score: ${readinessScore}%`,
    "",
    "## Objective",
    "Use the existing P3 database parity design for FeatureGroup, Feature and Evidence as the reference path for verification and future parity extension.",
    "",
    "## Non-negotiable constraints",
    "- Do not switch the frontend to real mode by default.",
    "- Do not remove fixture routes or fixture fallback.",
    "- Do not extend the next database parity layer until smoke:p3 is green.",
    "- Keep response envelopes identical to R1-R8.",
    "",
    "## Implementation steps",
    ...p3Steps.map((step, index) => [
      `### ${index + 1}. ${step.title}`,
      `- Priority: ${step.priority}`,
      `- Output: ${step.output}`,
      `- Work: ${step.description}`,
    ].join("\n")),
    "",
    "## Required validation",
    "```powershell",
    "pnpm --filter projectbrain-api run prisma:validate",
    "pnpm --filter projectbrain-api run prisma:generate",
    "pnpm --filter projectbrain-api run typecheck",
    "pnpm --filter projectbrain-api run build",
    "pnpm --filter projectbrain-api run lint",
    "pnpm --filter projectbrain-api run smoke:p3",
    "pnpm run validate:all",
    "```",
  ].join("\n");

  const createP3Todos = () => {
    let created = 0;
    for (const step of p3Steps) {
      const alreadyExists = runtime.todoItems.some((todo) => todo.linkedEntityIds.includes(step.id));
      if (alreadyExists) continue;
      const todo = runtime.addTodo({
        title: step.title,
        description: step.description,
        priority: step.priority,
        source: "gate",
        linkedEntityIds: ["p3-feature-evidence-parity", step.id],
      });
      if (todo) created += 1;
    }
    runtime.addOperatingLog("Feature/Evidence parity verification todos prepared", `${created} Feature/Evidence parity todo(s) were prepared from the reference planner.`, ["p3-feature-evidence-parity"], "accepted AI suggestion");
    showSuccess(created ? `${created} parity todo(s) created.` : "Parity todos already exist.");
  };

  const createP3Handoff = () => {
    const markdown = buildMarkdown();
    const bundle = runtime.createCustomHandoffBundle({
      target: "codex-task",
      title: "Feature/Evidence database parity reference handoff",
      markdown,
      qualityScore: p2Ready ? 88 : 66,
      sourceReviewItemIds: runtime.reviewItems.slice(0, 8).map((item) => item.id),
      sourceTruthItemIds: runtime.truthItems.slice(0, 8).map((item) => item.id),
    });
    setMarkdownPreview(markdown);
    showSuccess(bundle ? "Parity reference handoff created." : "Could not create parity reference handoff.");
  };

  const exportPlan = async () => {
    const markdown = buildMarkdown();
    setMarkdownPreview(markdown);
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Parity reference plan copied.");
    } catch {
      showSuccess("Parity reference plan prepared; clipboard unavailable.");
    }
  };

  return (
    <Card className="border-l-4 border-l-cyan-500">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Database size={18} />
              Feature/Evidence parity reference
            </CardTitle>
            <CardDescription>
              Reference plan for the existing FeatureGroup / Feature / Evidence database parity layer and any future parity extension.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={p2Ready ? "default" : "destructive"}>{p2Ready ? "P2 ready" : "P2 blocked"}</Badge>
            <Badge variant="outline">{readinessScore}% ready</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-[1fr_320px]"}`}>
          <div className="space-y-2">
            {p3Steps.map((step, index) => {
              const hasTodo = runtime.todoItems.some((todo) => todo.linkedEntityIds.includes(step.id));
              const done = runtime.todoItems.some((todo) => todo.linkedEntityIds.includes(step.id) && todo.status === "done");
              return (
                <div key={step.id} className="rounded-md border bg-background p-3 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">Step {index + 1}</Badge>
                        <Badge variant={step.priority === "critical" ? "destructive" : step.priority === "important" ? "default" : "outline"}>{step.priority}</Badge>
                        {hasTodo ? <Badge variant={done ? "default" : "outline"}>{done ? "todo done" : "todo created"}</Badge> : null}
                      </div>
                      <p className="mt-2 font-medium">{step.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{step.description}</p>
                      <p className="mt-2 text-xs text-muted-foreground"><FileCode2 size={12} className="mr-1 inline" />{step.output}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {!compact ? (
            <div className="space-y-3 rounded-md border bg-muted/20 p-3">
              <div>
                <p className="text-sm font-medium">Implementation controls</p>
                <p className="text-xs text-muted-foreground">Use this to re-verify the parity path or package a future extension. It does not change routes or data source mode by itself.</p>
              </div>
              <Button size="sm" className="w-full justify-start" onClick={createP3Todos}>
                <ListChecks size={14} className="mr-2" />
                Create parity todos
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={createP3Handoff}>
                <Sparkles size={14} className="mr-2" />
                Create parity handoff
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={exportPlan}>
                <ClipboardCopy size={14} className="mr-2" />
                Export parity plan
              </Button>
              <div className="rounded-md border bg-background p-3 text-xs text-muted-foreground">
                <div className="mb-1 flex items-center gap-2 font-medium text-foreground"><ShieldCheck size={13} />Gate rule</div>
                Extending the next database parity layer remains blocked until smoke:p2 and smoke:p3 are green in database mode.
              </div>
            </div>
          ) : null}
        </div>

        {markdownPreview ? (
          <div className="rounded-md border bg-muted/20 p-3">
            <p className="text-sm font-medium">Parity reference markdown preview</p>
            <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded bg-background p-3 text-xs">{markdownPreview}</pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeP3ImplementationPlanner;
