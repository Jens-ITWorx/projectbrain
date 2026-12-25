"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
import React from "react";
import { Link, useParams } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Bug as BugIcon, Plus, Search, AlertCircle, Layers, User } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/shared/lib/utils";
import { useProject } from "@/shared/contexts/ProjectContext";
import { PageHeader } from "@/components/ui/PageHeader";

const Bugs = () => {
  const { projectId } = useParams();
  const { projects } = useProject();
  const project = projects.find(p => p.id === projectId);
  const features = project?.featureGroups.flatMap((group) => group.features) ?? [];
  const allBugs = features.flatMap((feature) => feature.bugs);

  const [query, setQuery] = React.useState("");
  const needle = query.trim().toLowerCase();
  const visibleBugs = needle
    ? allBugs.filter((bug) => [bug.id, bug.title, bug.reporter, bug.feature].some((value) => value.toLowerCase().includes(needle)))
    : allBugs;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Bugs"
        subtitle="Volg fouten in je functies op en los ze op."
        actions={
          <Button asChild>
            <Link to={`/projects/${projectId}/capture`}><Plus size={16} />Bug vastleggen</Link>
          </Button>
        }
      />

      <div className="flex items-center gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
          <Input aria-label="Bugs zoeken" placeholder="Bugs zoeken" className="pl-10" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {visibleBugs.map((bug) => (
          <Card key={bug.id}>
            <CardContent className="flex items-start gap-4 p-4 sm:p-6">
              <div className="shrink-0 rounded-full bg-destructive/10 p-2.5 text-destructive">
                <BugIcon size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-xs font-bold text-destructive">{bug.id}</span>
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[10px] px-1.5 py-0",
                      bug.priority === "Critical" ? "bg-destructive text-destructive-foreground" : "text-destructive border-destructive/20"
                    )}
                  >
                    {valueLabel(bug.priority)}
                  </Badge>
                  <Link to={`/projects/${projectId}/features/${bug.feature}`} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline">
                    <Layers size={12} /> {features.find((feature) => feature.id === bug.feature)?.name ?? bug.feature}
                  </Link>
                </div>
                <h3 className="text-lg font-semibold">{bug.title}</h3>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <User size={12} /> Gemeld door {bug.reporter}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <AlertCircle size={12} /> Status: {valueLabel(bug.status)}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
        {allBugs.length > 0 && visibleBugs.length === 0 ? <p className="text-sm text-muted-foreground">Geen bug gevonden voor deze zoekopdracht.</p> : null}
        {allBugs.length === 0 && (
          <div className="text-center py-20 border-2 border-dashed rounded-xl bg-muted/10">
            <BugIcon size={48} className="mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">Nog geen bugs gemeld</h3>
            <p className="text-muted-foreground">Leg een bug vast zodra je er een tegenkomt. Na beoordeling hoort hij bij het project.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Bugs;