"use client";

import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  GitBranch,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  TerminalSquare,
  Workflow,
} from "lucide-react";
import { Badge, Button, Card, CardContent } from "@/components/ui";
import { cn } from "@/shared/lib/utils";
import { resolveBuildLoopRailStepStatus, type BuildLoopRailStepId } from "@/shared/lib/buildLoopActionRailStatus";

type BuildLoopRailStep = {
  id: BuildLoopRailStepId;
  label: string;
  description: string;
  route: string;
  status: "done" | "active" | "next" | "blocked";
  metric?: string;
  icon: typeof TerminalSquare;
};

type BuildLoopActionRailProps = {
  projectId: string;
  activeStep: BuildLoopRailStepId;
  promptCount?: number;
  handoffCount?: number;
  sessionPackCount?: number;
  executionCount?: number;
  feedbackCount?: number;
  reviewCount?: number;
  truthCount?: number;
  currentStateCount?: number;
  title?: string;
  description?: string;
};

const statusLabel: Record<BuildLoopRailStep["status"], string> = {
  done: "Ready",
  active: "Now",
  next: "Volgende",
  blocked: "Waiting",
};

const statusClass: Record<BuildLoopRailStep["status"], string> = {
  done: "border-info/30 bg-info/10 text-info",
  active: "border-primary bg-primary/5 text-primary",
  next: "border-info/30 bg-info/10 text-info",
  blocked: "border-muted bg-muted/30 text-muted-foreground",
};

export const BuildLoopActionRail = ({
  projectId,
  activeStep,
  promptCount = 0,
  handoffCount = 0,
  sessionPackCount = 0,
  executionCount = 0,
  feedbackCount = 0,
  reviewCount = 0,
  truthCount = 0,
  currentStateCount = 0,
  title = "Sluitingspad van de uitvoeringscyclus",
  description = "Breng één deel van prompt en gecontroleerde overdracht naar uitvoeringsbewijs, beoordeelde projectkennis, projectupdate en huidige toestand.",
}: BuildLoopActionRailProps) => {
  const navigate = useNavigate();

  const steps = useMemo<BuildLoopRailStep[]>(() => {
    const doneByMetric: Partial<Record<BuildLoopRailStepId, boolean>> = {
      handoff: handoffCount > 0,
      "session-pack": sessionPackCount > 0,
      "prompt-builder": promptCount > 0 || handoffCount > 0,
      execution: executionCount > 0 || feedbackCount > 0,
      "execution-feedback": feedbackCount > 0,
      "review-queue": truthCount > 0,
      "current-state": currentStateCount > 0,
      "build-loop": currentStateCount > 0,
    };

    const resolveStatus = (id: BuildLoopRailStepId): BuildLoopRailStep["status"] => resolveBuildLoopRailStepStatus({
      id,
      activeStep,
      completed: Boolean(doneByMetric[id]),
      hasPendingReview: reviewCount > 0 && truthCount === 0,
    });

    return [
      {
        id: "prompt-builder",
        label: "Prompt",
        description: "Kies context en vorm de Codex-taak.",
        route: `/projects/${projectId}/prompts`,
        status: resolveStatus("prompt-builder"),
        metric: promptCount ? `${promptCount} prompt` : "context",
        icon: TerminalSquare,
      },
      {
        id: "handoff",
        label: "Overdracht",
        description: "Maak de afgebakende Codex-instructie.",
        route: `/projects/${projectId}/handoffs`,
        status: resolveStatus("handoff"),
        metric: `${handoffCount} klaar`,
        icon: TerminalSquare,
      },
      {
        id: "session-pack",
        label: "Pakket",
        description: "Bundel scripts, gidsen en feedbacksjabloon.",
        route: `/projects/${projectId}/session-packs`,
        status: resolveStatus("session-pack"),
        metric: `${sessionPackCount} ${sessionPackCount === 1 ? "pakket" : "pakketten"}`,
        icon: PackageCheck,
      },
      {
        id: "execution",
        label: "Uitvoeren",
        description: "Voer het gekozen pakket of de gekozen prompt uit.",
        route: `/projects/${projectId}/execution`,
        status: resolveStatus("execution"),
        metric: executionCount ? `${executionCount} ${executionCount === 1 ? "uitvoering" : "uitvoeringen"}` : "klaar",
        icon: FileCheck2,
      },
      {
        id: "execution-feedback",
        label: "Feedback",
        description: "Importeer het eindrapport van Codex.",
        route: `/projects/${projectId}/execution-feedback`,
        status: resolveStatus("execution-feedback"),
        metric: `${feedbackCount} ${feedbackCount === 1 ? "resultaat" : "resultaten"}`,
        icon: FileCheck2,
      },
      {
        id: "review-queue",
        label: "Beoordeling",
        description: "Keur goed voordat de projectkennis verandert.",
        route: `/projects/${projectId}/review-queue`,
        status: resolveStatus("review-queue"),
        metric: truthCount ? `${truthCount} vastgesteld` : `${reviewCount} ${reviewCount === 1 ? "item" : "items"}`,
        icon: ShieldCheck,
      },
      {
        id: "current-state",
        label: "Huidige toestand",
        description: "Genereer het statusrapport van het project opnieuw.",
        route: `/projects/${projectId}/runtime`,
        status: resolveStatus("current-state"),
        metric: `${currentStateCount} ${currentStateCount === 1 ? "rapport" : "rapporten"}`,
        icon: RefreshCw,
      },
      {
        id: "build-loop",
        label: "Lus",
        description: "Ga terug naar de cockpit voor het volgende deel.",
        route: `/projects/${projectId}/build-loop`,
        status: resolveStatus("build-loop"),
        icon: Workflow,
      },
    ];
  }, [activeStep, currentStateCount, executionCount, feedbackCount, handoffCount, projectId, promptCount, reviewCount, sessionPackCount, truthCount]);

  return (
    <Card className="">
      <CardContent className="space-y-4 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">RC-flow</Badge>
              <Badge variant="outline">van prompt tot huidige toestand</Badge>
            </div>
            <p className="mt-2 text-sm font-semibold">{title}</p>
            <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{description}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/build-loop`)}>
              <Workflow size={14} className="mr-2" />Uitvoeringscyclus
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/runtime`)}>
              <RefreshCw size={14} className="mr-2" />Huidige toestand
            </Button>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <button
                key={step.id}
                type="button"
                aria-label={`${step.label}: ${statusLabel[step.status]}. ${step.description}`}
                onClick={() => navigate(step.route)}
                className={cn("rounded-lg border p-3 text-left transition hover:-translate-y-0.5 hover:shadow-sm", statusClass[step.status])}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-md bg-background/80 shadow-sm">
                    <Icon size={16} />
                  </span>
                  {step.status === "done" ? <CheckCircle2 size={16} /> : <Badge variant="outline" className="bg-background/70 text-[10px]">{statusLabel[step.status]}</Badge>}
                </div>
                <p className="mt-3 text-sm font-semibold">{step.label}</p>
                <p className="mt-1 line-clamp-2 text-xs">{step.description}</p>
                {step.metric ? <p className="mt-2 text-[11px] font-medium">{step.metric}</p> : null}
              </button>
            );
          })}
        </div>
        <div className="pb-tile flex flex-wrap items-center gap-2 p-3 text-sm">
          <ClipboardCheck size={16} className="text-primary" />
          <span className="font-medium">Sluitingsregel:</span>
          <span className="text-muted-foreground">uitvoer is alleen bewijs; pas goedkeuring in Beoordelingen maakt er vastgestelde projectkennis van.</span>
        </div>
      </CardContent>
    </Card>
  );
};
