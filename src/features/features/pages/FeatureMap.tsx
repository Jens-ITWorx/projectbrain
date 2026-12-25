"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
import React from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui";
import { Button } from "@/components/ui";
import {
  ChevronDown,
  ChevronRight,
  Box,
  FileText,
  Bug,
  CheckSquare,
  Layers,
  Link2,
  PlayCircle,
  Search,
  RefreshCw,
} from "lucide-react";
import { useProject } from "@/shared/contexts/ProjectContext";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { useProjectFeatureGroupsData, useProjectInitiativesData } from "@/shared/hooks/useProjectData";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfidenceBadge } from "@/components/ui/ConfidenceBadge";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import RuntimeFeatureOverlay from "@/features/operations/pages/RuntimeFeatureOverlay";

type SectionFilter = "all" | "Todo" | "In Progress" | "Done";
type InitiativeFilter = "all" | "initiative-linked" | string;

const FeatureMap = () => {
  const navigate = useNavigate();
  const { projectId } = useParams();
  const [searchParams] = useSearchParams();
  const { projects, architectureModels } = useProject();
  const project = projects.find((p) => p.id === projectId);
  const initiativesResource = useProjectInitiativesData(projectId, project?.initiatives ?? []);
  const initiatives = initiativesResource.data ?? project?.initiatives ?? [];
  const featureGroupsResource = useProjectFeatureGroupsData(projectId);
  const featureGroups = featureGroupsResource.data ?? project?.featureGroups ?? [];
  const [expandedGroups, setExpandedGroups] = React.useState<string[]>([]);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<SectionFilter>("all");
  const [architectureFirstFilter, setArchitectureFirstFilter] = React.useState<"all" | "from-architecture">("all");
  const [initiativeFilter, setInitiativeFilter] = React.useState<InitiativeFilter>(searchParams.get("initiativeId") ?? "all");

  if (!project) return <ProjectRouteFallback projectId={projectId} />;

  const architectureModel = architectureModels.find((arch) => arch.projectId === project.id);

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((prev) =>
      prev.includes(groupId) ? prev.filter((id) => id !== groupId) : [...prev, groupId],
    );
  };

  const featuresForGroup = (groupId: string) => {
    const group = featureGroups.find((item) => item.id === groupId);
    if (!group) return [];
    return group.features
      .filter((feature) =>
        architectureFirstFilter === "all" ? true : (feature.trust.source ?? "").toLowerCase().includes("architecture")
          || feature.trust.source.toLowerCase().includes("import")
      )
      .filter((feature) => (statusFilter === "all" ? true : feature.status === statusFilter))
      .filter((feature) => {
        if (initiativeFilter === "all") return true;
        if (initiativeFilter === "initiative-linked") return Boolean(feature.initiativeId);
        return feature.initiativeId === initiativeFilter;
      })
      .filter((feature) => feature.name.toLowerCase().includes(search.toLowerCase()));
  };

  const totalFeatureCount = featureGroups.reduce((acc, group) => acc + group.features.length, 0);
  const initiativeLinkedCount = featureGroups.reduce((acc, group) => acc + group.features.filter((feature) => Boolean(feature.initiativeId)).length, 0);
  const selectedInitiative = initiatives.find((initiative) => initiative.id === initiativeFilter);
  const linkedEvidenceCount = featureGroups.reduce((acc, group) => {
    const current = group.features.reduce((facc, feature) => facc + feature.codeEvidence.length, 0);
    return acc + current;
  }, 0);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Functiekaart"
        subtitle="Functietopologie met werkruimte eerst en acties die klaar zijn voor context."
      />

      <Card>
        <CardHeader>
          <CardTitle>Besturing van de Functiekaart</CardTitle>
          <CardDescription>Filters houden rekening met functiegroepen en betrouwbaarheid.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-4">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Functienaam zoeken..."
              className="pl-9"
            />
          </div>
          <select
            aria-label="Functies filteren op status"
            className="rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as SectionFilter)}
          >
            <option value="all">Alle statussen</option>
            <option value="Todo">Te doen</option>
            <option value="In Progress">Bezig</option>
            <option value="Done">Klaar</option>
          </select>
          <select
            aria-label="Functies filteren op architectuurbron"
            className="rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={architectureFirstFilter}
            onChange={(e) => setArchitectureFirstFilter(e.target.value as "all" | "from-architecture")}
          >
            <option value="all">Alle functies</option>
            <option value="from-architecture">Ontdekt uit architectuur</option>
          </select>
          <select
            aria-label="Functies filteren op opdracht"
            className="rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={initiativeFilter}
            onChange={(e) => setInitiativeFilter(e.target.value as InitiativeFilter)}
          >
            <option value="all">Alle opdrachten</option>
            <option value="initiative-linked">Alleen aan opdracht gekoppeld</option>
            {initiatives.map((initiative) => (
              <option key={initiative.id} value={initiative.id}>{initiative.title}</option>
            ))}
          </select>
        </CardContent>
</Card>

      {selectedInitiative ? (
        <Card className="border-info/30 bg-info/10">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
            <div>
              <p className="font-medium">Gefilterd op opdracht: {selectedInitiative.title}</p>
              <p className="text-muted-foreground">Gematerialiseerde beoordelingskandidaten uit deze roadmapbaan verschijnen hier na acceptatie in Beoordelingen.</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/initiatives/${selectedInitiative.id}`)}>Opdrachtdetail openen</Button>
          </CardContent>
        </Card>
      ) : null}

      <Card className="border-dashed">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <div>
            <p className="font-medium">Gegevensbron van functies</p>
            <p className="text-muted-foreground">
              {projectBrainClientMode === "real"
                ? "De livemodus laadt de Functiekaart en het bewijs uit de backend."
                : "De lokale modus gebruikt de lokale ProjectContext-testgegevens."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={projectBrainClientMode === "real" ? "default" : "secondary"}>
              {projectBrainClientMode === "real" ? "Live gegevens" : "Lokale gegevens"}
            </Badge>
            <Button variant="outline" size="sm" onClick={featureGroupsResource.reload}>
              <RefreshCw size={14} className="mr-2" /> Functies opnieuw laden
            </Button>
          </div>
          {featureGroupsResource.error && (
            <p className="basis-full text-xs text-destructive">
              Functiegegevens lezen mislukt: {featureGroupsResource.error.message}
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <Card className="p-4">
          <p className="text-sm text-muted-foreground">Totaal groepen</p>
          <p className="text-xl font-bold mt-1">{featureGroups.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-muted-foreground">Totaal functies</p>
          <p className="text-xl font-bold mt-1">{totalFeatureCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-muted-foreground">Bewijsitems</p>
          <p className="text-xl font-bold mt-1">{linkedEvidenceCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-muted-foreground">Aan opdracht gekoppeld</p>
          <p className="text-xl font-bold mt-1">{initiativeLinkedCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-muted-foreground">Architectuuruitvoering</p>
          <p className="text-xl font-bold mt-1">
            {architectureModel ? "Actief" : "Ontbreekt"}
          </p>
        </Card>
      </div>

      <RuntimeFeatureOverlay projectId={project.id} compact />

      <div className="space-y-6">
        {featureGroups.map((group) => {
          const isExpanded = expandedGroups.includes(group.id);
          const visibleFeatures = featuresForGroup(group.id);
          return (
            <Card key={group.id} className="overflow-hidden">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    className="flex items-center gap-3 text-left"
                    onClick={() => toggleGroup(group.id)}
                  >
                    {isExpanded ? <ChevronDown size={20} /> : <ChevronRight size={20} />}
                    <Box size={20} className="text-primary" />
                    <div>
                      <CardTitle className="text-lg">{group.name}</CardTitle>
                      <p className="text-sm text-muted-foreground">
                        {group.features.length} functies
                      </p>
                    </div>
                  </button>
                </div>
              </CardHeader>
              {(isExpanded || search || statusFilter !== "all" || architectureFirstFilter !== "all" || initiativeFilter !== "all") && (
                <CardContent className="pt-0">
                  <div className="grid grid-cols-1 gap-4">
                    {visibleFeatures.length === 0 && (
                      <p className="text-sm text-muted-foreground">Geen overeenkomende functies.</p>
                    )}
                    {visibleFeatures.map((feature) => (
                      <Card key={feature.id} className="hover:shadow-md transition-shadow h-full">
                        <CardHeader className="pb-2">
                          <div className="flex items-start justify-between">
                            <div className="flex items-center gap-2">
                              <FileText size={18} className="text-muted-foreground" />
                              <div>
                                <CardTitle className="text-base font-medium">{feature.name}</CardTitle>
                                <CardDescription className="mt-1">
                                  {feature.description}
                                </CardDescription>
                              </div>
                            </div>
                            <ConfidenceBadge confidence={feature.confidence} />
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          <div className="flex items-center justify-between text-sm">
                            <StatusBadge status={feature.status} />
                            <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-2">
                              <span>Betrouwbaarheid: {valueLabel(feature.trust.approvalState)}</span>
                              <span>•</span>
                              <span>Zekerheid: {feature.trust.confidence}%</span>
                              {feature.initiativeId ? <Badge variant="secondary">Opdracht</Badge> : null}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 text-xs text-muted-foreground">
                            <Bug size={12} /> {feature.bugs.length} bugs
                            <CheckSquare size={12} className="ml-2" /> {feature.tasks.length} taken
                            <Layers size={12} className="ml-2" /> bewijs {feature.codeEvidence.length}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Button
                              size="sm"
                              className="gap-1"
                              onClick={() => navigate(`/projects/${project.id}/features/${feature.id}`)}
                            >
                              <Link2 size={12} /> Detail openen
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="gap-1"
                              onClick={() =>
                                navigate(
                                  `/projects/${project.id}/context-packs?source=feature&featureId=${feature.id}`,
                                )
                              }
                            >
                              <PlayCircle size={12} /> Contextpakket instellen
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </CardContent>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
};

export default FeatureMap;
