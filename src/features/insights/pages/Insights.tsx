"use client";

import { labRoutesAvailable } from "@/shared/lib/labRoutes";
import { Link, useParams } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from "recharts";
import { Download, FileText, Gauge, ListChecks, Radar, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useProject } from "@/shared/contexts/ProjectContext";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { getDocumentationItemsForProject, getOperatingLogForProject, getReviewQueueItemsForProject } from "@/shared/lib/projectbrainSelectors";
import { isRealProjectDataMode } from "@/shared/contexts/useProjectDataSource";
import {
  useProjectChecksData,
  useProjectDocumentationItemsData,
  useProjectEvidenceData,
  useProjectKnowledgeData,
  useProjectMemoryRulesData,
  useProjectOperatingLogData,
  useProjectRelationshipsData,
  useProjectReviewQueueData,
  useProjectSnapshotsData,
} from "@/shared/hooks/useProjectData";
import { createRcAuditReport, createRcMarkdownReport } from "@/shared/lib/rcAudit";
import { showError, showSuccess } from "@/utils/toast";

type InsightCard = {
  title: string;
  value: string;
  detail: string;
  link: string;
  source: string;
  confidence: number;
  approvalState: "pending" | "approved" | "rejected" | "blocked";
};

const trustBadge = (state: "pending" | "approved" | "rejected" | "blocked") => {
  if (state === "approved") return "default";
  if (state === "rejected") return "destructive";
  if (state === "blocked") return "outline";
  return "secondary";
};

const downloadTextFile = (filename: string, content: string) => {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

const copyText = async (content: string, success: string) => {
  try {
    await navigator.clipboard.writeText(content);
    showSuccess(success);
  } catch {
    showError("Klembord is niet beschikbaar. Gebruik in plaats daarvan exporteren.");
  }
};

const gateVariant = (status: "pass" | "warn" | "fail") =>
  status === "pass" ? "default" : status === "fail" ? "destructive" : "secondary";

const Insights = () => {
  const { projectId } = useParams();
  const { projects, checks: localChecks, knowledge: localKnowledge, snapshots: localSnapshots, relationships: localRelationships, evidence: localEvidence } = useProject();
  const liveChecks = useProjectChecksData(projectId);
  const liveKnowledge = useProjectKnowledgeData(projectId);
  const liveSnapshots = useProjectSnapshotsData(projectId);
  const liveRelationships = useProjectRelationshipsData(projectId);
  const liveEvidence = useProjectEvidenceData(projectId);
  const liveDocumentation = useProjectDocumentationItemsData(projectId);
  const liveReviews = useProjectReviewQueueData(projectId);
  const liveMemoryRules = useProjectMemoryRulesData(projectId);
  const liveOperatingLog = useProjectOperatingLogData(projectId);
  const project = projects.find((item) => item.id === projectId);
  if (!project) return <ProjectRouteFallback projectId={projectId} />;

  const allFeatures = project.featureGroups.flatMap((group) => group.features);
  const checks = isRealProjectDataMode ? liveChecks.data ?? [] : localChecks;
  const knowledge = isRealProjectDataMode ? liveKnowledge.data ?? [] : localKnowledge;
  const snapshots = isRealProjectDataMode ? liveSnapshots.data ?? [] : localSnapshots;
  const relationships = isRealProjectDataMode ? liveRelationships.data ?? [] : localRelationships;
  const evidence = isRealProjectDataMode ? liveEvidence.data ?? [] : localEvidence;
  const memoryRules = isRealProjectDataMode ? liveMemoryRules.data ?? [] : project.memoryRules;
  const reviewItems = isRealProjectDataMode
    ? liveReviews.data ?? []
    : [...(project.starterReviewItems ?? []), ...getReviewQueueItemsForProject(project.id)];
  const docs = isRealProjectDataMode
    ? liveDocumentation.data ?? []
    : [...(project.starterDocumentationItems ?? []), ...getDocumentationItemsForProject(project.id)];
  const operatingLog = isRealProjectDataMode
    ? liveOperatingLog.data ?? []
    : [...(project.starterOperatingLog ?? []), ...getOperatingLogForProject(project.id)];
  const openChecks = checks.filter((check) => check.status !== "resolved");
  const staleMemoryRules = memoryRules.filter((rule) => rule.status === "Pending").length;
  const conflictRelations = relationships.filter((relationship) => relationship.type === "conflicts_with").length;
  const verifiedFeatures = allFeatures.filter((feature) => feature.lifecycle === "verified" || feature.status === "Done").length;
  const featureEvidenceMissing = allFeatures.filter((feature) => feature.codeEvidence.length === 0).length;
  const approvedDocs = docs.filter((doc) => doc.approvalState === "approved" || doc.status === "current").length;
  const pendingReview = reviewItems.filter((item) => item.attribution.approvalState !== "approved" && item.attribution.approvalState !== "rejected").length;
  const initiativeLinkedFeatures = allFeatures.filter((feature) => Boolean(feature.initiativeId)).length;
  const rcReport = createRcAuditReport(project);
  const rcMarkdown = createRcMarkdownReport(rcReport, project.name);

  const cards: InsightCard[] = [
    {
      title: "Hiaten in dekking",
      value: `${featureEvidenceMissing} ${featureEvidenceMissing === 1 ? "functie" : "functies"}`,
      detail: "Functies zonder gekoppeld codebewijs.",
      link: `/projects/${project.id}/features`,
      source: "scan van functiedekking",
      confidence: 84,
      approvalState: "approved",
    },
    {
      title: "Hiaten in controle",
      value: `${openChecks.length} open controles`,
      detail: "Openstaande controles moeten nog beoordeeld en opgenomen worden.",
      link: labRoutesAvailable ? `/projects/${project.id}/checks` : `/projects/${project.id}/findings`,
      source: "controlepijplijn",
      confidence: 90,
      approvalState: "pending",
    },
    {
      title: "Verouderd geheugen",
      value: `${staleMemoryRules} verouderde ${staleMemoryRules === 1 ? "regel" : "regels"}`,
      detail: "Regels zonder geverifieerde status.",
      link: `/projects/${project.id}/memory`,
      source: "scan van geheugenstatus",
      confidence: 76,
      approvalState: "pending",
    },
    {
      title: "Conflicten",
      value: `${conflictRelations} ${conflictRelations === 1 ? "conflictkoppeling" : "conflictkoppelingen"}`,
      detail: "Conflicterende relaties gevonden in de structuur.",
      link: `/projects/${project.id}/relationships`,
      source: "relatieanalyse",
      confidence: 88,
      approvalState: "approved",
    },
    {
      title: "Beoordelingsdruk",
      value: `${pendingReview} ${pendingReview === 1 ? "item" : "items"}`,
      detail: "Kandidaten die wachten voordat ze vastgestelde projectkennis kunnen worden.",
      link: `/projects/${project.id}/review-queue`,
      source: "beoordelingen",
      confidence: 91,
      approvalState: pendingReview > 0 ? "pending" : "approved",
    },
    {
      title: "Uitvoering van opdrachten",
      value: `${initiativeLinkedFeatures} ${initiativeLinkedFeatures === 1 ? "functie" : "functies"}`,
      detail: "Functies die al aan roadmap-opdrachten gekoppeld zijn.",
      link: `/projects/${project.id}/initiatives`,
      source: "roadmap-analyse",
      confidence: 86,
      approvalState: "approved",
    },
  ];

  const coverageData = [
    { name: "Functies", current: verifiedFeatures, remaining: Math.max(0, allFeatures.length - verifiedFeatures) },
    { name: "Documenten", current: approvedDocs, remaining: Math.max(0, docs.length - approvedDocs) },
    { name: "Beoordeling", current: Math.max(0, reviewItems.length - pendingReview), remaining: pendingReview },
    { name: "Bewijs", current: evidence.length, remaining: featureEvidenceMissing },
  ];

  const reviewData = [
    { name: "Geaccepteerd", value: reviewItems.filter((item) => item.attribution.approvalState === "approved").length },
    { name: "Afgewezen", value: reviewItems.filter((item) => item.attribution.approvalState === "rejected").length },
    { name: "In afwachting", value: pendingReview },
  ].filter((item) => item.value > 0);

  const readinessTrend = rcReport.sections.map((section, index) => ({
    name: section.area.replace("Technische kwaliteit", "Tech").replace("Verwerking van resultaten", "Results"),
    score: section.score,
    target: section.target,
    order: index + 1,
  }));

  const reportSummary = [
    `RC-score: ${rcReport.overallScore}/100`,
    `Verdict: ${rcReport.rcVerdict}`,
    `Functiedekking: ${verifiedFeatures}/${allFeatures.length}`,
    `Goedgekeurde of actuele documenten: ${approvedDocs}/${docs.length}`,
    `In afwachting van beoordeling: ${pendingReview}`,
    `Open controles: ${openChecks.length}`,
    `Logboekitems: ${operatingLog.length}`,
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Inzichten en rapporten"
        subtitle="Inzichten over de release candidate, grafieken, bewijs en exporteerbare rapportage voor de hele projectflow."
        actions={
          <div className="flex flex-wrap gap-2 sm:justify-end">
            <Button variant="outline" size="sm" className="gap-2" onClick={() => copyText(rcMarkdown, "RC-rapport gekopieerd") }>
              <FileText size={14} /> RC-rapport kopiëren
            </Button>
            <Button size="sm" className="gap-2" onClick={() => downloadTextFile(`${project.id}-rc-report.md`, rcMarkdown)}>
              <Download size={14} /> Rapport exporteren
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="">
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">RC-score</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-semibold">{rcReport.overallScore}/100</p><p className="text-xs text-muted-foreground">{rcReport.rcVerdict}</p></CardContent>
        </Card>
        <Card className="">
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Dekking van de flow</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-semibold">{Math.round(((verifiedFeatures + approvedDocs) / Math.max(1, allFeatures.length + docs.length)) * 100)}%</p><p className="text-xs text-muted-foreground">functies + documenten</p></CardContent>
        </Card>
        <Card className="bg-warning/10">
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Beoordelingsdruk</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-semibold">{pendingReview}</p><p className="text-xs text-muted-foreground">openstaande kandidaten</p></CardContent>
        </Card>
        <Card className="">
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Rapportstatus</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-semibold">{rcReport.reportHealth.filter((item) => item.value >= item.target).length}/{rcReport.reportHealth.length}</p><p className="text-xs text-muted-foreground">signalen boven doel</p></CardContent>
        </Card>
      </div>

      <Tabs defaultValue="overview" className="space-y-6">
        <TabsList className="flex h-auto flex-wrap justify-start">
          <TabsTrigger value="overview">Overzicht</TabsTrigger>
          <TabsTrigger value="charts">Grafieken</TabsTrigger>
          <TabsTrigger value="rc">RC-rapport</TabsTrigger>
          <TabsTrigger value="evidence">Bewijs</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {cards.map((card) => (
              <Card key={card.title}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-muted-foreground">{card.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-semibold">{card.value}</p>
                  <p className="text-sm text-muted-foreground mt-1">{card.detail}</p>
                  <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                    <p>Bron: {card.source}</p>
                    <p>Zekerheid: {card.confidence}%</p>
                    <div className="flex items-center gap-2">
                      <span>Goedkeuring:</span>
                      <Badge variant={trustBadge(card.approvalState)}>{card.approvalState}</Badge>
                    </div>
                  </div>
                  <Link to={card.link} className="text-xs underline mt-3 inline-block">
                    Openen in context
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="charts" className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Gauge size={18} /> Dekking per type artefact</CardTitle>
                <CardDescription>Toont wat al gecontroleerd of goedgekeurd is en wat nog aandacht nodig heeft.</CardDescription>
              </CardHeader>
              <CardContent className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={coverageData} margin={{ top: 10, right: 16, bottom: 0, left: -20 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="current" stackId="a" fill="hsl(var(--primary))" name="Actueel" />
                    <Bar dataKey="remaining" stackId="a" fill="hsl(var(--muted-foreground))" name="Resterend" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><ListChecks size={18} /> Verdeling van beoordelingen</CardTitle>
                <CardDescription>Beoordelingsdruk over geaccepteerde, afgewezen en openstaande kandidaten.</CardDescription>
              </CardHeader>
              <CardContent className="h-80">
                {reviewData.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Tooltip />
                      <Pie data={reviewData} dataKey="value" nameKey="name" innerRadius={54} outerRadius={96} label>
                        {reviewData.map((entry, index) => (
                          <Cell key={entry.name} fill={["hsl(var(--primary))", "hsl(var(--destructive))", "hsl(var(--muted-foreground))"][index % 3]} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState title="Nog geen beoordelingsgegevens" description="Leg kandidaten vast of genereer ze om de beoordelingsdruk te meten." />
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Radar size={18} /> RC-gereedheid per gebied</CardTitle>
              <CardDescription>Vergelijkt de huidige scores per gebied met de doeldrempels voor de RC.</CardDescription>
            </CardHeader>
            <CardContent className="h-96">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={readinessTrend} margin={{ top: 10, right: 16, bottom: 0, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" interval={0} angle={-20} textAnchor="end" height={80} />
                  <YAxis domain={[60, 100]} />
                  <Tooltip />
                  <Line type="monotone" dataKey="score" stroke="hsl(var(--primary))" strokeWidth={2} name="Score" />
                  <Line type="monotone" dataKey="target" stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" name="Target" />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="rc" className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <Card className="xl:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><ShieldCheck size={18} /> Audit van de release candidate per gebied</CardTitle>
                <CardDescription>Ontwerpgevoel, bruikbaarheid, flow, robuustheid, rapportage, grafieken en technische kwaliteit worden apart beoordeeld.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {rcReport.sections.map((section) => (
                  <div key={section.area} className="pb-tile p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold">{section.area}</p>
                      <Badge variant={section.score >= section.target ? "default" : "secondary"}>{section.score}/{section.target}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{section.verdict}</p>
                    <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-2 text-xs text-muted-foreground">
                      <p><span className="font-medium text-foreground">Sterkte:</span> {section.strengths[0]}</p>
                      <p><span className="font-medium text-foreground">Risico:</span> {section.risks[0]}</p>
                      <p><span className="font-medium text-foreground">V76:</span> {section.fixesApplied[0]}</p>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>RC-poorten</CardTitle>
                <CardDescription>Wat blokkeert of waarschuwt vóór de definitieve goedkeuring van de release.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {rcReport.releaseGates.map((gate) => (
                  <div key={gate.label} className="pb-tile p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold">{gate.label}</p>
                      <Badge variant={gateVariant(gate.status)}>{gate.status}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{gate.detail}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Exporteerbare RC-samenvatting</CardTitle>
              <CardDescription>Kopieer dit naar een releasenote, QA-ticket of overdracht.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="pb-tile p-3 text-sm">
                {reportSummary.map((line) => <p key={line}>{line}</p>)}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => copyText(rcMarkdown, "RC-rapport gekopieerd")}>Volledig rapport kopiëren</Button>
                <Button size="sm" variant="outline" onClick={() => downloadTextFile(`${project.id}-rc-report.md`, rcMarkdown)}>Markdown downloaden</Button>
                <Button size="sm" variant="outline" asChild><Link to={`/projects/${project.id}/audit`}>Audit openen</Link></Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="evidence" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Signalen op basis van kennis</CardTitle>
              <CardDescription>Koppel inzichten aan architectuur, controles en geheugencontext.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {knowledge.filter((item) => item.projectId === project.id).slice(0, 6).map((entry) => (
                <Card key={entry.id} className="p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{entry.title}</p>
                    <Badge variant="outline">{entry.category}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{entry.summary}</p>
                  <div className="text-xs text-muted-foreground mt-1">
                    Bron: {entry.source} • Zekerheid: {entry.confidence} • Laatst bijgewerkt {entry.lastUpdated}
                  </div>
                </Card>
              ))}
              {knowledge.filter((item) => item.projectId === project.id).length === 0 && (
                <EmptyState title="Nog geen kennissignalen" description="Voeg kennisitems toe of keur beoordeelde documentatie goed om het rapport te versterken." />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Bewijs binnen bereik</CardTitle>
              <CardDescription>Bewijskoppelingen houden rapporten onderbouwd in plaats van speculatief.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {evidence.slice(0, 5).map((item) => (
                <div key={item.id} className="pb-tile p-2 text-sm">
                  <p className="font-semibold">{item.linkedEntity.label}</p>
                  <p className="text-xs text-muted-foreground">
                    Type: {item.type} • Bron: {item.source} • Zekerheid: {item.confidence}%
                  </p>
                  {item.route && <Link className="text-xs underline" to={item.route}>Gekoppeld doel openen</Link>}
                </div>
              ))}
              {evidence.length === 0 && (
                <EmptyState title="Nog geen bewijs" description="Koppel code, documenten of beoordelingsbewijs voordat dit rapport als releasewaardig kan gelden." />
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Insights;
