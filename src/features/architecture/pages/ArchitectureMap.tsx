"use client";

import { useNavigate, useParams } from "react-router-dom";
import { Boxes, BrainCircuit, Server, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/button";
import { getArchitectureModelsForProject } from "@/shared/lib/projectbrainSelectors";

const ArchitectureMap = () => {
  const navigate = useNavigate();
  const { projectId } = useParams();
  const architecture = projectId ? getArchitectureModelsForProject(projectId) : undefined;

  if (!architecture) {
    return (
      <div className="space-y-6">
        <PageHeader title="Architecture Map" subtitle="Architecture-first discovery output for the selected project." />
        <Card>
          <CardHeader><CardTitle>No architecture model yet</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>Run an architecture-first check to seed frontend, backend, services, API, deployment and data layers.</p>
            <Button size="sm" onClick={() => navigate(`/projects/${projectId}/brainstorm?scope=architecture&mode=structure&title=${encodeURIComponent("Architecture discovery")}&prompt=${encodeURIComponent("Explore the missing architecture model for this project before committing to implementation.")}`)}>Brainstorm architecture</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Architecture Map"
        subtitle="Architecture-first project model used before feature detection and context-pack generation."
      />

      <Card className="border-l-4 border-l-primary">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Boxes className="h-5 w-5" /> {architecture.summary}</CardTitle>
          <CardDescription>Discovery run {architecture.discoveryRunId} - last updated {architecture.lastUpdated}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {architecture.stack.map((tech) => <Badge key={tech} variant="secondary">{tech}</Badge>)}
          </div>
          {architecture.risks.length > 0 && (
            <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
              <div className="mb-2 flex items-center gap-2 font-semibold"><ShieldAlert className="h-4 w-4" /> Architecture risks</div>
              <ul className="list-disc space-y-1 pl-5">
                {architecture.risks.map((risk) => <li key={risk}>{risk}</li>)}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {architecture.layers.map((layer) => (
          <Card key={layer.name}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 capitalize"><Server className="h-4 w-4 text-primary" /> {layer.name}</CardTitle>
              <CardDescription>{layer.technologies.join(" / ")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {layer.artifacts.map((artifact) => (
                <div key={artifact.id} className="rounded-md border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{artifact.name}</p>
                      <p className="text-sm text-muted-foreground">{artifact.role}</p>
                    </div>
                    <Badge variant="outline">{artifact.confidence}%</Badge>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">Source: {artifact.source} - observed {artifact.lastObservedAt}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>


      <Card className="border-l-4 border-l-fuchsia-500 bg-fuchsia-500/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><BrainCircuit className="h-5 w-5" /> Architecture Brainstorm CPU</CardTitle>
          <CardDescription>Stress-test the architecture model before turning recommendations into accepted truth.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => navigate(`/projects/${projectId}/brainstorm?scope=architecture&mode=stress-test&title=${encodeURIComponent(architecture.summary)}&prompt=${encodeURIComponent([...architecture.stack, ...architecture.risks, ...architecture.recommendations].join("\n"))}`)}>Stress-test architecture</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/brainstorm?scope=architecture&mode=implementation&title=${encodeURIComponent("Architecture implementation slice")}&prompt=${encodeURIComponent(architecture.recommendations[0] ?? architecture.summary)}`)}>Brainstorm implementation slice</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recommended next architecture actions</CardTitle>
          <CardDescription>Architecture suggestions are review-gated before becoming project truth.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {architecture.recommendations.map((recommendation) => (
            <Badge key={recommendation} variant="outline" className="px-3 py-2 font-normal">{recommendation}</Badge>
          ))}
        </CardContent>
      </Card>
    </div>
  );
};

export default ArchitectureMap;
