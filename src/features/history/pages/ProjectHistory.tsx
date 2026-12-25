"use client";

import { isRouteAvailable } from "@/shared/lib/labRoutes";
import { valueLabel } from "@/shared/lib/valueLabels";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArchiveX,
  BrainCircuit,
  ClipboardCopy,
  Download,
  ExternalLink,
  FileText,
  History,
  Image,
  Library,
  ListChecks,
  ScrollText,
  Search,
  Sparkles,
  GitBranch,
  Terminal,
  TerminalSquare,
  Table2,
  FileSearch,
  MessageCircleWarning,
  MessageSquareText,
  PackageCheck,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Textarea } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { LiveActivityStream } from "@/features/history/components/LiveActivityStream";
import { ConfirmActionButton } from "@/shared/components/ConfirmActionButton";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { useProject } from "@/shared/contexts/ProjectContext";
import { getBuildsForProject, getSnapshotsForProject } from "@/shared/lib/projectbrainSelectors";
import { useOperationRuntime } from "@/features/operations/lib/operationRuntime";
import { showSuccess } from "@/utils/toast";
import { getCodexSkillById } from "@/shared/lib/codexSkills";
import { getGuidedSessionClosureState, guidedSessionClosureLabels } from "@/shared/lib/evidenceClosure";
import { reviewDecisionReceiptHistoryEntryId } from "@/shared/lib/reviewDecisionReceipt";
import { buildReleaseEvidenceLane } from "@/shared/lib/releaseEvidenceLane";
import { projectBrainBuildMetadataValues } from "@/shared/lib/buildMetadata";
import { buildReleaseNoteArchive } from "@/shared/lib/releaseNoteArchive";
import { buildReleaseRcGoNoGo } from "@/shared/lib/releaseRcGoNoGo";
import { buildReleaseTagChecklist } from "@/shared/lib/releaseTagChecklist";
import {
  getReleaseEvidenceRetentionClass,
  isReleaseEvidenceSmokeRecord,
  releaseEvidenceRetentionLabels,
} from "@/shared/lib/releaseEvidenceHygiene";
import {
  getReleaseEvidenceReviewDecision,
  isReleaseEvidenceReviewRecord,
  releaseEvidenceReviewLabels,
} from "@/shared/lib/releaseEvidenceReview";
import {
  guidedSessionFollowUpReviewId,
  guidedSessionHistoryEntryId,
  guidedSessionReviewQueueLink,
  getGuidedSessionRoutingState,
  guidedSessionRoutingDescriptions,
  guidedSessionRoutingLabels,
} from "@/shared/lib/evidenceRouting";
import type { GuidedWorkSessionClosureState, ReleaseArchiveRecord, ReviewDecisionReceiptRecord } from "@/shared/lib/model";
import { useProjectReleaseEvidenceData } from "@/shared/hooks/useProjectData";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";

type HistoryEntryKind = "source" | "media" | "review" | "decisionReceipt" | "log" | "brainstorm" | "sprint" | "snapshot" | "build" | "repo" | "skill" | "repoIntake" | "handoff" | "handoffReview" | "sessionPack" | "browserBridge" | "executionFeedback" | "releaseEvidence" | "releaseArchive" | "guidedSession";
type ProofFilter = "all" | "release-proof" | "handoffs" | "feedback" | "imports" | "operator-actions";
type ReleaseEvidenceScope = "all" | "smoke" | "operator";

type ProjectHistoryEntry = {
  id: string;
  entityId: string;
  kind: HistoryEntryKind;
  title: string;
  summary: string;
  timestamp: string;
  source: string;
  status: string;
  route: string;
  exportBody: string;
  linkedEntityIds: string[];
};

const kindMeta: Record<HistoryEntryKind, { label: string; icon: typeof History }> = {
  source: { label: "Bron", icon: Library },
  media: { label: "Media", icon: Image },
  review: { label: "Beoordeling", icon: ListChecks },
  decisionReceipt: { label: "Beslissingsbewijs", icon: ShieldCheck },
  log: { label: "Logboek", icon: ScrollText },
  brainstorm: { label: "Brainstorm", icon: BrainCircuit },
  sprint: { label: "Sprint", icon: Sparkles },
  snapshot: { label: "Momentopname", icon: History },
  build: { label: "Bouwronde", icon: FileText },
  repo: { label: "Repository", icon: GitBranch },
  skill: { label: "Profiel", icon: Terminal },
  repoIntake: { label: "Repository-invoer", icon: FileSearch },
  handoff: { label: "Overdracht", icon: TerminalSquare },
  handoffReview: { label: "Impactbeoordeling", icon: Table2 },
  sessionPack: { label: "Sessiepakket", icon: PackageCheck },
  browserBridge: { label: "Browserkoppeling", icon: MessageSquareText },
  executionFeedback: { label: "Uitvoeringsresultaat", icon: MessageCircleWarning },
  releaseEvidence: { label: "Releasebewijs", icon: ShieldCheck },
  releaseArchive: { label: "Releasearchief", icon: PackageCheck },
  guidedSession: { label: "Begeleide sessie", icon: CheckCircle2 },
};

const statusVariant = (status: string) => {
  const value = status.toLowerCase();
  if (["accepted", "approved", "done", "current", "processed", "verified"].some((item) => value.includes(item))) return "secondary";
  if (["rejected", "blocked", "failed", "archived"].some((item) => value.includes(item))) return "destructive";
  if (["pending", "queued", "needs", "running"].some((item) => value.includes(item))) return "default";
  return "outline";
};

const releaseArchiveStatusFromDecision = (decision: "go" | "hold" | "blocked"): ReleaseArchiveRecord["status"] =>
  decision === "go" ? "ready" : decision === "hold" ? "needs-review" : "blocked";

const proofFilters: Array<{
  id: ProofFilter;
  label: string;
  description: string;
  kinds: HistoryEntryKind[];
  routeHint: string;
}> = [
  {
    id: "all",
    label: "Volledige geschiedenis",
    description: "Alles wat ProjectBrain opnieuw kan openen of exporteren.",
    kinds: [],
    routeHint: "Volledige tijdlijn",
  },
  {
    id: "release-proof",
    label: "Releasebewijs",
    description: "Bouwrondes, momentopnames, releasebewijs, archieven, sessies, beslissingen en uitvoeringsbewijs.",
    kinds: ["build", "snapshot", "releaseEvidence", "releaseArchive", "guidedSession", "decisionReceipt", "handoffReview", "sessionPack", "browserBridge", "executionFeedback"],
    routeHint: "Systeem / Uitvoeringscyclus / Releasebewijs",
  },
  {
    id: "handoffs",
    label: "Overdrachten",
    description: "Codex-overdrachten, impactbeoordelingen, sessiepakketten en browserkoppelingen.",
    kinds: ["handoff", "handoffReview", "sessionPack", "browserBridge"],
    routeHint: "Overdrachten / Sessiepakketten / Browserkoppeling",
  },
  {
    id: "feedback",
    label: "Feedback",
    description: "Uitvoeringsfeedback, browserantwoorden en validatiebewijs na een bouwsessie.",
    kinds: ["browserBridge", "executionFeedback"],
    routeHint: "Browserkoppeling / Uitvoeringsresultaat",
  },
  {
    id: "imports",
    label: "Imports",
    description: "Bronimports, media en repositorybewijs.",
    kinds: ["source", "media", "repoIntake"],
    routeHint: "Bronnen / Repositorybouwer",
  },
  {
    id: "operator-actions",
    label: "Beheeracties",
    description: "Logboeken, begeleide sessies, releasearchieven, bouwrondes, momentopnames en reviewbeslissingen.",
    kinds: ["log", "guidedSession", "decisionReceipt", "releaseEvidence", "releaseArchive", "build", "snapshot", "review"],
    routeHint: "Logboek / Beoordelingen",
  },
];

const toMarkdown = (entry: ProjectHistoryEntry) => [
  `# ${entry.title}`,
  "",
  `Type: ${kindMeta[entry.kind].label}`,
  `Source: ${entry.source}`,
  `Status: ${entry.status}`,
  `Timestamp: ${entry.timestamp}`,
  `Route: ${entry.route}`,
  "",
  "## Summary",
  entry.summary,
  "",
  "## Linked entities",
  ...(entry.linkedEntityIds.length ? entry.linkedEntityIds.map((id) => `- ${id}`) : ["- none"]),
  "",
  "## Export body",
  entry.exportBody,
].join("\n");

const downloadText = (filename: string, text: string) => {
  const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

const ProjectHistory = () => {
  const { projectId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { findProjectById, deleteProjectHistoryEntry, saveReleaseArchiveRecord, updateGuidedWorkSessionClosure } = useProject();
  const project = projectId ? findProjectById(projectId) : undefined;
  const { operatingLog } = useOperationRuntime(projectId);
  const releaseEvidenceResource = useProjectReleaseEvidenceData(projectId);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | HistoryEntryKind>("all");
  const requestedProofFilter = searchParams.get("proofFilter") as ProofFilter | null;
  const requestedReleaseEvidenceScope = searchParams.get("releaseEvidenceScope") as ReleaseEvidenceScope | null;
  const [proofFilter, setProofFilter] = useState<ProofFilter>(
    requestedProofFilter && proofFilters.some((filter) => filter.id === requestedProofFilter) ? requestedProofFilter : "all",
  );
  const [releaseEvidenceScope, setReleaseEvidenceScope] = useState<ReleaseEvidenceScope>(
    requestedReleaseEvidenceScope === "smoke" || requestedReleaseEvidenceScope === "operator" ? requestedReleaseEvidenceScope : "all",
  );
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const [closureNote, setClosureNote] = useState("");
  const requestedEntryId = searchParams.get("entryId") ?? undefined;
  const requestedFocus = searchParams.get("focus") ?? undefined;

  const selectHistoryEntry = (entryId: string | undefined) => {
    setSelectedId(entryId);
    const next = new URLSearchParams(searchParams);
    if (entryId) next.set("entryId", entryId);
    else next.delete("entryId");
    if (proofFilter !== "all") next.set("proofFilter", proofFilter);
    else next.delete("proofFilter");
    if (releaseEvidenceScope !== "all") next.set("releaseEvidenceScope", releaseEvidenceScope);
    else next.delete("releaseEvidenceScope");
    setSearchParams(next, { replace: true });
    if (entryId && window.matchMedia("(max-width: 1279px)").matches) {
      window.requestAnimationFrame(() => {
        const detail = document.getElementById("history-entry-detail"); detail?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); detail?.focus({ preventScroll: true });
      });
    }
  };

  const selectProofFilter = (nextProofFilter: ProofFilter) => {
    setProofFilter(nextProofFilter);
    setSelectedId(undefined);
    const next = new URLSearchParams(searchParams);
    next.delete("entryId");
    if (nextProofFilter !== "all") next.set("proofFilter", nextProofFilter);
    else next.delete("proofFilter");
    if (releaseEvidenceScope !== "all") next.set("releaseEvidenceScope", releaseEvidenceScope);
    else next.delete("releaseEvidenceScope");
    setSearchParams(next, { replace: true });
  };

  const selectReleaseEvidenceScope = (nextScope: ReleaseEvidenceScope) => {
    setReleaseEvidenceScope(nextScope);
    setSelectedId(undefined);
    const next = new URLSearchParams(searchParams);
    next.delete("entryId");
    if (proofFilter !== "all") next.set("proofFilter", proofFilter);
    else next.delete("proofFilter");
    if (nextScope !== "all") next.set("releaseEvidenceScope", nextScope);
    else next.delete("releaseEvidenceScope");
    setSearchParams(next, { replace: true });
  };

  const entries = useMemo<ProjectHistoryEntry[]>(() => {
    if (!project || !projectId) return [];
    const snapshots = getSnapshotsForProject(projectId);
    const builds = getBuildsForProject(projectId);
    const releaseEvidenceRecords = releaseEvidenceResource.data ?? [];
    const starterLogs = project.starterOperatingLog ?? [];
    const runtimeLogs = operatingLog.filter((item) => item.projectId === projectId);
    const logIds = new Set<string>();
    const logs = [...starterLogs, ...runtimeLogs].filter((item) => {
      if (logIds.has(item.id)) return false;
      logIds.add(item.id);
      return true;
    });

    const sourceEntries = (project.sourceLibrary ?? []).map((source): ProjectHistoryEntry => ({
      id: `source:${source.id}`,
      entityId: source.id,
      kind: "source",
      title: source.title,
      summary: source.summary,
      timestamp: source.updatedAt ?? source.createdAt,
      source: "Bronnen",
      status: source.status,
      route: `/projects/${projectId}/source-library`,
      exportBody: source.text || source.url || source.originalName || source.summary,
      linkedEntityIds: [source.id, ...source.extractedAssetIds, ...(source.createdReviewItemId ? [source.createdReviewItemId] : [])],
    }));

    const mediaEntries = (project.mediaAssets ?? []).map((asset): ProjectHistoryEntry => ({
      id: `media:${asset.id}`,
      entityId: asset.id,
      kind: "media",
      title: asset.filename,
      summary: asset.description,
      timestamp: asset.createdAt,
      source: asset.extractedFrom,
      status: `${asset.assetType} / ${asset.relevance}`,
      route: `/projects/${projectId}/source-library`,
      exportBody: `${asset.filename}\n${asset.description}\nMime: ${asset.mimeType ?? "unknown"}\nSize: ${asset.sizeBytes ?? "unknown"}`,
      linkedEntityIds: [asset.id, asset.sourceId],
    }));

    const reviewEntries = (project.starterReviewItems ?? []).map((item): ProjectHistoryEntry => ({
      id: `review:${item.id}`,
      entityId: item.id,
      kind: "review",
      title: item.title,
      summary: item.description,
      timestamp: item.createdAt,
      source: item.source,
      status: item.attribution?.approvalState ?? "pending",
      route: `/projects/${projectId}/review-queue`,
      exportBody: `${item.description}\n\nSuggested action: ${item.suggestedAction}`,
      linkedEntityIds: [item.id],
    }));

    const decisionReceiptEntries = (project.reviewDecisionReceipts ?? []).map((receipt): ProjectHistoryEntry => ({
      id: reviewDecisionReceiptHistoryEntryId(receipt.id),
      entityId: receipt.id,
      kind: "decisionReceipt",
      title: receipt.summary,
      summary: `${receipt.statusLabel} beoordelingsbeslissing voor ${receipt.reviewTitle}. Volgende stap: ${receipt.nextStep}`,
      timestamp: receipt.createdAt,
      source: `Beoordelingen / ${receipt.mode}`,
      status: receipt.statusLabel,
      route: `/projects/${projectId}/review-queue?reviewItemId=${encodeURIComponent(receipt.reviewItemId)}`,
      exportBody: [
        "Bewijs van beoordelingsbeslissing.",
        "",
        `Decision: ${receipt.statusLabel}`,
        `Beoordelingsitem: ${receipt.reviewTitle}`,
        `Beoordelingsitem-ID: ${receipt.reviewItemId}`,
        `Mode: ${receipt.mode}`,
        `Confidence: ${receipt.confidenceLabel}`,
        `Risk: ${receipt.riskNote}`,
        "",
        "Wat veranderde:",
        ...(receipt.stateDelta.length ? receipt.stateDelta.map((item) => `- ${item}`) : ["- none"]),
        "",
        "Betrokken gebieden:",
        ...(receipt.affectedAreas.length ? receipt.affectedAreas.map((item) => `- ${item}`) : ["- none"]),
        "",
        "Bewijsspoor:",
        ...(receipt.proofTrail.length ? receipt.proofTrail.map((item) => `- ${item}`) : ["- none"]),
        "",
        "Volgende veilige actie:",
        receipt.nextStep,
        "",
        "Routes:",
        ...(receipt.routes.length ? receipt.routes.map((route) => `- ${route.label}: ${route.route}`) : ["- none"]),
      ].join("\n"),
      linkedEntityIds: [receipt.id, receipt.reviewItemId],
    }));

    const logEntries = logs.map((item): ProjectHistoryEntry => ({
      id: `log:${item.id}`,
      entityId: item.id,
      kind: "log",
      title: item.title,
      summary: item.summary,
      timestamp: item.timestamp,
      source: item.source,
      status: item.type,
      route: `/projects/${projectId}/operating-log`,
      exportBody: item.summary,
      linkedEntityIds: item.linkedEntityIds,
    }));

    const brainstormEntries = (project.brainstorms ?? []).map((session): ProjectHistoryEntry => ({
      id: `brainstorm:${session.id}`,
      entityId: session.id,
      kind: "brainstorm",
      title: session.title,
      summary: session.contextSummary,
      timestamp: session.updatedAt ?? session.createdAt,
      source: `Brainstorm / ${session.generatedBy}`,
      status: session.status,
      route: `/projects/${projectId}/brainstorm?sessionId=${session.id}`,
      exportBody: [
        `Prompt: ${session.prompt}`,
        `Scope: ${session.scope}`,
        `Mode: ${session.mode}`,
        "",
        "Ideas:",
        ...session.ideas.map((idea) => `- ${idea.title}: ${idea.description}`),
        "",
        "Outcomes:",
        ...session.outcomes.map((outcome) => `- ${outcome.title}: ${outcome.summary}`),
      ].join("\n"),
      linkedEntityIds: [session.id, ...session.outcomes.map((outcome) => outcome.id)],
    }));

    const sprintEntries = (project.firstRun?.sprints ?? []).map((sprint): ProjectHistoryEntry => ({
      id: `sprint:${sprint.id}`,
      entityId: sprint.id,
      kind: "sprint",
      title: sprint.title,
      summary: sprint.summary,
      timestamp: sprint.createdAt,
      source: "Uitvoering bij eerste gebruik",
      status: "generated",
      route: `/projects/${projectId}/workspace`,
      exportBody: [
        sprint.summary,
        "",
        "Documentation:",
        ...sprint.generatedDocumentationItemIds.map((id) => `- ${id}`),
        "",
        "Beoordelingsitems:",
        ...sprint.generatedReviewItemIds.map((id) => `- ${id}`),
      ].join("\n"),
      linkedEntityIds: [sprint.id, ...sprint.generatedDocumentationItemIds, ...sprint.generatedReviewItemIds],
    }));

    const snapshotEntries = snapshots.map((snapshot): ProjectHistoryEntry => ({
      id: `snapshot:${snapshot.id}`,
      entityId: snapshot.id,
      kind: "snapshot",
      title: `Snapshot ${snapshot.id}`,
      summary: snapshot.summary,
      timestamp: snapshot.timestamp,
      source: snapshot.sourceRun,
      status: `${snapshot.itemsAdded.length} toegevoegd / ${snapshot.itemsRemoved.length} verwijderd`,
      route: `/projects/${projectId}/snapshots/${snapshot.id}`,
      exportBody: [snapshot.summary, "", "Risks:", ...snapshot.keyRisks.map((risk) => `- ${risk}`)].join("\n"),
      linkedEntityIds: [snapshot.id, ...snapshot.itemsAdded, ...snapshot.itemsRemoved],
    }));

    const buildEntries = builds.map((build): ProjectHistoryEntry => ({
      id: `build:${build.id}`,
      entityId: build.id,
      kind: "build",
      title: build.goal,
      summary: build.summary,
      timestamp: build.createdAt,
      source: build.source,
      status: build.status,
      route: `/projects/${projectId}/builds`,
      exportBody: [build.summary, "", "Changed files:", ...build.filesChanged.map((file) => `- ${file}`), "", `Controleresultaat: ${build.validationResult}`].join("\n"),
      linkedEntityIds: [build.id, ...(build.selectedContextPackIds ?? []), ...(build.promptContextPackId ? [build.promptContextPackId] : [])],
    }));

    const releaseEvidenceEntries = releaseEvidenceRecords.map((record): ProjectHistoryEntry => ({
      id: `release-evidence:${record.id}`,
      entityId: record.id,
      kind: "releaseEvidence",
      title: record.title,
      summary: record.summary,
      timestamp: record.capturedAt,
      source: `Releasebewijs / ${record.source}`,
      status: `${record.status} / ${record.verificationState}`,
      route: record.route ?? `/projects/${projectId}/runtime`,
      exportBody: [
        record.summary,
        "",
        `Kind: ${record.kind}`,
        `Confidence: ${record.confidence}`,
        `Sterkte van bewijs: ${record.evidenceStrength}`,
        `Verification: ${record.verificationState}`,
        `Gemaakt door: ${record.createdBy}`,
        record.verifiedBy ? `Gecontroleerd door: ${record.verifiedBy}` : "Gecontroleerd door: geen",
        record.command ? `Command: ${record.command}` : "Commando: geen",
        record.outputText ? `Output: ${record.outputText}` : "Uitvoer: geen",
      ].join("\n"),
      linkedEntityIds: [record.id],
    }));

    const releaseRcGoNoGo = buildReleaseRcGoNoGo(releaseEvidenceRecords);
    const releaseTagChecklist = buildReleaseTagChecklist(project, releaseRcGoNoGo, releaseEvidenceRecords);
    const releaseNoteArchive = buildReleaseNoteArchive(
      project,
      releaseRcGoNoGo,
      releaseTagChecklist,
      releaseEvidenceRecords,
      projectBrainBuildMetadataValues,
    );
    const releaseArchiveEntry: ProjectHistoryEntry = {
      id: `release-archive-current:${project.id}`,
      entityId: project.id,
      kind: "releaseArchive",
      title: `${project.name} actueel releasearchief`,
      summary: `${releaseRcGoNoGo.label}. ${releaseRcGoNoGo.summary}`,
      timestamp: project.updatedAt ?? project.createdAt,
      source: "Releasearchief / actueel",
      status: releaseArchiveStatusFromDecision(releaseRcGoNoGo.decision),
      route: `/projects/${projectId}/runtime#release-evidence`,
      exportBody: releaseNoteArchive.markdown,
      linkedEntityIds: [
        project.id,
        ...releaseEvidenceRecords.map((record) => record.id),
      ],
    };
    const savedReleaseArchiveEntries = (project.releaseArchiveRecords ?? [])
      .filter((record) => !record.archived)
      .map((record): ProjectHistoryEntry => ({
        id: `release-archive-saved:${record.id}`,
        entityId: record.id,
        kind: "releaseArchive",
        title: record.title,
        summary: record.summary,
        timestamp: record.updatedAt ?? record.createdAt,
        source: `Opgeslagen releasearchief / ${record.source}`,
        status: record.status,
        route: `/projects/${projectId}/history?entryId=${encodeURIComponent(`release-archive-saved:${record.id}`)}&proofFilter=release-proof&releaseEvidenceScope=operator`,
        exportBody: record.markdown,
        linkedEntityIds: [record.id, ...record.evidenceRecordIds],
      }));

    const skillEntries = (project.codexSkills ?? []).map((selection): ProjectHistoryEntry => {
      const skill = getCodexSkillById(selection.skillId);
      const enabled = selection.enabled && !(project.disabledCodexSkillIds ?? []).includes(selection.skillId);
      const title = skill?.name ?? selection.skillId;
      return {
        id: `skill:${selection.skillId}`,
        entityId: selection.skillId,
        kind: "skill",
        title,
        summary: skill?.description ?? selection.notes ?? "Keuze van uitvoeringsprofielen op projectniveau.",
        timestamp: selection.updatedAt ?? project.createdAt,
        source: "Uitvoeringsprofielen",
        status: enabled ? "enabled" : "disabled",
        route: `/projects/${projectId}/skills`,
        exportBody: [
          skill?.description ?? title,
          "",
          "Vereiste context:",
          ...(skill?.requiredContext ?? ["projectrichting"]).map((item) => `- ${item}`),
          "",
          "Typische bestanden:",
          ...(skill?.typicalFiles ?? ["projectbestanden"]).map((item) => `- ${item}`),
          "",
          "Controlecommando's:",
          ...(skill?.validationCommands ?? ["pnpm exec tsc --noEmit"]).map((command) => `- ${command}`),
          "",
          "Kwaliteitschecklist:",
          ...(skill?.qualityChecklist ?? ["Beoordeel de uitvoer voordat je wijzigingen accepteert."]).map((item) => `- ${item}`),
        ].join("\n"),
        linkedEntityIds: [selection.skillId],
      };
    });

    const repoIntakeEntries = (project.repositoryIntakes ?? []).map((intake): ProjectHistoryEntry => ({
      id: `repo-intake:${intake.id}`,
      entityId: intake.id,
      kind: "repoIntake",
      title: intake.title,
      summary: `${intake.parsedEntries.length} geïmporteerde items, ${intake.gaps.length} hiaten in de repository, gedetecteerde stack: ${intake.detectedStack.join(", ") || "none"}.`,
      timestamp: intake.updatedAt ?? intake.createdAt,
      source: "Repositorybouwer / repositoryinvoer",
      status: intake.status,
      route: `/projects/${projectId}/repo-builder#repository-intake`,
      exportBody: [
        "Vertrouwensgrens: geïmporteerd repositorybewijs, geen actuele toestand van het bestandssysteem.",
        "",
        "Gedetecteerde stack:",
        ...(intake.detectedStack.length ? intake.detectedStack.map((item) => `- ${item}`) : ["- none"]),
        "",
        "Gekoppelde profielen:",
        ...(intake.linkedSkillIds.length ? intake.linkedSkillIds.map((id) => `- ${getCodexSkillById(id)?.name ?? id}`) : ["- none"]),
        "",
        "Entries:",
        ...(intake.parsedEntries.length ? intake.parsedEntries.slice(0, 80).map((entry) => `- ${entry.path} (${entry.area})`) : ["- none"]),
        "",
        "Gaps:",
        ...(intake.gaps.length ? intake.gaps.map((gap) => `- ${gap.severity.toUpperCase()} ${gap.title}: ${gap.suggestedAction}`) : ["- none"]),
      ].join("\n"),
      linkedEntityIds: [intake.id, ...intake.linkedSkillIds, ...intake.gaps.map((gap) => gap.id)],
    }));

    const repoEntries = (project.repoBlueprints ?? []).map((blueprint): ProjectHistoryEntry => ({
      id: `repo:${blueprint.id}`,
      entityId: blueprint.id,
      kind: "repo",
      title: blueprint.title,
      summary: blueprint.summary,
      timestamp: blueprint.updatedAt ?? blueprint.generatedAt,
      source: "Repositorybouwer / fundament",
      status: blueprint.status,
      route: `/projects/${projectId}/repo-builder`,
      exportBody: [
        blueprint.summary,
        "",
        "Artifacts:",
        ...blueprint.artifacts.map((artifact) => `- ${artifact.path} (${artifact.kind})`),
        "",
        "Slices:",
        ...blueprint.implementationSlices.map((slice) => `- ${slice.title}: ${slice.objective}`),
      ].join("\n"),
      linkedEntityIds: [blueprint.id, ...blueprint.sourceReviewItemIds, ...blueprint.contextPackIds],
    }));

    const repoExpansionEntries = (project.repoExpansionBriefs ?? []).map((brief): ProjectHistoryEntry => ({
      id: `repo:${brief.id}`,
      entityId: brief.id,
      kind: "repo",
      title: brief.title,
      summary: brief.summary,
      timestamp: brief.updatedAt ?? brief.createdAt,
      source: `Repositorybouwer / ${brief.expansionType}`,
      status: brief.status,
      route: `/projects/${projectId}/repo-builder`,
      exportBody: [
        brief.summary,
        "",
        "Ontwerpdocumenten:",
        ...(brief.designDocumentationIds.length ? brief.designDocumentationIds.map((id) => `- ${id}`) : ["- none"]),
        "",
        "Repositorywijzigingen:",
        ...brief.repositoryChanges.map((change) => `- ${change.action.toUpperCase()} ${change.path}: ${change.rationale}`),
        "",
        "Slices:",
        ...brief.implementationSlices.map((slice) => `- ${slice.title}: ${slice.objective}`),
      ].join("\n"),
      linkedEntityIds: [brief.id, ...brief.sourceEntityIds, ...brief.designDocumentationIds],
    }));


    const repoDeliveryPackageEntries = (project.repoDeliveryPackages ?? []).map((deliveryPackage): ProjectHistoryEntry => ({
      id: `repo:${deliveryPackage.id}`,
      entityId: deliveryPackage.id,
      kind: "repo",
      title: deliveryPackage.title,
      summary: deliveryPackage.summary,
      timestamp: deliveryPackage.updatedAt ?? deliveryPackage.createdAt,
      source: "Repositorybouwer / leveringspakket",
      status: deliveryPackage.status,
      route: `/projects/${projectId}/repo-builder`,
      exportBody: [
        deliveryPackage.summary,
        "",
        "Bestandsoverzicht:",
        ...deliveryPackage.fileManifest.map((file) => `- ${file.changeType.toUpperCase()} ${file.path}: ${file.purpose}`),
        "",
        "Controlecommando's:",
        ...deliveryPackage.validationCommands.map((command) => `- ${command}`),
        "",
        "Terugdraaiplan:",
        ...deliveryPackage.rollbackPlan.map((step) => `- ${step}`),
      ].join("\n"),
      linkedEntityIds: [deliveryPackage.id, ...(deliveryPackage.linkedBlueprintId ? [deliveryPackage.linkedBlueprintId] : []), ...(deliveryPackage.linkedExpansionBriefId ? [deliveryPackage.linkedExpansionBriefId] : []), ...deliveryPackage.sourceEntityIds, ...deliveryPackage.designDocumentationIds],
    }));


    const repoWorkPlanEntries = (project.repoWorkPlans ?? []).map((plan): ProjectHistoryEntry => ({
      id: `repo:${plan.id}`,
      entityId: plan.id,
      kind: "repo",
      title: plan.title,
      summary: plan.summary,
      timestamp: plan.updatedAt ?? plan.createdAt,
      source: "Repositorybouwer / werkplan",
      status: plan.status,
      route: `/projects/${projectId}/repo-builder`,
      exportBody: [
        plan.summary,
        "",
        "Roadmap-items:",
        ...plan.roadmapItems.map((item) => `- ${item.phase.toUpperCase()} ${item.title}: ${item.filePaths.join(", ") || "geen bestanden vermeld"}`),
        "",
        "Controlestrategie:",
        ...plan.validationStrategy.map((command) => `- ${command}`),
        "",
        "Volgorde van overdrachten:",
        ...plan.handoffSequence.map((step) => `- ${step}`),
      ].join("\n"),
      linkedEntityIds: [plan.id, ...plan.sourceDeliveryPackageIds, ...plan.sourceExpansionBriefIds],
    }));

    const repoStateSnapshotEntries = (project.repoStateSnapshots ?? []).map((snapshot): ProjectHistoryEntry => ({
      id: `repo:${snapshot.id}`,
      entityId: snapshot.id,
      kind: "repo",
      title: snapshot.title,
      summary: snapshot.summary,
      timestamp: snapshot.updatedAt ?? snapshot.createdAt,
      source: "Repositorybouwer / momentopname van repositorytoestand",
      status: snapshot.status,
      route: `/projects/${projectId}/repo-builder`,
      exportBody: [
        snapshot.summary,
        "",
        "Bekende mappen:",
        ...snapshot.knownDirectories.map((directory) => `- ${directory}`),
        "",
        "Geplande bestanden:",
        ...snapshot.plannedFiles.map((file) => `- ${file}`),
        "",
        "Hiaten in de repository:",
        ...snapshot.gaps.map((gap) => `- ${gap.severity.toUpperCase()} ${gap.title}: ${gap.recommendation}`),
      ].join("\n"),
      linkedEntityIds: [snapshot.id, ...snapshot.linkedBlueprintIds, ...snapshot.linkedExpansionBriefIds, ...snapshot.linkedDeliveryPackageIds, ...snapshot.linkedWorkPlanIds],
    }));

    const codexHandoffEntries = (project.codexHandoffs ?? []).map((handoff): ProjectHistoryEntry => ({
      id: `handoff:${handoff.id}`,
      entityId: handoff.id,
      kind: "handoff",
      title: handoff.title,
      summary: `${handoff.sourceType} overdracht, ${handoff.qualityScore.score}% kwaliteit, ${handoff.linkedSkillIds.length} profielen, ${handoff.warnings.length} warnings.`,
      timestamp: handoff.updatedAt ?? handoff.createdAt,
      source: "Kwaliteitscontrole van Codex-overdracht",
      status: handoff.archived ? "archived" : handoff.qualityScore.grade,
      route: `/projects/${projectId}/handoffs`,
      exportBody: [
        handoff.objective,
        "",
        "Gekoppelde bron:",
        `- ${handoff.source.type}: ${handoff.source.title}`,
        "",
        "Toegestane bestanden:",
        ...(handoff.allowedFiles.length ? handoff.allowedFiles.map((file) => `- ${file}`) : ["- none"]),
        "",
        "Controlematrix:",
        ...(handoff.validationMatrix.length ? handoff.validationMatrix.map((item) => `- ${item.command}`) : ["- none"]),
        "",
        "Warnings:",
        ...(handoff.warnings.length ? handoff.warnings.map((warning) => `- ${warning}`) : ["- none"]),
      ].join("\n"),
      linkedEntityIds: [handoff.id, handoff.source.id ?? "", handoff.linkedDeliveryPackageId ?? "", handoff.linkedWorkPlanId ?? "", handoff.linkedRepoStateSnapshotId ?? "", handoff.linkedRepositoryIntakeId ?? "", ...handoff.linkedGapIds, ...handoff.linkedSkillIds].filter(Boolean),
    }));

    const handoffReviewEntries = (project.handoffReviews ?? []).map((review): ProjectHistoryEntry => ({
      id: `handoff-review:${review.id}`,
      entityId: review.id,
      kind: "handoffReview",
      title: review.title,
      summary: `${review.decision} beoordeling, risico ${review.riskSummary.highestRisk}, controle ${review.validationCoverage.coverageScore}%, ${review.simulatedFileImpacts.length} gesimuleerde bestandsimpacts.`,
      timestamp: review.updatedAt ?? review.createdAt,
      source: "Beoordeling van overdracht en diff-simulatie",
      status: review.archived ? "archived" : review.decision,
      route: `/projects/${projectId}/handoffs`,
      exportBody: [
        review.sourceSummary,
        "",
        "Gesimuleerde bestandsimpact:",
        ...(review.simulatedFileImpacts.length ? review.simulatedFileImpacts.map((impact) => `- ${impact.riskLevel.toUpperCase()} ${impact.action.toUpperCase()} ${impact.path}: ${impact.expectedChangeSummary}`) : ["- none"]),
        "",
        "Ontbrekende waarborgen:",
        ...(review.missingSafeguards.length ? review.missingSafeguards.map((item) => `- ${item}`) : ["- none"]),
      ].join("\n"),
      linkedEntityIds: [review.id, review.handoffId, ...review.simulatedFileImpacts.map((impact) => impact.path)],
    }));

    const sessionPackEntries = (project.codexSessionPacks ?? []).map((pack): ProjectHistoryEntry => ({
      id: `session-pack:${pack.id}`,
      entityId: pack.id,
      kind: "sessionPack",
      title: pack.title,
      summary: `${pack.qualityScore.score}% sessiepakket, export met alleen instructies en scripts, ${pack.sections.length} secties, ${pack.allowedFiles.length} toegestane ${pack.allowedFiles.length === 1 ? "bestand" : "bestanden"}, ${pack.validationPlan.requiredCommands.length} controlecommando('s), ${pack.warnings.length} ${pack.warnings.length === 1 ? "waarschuwing" : "waarschuwingen"}.`,
      timestamp: pack.updatedAt ?? pack.createdAt,
      source: "Repositorybundel exporteren / Codex-sessiepakket",
      status: pack.archived ? "archived" : pack.qualityScore.grade,
      route: `/projects/${projectId}/session-packs`,
      exportBody: [
        pack.objective,
        "",
        "Exportgrens:",
        "- Instructions/scripts-only ZIP; no source code, repository backups, build output, secrets or project data dumps.",
        "",
        "Sections:",
        ...(pack.sections.length ? pack.sections.map((section) => `- ${section.title}: ${section.body}`) : ["- none"]),
        "",
        "Toegestane bestanden:",
        ...(pack.allowedFiles.length ? pack.allowedFiles.map((file) => `- ${file}`) : ["- none"]),
        "",
        "Controlecommando's:",
        ...(pack.validationPlan.requiredCommands.length ? pack.validationPlan.requiredCommands.map((command) => `- ${command}`) : ["- none"]),
        "",
        "Warnings:",
        ...(pack.warnings.length ? pack.warnings.map((warning) => `- ${warning}`) : ["- none"]),
      ].join("\n"),
      linkedEntityIds: [
        pack.id,
        pack.linkedHandoffId,
        pack.linkedHandoffReviewId ?? "",
        pack.linkedDeliveryPackageId ?? "",
        pack.linkedWorkPlanId ?? "",
        pack.linkedRepoStateSnapshotId ?? "",
        ...pack.linkedSkillIds,
      ].filter(Boolean),
    }));

    const executionFeedbackEntries = (project.codexExecutionFeedback ?? []).map((feedback): ProjectHistoryEntry => ({
      id: `execution-feedback:${feedback.id}`,
      entityId: feedback.id,
      kind: "executionFeedback",
      title: feedback.title,
      summary: `${feedback.outcome} uitvoeringsresultaat, bewijs ${feedback.evidenceStatus}, ${feedback.changedFiles.length} opgegeven gewijzigde bestanden, ${feedback.validationResults.length} controleresultaat/-resultaten, ${feedback.followUps.length} ${feedback.followUps.length === 1 ? "vervolgactie" : "vervolgacties"}.`,
      timestamp: feedback.updatedAt ?? feedback.createdAt,
      source: "Invoer van Codex-uitvoeringsresultaat",
      status: feedback.archived ? "archived" : feedback.evidenceStatus,
      route: `/projects/${projectId}/execution-feedback`,
      exportBody: [
        "Dit is door de gebruiker aangeleverd uitvoeringsbewijs van Codex, geen actuele toestand van git.",
        "",
        feedback.summary,
        "",
        "Opgegeven gewijzigde bestanden:",
        ...(feedback.changedFiles.length ? feedback.changedFiles.map((file) => `- ${file.action.toUpperCase()} ${file.path}: ${file.summary}`) : ["- none"]),
        "",
        "Validation:",
        ...(feedback.validationResults.length ? feedback.validationResults.map((item) => `- ${item.status.toUpperCase()} ${item.command}: ${item.outputSnippet}`) : ["- none"]),
        "",
        "Follow-ups:",
        ...(feedback.followUps.length ? feedback.followUps.map((item) => `- ${item.title}: ${item.suggestedAction}`) : ["- none"]),
      ].join("\n"),
      linkedEntityIds: [feedback.id, feedback.linkedHandoffId ?? "", feedback.linkedHandoffReviewId ?? "", feedback.linkedDeliveryPackageId ?? "", feedback.linkedWorkPlanId ?? "", feedback.linkedRepoStateSnapshotId ?? "", ...feedback.resolvedGapIds].filter(Boolean),
    }));

    const browserBridgeEntries = (project.browserBridgeSessions ?? []).map((session): ProjectHistoryEntry => ({
      id: `browser-bridge:${session.id}`,
      entityId: session.id,
      kind: "browserBridge",
      title: session.title,
      summary: `${session.target} browserkoppeling, status ${session.status}, gekoppeld sessiepakket ${session.linkedSessionPackId}${session.linkedFeedbackId ? `, uitvoeringsresultaat ${session.linkedFeedbackId}` : ", uitvoeringsresultaat niet gemaakt"}.`,
      timestamp: session.updatedAt ?? session.createdAt,
      source: "Browserkoppeling",
      status: session.archived ? "archived" : session.status,
      route: `/projects/${projectId}/browser-bridge`,
      exportBody: [
        "Browserkoppeling zonder API-kosten.",
        "Gebruikt je browsersessie.",
        "ProjectBrain bereidt alleen prompts voor en verwerkt geplakte antwoorden.",
        "Uitvoeringsbewijs moet nog beoordeeld worden.",
        "",
        `Target: ${session.target}`,
        `Overdrachtsmodus: ${session.transferMode}`,
        `Gekoppeld sessiepakket: ${session.linkedSessionPackId}`,
        `Gekoppelde overdracht: ${session.linkedHandoffId ?? "none"}`,
        `Gekoppeld uitvoeringsresultaat: ${session.linkedFeedbackId ?? "none"}`,
        "",
        "Timeline:",
        ...session.statusTimeline.map((event) => `- ${event.at} ${event.status}: ${event.note}`),
      ].join("\n"),
      linkedEntityIds: [session.id, session.linkedSessionPackId, session.linkedHandoffId ?? "", session.linkedFeedbackId ?? ""].filter(Boolean),
    }));

    const guidedSessionEntries = (project.guidedWorkSessions ?? []).map((session): ProjectHistoryEntry => {
      const closureLabel = guidedSessionClosureLabels[getGuidedSessionClosureState(session)];
      const routingLabel = guidedSessionRoutingLabels[getGuidedSessionRoutingState(session)];
      return {
        id: `guided-session:${session.id}`,
        entityId: session.id,
        kind: "guidedSession",
        title: session.title,
        summary: `${closureLabel}: ${session.phaseLabel} begeleide werksessie opgeslagen met ${session.completedChecklistIds.length}/${session.checklist.length} checklistitems. Gerouteerd: ${routingLabel}. ${session.evidenceNote}`,
        timestamp: session.updatedAt ?? session.createdAt,
        source: `Begeleide werksessie / ${session.sourceLabel}`,
        status: closureLabel,
        route: session.route || `/projects/${projectId}/workspace`,
        exportBody: [
          "Bewijs van begeleide werksessie.",
          "",
          `Closure: ${closureLabel}`,
          `Afsluitnotitie: ${session.closureNote || "none"}`,
          `Afgesloten door: ${session.closedBy ?? "niet afgesloten"}`,
          `Afgesloten op: ${session.closedAt ?? "niet afgesloten"}`,
          `Routing: ${routingLabel}`,
          `Routeringsnotitie: ${session.routingNote || guidedSessionRoutingDescriptions[getGuidedSessionRoutingState(session)]}`,
          `Gerouteerd door: ${session.routedBy ?? "niet gerouteerd"}`,
          `Gerouteerd op: ${session.routedAt ?? "niet gerouteerd"}`,
          "",
          `Objective: ${session.objective}`,
          `Route: ${session.route}`,
          `Phase: ${session.phaseLabel}`,
          `Source: ${session.sourceLabel}`,
          "",
          "Bewijs om verder te gaan:",
          session.proof,
          "",
          "Checklist:",
          ...(session.checklist.length ? session.checklist.map((item) => `- [${item.completed ? "x" : " "}] ${item.label}: ${item.detail}`) : ["- none"]),
          "",
          "Bewijsnotitie:",
          session.evidenceNote,
          "",
          "Gerouteerde items:",
          ...((session.routedEntityIds ?? []).length ? (session.routedEntityIds ?? []).map((id) => `- ${id}`) : ["- none"]),
          "",
          "Controlecommando's:",
          ...(session.validationCommands.length ? session.validationCommands.map((command) => `- ${command}`) : ["- none"]),
        ].join("\n"),
        linkedEntityIds: [session.id, ...session.linkedEntityIds, ...(session.routedEntityIds ?? [])],
      };
    });

    const hiddenIds = new Set(project.hiddenHistoryEntryIds ?? []);
    return [...sourceEntries, ...mediaEntries, ...reviewEntries, ...decisionReceiptEntries, ...logEntries, ...brainstormEntries, ...sprintEntries, ...snapshotEntries, ...buildEntries, ...releaseEvidenceEntries, releaseArchiveEntry, ...savedReleaseArchiveEntries, ...skillEntries, ...repoIntakeEntries, ...repoEntries, ...repoExpansionEntries, ...repoDeliveryPackageEntries, ...repoWorkPlanEntries, ...repoStateSnapshotEntries, ...codexHandoffEntries, ...handoffReviewEntries, ...sessionPackEntries, ...browserBridgeEntries, ...executionFeedbackEntries, ...guidedSessionEntries]
      .filter((entry) => !hiddenIds.has(entry.id))
      .sort((left, right) => new Date(right.timestamp).getTime() - new Date(left.timestamp).getTime());
  }, [operatingLog, project, projectId, releaseEvidenceResource.data]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    const activeProofFilter = proofFilters.find((item) => item.id === proofFilter) ?? proofFilters[0];
    const releaseEvidenceById = new Map((releaseEvidenceResource.data ?? []).map((record) => [record.id, record]));
    return entries.filter((entry) => {
      const matchesKind = kind === "all" || entry.kind === kind;
      const matchesProofFilter = activeProofFilter.id === "all" || activeProofFilter.kinds.includes(entry.kind);
      const record = entry.kind === "releaseEvidence" ? releaseEvidenceById.get(entry.entityId) : undefined;
      const isReleaseArchive = entry.kind === "releaseArchive";
      const matchesReleaseEvidenceScope =
        releaseEvidenceScope === "all" ||
        (releaseEvidenceScope === "smoke" && record ? isReleaseEvidenceSmokeRecord(record) : false) ||
        (releaseEvidenceScope === "operator" && (isReleaseArchive || (record ? !isReleaseEvidenceSmokeRecord(record) : false)));
      const haystack = `${entry.title} ${entry.summary} ${entry.source} ${entry.status} ${entry.linkedEntityIds.join(" ")}`.toLowerCase();
      const matchesQuery = !q || haystack.includes(q);
      return matchesKind && matchesProofFilter && matchesReleaseEvidenceScope && matchesQuery;
    });
  }, [entries, kind, proofFilter, query, releaseEvidenceResource.data, releaseEvidenceScope]);

  const selectedEntry = filteredEntries.find((entry) => entry.id === selectedId) ?? filteredEntries[0];
  const selectedGuidedSession =
    selectedEntry?.kind === "guidedSession"
      ? project?.guidedWorkSessions?.find((session) => session.id === selectedEntry.entityId)
      : undefined;
  const selectedGuidedRoutingState = selectedGuidedSession ? getGuidedSessionRoutingState(selectedGuidedSession) : undefined;
  const selectedGuidedRoutedEntityIds = selectedGuidedSession?.routedEntityIds ?? [];
  const selectedDecisionReceipt: ReviewDecisionReceiptRecord | undefined =
    selectedEntry?.kind === "decisionReceipt"
      ? project?.reviewDecisionReceipts?.find((receipt) => receipt.id === selectedEntry.entityId)
      : undefined;
  const selectedReleaseArchive = selectedEntry?.kind === "releaseArchive" ? selectedEntry : undefined;
  const selectedSavedReleaseArchive =
    selectedEntry?.kind === "releaseArchive"
      ? project?.releaseArchiveRecords?.find((record) => record.id === selectedEntry.entityId)
      : undefined;
  const releaseEvidenceLane = project ? buildReleaseEvidenceLane(project) : undefined;
  const openedFromDecisionReceiptRoute = requestedEntryId?.startsWith(reviewDecisionReceiptHistoryEntryId("")) ?? false;
  const openedFromReleaseEvidenceLane = requestedProofFilter === "release-proof" || openedFromDecisionReceiptRoute;
  const openedFromReleaseChecklist =
    requestedProofFilter === "release-proof" &&
    (requestedReleaseEvidenceScope === "operator" || requestedFocus === "review-decisions" || requestedFocus === "readiness-proof");
  const releaseChecklistHistoryFocus =
    requestedFocus === "readiness-proof"
      ? "Geschiedenis van gereedheidsbewijs"
      : requestedFocus === "review-decisions"
        ? "Beoordelingsbeslissingen"
        : "Tijdlijn van operatorbewijs";
  const countsByKind = entries.reduce<Record<string, number>>((acc, entry) => ({ ...acc, [entry.kind]: (acc[entry.kind] ?? 0) + 1 }), {});
  const countsByProofFilter = proofFilters.reduce<Record<ProofFilter, number>>((acc, filter) => {
    acc[filter.id] = filter.id === "all" ? entries.length : entries.filter((entry) => filter.kinds.includes(entry.kind)).length;
    return acc;
  }, {} as Record<ProofFilter, number>);
  const exportAll = filteredEntries.map(toMarkdown).join("\n\n---\n\n");

  useEffect(() => {
    if (requestedEntryId && filteredEntries.some((entry) => entry.id === requestedEntryId)) {
      setSelectedId(requestedEntryId);
    }
  }, [filteredEntries, requestedEntryId]);

  useEffect(() => {
    if (requestedProofFilter && proofFilters.some((filter) => filter.id === requestedProofFilter) && requestedProofFilter !== proofFilter) {
      setProofFilter(requestedProofFilter);
    }
  }, [proofFilter, requestedProofFilter]);

  useEffect(() => {
    if (
      (requestedReleaseEvidenceScope === "smoke" || requestedReleaseEvidenceScope === "operator") &&
      requestedReleaseEvidenceScope !== releaseEvidenceScope
    ) {
      setReleaseEvidenceScope(requestedReleaseEvidenceScope);
    }
  }, [releaseEvidenceScope, requestedReleaseEvidenceScope]);

  useEffect(() => {
    setClosureNote(selectedGuidedSession?.closureNote ?? "");
  }, [selectedGuidedSession?.id, selectedGuidedSession?.closureNote]);

  const copyEntry = async (entry: ProjectHistoryEntry) => {
    const markdown = toMarkdown(entry);
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Geschiedenisitem als markdown gekopieerd");
    } catch {
      showSuccess("Markdown staat klaar in het detailpaneel");
    }
  };

  const removeEntry = (entry: ProjectHistoryEntry) => {
    if (!projectId) return;
    deleteProjectHistoryEntry(projectId, entry.id);
    setSelectedId(undefined);
    showSuccess("Geschiedenisitem uit de zichtbare tijdlijn verwijderd");
  };

  const closeGuidedSessionEvidence = (state: GuidedWorkSessionClosureState) => {
    if (!projectId || !selectedGuidedSession) return;
    const updated = updateGuidedWorkSessionClosure(projectId, selectedGuidedSession.id, {
      closureState: state,
      closureNote,
    });
    if (updated) {
      selectHistoryEntry(guidedSessionHistoryEntryId(updated.id));
      showSuccess(`Bewijs van begeleide sessie gemarkeerd als ${guidedSessionClosureLabels[state].toLowerCase()}`);
    }
  };

  const saveCurrentReleaseArchive = () => {
    if (!project || !projectId) return;
    const releaseEvidenceRecords = releaseEvidenceResource.data ?? [];
    const releaseRcGoNoGo = buildReleaseRcGoNoGo(releaseEvidenceRecords);
    const releaseTagChecklist = buildReleaseTagChecklist(project, releaseRcGoNoGo, releaseEvidenceRecords);
    const releaseNoteArchive = buildReleaseNoteArchive(
      project,
      releaseRcGoNoGo,
      releaseTagChecklist,
      releaseEvidenceRecords,
      projectBrainBuildMetadataValues,
    );
    const now = new Date().toISOString();
    const timestampSlug = now
      .replaceAll("-", "")
      .replaceAll(":", "")
      .replaceAll(".", "")
      .replaceAll("T", "")
      .replaceAll("Z", "")
      .slice(0, 14);
    const archiveRecord: ReleaseArchiveRecord = {
      id: `release-archive-${project.id}-${timestampSlug}`,
      projectId,
      title: `${project.name} momentopname van releasearchief`,
      summary: `${releaseRcGoNoGo.label}. ${releaseRcGoNoGo.summary}`,
      filename: releaseNoteArchive.filename,
      markdown: releaseNoteArchive.markdown,
      createdAt: now,
      updatedAt: now,
      createdBy: "operator",
      source: "project-history",
      status: releaseArchiveStatusFromDecision(releaseRcGoNoGo.decision),
      decision: releaseRcGoNoGo.decision,
      verdictLabel: releaseRcGoNoGo.label,
      evidenceRecordIds: releaseEvidenceRecords.map((record) => record.id),
      buildMetadata: projectBrainBuildMetadataValues.map((item) => ({ ...item })),
      tagChecklistFilename: releaseTagChecklist.filename,
      notes: "Opgeslagen vanuit de releasearchieflijn van de projectgeschiedenis.",
    };
    const saved = saveReleaseArchiveRecord(projectId, archiveRecord);
    if (saved) {
      selectHistoryEntry(`release-archive-saved:${saved.id}`);
      showSuccess("Momentopname van releasearchief opgeslagen in de projectgeschiedenis");
    }
  };

  if (!project || !projectId) {
    return <ProjectRouteFallback projectId={projectId} />;
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Projectgeschiedenis"
        subtitle="Eén plek om eerdere uitvoeringen, bronimports, reviews, sprints, momentopnames en bouwrondes terug te vinden."
      />
      {projectBrainClientMode === "real" ? <LiveActivityStream projectId={projectId} /> : null}

      {openedFromReleaseEvidenceLane ? (
        <Card id="release-proof-history" className="scroll-mt-24">
          <CardHeader>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">
                {openedFromReleaseChecklist ? "Geopend vanuit releasechecklist" : "Geopend vanuit releasebewijs"}
              </Badge>
              {openedFromReleaseChecklist ? <Badge variant="outline">{releaseChecklistHistoryFocus}</Badge> : null}
              <Badge variant="outline">
                {openedFromDecisionReceiptRoute ? "Exact beslissingsbewijs actief" : requestedProofFilter === "release-proof" ? "Releasebewijsfilter actief" : "Context van beslissingsbewijs"}
              </Badge>
            </div>
            <CardTitle className="mt-3 flex items-center gap-2">
              <ShieldCheck size={18} /> {openedFromDecisionReceiptRoute ? "Herstelcontext van beslissing" : "Context van releasebewijs"}
            </CardTitle>
            <CardDescription>
              {openedFromDecisionReceiptRoute
                ? "Dit beslissingsbewijs is vanuit de review geopend, zodat je de wijziging kunt controleren en veilig kunt terugkeren."
                : openedFromReleaseChecklist
                  ? "Deze gefilterde bewijsweergave hoort bij de releasechecklist. Controleer het bijpassende bewijs en keer daarna terug."
                  : "Deze weergave toont alleen de gekozen bewijscontext, zodat je herstelbewijs kunt controleren voordat je verdergaat."}
            </CardDescription>
          </CardHeader>
          {openedFromReleaseChecklist ? (
            <CardContent className="flex flex-col gap-2 pt-0 sm:flex-row sm:flex-wrap">
              <Button size="sm" asChild>
                <Link to={`/projects/${projectId}/release#release-operator-checklist`}>
                  <ShieldCheck size={14} className="mr-2" /> Terug naar releasecentrum
                </Link>
              </Button>
              <Button size="sm" variant="outline" asChild>
                <Link to={`/projects/${projectId}/runtime#release-evidence`}>
                  <ExternalLink size={14} className="mr-2" /> Runtimebewijs openen
                </Link>
              </Button>
            </CardContent>
          ) : null}
        </Card>
      ) : null}

      <details open={openedFromReleaseEvidenceLane} className="rounded-xl border bg-card" data-audit-marker="Gebruik dit wanneer:">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span><span className="block font-medium">Bewijs- en overzichtstools</span><span className="block text-xs text-muted-foreground">Releasebewijs, herstelroutes, bewijszoeker en verdeling per type.</span></span><Badge variant="outline">{entries.length} items</Badge>
        </summary>
        <div className="space-y-4 border-t p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button size="sm" variant="outline" onClick={() => downloadText(`${project.name.replace(/\W+/g, "-").toLowerCase()}-history.md`, exportAll)}><Download size={14} className="mr-2" />Gefilterde geschiedenis downloaden</Button>
        <Button size="sm" variant="outline" onClick={async () => { await navigator.clipboard?.writeText(exportAll); showSuccess("Gefilterde geschiedenis gekopieerd"); }}><ClipboardCopy size={14} className="mr-2" />Gefilterde geschiedenis kopiëren</Button>
      </div>
      <details open={openedFromReleaseEvidenceLane} className="rounded-xl border bg-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="flex min-w-0 items-center gap-3">
            <ShieldCheck size={18} className="shrink-0 text-muted-foreground" />
            <span>
              <span className="block font-semibold">Releasebewijs en hersteltools</span>
              <span className="block text-xs text-muted-foreground">Open alleen wanneer je bewijs, overdrachten of beheeracties zoekt.</span>
            </span>
          </span>
          <Badge variant={releaseEvidenceLane?.verdict === "blocked" ? "destructive" : "outline"}>{releaseEvidenceLane?.verdictLabel ?? "Beschikbaar"}</Badge>
        </summary>
        <div className="space-y-4 border-t p-4">
      {releaseEvidenceLane ? (
        <Card id={openedFromReleaseEvidenceLane ? undefined : "release-proof-history"} className="scroll-mt-24">
          <CardHeader>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={releaseEvidenceLane.verdict === "blocked" ? "destructive" : "secondary"}>
                    {releaseEvidenceLane.verdictLabel}
                  </Badge>
                  <Badge variant="outline">Releasebewijsspoor</Badge>
                </div>
                <CardTitle className="mt-3 flex items-center gap-2">
                  <ShieldCheck size={18} /> Releasebewijsspoor
                </CardTitle>
                <CardDescription className="mt-1 max-w-3xl">
                  Eén controle over opgeslagen beoordelingen, releasebewijs, uitvoeringsresultaten en controlebewijs voordat je verdergaat of uitbrengt.
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={() => selectProofFilter("release-proof")}>
                <FileSearch size={14} className="mr-2" />
                Releasebewijs tonen
              </Button>
            </div>
          </CardHeader>
          <CardContent className="grid gap-2 md:grid-cols-5">
            {releaseEvidenceLane.items.map((item) => (
              <Link
                key={item.id}
                to={isRouteAvailable(item.route) ? item.route : `/projects/${projectId}/history`}
                className="min-w-0 rounded-lg border bg-background p-3 text-left transition hover:border-primary/50"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold">{item.label}</p>
                  <Badge variant={item.status === "blocked" ? "destructive" : item.status === "ready" ? "secondary" : "outline"}>
                    {valueLabel(item.status)}
                  </Badge>
                </div>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">{item.detail}</p>
                <p className="mt-2 text-xs font-medium text-primary">{item.metric}</p>
                <p className="mt-1 text-xs text-muted-foreground">Opent: {item.routeContext}</p>
                <div className="mt-3 rounded-md bg-muted/60 p-2">
                  <p className="text-xs font-semibold text-foreground">{item.actionLabel}</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.actionDetail}</p>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card className="">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Search size={18} /> Bewijszoeker
          </CardTitle>
          <CardDescription>
            Filter de projectgeschiedenis eerst op hersteldoel: releasebewijs, overdrachten, feedback, imports of beheeracties.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {proofFilters.map((filter) => (
            <button
              key={filter.id}
              type="button"
              onClick={() => selectProofFilter(filter.id)}
              className={`rounded-xl border bg-background p-4 text-left transition hover:border-primary/50 ${
                proofFilter === filter.id ? "border-primary ring-2 ring-primary/10" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{filter.label}</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{filter.description}</p>
                </div>
                <Badge variant={proofFilter === filter.id ? "secondary" : "outline"}>{countsByProofFilter[filter.id]}</Badge>
              </div>
              <p className="mt-3 text-xs font-medium text-primary">{filter.routeHint}</p>
            </button>
          ))}
        </CardContent>
      </Card>
        </div>
      </details>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader className="pb-2"><CardDescription>Totaal aantal items</CardDescription></CardHeader><CardContent className="text-2xl font-semibold">{entries.length}</CardContent></Card>
        {(Object.keys(kindMeta) as HistoryEntryKind[]).filter((item) => (countsByKind[item] ?? 0) > 0).map((item) => {
          const Icon = kindMeta[item].icon;
          return (
            <button key={item} type="button" onClick={() => { setKind(item); selectHistoryEntry(undefined); }} className="rounded-xl border bg-card p-4 text-left transition hover:border-primary/50">
              <div className="flex items-center justify-between gap-2"><CardDescription>{kindMeta[item].label}</CardDescription><Icon size={16} /></div>
              <p className="mt-2 text-2xl font-semibold">{countsByKind[item] ?? 0}</p>
            </button>
          );
        })}
      </div>
        </div>
      </details>

      <Card>
        <CardContent className="grid gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_220px_220px_220px]">
          <label className="relative block">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Zoek in geschiedenis, gekoppelde items, bronnen of statussen…" className="pl-9" />
          </label>
          <select aria-label="Bewijsfilter voor geschiedenis" value={proofFilter} onChange={(event) => selectProofFilter(event.target.value as ProofFilter)} className="rounded-md border bg-background px-3 py-2 text-sm">
            {proofFilters.map((filter) => <option key={filter.id} value={filter.id}>{filter.label}</option>)}
          </select>
          <select aria-label="Type geschiedenisitem" value={kind} onChange={(event) => { setKind(event.target.value as typeof kind); selectHistoryEntry(undefined); }} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="all">Alle types</option>
            {(Object.keys(kindMeta) as HistoryEntryKind[]).map((item) => <option key={item} value={item}>{kindMeta[item].label}</option>)}
          </select>
          <select aria-label="Bereik van releasebewijs" value={releaseEvidenceScope} onChange={(event) => selectReleaseEvidenceScope(event.target.value as ReleaseEvidenceScope)} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="all">Alle releasebewijzen</option>
            <option value="smoke">Alleen smoketestbewijs</option>
            <option value="operator">Alleen beheerbewijs</option>
          </select>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="secondary">Actief bewijsfilter: {proofFilters.find((filter) => filter.id === proofFilter)?.label ?? "Volledige geschiedenis"}</Badge>
        <Badge variant="outline">{filteredEntries.length} overeenkomende items</Badge>
        {kind !== "all" ? <Badge variant="outline">Type: {kindMeta[kind].label}</Badge> : null}
        {releaseEvidenceScope !== "all" ? <Badge variant="outline">Releasebewijs: {releaseEvidenceScope}</Badge> : null}
        {query.trim() ? <Badge variant="outline">Zoekterm: {query.trim()}</Badge> : null}
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_430px]">
        <div className="min-w-0 space-y-3">
          {filteredEntries.length ? filteredEntries.map((entry) => {
            const Icon = kindMeta[entry.kind].icon;
            const releaseEvidenceRecord = entry.kind === "releaseEvidence"
              ? releaseEvidenceResource.data?.find((record) => record.id === entry.entityId)
              : undefined;
            const releaseEvidenceReviewDecision = releaseEvidenceRecord && isReleaseEvidenceReviewRecord(releaseEvidenceRecord)
              ? getReleaseEvidenceReviewDecision(releaseEvidenceRecord)
              : undefined;
            return (
              <button key={entry.id} type="button" onClick={() => selectHistoryEntry(entry.id)} className={`min-w-0 w-full rounded-xl border bg-card p-4 text-left transition hover:border-primary/50 ${selectedEntry?.id === entry.id ? "border-primary" : ""}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon size={16} /></span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{entry.title}</p>
                        <p className="text-xs text-muted-foreground">{new Date(entry.timestamp).toLocaleString()} • {entry.source}</p>
                      </div>
                    </div>
                    <p className="mt-3 line-clamp-2 text-sm leading-6 text-muted-foreground">{entry.summary}</p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <Badge variant="outline">{kindMeta[entry.kind].label}</Badge>
                    <Badge variant={statusVariant(entry.status)}>{entry.status}</Badge>
                    {releaseEvidenceRecord ? (
                      <Badge variant="secondary">
                        {releaseEvidenceRetentionLabels[getReleaseEvidenceRetentionClass(releaseEvidenceRecord)]}
                      </Badge>
                    ) : null}
                    {releaseEvidenceReviewDecision ? (
                      <Badge variant={releaseEvidenceReviewDecision === "flagged" ? "destructive" : "outline"}>
                        Beoordeling: {releaseEvidenceReviewLabels[releaseEvidenceReviewDecision]}
                      </Badge>
                    ) : null}
                  </div>
                </div>
              </button>
            );
          }) : (
            <Card><CardContent className="p-6 text-sm text-muted-foreground">Geen geschiedenisitems passen bij het huidige filter.</CardContent></Card>
          )}
        </div>

        <Card id="history-entry-detail" tabIndex={-1} className="min-w-0 h-fit scroll-mt-24 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><History size={18} /> Details</CardTitle>
            <CardDescription>Open, kopieer, download of verberg een item uit de zichtbare geschiedenis.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {selectedEntry ? (
              <>
                <div>
                  <p className="font-semibold">{selectedEntry.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{kindMeta[selectedEntry.kind].label} • {selectedEntry.source}</p>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="pb-tile p-2"><p className="text-xs text-muted-foreground">Status</p><p>{valueLabel(selectedEntry.status)}</p></div>
                  <div className="pb-tile p-2"><p className="text-xs text-muted-foreground">Wanneer</p><p>{new Date(selectedEntry.timestamp).toLocaleDateString("nl-BE")}</p></div>
                  <div className="pb-tile p-2"><p className="text-xs text-muted-foreground">Gekoppeld</p><p>{selectedEntry.linkedEntityIds.length}</p></div>
                  <div className="pb-tile p-2"><p className="text-xs text-muted-foreground">ID</p><p className="truncate">{selectedEntry.entityId}</p></div>
                </div>
                {selectedGuidedSession ? (
                  <div className="pb-tile space-y-3 p-3">
                    <div>
                      <p className="text-sm font-semibold">Bewijs afronden</p>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">
                        Bepaal of deze sessie de stap afrondt, opvolging nodig heeft of buiten de vastgestelde projectkennis blijft.
                      </p>
                    </div>
                    <Badge variant={getGuidedSessionClosureState(selectedGuidedSession) === "accepted" ? "secondary" : "outline"}>
                      {guidedSessionClosureLabels[getGuidedSessionClosureState(selectedGuidedSession)]}
                    </Badge>
                    <Textarea
                      value={closureNote}
                      onChange={(event) => setClosureNote(event.target.value)}
                      rows={3}
                      placeholder="Waarom wordt dit bewijs geaccepteerd, opgevolgd of afgewezen?"
                    />
                    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                      <Button size="sm" className="gap-2" onClick={() => closeGuidedSessionEvidence("accepted")}>
                        <CheckCircle2 size={14} /> Bewijs accepteren
                      </Button>
                      <Button size="sm" variant="outline" className="gap-2" onClick={() => closeGuidedSessionEvidence("follow-up")}>
                        <MessageCircleWarning size={14} /> Opvolging nodig
                      </Button>
                      <Button size="sm" variant="outline" className="gap-2" onClick={() => closeGuidedSessionEvidence("rejected")}>
                        <ArchiveX size={14} /> Bewijs afwijzen
                      </Button>
                    </div>
                  </div>
                ) : null}
                {selectedGuidedSession && selectedGuidedRoutingState ? (
                  <div className="pb-tile space-y-3 p-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="text-sm font-semibold">Routeringsresultaat</p>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">
                          {guidedSessionRoutingDescriptions[selectedGuidedRoutingState]}
                        </p>
                      </div>
                      <Badge variant={selectedGuidedRoutingState === "release-proof" ? "secondary" : selectedGuidedRoutingState === "audit-only" ? "outline" : "default"}>
                        {guidedSessionRoutingLabels[selectedGuidedRoutingState]}
                      </Badge>
                    </div>
                    <div className="grid gap-2 text-xs sm:grid-cols-2">
                      <div className="pb-tile p-2">
                        <p className="text-muted-foreground">Gerouteerde items</p>
                        <p className="font-semibold">{selectedGuidedRoutedEntityIds.length}</p>
                      </div>
                      <div className="pb-tile p-2">
                        <p className="text-muted-foreground">Gerouteerd op</p>
                        <p className="font-semibold">{selectedGuidedSession.routedAt ? new Date(selectedGuidedSession.routedAt).toLocaleString("nl-BE") : "Nog niet gerouteerd"}</p>
                      </div>
                      {selectedGuidedRoutingState === "review-follow-up" ? (
                        <div className="pb-tile p-2 sm:col-span-2">
                          <p className="text-muted-foreground">Doel in Beoordelingen</p>
                          <p className="truncate font-semibold">{guidedSessionFollowUpReviewId(selectedGuidedSession.id)}</p>
                        </div>
                      ) : null}
                    </div>
                    {selectedGuidedSession.routingNote ? (
                      <p className="pb-tile p-2 text-xs leading-5 text-muted-foreground">{selectedGuidedSession.routingNote}</p>
                    ) : null}
                    <div className="flex flex-wrap gap-2">
                      {selectedGuidedRoutingState === "review-follow-up" ? (
                        <Button size="sm" variant="outline" asChild>
                          <Link to={guidedSessionReviewQueueLink(projectId, selectedGuidedSession.id)}>
                            <ExternalLink size={14} className="mr-2" /> Opvolging in Beoordelingen openen
                          </Link>
                        </Button>
                      ) : null}
                      {selectedGuidedRoutingState === "release-proof" ? (
                        <Button size="sm" variant="outline" onClick={() => setProofFilter("release-proof")}>
                          <ShieldCheck size={14} className="mr-2" /> Releasebewijs tonen
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ) : null}
                {selectedDecisionReceipt ? (
                  <div className="pb-tile space-y-4 p-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="text-sm font-semibold">Beslissingsbewijs</p>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">
                          Auditafsluiting voor deze reviewbeslissing: wat veranderde, welk bewijs werd opgeslagen en waar je veilig kunt hervatten.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Badge variant="secondary">{selectedDecisionReceipt.statusLabel}</Badge>
                        <Badge variant={selectedDecisionReceipt.mode === "real-backend" ? "default" : "outline"}>
                          {selectedDecisionReceipt.mode === "real-backend" ? "opgeslagen in backend" : "lokale runtime"}
                        </Badge>
                      </div>
                    </div>
                    <div className="grid gap-2 text-sm sm:grid-cols-2">
                      <div className="pb-tile p-2">
                        <p className="text-xs text-muted-foreground">Beoordelingsitem</p>
                        <p className="truncate font-semibold">{selectedDecisionReceipt.reviewTitle}</p>
                      </div>
                      <div className="pb-tile p-2">
                        <p className="text-xs text-muted-foreground">Zekerheid</p>
                        <p className="font-semibold">{selectedDecisionReceipt.confidenceLabel}</p>
                      </div>
                      <div className="pb-tile p-2">
                        <p className="text-xs text-muted-foreground">Betrokken gebieden</p>
                        <p className="font-semibold">{selectedDecisionReceipt.affectedAreas.join(", ")}</p>
                      </div>
                      <div className="pb-tile p-2">
                        <p className="text-xs text-muted-foreground">Beoordelingsitem-ID</p>
                        <p className="truncate font-semibold">{selectedDecisionReceipt.reviewItemId}</p>
                      </div>
                    </div>
                    <div className="grid gap-3 text-xs leading-5 text-muted-foreground lg:grid-cols-2">
                      <div className="pb-tile p-3">
                        <p className="text-sm font-medium text-foreground">Wat veranderde</p>
                        <ul className="mt-2 space-y-1">
                          {selectedDecisionReceipt.stateDelta.map((item) => <li key={item}>- {item}</li>)}
                        </ul>
                      </div>
                      <div className="pb-tile p-3">
                        <p className="text-sm font-medium text-foreground">Bewijsspoor</p>
                        <ul className="mt-2 space-y-1">
                          {selectedDecisionReceipt.proofTrail.map((item) => <li key={item}>- {item}</li>)}
                        </ul>
                      </div>
                    </div>
                    <div className="pb-tile p-3 text-sm">
                      <p className="font-medium">Volgende veilige actie</p>
                      <p className="mt-1 text-muted-foreground">{selectedDecisionReceipt.nextStep}</p>
                      <p className="mt-2 text-xs text-muted-foreground">{selectedDecisionReceipt.riskNote}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" asChild>
                        <Link to={`/projects/${projectId}/review-queue?reviewItemId=${encodeURIComponent(selectedDecisionReceipt.reviewItemId)}`}>
                          <ListChecks size={14} className="mr-2" /> Terug naar reviewitem
                        </Link>
                      </Button>
                      {selectedDecisionReceipt.routes.map((route) => (
                        <Button key={`${route.intent}-${route.route}`} size="sm" variant={route.intent === "continue" ? "default" : "outline"} asChild>
                          <Link to={route.route}>{route.label}</Link>
                        </Button>
                      ))}
                    </div>
                  </div>
                ) : null}
                {selectedReleaseArchive ? (
                  <div className="pb-tile space-y-3 p-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="text-sm font-semibold">Releasearchief</p>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">
                          {selectedSavedReleaseArchive
                            ? "Opgeslagen momentopname van het releasearchief met tekst, oordeel, bewijslinks en bouwmetadata van dat moment."
                            : "Actueel releasearchief op basis van zichtbaar bewijs, go/no-go-samenvatting, tagchecklist en bouwmetadata."}
                        </p>
                      </div>
                      <Badge variant={selectedReleaseArchive.status === "ready" ? "secondary" : selectedReleaseArchive.status === "blocked" ? "destructive" : "outline"}>
                        {valueLabel(selectedReleaseArchive.status)}
                      </Badge>
                    </div>
                    <div className="grid gap-2 text-xs sm:grid-cols-3">
                      <div className="pb-tile p-2">
                        <p className="text-muted-foreground">Bewijsitems</p>
                        <p className="font-semibold">{Math.max(selectedReleaseArchive.linkedEntityIds.length - 1, 0)}</p>
                      </div>
                      <div className="pb-tile p-2">
                        <p className="text-muted-foreground">Bouwmetadata</p>
                        <p className="font-semibold">{projectBrainBuildMetadataValues.filter((item) => item.provided).length}/{projectBrainBuildMetadataValues.length}</p>
                      </div>
                      <div className="pb-tile p-2">
                        <p className="text-muted-foreground">{selectedSavedReleaseArchive ? "Opgeslagen bestand" : "Opgeslagen archieven"}</p>
                        <p className="truncate font-semibold">{selectedSavedReleaseArchive?.filename ?? `${project.releaseArchiveRecords?.length ?? 0} ${(project.releaseArchiveRecords?.length ?? 0) === 1 ? "snapshot" : "snapshots"}`}</p>
                      </div>
                    </div>
                    {selectedSavedReleaseArchive ? (
                      <div className="grid gap-2 text-xs sm:grid-cols-2">
                        <div className="pb-tile p-2">
                          <p className="text-muted-foreground">Opgeslagen op</p>
                          <p className="font-semibold">{new Date(selectedSavedReleaseArchive.createdAt).toLocaleString()}</p>
                        </div>
                        <div className="pb-tile p-2">
                          <p className="text-muted-foreground">Tagchecklist</p>
                          <p className="truncate font-semibold">{selectedSavedReleaseArchive.tagChecklistFilename}</p>
                        </div>
                      </div>
                    ) : null}
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" asChild>
                        <Link to={`/projects/${projectId}/runtime#release-evidence`}>
                          <ExternalLink size={14} className="mr-2" /> Runtimebewijs openen
                        </Link>
                      </Button>
                      {!selectedSavedReleaseArchive ? (
                        <Button size="sm" variant="outline" onClick={saveCurrentReleaseArchive}>
                          <PackageCheck size={14} className="mr-2" /> Archiefmomentopname opslaan
                        </Button>
                      ) : null}
                      <Button size="sm" variant="outline" onClick={() => copyEntry(selectedReleaseArchive)}>
                        <ClipboardCopy size={14} className="mr-2" /> Releasearchief kopiëren
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => downloadText(selectedSavedReleaseArchive?.filename ?? `${project.id}-release-note-archive.md`, toMarkdown(selectedReleaseArchive))}>
                        <Download size={14} className="mr-2" /> Releasearchief downloaden
                      </Button>
                    </div>
                  </div>
                ) : null}
                <details className="rounded-lg border">
                  <summary className="cursor-pointer list-none px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Volledige exporttekst</summary>
                  <div className="border-t p-3"><Textarea aria-label="Markdown van geselecteerd geschiedenisitem" readOnly value={toMarkdown(selectedEntry)} className="min-h-72 font-mono text-xs" /></div>
                </details>
                <div className="flex flex-wrap gap-2">
                  {isRouteAvailable(selectedEntry.route) ? <Button size="sm" asChild><Link to={selectedEntry.route}><ExternalLink size={14} /> Oorspronkelijke plek openen</Link></Button> : null}
                  <Button size="sm" variant="outline" onClick={() => copyEntry(selectedEntry)}><ClipboardCopy size={14} className="mr-2" /> Kopiëren</Button>
                  <Button size="sm" variant="outline" onClick={() => downloadText(`${selectedEntry.id.replace(/[:/]/g, "-")}.md`, toMarkdown(selectedEntry))}><Download size={14} className="mr-2" /> Downloaden</Button>
                  <ConfirmActionButton
                    title="Dit geschiedenisitem verbergen?"
                    description="Dit verwijdert het item alleen uit deze tijdlijn. De oorspronkelijke bron, beoordeling, bouwronde, momentopname of document blijft in de eigen module beschikbaar."
                    confirmLabel="Uit geschiedenis verwijderen"
                    cancelLabel="Item behouden"
                    onConfirm={() => removeEntry(selectedEntry)}
                    buttonProps={{ size: "sm", variant: "destructive" }}
                  >
                    <ArchiveX size={14} className="mr-2" /> Uit geschiedenis verwijderen
                  </ConfirmActionButton>
                </div>
                <div className="pb-tile p-3 text-xs leading-5 text-muted-foreground">
                  Verwijderen verbergt het item alleen in deze tijdlijn. De oorspronkelijke inhoud blijft in de eigen module beschikbaar.
                </div>
              </>
            ) : <p className="text-sm text-muted-foreground">Selecteer een geschiedenisitem.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default ProjectHistory;
