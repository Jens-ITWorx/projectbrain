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
      title: `${project.name} momentopname van releasearchief`,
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
      notes: "Bewaard vanuit het cockpit van het Releasecentrum.",
    };
    const saved = saveReleaseArchiveRecord(projectId, record);
    if (saved) showSuccess("Archiefmomentopname van release bewaard");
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
      title: `${project.name} bewijs van gereedheidssamenvatting`,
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
      notes: "Bewaard vanuit de gereedheidsexport van het Releasecentrum als bewijs van de operator.",
    };
    const saved = saveReleaseArchiveRecord(projectId, record);
    if (saved) showSuccess("Gereedheidsbewijs van release bewaard");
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
        "Er is nog geen gereedheidsbewijs bewaard.",
        "",
        `Huidige beslissing: ${releaseRcGoNoGo.label}`,
        `Huidige kwaliteit: ${releaseQualityScore.score}/${releaseQualityScore.maxScore} (${releaseQualityScore.percentage}%)`,
        `Huidige bewijsrecords: ${releaseEvidenceRecords.length}`,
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
      `- Quality: ${latestReadinessProofFreshness.storedQualityScore != null && latestReadinessProofFreshness.storedQualityMaxScore != null ? `${latestReadinessProofFreshness.storedQualityScore}/${latestReadinessProofFreshness.storedQualityMaxScore}` : "Beoordeling nodig"}`,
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
    `RC-beslissing: ${releaseRcGoNoGo.label}`,
    `Releasekwaliteit: ${releaseQualityScore.score}/${releaseQualityScore.maxScore} (${releaseQualityScore.percentage}%)`,
    `Open bewijsacties: ${attentionGuidanceItems.length}`,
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
      label: "1. Pak het volgende item aan",
      summary: releaseOperatorChecklist.nextItem.summary,
      badge: releaseOperatorChecklist.nextItem.status,
      route: releaseOperatorChecklist.nextItem.route,
      action: releaseOperatorChecklist.nextItem.ctaLabel,
    },
    {
      id: "flow-verdict",
      label: "2. Bevestig het oordeel",
      summary: releaseRcGoNoGo.summary,
      badge: releaseRcGoNoGo.label,
      route: "#final-rc-decision",
      action: "Oordeel beoordelen",
    },
    {
      id: "flow-proof",
      label: "3. Dicht de bewijslacunes",
      summary: attentionGuidanceItems.length
        ? `${attentionGuidanceItems.length} bewijsactie${attentionGuidanceItems.length === 1 ? "" : "s"} vragen nog aandacht.`
        : "Alle bewijsaanwijzingen zijn in orde.",
      badge: attentionGuidanceItems.length ? "action" : "clear",
      route: "#proof-action-queue",
      action: "Bewijswachtrij openen",
    },
    {
      id: "flow-archive",
      label: "4. Bewaar de releasestatus",
      summary: latestReadinessProofFreshness?.summary ?? "Bewaar het gereedheidsbewijs en archiefmomentopnamen zodra de zichtbare toestand klopt.",
      badge: latestReadinessProofFreshness?.label ?? "bewijs nodig",
      route: "#readiness-proof-freshness",
      action: "Actualiteit van bewijs beoordelen",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Releasecentrum"
        subtitle="Zie meteen of deze release klaar is, wat haar blokkeert en welke actie nu telt."
      />

      <Card id="final-rc-decision" className={releaseRcGoNoGo.decision === "blocked" ? "scroll-mt-24 bg-destructive/10 bg-destructive/5" : releaseRcGoNoGo.decision === "hold" ? "scroll-mt-24 bg-warning/10" : "scroll-mt-24"}>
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
              <div className="pb-tile p-3">
                <p className="text-xs font-semibold text-muted-foreground">Nu doen</p>
                <p className="mt-1 font-semibold">{releaseDecisionNextActions[releaseRcGoNoGo.decision]}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Open de belangrijkste actie om het huidige verdict stap voor stap te verbeteren.
                </p>
              </div>
              {(blockers.length || warnings.length) ? (
                <p className="text-sm text-muted-foreground">{blockers.length} {blockers.length === 1 ? "blokkade" : "blokkades"} · {warnings.length} {warnings.length === 1 ? "waarschuwing" : "waarschuwingen"}</p>
              ) : (
                <p className="text-sm text-info">Geen open blokkades of waarschuwingen.</p>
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
        readinessProofLabel={latestReadinessProofFreshness?.label ?? "Nog geen gereedheidsbewijs bewaard"}
        onSaveArchive={saveCurrentArchive}
        onCopyArchive={() => copyText(releaseNoteArchive.markdown, "Releasearchief")}
        onDownloadArchive={() => downloadText(releaseNoteArchive.filename, releaseNoteArchive.markdown)}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          {improveAction ? (
            <Card id="release-improve-action" className="scroll-mt-24">
              <CardHeader>
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="default">Score verbeteren</Badge>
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
                <p className="pb-tile p-2 text-xs leading-5 text-muted-foreground">{improveAction.impact}</p>
                {improveAction.command ? (
                  <pre tabIndex={0} aria-label="Scrollbaar commando voor releasecontrole" className="pb-tile max-h-28 overflow-auto p-2 text-[11px] leading-5 text-muted-foreground">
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
                  <Button className="w-full justify-start" variant="ghost" onClick={() => copyText(improveAction.command ?? "", "Commando om de score te verbeteren")}>
                    <ClipboardCopy size={14} className="mr-2" /> Verbetercommando kopiëren
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          <ReleaseQualityScoreCard qualityScore={releaseQualityScore} />

          <Card id="proof-action-queue" className="scroll-mt-24">
            <CardHeader>
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={attentionGuidanceItems.length ? "default" : "secondary"}>
                      {attentionGuidanceItems.length ? `${attentionGuidanceItems.length} open ${attentionGuidanceItems.length === 1 ? "actie" : "acties"}` : "Geen open bewijsacties"}
                    </Badge>
                    <Badge variant="outline">Wachtrij van de operator</Badge>
                  </div>
                  <CardTitle className="mt-3 flex items-center gap-2"><ClipboardCheck size={18} /> Wachtrij met bewijsacties</CardTitle>
                  <CardDescription>
                    Werk deze wachtrij van boven naar beneden af voordat je gereedheidsbewijs bewaart of een releasetag voorbereidt.
                  </CardDescription>
                </div>
                <Button size="sm" variant="outline" onClick={() => copyText(buildProofActionQueue(), "Wachtrij met bewijsacties")}>
                  <ClipboardCopy size={14} className="mr-2" /> Wachtrij kopiëren
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {proofActionQueueItems.map((item, index) => (
                <div key={item.id} className="pb-tile p-3">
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
                        <p className="pb-tile mt-2 p-2 text-xs text-muted-foreground">
                          Huidig bewijs: <span className="font-medium text-foreground">{item.proofTitle}</span>
                        </p>
                      ) : null}
                      {item.command ? (
                        <pre tabIndex={0} aria-label="Scrollbaar commando voor releasebewijs" className="pb-tile mt-3 max-h-24 overflow-auto p-2 text-[11px] leading-5 text-muted-foreground">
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
                          <ClipboardCopy size={14} className="mr-2" /> Commando kopiëren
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
                  <CardTitle className="flex items-center gap-2"><ClipboardCheck size={18} /> Bewijsaanwijzingen</CardTitle>
                  <CardDescription>
                    Directe vervolgacties voor ontbrekend, niet beoordeeld of afgewezen releasebewijs. Hiermee wordt het cockpit de werklijst van de release.
                  </CardDescription>
                </div>
                <Badge variant={attentionGuidanceItems.length ? "default" : "secondary"}>
                  {attentionGuidanceItems.length ? `${attentionGuidanceItems.length} ${attentionGuidanceItems.length === 1 ? "action" : "actions"}` : "Al het bewijs in orde"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="grid gap-3 lg:grid-cols-2">
              {guidanceItems.map((item) => (
                <div key={item.id} className="pb-tile p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold">{item.label}</p>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.summary}</p>
                    </div>
                    <Badge variant={guidanceVariant(item.status)}>{item.badge}</Badge>
                  </div>
                  {item.proofTitle ? (
                    <p className="pb-tile mt-3 p-2 text-xs text-muted-foreground">
                      Bewijs: <span className="font-medium text-foreground">{item.proofTitle}</span>
                    </p>
                  ) : null}
                  {item.command ? (
                    <pre tabIndex={0} aria-label="Scrollbaar commando voor releasechecklist" className="pb-tile mt-3 max-h-28 overflow-auto p-2 text-[11px] leading-5 text-muted-foreground">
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
                        <ClipboardCopy size={14} className="mr-2" /> Commando kopiëren
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card id="required-proof" className="scroll-mt-24">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><FileCheck2 size={18} /> Vereist bewijs</CardTitle>
              <CardDescription>Elke vereiste categorie heeft vastgelegd bewijs en een goedgekeurde beoordeling nodig voordat taggen van de RC veilig is.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-2">
              {requiredItems.map((item) => (
                <div key={item.id} className="pb-tile p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{item.label}</p>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.detail}</p>
                    </div>
                    <Badge variant={statusVariant(item.status)}>{item.status}</Badge>
                  </div>
                  {item.record ? (
                    <div className="pb-tile mt-3 p-2 text-xs">
                      <p className="font-medium">{item.record.title}</p>
                      <p className="mt-1 text-muted-foreground">{releaseEvidenceRetentionLabels[getReleaseEvidenceRetentionClass(item.record)]}</p>
                    </div>
                  ) : (
                    <p className="mt-3 rounded-md border border-dashed p-2 text-xs text-muted-foreground">Nog geen passend bewijsrecord.</p>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card id="readiness-proof-freshness" className="scroll-mt-24">
            <CardHeader>
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2"><FileCheck2 size={18} /> Actualiteit van gereedheidsbewijs</CardTitle>
                  <CardDescription>Toont of het laatst bewaarde gereedheidsbewijs nog overeenkomt met de huidige beslissing, kwaliteitsscore en bewijsset.</CardDescription>
                </div>
                <Badge variant={readinessProofVariant(latestReadinessProofFreshness?.status ?? "review")}>
                  {latestReadinessProofFreshness?.label ?? "Geen gereedheidsbewijs bewaard"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {latestReadinessProof && latestReadinessProofFreshness ? (
                <>
                  <div className="pb-tile p-3">
                    <p className="font-semibold">{latestReadinessProof.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{latestReadinessProof.filename}</p>
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">{latestReadinessProofFreshness.summary}</p>
                  </div>
                  <div className="grid gap-2 md:grid-cols-3">
                    <p className="pb-tile p-2 text-xs">Bewaarde beslissing: <span className="font-medium text-foreground">{latestReadinessProof.verdictLabel}</span></p>
                    <p className="pb-tile p-2 text-xs">Huidige beslissing: <span className="font-medium text-foreground">{releaseRcGoNoGo.label}</span></p>
                    <p className="pb-tile p-2 text-xs">
                      Bewaarde score: <span className="font-medium text-foreground">
                        {latestReadinessProofFreshness.storedQualityScore != null && latestReadinessProofFreshness.storedQualityMaxScore != null
                          ? `${latestReadinessProofFreshness.storedQualityScore}/${latestReadinessProofFreshness.storedQualityMaxScore}`
                          : "Beoordeling nodig"}
                      </span>
                    </p>
                  </div>
                  <div className="space-y-2">
                    {latestReadinessProofFreshness.reasons.map((reason) => (
                      <div key={reason} className="pb-tile p-2 text-xs text-muted-foreground">{reason}</div>
                    ))}
                  </div>
                  <div className="pb-tile p-3">
                    <p className="font-semibold">{latestReadinessProofFreshness.actionLabel}</p>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">{latestReadinessProofFreshness.actionSummary}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" onClick={saveReadinessExportProof}>
                        <PackageCheck size={14} className="mr-2" /> Gereedheidsbewijs vernieuwen
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => copyText(buildReadinessProofComparison(), "Vergelijking van gereedheidsbewijs")}>
                        <ClipboardCopy size={14} className="mr-2" /> Bewijsvergelijking kopiëren
                      </Button>
                      {improveAction ? (
                        <Button size="sm" variant="outline" asChild>
                          <Link to={improveAction.route}>
                            <ArrowUpRight size={14} className="mr-2" /> Bewijswijzigingen oplossen
                          </Link>
                        </Button>
                      ) : null}
                      <Button size="sm" variant="ghost" asChild>
                        <Link to={`/projects/${projectId}/history?proofFilter=release-proof&releaseEvidenceScope=operator&focus=readiness-proof#release-proof-history`}>
                          <History size={14} className="mr-2" /> Bewijsgeschiedenis bekijken
                        </Link>
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                  <p>Nog geen gereedheidsbewijs bewaard. Gebruik Gereedheidsbewijs bewaren zodra de zichtbare score en blokkades de releasestatus weergeven die je wilt bewaren.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" onClick={saveReadinessExportProof}>
                      <PackageCheck size={14} className="mr-2" /> Gereedheidsbewijs vernieuwen
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => copyText(buildReadinessProofComparison(), "Vergelijking van gereedheidsbewijs")}>
                      <ClipboardCopy size={14} className="mr-2" /> Bewijsvergelijking kopiëren
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card id="saved-release-archives" className="scroll-mt-24">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Archive size={18} /> Bewaarde releasearchieven</CardTitle>
              <CardDescription>Blijvende archiefmomentopnamen, bewaard vanuit Geschiedenis of dit Releasecentrum.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {savedArchives.length ? savedArchives.map((archive) => {
                const proofFreshness = buildReleaseReadinessProofFreshness(archive, readinessProofState);

                return (
                  <div key={archive.id} className="pb-tile p-3">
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
                        <p className="mt-1 text-xs text-muted-foreground">{new Date(archive.createdAt).toLocaleString()} | {archive.evidenceRecordIds.length} {archive.evidenceRecordIds.length === 1 ? "bewijsrecord" : "bewijsrecords"}</p>
                        {proofFreshness.isReadinessProof ? (
                          <p className="pb-tile mt-2 p-2 text-xs leading-5 text-muted-foreground">{proofFreshness.summary}</p>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" asChild>
                          <Link to={`/projects/${projectId}/history?entryId=${encodeURIComponent(`release-archive-saved:${archive.id}`)}&proofFilter=release-proof&releaseEvidenceScope=operator#release-proof-history`}>
                            <ExternalLink size={14} className="mr-2" /> Openen
                          </Link>
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => copyText(archive.markdown, "Bewaard archief")}>
                          <ClipboardCopy size={14} className="mr-2" /> Kopiëren
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => downloadText(archive.filename, archive.markdown)}>
                          <Download size={14} className="mr-2" /> Downloaden
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              }) : (
                <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                  Nog geen bewaard releasearchief. Bewaar de huidige archiefmomentopname zodra het zichtbare bewijs overeenkomt met de releasekandidaat die je wilt bewaren.
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card id="operator-actions" className="scroll-mt-24">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Terminal size={18} /> Acties voor de operator</CardTitle>
              <CardDescription>Handmatige stappen blijven expliciet. ProjectBrain bereidt bewijs voor; het tagt of pusht niet automatisch.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="pb-tile p-3 text-xs">
                <p className="font-semibold text-foreground">Gereedheidsexport van release</p>
                <p className="mt-1 leading-5 text-muted-foreground">{releaseReadinessExport.summary}</p>
              </div>
              <Button className="w-full justify-start" variant="outline" onClick={() => copyText(releaseReadinessExport.markdown, "Gereedheidssamenvatting van release")}>
                <ClipboardCopy size={14} className="mr-2" /> Gereedheidssamenvatting kopiëren
              </Button>
              <Button className="w-full justify-start" variant="outline" onClick={() => downloadText(releaseReadinessExport.filename, releaseReadinessExport.markdown)}>
                <Download size={14} className="mr-2" /> Gereedheidssamenvatting downloaden
              </Button>
              <Button className="w-full justify-start" onClick={saveReadinessExportProof}>
                <PackageCheck size={14} className="mr-2" /> Gereedheidsbewijs bewaren
              </Button>
              <Button className="w-full justify-start" asChild>
                <Link to={`/projects/${projectId}/runtime#release-evidence`}>
                  <ShieldCheck size={14} className="mr-2" /> Releasebewijs vastleggen of beoordelen
                </Link>
              </Button>
              <Button className="w-full justify-start" variant="outline" asChild>
                <Link to={`/projects/${projectId}/history?proofFilter=release-proof&releaseEvidenceScope=operator#release-proof-history`}>
                  <History size={14} className="mr-2" /> Tijdlijn van operatorbewijs bekijken
                </Link>
              </Button>
              <Button className="w-full justify-start" variant="outline" onClick={() => copyText(releaseTagChecklist.markdown, "Tagchecklist")}>
                <ClipboardCopy size={14} className="mr-2" /> Tagchecklist kopiëren
              </Button>
              <Button className="w-full justify-start" variant="outline" onClick={() => downloadText(releaseTagChecklist.filename, releaseTagChecklist.markdown)}>
                <Download size={14} className="mr-2" /> Tagchecklist downloaden
              </Button>
            </CardContent>
          </Card>

          <Card id="blockers-and-warnings" className="scroll-mt-24">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><GitBranch size={18} /> Blokkades en waarschuwingen</CardTitle>
              <CardDescription>Wat moet worden opgelost voordat het releasearchief vastgestelde projectkennis kan vertegenwoordigen.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="font-semibold">Blokkades</p>
                <div className="mt-2 space-y-2">
                  {blockers.length ? blockers.map((item) => (
                    <div key={item} className="rounded-md border border-destructive/30 bg-destructive/5 p-2 text-xs">{item}</div>
                  )) : <div className="pb-tile p-2 text-xs text-muted-foreground">Geen blokkades in de huidige RC-samenvatting.</div>}
                </div>
              </div>
              <div>
                <p className="font-semibold">Waarschuwingen</p>
                <div className="mt-2 space-y-2">
                  {warnings.length ? warnings.map((item) => (
                    <div key={item} className="pb-tile bg-warning/10 p-2 text-xs">{item}</div>
                  )) : <div className="pb-tile p-2 text-xs text-muted-foreground">Geen waarschuwingen in de huidige RC-samenvatting.</div>}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card id="current-archive-contents" className="scroll-mt-24">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><PackageCheck size={18} /> Huidige inhoud van het archief</CardTitle>
              <CardDescription>Wat wordt bewaard als je de huidige archiefmomentopname bewaart.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-muted-foreground">
              <p className="pb-tile p-2">Bestandsnaam: <span className="font-medium text-foreground">{releaseNoteArchive.filename}</span></p>
              <p className="pb-tile p-2">Tagchecklist: <span className="font-medium text-foreground">{releaseTagChecklist.filename}</span></p>
              <p className="pb-tile p-2">Volgende actie: <span className="font-medium text-foreground">{releaseRcGoNoGo.nextAction}</span></p>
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
