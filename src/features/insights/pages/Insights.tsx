"use client";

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
    showError("Clipboard is unavailable. Use export instead.");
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
      title: "Coverage gaps",
      value: `${featureEvidenceMissing} feature(s)`,
      detail: "Features with no code evidence mapped.",
      link: `/projects/${project.id}/features`,
      source: "feature coverage scan",
      confidence: 84,
      approvalState: "approved",
    },
    {
      title: "Verification gaps",
      value: `${openChecks.length} open checks`,
      detail: "Pending checks still need review and inclusion.",
      link: `/projects/${project.id}/checks`,
      source: "checks pipeline",
      confidence: 90,
      approvalState: "pending",
    },
    {
      title: "Stale memory",
      value: `${staleMemoryRules} stale rule(s)`,
      detail: "Rules without verified state.",
      link: `/projects/${project.id}/memory`,
      source: "memory state scan",
      confidence: 76,
      approvalState: "pending",
    },
    {
      title: "Conflicts",
      value: `${conflictRelations} conflict link(s)`,
      detail: "Conflict relationships found in topology.",
      link: `/projects/${project.id}/relationships`,
      source: "relationship analyzer",
      confidence: 88,
      approvalState: "approved",
    },
    {
      title: "Review pressure",
      value: `${pendingReview} item(s)`,
      detail: "Candidates waiting before they can become truth.",
      link: `/projects/${project.id}/review-queue`,
      source: "review queue",
      confidence: 91,
      approvalState: pendingReview > 0 ? "pending" : "approved",
    },
    {
      title: "Initiative execution",
      value: `${initiativeLinkedFeatures} feature(s)`,
      detail: "Features already linked to roadmap initiatives.",
      link: `/projects/${project.id}/initiatives`,
      source: "roadmap analyzer",
      confidence: 86,
      approvalState: "approved",
    },
  ];

  const coverageData = [
    { name: "Features", current: verifiedFeatures, remaining: Math.max(0, allFeatures.length - verifiedFeatures) },
    { name: "Docs", current: approvedDocs, remaining: Math.max(0, docs.length - approvedDocs) },
    { name: "Review", current: Math.max(0, reviewItems.length - pendingReview), remaining: pendingReview },
    { name: "Evidence", current: evidence.length, remaining: featureEvidenceMissing },
  ];

  const reviewData = [
    { name: "Accepted", value: reviewItems.filter((item) => item.attribution.approvalState === "approved").length },
    { name: "Rejected", value: reviewItems.filter((item) => item.attribution.approvalState === "rejected").length },
    { name: "Pending", value: pendingReview },
  ].filter((item) => item.value > 0);

  const readinessTrend = rcReport.sections.map((section, index) => ({
    name: section.area.replace("Technical quality", "Tech").replace("Result processing", "Results"),
    score: section.score,
    target: section.target,
    order: index + 1,
  }));

  const reportSummary = [
    `RC score: ${rcReport.overallScore}/100`,
    `Verdict: ${rcReport.rcVerdict}`,
    `Feature coverage: ${verifiedFeatures}/${allFeatures.length}`,
    `Approved/current docs: ${approvedDocs}/${docs.length}`,
    `Pending review: ${pendingReview}`,
    `Open checks: ${openChecks.length}`,
    `Operating log entries: ${operatingLog.length}`,
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Insights & Reports"
        subtitle="Release-candidate intelligence, charts, evidence and exportable reporting for the whole project flow."
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" size="sm" className="gap-2" onClick={() => copyText(rcMarkdown, "RC report copied") }>
              <FileText size={14} /> Copy RC report
            </Button>
            <Button size="sm" className="gap-2" onClick={() => downloadTextFile(`${project.id}-rc-report.md`, rcMarkdown)}>
              <Download size={14} /> Export report
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="border-l-4 border-l-primary">
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">RC score</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-semibold">{rcReport.overallScore}/100</p><p className="text-xs text-muted-foreground">{rcReport.rcVerdict}</p></CardContent>
        </Card>
        <Card className="border-l-4 border-l-emerald-500">
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Flow coverage</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-semibold">{Math.round(((verifiedFeatures + approvedDocs) / Math.max(1, allFeatures.length + docs.length)) * 100)}%</p><p className="text-xs text-muted-foreground">features + docs</p></CardContent>
        </Card>
        <Card className="border-l-4 border-l-amber-500">
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Review pressure</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-semibold">{pendingReview}</p><p className="text-xs text-muted-foreground">pending candidates</p></CardContent>
        </Card>
        <Card className="border-l-4 border-l-sky-500">
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Report health</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-semibold">{rcReport.reportHealth.filter((item) => item.value >= item.target).length}/{rcReport.reportHealth.length}</p><p className="text-xs text-muted-foreground">signals above target</p></CardContent>
        </Card>
      </div>

      <Tabs defaultValue="overview" className="space-y-6">
        <TabsList className="flex h-auto flex-wrap justify-start">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="charts">Charts</TabsTrigger>
          <TabsTrigger value="rc">RC Report</TabsTrigger>
          <TabsTrigger value="evidence">Evidence</TabsTrigger>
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
                    <p>Source: {card.source}</p>
                    <p>Confidence: {card.confidence}%</p>
                    <div className="flex items-center gap-2">
                      <span>Approval:</span>
                      <Badge variant={trustBadge(card.approvalState)}>{card.approvalState}</Badge>
                    </div>
                  </div>
                  <Link to={card.link} className="text-xs underline mt-3 inline-block">
                    Open in context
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
                <CardTitle className="flex items-center gap-2"><Gauge size={18} /> Coverage by artifact type</CardTitle>
                <CardDescription>Shows what is already verified/approved versus what still needs attention.</CardDescription>
              </CardHeader>
              <CardContent className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={coverageData} margin={{ top: 10, right: 16, bottom: 0, left: -20 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="current" stackId="a" fill="hsl(var(--primary))" name="Current" />
                    <Bar dataKey="remaining" stackId="a" fill="hsl(var(--muted-foreground))" name="Remaining" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><ListChecks size={18} /> Review distribution</CardTitle>
                <CardDescription>Review pressure across accepted, rejected and pending candidates.</CardDescription>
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
                  <EmptyState title="No review data yet" description="Capture or generate candidates to start measuring review pressure." />
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Radar size={18} /> RC readiness by area</CardTitle>
              <CardDescription>Compares current area scores with target RC thresholds.</CardDescription>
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
                <CardTitle className="flex items-center gap-2"><ShieldCheck size={18} /> Release-candidate area audit</CardTitle>
                <CardDescription>Design feel, usability, flow, robustness, reporting, charts and technical quality reviewed separately.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {rcReport.sections.map((section) => (
                  <div key={section.area} className="rounded-md border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold">{section.area}</p>
                      <Badge variant={section.score >= section.target ? "default" : "secondary"}>{section.score}/{section.target}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{section.verdict}</p>
                    <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-2 text-xs text-muted-foreground">
                      <p><span className="font-medium text-foreground">Strength:</span> {section.strengths[0]}</p>
                      <p><span className="font-medium text-foreground">Risk:</span> {section.risks[0]}</p>
                      <p><span className="font-medium text-foreground">V76:</span> {section.fixesApplied[0]}</p>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>RC gates</CardTitle>
                <CardDescription>What blocks or warns before final release sign-off.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {rcReport.releaseGates.map((gate) => (
                  <div key={gate.label} className="rounded-md border p-3">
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
              <CardTitle>Exportable RC summary</CardTitle>
              <CardDescription>Copy this to a release note, QA ticket or handoff.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="rounded-md border bg-muted/30 p-3 text-sm">
                {reportSummary.map((line) => <p key={line}>{line}</p>)}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => copyText(rcMarkdown, "RC report copied")}>Copy full report</Button>
                <Button size="sm" variant="outline" onClick={() => downloadTextFile(`${project.id}-rc-report.md`, rcMarkdown)}>Download markdown</Button>
                <Button size="sm" variant="outline" asChild><Link to={`/projects/${project.id}/audit`}>Open Audit Center</Link></Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="evidence" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Knowledge-backed signals</CardTitle>
              <CardDescription>Connect insights to architecture, checks and memory context.</CardDescription>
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
                    Source: {entry.source} • Confidence: {entry.confidence} • Last updated {entry.lastUpdated}
                  </div>
                </Card>
              ))}
              {knowledge.filter((item) => item.projectId === project.id).length === 0 && (
                <EmptyState title="No knowledge signals yet" description="Add knowledge items or accept reviewed documentation to strengthen the report." />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Evidence in scope</CardTitle>
              <CardDescription>Evidence links are what keep reports grounded instead of speculative.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {evidence.slice(0, 5).map((item) => (
                <div key={item.id} className="rounded border p-2 text-sm">
                  <p className="font-semibold">{item.linkedEntity.label}</p>
                  <p className="text-xs text-muted-foreground">
                    Type: {item.type} • Source: {item.source} • Confidence: {item.confidence}%
                  </p>
                  {item.route && <Link className="text-xs underline" to={item.route}>Open linked target</Link>}
                </div>
              ))}
              {evidence.length === 0 && (
                <EmptyState title="No evidence yet" description="Map code, docs or review evidence before this report can be considered release-grade." />
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Insights;
