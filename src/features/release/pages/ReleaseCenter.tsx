"use client";

import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import {
  Archive,
  CheckCircle2,
  ClipboardCheck,
  ClipboardCopy,
  Download,
  ExternalLink,
  FileCheck2,
  ArrowUpRight,
  GitBranch,
  History,
  PackageCheck,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  TriangleAlert,
} from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { useProject } from "@/shared/contexts/ProjectContext";
import { useProjectReleaseEvidenceData } from "@/shared/hooks/useProjectData";
import { projectBrainBuildMetadataValues } from "@/shared/lib/buildMetadata";
import type { ReleaseArchiveRecord } from "@/shared/lib/model";
import { buildReleaseCenterGuidance } from "@/shared/lib/releaseCenterGuidance";
import { buildReleaseCenterImproveAction } from "@/shared/lib/releaseCenterImproveAction";
import { buildReleaseCenterQualityScore } from "@/shared/lib/releaseCenterQuality";
import { getReleaseEvidenceRetentionClass, releaseEvidenceRetentionLabels } from "@/shared/lib/releaseEvidenceHygiene";
import { buildReleaseNoteArchive } from "@/shared/lib/releaseNoteArchive";
import { buildReleaseOperatorChecklist } from "@/shared/lib/releaseOperatorChecklist";
import { buildReleaseReadinessExport } from "@/shared/lib/releaseReadinessExport";
import { buildReleaseReadinessProofFreshness, isReleaseReadinessProofRecord } from "@/shared/lib/releaseReadinessProofFreshness";
import { buildReleaseRcGoNoGo } from "@/shared/lib/releaseRcGoNoGo";
import { buildReleaseSignoff } from "@/shared/lib/releaseSignoff";
import { buildReleaseTagChecklist } from "@/shared/lib/releaseTagChecklist";
import { showSuccess } from "@/utils/toast";
import { ReleaseAnalysisOverview, ReleaseQualityScoreCard } from "@/features/release/components/ReleaseAnalysisSections";

const downloadText = (filename: string, text: string) => {
  const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

const statusVariant = (status: string): "default" | "secondary" | "destructive" | "outline" => {
  if (status === "ready" || status === "verified" || status === "accepted") return "secondary";
  if (status === "blocked" || status === "missing" || status === "flagged") return "destructive";
  if (status.includes("review") || status === "hold") return "default";
  return "outline";
};

const guidanceVariant = (status: string): "default" | "secondary" | "destructive" | "outline" => {
  if (status === "ready") return "secondary";
  if (status === "replace" || status === "capture") return "destructive";
  if (status === "review") return "default";
  return "outline";
};

const qualityVariant = (status: string): "default" | "secondary" | "destructive" | "outline" => {
  if (status === "ready") return "secondary";
  if (status === "blocked") return "destructive";
  return "default";
};

const readinessProofVariant = (status: string): "default" | "secondary" | "destructive" | "outline" => {
  if (status === "current") return "secondary";
  if (status === "stale") return "destructive";
  return "default";
};

const archiveStatusFromDecision = (decision: "go" | "hold" | "blocked"): ReleaseArchiveRecord["status"] =>
  decision === "go" ? "ready" : decision === "hold" ? "needs-review" : "blocked";

const releaseDecisionLabels = {
  go: "Klaar voor release",
  hold: "Nog controleren",
  blocked: "Release geblokkeerd",
} as const;
const releaseDecisionSummaries = {
  go: "Alle vereiste controles en bewijsstukken zijn gereed voor de releasebeslissing.",
  hold: "Een deel van het releasebewijs moet nog worden gecontroleerd voordat je veilig kunt taggen.",
  blocked: "Vereist releasebewijs ontbreekt, is afgewezen of niet meer actueel. Tag deze release nog niet.",
} as const;
const releaseDecisionNextActions = {
  go: "Bewaar de gecontroleerde releasestatus",
  hold: "Controleer het openstaande releasebewijs",
  blocked: "Leg ontbrekend of afgewezen releasebewijs vast",
} as const;

const ReleaseCenter = () => {
  const { projectId } = useParams();
  const location = useLocation();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const { findProjectById, saveReleaseArchiveRecord } = useProject();
  const project = projectId ? findProjectById(projectId) : undefined;
  const releaseEvidenceResource = useProjectReleaseEvidenceData(projectId);
  const releaseEvidenceRecords = releaseEvidenceResource.data ?? [];

  useEffect(() => {
    if (!location.hash || location.hash === "#final-rc-decision") return;
    setDetailsOpen(true);
    const targetId = decodeURIComponent(location.hash.slice(1));
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        document.getElementById(targetId)?.scrollIntoView({ block: "start" });
      });
    });
  }, [location.hash]);

  if (!project || !projectId) return <ProjectRouteFallback projectId={projectId} />;

  const releaseSignoff = buildReleaseSignoff(releaseEvidenceRecords);
  const releaseRcGoNoGo = buildReleaseRcGoNoGo(releaseEvidenceRecords);
  const releaseTagChecklist = buildReleaseTagChecklist(project, releaseRcGoNoGo, releaseEvidenceRecords);
  const releaseNoteArchive = buildReleaseNoteArchive(
    project,
    releaseRcGoNoGo,
    releaseTagChecklist,
    releaseEvidenceRecords,
    projectBrainBuildMetadataValues,
  );
  const savedArchives = (project.releaseArchiveRecords ?? []).filter((record) => !record.archived);
  const latestArchive = savedArchives[0];
  const requiredItems = releaseSignoff.items.filter((item) => item.required);
  const readyRequiredItems = requiredItems.filter((item) => item.status === "ready").length;
  const publicBaseUrl = typeof window === "undefined" ? "" : window.location.origin;
  const guidanceItems = buildReleaseCenterGuidance(projectId, releaseSignoff.items, releaseEvidenceRecords, publicBaseUrl);
  const attentionGuidanceItems = guidanceItems.filter((item) => item.status !== "ready");
  const reviewRecords = releaseEvidenceRecords.filter((record) => record.source.startsWith("release-evidence-review-"));
  const operatorRecords = releaseEvidenceRecords.filter((record) => getReleaseEvidenceRetentionClass(record) === "operator-proof");
  const smokeRecords = releaseEvidenceRecords.filter((record) => getReleaseEvidenceRetentionClass(record) !== "operator-proof");
  const providedBuildMetadata = projectBrainBuildMetadataValues.filter((item) => item.provided).length;
  const blockers = releaseRcGoNoGo.blockers;
  const warnings = releaseRcGoNoGo.warnings;
  const releaseQualityScore = buildReleaseCenterQualityScore(
    requiredItems,
    guidanceItems,
    releaseRcGoNoGo,
    releaseEvidenceRecords,
    savedArchives,
    projectBrainBuildMetadataValues,
  );
  const improveAction = buildReleaseCenterImproveAction(projectId, releaseQualityScore, guidanceItems);
  const releaseReadinessExport = buildReleaseReadinessExport(
    project,
    releaseRcGoNoGo,
    releaseQualityScore,
    improveAction,
    guidanceItems,
    new Date().toISOString(),
  );
  const readinessProofState = {
    rcGoNoGo: releaseRcGoNoGo,
    qualityScore: releaseQualityScore,
    evidenceRecordIds: releaseEvidenceRecords.map((item) => item.id),
  };
  const savedReadinessProofs = savedArchives.filter(isReleaseReadinessProofRecord);
  const latestReadinessProof = savedReadinessProofs[0];
  const latestReadinessProofFreshness = latestReadinessProof
    ? buildReleaseReadinessProofFreshness(latestReadinessProof, readinessProofState)
    : undefined;
  const releaseOperatorChecklist = buildReleaseOperatorChecklist(
    projectId,
    requiredItems,
    releaseRcGoNoGo,
    releaseQualityScore,
    savedArchives.length,
    latestReadinessProofFreshness,
    providedBuildMetadata,
    projectBrainBuildMetadataValues.length,
    improveAction,
  );

  const saveCurrentArchive = () => {
    const now = new Date().toISOString();
    const timestampSlug = now
      .replaceAll("-", "")
      .replaceAll(":", "")
      .replaceAll(".", "")
      .replaceAll("T", "")
      .replaceAll("Z", "")
      .slice(0, 14);
    const record: ReleaseArchiveRecord = {
      id: `release-archive-${project.id}-${timestampSlug}`,
      projectId,
      title: `${project.name} release archive snapshot`,
      summary: `${releaseRcGoNoGo.label}. ${releaseRcGoNoGo.summary}`,
      filename: releaseNoteArchive.filename,
      markdown: releaseNoteArchive.markdown,
      createdAt: now,
      updatedAt: now,
      createdBy: "operator",
      source: "runtime-readiness",
      status: archiveStatusFromDecision(releaseRcGoNoGo.decision),
      decision: releaseRcGoNoGo.decision,
      verdictLabel: releaseRcGoNoGo.label,
      evidenceRecordIds: releaseEvidenceRecords.map((item) => item.id),
      buildMetadata: projectBrainBuildMetadataValues.map((item) => ({ ...item })),
      tagChecklistFilename: releaseTagChecklist.filename,
      notes: "Saved from Release Center cockpit.",
    };
    const saved = saveReleaseArchiveRecord(projectId, record);
    if (saved) showSuccess("Release archive snapshot saved");
  };

  const saveReadinessExportProof = () => {
    const now = new Date().toISOString();
    const timestampSlug = now
      .replaceAll("-", "")
      .replaceAll(":", "")
      .replaceAll(".", "")
      .replaceAll("T", "")
      .replaceAll("Z", "")
      .slice(0, 14);
    const record: ReleaseArchiveRecord = {
      id: `release-readiness-${project.id}-${timestampSlug}`,
      projectId,
      title: `${project.name} readiness summary proof`,
      summary: releaseReadinessExport.summary,
      filename: releaseReadinessExport.filename,
      markdown: releaseReadinessExport.markdown,
      createdAt: now,
      updatedAt: now,
      createdBy: "operator",
      source: "runtime-readiness",
      status: archiveStatusFromDecision(releaseRcGoNoGo.decision),
      decision: releaseRcGoNoGo.decision,
      verdictLabel: releaseRcGoNoGo.label,
      evidenceRecordIds: releaseEvidenceRecords.map((item) => item.id),
      buildMetadata: projectBrainBuildMetadataValues.map((item) => ({ ...item })),
      tagChecklistFilename: releaseTagChecklist.filename,
      notes: "Saved from Release Center readiness export as operator proof.",
    };
    const saved = saveReleaseArchiveRecord(projectId, record);
    if (saved) showSuccess("Release readiness proof saved");
  };

  const copyText = async (text: string, label: string) => {
    await navigator.clipboard?.writeText(text);
    showSuccess(`${label} copied`);
  };

  const buildReadinessProofComparison = () => {
    if (!latestReadinessProof || !latestReadinessProofFreshness) {
      return [
        `# ${project.name} Readiness Proof Comparison`,
        "",
        "No saved readiness proof exists yet.",
        "",
        `Current decision: ${releaseRcGoNoGo.label}`,
        `Current quality: ${releaseQualityScore.score}/${releaseQualityScore.maxScore} (${releaseQualityScore.percentage}%)`,
        `Current evidence records: ${releaseEvidenceRecords.length}`,
      ].join("\n");
    }

    return [
      `# ${project.name} Readiness Proof Comparison`,
      "",
      `Proof: ${latestReadinessProof.title}`,
      `Filename: ${latestReadinessProof.filename}`,
      `Freshness: ${latestReadinessProofFreshness.label}`,
      "",
      "## Saved State",
      "",
      `- Decision: ${latestReadinessProof.verdictLabel}`,
      `- Quality: ${latestReadinessProofFreshness.storedQualityScore != null && latestReadinessProofFreshness.storedQualityMaxScore != null ? `${latestReadinessProofFreshness.storedQualityScore}/${latestReadinessProofFreshness.storedQualityMaxScore}` : "Needs review"}`,
      `- Evidence records: ${latestReadinessProof.evidenceRecordIds.length}`,
      "",
      "## Current State",
      "",
      `- Decision: ${releaseRcGoNoGo.label}`,
      `- Quality: ${releaseQualityScore.score}/${releaseQualityScore.maxScore} (${releaseQualityScore.percentage}%)`,
      `- Evidence records: ${releaseEvidenceRecords.length}`,
      "",
      "## Difference Notes",
      "",
      ...latestReadinessProofFreshness.reasons.map((reason) => `- ${reason}`),
      "",
      "## Recommended Action",
      "",
      `- ${latestReadinessProofFreshness.actionLabel}: ${latestReadinessProofFreshness.actionSummary}`,
    ].join("\n");
  };
  const proofActionQueueItems = attentionGuidanceItems.length ? attentionGuidanceItems : guidanceItems.slice(0, 3);
  const buildProofActionQueue = () => [
    `# ${project.name} Release Proof Action Queue`,
    "",
    `RC decision: ${releaseRcGoNoGo.label}`,
    `Release quality: ${releaseQualityScore.score}/${releaseQualityScore.maxScore} (${releaseQualityScore.percentage}%)`,
    `Open proof actions: ${attentionGuidanceItems.length}`,
    "",
    "## Ordered Actions",
    "",
    ...proofActionQueueItems.flatMap((item, index) => [
      `${index + 1}. ${item.label} - ${item.badge}`,
      `   - Status: ${item.status}`,
      `   - Action: ${item.primaryActionLabel}`,
      `   - Destination: ${item.primaryRoute}`,
      `   - Summary: ${item.summary}`,
      item.proofTitle ? `   - Proof: ${item.proofTitle}` : undefined,
      item.command ? `   - Command: ${item.command}` : undefined,
      item.secondaryRoute ? `   - Secondary: ${item.secondaryActionLabel} (${item.secondaryRoute})` : undefined,
      "",
    ].filter(Boolean) as string[]),
  ].join("\n");
  const releaseFlowItems = [
    {
      id: "flow-next-action",
      label: "1. Act on the next item",
      summary: releaseOperatorChecklist.nextItem.summary,
      badge: releaseOperatorChecklist.nextItem.status,
      route: releaseOperatorChecklist.nextItem.route,
      action: releaseOperatorChecklist.nextItem.ctaLabel,
    },
    {
      id: "flow-verdict",
      label: "2. Confirm verdict",
      summary: releaseRcGoNoGo.summary,
      badge: releaseRcGoNoGo.label,
      route: "#final-rc-decision",
      action: "Review verdict",
    },
    {
      id: "flow-proof",
      label: "3. Close proof gaps",
      summary: attentionGuidanceItems.length
        ? `${attentionGuidanceItems.length} proof action${attentionGuidanceItems.length === 1 ? "" : "s"} still need attention.`
        : "All proof guidance items are clear.",
      badge: attentionGuidanceItems.length ? "action" : "clear",
      route: "#proof-action-queue",
      action: "Open proof queue",
    },
    {
      id: "flow-archive",
      label: "4. Preserve release state",
      summary: latestReadinessProofFreshness?.summary ?? "Save readiness proof and archive snapshots once the visible state is accurate.",
      badge: latestReadinessProofFreshness?.label ?? "proof needed",
      route: "#readiness-proof-freshness",
      action: "Review proof freshness",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Releasecentrum"
        subtitle="Zie meteen of deze release klaar is, wat haar blokkeert en welke actie nu telt."
      />

      <Card id="final-rc-decision" className={releaseRcGoNoGo.decision === "blocked" ? "scroll-mt-24 border-l-4 border-l-destructive bg-destructive/5" : releaseRcGoNoGo.decision === "hold" ? "scroll-mt-24 border-l-4 border-l-amber-500 bg-amber-500/5" : "scroll-mt-24 border-l-4 border-l-emerald-500 bg-emerald-500/5"}>
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={releaseRcGoNoGo.decision === "blocked" ? "destructive" : releaseRcGoNoGo.decision === "hold" ? "default" : "secondary"}>
                  {releaseDecisionLabels[releaseRcGoNoGo.decision]}
                </Badge>
                <Badge variant="outline">kwaliteit {releaseQualityScore.percentage}%</Badge>
                <Badge variant="outline">{readyRequiredItems}/{requiredItems.length} bewijssoorten gereed</Badge>
              </div>
              <div>
                <h2 className="flex items-center gap-2 text-xl font-semibold">
                  {releaseRcGoNoGo.decision === "go" ? <CheckCircle2 size={22} /> : releaseRcGoNoGo.decision === "hold" ? <TriangleAlert size={22} /> : <ShieldAlert size={22} />}
                  {releaseDecisionLabels[releaseRcGoNoGo.decision]}
                </h2>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{releaseDecisionSummaries[releaseRcGoNoGo.decision]}</p>
              </div>
              <div className="rounded-lg border bg-background/80 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Nu doen</p>
                <p className="mt-1 font-semibold">{releaseDecisionNextActions[releaseRcGoNoGo.decision]}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Open de belangrijkste actie om het huidige verdict stap voor stap te verbeteren.
                </p>
              </div>
              {(blockers.length || warnings.length) ? (
                <p className="text-sm text-muted-foreground">{blockers.length} blokkade(s) · {warnings.length} waarschuwing(en)</p>
              ) : (
                <p className="text-sm text-emerald-700">Geen open blokkades of waarschuwingen.</p>
              )}
            </div>
            <div className="shrink-0">
              {improveAction ? (
                <Button data-page-primary="true" asChild>
                  <Link to={improveAction.route}>
                    <ArrowUpRight size={16} className="mr-2" /> Belangrijkste blokkade oplossen
                  </Link>
                </Button>
              ) : (
                <Button data-page-primary="true" onClick={saveCurrentArchive}>
                  <PackageCheck size={16} className="mr-2" /> Releasesnapshot bewaren
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <details
        className="group rounded-xl border bg-card shadow-sm"
        open={detailsOpen}
        onToggle={(event) => setDetailsOpen(event.currentTarget.open)}
      >
        <summary className="cursor-pointer list-none rounded-xl p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold">Volledige release-analyse</p>
              <p className="text-sm text-muted-foreground">Proces, checklist, bewijsdetails, archieven, exports en diagnostiek.</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline">{releaseEvidenceRecords.length} bewijsstukken</Badge>
              <span className="text-sm font-medium text-primary group-open:hidden">Openen</span>
              <span className="hidden text-sm font-medium text-primary group-open:inline">Sluiten</span>
            </div>
          </div>
        </summary>
        <div className="space-y-6 border-t p-4">

      <ReleaseAnalysisOverview
        projectId={projectId}
        checklist={releaseOperatorChecklist}
        qualityScore={releaseQualityScore}
        rcGoNoGo={releaseRcGoNoGo}
        flowItems={releaseFlowItems}
        releaseEvidenceCount={releaseEvidenceRecords.length}
        operatorProofCount={operatorRecords.length}
        smokeProofCount={smokeRecords.length}
        reviewRecordCount={reviewRecords.length}
        readyRequiredItemCount={readyRequiredItems}
        requiredItemCount={requiredItems.length}
        savedArchiveCount={savedArchives.length}
        latestArchiveFilename={latestArchive?.filename}
        providedBuildMetadata={providedBuildMetadata}
        totalBuildMetadata={projectBrainBuildMetadataValues.length}
        readinessProofLabel={latestReadinessProofFreshness?.label ?? "No readiness proof saved yet"}
        onSaveArchive={saveCurrentArchive}
        onCopyArchive={() => copyText(releaseNoteArchive.markdown, "Release archive")}
        onDownloadArchive={() => downloadText(releaseNoteArchive.filename, releaseNoteArchive.markdown)}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          {improveAction ? (
            <Card id="release-improve-action" className="scroll-mt-24 border-l-4 border-l-primary">
              <CardHeader>
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="default">Improve score</Badge>
                    <Badge variant={qualityVariant(improveAction.dimension.status)}>
                      {improveAction.dimension.score}/{improveAction.dimension.maxScore} {improveAction.dimension.label}
                    </Badge>
                  </div>
                  <div>
                    <CardTitle className="flex items-center gap-2"><ArrowUpRight size={18} /> {improveAction.title}</CardTitle>
                    <CardDescription className="mt-1">{improveAction.summary}</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="rounded-md border bg-muted/30 p-2 text-xs leading-5 text-muted-foreground">{improveAction.impact}</p>
                {improveAction.command ? (
                  <pre tabIndex={0} aria-label="Scrollable release validation command" className="max-h-28 overflow-auto rounded-md border bg-background p-2 text-[11px] leading-5 text-muted-foreground">
                    <code>{improveAction.command}</code>
                  </pre>
                ) : null}
                <Button className="w-full justify-start" asChild>
                  <Link to={improveAction.route}>
                    <ArrowUpRight size={14} className="mr-2" /> {improveAction.ctaLabel}
                  </Link>
                </Button>
                {improveAction.secondaryRoute && improveAction.secondaryLabel ? (
                  <Button className="w-full justify-start" variant="outline" asChild>
                    <Link to={improveAction.secondaryRoute}>
                      <History size={14} className="mr-2" /> {improveAction.secondaryLabel}
                    </Link>
                  </Button>
                ) : null}
                {improveAction.command ? (
                  <Button className="w-full justify-start" variant="ghost" onClick={() => copyText(improveAction.command ?? "", "Improve score command")}>
                    <ClipboardCopy size={14} className="mr-2" /> Copy improve command
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          <ReleaseQualityScoreCard qualityScore={releaseQualityScore} />

          <Card id="proof-action-queue" className="scroll-mt-24 border-l-4 border-l-primary bg-primary/5">
            <CardHeader>
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={attentionGuidanceItems.length ? "default" : "secondary"}>
                      {attentionGuidanceItems.length ? `${attentionGuidanceItems.length} open action(s)` : "No open proof actions"}
                    </Badge>
                    <Badge variant="outline">Operator queue</Badge>
                  </div>
                  <CardTitle className="mt-3 flex items-center gap-2"><ClipboardCheck size={18} /> Proof action queue</CardTitle>
                  <CardDescription>
                    Work this queue from top to bottom before saving readiness proof or preparing a release tag.
                  </CardDescription>
                </div>
                <Button size="sm" variant="outline" onClick={() => copyText(buildProofActionQueue(), "Proof action queue")}>
                  <ClipboardCopy size={14} className="mr-2" /> Copy queue
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {proofActionQueueItems.map((item, index) => (
                <div key={item.id} className="rounded-lg border bg-background p-3">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-muted text-xs font-semibold">{index + 1}</span>
                        <Badge variant={guidanceVariant(item.status)}>{item.badge}</Badge>
                        <Badge variant="outline">{item.status}</Badge>
                      </div>
                      <p className="mt-3 font-semibold">{item.label}</p>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.summary}</p>
                      {item.proofTitle ? (
                        <p className="mt-2 rounded-md border bg-muted/30 p-2 text-xs text-muted-foreground">
                          Current proof: <span className="font-medium text-foreground">{item.proofTitle}</span>
                        </p>
                      ) : null}
                      {item.command ? (
                        <pre tabIndex={0} aria-label="Scrollable release proof command" className="mt-3 max-h-24 overflow-auto rounded-md border bg-muted/40 p-2 text-[11px] leading-5 text-muted-foreground">
                          <code>{item.command}</code>
                        </pre>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2 lg:w-48 lg:flex-col">
                      <Button size="sm" asChild>
                        <Link to={item.primaryRoute}>
                          <ExternalLink size={14} className="mr-2" /> {item.primaryActionLabel}
                        </Link>
                      </Button>
                      {item.secondaryRoute && item.secondaryActionLabel ? (
                        <Button size="sm" variant="outline" asChild>
                          <Link to={item.secondaryRoute}>
                            <History size={14} className="mr-2" /> {item.secondaryActionLabel}
                          </Link>
                        </Button>
                      ) : null}
                      {item.command ? (
                        <Button size="sm" variant="ghost" onClick={() => copyText(item.command ?? "", `${item.label} command`)}>
                          <ClipboardCopy size={14} className="mr-2" /> Copy command
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card id="proof-guidance" className="scroll-mt-24">
            <CardHeader>
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2"><ClipboardCheck size={18} /> Proof guidance</CardTitle>
                  <CardDescription>
                    Direct next actions for missing, unreviewed or rejected release proof. This turns the cockpit into the release worklist.
                  </CardDescription>
                </div>
                <Badge variant={attentionGuidanceItems.length ? "default" : "secondary"}>
                  {attentionGuidanceItems.length ? `${attentionGuidanceItems.length} action(s)` : "All proof clear"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="grid gap-3 lg:grid-cols-2">
              {guidanceItems.map((item) => (
                <div key={item.id} className="rounded-lg border bg-background p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold">{item.label}</p>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.summary}</p>
                    </div>
                    <Badge variant={guidanceVariant(item.status)}>{item.badge}</Badge>
                  </div>
                  {item.proofTitle ? (
                    <p className="mt-3 rounded-md border bg-muted/30 p-2 text-xs text-muted-foreground">
                      Proof: <span className="font-medium text-foreground">{item.proofTitle}</span>
                    </p>
                  ) : null}
                  {item.command ? (
                    <pre tabIndex={0} aria-label="Scrollable release checklist command" className="mt-3 max-h-28 overflow-auto rounded-md border bg-muted/40 p-2 text-[11px] leading-5 text-muted-foreground">
                      <code>{item.command}</code>
                    </pre>
                  ) : null}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant={item.status === "ready" ? "outline" : "default"} asChild>
                      <Link to={item.primaryRoute}>
                        <ExternalLink size={14} className="mr-2" /> {item.primaryActionLabel}
                      </Link>
                    </Button>
                    {item.secondaryRoute && item.secondaryActionLabel ? (
                      <Button size="sm" variant="outline" asChild>
                        <Link to={item.secondaryRoute}>
                          <History size={14} className="mr-2" /> {item.secondaryActionLabel}
                        </Link>
                      </Button>
                    ) : null}
                    {item.command ? (
                      <Button size="sm" variant="ghost" onClick={() => copyText(item.command ?? "", `${item.label} command`)}>
                        <ClipboardCopy size={14} className="mr-2" /> Copy command
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card id="required-proof" className="scroll-mt-24">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><FileCheck2 size={18} /> Required proof</CardTitle>
              <CardDescription>Each required category needs captured proof and accepted review before RC tagging is safe.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-2">
              {requiredItems.map((item) => (
                <div key={item.id} className="rounded-lg border bg-background p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{item.label}</p>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.detail}</p>
                    </div>
                    <Badge variant={statusVariant(item.status)}>{item.status}</Badge>
                  </div>
                  {item.record ? (
                    <div className="mt-3 rounded-md border bg-muted/30 p-2 text-xs">
                      <p className="font-medium">{item.record.title}</p>
                      <p className="mt-1 text-muted-foreground">{releaseEvidenceRetentionLabels[getReleaseEvidenceRetentionClass(item.record)]}</p>
                    </div>
                  ) : (
                    <p className="mt-3 rounded-md border border-dashed p-2 text-xs text-muted-foreground">No matching proof record yet.</p>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card id="readiness-proof-freshness" className="scroll-mt-24">
            <CardHeader>
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2"><FileCheck2 size={18} /> Readiness proof freshness</CardTitle>
                  <CardDescription>Shows whether the latest saved readiness proof still matches the current decision, quality score and evidence set.</CardDescription>
                </div>
                <Badge variant={readinessProofVariant(latestReadinessProofFreshness?.status ?? "review")}>
                  {latestReadinessProofFreshness?.label ?? "No readiness proof saved"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {latestReadinessProof && latestReadinessProofFreshness ? (
                <>
                  <div className="rounded-lg border bg-background p-3">
                    <p className="font-semibold">{latestReadinessProof.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{latestReadinessProof.filename}</p>
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">{latestReadinessProofFreshness.summary}</p>
                  </div>
                  <div className="grid gap-2 md:grid-cols-3">
                    <p className="rounded-md border bg-muted/30 p-2 text-xs">Saved decision: <span className="font-medium text-foreground">{latestReadinessProof.verdictLabel}</span></p>
                    <p className="rounded-md border bg-muted/30 p-2 text-xs">Current decision: <span className="font-medium text-foreground">{releaseRcGoNoGo.label}</span></p>
                    <p className="rounded-md border bg-muted/30 p-2 text-xs">
                      Saved score: <span className="font-medium text-foreground">
                        {latestReadinessProofFreshness.storedQualityScore != null && latestReadinessProofFreshness.storedQualityMaxScore != null
                          ? `${latestReadinessProofFreshness.storedQualityScore}/${latestReadinessProofFreshness.storedQualityMaxScore}`
                          : "Needs review"}
                      </span>
                    </p>
                  </div>
                  <div className="space-y-2">
                    {latestReadinessProofFreshness.reasons.map((reason) => (
                      <div key={reason} className="rounded-md border bg-muted/30 p-2 text-xs text-muted-foreground">{reason}</div>
                    ))}
                  </div>
                  <div className="rounded-lg border bg-muted/30 p-3">
                    <p className="font-semibold">{latestReadinessProofFreshness.actionLabel}</p>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">{latestReadinessProofFreshness.actionSummary}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" onClick={saveReadinessExportProof}>
                        <PackageCheck size={14} className="mr-2" /> Refresh readiness proof
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => copyText(buildReadinessProofComparison(), "Readiness proof comparison")}>
                        <ClipboardCopy size={14} className="mr-2" /> Copy proof comparison
                      </Button>
                      {improveAction ? (
                        <Button size="sm" variant="outline" asChild>
                          <Link to={improveAction.route}>
                            <ArrowUpRight size={14} className="mr-2" /> Resolve proof changes
                          </Link>
                        </Button>
                      ) : null}
                      <Button size="sm" variant="ghost" asChild>
                        <Link to={`/projects/${projectId}/history?proofFilter=release-proof&releaseEvidenceScope=operator&focus=readiness-proof#release-proof-history`}>
                          <History size={14} className="mr-2" /> Review proof history
                        </Link>
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                  <p>No saved readiness proof yet. Use Save readiness proof after the visible score and blockers represent the release state you want to preserve.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" onClick={saveReadinessExportProof}>
                      <PackageCheck size={14} className="mr-2" /> Refresh readiness proof
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => copyText(buildReadinessProofComparison(), "Readiness proof comparison")}>
                      <ClipboardCopy size={14} className="mr-2" /> Copy proof comparison
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card id="saved-release-archives" className="scroll-mt-24">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Archive size={18} /> Saved release archives</CardTitle>
              <CardDescription>Durable archive snapshots saved from History or this Release Center.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {savedArchives.length ? savedArchives.map((archive) => {
                const proofFreshness = buildReleaseReadinessProofFreshness(archive, readinessProofState);

                return (
                  <div key={archive.id} className="rounded-lg border bg-background p-3">
                    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={statusVariant(archive.status)}>{archive.status}</Badge>
                          <Badge variant="outline">{archive.verdictLabel}</Badge>
                          {proofFreshness.isReadinessProof ? (
                            <Badge variant={readinessProofVariant(proofFreshness.status)}>{proofFreshness.label}</Badge>
                          ) : null}
                        </div>
                        <p className="mt-2 truncate font-semibold">{archive.title}</p>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">{archive.filename}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{new Date(archive.createdAt).toLocaleString()} | {archive.evidenceRecordIds.length} evidence record(s)</p>
                        {proofFreshness.isReadinessProof ? (
                          <p className="mt-2 rounded-md border bg-muted/30 p-2 text-xs leading-5 text-muted-foreground">{proofFreshness.summary}</p>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" asChild>
                          <Link to={`/projects/${projectId}/history?entryId=${encodeURIComponent(`release-archive-saved:${archive.id}`)}&proofFilter=release-proof&releaseEvidenceScope=operator#release-proof-history`}>
                            <ExternalLink size={14} className="mr-2" /> Open
                          </Link>
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => copyText(archive.markdown, "Saved archive")}>
                          <ClipboardCopy size={14} className="mr-2" /> Copy
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => downloadText(archive.filename, archive.markdown)}>
                          <Download size={14} className="mr-2" /> Download
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              }) : (
                <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                  No saved release archive yet. Save the current archive snapshot when the visible evidence matches the release candidate you want to preserve.
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card id="operator-actions" className="scroll-mt-24">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Terminal size={18} /> Operator actions</CardTitle>
              <CardDescription>Manual steps stay explicit. ProjectBrain prepares evidence; it does not tag or push automatically.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="rounded-lg border bg-muted/30 p-3 text-xs">
                <p className="font-semibold text-foreground">Release readiness export</p>
                <p className="mt-1 leading-5 text-muted-foreground">{releaseReadinessExport.summary}</p>
              </div>
              <Button className="w-full justify-start" variant="outline" onClick={() => copyText(releaseReadinessExport.markdown, "Release readiness summary")}>
                <ClipboardCopy size={14} className="mr-2" /> Copy readiness summary
              </Button>
              <Button className="w-full justify-start" variant="outline" onClick={() => downloadText(releaseReadinessExport.filename, releaseReadinessExport.markdown)}>
                <Download size={14} className="mr-2" /> Download readiness summary
              </Button>
              <Button className="w-full justify-start" onClick={saveReadinessExportProof}>
                <PackageCheck size={14} className="mr-2" /> Save readiness proof
              </Button>
              <Button className="w-full justify-start" asChild>
                <Link to={`/projects/${projectId}/runtime#release-evidence`}>
                  <ShieldCheck size={14} className="mr-2" /> Capture or review release proof
                </Link>
              </Button>
              <Button className="w-full justify-start" variant="outline" asChild>
                <Link to={`/projects/${projectId}/history?proofFilter=release-proof&releaseEvidenceScope=operator#release-proof-history`}>
                  <History size={14} className="mr-2" /> Inspect operator proof timeline
                </Link>
              </Button>
              <Button className="w-full justify-start" variant="outline" onClick={() => copyText(releaseTagChecklist.markdown, "Tag checklist")}>
                <ClipboardCopy size={14} className="mr-2" /> Copy tag checklist
              </Button>
              <Button className="w-full justify-start" variant="outline" onClick={() => downloadText(releaseTagChecklist.filename, releaseTagChecklist.markdown)}>
                <Download size={14} className="mr-2" /> Download tag checklist
              </Button>
            </CardContent>
          </Card>

          <Card id="blockers-and-warnings" className="scroll-mt-24">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><GitBranch size={18} /> Blockers and warnings</CardTitle>
              <CardDescription>What must be resolved before the release archive can represent accepted project truth.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="font-semibold">Blockers</p>
                <div className="mt-2 space-y-2">
                  {blockers.length ? blockers.map((item) => (
                    <div key={item} className="rounded-md border border-destructive/30 bg-destructive/5 p-2 text-xs">{item}</div>
                  )) : <div className="rounded-md border bg-muted/30 p-2 text-xs text-muted-foreground">No blockers in the current RC summary.</div>}
                </div>
              </div>
              <div>
                <p className="font-semibold">Warnings</p>
                <div className="mt-2 space-y-2">
                  {warnings.length ? warnings.map((item) => (
                    <div key={item} className="rounded-md border bg-amber-500/5 p-2 text-xs">{item}</div>
                  )) : <div className="rounded-md border bg-muted/30 p-2 text-xs text-muted-foreground">No warnings in the current RC summary.</div>}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card id="current-archive-contents" className="scroll-mt-24">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><PackageCheck size={18} /> Current archive contents</CardTitle>
              <CardDescription>What will be preserved when you save the current archive snapshot.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-muted-foreground">
              <p className="rounded-md border bg-background p-2">Filename: <span className="font-medium text-foreground">{releaseNoteArchive.filename}</span></p>
              <p className="rounded-md border bg-background p-2">Tag checklist: <span className="font-medium text-foreground">{releaseTagChecklist.filename}</span></p>
              <p className="rounded-md border bg-background p-2">Next action: <span className="font-medium text-foreground">{releaseRcGoNoGo.nextAction}</span></p>
            </CardContent>
          </Card>
        </div>
      </div>
        </div>
      </details>
    </div>
  );
};

export default ReleaseCenter;
