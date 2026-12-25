"use client";

import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowRight, FileCode2, Settings2 } from "lucide-react";
import { Button, Card, CardContent, InfoHint } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { LiveActivityStream } from "@/features/history/components/LiveActivityStream";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { useProject } from "@/shared/contexts/ProjectContext";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { getOperatingLogForProject } from "@/shared/lib/projectbrainSelectors";

const technicalQueryKeys = ["proofFilter", "entryId", "focus", "releaseEvidenceScope"];

const ProjectActivity = () => {
  const { projectId } = useParams();
  const [searchParams] = useSearchParams();
  const { findProjectById } = useProject();
  const project = projectId ? findProjectById(projectId) : undefined;
  const logEntries = projectId ? [...(project?.starterOperatingLog ?? []), ...getOperatingLogForProject(projectId)]
    .filter((entry, index, all) => all.findIndex((candidate) => candidate.id === entry.id) === index)
    .sort((left, right) => new Date(right.timestamp).getTime() - new Date(left.timestamp).getTime()) : [];

  if (!project || !projectId) return <ProjectRouteFallback projectId={projectId} />;
  if (technicalQueryKeys.some((key) => searchParams.has(key))) return <Navigate to={`/projects/${projectId}/history-technical?${searchParams.toString()}`} replace />;

  return <div className="space-y-6">
    <PageHeader kicker={project.name} title="Activiteit" subtitle="Eerst wat nu loopt of herstelt, daarna resultaten en geschiedenis." />

    {projectBrainClientMode === "real" ? <LiveActivityStream projectId={projectId} /> : <section className="pb-section" aria-labelledby="history-title"><div className="pb-section-head"><h2 id="history-title" className="pb-section-title">Recente projectgeschiedenis</h2>{logEntries.length ? <span className="pb-num text-xs text-muted-foreground" title="Live uitvoeringsinformatie verschijnt zodra dit project met de ProjectBrain-backend verbonden is.">{Math.min(logEntries.length, 10)} van {logEntries.length}</span> : null}</div>{logEntries.length ? <ol className="divide-y divide-border/70 border-y border-border/70">{logEntries.slice(0, 10).map((entry) => <li key={entry.id} tabIndex={0} className="pb-row grid grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-3 px-1 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50" aria-hidden="true" /><span className="block min-w-0 truncate text-[14px]" title={entry.summary}>{entry.title}<span className="pb-quiet text-xs text-muted-foreground"> · {entry.summary}</span></span><time className="pb-num whitespace-nowrap text-xs text-muted-foreground" dateTime={entry.timestamp}>{new Date(entry.timestamp).toLocaleString("nl-BE", { dateStyle: "short", timeStyle: "short" })}</time></li>)}</ol> : <p className="border border-dashed px-5 py-6 text-sm text-muted-foreground">Nog geen activiteit vastgelegd voor dit project. Live uitvoeringsinformatie verschijnt zodra dit project met de ProjectBrain-backend verbonden is.</p>}</section>}

    <Card className="border-dashed"><CardContent className="pb-scope flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"><div><p className="flex items-center gap-2 font-medium"><Settings2 size={15} className="text-muted-foreground" />Volledige technische geschiedenis<InfoHint label="Wat staat er in de technische geschiedenis?">Ruwe events, bronimports, receipts, snapshots, builds, handoffs en releasebewijs blijven beschikbaar voor audit en diagnose.</InfoHint></p></div><Button asChild variant="outline"><Link to={`/projects/${projectId}/history-technical`}><FileCode2 size={14} />Technische geschiedenis <ArrowRight size={14} /></Link></Button></CardContent></Card>
  </div>;
};

export default ProjectActivity;
