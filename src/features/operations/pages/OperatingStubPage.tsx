"use client";

import { useParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { useProject } from "@/shared/contexts/ProjectContext";

type OperatingStubPageProps = {
  title: string;
  subtitle: string;
  items: Array<{
    id: string;
    title: string;
    description: string;
    meta?: string;
    status?: string;
  }>;
  methodStep?: string;
};

const OperatingStubPage = ({ title, subtitle, items, methodStep }: OperatingStubPageProps) => {
  const { projectId } = useParams();
  const { projects } = useProject();
  const project = projects.find((entry) => entry.id === projectId);

  if (!project) return <ProjectRouteFallback projectId={projectId} />;

  return (
    <div className="space-y-8">
      <PageHeader title={title} subtitle={subtitle} />

      {methodStep ? (
        <Card className="border-l-4 border-l-primary">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Operating method position</CardTitle>
            <CardDescription>{methodStep}</CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {items.map((item) => (
          <Card key={item.id}>
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-3">
                <CardTitle className="text-base">{item.title}</CardTitle>
                {item.status ? <Badge variant="outline">{item.status}</Badge> : null}
              </div>
              {item.meta ? <CardDescription>{item.meta}</CardDescription> : null}
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground leading-relaxed">{item.description}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {items.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-10 text-sm text-muted-foreground">
            No planning entries have been added for this project yet.
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
};

export default OperatingStubPage;
