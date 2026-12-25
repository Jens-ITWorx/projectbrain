"use client";

import { useParams } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { useProject } from "@/shared/contexts/ProjectContext";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";

const ProjectDNA = () => {
  const { projectId } = useParams();
  const { projects } = useProject();
  const project = projects.find((item) => item.id === projectId);

  if (!project) return <ProjectRouteFallback projectId={projectId} />;

  const { dna } = project;

  return (
    <div className="space-y-8">
      <PageHeader
        title={`${project.name} DNA`}
        subtitle="Project-DNA is vereiste context voor elke gegenereerde uitvoer en beslissing."
      />

      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Visie</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">{dna.vision}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Doelen en niet-doelen</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <p className="font-semibold mb-2">Doelen</p>
              <ul className="text-sm text-muted-foreground space-y-1 list-disc pl-4">
                {dna.goals.map((goal) => <li key={goal}>{goal}</li>)}
              </ul>
            </div>
            <div>
              <p className="font-semibold mb-2">Niet-doelen</p>
              <ul className="text-sm text-muted-foreground space-y-1 list-disc pl-4">
                {dna.nonGoals.map((goal) => <li key={goal}>{goal}</li>)}
              </ul>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Doelgroep, principes, volwassenheid</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p><span className="font-semibold">Doelgroep:</span> {dna.targetAudience}</p>
            <p><span className="font-semibold">Volwassenheidsfase:</span> {dna.maturityStage}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              {dna.principles.map((principle) => <Badge key={principle}>{principle}</Badge>)}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Succesmaatstaven</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 gap-4 text-sm">
              {dna.successMetrics.map((metric) => (
                <div key={metric.metric} className="pb-tile p-3">
                  <p className="font-semibold">{metric.metric}</p>
                  <p className="text-muted-foreground">Doel: {metric.target}</p>
                  {metric.targetValue !== undefined && (
                    <p className="text-muted-foreground">Doelwaarde: {metric.targetValue}</p>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default ProjectDNA;
