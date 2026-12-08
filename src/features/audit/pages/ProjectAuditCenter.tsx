"use client";

import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Activity, CheckCircle2, Filter, Gauge, GitBranch, ListChecks, MessageCircleWarning, MessageSquareText, PackageCheck, Search, ShieldAlert, ShieldCheck, Terminal, TerminalSquare, TriangleAlert, Workflow } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/ui/PageHeader";
import { getProjectAuditSummary, projectAuditFindings, type ProjectAuditFinding, type ProjectAuditSeverity, type ProjectAuditStatus } from "@/shared/lib/projectAudit";
import { useProject } from "@/shared/contexts/ProjectContext";
import { getActiveProjectSkills, getSkillCoverageSummary } from "@/shared/lib/codexSkills";
import { getBuildLoopStatus } from "@/shared/lib/buildLoop";
import { getBuildLoopModuleExplanation } from "@/shared/lib/buildLoopWalkthrough";
import { useProjectReleaseEvidenceData } from "@/shared/hooks/useProjectData";
import { buildReleaseEvidenceHygieneSummary } from "@/shared/lib/releaseEvidenceHygiene";

const severityVariant = (severity: ProjectAuditSeverity): "default" | "secondary" | "destructive" | "outline" => {
  if (severity === "P0" || severity === "P1") return "destructive";
  if (severity === "P2") return "default";
  if (severity === "P3") return "secondary";
  return "outline";
};

const statusVariant = (status: ProjectAuditStatus): "default" | "secondary" | "destructive" | "outline" =>
  status === "implemented_in_v59" ? "default" : "secondary";

const statusLabel = (status: ProjectAuditStatus) =>
  status === "implemented_in_v57" ? "implemented in V57" : status === "implemented_in_v58" ? "implemented in V58" : "implemented in V59";

const FindingCard = ({ finding }: { finding: ProjectAuditFinding }) => (
  <Card className="border-primary/30">
    <CardHeader className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="text-base">{finding.id} · {finding.title}</CardTitle>
          <CardDescription className="mt-1">Rank #{finding.rank} · impact {finding.impactScore}/200 · effort {finding.effort}</CardDescription>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Badge variant="outline">was {finding.severity}</Badge>
          <Badge variant="outline">{finding.area}</Badge>
          <Badge variant={statusVariant(finding.status)}>{statusLabel(finding.status)}</Badge>
        </div>
      </div>
    </CardHeader>
    <CardContent className="space-y-3 text-sm">
      <div className="rounded-md border bg-muted/30 p-3">
        <p className="text-xs font-medium uppercase text-muted-foreground">Problem</p>
        <p>{finding.problem}</p>
      </div>
      <div className="rounded-md border p-3">
        <p className="text-xs font-medium uppercase text-muted-foreground">Improvement</p>
        <p>{finding.improvement}</p>
      </div>
      <div className="space-y-1">
        <p className="text-xs font-medium uppercase text-muted-foreground">Acceptance criteria</p>
        {finding.acceptanceCriteria.map((criteria) => (
          <div key={criteria} className="flex gap-2 text-xs text-muted-foreground">
            <CheckCircle2 size={13} className="mt-0.5 text-primary" />
            <span>{criteria}</span>
          </div>
        ))}
      </div>
    </CardContent>
  </Card>
);

const ProjectAuditCenter = () => {
  const navigate = useNavigate();
  const { projectId } = useParams();
  const { findProjectById } = useProject();
  const project = projectId ? findProjectById(projectId) : undefined;
  const releaseEvidenceResource = useProjectReleaseEvidenceData(projectId);
  const releaseEvidenceRecords = releaseEvidenceResource.data ?? [];
  const releaseEvidenceHygiene = buildReleaseEvidenceHygieneSummary(releaseEvidenceRecords);
  const verifiedReleaseEvidence = releaseEvidenceRecords.filter((record) => record.verificationState === "verified").length;
  const releaseEvidenceKinds = new Set(releaseEvidenceRecords.map((record) => record.kind)).size;
  const summary = getProjectAuditSummary();
  const activeSkills = project ? getActiveProjectSkills(project) : [];
  const skillCoverage = project ? getSkillCoverageSummary(project, activeSkills) : undefined;
  const activeRepositoryIntakes = (project?.repositoryIntakes ?? []).filter((intake) => intake.status !== "archived");
  const repositoryIntakeGapCount = activeRepositoryIntakes.reduce((count, intake) => count + intake.gaps.length, 0);
  const activeHandoffs = (project?.codexHandoffs ?? []).filter((handoff) => !handoff.archived);
  const activeHandoffReviews = (project?.handoffReviews ?? []).filter((review) => !review.archived);
  const handoffAverageScore = activeHandoffs.length ? Math.round(activeHandoffs.reduce((sum, handoff) => sum + handoff.qualityScore.score, 0) / activeHandoffs.length) : 0;
  const handoffsWithoutValidation = activeHandoffs.filter((handoff) => handoff.validationMatrix.length === 0).length;
  const handoffsWithoutRollback = activeHandoffs.filter((handoff) => handoff.rollbackPlan.length === 0).length;
  const handoffsWithWideScope = activeHandoffs.filter((handoff) => handoff.allowedFiles.length > 18 || handoff.warnings.some((warning) => /broad/i.test(warning))).length;
  const handoffsWithoutReview = activeHandoffs.filter((handoff) => !activeHandoffReviews.some((review) => review.handoffId === handoff.id)).length;
  const highRiskReviews = activeHandoffReviews.filter((review) => review.riskSummary.highestRisk === "high").length;
  const approvedReviews = activeHandoffReviews.filter((review) => review.decision === "approved").length;
  const averageReviewValidation = activeHandoffReviews.length ? Math.round(activeHandoffReviews.reduce((sum, review) => sum + review.validationCoverage.coverageScore, 0) / activeHandoffReviews.length) : 0;
  const reviewsMissingRollback = activeHandoffReviews.filter((review) => review.rollbackCoverage.coverageScore < 70).length;
  const activeSessionPacks = (project?.codexSessionPacks ?? []).filter((pack) => !pack.archived);
  const sessionPackAverageScore = activeSessionPacks.length ? Math.round(activeSessionPacks.reduce((sum, pack) => sum + pack.qualityScore.score, 0) / activeSessionPacks.length) : 0;
  const approvedHandoffsWithoutSessionPack = activeHandoffs.filter((handoff) => {
    const review = activeHandoffReviews.find((item) => item.handoffId === handoff.id);
    return review?.decision === "approved" && !activeSessionPacks.some((pack) => pack.linkedHandoffId === handoff.id);
  }).length;
  const sessionPacksWithoutApprovedReview = activeSessionPacks.filter((pack) => {
    const review = activeHandoffReviews.find((item) => item.id === pack.linkedHandoffReviewId);
    return review?.decision !== "approved";
  }).length;
  const sessionPacksWithoutValidationPlan = activeSessionPacks.filter((pack) => pack.validationPlan.requiredCommands.length === 0).length;
  const sessionPacksWithoutFeedbackTemplate = activeSessionPacks.filter((pack) => !pack.feedbackTemplate.finalReportTemplate.trim()).length;
  const sessionPacksWithoutAllowedFiles = activeSessionPacks.filter((pack) => pack.allowedFiles.length === 0).length;
  const sessionPacksWithoutRollbackPlan = activeSessionPacks.filter((pack) => pack.rollbackPlan.length === 0).length;
  const sessionPacksWithOperatorPreflightIssues =
    sessionPacksWithoutApprovedReview +
    sessionPacksWithoutValidationPlan +
    sessionPacksWithoutFeedbackTemplate +
    sessionPacksWithoutAllowedFiles +
    sessionPacksWithoutRollbackPlan;
  const sessionPackWarnings = activeSessionPacks.reduce((count, pack) => count + pack.warnings.length, 0);
  const activeExecutionFeedback = (project?.codexExecutionFeedback ?? []).filter((feedback) => !feedback.archived);
  const activeBrowserBridgeSessions = (project?.browserBridgeSessions ?? []).filter((session) => !session.archived);
  const browserBridgeWithoutFeedback = activeBrowserBridgeSessions.filter((session) => !session.linkedFeedbackId).length;
  const browserBridgeResponsesAwaitingFeedback = activeBrowserBridgeSessions.filter((session) => session.responseText?.trim() && !session.linkedFeedbackId).length;
  const browserBridgeFeedbackAwaitingReview = activeExecutionFeedback.filter((feedback) =>
    (project?.browserBridgeSessions ?? []).some((session) => session.linkedFeedbackId === feedback.id) &&
    feedback.evidenceStatus !== "accepted",
  ).length;
  const handoffsWithoutFeedback = activeHandoffs.filter((handoff) => !activeExecutionFeedback.some((feedback) => feedback.linkedHandoffId === handoff.id)).length;
  const feedbackAwaitingReview = activeExecutionFeedback.filter((feedback) => feedback.evidenceStatus === "draft" || feedback.evidenceStatus === "needs-review").length;
  const failedValidationResults = activeExecutionFeedback.reduce((count, feedback) => count + feedback.validationResults.filter((item) => item.status === "failed" || item.status === "not-run").length, 0);
  const changedFilesOutsideScope = activeExecutionFeedback.reduce((count, feedback) => count + feedback.changedFiles.filter((file) => !file.matchesExpectedImpact).length, 0);
  const unresolvedFeedbackFollowUps = activeExecutionFeedback.reduce((count, feedback) => count + feedback.followUps.length + feedback.unresolvedIssues.length, 0);
  const acceptedFeedback = activeExecutionFeedback.filter((feedback) => feedback.evidenceStatus === "accepted").length;
  const buildLoopStatus = project ? getBuildLoopStatus(project) : undefined;
  const moduleExplanation = getBuildLoopModuleExplanation("audit-center");
  const [query, setQuery] = React.useState("");
  const [area, setArea] = React.useState("all");
  const [severity, setSeverity] = React.useState<ProjectAuditSeverity | "all">("all");
  const [status, setStatus] = React.useState<ProjectAuditStatus | "all">("all");

  const areas = summary.areas;
  const filtered = projectAuditFindings.filter((finding) => {
    const queryMatch = !query.trim() || `${finding.id} ${finding.title} ${finding.problem} ${finding.improvement} ${finding.area}`.toLowerCase().includes(query.trim().toLowerCase());
    const areaMatch = area === "all" || finding.area === area;
    const severityMatch = severity === "all" || finding.severity === severity;
    const statusMatch = status === "all" || finding.status === status;
    return queryMatch && areaMatch && severityMatch && statusMatch;
  });
  const implemented = projectAuditFindings;
  const v59Completed = projectAuditFindings.filter((item) => item.status === "implemented_in_v59");
  const criticalCompleted = projectAuditFindings.filter((item) => item.severity === "P0" || item.severity === "P1");

  return (
    <div className="space-y-8">
      <PageHeader
        title="Project Audit Center"
        subtitle="Completed CSI baseline with searchable evidence, validation gates and historical closure details. This page reports implemented work only; new improvements are made in the product, not parked here as a to-do list."
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/runtime`)}>
              <Gauge size={14} className="mr-2" /> Runtime Readiness
            </Button>
          </div>
        }
      />

      <Card className="border-l-4 border-l-violet-500 bg-violet-50/40">
        <CardHeader>
          <CardTitle>{moduleExplanation.title}</CardTitle>
          <CardDescription>
            Use this when: {moduleExplanation.useWhen} Outputs: {moduleExplanation.outputs} Next step: {moduleExplanation.nextStep}
          </CardDescription>
        </CardHeader>
        {buildLoopStatus?.risks.length ? (
          <CardContent className="space-y-2 text-sm">
            {buildLoopStatus.risks.slice(0, 3).map((risk) => (
              <button key={risk.id} type="button" onClick={() => navigate(risk.route)} className="w-full rounded-lg border bg-background p-3 text-left transition hover:border-primary/50">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{risk.title}</p>
                  <Badge variant={risk.level === "high" ? "destructive" : "outline"}>{risk.level}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{risk.description}</p>
              </button>
            ))}
          </CardContent>
        ) : null}
      </Card>

      <Card className="border-l-4 border-l-primary bg-primary/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Activity size={18} /> RC baseline completion verdict</CardTitle>
          <CardDescription>The historical CSI queue is closed. New work should now start from live runtime evidence and fresh findings.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-5">
            <div className="rounded-md border bg-background p-3"><p className="text-xs text-muted-foreground">Findings mapped</p><p className="text-2xl font-semibold">{summary.total}</p></div>
            <div className="rounded-md border bg-background p-3"><p className="text-xs text-muted-foreground">Implemented</p><p className="text-2xl font-semibold">{summary.implemented}</p><p className="text-xs text-muted-foreground">+{summary.implementedInV59} in V59</p></div>
            <div className="rounded-md border bg-background p-3"><p className="text-xs text-muted-foreground">Queued</p><p className="text-2xl font-semibold">{summary.queued}</p></div>
            <div className="rounded-md border bg-background p-3"><p className="text-xs text-muted-foreground">Completion</p><p className="text-2xl font-semibold">{summary.completionPercent}%</p></div>
            <div className="rounded-md border bg-background p-3"><p className="text-xs text-muted-foreground">P0/P1 remaining</p><p className="text-2xl font-semibold">{summary.p0p1Remaining}</p></div>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${summary.completionPercent}%` }} />
          </div>
          <div className="grid gap-3 md:grid-cols-3 text-sm">
            <div className="rounded-md border bg-background p-3"><p className="font-medium">What changed</p><p className="text-muted-foreground">The queue is now closed: {summary.implementedInV59} final queued items moved to implemented and the audit script reports a completed baseline.</p></div>
            <div className="rounded-md border bg-background p-3"><p className="font-medium">Why it matters</p><p className="text-muted-foreground">The Audit Center is now a completed baseline. Future work can start from new findings instead of rediscovering the old queue.</p></div>
            <div className="rounded-md border bg-background p-3"><p className="font-medium">Boundary</p><p className="text-muted-foreground">Database smoke and runtime validation still need to run locally, but the Audit Center queue itself is no longer open.</p></div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Filter size={18} /> Audit filters</CardTitle>
              <CardDescription>Search and slice the 200-item CSI map by area, severity and implementation state.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-4">
              <div className="relative md:col-span-2">
                <Search size={15} className="absolute left-3 top-3 text-muted-foreground" />
                <Input className="pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search audit findings..." />
              </div>
              <Select value={area} onValueChange={setArea}>
                <SelectTrigger><SelectValue placeholder="Area" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All areas</SelectItem>
                  {areas.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={severity} onValueChange={(value) => setSeverity(value as ProjectAuditSeverity | "all")}>
                <SelectTrigger><SelectValue placeholder="Severity" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All severities</SelectItem>
                  {(["P0", "P1", "P2", "P3", "P4"] as ProjectAuditSeverity[]).map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={status} onValueChange={(value) => setStatus(value as ProjectAuditStatus | "all")}>
                <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="implemented_in_v57">Implemented in V57</SelectItem>
                  <SelectItem value="implemented_in_v58">Implemented in V58</SelectItem>
                  <SelectItem value="implemented_in_v59">Implemented in V59</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          <Tabs defaultValue="implemented" className="space-y-4">
            <TabsList className="flex flex-wrap h-auto justify-start">
              <TabsTrigger value="implemented">Implemented</TabsTrigger>
              <TabsTrigger value="v58">V58 burndown</TabsTrigger>
              <TabsTrigger value="v59">V59 completion</TabsTrigger>
              <TabsTrigger value="all">All filtered</TabsTrigger>
              <TabsTrigger value="critical">Critical completed</TabsTrigger>
            </TabsList>
            <TabsContent value="implemented" className="space-y-3">
              {implemented.filter((item) => filtered.includes(item)).map((finding) => <FindingCard key={finding.id} finding={finding} />)}
            </TabsContent>
            <TabsContent value="v58" className="space-y-3">
              {projectAuditFindings.filter((item) => item.status === "implemented_in_v58" && filtered.includes(item)).map((finding) => <FindingCard key={finding.id} finding={finding} />)}
            </TabsContent>
            <TabsContent value="v59" className="space-y-3">
              {projectAuditFindings.filter((item) => item.status === "implemented_in_v59" && filtered.includes(item)).map((finding) => <FindingCard key={finding.id} finding={finding} />)}
            </TabsContent>
            <TabsContent value="all" className="space-y-3">
              {filtered.map((finding) => <FindingCard key={finding.id} finding={finding} />)}
            </TabsContent>
            <TabsContent value="critical" className="space-y-3">
              {criticalCompleted.filter((item) => filtered.includes(item)).map((finding) => <FindingCard key={finding.id} finding={finding} />)}
            </TabsContent>
          </Tabs>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><ListChecks size={18} /> Historical closure evidence</CardTitle>
              <CardDescription>These were formerly high-priority items. They remain here as traceability evidence, not as open critical work.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {v59Completed.slice(0, 10).map((finding) => (
                <div key={finding.id} className="rounded-md border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium">{finding.id}</p>
                    <Badge variant="outline">was {finding.severity}</Badge>
                  </div>
                  <p className="mt-1 text-muted-foreground">{finding.title}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><ShieldAlert size={18} /> Validation gates</CardTitle>
              <CardDescription>Run these locally after extracting the current build.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <code className="block rounded bg-muted p-2">pnpm run typecheck</code>
              <code className="block rounded bg-muted p-2">pnpm run audit:csi</code>
              <code className="block rounded bg-muted p-2">pnpm run audit:visual</code>
              <code className="block rounded bg-muted p-2">pnpm run audit:all</code>
              <code className="block rounded bg-muted p-2">pnpm run smoke:backend:runtime-suite</code>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><ShieldCheck size={18} /> Release proof records</CardTitle>
              <CardDescription>Persisted release evidence from Runtime Readiness and operator smoke runs.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Records</p><p className="text-xl font-semibold">{releaseEvidenceRecords.length}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Verified</p><p className="text-xl font-semibold">{verifiedReleaseEvidence}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Smoke proof</p><p className="text-xl font-semibold">{releaseEvidenceHygiene.smokeCount}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Operator proof</p><p className="text-xl font-semibold">{releaseEvidenceHygiene.operatorCount}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Kinds</p><p className="text-xl font-semibold">{releaseEvidenceKinds}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">API</p><p className="text-xl font-semibold">{releaseEvidenceResource.error ? "warn" : "ok"}</p></div>
              </div>
              <p className="text-muted-foreground">
                {releaseEvidenceRecords.length
                  ? "Release proof is no longer only a checklist; it is stored as project-owned evidence and appears in Project History."
                  : "No persisted release proof is visible yet. Capture release evidence from Runtime Readiness after deploy and browser smoke."}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/history`)} disabled={!projectId}>
                  Open proof timeline
                </Button>
                <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/history?proofFilter=release-proof&releaseEvidenceScope=smoke`)} disabled={!projectId}>
                  Review smoke proof
                </Button>
                <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/runtime`)} disabled={!projectId}>
                  Open Runtime proof
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Terminal size={18} /> Skill coverage</CardTitle>
              <CardDescription>Current project skills now inform repo readiness, execution handoffs and generated prompts.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Active skills</p><p className="text-xl font-semibold">{skillCoverage?.activeCount ?? 0}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Validation commands</p><p className="text-xl font-semibold">{skillCoverage?.validationCommandCount ?? 0}</p></div>
              </div>
              <p className="text-muted-foreground">{skillCoverage?.summary ?? "Open a project to inspect Codex skill coverage."}</p>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/skills`)} disabled={!projectId}>
                Open Codex Skills
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><GitBranch size={18} /> Repository intake coverage</CardTitle>
              <CardDescription>Imported repository evidence is tracked separately from live filesystem truth.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Active intakes</p><p className="text-xl font-semibold">{activeRepositoryIntakes.length}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Repo gaps</p><p className="text-xl font-semibold">{repositoryIntakeGapCount}</p></div>
              </div>
              <p className="text-muted-foreground">
                {activeRepositoryIntakes.length
                  ? "Repo Builder can derive snapshots and gap packages from imported evidence, but those facts still need review before becoming project truth."
                  : "No existing repository intake has been captured for this project yet."}
              </p>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/repo-builder#repository-intake`)} disabled={!projectId}>
                Open repository intake
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><TerminalSquare size={18} /> Codex handoff quality</CardTitle>
              <CardDescription>Controlled build prompts should include scope, validation, rollback and report format.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Handoffs</p><p className="text-xl font-semibold">{activeHandoffs.length}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Avg score</p><p className="text-xl font-semibold">{handoffAverageScore}%</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">No validation</p><p className="text-xl font-semibold">{handoffsWithoutValidation}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">No rollback / broad</p><p className="text-xl font-semibold">{handoffsWithoutRollback + handoffsWithWideScope}</p></div>
              </div>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/handoffs`)} disabled={!projectId}>
                Open Codex Handoffs
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><ListChecks size={18} /> Handoff review simulation</CardTitle>
              <CardDescription>Impact reviews are simulated from ProjectBrain context, not live git diffs.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">No review</p><p className="text-xl font-semibold">{handoffsWithoutReview}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">High risk</p><p className="text-xl font-semibold">{highRiskReviews}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Approved</p><p className="text-xl font-semibold">{approvedReviews}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Validation avg</p><p className="text-xl font-semibold">{averageReviewValidation}%</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Missing validation</p><p className="text-xl font-semibold">{activeHandoffReviews.filter((review) => review.validationCoverage.coverageScore < 70).length}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Missing rollback</p><p className="text-xl font-semibold">{reviewsMissingRollback}</p></div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><PackageCheck size={18} /> Codex session pack readiness</CardTitle>
              <CardDescription>Session packs are the runnable export boundary between approved handoff review and Codex execution.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Session packs</p><p className="text-xl font-semibold">{activeSessionPacks.length}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Avg score</p><p className="text-xl font-semibold">{sessionPackAverageScore}%</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Operator preflight issues</p><p className="text-xl font-semibold">{sessionPacksWithOperatorPreflightIssues}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Approved handoffs without pack</p><p className="text-xl font-semibold">{approvedHandoffsWithoutSessionPack}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Pack without approved review</p><p className="text-xl font-semibold">{sessionPacksWithoutApprovedReview}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Missing validation/template</p><p className="text-xl font-semibold">{sessionPacksWithoutValidationPlan + sessionPacksWithoutFeedbackTemplate}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Missing allowed/rollback</p><p className="text-xl font-semibold">{sessionPacksWithoutAllowedFiles + sessionPacksWithoutRollbackPlan}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Warnings</p><p className="text-xl font-semibold">{sessionPackWarnings}</p></div>
              </div>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/session-packs`)} disabled={!projectId}>
                Open Session Packs
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><MessageCircleWarning size={18} /> Execution feedback intake</CardTitle>
              <CardDescription>Feedback is user-provided execution evidence, not live git truth.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">No feedback</p><p className="text-xl font-semibold">{handoffsWithoutFeedback}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Awaiting review</p><p className="text-xl font-semibold">{feedbackAwaitingReview}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Failed/not-run validation</p><p className="text-xl font-semibold">{failedValidationResults}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Outside scope</p><p className="text-xl font-semibold">{changedFilesOutsideScope}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Open follow-ups</p><p className="text-xl font-semibold">{unresolvedFeedbackFollowUps}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Accepted</p><p className="text-xl font-semibold">{acceptedFeedback}</p></div>
              </div>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/execution-feedback`)} disabled={!projectId}>
                Open Execution Feedback
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><MessageSquareText size={18} /> Browser Bridge control</CardTitle>
              <CardDescription>No API cost browser sessions must still become review-gated execution feedback.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Active sessions</p><p className="text-xl font-semibold">{activeBrowserBridgeSessions.length}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">No feedback</p><p className="text-xl font-semibold">{browserBridgeWithoutFeedback}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Response awaiting feedback</p><p className="text-xl font-semibold">{browserBridgeResponsesAwaitingFeedback}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Feedback awaiting review</p><p className="text-xl font-semibold">{browserBridgeFeedbackAwaitingReview}</p></div>
              </div>
              <p className="text-muted-foreground">
                ProjectBrain only prepares prompts and parses pasted responses. It does not automate login, read browser secrets or accept bridge evidence automatically.
              </p>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/browser-bridge`)} disabled={!projectId}>
                Open Browser Bridge
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Workflow size={18} /> Build Loop cockpit</CardTitle>
              <CardDescription>Central phase, blockers, skill gaps and next action across the repo-build cycle.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Current phase</p><p className="text-xl font-semibold">{buildLoopStatus?.phaseLabel ?? "n/a"}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Blockers/risks</p><p className="text-xl font-semibold">{buildLoopStatus?.risks.length ?? 0}</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Readiness</p><p className="text-xl font-semibold">{buildLoopStatus?.readinessScore ?? 0}%</p></div>
                <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Skill gaps</p><p className="text-xl font-semibold">{buildLoopStatus?.skillCoverage.missingRecommendedSkills.length ?? 0}</p></div>
              </div>
              <p className="text-muted-foreground">{buildLoopStatus?.recommendedAction.reason ?? "Open a project to inspect build-loop status."}</p>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/build-loop`)} disabled={!projectId}>
                Open Build Loop
              </Button>
            </CardContent>
          </Card>

          <Card className="border-amber-500/40 bg-amber-500/10">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><TriangleAlert size={18} /> Honest remaining risk</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted-foreground">
              <p>The historical audit queue is closed. Runtime evidence should now come from live database/backend smoke runs and visible product behaviour.</p>
              <p>The next truly high-impact technical pass should run against Postgres and create new findings from real runtime evidence.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default ProjectAuditCenter;
