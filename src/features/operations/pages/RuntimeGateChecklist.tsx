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
    label: "Lokale Postgres starten",
    description: "Start de lokale Postgres-service voordat je Prisma-commando's uitvoert.",
    command: "docker compose -f docker-compose.dev.yml up -d postgres",
  },
  {
    id: "set-env",
    label: "Database-omgeving instellen",
    description: "Laat Prisma en de backend naar de lokale database wijzen en schakel de databasemodus in.",
    command: '$env:DATABASE_URL="<your-postgres-database-url>"\n$env:PROJECTBRAIN_DATA_SOURCE="database"',
  },
  {
    id: "prisma-validate",
    label: "Prisma-client controleren en genereren",
    description: "Controleer het schema en genereer de Prisma-client opnieuw vóór migratie en seed.",
    command: "pnpm --filter projectbrain-api run prisma:validate\npnpm --filter projectbrain-api run prisma:generate",
  },
  {
    id: "migrate",
    label: "Databasemigratie uitvoeren",
    description: "Pas het schema voor Project, Werkruimte en DNA toe op de lokale database.",
    command: "pnpm --filter projectbrain-api run db:migrate:dev",
  },
  {
    id: "seed",
    label: "ProjectBrain-gegevens seeden",
    description: "Seed het WideFrog-project, de DNA en de werkruimtestatus via het idempotente seedscript.",
    command: "pnpm --filter projectbrain-api run db:seed",
  },
  {
    id: "start-backend",
    label: "Fastify-backend starten in databasemodus",
    description: "Start de backend met PROJECTBRAIN_DATA_SOURCE=database in dezelfde shell.",
    command: "pnpm --filter projectbrain-api run dev",
  },
  {
    id: "smoke-p2",
    label: "P2-smoketest uitvoeren",
    description: "Controleer dat Projecten, Werkruimte en DNA via het pad met database worden geleverd.",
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
    showSuccess("P2-poortchecklist als voltooid gemarkeerd");
  };

  const reset = () => {
    setChecked({});
    setMarkdownPreview("");
    showSuccess("P2-checklist gereset");
  };

  const createTodos = () => {
    const created = steps
      .filter((step) => !checked[step.id])
      .map((step) => runtime.addTodo({
        title: `P2-poort: ${step.label}`,
        description: step.description,
        priority: step.id === "smoke-p2" || step.id === "migrate" ? "critical" : "important",
        source: "gate",
        linkedEntityIds: ["p2-database-smoke", step.id],
      }))
      .filter(Boolean);
    showSuccess(created.length ? `${created.length} taak/taken voor P2-poort gemaakt` : "Alle stappen van de P2-poort zijn al voltooid");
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
      showSuccess("P2-poortchecklist gekopieerd");
    } catch {
      showSuccess("P2-poortchecklist voorbereid; klembord niet beschikbaar");
    }
  };

  const copyCommands = async () => {
    const commands = steps.map((step) => step.command).filter(Boolean).join("\n\n");
    try {
      await navigator.clipboard?.writeText(commands);
      showSuccess("Commando's van P2-poort gekopieerd");
    } catch {
      setMarkdownPreview(`## P2 commands\n\n\`\`\`powershell\n${commands}\n\`\`\``);
      showSuccess("P2-commando's voorbereid; klembord niet beschikbaar");
    }
  };

  return (
    <Card className="">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Database size={18} />
              Checklist voor P2-databasepoort
            </CardTitle>
            <CardDescription>
              Volg de exacte lokale Postgres-smokepoort die groen moet zijn voordat je de volgende databaselaag uitbreidt.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={isComplete ? "default" : "secondary"}>{completion}% voltooid</Badge>
            <Badge variant="outline">{completedCount}/{steps.length} stappen</Badge>
            {projectId ? (
              <Button asChild size="sm" variant="outline">
                <Link to={`/projects/${projectId}/brainstorm?scope=research&mode=stress-test&title=${encodeURIComponent("Risico's van de poort")}&prompt=${encodeURIComponent("Brainstorm over risico's rond database, migratie, Docker, smoketest en releasepoort voordat je de checklist uitvoert.")}`}>
                  <BrainCircuit size={14} className="mr-2" /> Brainstorm over poort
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
                  {checked[step.id] ? <CheckCircle2 size={17} className="mt-0.5 text-info" /> : <Square size={17} className="mt-0.5 text-muted-foreground" />}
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
            <div className="pb-tile space-y-3 p-3">
              <div>
                <p className="text-sm font-medium">Poortbesturing</p>
                <p className="text-xs text-muted-foreground">Kopieer commando's, maak ontbrekende taken of markeer de poort als voltooid nadat de lokale smoketest groen is.</p>
              </div>
              <Button size="sm" className="w-full justify-start" onClick={copyCommands}>
                <ClipboardCopy size={14} className="mr-2" />
                Commando's kopiëren
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={copyMarkdown}>
                <ClipboardCopy size={14} className="mr-2" />
                Checklist exporteren
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={createTodos}>
                <ListChecks size={14} className="mr-2" />
                Taken maken voor onvoltooide stappen
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={markAllDone}>
                <CheckCircle2 size={14} className="mr-2" />
                Poort als voltooid markeren
              </Button>
              <ConfirmActionButton
                title="P2-checklist resetten?"
                description="Hiermee wis je de lokale checkliststatus van dit project en zet je de poort terug naar de oorspronkelijke checklist."
                confirmLabel="Checklist resetten"
                cancelLabel="Checklist behouden"
                onConfirm={reset}
                buttonProps={{ size: "sm", variant: "ghost", className: "w-full justify-start" }}
              >
                <RefreshCcw size={14} className="mr-2" />
                Checklist resetten
              </ConfirmActionButton>
              <div className="pb-tile p-3 text-xs text-muted-foreground">
                De volgende uitbreiding blijft geblokkeerd totdat deze poort lokaal is gecontroleerd. Als je dit als voltooid markeert, wordt de opleveringspoort lokaal vastgelegd, maar het vervangt de echte smoke:p2-uitvoering niet.
              </div>
            </div>
          ) : null}
        </div>

        {markdownPreview ? (
          <div className="pb-tile p-3">
            <p className="text-sm font-medium">Voorbeeld van export van P2-checklist</p>
            <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded bg-background p-3 text-xs">{markdownPreview}</pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeGateChecklist;
