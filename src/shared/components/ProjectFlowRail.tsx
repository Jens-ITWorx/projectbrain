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
  attention: "Needs attention",
  done: "Done",
};

const stateClass: Record<NonNullable<FlowStep["state"]>, string> = {
  active: "border-primary bg-primary/5 text-primary",
  ready: "border-blue-200 bg-blue-50 text-blue-700",
  attention: "border-amber-200 bg-amber-50 text-amber-700",
  done: "border-green-200 bg-green-50 text-green-700",
};

export const ProjectFlowRail = ({ projectId, steps }: { projectId: string; steps?: Partial<FlowStep>[] }) => {
  const navigate = useNavigate();
  const defaultSteps: FlowStep[] = [
    {
      id: "workspace",
      title: "Orient",
      description: "Open Workspace and decide what matters now.",
      path: `/projects/${projectId}/workspace`,
      state: "active",
      icon: LayoutGrid,
    },
    {
      id: "build-loop",
      title: "Build Loop",
      description: "Central cockpit for repo status and next safe action.",
      path: `/projects/${projectId}/build-loop`,
      state: "active",
      icon: Workflow,
    },
    {
      id: "capture",
      title: "Capture",
      description: "Drop raw notes, build output, bugs, and ideas.",
      path: `/projects/${projectId}/capture`,
      state: "ready",
      icon: Inbox,
    },
    {
      id: "review",
      title: "Review",
      description: "Approve before anything becomes project truth.",
      path: `/projects/${projectId}/review-queue`,
      state: "attention",
      icon: ListChecks,
    },
    {
      id: "source-library",
      title: "Source Library",
      description: "Preserve original docs, links, text and media assets.",
      path: `/projects/${projectId}/source-library`,
      state: "ready",
      icon: Library,
    },
    {
      id: "blueprint",
      title: "Blueprint",
      description: "Generate and export design documentation.",
      path: `/projects/${projectId}/blueprint`,
      state: "ready",
      icon: Route,
    },
    {
      id: "docs",
      title: "Design docs",
      description: "Keep approved design documentation available as repo input.",
      path: `/projects/${projectId}/documentation`,
      state: "ready",
      icon: FileText,
    },
    {
      id: "skills",
      title: "Codex Skills",
      description: "Choose reusable build profiles before repo handoff.",
      path: `/projects/${projectId}/skills`,
      state: "ready",
      icon: Terminal,
    },
    {
      id: "repo-builder",
      title: "Repo Builder",
      description: "Import repo evidence, derive repo state, resolve gaps, then package delivery.",
      path: `/projects/${projectId}/repo-builder#repository-intake`,
      state: "ready",
      icon: FolderGit2,
    },
    {
      id: "handoffs",
      title: "Handoffs",
      description: "Copy controlled Codex prompts with scope, validation and rollback.",
      path: `/projects/${projectId}/handoffs`,
      state: "ready",
      icon: TerminalSquare,
    },
    {
      id: "session-packs",
      title: "Session Pack",
      description: "Bundle handoff, review, validation and feedback template.",
      path: `/projects/${projectId}/session-packs`,
      state: "ready",
      icon: PackageCheck,
    },
    {
      id: "execution",
      title: "Execute",
      description: "Run the selected repo slice or handoff.",
      path: `/projects/${projectId}/execution`,
      state: "ready",
      icon: PlayCircle,
    },
    {
      id: "execution-feedback",
      title: "Feedback",
      description: "Capture Codex report, changed files and validation evidence.",
      path: `/projects/${projectId}/execution-feedback`,
      state: "ready",
      icon: MessageCircleWarning,
    },
    {
      id: "history",
      title: "History",
      description: "Reopen, export or remove earlier runs and records.",
      path: `/projects/${projectId}/history`,
      state: "ready",
      icon: History,
    },
  ];

  const mergedSteps = defaultSteps.map((step) => ({ ...step, ...(steps?.find((item) => item.id === step.id) ?? {}) }));

  return (
    <Card className="overflow-hidden border-primary/20 bg-gradient-to-r from-primary/5 via-background to-background">
      <CardContent className="p-4">
        <div className="mb-3 flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-semibold">Project operating flow</p>
            <p className="text-xs text-muted-foreground">One logical route through the platform: orient, capture, review, document, shape the repo, then deliver.</p>
          </div>
          <Badge variant="outline" className="w-fit text-[10px] uppercase tracking-wide">Recommended path</Badge>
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
          <Button size="sm" onClick={() => navigate(`/projects/${projectId}/capture`)}>Start with capture</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/build-loop`)}>Open Build Loop</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/source-library`)}>Open Source Library</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/blueprint`)}>Open Blueprint Engine</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/review-queue`)}>Open Review Queue</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/skills`)}>Open Codex Skills</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/repo-builder#repository-intake`)}>Open Repo Builder</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/handoffs`)}>Open Handoffs</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/session-packs`)}>Open Session Packs</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/execution`)}>Open Execution Center</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/execution-feedback`)}>Open Execution Feedback</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/history`)}>Open History</Button>
        </div>
      </CardContent>
    </Card>
  );
};
