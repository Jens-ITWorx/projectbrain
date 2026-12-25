"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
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
    ? "Export met concepten: handig voor het opzetten van een repository, maar gegenereerde concepten zijn geen vastgestelde projectkennis."
    : staleNodes || reviewNodes
      ? "Export met alleen geaccepteerde documenten: standaard veilig, maar sommige documenten die wachten of verouderd zijn worden overgeslagen."
      : "Export met alleen geaccepteerde documenten: de veiligste exportmodus.";
  const nextReadyNode = plan.nodes.find((node) => node.status === "ready") ?? plan.nodes.find((node) => node.status === "pending");
  const rootRunnableNodes = plan.nodes.filter((node) => node.dependsOn.length === 0 && !["accepted", "exported", "needs_review", "blocked"].includes(node.status));
  const reviewPath = `/projects/${plan.projectId}/review-queue`;
  const docsPath = `/projects/${plan.projectId}/documentation`;
  const contextPath = `/projects/${plan.projectId}/context-packs`;
  const blueprintStages = [
    {
      title: "1. Plannen",
      status: plan.nodes.length ? "ready" : "blocked",
      summary: `${plan.totalNodes} documenten verdeeld over ${plan.clusters.length} clusters`,
      action: "Documentatiegrafiek bestaat",
    },
    {
      title: "2. Genereren",
      status: reviewNodes || acceptedNodes ? "ready" : nextReadyNode ? "active" : "blocked",
      summary: nextReadyNode ? `Next: ${nextReadyNode.title}` : "Geen klaar knooppunt gevonden",
      action: "Volgend klaar document genereren",
    },
    {
      title: "3. Beoordelen",
      status: reviewNodes ? "active" : acceptedNodes ? "ready" : "pending",
      summary: `${reviewNodes} documenten wachten op goedkeuring`,
      action: "Beoordelingen openen",
    },
    {
      title: "4. Exporteren",
      status: acceptedNodes ? "active" : "pending",
      summary: `${acceptedNodes} geaccepteerde documenten klaar voor veilige export`,
      action: "Repository-zip downloaden",
    },
    {
      title: "5. Onderhouden",
      status: staleNodes ? "active" : "ready",
      summary: staleNodes ? `${staleNodes} verouderde documenten moeten opnieuw worden gegenereerd` : "Geen verouderde documenten gevonden",
      action: "Verouderde documenten opnieuw genereren",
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
      showSuccess(successMessage ?? `${node.title} gegenereerd en ter beoordeling verstuurd.`);
      return response.data;
    }
    const preview = createBlueprintNodeRunPreview(plan, node);
    setNodeRun(preview);
    showSuccess(successMessage ?? `${node.title} conceptvoorbeeld lokaal gegenereerd.`);
    return preview;
  };

  const generateNextReadyNode = async () => {
    if (!nextReadyNode) {
      showSuccess("Geen klaar blauwdrukknooppunt gevonden. Beoordeel, accepteer of genereer eerst bestaande knooppunten opnieuw.");
      return;
    }
    setIsGeneratingNext(true);
    try {
      await generateNode(nextReadyNode, `Volgend blauwdrukdocument gegenereerd: ${nextReadyNode.title}`);
    } catch (error) {
      appLogger.error("Volgend blauwdrukdocument genereren mislukt", error);
      showError("Het volgende klare blauwdrukdocument genereren is mislukt. Controleer de databasemodus of gebruik het lokale voorbeeld.");
    } finally {
      setIsGeneratingNext(false);
    }
  };

  const generateRootBatch = async () => {
    if (!rootRunnableNodes.length) {
      showSuccess("Er zijn geen blauwdrukdocumenten op rootniveau klaar voor batchgeneratie.");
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
        showSuccess(`${Math.min(rootRunnableNodes.length, 5)} blauwdrukdocumenten op rootniveau gegenereerd en ter beoordeling verstuurd.`);
        return;
      }
      const first = rootRunnableNodes[0];
      setSelectedNodeId(first.id);
      setNodeRun(createBlueprintNodeRunPreview(plan, first));
      showSuccess(`Lokaal batchvoorbeeld gegenereerd voor ${first.title}. In databasemodus wordt de volledige rootbatch opgeslagen.`);
    } catch (error) {
      appLogger.error("Rootbatch genereren mislukt", error);
      showError("Het genereren van de rootbatch is mislukt. Controleer de databasemodus en probeer opnieuw.");
    } finally {
      setIsGeneratingRootBatch(false);
    }
  };

  const copyExportManifest = async () => {
    await navigator.clipboard.writeText(indexMarkdown);
    showSuccess("Exportmanifest van de blauwdruk gekopieerd.");
  };

  const prepareRepoExport = async () => {
    try {
      if (projectBrainClientMode === "real") {
        const response = await realClient.blueprints.exportBlueprint(plan.projectId, plan.id, includeDraftsInExport);
        setExportBundle(response.data);
        await navigator.clipboard.writeText(response.data.manifestMarkdown);
        showSuccess("Repositoryexport van de blauwdruk voorbereid en manifest gekopieerd.");
        return;
      }
      const bundle = createBlueprintRepoExportBundle(plan, { includeDrafts: includeDraftsInExport });
      setExportBundle(bundle);
      await navigator.clipboard.writeText(bundle.manifestMarkdown);
      showSuccess("Lokaal exportmanifest van de blauwdrukrepository voorbereid en gekopieerd.");
    } catch (error) {
      appLogger.error("Repositoryexport van de blauwdruk mislukt", error);
      const fallback = createBlueprintRepoExportBundle(plan, { includeDrafts: includeDraftsInExport });
      setExportBundle(fallback);
      await navigator.clipboard.writeText(fallback.manifestMarkdown);
      showSuccess("Backend-export mislukt; in plaats daarvan is het lokale exportmanifest gekopieerd.");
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
        showSuccess("Download van de repository-zip van de blauwdruk gestart.");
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
      showSuccess("De lokale modus kan de backend-zip niet maken; in plaats daarvan is de download van het manifest als markdown gestart.");
    } catch (error) {
      appLogger.error("Download van de repository-zip mislukt", error);
      showError("De repository-zip van de blauwdruk kon niet worden gedownload; bereid in plaats daarvan het exportmanifest voor.");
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
      showSuccess("Lokaal voorbeeld van knooppuntregeneratie gemaakt. In databasemodus wordt het opgeslagen als concept dat eerst beoordeeld moet worden.");
    } catch (error) {
      appLogger.error("Knooppunt opnieuw genereren mislukt", error);
      showError("Het opnieuw genereren van het blauwdrukknooppunt is mislukt; controleer de databasemodus en de opslag van de blauwdruk.");
    } finally {
      setIsRegeneratingSelected(false);
    }
  };

  const regenerateStaleNodes = async () => {
    const staleCount = plan.nodes.filter((node) => node.status === "stale").length;
    if (!staleCount) {
      showSuccess("Geen verouderde blauwdrukknooppunten om opnieuw te genereren.");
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
      showSuccess("Lokaal voorbeeld gemaakt voor het eerste verouderde knooppunt. Databasemodus is nodig om opnieuw gegenereerde concepten te maken die eerst beoordeeld worden.");
    } catch (error) {
      appLogger.error("Verouderde knooppunten opnieuw genereren mislukt", error);
      showError("Het opnieuw genereren van verouderde knooppunten is mislukt; controleer de databasemodus en de opslag van de blauwdruk.");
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
        showSuccess("Blauwdrukknooppunt gegenereerd, opgeslagen als documentatieconcept en ter beoordeling verstuurd.");
        return;
      }
      const preview = createBlueprintNodeRunPreview(plan, selectedNode);
      setNodeRun(preview);
      showSuccess("Lokaal conceptvoorbeeld van de blauwdruk gegenereerd; gegenereerde documenten moeten nog beoordeeld worden voordat ze als vastgestelde projectkennis gelden.");
    } catch (error) {
      appLogger.error("Opslaan van de knooppuntuitvoering mislukt", error);
      showError("De knooppuntuitvoering kon niet worden opgeslagen; het lokale voorbeeld blijft beschikbaar.");
      setNodeRun(createBlueprintNodeRunPreview(plan, selectedNode));
    } finally {
      setIsRunningNode(false);
    }
  };

  const copyDraft = async () => {
    if (!nodeRun) return;
    await navigator.clipboard.writeText(nodeRun.draftMarkdown);
    showSuccess("Blauwdrukconcept gekopieerd.");
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Blauwdruk"
        subtitle="Bouw een dynamische ontwerpdocumentatiegrafiek voor dit project voordat je documenten voor AI of Codex genereert."
      />

      <Card className="">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BrainCircuit size={18} />
            Dynamische documentatieblauwdruk
          </CardTitle>
          <CardDescription>
            V56 maakt van de Blauwdruk een zichtbare werkbank: een geleide startpagina, het volgende document genereren met één klik, batchgeneratie van rootdocumenten, een documentenbord, snelkoppelingen naar beoordelen en exporteren en duidelijkere voortgangsstatussen. Zo voelt de functie bruikbaar aan in plaats van verstopt in contracten.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-5">
            <div className="pb-tile p-3 md:col-span-2">
              <p className="text-xs text-muted-foreground">Herkend archetype</p>
              <p className="text-lg font-semibold">{plan.archetype.label}</p>
              <p className="mt-1 text-xs text-muted-foreground">{plan.archetype.summary}</p>
            </div>
            <div className="pb-tile p-3">
              <p className="text-xs text-muted-foreground">Voortgang van de blauwdruk</p>
              <p className="text-2xl font-semibold">{progressPercent}%</p>
              <p className="text-xs text-muted-foreground">{acceptedNodes}/{plan.totalNodes} geaccepteerd</p>
            </div>
            <div className="pb-tile p-3">
              <p className="text-xs text-muted-foreground">Beoordeling nodig</p>
              <p className="text-2xl font-semibold">{reviewNodes}</p>
              <p className="text-xs text-muted-foreground">{dependencyCoverage}% afhankelijkheden gereed</p>
            </div>
            <div className="pb-tile p-3">
              <p className="text-xs text-muted-foreground">Context / verouderd</p>
              <p className="text-2xl font-semibold">{contextCoverage}%</p>
              <p className="text-xs text-muted-foreground">{staleNodes} verouderd · {blockedNodes} geblokkeerd</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="w-full max-w-xs">
              <Select value={depth} onValueChange={(value) => setDepth(value as BlueprintDepth | "auto")}>
                <SelectTrigger>
                  <SelectValue placeholder="Diepgang van de blauwdruk" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto: {depthLabels[plan.archetype.recommendedDepth]}</SelectItem>
                  <SelectItem value="light">Licht: minimale werkbare blauwdruk</SelectItem>
                  <SelectItem value="standard">Standaard: gewone productdocumentatie</SelectItem>
                  <SelectItem value="deep">Diep: projectdocumentatie klaar voor AI en Codex</SelectItem>
                  <SelectItem value="full">Volledig: uitgebreide professionele documentatie</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Badge variant="outline">Root: {plan.documentRoot}</Badge>
            <Badge variant={plan.blockedNodes ? "destructive" : "default"}>{plan.status}</Badge>
            <Badge variant="secondary">{plan.clusters.length} clusters</Badge>
            <Badge variant="outline">{acceptedNodes} geaccepteerd</Badge>
            <Badge variant={staleNodes ? "destructive" : "outline"}>{staleNodes} verouderd</Badge>
            <Badge variant={projectBrainClientMode === "real" ? "default" : "outline"}>{projectBrainClientMode === "real" ? "database-backed" : "lokaal voorbeeld"}</Badge>
            {blueprintResource.isLoading ? <Badge variant="outline">laden</Badge> : null}
            {blueprintResource.error ? <Badge variant="destructive">backend-terugval</Badge> : null}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Dekking van geaccepteerde documentatie</span>
              <span>{acceptedNodes}/{plan.totalNodes} knooppunten</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progressPercent}%` }} />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles size={18} />
            Startpunt van de blauwdruk
          </CardTitle>
          <CardDescription>Zichtbare, klikbare voortgang: plan de documenten, genereer het volgende concept, beoordeel het, exporteer het repositorypakket en houd verouderde documenten actueel.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-5">
            {blueprintStages.map((stage) => (
              <div key={stage.title} className={stage.status === "active" ? "rounded-lg border border-primary bg-background p-3 shadow-sm" : "pb-tile p-3"}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{stage.title}</p>
                  <Badge variant={stage.status === "active" ? "default" : stage.status === "blocked" ? "destructive" : "outline"}>{stage.status}</Badge>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{stage.summary}</p>
                <p className="mt-3 text-xs font-medium">{stage.action}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button className="justify-start" onClick={generateNextReadyNode} disabled={isGeneratingNext || !nextReadyNode}>
              <Sparkles size={14} className="mr-2" />
              Volgend document genereren
            </Button>
            <Button variant="outline" className="justify-start" onClick={generateRootBatch} disabled={isGeneratingRootBatch || !rootRunnableNodes.length}>
              <UploadCloud size={14} className="mr-2" />
              Rootbatch genereren
            </Button>
            <Button variant="outline" className="justify-start" onClick={() => navigate(reviewPath)}>
              <ListChecks size={14} className="mr-2" />
              Documenten beoordelen
            </Button>
            <Button variant="outline" className="justify-start" onClick={downloadRepoZip}>
              <Download size={14} className="mr-2" />
              Repository-zip downloaden
            </Button>
            <Button variant="outline" className="justify-start" onClick={regenerateStaleNodes} disabled={isRegeneratingStale}>
              <RotateCcw size={14} className="mr-2" />
              Verouderde vernieuwen
            </Button>
          </div>

          <div className="grid gap-3 md:grid-cols-4 text-sm">
            <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Volgend document</p><p className="font-semibold">{nextReadyNode?.title ?? "None"}</p></div>
            <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Rootbatch klaar</p><p className="font-semibold">{rootRunnableNodes.length} documenten</p></div>
            <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Doel voor beoordelingen</p><button className="font-semibold underline-offset-4 hover:underline" onClick={() => navigate(reviewPath)}>{reviewNodes} wachten</button></div>
            <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Doel voor documentatie</p><button className="font-semibold underline-offset-4 hover:underline" onClick={() => navigate(docsPath)}>Documentatie openen</button></div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FolderTree size={18} />
                Documentatieclusters
              </CardTitle>
              <CardDescription>Elk cluster wordt onderdeel van de toekomstige documentatiekaart van de repository.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {plan.clusters.map((cluster) => (
                  <div
                    key={cluster.id}
                    className={selectedCluster === cluster.id ? "pb-tile p-3" : "pb-tile p-3"}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-medium">{cluster.label}</p>
                      <Badge variant="outline">{cluster.planned}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">Klaar of gepland: {cluster.ready}. Geblokkeerd: {cluster.blocked}.</p>
                    <p className="mt-2 truncate text-xs text-muted-foreground">{cluster.exportPaths[0]}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Tabs defaultValue="graph" className="space-y-4">
            <TabsList>
              <TabsTrigger value="graph">Grafiek</TabsTrigger>
              <TabsTrigger value="visual">Visuele kaart</TabsTrigger>
              <TabsTrigger value="documents">Documentenbord</TabsTrigger>
              <TabsTrigger value="export">Exportkaart</TabsTrigger>
              <TabsTrigger value="actions">Volgende acties</TabsTrigger>
            </TabsList>

            <TabsContent value="graph" className="space-y-3">
              <Card>
                <CardContent className="flex flex-col gap-3 pt-6 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="text-sm font-medium">Grafiekwerkbank</p>
                    <p className="text-xs text-muted-foreground">Toont {filteredNodes.length}/{plan.nodes.length} knooppunten. Filter op status of cluster en genereer daarna het gekozen knooppunt direct opnieuw.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as BlueprintNode["status"] | "all")}>
                      <SelectTrigger className="w-[160px]"><SelectValue placeholder="Status" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Alle statussen</SelectItem>
                        <SelectItem value="ready">Klaar</SelectItem>
                        <SelectItem value="pending">In afwachting</SelectItem>
                        <SelectItem value="needs_review">Beoordeling nodig</SelectItem>
                        <SelectItem value="accepted">Geaccepteerd</SelectItem>
                        <SelectItem value="stale">Verouderd</SelectItem>
                        <SelectItem value="blocked">Geblokkeerd</SelectItem>
                      </SelectContent>
                    </Select>
                    <Select value={clusterFilter} onValueChange={setClusterFilter}>
                      <SelectTrigger className="w-[180px]"><SelectValue placeholder="Cluster" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Alle clusters</SelectItem>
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
                      <div className="pb-tile p-3 text-sm">
                        <p className="text-xs font-medium text-muted-foreground">Afhankelijk van</p>
                        <p>{node.dependencyTitles.length ? node.dependencyTitles.join(" → ") : "Eerste domino / rootdocument"}</p>
                      </div>
                      <div className="pb-tile p-3 text-sm">
                        <p className="text-xs font-medium text-muted-foreground">Exportpad</p>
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
                    Visuele blauwdrukkaart
                  </CardTitle>
                  <CardDescription>Een compacte afhankelijkheidsbaan: rootdocumenten ontgrendelen de documenten voor product, architectuur, implementatie en kwaliteit die erop volgen.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {plan.nodes.map((node) => {
                    const downstreamCount = plan.nodes.filter((candidate) => candidate.dependsOn.includes(node.id)).length;
                    return (
                      <div key={node.id} className={node.id === selectedNode?.id ? "pb-tile p-3" : "pb-tile p-3"}>
                        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                          <div className="flex items-start gap-3">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold">{node.generationOrder}</div>
                            <div>
                              <button className="text-left font-medium hover:underline" onClick={() => setSelectedNodeId(node.id)}>{node.title}</button>
                              <p className="text-xs text-muted-foreground">{node.dependsOn.length ? `Afhankelijk van ${node.dependsOn.join(", ")}` : "Root-domino"} · ontgrendelt {downstreamCount}</p>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2 md:justify-end">
                            <Badge variant={statusVariant(node.status)}>{node.status}</Badge>
                            <Badge variant="outline">{node.cluster}</Badge>
                            {node.id === selectedNode?.id ? <Badge variant="secondary">geselecteerd</Badge> : null}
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
                    Documentenbord van de blauwdruk
                  </CardTitle>
                  <CardDescription>Elk gepland ontwerpdocument is nu zichtbaar als werk, niet alleen als grafiekmetadata. Gebruik dit bord om documenten te genereren, beoordelen, opnieuw te genereren en te exporteren.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {filteredNodes.map((node) => {
                      const isActionable = node.status === "ready" || node.status === "pending" || node.status === "stale";
                      return (
                        <div key={node.id} className={node.id === selectedNode?.id ? "pb-tile p-3" : "pb-tile p-3"}>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold">{node.title}</p>
                              <p className="mt-1 text-xs text-muted-foreground">{node.outputPath}</p>
                            </div>
                            <Badge variant={statusVariant(node.status)}>{node.status}</Badge>
                          </div>
                          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                            <div className="pb-tile p-2"><p className="text-muted-foreground">Cluster</p><p className="font-medium">{node.cluster}</p></div>
                            <div className="pb-tile p-2"><p className="text-muted-foreground">Context</p><p className="font-medium">{node.contextSelection.selectedContextPackIds.length} pakketten</p></div>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <Button size="sm" variant="outline" onClick={() => setSelectedNodeId(node.id)}>Bekijken</Button>
                            <Button size="sm" disabled={!isActionable || isRunningNode} onClick={async () => { await generateNode(node, `${node.title} gegenereerd en ter beoordeling verstuurd.`); }}>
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
                    Documentatiemanifest voor de repository
                  </CardTitle>
                  <CardDescription>Dit is de toekomstige mapstructuur die later als bestanden of zip kan worden geëxporteerd.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Textarea className="min-h-[320px] font-mono text-xs" value={exportBundle?.manifestMarkdown ?? indexMarkdown} readOnly />
                  <div className={includeDraftsInExport ? "rounded-md border border-warning/30 bg-warning/10 p-3" : "pb-tile p-3"}>
                    <div className="flex items-start gap-2">
                      <ShieldCheck size={16} className="mt-0.5" />
                      <div>
                        <p className="text-sm font-medium">Exportveiligheid</p>
                        <p className="text-sm text-muted-foreground">{exportRiskLevel}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{exportableNodes} exporteerbare knooppunten · {acceptedNodes} geaccepteerd · {reviewNodes} in beoordeling · {staleNodes} verouderd.</p>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button onClick={copyExportManifest}>Planningsmanifest kopiëren</Button>
                    <Button onClick={prepareRepoExport}>
                      <Download size={14} className="mr-2" />
                      Repositoryexport voorbereiden
                    </Button>
                    <Button variant="outline" onClick={downloadRepoZip}>
                      <Download size={14} className="mr-2" />
                      Repository-zip downloaden
                    </Button>
                    <Button variant={includeDraftsInExport ? "default" : "outline"} onClick={() => setIncludeDraftsInExport((value) => !value)}>
                      {includeDraftsInExport ? "Inclusief concepten" : "Alleen geaccepteerd"}
                    </Button>
                  </div>
                  {exportBundle ? (
                    <div className="grid gap-2 md:grid-cols-4">
                      <div className="pb-tile p-3 text-sm"><p className="text-xs text-muted-foreground">Bestanden</p><p className="text-lg font-semibold">{exportBundle.files.length}</p></div>
                      <div className="pb-tile p-3 text-sm"><p className="text-xs text-muted-foreground">Geaccepteerd</p><p className="text-lg font-semibold">{exportBundle.acceptedCount}</p></div>
                      <div className="pb-tile p-3 text-sm"><p className="text-xs text-muted-foreground">Concepten</p><p className="text-lg font-semibold">{exportBundle.draftCount}</p></div>
                      <div className="pb-tile p-3 text-sm"><p className="text-xs text-muted-foreground">Overgeslagen</p><p className="text-lg font-semibold">{exportBundle.skippedCount}</p></div>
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
                    Aanbevolen volgende acties
                  </CardTitle>
                  <CardDescription>De Blauwdruk blijft afhankelijk van beoordeling; deze ronde maakt niet ongemerkt vastgestelde projectkennis aan.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {plan.recommendedNextActions.map((action) => (
                    <div key={action} className="pb-tile flex gap-3 p-3 text-sm">
                      <CheckCircle2 size={16} className="mt-0.5 text-primary" />
                      <p>{action}</p>
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button onClick={generateNextReadyNode} disabled={isGeneratingNext || !nextReadyNode}>
                      <Sparkles size={14} className="mr-2" />
                      Volgend klaar document genereren
                    </Button>
                    <Button variant="outline" onClick={generateRootBatch} disabled={isGeneratingRootBatch || !rootRunnableNodes.length}>
                      <UploadCloud size={14} className="mr-2" />
                      Rootbatch genereren
                    </Button>
                    <Button onClick={queuePreview} disabled={isRunningNode}>
                      <Sparkles size={14} className="mr-2" />
                      {projectBrainClientMode === "real" ? "Geselecteerde genereren en ter beoordeling sturen" : "Geselecteerd concept bekijken"}
                    </Button>
                    <Button variant="outline" onClick={regenerateStaleNodes} disabled={isRegeneratingStale}>
                      <UploadCloud size={14} className="mr-2" />
                      Verouderde knooppunten opnieuw genereren
                    </Button>
                    <Button variant="outline" onClick={regenerateSelectedNode} disabled={isRegeneratingSelected || !selectedNode}>
                      <RotateCcw size={14} className="mr-2" />
                      Geselecteerd knooppunt opnieuw genereren
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => selectedNode && navigate(`/projects/${project.id}/brainstorm?scope=documentation&mode=structure&targetEntityType=blueprintNode&targetEntityId=${selectedNode.id}&title=${encodeURIComponent(selectedNode.title)}&prompt=${encodeURIComponent(selectedNode.purpose)}`)}
                      disabled={!selectedNode}
                    >
                      <BrainCircuit size={14} className="mr-2" />
                      Geselecteerd knooppunt brainstormen
                    </Button>
                    <Button variant="outline" onClick={copyExportManifest}>Manifest kopiëren</Button>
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
                Knooppuntcontract
              </CardTitle>
              <CardDescription>Elk documentknooppunt is een klein contract, geen vage eenmalige prompt.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {selectedNode ? (
                <>
                  <div>
                    <p className="font-semibold">{selectedNode.title}</p>
                    <p className="text-sm text-muted-foreground">{valueLabel(selectedNode.kind)} · volgorde {selectedNode.generationOrder}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="pb-tile p-2">
                      <p className="text-xs text-muted-foreground">Status</p>
                      <Badge variant={statusVariant(selectedNode.status)}>{selectedNode.status}</Badge>
                    </div>
                    <div className="pb-tile p-2">
                      <p className="text-xs text-muted-foreground">Diepgang</p>
                      <p>{depthLabels[selectedNode.requiredDepth]}</p>
                    </div>
                    <div className="pb-tile p-2">
                      <p className="text-xs text-muted-foreground">Primaire context</p>
                      <p className="truncate">{selectedNode.contextSelection.primaryContextPackId ?? "none"}</p>
                    </div>
                    <div className="pb-tile p-2">
                      <p className="text-xs text-muted-foreground">Gekozen pakketten</p>
                      <p>{selectedNode.contextSelection.selectedContextPackIds.length}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={queuePreview} disabled={isRunningNode}>
                      <Sparkles size={14} className="mr-2" />
                      Concept genereren
                    </Button>
                    <Button size="sm" variant="outline" onClick={regenerateSelectedNode} disabled={isRegeneratingSelected}>
                      <RotateCcw size={14} className="mr-2" />
                      Dit knooppunt opnieuw genereren
                    </Button>
                  </div>

                  {impactReport ? (
                    <div className="pb-tile p-3 text-sm">
                      <p className="text-xs font-medium text-muted-foreground">Impact van veroudering</p>
                      <p>{impactReport.summary}</p>
                      {impactReport.affectedExportPaths.length ? (
                        <p className="mt-1 text-xs text-muted-foreground">{impactReport.affectedExportPaths.slice(0, 3).join(", ")}{impactReport.affectedExportPaths.length > 3 ? " …" : ""}</p>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="space-y-2">
                    <p className="text-sm font-medium flex items-center gap-2"><Layers3 size={14} /> Vereiste context</p>
                    <div className="flex flex-wrap gap-2">
                      {selectedNode.requiredContext.map((entry) => <Badge key={entry} variant="outline">{entry}</Badge>)}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-medium flex items-center gap-2"><TriangleAlert size={14} /> Kwaliteitscontroles</p>
                    <ul className="list-disc space-y-1 pl-4 text-sm text-muted-foreground">
                      {selectedNode.qualityChecks.map((entry) => <li key={entry}>{entry}</li>)}
                    </ul>
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-medium flex items-center gap-2"><GitBranch size={14} /> Levert op</p>
                    <ul className="list-disc space-y-1 pl-4 text-sm text-muted-foreground">
                      {selectedNode.produces.map((entry) => <li key={entry}>{entry}</li>)}
                    </ul>
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-medium flex items-center gap-2"><FileText size={14} /> Promptvoorbeeld</p>
                    <Textarea className="min-h-[220px] font-mono text-xs" value={selectedNode.promptPreview} readOnly />
                  </div>

                  {nodeRun ? (
                    <div className="pb-tile space-y-3 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium flex items-center gap-2"><UploadCloud size={14} /> Laatste knooppuntuitvoering</p>
                        <Badge variant="secondary">{nodeRun.status}</Badge>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="pb-tile p-2">
                          <p className="text-muted-foreground">Kwaliteitsscore</p>
                          <p className="font-semibold">{nodeRun.qualityReport.score}</p>
                        </div>
                        <div className="pb-tile p-2">
                          <p className="text-muted-foreground">Beoordelingsitem</p>
                          <p className="truncate font-semibold">{nodeRun.reviewItemId ?? "alleen voorbeeld"}</p>
                        </div>
                      </div>
                      <Textarea className="min-h-[240px] font-mono text-xs" value={nodeRun.draftMarkdown} readOnly />
                      <Button variant="outline" onClick={copyDraft}>Gegenereerd concept kopiëren</Button>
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
