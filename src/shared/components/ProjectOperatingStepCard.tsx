"use client";

import { ArrowRight, CheckCircle2, CircleAlert, CircleDot, ShieldCheck } from "lucide-react";
import { Badge, Button, Card, CardContent } from "@/components/ui";
import type { Project } from "@/shared/lib/model";
import { getProjectOperatingStep, type ProjectOperatingStepTone } from "@/shared/lib/projectOperatingStep";

const toneClasses: Record<ProjectOperatingStepTone, string> = {
  blocked: "border-l-destructive bg-destructive/5",
  watch: "border-l-amber-500 bg-amber-500/5",
  active: "border-l-primary bg-primary/5",
  ready: "border-l-emerald-500 bg-emerald-500/5",
};

const toneBadgeVariant: Record<ProjectOperatingStepTone, "default" | "secondary" | "outline" | "destructive"> = {
  blocked: "destructive",
  watch: "secondary",
  active: "default",
  ready: "outline",
};

const toneIcon = {
  blocked: CircleAlert,
  watch: ShieldCheck,
  active: CircleDot,
  ready: CheckCircle2,
} satisfies Record<ProjectOperatingStepTone, typeof CheckCircle2>;

type ProjectOperatingStepCardProps = {
  project: Project;
  compact?: boolean;
  className?: string;
  actionLabel?: string;
  onOpen?: (route: string) => void;
};

export const ProjectOperatingStepCard = ({
  project,
  compact = false,
  className = "",
  actionLabel = "Volgende stap openen",
  onOpen,
}: ProjectOperatingStepCardProps) => {
  const step = getProjectOperatingStep(project);
  const Icon = toneIcon[step.tone];
  const content = (
    <div className={compact ? "space-y-3 p-3" : "space-y-4 p-4"}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={toneBadgeVariant[step.tone]} className="gap-1.5">
              <Icon size={12} />
              Aanbevolen volgende stap
            </Badge>
            <Badge variant="outline">{step.phaseLabel}</Badge>
            <Badge variant="secondary">{step.sourceLabel}</Badge>
            <Badge variant={step.blockerCount ? "destructive" : step.watchCount ? "secondary" : "outline"}>
              {step.blockerCount} {step.blockerCount === 1 ? "blokkade" : "blokkades"} · {step.watchCount} {step.watchCount === 1 ? "aandachtspunt" : "aandachtspunten"}
            </Badge>
          </div>
          <p className={compact ? "mt-2 text-sm font-semibold" : "mt-3 text-lg font-semibold"}>
            {step.label}
          </p>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{step.description}</p>
        </div>
        <Button
          className="w-full shrink-0 justify-center gap-2 sm:w-auto"
          size={compact ? "sm" : "default"}
          onClick={() => onOpen?.(step.route)}
        >
          {actionLabel}
          <ArrowRight size={14} />
        </Button>
      </div>

      {!compact ? (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border bg-background/70 p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Waarom nu</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{step.rationale}</p>
          </div>
          <div className="rounded-lg border bg-background/70 p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Bewijs om verder te gaan</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{step.proof}</p>
          </div>
        </div>
      ) : null}
    </div>
  );

  if (compact) {
    return (
      <div className={`min-w-0 overflow-hidden rounded-lg border-l-4 ${toneClasses[step.tone]} ${className}`}>
        {content}
      </div>
    );
  }

  return (
    <Card className={`min-w-0 overflow-hidden border-l-4 ${toneClasses[step.tone]} ${className}`}>
      <CardContent className="p-0">{content}</CardContent>
    </Card>
  );
};
