"use client";

import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, CheckCircle2, Circle, FileText, FolderGit2, History, Inbox, LayoutGrid, Library, ListChecks, MessageCircleWarning, PackageCheck, PlayCircle, Route, Terminal, TerminalSquare, Workflow } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/shared/lib/utils";

type FlowStep = {
  id: string;
  title: string;
  description: string;
  path: string;
  state?: "active" | "ready" | "attention" | "done";
  metric?: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
};

const stateLabel: Record<NonNullable<FlowStep["state"]>, string> = {
  active: "Active",
  ready: "Ready",
  attention: "Heeft aandacht nodig",
  done: "Done",
};

const stateClass: Record<NonNullable<FlowStep["state"]>, string> = {
  active: "border-primary bg-primary/5 text-primary",
  ready: "border-info/30 bg-info/10 text-info",
  attention: "border-warning/30 bg-warning/10 text-warning",
  done: "border-info/30 bg-info/10 text-info",
};

export const ProjectFlowRail = ({ projectId, steps }: { projectId: string; steps?: Partial<FlowStep>[] }) => {
  const navigate = useNavigate();
  const defaultSteps: FlowStep[] = [
    {
      id: "workspace",
      title: "Oriënteren",
      description: "Open de werkruimte en bepaal wat nu telt.",
      path: `/projects/${projectId}/workspace`,
      state: "active",
      icon: LayoutGrid,
    },
    {
      id: "build-loop",
      title: "Uitvoeringscyclus",
      description: "Centrale cockpit voor repositorystatus en de volgende veilige actie.",
      path: `/projects/${projectId}/build-loop`,
      state: "active",
      icon: Workflow,
    },
    {
      id: "capture",
      title: "Vastleggen",
      description: "Zet ruwe notities, buildoutput, bugs en ideeën hier neer.",
      path: `/projects/${projectId}/capture`,
      state: "ready",
      icon: Inbox,
    },
    {
      id: "review",
      title: "Beoordeling",
      description: "Keur goed voordat iets vastgestelde projectkennis wordt.",
      path: `/projects/${projectId}/review-queue`,
      state: "attention",
      icon: ListChecks,
    },
    {
      id: "source-library",
      title: "Bronnen",
      description: "Bewaar originele documenten, links, tekst en media.",
      path: `/projects/${projectId}/source-library`,
      state: "ready",
      icon: Library,
    },
    {
      id: "blueprint",
      title: "Blueprint",
      description: "Genereer en exporteer ontwerpdocumentatie.",
      path: `/projects/${projectId}/blueprint`,
      state: "ready",
      icon: Route,
    },
    {
      id: "docs",
      title: "Ontwerpdocumenten",
      description: "Houd goedgekeurde ontwerpdocumentatie beschikbaar als repositoryinput.",
      path: `/projects/${projectId}/documentation`,
      state: "ready",
      icon: FileText,
    },
    {
      id: "skills",
      title: "Uitvoeringsprofielen",
      description: "Kies herbruikbare bouwprofielen voor de repository-overdracht.",
      path: `/projects/${projectId}/skills`,
      state: "ready",
      icon: Terminal,
    },
    {
      id: "repo-builder",
      title: "Repositorybouwer",
      description: "Importeer repositorybewijs, leid de repositorystatus af, los hiaten op en verpak dan de levering.",
      path: `/projects/${projectId}/repo-builder#repository-intake`,
      state: "ready",
      icon: FolderGit2,
    },
    {
      id: "handoffs",
      title: "Overdrachten",
      description: "Kopieer gecontroleerde Codex-prompts met scope, controle en rollback.",
      path: `/projects/${projectId}/handoffs`,
      state: "ready",
      icon: TerminalSquare,
    },
    {
      id: "session-packs",
      title: "Sessiepakket",
      description: "Bundel overdracht, beoordeling, controle en feedbacksjabloon.",
      path: `/projects/${projectId}/session-packs`,
      state: "ready",
      icon: PackageCheck,
    },
    {
      id: "execution",
      title: "Uitvoeren",
      description: "Voer het gekozen repositorydeel of de overdracht uit.",
      path: `/projects/${projectId}/execution`,
      state: "ready",
      icon: PlayCircle,
    },
    {
      id: "execution-feedback",
      title: "Feedback",
      description: "Leg het Codex-rapport, gewijzigde bestanden en controlebewijs vast.",
      path: `/projects/${projectId}/execution-feedback`,
      state: "ready",
      icon: MessageCircleWarning,
    },
    {
      id: "history",
      title: "Geschiedenis",
      description: "Heropen, exporteer of verwijder eerdere uitvoeringen en records.",
      path: `/projects/${projectId}/history`,
      state: "ready",
      icon: History,
    },
  ];

  const mergedSteps = defaultSteps.map((step) => ({ ...step, ...(steps?.find((item) => item.id === step.id) ?? {}) }));

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-4">
        <div className="mb-3 flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-semibold">Werkstroom van het project</p>
            <p className="text-xs text-muted-foreground">Eén logische route door het platform: oriënteren, vastleggen, beoordelen, documenteren, de repository vormgeven en dan opleveren.</p>
          </div>
          <Badge variant="outline" className="w-fit text-[10px]">Aanbevolen route</Badge>
        </div>
        <div className="grid gap-2 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12">
          {mergedSteps.map((step, index) => {
            const Icon = step.icon;
            const state = step.state ?? "ready";
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => navigate(step.path)}
                className={cn(
                  "relative rounded-xl border bg-background p-3 text-left transition-all hover:-translate-y-0.5 hover:shadow-md",
                  stateClass[state],
                )}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-background/80 shadow-sm">
                    <Icon size={16} />
                  </span>
                  {state === "done" ? <CheckCircle2 size={16} /> : <Circle size={14} className="opacity-60" />}
                </div>
                <p className="text-sm font-semibold">{index + 1}. {step.title}</p>
                <p className="mt-1 line-clamp-2 text-xs">{step.description}</p>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <Badge variant="outline" className="bg-background/70 text-[10px]">{stateLabel[state]}</Badge>
                  {step.metric && <span className="text-[11px] font-semibold">{step.metric}</span>}
                </div>
                {index < mergedSteps.length - 1 && <ArrowRight className="absolute -right-3 top-1/2 hidden h-4 w-4 -translate-y-1/2 text-muted-foreground md:block" />}
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => navigate(`/projects/${projectId}/capture`)}>Begin met vastleggen</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/build-loop`)}>Uitvoeringscyclus openen</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/source-library`)}>Bronnen openen</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/blueprint`)}>Blauwdruk openen</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/review-queue`)}>Beoordelingen openen</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/skills`)}>Uitvoeringsprofielen openen</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/repo-builder#repository-intake`)}>Repositorybouwer openen</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/handoffs`)}>Open Handoffs</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/session-packs`)}>Sessiepakketten openen</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/execution`)}>Uitvoering openen</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/execution-feedback`)}>Uitvoeringsresultaat openen</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/history`)}>Geschiedenis openen</Button>
        </div>
      </CardContent>
    </Card>
  );
};
