"use client";

import { labRoutesAvailable } from "@/shared/lib/labRoutes";
import React from "react";
import { ArrowRight, Network, Wand2 } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Button, EmptyState } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { useProject } from "@/shared/contexts/ProjectContext";
import { getDocumentationItemsForProject } from "@/shared/lib/projectbrainSelectors";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type RelationTypeFilter =
  | "all"
  | "depends_on"
  | "conflicts_with"
  | "duplicates"
  | "supersedes"
  | "belongs_to"
  | "implements"
  | "references";


type RelationshipSuggestion = {
  id: string;
  from: string;
  to: string;
  type: RelationTypeFilter;
  rationale: string;
  confidence: number;
  actionLabel: string;
  actionRoute: string;
};

const buildRelationshipSuggestions = ({
  projectId,
  featureGroups,
  contextPacks,
}: {
  projectId: string;
  featureGroups: ReturnType<typeof useProject>["featureGroups"];
  contextPacks: ReturnType<typeof useProject>["contextPacks"];
}): RelationshipSuggestion[] => {
  const docs = getDocumentationItemsForProject(projectId);
  const features = featureGroups.flatMap((group) => group.features.map((feature) => ({ ...feature, groupName: group.name })));
  const suggestions: RelationshipSuggestion[] = [];

  for (const pack of contextPacks.slice(0, 4)) {
    for (const featureId of (pack.featureIds ?? []).slice(0, 3)) {
      const feature = features.find((item) => item.id === featureId);
      if (!feature) continue;
      suggestions.push({
        id: `${pack.id}-${feature.id}`,
        from: pack.title,
        to: feature.name,
        type: "references",
        rationale: `Het contextpakket vermeldt ${feature.name} al als signaal binnen de scope, dus deze relatie kan worden beoordeeld en expliciet gemaakt.`,
        confidence: 4,
        actionLabel: "Contextpakketten openen",
        actionRoute: `/projects/${projectId}/context-packs`,
      });
    }
  }

  for (const doc of docs.slice(0, 6)) {
    for (const featureId of (doc.linkedFeatureIds ?? []).slice(0, 2)) {
      const feature = features.find((item) => item.id === featureId);
      if (!feature) continue;
      suggestions.push({
        id: `${doc.id}-${feature.id}`,
        from: doc.title,
        to: feature.name,
        type: "references",
        rationale: `De documentatie verwijst al naar ${feature.name}. Deze relatie beoordelen verbetert de traceerbaarheid tussen ontwerpdocumenten en implementatiescope.`,
        confidence: 4,
        actionLabel: "Documentatie openen",
        actionRoute: `/projects/${projectId}/documentation`,
      });
    }
  }

  for (const feature of features.filter((item) => item.initiativeId).slice(0, 5)) {
    suggestions.push({
      id: `initiative-${feature.id}`,
      from: feature.initiativeId ?? "initiative",
      to: feature.name,
      type: "belongs_to",
      rationale: `${feature.name} is gekoppeld aan een opdracht en hoort zichtbaar te zijn in de afhankelijkheidsketen van de roadmap.`,
      confidence: 5,
      actionLabel: "Functiekaart openen",
      actionRoute: `/projects/${projectId}/features?initiativeId=${feature.initiativeId}`,
    });
  }

  const unique = new Map(suggestions.map((item) => [item.id, item]));
  return Array.from(unique.values()).slice(0, 10);
};

const RelationshipGraph = () => {
  const navigate = useNavigate();
  const { projectId } = useParams();
  const { projects, relationships, featureGroups, contextPacks } = useProject();
  const project = projects.find((item) => item.id === projectId);

  const [relationType, setRelationType] = React.useState<RelationTypeFilter>("all");
  const [minConfidence, setMinConfidence] = React.useState<number>(1);
  const [search, setSearch] = React.useState("");

  if (!project) return <ProjectRouteFallback projectId={projectId} />;

  const filtered = relationships
    .filter(
      (relationship) =>
        (relationType === "all" || relationship.type === relationType) &&
        relationship.confidence >= minConfidence &&
        (relationship.from.toLowerCase().includes(search.toLowerCase()) ||
          relationship.to.toLowerCase().includes(search.toLowerCase()) ||
          relationship.rationale.toLowerCase().includes(search.toLowerCase())),
    )
    .sort((a, b) => b.strength - a.strength);

  const suggestions = buildRelationshipSuggestions({ projectId: project.id, featureGroups, contextPacks });

  return (
    <div className="space-y-8">
      <PageHeader
        title="Relaties"
        subtitle="Eenvoudige graafweergave met filters voor relatie en zekerheid."
      />

      <div className="grid gap-3 md:grid-cols-3">
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Zoek op van, naar of reden"
        />
        <Select value={relationType} onValueChange={(value) => setRelationType(value as RelationTypeFilter)}>
          <SelectTrigger>
            <SelectValue placeholder="Soort relatie" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Alle soorten</SelectItem>
            <SelectItem value="depends_on">Afhankelijk van</SelectItem>
            <SelectItem value="conflicts_with">Botst met</SelectItem>
            <SelectItem value="duplicates">Dubbel van</SelectItem>
            <SelectItem value="supersedes">Vervangt</SelectItem>
            <SelectItem value="belongs_to">Hoort bij</SelectItem>
            <SelectItem value="implements">Implementeert</SelectItem>
            <SelectItem value="references">Verwijst naar</SelectItem>
          </SelectContent>
        </Select>
        <Select
          value={String(minConfidence)}
          onValueChange={(value) => setMinConfidence(Number(value))}
        >
          <SelectTrigger>
            <SelectValue placeholder="Minimale zekerheid" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="1">Zekerheid 1+</SelectItem>
            <SelectItem value="2">Zekerheid 2+</SelectItem>
            <SelectItem value="3">Zekerheid 3+</SelectItem>
            <SelectItem value="4">Zekerheid 4+</SelectItem>
            <SelectItem value="5">Zekerheid 5</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Verbindingen</CardTitle>
          <CardDescription>{filtered.length} {filtered.length === 1 ? "relatie" : "relaties"} in het huidige filter.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {filtered.map((relationship) => (
              <Card key={relationship.id} className="p-3">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {relationship.from} <span className="text-muted-foreground">→</span> {relationship.to}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {relationship.type} - sterkte {relationship.strength}
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground">{relationship.rationale}</p>
                </div>
                <div className="mt-3 flex gap-2 text-xs">
                  <span className="px-2 py-1 rounded-md bg-muted">{relationship.source}</span>
                  <span className="px-2 py-1 rounded-md bg-muted">zekerheid {relationship.confidence}</span>
                  <span className="px-2 py-1 rounded-md bg-muted">soort {relationship.type}</span>
                  {labRoutesAvailable ? <Link
                    to={`/projects/${project.id}/snapshots`}
                    className="underline underline-offset-4 text-primary"
                  >
                    Momentopnamen bekijken
                  </Link> : null}
                </div>
              </Card>
            ))}
            {filtered.length === 0 && suggestions.length > 0 && (
              <div className="space-y-3">
                <EmptyState
                  icon={Wand2}
                  title="Geen beoordeelde relaties voldoen aan dit filter"
                  description="ProjectBrain vond mogelijke verbanden in bestaande documenten, contextpakketten en functies die aan een opdracht zijn gekoppeld. Beoordeel deze bronnen om nuttige suggesties om te zetten in expliciet relatiebewijs."
                  action={{ label: "Functiekaart openen", onClick: () => navigate(`/projects/${project.id}/features`) }}
                  secondaryAction={{ label: "Documentatie openen", onClick: () => navigate(`/projects/${project.id}/documentation`) }}
                />
                <div className="grid gap-3 md:grid-cols-2">
                  {suggestions.map((suggestion) => (
                    <Card key={suggestion.id} className="border-dashed bg-muted/20 p-3">
                      <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                        <span>{suggestion.from}</span>
                        <ArrowRight size={14} className="text-muted-foreground" />
                        <span>{suggestion.to}</span>
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">{suggestion.rationale}</p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <Badge variant="outline">voorgesteld</Badge>
                        <Badge variant="secondary">zekerheid {suggestion.confidence}</Badge>
                        <Button size="sm" variant="ghost" onClick={() => navigate(suggestion.actionRoute)}>
                          {suggestion.actionLabel}
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              </div>
            )}
            {filtered.length === 0 && suggestions.length === 0 && (
              <EmptyState
                icon={Network}
                title="Nog geen relaties"
                description="Relaties verschijnen zodra functies, documenten, brainstorms, bewijs en contextpakketten aan elkaar zijn gekoppeld. Begin met het maken van functies of documentatie en beoordeel hier daarna de voorgestelde verbanden."
                action={{ label: "Functiekaart openen", onClick: () => navigate(`/projects/${project.id}/features`) }}
                secondaryAction={{ label: "Documentatie openen", onClick: () => navigate(`/projects/${project.id}/documentation`) }}
              />
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default RelationshipGraph;
