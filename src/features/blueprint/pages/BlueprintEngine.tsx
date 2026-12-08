"use client";

import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  FolderTree,
  GitBranch,
  Layers3,
  ListChecks,
  Map,
  Network,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  UploadCloud,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { useProject } from "@/shared/contexts/ProjectContext";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient } from "@/shared/api/realClient";
import { useProjectBlueprintPlanData } from "@/shared/hooks/useProjectData";
import {
  createBlueprintImpactReport,
  createBlueprintIndexMarkdown,
  createBlueprintNodeRunPreview,
  createBlueprintPlan,
  createBlueprintRepoExportBundle,
  type BlueprintDepth,
  type BlueprintNode,
  type BlueprintNodeRun,
} from "@/shared/lib/blueprintEngine";
import { showError, showSuccess } from "@/utils/toast";
import { appLogger } from "@/shared/lib/appLogger";

const depthLabels: Record<BlueprintDepth, string> = {
  light: "Light",
  standard: "Standard",
  deep: "Deep",
  full: "Full",
};

const statusVariant = (status: BlueprintNode["status"]): "default" | "secondary" | "destructive" | "outline" => {
  if (status === "ready" || status === "accepted") return "default";
  if (status === "blocked" || status === "stale") return "destructive";
  if (status === "needs_review") return "secondary";
  return "outline";
};

const scoreVariant = (score: number): "default" | "secondary" | "destructive" | "outline" => {
  if (score >= 75) return "default";
  if (score >= 55) return "secondary";
  return "destructive";
};

const BlueprintEngine = () => {
  const navigate = useNavigate();
  const { projectId } = useParams();
  const { projects, contextPacks } = useProject();
  const project = projects.find((item) => item.id === projectId);
  const [depth, setDepth] = React.useState<BlueprintDepth | "auto">("auto");
  const [selectedNodeId, setSelectedNodeId] = React.useState<string | undefined>();
  const [nodeRun, setNodeRun] = React.useState<BlueprintNodeRun | undefined>();
  const [isRunningNode, setIsRunningNode] = React.useState(false);
  const [includeDraftsInExport, setIncludeDraftsInExport] = React.useState(true);
  const [exportBundle, setExportBundle] = React.useState<ReturnType<typeof createBlueprintRepoExportBundle> | undefined>();
  const [isRegeneratingStale, setIsRegeneratingStale] = React.useState(false);
  const [isRegeneratingSelected, setIsRegeneratingSelected] = React.useState(false);
  const [isGeneratingNext, setIsGeneratingNext] = React.useState(false);
  const [isGeneratingRootBatch, setIsGeneratingRootBatch] = React.useState(false);
  const [statusFilter, setStatusFilter] = React.useState<BlueprintNode["status"] | "all">("all");
  const [clusterFilter, setClusterFilter] = React.useState<string>("all");
  const blueprintResource = useProjectBlueprintPlanData(projectId, depth);

  const projectPacks = React.useMemo(
    () => contextPacks.filter((pack) => pack.projectId === projectId),
    [contextPacks, projectId],
  );

  const localPlan = React.useMemo(() => {
    if (!project) return undefined;
    return createBlueprintPlan({
      project,
      contextPacks: projectPacks,
      depth: depth === "auto" ? undefined : depth,
    });
  }, [depth, project, projectPacks]);

  const plan = blueprintResource.data ?? localPlan;

  React.useEffect(() => {
    if (!selectedNodeId && plan?.nodes.length) setSelectedNodeId(plan.nodes[0].id);
    if (selectedNodeId && plan && !plan.nodes.some((node) => node.id === selectedNodeId)) {
      setSelectedNodeId(plan.nodes[0]?.id);
    }
  }, [plan, selectedNodeId]);

  if (!plan) return <ProjectRouteFallback projectId={projectId} />;

  const selectedNode = plan.nodes.find((node) => node.id === selectedNodeId) ?? plan.nodes[0];
  const indexMarkdown = createBlueprintIndexMarkdown(plan);
  const selectedCluster = selectedNode?.cluster;
  const impactReport = selectedNode ? createBlueprintImpactReport(plan, selectedNode.id) : undefined;
  const acceptedNodes = plan.nodes.filter((node) => node.status === "accepted" || node.status === "exported").length;
  const reviewNodes = plan.nodes.filter((node) => node.status === "needs_review").length;
  const staleNodes = plan.nodes.filter((node) => node.status === "stale").length;
  const blockedNodes = plan.nodes.filter((node) => node.status === "blocked").length;
  const exportableNodes = plan.nodes.filter((node) => node.status !== "blocked").length;
  const progressPercent = plan.nodes.length ? Math.round((acceptedNodes / plan.nodes.length) * 100) : 0;
  const dependencyCoverage = plan.nodes.length
    ? Math.round((plan.nodes.filter((node) => node.blockedBy.length === 0).length / plan.nodes.length) * 100)
    : 0;
  const contextCoverage = plan.nodes.length
    ? Math.round((plan.nodes.filter((node) => Boolean(node.contextSelection.primaryContextPackId)).length / plan.nodes.length) * 100)
    : 0;
  const filteredNodes = plan.nodes.filter((node) => {
    const statusMatch = statusFilter === "all" || node.status === statusFilter;
    const clusterMatch = clusterFilter === "all" || node.cluster === clusterFilter;
    return statusMatch && clusterMatch;
  });
  const exportRiskLevel = includeDraftsInExport
    ? "Draft-inclusive export: useful for repository scaffolding, but generated drafts are not accepted truth."
    : staleNodes || reviewNodes
      ? "Accepted-only export: safe by default, but some pending/stale docs will be skipped."
      : "Accepted-only export: safest export mode.";
  const nextReadyNode = plan.nodes.find((node) => node.status === "ready") ?? plan.nodes.find((node) => node.status === "pending");
  const rootRunnableNodes = plan.nodes.filter((node) => node.dependsOn.length === 0 && !["accepted", "exported", "needs_review", "blocked"].includes(node.status));
  const reviewPath = `/projects/${plan.projectId}/review-queue`;
  const docsPath = `/projects/${plan.projectId}/documentation`;
  const contextPath = `/projects/${plan.projectId}/context-packs`;
  const blueprintStages = [
    {
      title: "1. Plan",
      status: plan.nodes.length ? "ready" : "blocked",
      summary: `${plan.totalNodes} docs mapped across ${plan.clusters.length} clusters`,
      action: "Documentation graph exists",
    },
    {
      title: "2. Generate",
      status: reviewNodes || acceptedNodes ? "ready" : nextReadyNode ? "active" : "blocked",
      summary: nextReadyNode ? `Next: ${nextReadyNode.title}` : "No ready node found",
      action: "Generate next ready doc",
    },
    {
      title: "3. Review",
      status: reviewNodes ? "active" : acceptedNodes ? "ready" : "pending",
      summary: `${reviewNodes} documents waiting for approval`,
      action: "Open Review Queue",
    },
    {
      title: "4. Export",
      status: acceptedNodes ? "active" : "pending",
      summary: `${acceptedNodes} accepted docs ready for safe export`,
      action: "Download repo zip",
    },
    {
      title: "5. Maintain",
      status: staleNodes ? "active" : "ready",
      summary: staleNodes ? `${staleNodes} stale docs need regeneration` : "No stale docs detected",
      action: "Regenerate stale docs",
    },
  ];

  const generateNode = async (node: BlueprintNode, successMessage?: string) => {
    setSelectedNodeId(node.id);
    if (projectBrainClientMode === "real") {
      const response = await realClient.blueprints.runBlueprintNode(plan.projectId, plan.id, node.id, {
        createDocumentation: true,
        sendToReview: true,
      });
      setNodeRun(response.data);
      await blueprintResource.reload();
      showSuccess(successMessage ?? `${node.title} generated and sent to review.`);
      return response.data;
    }
    const preview = createBlueprintNodeRunPreview(plan, node);
    setNodeRun(preview);
    showSuccess(successMessage ?? `${node.title} draft preview generated locally.`);
    return preview;
  };

  const generateNextReadyNode = async () => {
    if (!nextReadyNode) {
      showSuccess("No ready blueprint node found. Review, accept, or regenerate existing nodes first.");
      return;
    }
    setIsGeneratingNext(true);
    try {
      await generateNode(nextReadyNode, `Next blueprint document generated: ${nextReadyNode.title}`);
    } catch (error) {
      appLogger.error("Blueprint next document generation failed", error);
      showError("Generating the next ready blueprint document failed. Check database mode or use local preview.");
    } finally {
      setIsGeneratingNext(false);
    }
  };

  const generateRootBatch = async () => {
    if (!rootRunnableNodes.length) {
      showSuccess("No root blueprint documents are ready for batch generation.");
      return;
    }
    setIsGeneratingRootBatch(true);
    try {
      if (projectBrainClientMode === "real") {
        for (const node of rootRunnableNodes.slice(0, 5)) {
          await realClient.blueprints.runBlueprintNode(plan.projectId, plan.id, node.id, {
            createDocumentation: true,
            sendToReview: true,
          });
        }
        await blueprintResource.reload();
        showSuccess(`${Math.min(rootRunnableNodes.length, 5)} root blueprint documents generated and sent to review.`);
        return;
      }
      const first = rootRunnableNodes[0];
      setSelectedNodeId(first.id);
      setNodeRun(createBlueprintNodeRunPreview(plan, first));
      showSuccess(`Local batch preview generated for ${first.title}. Database mode persists the full root batch.`);
    } catch (error) {
      appLogger.error("Blueprint root batch generation failed", error);
      showError("Root blueprint batch generation failed. Check database mode and try again.");
    } finally {
      setIsGeneratingRootBatch(false);
    }
  };

  const copyExportManifest = async () => {
    await navigator.clipboard.writeText(indexMarkdown);
    showSuccess("Blueprint export manifest copied.");
  };

  const prepareRepoExport = async () => {
    try {
      if (projectBrainClientMode === "real") {
        const response = await realClient.blueprints.exportBlueprint(plan.projectId, plan.id, includeDraftsInExport);
        setExportBundle(response.data);
        await navigator.clipboard.writeText(response.data.manifestMarkdown);
        showSuccess("Blueprint repo export prepared and manifest copied.");
        return;
      }
      const bundle = createBlueprintRepoExportBundle(plan, { includeDrafts: includeDraftsInExport });
      setExportBundle(bundle);
      await navigator.clipboard.writeText(bundle.manifestMarkdown);
      showSuccess("Local blueprint repo export manifest prepared and copied.");
    } catch (error) {
      appLogger.error("Blueprint repo export failed", error);
      const fallback = createBlueprintRepoExportBundle(plan, { includeDrafts: includeDraftsInExport });
      setExportBundle(fallback);
      await navigator.clipboard.writeText(fallback.manifestMarkdown);
      showSuccess("Backend export failed; local export manifest copied instead.");
    }
  };


  const downloadRepoZip = async () => {
    try {
      if (projectBrainClientMode === "real") {
        const blob = await realClient.blueprints.exportBlueprintZip(plan.projectId, plan.id, includeDraftsInExport);
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `projectbrain-blueprint-${plan.id}.zip`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
        showSuccess("Blueprint repo zip download started.");
        return;
      }
      const fallback = createBlueprintRepoExportBundle(plan, { includeDrafts: includeDraftsInExport });
      const blob = new Blob([fallback.manifestMarkdown], { type: "text/markdown" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `projectbrain-blueprint-${plan.id}-export-index.md`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      showSuccess("Local mode cannot create the backend zip; manifest markdown download started instead.");
    } catch (error) {
      appLogger.error("Blueprint repo zip download failed", error);
      showError("Blueprint repo zip could not be downloaded; prepare the export manifest instead.");
    }
  };

  const regenerateSelectedNode = async () => {
    if (!selectedNode) return;
    setIsRegeneratingSelected(true);
    try {
      if (projectBrainClientMode === "real") {
        const response = await realClient.blueprints.regenerateBlueprintNode(plan.projectId, plan.id, selectedNode.id, {
          createDocumentation: true,
          sendToReview: true,
        });
        setNodeRun(response.data.run);
        await blueprintResource.reload();
        showSuccess(response.data.message);
        return;
      }
      setNodeRun(createBlueprintNodeRunPreview(plan, selectedNode));
      showSuccess("Local node regeneration preview generated. Database mode persists it as a review-gated draft.");
    } catch (error) {
      appLogger.error("Blueprint node regeneration failed", error);
      showError("Blueprint node regeneration failed; check database mode and blueprint persistence.");
    } finally {
      setIsRegeneratingSelected(false);
    }
  };

  const regenerateStaleNodes = async () => {
    const staleCount = plan.nodes.filter((node) => node.status === "stale").length;
    if (!staleCount) {
      showSuccess("No stale blueprint nodes need regeneration.");
      return;
    }
    setIsRegeneratingStale(true);
    try {
      if (projectBrainClientMode === "real") {
        const response = await realClient.blueprints.regenerateStaleBlueprintNodes(plan.projectId, plan.id, {
          limit: 25,
          createDocumentation: true,
          sendToReview: true,
        });
        await blueprintResource.reload();
        showSuccess(response.data.message);
        return;
      }
      const staleNode = plan.nodes.find((node) => node.status === "stale") ?? selectedNode;
      if (staleNode) setNodeRun(createBlueprintNodeRunPreview(plan, staleNode));
      showSuccess("Local preview generated for the first stale node. Database mode is required to create review-gated regenerated drafts.");
    } catch (error) {
      appLogger.error("Blueprint stale-node regeneration failed", error);
      showError("Stale-node regeneration failed; check database mode and blueprint persistence.");
    } finally {
      setIsRegeneratingStale(false);
    }
  };

  const queuePreview = async () => {
    if (!selectedNode) return;
    setIsRunningNode(true);
    try {
      if (projectBrainClientMode === "real") {
        const response = await realClient.blueprints.runBlueprintNode(plan.projectId, plan.id, selectedNode.id, {
          createDocumentation: true,
          sendToReview: true,
        });
        setNodeRun(response.data);
        blueprintResource.reload();
        showSuccess("Blueprint node generated, saved as documentation draft and sent to review.");
        return;
      }
      const preview = createBlueprintNodeRunPreview(plan, selectedNode);
      setNodeRun(preview);
      showSuccess("Blueprint draft preview generated locally; generated documents still require review before truth.");
    } catch (error) {
      appLogger.error("Blueprint node run persistence failed", error);
      showError("Blueprint node run could not be persisted; local preview remains available.");
      setNodeRun(createBlueprintNodeRunPreview(plan, selectedNode));
    } finally {
      setIsRunningNode(false);
    }
  };

  const copyDraft = async () => {
    if (!nodeRun) return;
    await navigator.clipboard.writeText(nodeRun.draftMarkdown);
    showSuccess("Blueprint draft copied.");
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Blueprint Engine"
        subtitle="Build a dynamic design-documentation graph for this project before generating AI/Codex-ready docs."
      />

      <Card className="border-l-4 border-l-primary">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BrainCircuit size={18} />
            Dynamic documentation blueprint
          </CardTitle>
          <CardDescription>
            V56 turns the Blueprint Engine into a visible workbench: a guided launchpad, one-click next-document generation, root-doc batch generation, a document board, review/export shortcuts and clearer progress states make the feature feel usable instead of buried in contracts.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-5">
            <div className="rounded-md border p-3 md:col-span-2">
              <p className="text-xs text-muted-foreground">Detected archetype</p>
              <p className="text-lg font-semibold">{plan.archetype.label}</p>
              <p className="mt-1 text-xs text-muted-foreground">{plan.archetype.summary}</p>
            </div>
            <div className="rounded-md border p-3">
              <p className="text-xs text-muted-foreground">Blueprint progress</p>
              <p className="text-2xl font-semibold">{progressPercent}%</p>
              <p className="text-xs text-muted-foreground">{acceptedNodes}/{plan.totalNodes} accepted</p>
            </div>
            <div className="rounded-md border p-3">
              <p className="text-xs text-muted-foreground">Needs review</p>
              <p className="text-2xl font-semibold">{reviewNodes}</p>
              <p className="text-xs text-muted-foreground">{dependencyCoverage}% dependency-ready</p>
            </div>
            <div className="rounded-md border p-3">
              <p className="text-xs text-muted-foreground">Context / stale</p>
              <p className="text-2xl font-semibold">{contextCoverage}%</p>
              <p className="text-xs text-muted-foreground">{staleNodes} stale · {blockedNodes} blocked</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="w-full max-w-xs">
              <Select value={depth} onValueChange={(value) => setDepth(value as BlueprintDepth | "auto")}>
                <SelectTrigger>
                  <SelectValue placeholder="Blueprint depth" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto — {depthLabels[plan.archetype.recommendedDepth]}</SelectItem>
                  <SelectItem value="light">Light — minimum viable blueprint</SelectItem>
                  <SelectItem value="standard">Standard — normal product docs</SelectItem>
                  <SelectItem value="deep">Deep — AI/Codex-ready project docs</SelectItem>
                  <SelectItem value="full">Full — exhaustive professional docs</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Badge variant="outline">Root: {plan.documentRoot}</Badge>
            <Badge variant={plan.blockedNodes ? "destructive" : "default"}>{plan.status}</Badge>
            <Badge variant="secondary">{plan.clusters.length} clusters</Badge>
            <Badge variant="outline">{acceptedNodes} accepted</Badge>
            <Badge variant={staleNodes ? "destructive" : "outline"}>{staleNodes} stale</Badge>
            <Badge variant={projectBrainClientMode === "real" ? "default" : "outline"}>{projectBrainClientMode === "real" ? "database-backed" : "local preview"}</Badge>
            {blueprintResource.isLoading ? <Badge variant="outline">loading</Badge> : null}
            {blueprintResource.error ? <Badge variant="destructive">backend fallback</Badge> : null}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Accepted documentation coverage</span>
              <span>{acceptedNodes}/{plan.totalNodes} nodes</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progressPercent}%` }} />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-primary/30 bg-primary/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles size={18} />
            Blueprint Launchpad
          </CardTitle>
          <CardDescription>Visible, clickable progress: plan the docs, generate the next draft, review it, export the repo bundle, then keep stale docs fresh.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-5">
            {blueprintStages.map((stage) => (
              <div key={stage.title} className={stage.status === "active" ? "rounded-lg border border-primary bg-background p-3 shadow-sm" : "rounded-lg border bg-background/70 p-3"}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{stage.title}</p>
                  <Badge variant={stage.status === "active" ? "default" : stage.status === "blocked" ? "destructive" : "outline"}>{stage.status}</Badge>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{stage.summary}</p>
                <p className="mt-3 text-xs font-medium">{stage.action}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-2 md:grid-cols-5">
            <Button className="justify-start" onClick={generateNextReadyNode} disabled={isGeneratingNext || !nextReadyNode}>
              <Sparkles size={14} className="mr-2" />
              Generate next doc
            </Button>
            <Button variant="outline" className="justify-start" onClick={generateRootBatch} disabled={isGeneratingRootBatch || !rootRunnableNodes.length}>
              <UploadCloud size={14} className="mr-2" />
              Generate root batch
            </Button>
            <Button variant="outline" className="justify-start" onClick={() => navigate(reviewPath)}>
              <ListChecks size={14} className="mr-2" />
              Review docs
            </Button>
            <Button variant="outline" className="justify-start" onClick={downloadRepoZip}>
              <Download size={14} className="mr-2" />
              Download repo zip
            </Button>
            <Button variant="outline" className="justify-start" onClick={regenerateStaleNodes} disabled={isRegeneratingStale}>
              <RotateCcw size={14} className="mr-2" />
              Refresh stale
            </Button>
          </div>

          <div className="grid gap-3 md:grid-cols-4 text-sm">
            <div className="rounded-md border bg-background p-3"><p className="text-xs text-muted-foreground">Next document</p><p className="font-semibold">{nextReadyNode?.title ?? "None"}</p></div>
            <div className="rounded-md border bg-background p-3"><p className="text-xs text-muted-foreground">Root batch ready</p><p className="font-semibold">{rootRunnableNodes.length} docs</p></div>
            <div className="rounded-md border bg-background p-3"><p className="text-xs text-muted-foreground">Review queue target</p><button className="font-semibold underline-offset-4 hover:underline" onClick={() => navigate(reviewPath)}>{reviewNodes} waiting</button></div>
            <div className="rounded-md border bg-background p-3"><p className="text-xs text-muted-foreground">Documentation target</p><button className="font-semibold underline-offset-4 hover:underline" onClick={() => navigate(docsPath)}>Open hub</button></div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FolderTree size={18} />
                Documentation clusters
              </CardTitle>
              <CardDescription>Each cluster becomes part of the future repo documentation map.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {plan.clusters.map((cluster) => (
                  <div
                    key={cluster.id}
                    className={selectedCluster === cluster.id ? "rounded-md border border-primary bg-primary/5 p-3" : "rounded-md border p-3"}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-medium">{cluster.label}</p>
                      <Badge variant="outline">{cluster.planned}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">Ready/planned: {cluster.ready}. Blocked: {cluster.blocked}.</p>
                    <p className="mt-2 truncate text-xs text-muted-foreground">{cluster.exportPaths[0]}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Tabs defaultValue="graph" className="space-y-4">
            <TabsList>
              <TabsTrigger value="graph">Graph</TabsTrigger>
              <TabsTrigger value="visual">Visual map</TabsTrigger>
              <TabsTrigger value="documents">Documents board</TabsTrigger>
              <TabsTrigger value="export">Export map</TabsTrigger>
              <TabsTrigger value="actions">Next actions</TabsTrigger>
            </TabsList>

            <TabsContent value="graph" className="space-y-3">
              <Card>
                <CardContent className="flex flex-col gap-3 pt-6 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="text-sm font-medium">Graph workbench</p>
                    <p className="text-xs text-muted-foreground">Showing {filteredNodes.length}/{plan.nodes.length} nodes. Filter by state or cluster and then regenerate the selected node directly.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as BlueprintNode["status"] | "all")}>
                      <SelectTrigger className="w-[160px]"><SelectValue placeholder="Status" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All statuses</SelectItem>
                        <SelectItem value="ready">Ready</SelectItem>
                        <SelectItem value="pending">Pending</SelectItem>
                        <SelectItem value="needs_review">Needs review</SelectItem>
                        <SelectItem value="accepted">Accepted</SelectItem>
                        <SelectItem value="stale">Stale</SelectItem>
                        <SelectItem value="blocked">Blocked</SelectItem>
                      </SelectContent>
                    </Select>
                    <Select value={clusterFilter} onValueChange={setClusterFilter}>
                      <SelectTrigger className="w-[180px]"><SelectValue placeholder="Cluster" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All clusters</SelectItem>
                        {plan.clusters.map((cluster) => <SelectItem key={cluster.id} value={cluster.id}>{cluster.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </CardContent>
              </Card>
              {filteredNodes.map((node) => (
                <Card
                  key={node.id}
                  className={node.id === selectedNode?.id ? "cursor-pointer border-primary" : "cursor-pointer"}
                  onClick={() => setSelectedNodeId(node.id)}
                >
                  <CardHeader className="pb-3">
                    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                      <div>
                        <CardTitle className="text-base">{node.generationOrder}. {node.title}</CardTitle>
                        <CardDescription>{node.purpose}</CardDescription>
                      </div>
                      <div className="flex flex-wrap gap-2 md:justify-end">
                        <Badge variant={statusVariant(node.status)}>{node.status}</Badge>
                        <Badge variant="outline">{node.cluster}</Badge>
                        <Badge variant={scoreVariant(node.contextSelection.candidates[0]?.score ?? 0)}>
                          ctx {node.contextSelection.candidates[0]?.score ?? 0}
                        </Badge>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                      <div className="rounded-md border p-3 text-sm">
                        <p className="text-xs font-medium text-muted-foreground">Depends on</p>
                        <p>{node.dependencyTitles.length ? node.dependencyTitles.join(" → ") : "First domino / root document"}</p>
                      </div>
                      <div className="rounded-md border p-3 text-sm">
                        <p className="text-xs font-medium text-muted-foreground">Export path</p>
                        <p className="break-all">{node.outputPath}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <ArrowRight size={14} />
                      <span>{node.contextSelection.decisionSummary}</span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>

            <TabsContent value="visual">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Map size={18} />
                    Visual blueprint map
                  </CardTitle>
                  <CardDescription>A compact dependency lane: root docs unlock downstream product, architecture, implementation and quality documents.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {plan.nodes.map((node) => {
                    const downstreamCount = plan.nodes.filter((candidate) => candidate.dependsOn.includes(node.id)).length;
                    return (
                      <div key={node.id} className={node.id === selectedNode?.id ? "rounded-lg border border-primary bg-primary/5 p-3" : "rounded-lg border p-3"}>
                        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                          <div className="flex items-start gap-3">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold">{node.generationOrder}</div>
                            <div>
                              <button className="text-left font-medium hover:underline" onClick={() => setSelectedNodeId(node.id)}>{node.title}</button>
                              <p className="text-xs text-muted-foreground">{node.dependsOn.length ? `Depends on ${node.dependsOn.join(", ")}` : "Root domino"} · unlocks {downstreamCount}</p>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2 md:justify-end">
                            <Badge variant={statusVariant(node.status)}>{node.status}</Badge>
                            <Badge variant="outline">{node.cluster}</Badge>
                            {node.id === selectedNode?.id ? <Badge variant="secondary">selected</Badge> : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            </TabsContent>


            <TabsContent value="documents">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <FileText size={18} />
                    Blueprint documents board
                  </CardTitle>
                  <CardDescription>Every planned design document is now visible as work, not just as graph metadata. Use this board to generate, review, regenerate and export docs.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {filteredNodes.map((node) => {
                      const isActionable = node.status === "ready" || node.status === "pending" || node.status === "stale";
                      return (
                        <div key={node.id} className={node.id === selectedNode?.id ? "rounded-lg border border-primary bg-primary/5 p-3" : "rounded-lg border p-3"}>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold">{node.title}</p>
                              <p className="mt-1 text-xs text-muted-foreground">{node.outputPath}</p>
                            </div>
                            <Badge variant={statusVariant(node.status)}>{node.status}</Badge>
                          </div>
                          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                            <div className="rounded border bg-background p-2"><p className="text-muted-foreground">Cluster</p><p className="font-medium">{node.cluster}</p></div>
                            <div className="rounded border bg-background p-2"><p className="text-muted-foreground">Context</p><p className="font-medium">{node.contextSelection.selectedContextPackIds.length} packs</p></div>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <Button size="sm" variant="outline" onClick={() => setSelectedNodeId(node.id)}>Inspect</Button>
                            <Button size="sm" disabled={!isActionable || isRunningNode} onClick={async () => { await generateNode(node, `${node.title} generated and sent to review.`); }}>
                              {node.status === "stale" ? "Regenerate" : "Generate"}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="export">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <ClipboardList size={18} />
                    Repo-ready documentation manifest
                  </CardTitle>
                  <CardDescription>This is the future folder structure that can later be exported as files or a zip.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Textarea className="min-h-[320px] font-mono text-xs" value={exportBundle?.manifestMarkdown ?? indexMarkdown} readOnly />
                  <div className={includeDraftsInExport ? "rounded-md border border-amber-500/40 bg-amber-500/10 p-3" : "rounded-md border border-primary/30 bg-primary/5 p-3"}>
                    <div className="flex items-start gap-2">
                      <ShieldCheck size={16} className="mt-0.5" />
                      <div>
                        <p className="text-sm font-medium">Export safety</p>
                        <p className="text-sm text-muted-foreground">{exportRiskLevel}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{exportableNodes} exportable nodes · {acceptedNodes} accepted · {reviewNodes} in review · {staleNodes} stale.</p>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button onClick={copyExportManifest}>Copy planning manifest</Button>
                    <Button onClick={prepareRepoExport}>
                      <Download size={14} className="mr-2" />
                      Prepare repo export
                    </Button>
                    <Button variant="outline" onClick={downloadRepoZip}>
                      <Download size={14} className="mr-2" />
                      Download repo zip
                    </Button>
                    <Button variant={includeDraftsInExport ? "default" : "outline"} onClick={() => setIncludeDraftsInExport((value) => !value)}>
                      {includeDraftsInExport ? "Drafts included" : "Accepted only"}
                    </Button>
                  </div>
                  {exportBundle ? (
                    <div className="grid gap-2 md:grid-cols-4">
                      <div className="rounded-md border p-3 text-sm"><p className="text-xs text-muted-foreground">Files</p><p className="text-lg font-semibold">{exportBundle.files.length}</p></div>
                      <div className="rounded-md border p-3 text-sm"><p className="text-xs text-muted-foreground">Accepted</p><p className="text-lg font-semibold">{exportBundle.acceptedCount}</p></div>
                      <div className="rounded-md border p-3 text-sm"><p className="text-xs text-muted-foreground">Drafts</p><p className="text-lg font-semibold">{exportBundle.draftCount}</p></div>
                      <div className="rounded-md border p-3 text-sm"><p className="text-xs text-muted-foreground">Skipped</p><p className="text-lg font-semibold">{exportBundle.skippedCount}</p></div>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="actions">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <CheckCircle2 size={18} />
                    Recommended next actions
                  </CardTitle>
                  <CardDescription>The Blueprint Engine remains review-gated; this pass does not silently create accepted truth.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {plan.recommendedNextActions.map((action) => (
                    <div key={action} className="flex gap-3 rounded-md border p-3 text-sm">
                      <CheckCircle2 size={16} className="mt-0.5 text-primary" />
                      <p>{action}</p>
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button onClick={generateNextReadyNode} disabled={isGeneratingNext || !nextReadyNode}>
                      <Sparkles size={14} className="mr-2" />
                      Generate next ready doc
                    </Button>
                    <Button variant="outline" onClick={generateRootBatch} disabled={isGeneratingRootBatch || !rootRunnableNodes.length}>
                      <UploadCloud size={14} className="mr-2" />
                      Generate root batch
                    </Button>
                    <Button onClick={queuePreview} disabled={isRunningNode}>
                      <Sparkles size={14} className="mr-2" />
                      {projectBrainClientMode === "real" ? "Generate selected + send to review" : "Preview selected draft"}
                    </Button>
                    <Button variant="outline" onClick={regenerateStaleNodes} disabled={isRegeneratingStale}>
                      <UploadCloud size={14} className="mr-2" />
                      Regenerate stale nodes
                    </Button>
                    <Button variant="outline" onClick={regenerateSelectedNode} disabled={isRegeneratingSelected || !selectedNode}>
                      <RotateCcw size={14} className="mr-2" />
                      Regenerate selected node
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => selectedNode && navigate(`/projects/${project.id}/brainstorm?scope=documentation&mode=structure&targetEntityType=blueprintNode&targetEntityId=${selectedNode.id}&title=${encodeURIComponent(selectedNode.title)}&prompt=${encodeURIComponent(selectedNode.purpose)}`)}
                      disabled={!selectedNode}
                    >
                      <BrainCircuit size={14} className="mr-2" />
                      Brainstorm selected node
                    </Button>
                    <Button variant="outline" onClick={copyExportManifest}>Copy manifest</Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        <div className="space-y-4">
          <Card className="sticky top-4">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Network size={18} />
                Node contract
              </CardTitle>
              <CardDescription>Every document node is a small contract, not a vague one-shot prompt.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {selectedNode ? (
                <>
                  <div>
                    <p className="font-semibold">{selectedNode.title}</p>
                    <p className="text-sm text-muted-foreground">{selectedNode.kind} · order {selectedNode.generationOrder}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="rounded-md border p-2">
                      <p className="text-xs text-muted-foreground">Status</p>
                      <Badge variant={statusVariant(selectedNode.status)}>{selectedNode.status}</Badge>
                    </div>
                    <div className="rounded-md border p-2">
                      <p className="text-xs text-muted-foreground">Depth</p>
                      <p>{depthLabels[selectedNode.requiredDepth]}</p>
                    </div>
                    <div className="rounded-md border p-2">
                      <p className="text-xs text-muted-foreground">Primary context</p>
                      <p className="truncate">{selectedNode.contextSelection.primaryContextPackId ?? "none"}</p>
                    </div>
                    <div className="rounded-md border p-2">
                      <p className="text-xs text-muted-foreground">Selected packs</p>
                      <p>{selectedNode.contextSelection.selectedContextPackIds.length}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={queuePreview} disabled={isRunningNode}>
                      <Sparkles size={14} className="mr-2" />
                      Generate draft
                    </Button>
                    <Button size="sm" variant="outline" onClick={regenerateSelectedNode} disabled={isRegeneratingSelected}>
                      <RotateCcw size={14} className="mr-2" />
                      Regenerate this node
                    </Button>
                  </div>

                  {impactReport ? (
                    <div className="rounded-md border p-3 text-sm">
                      <p className="text-xs font-medium text-muted-foreground">Staleness impact</p>
                      <p>{impactReport.summary}</p>
                      {impactReport.affectedExportPaths.length ? (
                        <p className="mt-1 text-xs text-muted-foreground">{impactReport.affectedExportPaths.slice(0, 3).join(", ")}{impactReport.affectedExportPaths.length > 3 ? " …" : ""}</p>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="space-y-2">
                    <p className="text-sm font-medium flex items-center gap-2"><Layers3 size={14} /> Required context</p>
                    <div className="flex flex-wrap gap-2">
                      {selectedNode.requiredContext.map((entry) => <Badge key={entry} variant="outline">{entry}</Badge>)}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-medium flex items-center gap-2"><TriangleAlert size={14} /> Quality checks</p>
                    <ul className="list-disc space-y-1 pl-4 text-sm text-muted-foreground">
                      {selectedNode.qualityChecks.map((entry) => <li key={entry}>{entry}</li>)}
                    </ul>
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-medium flex items-center gap-2"><GitBranch size={14} /> Produces</p>
                    <ul className="list-disc space-y-1 pl-4 text-sm text-muted-foreground">
                      {selectedNode.produces.map((entry) => <li key={entry}>{entry}</li>)}
                    </ul>
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-medium flex items-center gap-2"><FileText size={14} /> Prompt preview</p>
                    <Textarea className="min-h-[220px] font-mono text-xs" value={selectedNode.promptPreview} readOnly />
                  </div>

                  {nodeRun ? (
                    <div className="space-y-3 rounded-md border bg-muted/30 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium flex items-center gap-2"><UploadCloud size={14} /> Latest node run</p>
                        <Badge variant="secondary">{nodeRun.status}</Badge>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded border bg-background p-2">
                          <p className="text-muted-foreground">Quality score</p>
                          <p className="font-semibold">{nodeRun.qualityReport.score}</p>
                        </div>
                        <div className="rounded border bg-background p-2">
                          <p className="text-muted-foreground">Review item</p>
                          <p className="truncate font-semibold">{nodeRun.reviewItemId ?? "preview only"}</p>
                        </div>
                      </div>
                      <Textarea className="min-h-[240px] font-mono text-xs" value={nodeRun.draftMarkdown} readOnly />
                      <Button variant="outline" onClick={copyDraft}>Copy generated draft</Button>
                    </div>
                  ) : null}

                </>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default BlueprintEngine;
