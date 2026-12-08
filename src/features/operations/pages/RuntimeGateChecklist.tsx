"use client";

import { useEffect, useMemo, useState } from "react";
import { BrainCircuit, CheckCircle2, ClipboardCopy, Database, ListChecks, PlayCircle, RefreshCcw, Square } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { ConfirmActionButton } from "@/shared/components/ConfirmActionButton";
import { showSuccess } from "@/utils/toast";
import { readProjectJson, writeProjectJson } from "@/shared/lib/browserStorage";
import { useOperationRuntime } from "../lib/operationRuntime";
import { Link } from "react-router-dom";

type RuntimeGateChecklistProps = {
  projectId?: string;
  compact?: boolean;
};

type GateStep = {
  id: string;
  label: string;
  description: string;
  command?: string;
};

const steps: GateStep[] = [
  {
    id: "start-postgres",
    label: "Start local Postgres",
    description: "Bring up the local Postgres service before running Prisma commands.",
    command: "docker compose -f docker-compose.dev.yml up -d postgres",
  },
  {
    id: "set-env",
    label: "Set database runtime env",
    description: "Point Prisma and the backend to the local database and enable database source mode.",
    command: '$env:DATABASE_URL="<your-postgres-database-url>"\n$env:PROJECTBRAIN_DATA_SOURCE="database"',
  },
  {
    id: "prisma-validate",
    label: "Validate and generate Prisma client",
    description: "Validate schema and regenerate Prisma client before migration/seed.",
    command: "pnpm --filter projectbrain-api run prisma:validate\npnpm --filter projectbrain-api run prisma:generate",
  },
  {
    id: "migrate",
    label: "Run database migration",
    description: "Apply the Project/Workspace/DNA schema to the local database.",
    command: "pnpm --filter projectbrain-api run db:migrate:dev",
  },
  {
    id: "seed",
    label: "Seed ProjectBrain runtime data",
    description: "Seed the WideFrog project, DNA and workspace state through the idempotent seed script.",
    command: "pnpm --filter projectbrain-api run db:seed",
  },
  {
    id: "start-backend",
    label: "Start Fastify backend in database mode",
    description: "Run the backend with PROJECTBRAIN_DATA_SOURCE=database in the same shell.",
    command: "pnpm --filter projectbrain-api run dev",
  },
  {
    id: "smoke-p2",
    label: "Run P2 smoke test",
    description: "Verify Projects, Workspace and DNA are served from the database-backed path.",
    command: "pnpm --filter projectbrain-api run smoke:p2",
  },
];

const storageKey = (projectId: string) => `projectbrain-runtime-gate:${projectId}:p2-checklist:v1`;

const RuntimeGateChecklist = ({ projectId, compact = false }: RuntimeGateChecklistProps) => {
  const safeProjectId = projectId ?? "unknown";
  const runtime = useOperationRuntime(projectId);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [markdownPreview, setMarkdownPreview] = useState("");

  useEffect(() => {
    if (!projectId) return;
    setChecked(readProjectJson<Record<string, boolean>>(storageKey(projectId), {}));
  }, [projectId]);

  useEffect(() => {
    if (!projectId) return;
    writeProjectJson(storageKey(projectId), checked);
  }, [projectId, checked]);

  const completedCount = steps.filter((step) => checked[step.id]).length;
  const completion = Math.round((completedCount / steps.length) * 100);
  const isComplete = completedCount === steps.length;

  useEffect(() => {
    if (isComplete && projectId) {
      runtime.completeDeliveryGate("p2-database-smoke");
    }
  }, [isComplete, projectId, runtime]);

  const toggleStep = (stepId: string) => {
    setChecked((current) => ({ ...current, [stepId]: !current[stepId] }));
  };

  const markAllDone = () => {
    setChecked(Object.fromEntries(steps.map((step) => [step.id, true])));
    runtime.completeDeliveryGate("p2-database-smoke");
    showSuccess("P2 gate checklist marked complete");
  };

  const reset = () => {
    setChecked({});
    setMarkdownPreview("");
    showSuccess("P2 checklist reset");
  };

  const createTodos = () => {
    const created = steps
      .filter((step) => !checked[step.id])
      .map((step) => runtime.addTodo({
        title: `P2 gate: ${step.label}`,
        description: step.description,
        priority: step.id === "smoke-p2" || step.id === "migrate" ? "critical" : "important",
        source: "gate",
        linkedEntityIds: ["p2-database-smoke", step.id],
      }))
      .filter(Boolean);
    showSuccess(created.length ? `${created.length} P2 gate todo(s) created` : "All P2 gate steps already complete");
  };

  const markdown = useMemo(() => [
    "# ProjectBrain P2 Database Gate Checklist",
    "",
    `Project: ${safeProjectId}`,
    `Generated: ${new Date().toISOString()}`,
    `Progress: ${completedCount}/${steps.length} (${completion}%)`,
    "",
    "## Steps",
    ...steps.map((step) => `- [${checked[step.id] ? "x" : " "}] ${step.label} — ${step.description}`),
    "",
    "## Commands",
    "```powershell",
    steps.map((step) => step.command).filter(Boolean).join("\n\n"),
    "```",
  ].join("\n"), [checked, completedCount, completion, safeProjectId]);

  const copyMarkdown = async () => {
    setMarkdownPreview(markdown);
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("P2 gate checklist copied");
    } catch {
      showSuccess("P2 gate checklist prepared; clipboard unavailable");
    }
  };

  const copyCommands = async () => {
    const commands = steps.map((step) => step.command).filter(Boolean).join("\n\n");
    try {
      await navigator.clipboard?.writeText(commands);
      showSuccess("P2 gate commands copied");
    } catch {
      setMarkdownPreview(`## P2 commands\n\n\`\`\`powershell\n${commands}\n\`\`\``);
      showSuccess("P2 commands prepared; clipboard unavailable");
    }
  };

  return (
    <Card className="border-l-4 border-l-emerald-500">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Database size={18} />
              P2 Database Gate Checklist
            </CardTitle>
            <CardDescription>
              Track the exact local Postgres smoke gate that must be green before extending the next database parity layer.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={isComplete ? "default" : "secondary"}>{completion}% complete</Badge>
            <Badge variant="outline">{completedCount}/{steps.length} steps</Badge>
            {projectId ? (
              <Button asChild size="sm" variant="outline">
                <Link to={`/projects/${projectId}/brainstorm?scope=research&mode=stress-test&title=${encodeURIComponent("Runtime gate risks")}&prompt=${encodeURIComponent("Brainstorm database, migration, Docker, smoke-test, and release gate risks before running the runtime checklist.")}`}>
                  <BrainCircuit size={14} className="mr-2" /> Brainstorm gate
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 xl:grid-cols-[1fr_340px]"}`}>
          <div className="space-y-2">
            {steps.map((step) => (
              <button
                type="button"
                key={step.id}
                className={`w-full rounded-md border p-3 text-left text-sm transition hover:bg-muted/40 ${checked[step.id] ? "bg-muted/40" : "bg-background"}`}
                onClick={() => toggleStep(step.id)}
              >
                <div className="flex items-start gap-2">
                  {checked[step.id] ? <CheckCircle2 size={17} className="mt-0.5 text-emerald-600" /> : <Square size={17} className="mt-0.5 text-muted-foreground" />}
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{step.label}</div>
                    <div className="mt-1 text-xs text-muted-foreground">{step.description}</div>
                    {step.command && !compact ? (
                      <pre className="mt-2 overflow-x-auto rounded bg-muted p-2 text-[11px] text-muted-foreground">{step.command}</pre>
                    ) : null}
                  </div>
                </div>
              </button>
            ))}
          </div>

          {!compact ? (
            <div className="space-y-3 rounded-md border bg-muted/20 p-3">
              <div>
                <p className="text-sm font-medium">Gate controls</p>
                <p className="text-xs text-muted-foreground">Copy commands, create missing todos or mark the gate complete after local smoke is green.</p>
              </div>
              <Button size="sm" className="w-full justify-start" onClick={copyCommands}>
                <ClipboardCopy size={14} className="mr-2" />
                Copy commands
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={copyMarkdown}>
                <ClipboardCopy size={14} className="mr-2" />
                Export checklist
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={createTodos}>
                <ListChecks size={14} className="mr-2" />
                Create todos for incomplete steps
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={markAllDone}>
                <CheckCircle2 size={14} className="mr-2" />
                Mark gate complete
              </Button>
              <ConfirmActionButton
                title="Reset P2 checklist?"
                description="This clears local checklist state for this project and returns the gate to its seeded checklist."
                confirmLabel="Reset checklist"
                cancelLabel="Keep checklist"
                onConfirm={reset}
                buttonProps={{ size: "sm", variant: "ghost", className: "w-full justify-start" }}
              >
                <RefreshCcw size={14} className="mr-2" />
                Reset checklist
              </ConfirmActionButton>
              <div className="rounded-md border bg-background p-3 text-xs text-muted-foreground">
                The next parity extension remains blocked until this gate is locally verified. Marking this complete records the delivery gate locally, but it does not replace the actual smoke:p2 run.
              </div>
            </div>
          ) : null}
        </div>

        {markdownPreview ? (
          <div className="rounded-md border bg-muted/20 p-3">
            <p className="text-sm font-medium">P2 checklist export preview</p>
            <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded bg-background p-3 text-xs">{markdownPreview}</pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeGateChecklist;
