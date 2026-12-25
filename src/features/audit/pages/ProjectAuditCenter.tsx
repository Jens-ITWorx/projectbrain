"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { labRoutesAvailable } from "@/shared/lib/labRoutes";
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
  status === "implemented_in_v57" ? "doorgevoerd in V57" : status === "implemented_in_v58" ? "doorgevoerd in V58" : "doorgevoerd in V59";

const FindingCard = ({ finding }: { finding: ProjectAuditFinding }) => (
  <Card className="border-primary/30">
    <CardHeader className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="text-base">{finding.id} · {finding.title}</CardTitle>
          <CardDescription className="mt-1">Rang #{finding.rank} · impact {finding.impactScore}/200 · inspanning {finding.effort}</CardDescription>
        </div>
        <div className="flex flex-wrap gap-2 sm:justify-end">
          <Badge variant="outline">was {valueLabel(finding.severity)}</Badge>
          <Badge variant="outline">{finding.area}</Badge>
          <Badge variant={statusVariant(finding.status)}>{statusLabel(finding.status)}</Badge>
        </div>
      </div>
    </CardHeader>
    <CardContent className="space-y-3 text-sm">
      <div className="pb-tile p-3">
        <p className="text-xs font-medium text-muted-foreground">Probleem</p>
        <p>{finding.problem}</p>
      </div>
      <div className="pb-tile p-3">
        <p className="text-xs font-medium text-muted-foreground">Verbetering</p>
        <p>{finding.improvement}</p>
      </div>
      <div className="space-y-1">
        <p className="text-xs font-medium text-muted-foreground">Acceptatiecriteria</p>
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
        title="Projectaudit"
        subtitle="Afgeronde CSI-basislijn met doorzoekbaar bewijs, controlepoorten en historische afsluitingsdetails. Deze pagina toont alleen uitgevoerd werk; nieuwe verbeteringen maak je in het product en parkeer je niet hier als takenlijst."
        actions={
          <div className="flex flex-wrap gap-2 sm:justify-end">
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/runtime`)}>
              <Gauge size={14} className="mr-2" /> Systeemgereedheid
            </Button>
          </div>
        }
      />

      <Card className="">
        <CardHeader>
          <CardTitle>{moduleExplanation.title}</CardTitle>
          <CardDescription>
            Gebruik dit wanneer {moduleExplanation.useWhen} Resultaat: {moduleExplanation.outputs} Volgende stap: {moduleExplanation.nextStep}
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

      <Card className="">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Activity size={18} /> Oordeel over afronding van de RC-basislijn</CardTitle>
          <CardDescription>De historische CSI-wachtrij is gesloten. Nieuw werk start nu vanuit actueel systeembewijs en nieuwe bevindingen.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-5">
            <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Bevindingen in kaart</p><p className="text-2xl font-semibold">{summary.total}</p></div>
            <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Uitgevoerd</p><p className="text-2xl font-semibold">{summary.implemented}</p><p className="text-xs text-muted-foreground">+{summary.implementedInV59} in V59</p></div>
            <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">In wachtrij</p><p className="text-2xl font-semibold">{summary.queued}</p></div>
            <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Voltooiing</p><p className="text-2xl font-semibold">{summary.completionPercent}%</p></div>
            <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">P0/P1 resterend</p><p className="text-2xl font-semibold">{summary.p0p1Remaining}</p></div>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${summary.completionPercent}%` }} />
          </div>
          <div className="grid gap-3 md:grid-cols-3 text-sm">
            <div className="pb-tile p-3"><p className="font-medium">Wat is er veranderd</p><p className="text-muted-foreground">De wachtrij is nu gesloten: {summary.implementedInV59} laatste items uit de wachtrij zijn uitgevoerd en het auditscript meldt een afgeronde basislijn.</p></div>
            <div className="pb-tile p-3"><p className="font-medium">Waarom dit telt</p><p className="text-muted-foreground">De Audit is nu een afgeronde basislijn. Toekomstig werk kan starten vanuit nieuwe bevindingen in plaats van de oude wachtrij opnieuw te ontdekken.</p></div>
            <div className="pb-tile p-3"><p className="font-medium">Grens</p><p className="text-muted-foreground">De databasetest en de controle van het systeem moeten nog lokaal draaien, maar de wachtrij van de Audit zelf staat niet meer open.</p></div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Filter size={18} /> Auditfilters</CardTitle>
              <CardDescription>Doorzoek en filter de CSI-kaart met 200 items op gebied, ernst en uitvoeringsstatus.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-4">
              <div className="relative md:col-span-2">
                <Search size={15} className="absolute left-3 top-3 text-muted-foreground" />
                <Input className="pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Auditbevindingen zoeken..." />
              </div>
              <Select value={area} onValueChange={setArea}>
                <SelectTrigger><SelectValue placeholder="Gebied" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Alle gebieden</SelectItem>
                  {areas.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={severity} onValueChange={(value) => setSeverity(value as ProjectAuditSeverity | "all")}>
                <SelectTrigger><SelectValue placeholder="Ernst" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Alle ernstniveaus</SelectItem>
                  {(["P0", "P1", "P2", "P3", "P4"] as ProjectAuditSeverity[]).map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={status} onValueChange={(value) => setStatus(value as ProjectAuditStatus | "all")}>
                <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Alle statussen</SelectItem>
                  <SelectItem value="implemented_in_v57">Uitgevoerd in V57</SelectItem>
                  <SelectItem value="implemented_in_v58">Uitgevoerd in V58</SelectItem>
                  <SelectItem value="implemented_in_v59">Uitgevoerd in V59</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          <Tabs defaultValue="implemented" className="space-y-4">
            <TabsList className="flex flex-wrap h-auto justify-start">
              <TabsTrigger value="implemented">Uitgevoerd</TabsTrigger>
              <TabsTrigger value="v58">V58-burndown</TabsTrigger>
              <TabsTrigger value="v59">V59-voltooiing</TabsTrigger>
              <TabsTrigger value="all">Alles gefilterd</TabsTrigger>
              <TabsTrigger value="critical">Kritiek afgerond</TabsTrigger>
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
              <CardTitle className="flex items-center gap-2"><ListChecks size={18} /> Historisch afsluitingsbewijs</CardTitle>
              <CardDescription>Dit waren eerder items met hoge prioriteit. Ze blijven hier als traceerbaar bewijs en zijn geen openstaand kritiek werk.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {v59Completed.slice(0, 10).map((finding) => (
                <div key={finding.id} className="pb-tile p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium">{finding.id}</p>
                    <Badge variant="outline">was {valueLabel(finding.severity)}</Badge>
                  </div>
                  <p className="mt-1 text-muted-foreground">{finding.title}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><ShieldAlert size={18} /> Controlepoorten</CardTitle>
              <CardDescription>Voer deze lokaal uit nadat je de huidige build hebt uitgepakt.</CardDescription>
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
              <CardTitle className="flex items-center gap-2"><ShieldCheck size={18} /> Releasebewijs</CardTitle>
              <CardDescription>Opgeslagen releasebewijs uit Systeemgereedheid en smoketests door de operator.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Records</p><p className="text-xl font-semibold">{releaseEvidenceRecords.length}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Geverifieerd</p><p className="text-xl font-semibold">{verifiedReleaseEvidence}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Smoketestbewijs</p><p className="text-xl font-semibold">{releaseEvidenceHygiene.smokeCount}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Operatorbewijs</p><p className="text-xl font-semibold">{releaseEvidenceHygiene.operatorCount}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Soorten</p><p className="text-xl font-semibold">{releaseEvidenceKinds}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">API</p><p className="text-xl font-semibold">{releaseEvidenceResource.error ? "warn" : "ok"}</p></div>
              </div>
              <p className="text-muted-foreground">
                {releaseEvidenceRecords.length
                  ? "Releasebewijs is niet langer alleen een checklist. Het wordt opgeslagen als projecteigen bewijs en verschijnt in de projectgeschiedenis."
                  : "Er is nog geen opgeslagen releasebewijs zichtbaar. Leg releasebewijs vast via Systeemgereedheid na de deploy en de browsertest."}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/history`)} disabled={!projectId}>
                  Bewijstijdlijn openen
                </Button>
                <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/history?proofFilter=release-proof&releaseEvidenceScope=smoke`)} disabled={!projectId}>
                  Smoketestbewijs beoordelen
                </Button>
                <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/runtime`)} disabled={!projectId}>
                  Systeembewijs openen
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Terminal size={18} /> Dekking van profielen</CardTitle>
              <CardDescription>Huidige projectprofielen bepalen nu de repositorygereedheid, uitvoeringsoverdrachten en gegenereerde prompts.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Actieve profielen</p><p className="text-xl font-semibold">{skillCoverage?.activeCount ?? 0}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Controlecommando's</p><p className="text-xl font-semibold">{skillCoverage?.validationCommandCount ?? 0}</p></div>
              </div>
              <p className="text-muted-foreground">{skillCoverage?.summary ?? "Open een project om de dekking van de uitvoeringsprofielen te bekijken."}</p>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/skills`)} disabled={!projectId}>
                Uitvoeringsprofielen openen
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><GitBranch size={18} /> Dekking van repositoryintake</CardTitle>
              <CardDescription>Geïmporteerd repositorybewijs wordt los bijgehouden van de actuele toestand van het bestandssysteem.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Actieve intakes</p><p className="text-xl font-semibold">{activeRepositoryIntakes.length}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Repositoryhiaten</p><p className="text-xl font-semibold">{repositoryIntakeGapCount}</p></div>
              </div>
              <p className="text-muted-foreground">
                {activeRepositoryIntakes.length
                  ? "De Repositorybouwer kan momentopnamen en hiaatpakketten afleiden uit geïmporteerd bewijs, maar die feiten moeten nog beoordeeld worden voordat ze vastgestelde projectkennis worden."
                  : "Voor dit project is nog geen bestaande repositoryintake vastgelegd."}
              </p>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/repo-builder#repository-intake`)} disabled={!projectId}>
                Repositoryintake openen
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><TerminalSquare size={18} /> Kwaliteit van Codex-overdrachten</CardTitle>
              <CardDescription>Gecontroleerde buildprompts moeten bereik, controle, rollback en rapportformaat bevatten.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Overdrachten</p><p className="text-xl font-semibold">{activeHandoffs.length}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Gem. score</p><p className="text-xl font-semibold">{handoffAverageScore}%</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Geen controle</p><p className="text-xl font-semibold">{handoffsWithoutValidation}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Geen rollback / te breed</p><p className="text-xl font-semibold">{handoffsWithoutRollback + handoffsWithWideScope}</p></div>
              </div>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/handoffs`)} disabled={!projectId}>
                Codex-overdrachten openen
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><ListChecks size={18} /> Gesimuleerde beoordeling van overdrachten</CardTitle>
              <CardDescription>Impactbeoordelingen worden gesimuleerd vanuit de ProjectBrain-context, niet vanuit echte git-diffs.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Geen beoordeling</p><p className="text-xl font-semibold">{handoffsWithoutReview}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Hoog risico</p><p className="text-xl font-semibold">{highRiskReviews}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Goedgekeurd</p><p className="text-xl font-semibold">{approvedReviews}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Gem. controle</p><p className="text-xl font-semibold">{averageReviewValidation}%</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Controle ontbreekt</p><p className="text-xl font-semibold">{activeHandoffReviews.filter((review) => review.validationCoverage.coverageScore < 70).length}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Rollback ontbreekt</p><p className="text-xl font-semibold">{reviewsMissingRollback}</p></div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><PackageCheck size={18} /> Gereedheid van Codex-sessiepakketten</CardTitle>
              <CardDescription>Sessiepakketten vormen de uitvoerbare exportgrens tussen de goedgekeurde beoordeling van de overdracht en de uitvoering door Codex.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Sessiepakketten</p><p className="text-xl font-semibold">{activeSessionPacks.length}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Gem. score</p><p className="text-xl font-semibold">{sessionPackAverageScore}%</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Problemen bij de preflight van de operator</p><p className="text-xl font-semibold">{sessionPacksWithOperatorPreflightIssues}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Goedgekeurde overdrachten zonder pakket</p><p className="text-xl font-semibold">{approvedHandoffsWithoutSessionPack}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Pakket zonder goedgekeurde beoordeling</p><p className="text-xl font-semibold">{sessionPacksWithoutApprovedReview}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Controle of sjabloon ontbreekt</p><p className="text-xl font-semibold">{sessionPacksWithoutValidationPlan + sessionPacksWithoutFeedbackTemplate}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Toegestane bestanden of rollback ontbreken</p><p className="text-xl font-semibold">{sessionPacksWithoutAllowedFiles + sessionPacksWithoutRollbackPlan}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Waarschuwingen</p><p className="text-xl font-semibold">{sessionPackWarnings}</p></div>
              </div>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/session-packs`)} disabled={!projectId}>
                Sessiepakketten openen
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><MessageCircleWarning size={18} /> Intake van uitvoeringsresultaat</CardTitle>
              <CardDescription>Feedback is door de gebruiker aangeleverd uitvoeringsbewijs, geen actuele git-waarheid.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Geen feedback</p><p className="text-xl font-semibold">{handoffsWithoutFeedback}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Wacht op beoordeling</p><p className="text-xl font-semibold">{feedbackAwaitingReview}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Mislukte of niet uitgevoerde controle</p><p className="text-xl font-semibold">{failedValidationResults}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Buiten bereik</p><p className="text-xl font-semibold">{changedFilesOutsideScope}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Openstaande vervolgacties</p><p className="text-xl font-semibold">{unresolvedFeedbackFollowUps}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Geaccepteerd</p><p className="text-xl font-semibold">{acceptedFeedback}</p></div>
              </div>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/execution-feedback`)} disabled={!projectId}>
                Uitvoeringsresultaat openen
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><MessageSquareText size={18} /> Beheer van Browserkoppeling</CardTitle>
              <CardDescription>Browsersessies zonder API-kosten moeten nog steeds uitvoeringsresultaat worden dat eerst beoordeeld wordt.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Actieve sessies</p><p className="text-xl font-semibold">{activeBrowserBridgeSessions.length}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Geen feedback</p><p className="text-xl font-semibold">{browserBridgeWithoutFeedback}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Antwoord wacht op feedback</p><p className="text-xl font-semibold">{browserBridgeResponsesAwaitingFeedback}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Feedback wacht op beoordeling</p><p className="text-xl font-semibold">{browserBridgeFeedbackAwaitingReview}</p></div>
              </div>
              <p className="text-muted-foreground">
                ProjectBrain bereidt alleen prompts voor en verwerkt geplakte antwoorden. Het automatiseert geen aanmelding, leest geen browsergeheimen en accepteert geen koppelingsbewijs automatisch.
              </p>
              {labRoutesAvailable ? <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/browser-bridge`)} disabled={!projectId}>
                Browserkoppeling openen
              </Button> : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Workflow size={18} /> Cockpit van de Uitvoeringscyclus</CardTitle>
              <CardDescription>Centrale fase, blokkades, profielhiaten en volgende actie binnen de repositorybuildcyclus.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Huidige fase</p><p className="text-xl font-semibold">{buildLoopStatus?.phaseLabel ?? "n/a"}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Blokkades en risico's</p><p className="text-xl font-semibold">{buildLoopStatus?.risks.length ?? 0}</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Gereedheid</p><p className="text-xl font-semibold">{buildLoopStatus?.readinessScore ?? 0}%</p></div>
                <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Profielhiaten</p><p className="text-xl font-semibold">{buildLoopStatus?.skillCoverage.missingRecommendedSkills.length ?? 0}</p></div>
              </div>
              <p className="text-muted-foreground">{buildLoopStatus?.recommendedAction.reason ?? "Open een project om de status van de Uitvoeringscyclus te bekijken."}</p>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/build-loop`)} disabled={!projectId}>
                Uitvoeringscyclus openen
              </Button>
            </CardContent>
          </Card>

          <Card className="border-warning/30 bg-warning/10">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><TriangleAlert size={18} /> Eerlijk resterend risico</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted-foreground">
              <p>De historische auditwachtrij is gesloten. Systeembewijs moet nu komen uit echte database- en backendtests en zichtbaar productgedrag.</p>
              <p>De volgende echt impactvolle technische ronde moet draaien tegen Postgres en nieuwe bevindingen opleveren uit echt systeembewijs.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default ProjectAuditCenter;
