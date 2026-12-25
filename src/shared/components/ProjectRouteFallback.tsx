"use client";

import { AlertCircle, FolderOpen, RefreshCw, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui";
import { useOptionalProject } from "@/shared/contexts/ProjectContext";
import { SystemToneReporter } from "@/shared/contexts/ExperienceContext";

type ProjectRouteFallbackProps = {
  projectId?: string;
  title?: string;
  description?: string;
};

/**
 * Shown when a project route has no project to render. It distinguishes the three
 * honest reasons: the project list is still loading, it could not be loaded (the
 * project may well exist), or it loaded and this project is not in it.
 */
export const ProjectRouteFallback = ({ projectId, title, description }: ProjectRouteFallbackProps) => {
  const navigate = useNavigate();
  const projectContext = useOptionalProject();
  const loading = Boolean(projectContext?.projectDataLoading && !projectContext.projects.length);
  const loadError = !loading && !title && projectContext?.projectDataError && !projectContext.projects.length ? projectContext.projectDataError : undefined;
  const projectLabel = projectId ? ` "${projectId}"` : "";

  if (loading && !title) {
    return <div className="mx-auto max-w-3xl space-y-4 pt-10" aria-busy="true" aria-label="Project laden">
      <div className="h-4 w-40 pb-shimmer rounded-sm" />
      <div className="h-8 w-72 pb-shimmer rounded-sm" />
      <div className="h-40 pb-shimmer rounded-md" />
    </div>;
  }

  const heading = title ?? (loadError ? "Project kan niet geladen worden" : "Project niet gevonden");
  const body = description ?? (loadError
    ? `ProjectBrain is niet bereikbaar, dus of project${projectLabel} bestaat kan nu niet bevestigd worden.`
    : `Project${projectLabel} staat niet in je projecten. Zoek een bestaand project of start een nieuw project.`);

  return (
    <div className="mx-auto flex min-h-[55vh] max-w-3xl items-center justify-center p-6">
      <section role={loadError ? "alert" : undefined} className={`pb-surface w-full rounded-lg border bg-card/60 p-6${loadError ? " border-destructive/40" : ""}`}>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-[-0.03em]"><AlertCircle size={18} className={loadError ? "text-destructive" : "text-primary"} />{heading}</h1>
        {loadError ? <SystemToneReporter tone="fault" /> : null}
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{body}</p>
        {loadError ? <p className="mt-2 font-mono text-xs text-muted-foreground">Melding: {loadError}</p> : null}
        <div className="mt-5 flex flex-wrap gap-2">
          {loadError ? <Button onClick={() => void projectContext?.reloadProjectData()}><RefreshCw size={14} />Opnieuw proberen</Button> : null}
          <Button variant={loadError ? "outline" : "default"} onClick={() => navigate("/projects")}><FolderOpen size={14} />Naar projecten</Button>
          {loadError ? null : <Button variant="outline" onClick={() => navigate("/start")}><Sparkles size={14} />Nieuw project starten</Button>}
        </div>
      </section>
    </div>
  );
};
