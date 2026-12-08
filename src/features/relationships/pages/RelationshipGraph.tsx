"use client";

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
        rationale: `Context pack already lists ${feature.name} as a scoped signal, so this relationship can be reviewed and made explicit.`,
        confidence: 4,
        actionLabel: "Open context packs",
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
        rationale: `Documentation already links to ${feature.name}. Reviewing this edge improves traceability between design docs and implementation scope.`,
        confidence: 4,
        actionLabel: "Open documentation",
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
      rationale: `${feature.name} is initiative-linked and should be visible as part of the roadmap dependency chain.`,
      confidence: 5,
      actionLabel: "Open feature map",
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
        title="Relationship Graph"
        subtitle="Simple graph view with relation and confidence filters."
      />

      <div className="grid gap-3 md:grid-cols-3">
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search from/to/rationale"
        />
        <Select value={relationType} onValueChange={(value) => setRelationType(value as RelationTypeFilter)}>
          <SelectTrigger>
            <SelectValue placeholder="Relation type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="depends_on">Depends on</SelectItem>
            <SelectItem value="conflicts_with">Conflicts with</SelectItem>
            <SelectItem value="duplicates">Duplicates</SelectItem>
            <SelectItem value="supersedes">Supersedes</SelectItem>
            <SelectItem value="belongs_to">Belongs to</SelectItem>
            <SelectItem value="implements">Implements</SelectItem>
            <SelectItem value="references">References</SelectItem>
          </SelectContent>
        </Select>
        <Select
          value={String(minConfidence)}
          onValueChange={(value) => setMinConfidence(Number(value))}
        >
          <SelectTrigger>
            <SelectValue placeholder="Minimum confidence" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="1">Confidence 1+</SelectItem>
            <SelectItem value="2">Confidence 2+</SelectItem>
            <SelectItem value="3">Confidence 3+</SelectItem>
            <SelectItem value="4">Confidence 4+</SelectItem>
            <SelectItem value="5">Confidence 5</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Edges</CardTitle>
          <CardDescription>{filtered.length} relationship(s) in current filter.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {filtered.map((relationship) => (
              <Card key={relationship.id} className="p-3">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {relationship.from} <span className="text-muted-foreground">-&gt;</span> {relationship.to}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {relationship.type} - strength {relationship.strength}
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground">{relationship.rationale}</p>
                </div>
                <div className="mt-3 flex gap-2 text-xs">
                  <span className="px-2 py-1 rounded-md bg-muted">{relationship.source}</span>
                  <span className="px-2 py-1 rounded-md bg-muted">confidence {relationship.confidence}</span>
                  <span className="px-2 py-1 rounded-md bg-muted">type {relationship.type}</span>
                  <Link
                    to={`/projects/${project.id}/snapshots`}
                    className="underline underline-offset-4 text-primary"
                  >
                    View snapshots
                  </Link>
                </div>
              </Card>
            ))}
            {filtered.length === 0 && suggestions.length > 0 && (
              <div className="space-y-3">
                <EmptyState
                  icon={Wand2}
                  title="No reviewed relationships match this filter"
                  description="ProjectBrain found candidate links from existing docs, context packs and initiative-linked features. Review these sources to turn useful suggestions into explicit relationship evidence."
                  action={{ label: "Open Feature Map", onClick: () => navigate(`/projects/${project.id}/features`) }}
                  secondaryAction={{ label: "Open Documentation", onClick: () => navigate(`/projects/${project.id}/documentation`) }}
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
                        <Badge variant="outline">suggested</Badge>
                        <Badge variant="secondary">confidence {suggestion.confidence}</Badge>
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
                title="No relationships yet"
                description="Relationships appear when features, docs, brainstorms, evidence and context packs are linked. Start by creating features or documentation, then review suggested links here."
                action={{ label: "Open Feature Map", onClick: () => navigate(`/projects/${project.id}/features`) }}
                secondaryAction={{ label: "Open Documentation", onClick: () => navigate(`/projects/${project.id}/documentation`) }}
              />
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default RelationshipGraph;
