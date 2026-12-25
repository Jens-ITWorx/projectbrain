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
    title: "FeatureGroup, Feature en Evidence seeden",
    description: "Breid de idempotente seed uit zodat de functiekaart en de bewijsset van WideFrog in PostgreSQL bestaan.",
    output: "backend/prisma/seed.ts",
    priority: "critical" as const,
  },
  {
    id: "p3-feature-repository",
    title: "Repositories voor functies en bewijs maken",
    description: "Voeg databaserepositories toe voor functiegroepen, functies, functiedetails en bewijsopzoekingen.",
    output: "backend/src/repositories/featuresRepository.ts",
    priority: "critical" as const,
  },
  {
    id: "p3-r3-db-switch",
    title: "R3-routes achter PROJECTBRAIN_DATA_SOURCE zetten",
    description: "Houd de fixturemodus als standaard en gebruik databaserepositories alleen als de gegevensbron de database is.",
    output: "backend/src/routes/features.ts + evidence.ts",
    priority: "important" as const,
  },
  {
    id: "p3-smoke-script",
    title: "Databasecontrole smoke:p3 toevoegen",
    description: "Test FeatureGroups, Features, FeatureDetail en Evidence in databasemodus voordat je aan de frontend in live modus werkt.",
    output: "backend/scripts/smoke-p3.mjs",
    priority: "important" as const,
  },
  {
    id: "p3-docs",
    title: "P3-pariteit en terugvalgedrag documenteren",
    description: "Documenteer pariteit tussen fixtures en database, commando's, beperkingen en expliciete stoppoorten vóór P4.",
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
    runtime.addOperatingLog("Taken voor controle van functie- en bewijspariteit voorbereid", `${created} taak/taken voor functie- en bewijspariteit voorbereid vanuit de referentieplanner.`, ["p3-feature-evidence-parity"], "accepted AI suggestion");
    showSuccess(created ? `${created} pariteitstaak/-taken gemaakt.` : "De pariteitstaken bestaan al.");
  };

  const createP3Handoff = () => {
    const markdown = buildMarkdown();
    const bundle = runtime.createCustomHandoffBundle({
      target: "codex-task",
      title: "Referentieoverdracht voor database-pariteit van functies en bewijs",
      markdown,
      qualityScore: p2Ready ? 88 : 66,
      sourceReviewItemIds: runtime.reviewItems.slice(0, 8).map((item) => item.id),
      sourceTruthItemIds: runtime.truthItems.slice(0, 8).map((item) => item.id),
    });
    setMarkdownPreview(markdown);
    showSuccess(bundle ? "Referentieoverdracht gemaakt." : "Referentieoverdracht kon niet worden gemaakt.");
  };

  const exportPlan = async () => {
    const markdown = buildMarkdown();
    setMarkdownPreview(markdown);
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Referentieplan gekopieerd.");
    } catch {
      showSuccess("Referentieplan voorbereid; klembord niet beschikbaar.");
    }
  };

  return (
    <Card className="">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Database size={18} />
              Referentie voor functie- en bewijspariteit
            </CardTitle>
            <CardDescription>
              Referentieplan voor de bestaande databaselaag voor FeatureGroup, Feature en Evidence en elke toekomstige uitbreiding.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={p2Ready ? "default" : "destructive"}>{p2Ready ? "P2 klaar" : "P2 geblokkeerd"}</Badge>
            <Badge variant="outline">{readinessScore}% klaar</Badge>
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
                <div key={step.id} className="pb-tile p-3 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">Stap {index + 1}</Badge>
                        <Badge variant={step.priority === "critical" ? "destructive" : step.priority === "important" ? "default" : "outline"}>{step.priority}</Badge>
                        {hasTodo ? <Badge variant={done ? "default" : "outline"}>{done ? "taak klaar" : "taak gemaakt"}</Badge> : null}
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
            <div className="pb-tile space-y-3 p-3">
              <div>
                <p className="text-sm font-medium">Implementatiebesturing</p>
                <p className="text-xs text-muted-foreground">Gebruik dit om het pariteitspad opnieuw te controleren of een toekomstige uitbreiding te bundelen. Het wijzigt zelf geen routes of gegevensbron.</p>
              </div>
              <Button size="sm" className="w-full justify-start" onClick={createP3Todos}>
                <ListChecks size={14} className="mr-2" />
                Pariteitstaken maken
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={createP3Handoff}>
                <Sparkles size={14} className="mr-2" />
                Pariteitsoverdracht maken
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={exportPlan}>
                <ClipboardCopy size={14} className="mr-2" />
                Pariteitsplan exporteren
              </Button>
              <div className="pb-tile p-3 text-xs text-muted-foreground">
                <div className="mb-1 flex items-center gap-2 font-medium text-foreground"><ShieldCheck size={13} />Poortregel</div>
                Het uitbreiden van de volgende databaselaag blijft geblokkeerd totdat smoke:p2 en smoke:p3 groen zijn in databasemodus.
              </div>
            </div>
          ) : null}
        </div>

        {markdownPreview ? (
          <div className="pb-tile p-3">
            <p className="text-sm font-medium">Markdown-voorbeeld van referentieplan</p>
            <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded bg-background p-3 text-xs">{markdownPreview}</pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeP3ImplementationPlanner;
