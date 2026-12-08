"use client";

import { AlertCircle, FolderOpen, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";

type ProjectRouteFallbackProps = {
  projectId?: string;
  title?: string;
  description?: string;
};

export const ProjectRouteFallback = ({
  projectId,
  title = "Project niet gevonden",
  description,
}: ProjectRouteFallbackProps) => {
  const navigate = useNavigate();
  const projectLabel = projectId ? ` "${projectId}"` : "";

  return (
    <div className="mx-auto flex min-h-[55vh] max-w-3xl items-center justify-center p-6">
      <Card className="w-full border-l-4 border-l-amber-500">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertCircle size={18} />
            {title}
          </CardTitle>
          <CardDescription>
            {description ??
              `Project${projectLabel} is niet beschikbaar. Zoek een bestaand project of start een nieuw project vanuit één duidelijke flow.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button onClick={() => navigate("/projects")}>
            <FolderOpen size={14} className="mr-2" />
            Projecten zoeken
          </Button>
          <Button variant="outline" onClick={() => navigate("/start")}>
            <Sparkles size={14} className="mr-2" />
            Nieuw project starten
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};
