"use client";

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
import { Button } from "@/components/ui";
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
  "convert-bug": "Convert to bug",
  "convert-task": "Convert to task",
  "convert-rule": "Convert to memory rule",
  "convert-decision": "Convert to decision",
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
  <div className="rounded-md border p-3 bg-muted/20 text-xs">
    <p className="text-muted-foreground">
      Source: <span className="text-foreground">{source}</span>
    </p>
    <p className="text-muted-foreground">
      Confidence: <span className="text-foreground">{confidence}%</span>
    </p>
    <p className="text-muted-foreground">
      Evidence: <span className="text-foreground">{evidence}</span>
    </p>
    <p className="text-muted-foreground">
      Last checked: <span className="text-foreground">{new Date(lastChecked).toLocaleString()}</span>
    </p>
    <p className="text-muted-foreground">
      Approval: <span className="text-foreground">{approvalState}</span>
    </p>
  </div>
);

const ConfidenceBadge = ({ value }: { value: ConfidenceLevel | number }) => (
  <Badge variant={value >= 80 ? "default" : value >= 50 ? "secondary" : "destructive"} className="text-xs">
    {value}% confidence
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
        detail: featureImport?.ingressSummary ?? "No import run found",
        source: featureImport?.trust.source ?? "preview",
      },
      {
        step: "Architecture discovery",
        state: Boolean(architecture),
        detail: architecture?.summary ?? "No architecture model available",
        source: architecture?.trust.source ?? "preview",
      },
      {
        step: "Module inference",
        state: Boolean(featureImport?.findings.modulesInferred.length),
        detail:
          featureImport?.findings.modulesInferred.join(", ") || "No modules inferred",
        source: featureImport?.trust.source ?? "preview",
      },
      {
        step: "Feature detection",
        state: featureImport && featureImport.findings.featuresDetected.length > 0,
        detail: featureImport ? `Detected ${featureImport.findings.featuresDetected.length} features` : "No feature detection output",
        source: featureImport?.trust.source ?? "preview",
      },
      {
        step: "Risks & suggestions",
        state: Boolean(featureImport?.findings.risks.length),
        detail: featureImport
          ? `${featureImport.findings.risks.length} risks • ${featureImport.findings.suggestions.length} suggestions`
          : "No risk/suggestion output",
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
              source: suggestion.trust?.source ?? "AI suggestion stream",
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
      showSuccess(result.message || "Review state updated.");
    } else {
      showError(result?.message || "Review action failed.");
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
      showSuccess(`${title} added to active context pack via action.`);
    } else {
      showError(result.message || "Unable to add source to context pack.");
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
      showSuccess(`${title} included into active context pack.`);
    } else {
      showError(result.message || "Unable to include knowledge in context pack.");
    }
  };

  if (!project) return <ProjectRouteFallback projectId={projectId} />;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Checks & Intelligence Review</h1>
        <p className="text-muted-foreground">
          Architecture-first analysis: ingest → architecture discovery → module inference → feature detection → risks.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl flex items-center gap-2">
            <Layers size={16} /> AI pipeline context
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-5">
          {pipeline.map((step) => (
            <div
              key={step.step}
              className={`rounded-md border p-3 ${step.state ? "bg-emerald-500/5 border-emerald-200/40" : "bg-muted/40"}`}
            >
              <p className="text-sm font-semibold">{step.step}</p>
              <p className="text-xs text-muted-foreground mt-1">{step.detail}</p>
              <p className="text-[11px] mt-2 text-muted-foreground">Source: {step.source}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-3 md:grid-cols-3 text-sm">
        <Card className="p-3">
          <p className="text-muted-foreground">Import evidence</p>
          <p className="text-sm font-semibold">{featureImport ? "completed" : "missing"}</p>
        </Card>
        <Card className="p-3">
          <p className="text-muted-foreground">Active context pack</p>
          <p className="text-sm font-semibold">{activePack?.title ?? "none selected"}</p>
        </Card>
        <Card className="p-3">
          <p className="text-muted-foreground">Relationship pointers</p>
          <p className="text-sm font-semibold">{relationshipCount}</p>
        </Card>
      </div>

      <Tabs defaultValue="review-board" className="w-full">
        <TabsList className="grid w-full md:grid-cols-4">
          <TabsTrigger value="review-board">Review Board</TabsTrigger>
          <TabsTrigger value="checks">Checks</TabsTrigger>
          <TabsTrigger value="evidence">Evidence</TabsTrigger>
          <TabsTrigger value="knowledge">Knowledge</TabsTrigger>
        </TabsList>

        <TabsContent value="review-board" className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl flex items-center gap-2">
                <Workflow size={16} /> Review Board
              </CardTitle>
              <CardDescription>
                Every finding now supports review actions and context-pack inclusion feedback.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between pb-4">
                <div className="relative flex-1">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search suggestions..." className="pl-9" />
                </div>
                <Select value={reviewFilter} onValueChange={(value: ReviewFilter) => setReviewFilter(value)}>
                  <SelectTrigger className="w-52">
                    <SelectValue placeholder="Filter status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="accepted">Accepted</SelectItem>
                    <SelectItem value="rejected">Rejected</SelectItem>
                    <SelectItem value="merged">Merged</SelectItem>
                    <SelectItem value="converted">Converted</SelectItem>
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
                      <h3 className="text-xs uppercase tracking-wide text-muted-foreground">{category}</h3>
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
                                    Open source
                                  </Button>
                                  <Button size="sm" variant="secondary" onClick={() => addSourceToContextPack(item.sourceId, item.title)}>
                                    {isInPack(item.sourceId) ? "Already in active pack" : "Include in context pack"}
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
                                Evidence linked: {getFeatureLinks(item.linkedFeatureIds[0] ?? "").length}
                              </p>
                            </Card>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                {filteredReview.length === 0 && <p className="text-sm text-muted-foreground">No review items found for this filter.</p>}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="checks" className="space-y-4">
          {projectChecks.length === 0 && <p className="text-sm text-muted-foreground">No checks for this project.</p>}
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
                <CardDescription>Severity: {check.severity}</CardDescription>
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
                    Architecture context
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate(`/projects/${project.id}/relationships`)}
                  >
                    <Link2 size={14} className="mr-2" />
                    Relationships
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleReviewAction(check.id, "accept")}
                  >
                    <CheckCircle2 size={14} className="mr-2" /> Mark reviewed
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="evidence" className="space-y-4">
          {projectEvidence.length === 0 && <p className="text-sm text-muted-foreground">No evidence artifacts found.</p>}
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
                <CardDescription>Linked to: {entry.linkedEntity.id}</CardDescription>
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
                      Open target
                    </Link>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => addSourceToContextPack(entry.id, entry.linkedEntity.label)}
                  >
                    {isInPack(entry.id) ? "Already in active pack" : "Include in context pack"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="knowledge" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Knowledge Vault</CardTitle>
              <CardDescription>Central product knowledge connected to features and context packs.</CardDescription>
            </CardHeader>
            <CardContent className="grid md:grid-cols-2 gap-3">
              {projectKnowledge.length === 0 && <p className="text-sm text-muted-foreground">No knowledge entries yet.</p>}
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
                        pack:{id}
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
                      {item.includeInContextPacks?.length ? "Already in active context pack" : "Include in context pack"}
                    </Button>
                  </div>
                </Card>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Knowledge-linked items</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              {projectKnowledge.length === 0 ? (
                <p className="text-sm text-muted-foreground">No linked items.</p>
              ) : (
                projectKnowledge.flatMap((item) => [
                  ...item.relatedFeatureIds?.map((featureId) => (
                    <Card key={`${item.id}-${featureId}`} className="p-2">
                      <p className="text-xs text-muted-foreground">
                        Knowledge "{item.title}" linked to feature:{" "}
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
            <ShieldAlert size={16} /> Intelligence to action
          </CardTitle>
          <CardDescription>
            From checks and evidence to relationships, snapshots, and context packs.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2">
          <p className="text-sm text-muted-foreground">
            {activePack ? `Active context pack: ${activePack.title}` : "No active context pack selected."}
          </p>
          <p className="text-sm text-muted-foreground">
            Checks reviewed: {Object.values(reviewActions).length} • Feature links: {allFeatures.length}
          </p>
          <Button className="w-fit" onClick={() => navigate(`/projects/${project.id}/relationships`)} variant="outline">
            <ArrowRight size={14} className="mr-2" />
            Open Relationship Graph
          </Button>
          <Button className="w-fit" variant="outline" onClick={() => navigate(`/projects/${project.id}/insights`)}>
            <Eye size={14} className="mr-2" />
            Open Insights
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default AIReview;
