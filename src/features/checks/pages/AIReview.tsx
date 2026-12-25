"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
import React from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  CheckCircle2,
  Workflow,
  ShieldAlert,
  Link2,
  Layers,
  GitBranch,
  Brain,
  ChevronRight,
  Archive,
  Eye,
  Search,
  ArrowRight,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { Button, PageHeader } from "@/components/ui";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { useProject } from "@/shared/contexts/ProjectContext";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { AISuggestion, CheckItem, ConfidenceLevel } from "@/shared/lib/model";
import {
  addItemToContextPack,
  convertSuggestionToBugMock,
  convertSuggestionToMemoryRuleMock,
  convertSuggestionToTaskMock,
  markSuggestionReviewed,
} from "@/shared/lib/projectbrainActions";
import { showError, showSuccess } from "@/utils/toast";

type ReviewAction =
  | "accept"
  | "reject"
  | "merge"
  | "convert-bug"
  | "convert-task"
  | "convert-rule"
  | "convert-decision";

type ReviewStatus = "open" | "accepted" | "rejected" | "merged" | "converted";

type ReviewSuggestion = {
  sourceId: string;
  title: string;
  description: string;
  category:
    | "confirmed features"
    | "new feature candidates"
    | "possible regressions"
    | "uncertain findings"
    | "missing evidence"
    | "missing verification"
    | "architecture conflicts";
  trust: {
    source: string;
    confidence: number;
    evidence: number;
    lastChecked: string;
    approvalState: "pending" | "approved" | "rejected" | "blocked";
  };
  route: string;
  linkedFeatureIds: string[];
  linkedEntities: Array<{ id: string; label: string; route: string }>;
};

const actionLabel = {
  accept: "Accept",
  reject: "Reject",
  merge: "Merge",
  "convert-bug": "Omzetten naar bug",
  "convert-task": "Omzetten naar taak",
  "convert-rule": "Omzetten naar geheugenregel",
  "convert-decision": "Omzetten naar beslissing",
};

const categories = [
  "confirmed features",
  "new feature candidates",
  "possible regressions",
  "uncertain findings",
  "missing evidence",
  "missing verification",
  "architecture conflicts",
];

type ReviewFilter = "all" | "pending" | "accepted" | "rejected" | "converted" | "merged";

const TrustBlock = ({
  source,
  confidence,
  evidence,
  lastChecked,
  approvalState,
}: {
  source: string;
  confidence: number;
  evidence: number;
  lastChecked: string;
  approvalState: "pending" | "approved" | "rejected" | "blocked";
}) => (
  <div className="pb-tile p-3 text-xs">
    <p className="text-muted-foreground">
      Bron: <span className="text-foreground">{source}</span>
    </p>
    <p className="text-muted-foreground">
      Zekerheid: <span className="text-foreground">{confidence}%</span>
    </p>
    <p className="text-muted-foreground">
      Bewijs: <span className="text-foreground">{evidence}</span>
    </p>
    <p className="text-muted-foreground">
      Laatst gecontroleerd: <span className="text-foreground">{new Date(lastChecked).toLocaleString()}</span>
    </p>
    <p className="text-muted-foreground">
      Goedkeuring: <span className="text-foreground">{approvalState}</span>
    </p>
  </div>
);

const ConfidenceBadge = ({ value }: { value: ConfidenceLevel | number }) => (
  <Badge variant={value >= 80 ? "default" : value >= 50 ? "secondary" : "destructive"} className="text-xs">
    {value}% zekerheid
  </Badge>
);

const AIReview = () => {
  const navigate = useNavigate();
  const { projectId } = useParams();
  const {
    projects,
    checks,
    contextPacks,
    knowledge,
    evidence,
    importRuns,
    relationships,
    architectureModels,
  } = useProject();

  const project = projects.find((item) => item.id === projectId);
  const allFeatures = project?.featureGroups.flatMap((group) => group.features) ?? [];
  const featureById = new Map(allFeatures.map((feature) => [feature.id, feature]));

  const [inclusions, setInclusions] = React.useState<Record<string, boolean>>({});
  const [reviewActions, setReviewActions] = React.useState<Record<string, ReviewStatus>>({});
  const [reviewFilter, setReviewFilter] = React.useState<ReviewFilter>("all");
  const [query, setQuery] = React.useState("");

  const activePack = project
    ? contextPacks.find((pack) => pack.id === project.activeContextPackId) ??
      contextPacks.find((pack) => pack.projectId === project.id)
    : undefined;

  const projectChecks = React.useMemo(() => (project ? checks.filter((check) => check.projectId === project.id) : []), [checks, project]);
  const projectEvidence = React.useMemo(
    () => (project ? evidence.filter((item) => item.route?.includes(`/projects/${project.id}/`)) : []),
    [evidence, project],
  );
  const projectKnowledge = React.useMemo(
    () => (project ? knowledge.filter((item) => item.projectId === project.id) : []),
    [knowledge, project],
  );
  const featureImport = React.useMemo(
    () => (project ? importRuns.find((run) => run.projectId === project.id && run.architectureFirstPipeline) : undefined),
    [importRuns, project],
  );
  const architecture = React.useMemo(
    () => (project ? architectureModels.find((model) => model.projectId === project.id) : undefined),
    [architectureModels, project],
  );

  const pipeline = React.useMemo(
    () => [
      {
        step: "Ingest",
        state: Boolean(featureImport),
        detail: featureImport?.ingressSummary ?? "Geen importuitvoering gevonden",
        source: featureImport?.trust.source ?? "preview",
      },
      {
        step: "Architectuurverkenning",
        state: Boolean(architecture),
        detail: architecture?.summary ?? "Geen architectuurmodel beschikbaar",
        source: architecture?.trust.source ?? "preview",
      },
      {
        step: "Module-afleiding",
        state: Boolean(featureImport?.findings.modulesInferred.length),
        detail:
          featureImport?.findings.modulesInferred.join(", ") || "Geen modules afgeleid",
        source: featureImport?.trust.source ?? "preview",
      },
      {
        step: "Functiedetectie",
        state: featureImport && featureImport.findings.featuresDetected.length > 0,
        detail: featureImport ? `Gedetecteerd: ${featureImport.findings.featuresDetected.length} features` : "Geen resultaat van functiedetectie",
        source: featureImport?.trust.source ?? "preview",
      },
      {
        step: "Risico's en suggesties",
        state: Boolean(featureImport?.findings.risks.length),
        detail: featureImport
          ? `${featureImport.findings.risks.length} risico's • ${featureImport.findings.suggestions.length} suggestions`
          : "Geen risico's of suggesties",
        source: featureImport?.trust.source ?? "preview",
      },
    ],
    [architecture, featureImport],
  );

  const reviewPool = React.useMemo<ReviewSuggestion[]>(() => {
    if (!project) return [];

    const mapCategory = (sourceCategory: CheckItem["category"] | string): ReviewSuggestion["category"] => {
      if (sourceCategory === "confirmed feature") return "confirmed features";
      if (sourceCategory === "new feature candidate") return "new feature candidates";
      if (sourceCategory === "possible regression") return "possible regressions";
      if (sourceCategory === "uncertain finding") return "uncertain findings";
      if (sourceCategory === "missing evidence") return "missing evidence";
      if (sourceCategory === "missing verification") return "missing verification";
      return "architecture conflicts";
    };

    const checkItems = projectChecks.map((check) => ({
      sourceId: check.id,
      title: check.title,
      description: check.detail,
      category: mapCategory(check.category),
      trust: {
        source: check.trust.source,
        confidence: check.trust.confidence,
        evidence: check.trust.evidence.length,
        lastChecked: check.trust.lastChecked,
        approvalState: check.trust.approvalState,
      },
      route: `/projects/${project.id}/checks`,
      linkedFeatureIds: check.linkedFeatureIds ?? [],
      linkedEntities:
        check.linkedEntities?.map((entry) => ({ id: entry.id, label: entry.label, route: entry.link })) ?? [],
    }));

    const suggestionItems = project.featureGroups.flatMap((group) =>
      group.features.flatMap((feature) =>
        feature.aiSuggestions.map((suggestion: AISuggestion) => {
          const category: ReviewSuggestion["category"] =
            suggestion.type === "New Feature"
              ? "new feature candidates"
              : suggestion.type === "Regression"
                ? "possible regressions"
                : suggestion.type === "Uncertain"
                  ? "uncertain findings"
                  : "missing verification";

          return {
            sourceId: `feature-${feature.id}-${suggestion.id}`,
            title: `${feature.name}: ${suggestion.title}`,
            description: suggestion.description,
            category,
            trust: {
              source: suggestion.trust?.source ?? "Stroom van AI-suggesties",
              confidence: suggestion.trust?.confidence ?? suggestion.confidence,
              evidence: suggestion.trust?.evidence.length ?? 0,
              lastChecked: suggestion.trust?.lastChecked ?? new Date().toISOString(),
              approvalState: suggestion.trust?.approvalState ?? "pending",
            },
            route: `/projects/${project.id}/features/${feature.id}`,
            linkedFeatureIds: [feature.id],
            linkedEntities: [{ id: feature.id, label: feature.name, route: `/projects/${project.id}/features/${feature.id}` }],
          };
        }),
      ),
    );

    return [...checkItems, ...suggestionItems];
  }, [project, projectChecks]);

  const groupedReview = React.useMemo(() => {
    const grouped = new Map<string, ReviewSuggestion[]>(categories.map((item) => [item, []]));
    reviewPool.forEach((item) => {
      grouped.get(item.category)?.push(item);
    });
    return grouped;
  }, [reviewPool]);

  const filteredReview = React.useMemo(
    () =>
      reviewPool.filter((item) => {
        const status = reviewActions[item.sourceId];
        if (reviewFilter === "all") return true;
        if (reviewFilter === "pending") return !status;
        if (reviewFilter === "converted") return status === "converted";
        return status === reviewFilter;
      }).filter(
        (item) =>
          item.title.toLowerCase().includes(query.toLowerCase()) ||
          item.description.toLowerCase().includes(query.toLowerCase()),
      ),
    [query, reviewFilter, reviewActions, reviewPool],
  );

  const relationshipCount = project
    ? relationships.filter((relationship) => relationship.from === project.id || relationship.to === project.id).length +
      relationships.filter(
        (relationship) => allFeatures.some((feature) => relationship.from === feature.id || relationship.to === feature.id),
      ).length
    : 0;

  const packEvidenceIds = new Set(activePack?.evidence.map((entry) => entry.refId) ?? []);
  const isInPack = (id: string) => packEvidenceIds.has(id) || inclusions[id] || false;

  const getFeatureLinks = (featureId: string) =>
    projectEvidence.filter((entry) => entry.linkedEntity.type === "feature" && entry.linkedEntity.id === featureId);

  const handleReviewAction = (id: string, action: ReviewAction) => {
    if (!project) return;
    const actionRequest = {
      projectId: project.id,
      sourceId: id,
      idempotencyKey: `review-${project.id}-${id}`,
    };

    let result;
    if (action === "accept") {
      result = markSuggestionReviewed({ ...actionRequest, reviewStatus: "accept" });
    } else if (action === "reject") {
      result = markSuggestionReviewed({ ...actionRequest, reviewStatus: "reject" });
    } else if (action === "merge") {
      result = markSuggestionReviewed({ ...actionRequest, reviewStatus: "merge" });
    } else if (action === "convert-bug") {
      result = convertSuggestionToBugMock(actionRequest);
    } else if (action === "convert-task") {
      result = convertSuggestionToTaskMock(actionRequest);
    } else {
      result = convertSuggestionToMemoryRuleMock(actionRequest);
    }

    if (result?.success) {
      setReviewActions((state) => ({
        ...state,
        [id]:
          action === "accept"
            ? "accepted"
            : action === "reject"
              ? "rejected"
              : action === "merge"
                ? "merged"
                : "converted",
      }));
      showSuccess(result.message || "Beoordelingsstatus bijgewerkt.");
    } else {
      showError(result?.message || "Beoordelingsactie mislukt.");
    }
  };

  const addSourceToContextPack = (id: string, title: string) => {
    if (!project || !activePack) return;
    const featureMatch = /^feature-(.+?)-/.exec(id);
    const itemId = featureMatch?.[1] ? `feature-${featureMatch[1]}` : id;
    const result = addItemToContextPack({
      projectId: project.id,
      contextPackId: activePack.id,
      itemType: "feature",
      itemId,
    });

    if (result.success) {
      setInclusions((state) => ({ ...state, [id]: !state[id] }));
      showSuccess(`${title} via actie toegevoegd aan het actieve contextpakket.`);
    } else {
      showError(result.message || "Bron kon niet aan het contextpakket worden toegevoegd.");
    }
  };

  const addKnowledgeToContextPack = (id: string, title: string) => {
    if (!project || !activePack) return;
    const result = addItemToContextPack({
      projectId: project.id,
      contextPackId: activePack.id,
      itemType: "memoryRule",
      itemId: id,
    });

    if (result.success) {
      showSuccess(`${title} opgenomen in het actieve contextpakket.`);
    } else {
      showError(result.message || "Kennis kon niet in het contextpakket worden opgenomen.");
    }
  };

  if (!project) return <ProjectRouteFallback projectId={projectId} />;

  return (
    <div className="space-y-8">
      <PageHeader title="Controles en inzichtenbeoordeling" subtitle="Architectuur eerst: inlezen, architectuurverkenning, module-afleiding, functiedetectie en dan risico's." />

      <Card>
        <CardHeader>
          <CardTitle className="text-xl flex items-center gap-2">
            <Layers size={16} /> Context van de AI-pijplijn
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-5">
          {pipeline.map((step) => (
            <div
              key={step.step}
              className={`rounded-md border p-3 ${step.state ? "bg-info/10 border-info/30" : "bg-muted/40"}`}
            >
              <p className="text-sm font-semibold">{step.step}</p>
              <p className="text-xs text-muted-foreground mt-1">{step.detail}</p>
              <p className="text-[11px] mt-2 text-muted-foreground">Bron: {step.source}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-3 md:grid-cols-3 text-sm">
        <Card className="p-3">
          <p className="text-muted-foreground">Importbewijs</p>
          <p className="text-sm font-semibold">{featureImport ? "completed" : "missing"}</p>
        </Card>
        <Card className="p-3">
          <p className="text-muted-foreground">Actief contextpakket</p>
          <p className="text-sm font-semibold">{activePack?.title ?? "niets gekozen"}</p>
        </Card>
        <Card className="p-3">
          <p className="text-muted-foreground">Verwijzingen naar relaties</p>
          <p className="text-sm font-semibold">{relationshipCount}</p>
        </Card>
      </div>

      <Tabs defaultValue="review-board" className="w-full">
        <TabsList className="grid w-full md:grid-cols-4">
          <TabsTrigger value="review-board">Beoordelingsbord</TabsTrigger>
          <TabsTrigger value="checks">Controles</TabsTrigger>
          <TabsTrigger value="evidence">Bewijs</TabsTrigger>
          <TabsTrigger value="knowledge">Kennis</TabsTrigger>
        </TabsList>

        <TabsContent value="review-board" className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl flex items-center gap-2">
                <Workflow size={16} /> Beoordelingsbord
              </CardTitle>
              <CardDescription>
                Elke bevinding ondersteunt nu beoordelingsacties en feedback over opname in contextpakketten.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between pb-4">
                <div className="relative flex-1">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Suggesties zoeken..." className="pl-9" />
                </div>
                <Select value={reviewFilter} onValueChange={(value: ReviewFilter) => setReviewFilter(value)}>
                  <SelectTrigger className="w-52">
                    <SelectValue placeholder="Status filteren" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Alles</SelectItem>
                    <SelectItem value="pending">In afwachting</SelectItem>
                    <SelectItem value="accepted">Geaccepteerd</SelectItem>
                    <SelectItem value="rejected">Afgewezen</SelectItem>
                    <SelectItem value="merged">Samengevoegd</SelectItem>
                    <SelectItem value="converted">Omgezet</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-6">
                {categories.map((category) => {
                  const items = groupedReview.get(category) ?? [];
                  const visible = filteredReview.filter((item) => item.category === category);
                  if (visible.length === 0) return null;
                  return (
                    <div key={category} className="space-y-3">
                      <h3 className="text-xs text-muted-foreground">{category}</h3>
                      <div className="grid gap-3">
                        {visible.map((item) => {
                          const status = reviewActions[item.sourceId] ?? "open";
                          return (
                            <Card key={item.sourceId} className="p-4">
                              <div className="flex flex-wrap justify-between gap-3">
                                <div className="space-y-1">
                                  <p className="font-semibold text-sm">{item.title}</p>
                                  <p className="text-xs text-muted-foreground">{item.description}</p>
                                  <div className="flex flex-wrap items-center gap-2 pt-1">
                                    <ConfidenceBadge value={item.trust.confidence} />
                                    <Badge>{status}</Badge>
                                  </div>
                                  <div className="mt-2 flex flex-wrap gap-2">
                                    {item.linkedEntities.map((entry) => (
                                      <Link
                                        key={entry.id}
                                        to={entry.route}
                                        className="inline-flex text-xs underline underline-offset-4"
                                      >
                                        {entry.label}
                                        <ChevronRight size={10} className="ml-1" />
                                      </Link>
                                    ))}
                                  </div>
                                </div>
                                <div className="flex flex-col gap-2 items-end">
                                  <Button size="sm" variant="outline" onClick={() => navigate(item.route)}>
                                    Bron openen
                                  </Button>
                                  <Button size="sm" variant="secondary" onClick={() => addSourceToContextPack(item.sourceId, item.title)}>
                                    {isInPack(item.sourceId) ? "Al in actief pakket" : "Opnemen in contextpakket"}
                                  </Button>
                                </div>
                              </div>
                              <TrustBlock {...item.trust} evidence={item.trust.evidence} />
                              <div className="mt-3 flex flex-wrap gap-2">
                                {(
                                  ["accept", "reject", "merge", "convert-bug", "convert-task", "convert-rule", "convert-decision"] as ReviewAction[]
                                ).map((action) => (
                                  <Button
                                    key={action}
                                    size="sm"
                                    variant={action === "reject" ? "destructive" : "outline"}
                                    onClick={() => handleReviewAction(item.sourceId, action)}
                                  >
                                    {actionLabel[action]}
                                  </Button>
                                ))}
                              </div>
                              <p className="text-xs text-muted-foreground mt-2">
                                Gekoppeld bewijs: {getFeatureLinks(item.linkedFeatureIds[0] ?? "").length}
                              </p>
                            </Card>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                {filteredReview.length === 0 && <p className="text-sm text-muted-foreground">Geen beoordelingsitems gevonden voor dit filter.</p>}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="checks" className="space-y-4">
          {projectChecks.length === 0 && <p className="text-sm text-muted-foreground">Geen controles voor dit project.</p>}
          {projectChecks.map((check) => (
            <Card key={check.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <CardTitle className="text-lg">{check.title}</CardTitle>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{check.status}</Badge>
                    <Badge variant="secondary">{check.pipelineStage.replace("_", " ")}</Badge>
                    <Badge>{check.category}</Badge>
                  </div>
                </div>
                <CardDescription>Ernst: {valueLabel(check.severity)}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">{check.detail}</p>
                <TrustBlock
                  source={check.trust.source}
                  confidence={check.trust.confidence}
                  evidence={check.trust.evidence.length}
                  lastChecked={check.trust.lastChecked}
                  approvalState={check.trust.approvalState}
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate(`/projects/${project.id}/insights`)}
                  >
                    <GitBranch size={14} className="mr-2" />
                    Architectuurcontext
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate(`/projects/${project.id}/relationships`)}
                  >
                    <Link2 size={14} className="mr-2" />
                    Relaties
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleReviewAction(check.id, "accept")}
                  >
                    <CheckCircle2 size={14} className="mr-2" /> Als beoordeeld markeren
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="evidence" className="space-y-4">
          {projectEvidence.length === 0 && <p className="text-sm text-muted-foreground">Geen bewijsstukken gevonden.</p>}
          {projectEvidence.map((entry) => (
            <Card key={entry.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base">{entry.linkedEntity.label}</CardTitle>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{entry.type}</Badge>
                    <Badge>{entry.linkedEntity.type}</Badge>
                  </div>
                </div>
                <CardDescription>Gekoppeld aan: {entry.linkedEntity.id}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">{entry.reason}</p>
                <TrustBlock
                  source={entry.source}
                  confidence={entry.confidence}
                  evidence={entry.trustEvidence?.length ?? 0}
                  lastChecked={entry.lastSeen}
                  approvalState={entry.approvalState}
                />
                <div className="flex flex-wrap gap-2">
                  {entry.route && (
                    <Link className="text-xs underline" to={entry.route}>
                      <Archive size={14} className="inline-block mr-1" />
                      Doel openen
                    </Link>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => addSourceToContextPack(entry.id, entry.linkedEntity.label)}
                  >
                    {isInPack(entry.id) ? "Al in actief pakket" : "Opnemen in contextpakket"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="knowledge" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Kennisbank</CardTitle>
              <CardDescription>Centrale productkennis gekoppeld aan functies en contextpakketten.</CardDescription>
            </CardHeader>
            <CardContent className="grid md:grid-cols-2 gap-3">
              {projectKnowledge.length === 0 && <p className="text-sm text-muted-foreground">Nog geen kennisitems.</p>}
              {projectKnowledge.map((item) => (
                <Card key={item.id} className="p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold">{item.title}</p>
                    <Badge variant="secondary">{item.category}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{item.summary}</p>
                  <TrustBlock
                    source={item.trust?.source ?? "preview"}
                    confidence={item.trust?.confidence ?? 70}
                    evidence={item.trust?.evidence.length ?? 0}
                    lastChecked={item.trust?.lastChecked ?? new Date().toISOString()}
                    approvalState={item.trust?.approvalState ?? "pending"}
                  />
                  <div className="mt-2 flex gap-2 flex-wrap">
                    {(item.relatedFeatureIds ?? []).map((id) => (
                      <Link
                        key={id}
                        to={`/projects/${project.id}/features/${id}`}
                        className="text-xs underline underline-offset-4"
                      >
                        {featureById.get(id)?.name ?? id}
                      </Link>
                    ))}
                    {(item.relatedContextPackIds ?? []).map((id) => (
                      <Link
                        key={id}
                        to={`/projects/${project.id}/context-packs`}
                        className="text-xs underline underline-offset-4"
                      >
                        pakket:{id}
                      </Link>
                    ))}
                  </div>
                  <div className="mt-2">
                    <Button
                      size="sm"
                      variant={item.includeInContextPacks?.length ? "secondary" : "outline"}
                      onClick={() => addKnowledgeToContextPack(item.id, item.title)}
                    >
                      <Brain size={14} className="mr-2" />
                      {item.includeInContextPacks?.length ? "Al in actief contextpakket" : "Opnemen in contextpakket"}
                    </Button>
                  </div>
                </Card>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Aan kennis gekoppelde items</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              {projectKnowledge.length === 0 ? (
                <p className="text-sm text-muted-foreground">Geen gekoppelde items.</p>
              ) : (
                projectKnowledge.flatMap((item) => [
                  ...item.relatedFeatureIds?.map((featureId) => (
                    <Card key={`${item.id}-${featureId}`} className="p-2">
                      <p className="text-xs text-muted-foreground">
                        Kennis "{item.title}" gekoppeld aan functie:{" "}
                        <Link className="underline underline-offset-4" to={`/projects/${project.id}/features/${featureId}`}>
                          {featureById.get(featureId)?.name ?? featureId}
                        </Link>
                      </p>
                    </Card>
                  )) ?? [],
                ])
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <ShieldAlert size={16} /> Van inzicht naar actie
          </CardTitle>
          <CardDescription>
            Van controles en bewijs naar relaties, momentopnamen en contextpakketten.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2">
          <p className="text-sm text-muted-foreground">
            {activePack ? `Actief contextpakket: ${activePack.title}` : "Geen actief contextpakket gekozen."}
          </p>
          <p className="text-sm text-muted-foreground">
            Beoordeelde controles: {Object.values(reviewActions).length} • Functiekoppelingen: {allFeatures.length}
          </p>
          <Button className="w-fit" onClick={() => navigate(`/projects/${project.id}/relationships`)} variant="outline">
            <ArrowRight size={14} className="mr-2" />
            Relaties openen
          </Button>
          <Button className="w-fit" variant="outline" onClick={() => navigate(`/projects/${project.id}/insights`)}>
            <Eye size={14} className="mr-2" />
            Inzichten openen
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default AIReview;
