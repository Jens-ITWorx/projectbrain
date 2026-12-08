"use client";

import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowRight, FileCode2, Settings2 } from "lucide-react";
import { Button, Card, CardContent } from "@/components/ui";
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
    <PageHeader title="Activiteit" subtitle="Eerst wat nu loopt, wacht of automatisch herstelt. Daarna pas recente resultaten en geschiedenis." />

    {projectBrainClientMode === "real" ? <LiveActivityStream projectId={projectId} /> : <Card><CardContent className="space-y-3 p-5"><p className="font-semibold">Recente projectgeschiedenis</p><p className="text-sm text-muted-foreground">Live uitvoeringsinformatie is beschikbaar zodra dit project met de productieomgeving verbonden is.</p>{logEntries.slice(0, 10).map((entry) => <div key={entry.id} className="rounded-lg border p-3"><p className="font-medium">{entry.title}</p><p className="mt-1 text-sm text-muted-foreground">{entry.summary}</p></div>)}</CardContent></Card>}

    <Card className="border-dashed"><CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"><div><p className="flex items-center gap-2 font-semibold"><Settings2 size={17} />Volledige technische geschiedenis</p><p className="mt-1 max-w-2xl text-sm text-muted-foreground">Ruwe events, bronimports, receipts, snapshots, builds, handoffs en releasebewijs blijven beschikbaar voor audit en diagnose.</p></div><Button asChild variant="outline"><Link to={`/projects/${projectId}/history-technical`}><FileCode2 size={14} />Technische geschiedenis <ArrowRight size={14} /></Link></Button></CardContent></Card>
  </div>;
};

export default ProjectActivity;
