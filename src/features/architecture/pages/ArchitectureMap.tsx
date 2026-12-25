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
        <PageHeader title="Architectuur" subtitle="Resultaat van de architectuurverkenning voor het gekozen project." />
        <Card>
          <CardHeader><CardTitle>Nog geen architectuurmodel</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>Voer een architectuurcontrole uit om frontend, backend, services, API, deployment en datalagen op te zetten.</p>
            <Button size="sm" onClick={() => navigate(`/projects/${projectId}/brainstorm?scope=architecture&mode=structure&title=${encodeURIComponent("Architectuurverkenning")}&prompt=${encodeURIComponent("Verken het ontbrekende architectuurmodel van dit project voordat je aan de uitvoering begint.")}`)}>Architectuur brainstormen</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Architectuur"
        subtitle="Architectuurmodel van het project dat wordt gebruikt vóór functiedetectie en het maken van contextpakketten."
      />

      <Card className="">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Boxes className="h-5 w-5" /> {architecture.summary}</CardTitle>
          <CardDescription>Verkenningsuitvoering {architecture.discoveryRunId} - laatst bijgewerkt {architecture.lastUpdated}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {architecture.stack.map((tech) => <Badge key={tech} variant="secondary">{tech}</Badge>)}
          </div>
          {architecture.risks.length > 0 && (
            <div className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
              <div className="mb-2 flex items-center gap-2 font-semibold"><ShieldAlert className="h-4 w-4" /> Architectuurrisico's</div>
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
                <div key={artifact.id} className="pb-tile p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{artifact.name}</p>
                      <p className="text-sm text-muted-foreground">{artifact.role}</p>
                    </div>
                    <Badge variant="outline">{artifact.confidence}%</Badge>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">Bron: {artifact.source} - waargenomen {artifact.lastObservedAt}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>


      <Card className="">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><BrainCircuit className="h-5 w-5" /> Architectuurbrainstorm</CardTitle>
          <CardDescription>Test het architectuurmodel grondig voordat aanbevelingen vastgestelde projectkennis worden.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => navigate(`/projects/${projectId}/brainstorm?scope=architecture&mode=stress-test&title=${encodeURIComponent(architecture.summary)}&prompt=${encodeURIComponent([...architecture.stack, ...architecture.risks, ...architecture.recommendations].join("\n"))}`)}>Architectuur grondig testen</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/brainstorm?scope=architecture&mode=implementation&title=${encodeURIComponent("Uitvoeringsdeel van de architectuur")}&prompt=${encodeURIComponent(architecture.recommendations[0] ?? architecture.summary)}`)}>Uitvoeringsdeel brainstormen</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Aanbevolen volgende architectuuracties</CardTitle>
          <CardDescription>Architectuursuggesties moeten eerst beoordeeld worden voordat ze vastgestelde projectkennis worden.</CardDescription>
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
