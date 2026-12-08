"use client";

import React from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  FileText,
  FolderTree,
  PlayCircle,
  Sparkles,
  UsersRound,
} from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { Progress } from "@/components/ui/progress";
import { useProject } from "@/shared/contexts/ProjectContext";
import type { Project } from "@/shared/lib/model";

type FirstRunLaunchpadProps = {
  project: Project;
  contextPackCount: number;
};

const getActionTone = (status: string) => {
  if (status === "recommended") return "border-primary bg-primary/5";
  if (status === "ready") return "border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/20";
  if (status === "done") return "border-muted bg-muted/40 text-muted-foreground";
  return "border-border bg-background";
};

const getLaneTone = (status: string) => {
  if (status === "done") return "border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/20";
  if (status === "active") return "border-primary/50 bg-primary/5";
  if (status === "blocked") return "border-destructive/40 bg-destructive/5";
  return "border-border bg-background/70";
};

export const FirstRunLaunchpad = ({ project, contextPackCount }: FirstRunLaunchpadProps) => {
  const navigate = useNavigate();
  const { markFirstRunActionDone, runFirstRunStarterSprint, generateFirstImplementationTask } = useProject();
  const firstRun = project.firstRun;
  if (!firstRun) return null;

  const reviewCount = project.starterReviewItems?.length ?? 0;
  const documentationCount = project.starterDocumentationItems?.length ?? 0;
  const generatedDocumentationCount = project.starterDocumentationItems?.filter((doc) => doc.status === "AI-generated" || doc.status === "draft").length ?? 0;
  const completedActions = firstRun.nextActions.filter((action) => action.status === "done").length;
  const progress = Math.round(
    Math.min(
      100,
      (((contextPackCount ? 1 : 0) + (reviewCount ? 1 : 0) + (documentationCount ? 1 : 0)) / 3) * 55 +
        (completedActions / Math.max(1, firstRun.nextActions.length)) * 30 +
        (generatedDocumentationCount ? 15 : 0),
    ),
  );

  const firstImplementationReviewItem = (project.starterReviewItems ?? []).find((item) => item.source === "Guided start execution flow");
  const firstImplementationTaskReady = Boolean(firstImplementationReviewItem);
  const executeStarterSprint = () => runFirstRunStarterSprint(project.id);
  const createImplementationTask = () => {
    if (firstImplementationTaskReady) {
      navigate(`/projects/${project.id}/review-queue`);
      return;
    }
    generateFirstImplementationTask(project.id);
  };

  return (
    <Card className="overflow-hidden border-primary/30 bg-gradient-to-br from-primary/8 via-background to-background shadow-sm">
      <CardHeader className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="gap-1" variant="secondary"><Sparkles size={13} /> Eerste configuratie voltooid</Badge>
              <Badge variant="outline">{firstRun.archetypeLabel}</Badge>
              <Badge variant="outline">{firstRun.documentationDepth}</Badge>
              {firstRun.sprints?.length ? <Badge className="gap-1" variant="secondary"><PlayCircle size={13} /> {firstRun.sprints.length} sprint(s)</Badge> : null}
            </div>
            <CardTitle className="text-2xl">Je projectgeheugen is klaar voor de eerste stap</CardTitle>
            <CardDescription className="max-w-3xl text-sm leading-6">
              De configuratie maakte project-DNA, contextpakketten, reviewitems en een eerste focus. Werk hieronder verder zonder de controle vóór acceptatie over te slaan.
            </CardDescription>
          </div>
          <div className="min-w-64 rounded-xl border bg-background/80 p-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">Startgereedheid</span>
              <span className="text-muted-foreground">{progress}%</span>
            </div>
            <Progress value={progress} className="mt-3 h-2" />
            <p className="mt-2 text-xs text-muted-foreground">
              {generatedDocumentationCount
                ? `${generatedDocumentationCount} startconcept(en) gemaakt. Review is nu de volgende stap.`
                : "De startartefacten zijn klaar. Voer de startsprint uit om het eerste reviewpakket te maken."}
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="rounded-xl border bg-background/70 p-3">
            <div className="flex items-center gap-2 text-sm font-semibold"><BookOpen size={15} /> Documenten gepland</div>
            <p className="mt-1 text-2xl font-semibold">{firstRun.recommendedDocs.length}</p>
            <p className="text-xs text-muted-foreground">Eerste kandidaten</p>
          </div>
          <div className="rounded-xl border bg-background/70 p-3">
            <div className="flex items-center gap-2 text-sm font-semibold"><ClipboardCheck size={15} /> Reviewvoorstellen</div>
            <p className="mt-1 text-2xl font-semibold">{reviewCount}</p>
            <p className="text-xs text-muted-foreground">Wachten op jouw goedkeuring</p>
          </div>
          <div className="rounded-xl border bg-background/70 p-3">
            <div className="flex items-center gap-2 text-sm font-semibold"><Sparkles size={15} /> Contextpakketten</div>
            <p className="mt-1 text-2xl font-semibold">{contextPackCount}</p>
            <p className="text-xs text-muted-foreground">Beschikbaar voor prompts en overdrachten</p>
          </div>
          <div className="rounded-xl border bg-background/70 p-3">
            <div className="flex items-center gap-2 text-sm font-semibold"><FolderTree size={15} /> Repositorymappen</div>
            <p className="mt-1 text-2xl font-semibold">{firstRun.repoFolders.length}</p>
            <p className="text-xs text-muted-foreground">Aanbevolen exportstructuur</p>
          </div>
        </div>

        <div className="rounded-2xl border bg-background/70 p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold"><UsersRound size={16} /> Uitvoeringssporen</div>
              <p className="mt-1 text-xs text-muted-foreground">Een gecoördineerde eerste ronde voor architectuur, documentatie, review en oplevering. Dit maakt concepten, geen geaccepteerde projectwaarheid.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="gap-2" onClick={createImplementationTask}>
                <FileText size={15} /> {firstImplementationTaskReady ? "Eerste taak beoordelen" : "Eerste implementatietaak maken"}
              </Button>
              <Button className="gap-2" onClick={executeStarterSprint}>
                <PlayCircle size={15} /> Startsprint uitvoeren
              </Button>
            </div>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            {(firstRun.lanes ?? []).map((lane) => (
              <div key={lane.id} className={`rounded-xl border p-3 ${getLaneTone(lane.status)}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">{lane.title}</p>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">{lane.responsibility}</p>
                  </div>
                  <Badge variant={lane.status === "done" ? "secondary" : "outline"}>{lane.status}</Badge>
                </div>
                <Progress value={lane.progress} className="mt-3 h-1.5" />
                <p className="mt-2 text-xs text-muted-foreground">Volgende: {lane.nextStep}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-3 lg:grid-cols-4">
          {firstRun.nextActions.map((action) => (
            <div key={action.id} className={`rounded-xl border p-4 transition ${getActionTone(action.status)}`}>
              <button
                type="button"
                onClick={() => navigate(action.route)}
                className="w-full text-left"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold">{action.label}</p>
                      {action.owner ? <Badge variant="outline">{action.owner}</Badge> : null}
                    </div>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">{action.description}</p>
                    {action.expectedOutput ? <p className="mt-2 text-xs font-medium">Resultaat: {action.expectedOutput}</p> : null}
                  </div>
                  <ArrowRight size={15} className="mt-0.5 text-muted-foreground" />
                </div>
              </button>
              {action.status !== "done" ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-3 h-8 px-2 text-xs"
                  onClick={() => markFirstRunActionDone(project.id, action.id)}
                >
                  Markeren als voorbereid
                </Button>
              ) : (
                <div className="mt-3 flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300"><CheckCircle2 size={13} /> Voorbereid</div>
              )}
            </div>
          ))}
        </div>

        {firstRun.sprints?.length ? (
          <div className="rounded-2xl border bg-muted/30 p-4">
            <p className="text-sm font-semibold">Geschiedenis van startsprints</p>
            <div className="mt-3 grid gap-2">
              {firstRun.sprints.slice(-3).reverse().map((sprint) => (
                <div key={sprint.id} className="rounded-xl border bg-background p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">{sprint.title}</p>
                    <span className="text-xs text-muted-foreground">{new Date(sprint.createdAt).toLocaleString("nl-BE")}</span>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{sprint.summary}</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button className="gap-2" onClick={() => navigate(`/projects/${project.id}/blueprint`)}><BookOpen size={14} /> Ontwerpmotor openen</Button>
          <Button variant="outline" className="gap-2" onClick={() => navigate(`/projects/${project.id}/review-queue`)}><CheckCircle2 size={14} /> Startitems beoordelen</Button>
          <Button variant="outline" className="gap-2" onClick={() => navigate(`/projects/${project.id}/context-packs`)}><Sparkles size={14} /> Contextpakketten bekijken</Button>
          <Button variant="outline" className="gap-2" onClick={createImplementationTask}><FileText size={14} /> {firstImplementationTaskReady ? "Eerste taak beoordelen" : "Eerste implementatietaak maken"}</Button>
          <Button variant="outline" className="gap-2" onClick={() => navigate(`/projects/${project.id}/blueprint`)}><FileDown size={14} /> Repository-export voorbereiden</Button>
        </div>
      </CardContent>
    </Card>
  );
};
