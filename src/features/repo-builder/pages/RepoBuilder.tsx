"use client";

import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Archive,
  ArrowRight,
  Boxes,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Download,
  FileCode2,
  FileSearch,
  FileText,
  FolderTree,
  GitBranch,
  Layers3,
  ListChecks,
  PackageCheck,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Sparkles,
  TerminalSquare,
  Workflow,
} from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Textarea } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { ActionGroup } from "@/shared/components/ActionGroup";
import { ConfirmActionButton } from "@/shared/components/ConfirmActionButton";
import { ProjectOperatingStepCard } from "@/shared/components/ProjectOperatingStepCard";
import { useProject } from "@/shared/contexts/ProjectContext";
import type { RepoBlueprint, RepoBuilderMode, RepoDeliveryPackage, RepoExpansionBrief, RepoWorkPlan, RepoStateSnapshot, RepositoryImportMode, RepositoryIntake } from "@/shared/lib/model";
import { formatSkillsForCodexHandoff, getActiveProjectSkills, getSkillCoverageSummary, getSkillNames } from "@/shared/lib/codexSkills";
import {
  createRepositoryScannerCommandKit,
  evaluateRepositoryScannerReadiness,
  formatRepositoryIntakeMarkdown,
  formatRepositoryScannerKitMarkdown,
  recommendRepoBuilderActionsFromIntake,
} from "@/shared/lib/repositoryIntake";
import { getBuildLoopModuleExplanation } from "@/shared/lib/buildLoopWalkthrough";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { showError, showSuccess } from "@/utils/toast";
import { GiteaProjectConnection } from "@/features/repo-builder/components/GiteaProjectConnection";
import { RepoBuilderWorkflowSection } from "@/features/repo-builder/components/RepoBuilderWorkflowSection";

const downloadText = (filename: string, content: string) => {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

const artifactStatusVariant = (status: string) => {
  if (["required", "exists"].includes(status)) return "default";
  if (status === "recommended") return "secondary";
  if (status === "defer") return "outline";
  return "outline";
};

const blueprintToMarkdown = (projectName: string, blueprint: RepoBlueprint) => [
  `# ${blueprint.title}`,
  "",
  `Project: ${projectName}`,
  `Status: ${blueprint.status}`,
  `Generated: ${blueprint.generatedAt}`,
  `Updated: ${blueprint.updatedAt}`,
  "",
  "## Summary",
  blueprint.summary,
  "",
  "## Stack profile",
  ...blueprint.stackProfile.map((item) => `- ${item}`),
  "",
  "## Folder strategy",
  blueprint.folderStrategy,
  "",
  "## Repository artifacts",
  ...blueprint.artifacts.map((artifact) => `- ${artifact.path} (${artifact.kind}, ${artifact.status}) - ${artifact.purpose}`),
  "",
  "## Implementation slices",
  ...blueprint.implementationSlices.flatMap((slice, index) => [
    `### ${index + 1}. ${slice.title}`,
    "",
    slice.objective,
    "",
    "Files to create:",
    ...slice.filesToCreate.map((file) => `- ${file}`),
    "",
    "Files to modify:",
    ...slice.filesToModify.map((file) => `- ${file}`),
    "",
    "Acceptance checks:",
    ...slice.acceptanceChecks.map((check) => `- [ ] ${check}`),
    "",
    "Validation commands:",
    ...slice.validationCommands.map((command) => `- ${command}`),
    "",
    "Rollback notes:",
    ...slice.rollbackNotes.map((note) => `- ${note}`),
    "",
    `Review gate: ${slice.reviewGate}`,
    "",
  ]),
  "## Codex handoff",
  "```text",
  blueprint.codexHandoff,
  "```",
  "",
  "## Risk notes",
  ...blueprint.riskNotes.map((note) => `- ${note}`),
  "",
  "## Active skills",
  ...(blueprint.skillIds?.length ? getSkillNames(blueprint.skillIds).map((name) => `- ${name}`) : ["- none recorded"]),
].join("\n");

const expansionBriefToMarkdown = (projectName: string, brief: RepoExpansionBrief) => [
  `# ${brief.title}`,
  "",
  `Project: ${projectName}`,
  `Status: ${brief.status}`,
  `Mode: ${brief.expansionType}`,
  `Target area: ${brief.targetArea}`,
  `Updated: ${brief.updatedAt}`,
  "",
  "## Summary",
  brief.summary,
  "",
  "## Linked design documentation",
  ...(brief.designDocumentationIds.length ? brief.designDocumentationIds.map((id) => `- ${id}`) : ["- none selected"]),
  "",
  "## Repository changes",
  ...brief.repositoryChanges.map((change) => `- ${change.action.toUpperCase()} ${change.path} - ${change.rationale}`),
  "",
  "## Implementation slices",
  ...brief.implementationSlices.flatMap((slice, index) => [
    `### ${index + 1}. ${slice.title}`,
    slice.objective,
    "",
    "Acceptance checks:",
    ...slice.acceptanceChecks.map((check) => `- [ ] ${check}`),
    "",
  ]),
  "## Codex handoff",
  "```text",
  brief.codexHandoff,
  "```",
  "",
  "## Risk notes",
  ...brief.riskNotes.map((note) => `- ${note}`),
  "",
  "## Skill set",
  ...(brief.skillIds?.length ? getSkillNames(brief.skillIds).map((name) => `- ${name}`) : ["- none recorded"]),
].join("\n");


const deliveryPackageToMarkdown = (projectName: string, deliveryPackage: RepoDeliveryPackage) => [
  `# ${deliveryPackage.title}`,
  "",
  `Project: ${projectName}`,
  `Status: ${deliveryPackage.status}`,
  `Package type: ${deliveryPackage.packageType}`,
  `Target area: ${deliveryPackage.targetArea}`,
  `Updated: ${deliveryPackage.updatedAt}`,
  "",
  "## Summary",
  deliveryPackage.summary,
  "",
  "## Linked planning artifacts",
  `- Foundation blueprint: ${deliveryPackage.linkedBlueprintId ?? "none"}`,
  `- Expansion brief: ${deliveryPackage.linkedExpansionBriefId ?? "none"}`,
  "",
  "## File manifest",
  ...deliveryPackage.fileManifest.map((file) => `- ${file.changeType.toUpperCase()} ${file.path} - ${file.purpose}`),
  "",
  "## Execution steps",
  ...deliveryPackage.executionSteps.map((step, index) => `${index + 1}. ${step}`),
  "",
  "## Handoff checklist",
  ...deliveryPackage.handoffChecklist.map((item) => `- [ ] ${item}`),
  "",
  "## Validation commands",
  ...deliveryPackage.validationCommands.map((command) => `- ${command}`),
  "",
  "## Skill set",
  ...(deliveryPackage.skillIds?.length ? getSkillNames(deliveryPackage.skillIds).map((name) => `- ${name}`) : ["- none recorded"]),
  "",
  "## Rollback plan",
  ...deliveryPackage.rollbackPlan.map((step) => `- ${step}`),
  "",
  "## Codex prompt",
  "```text",
  deliveryPackage.codexPrompt,
  "```",
].join("\n");


const repoStateSnapshotToMarkdown = (projectName: string, snapshot: RepoStateSnapshot) => [
  `# ${snapshot.title}`,
  "",
  `Project: ${projectName}`,
  `Status: ${snapshot.status}`,
  `Inventory source: ${snapshot.inventorySource}`,
  `Updated: ${snapshot.updatedAt}`,
  "",
  "## Summary",
  snapshot.summary,
  "",
  "## Repository profile",
  ...(snapshot.repositoryProfile.length ? snapshot.repositoryProfile.map((item) => `- ${item}`) : ["- no profile items yet"]),
  "",
  "## Known root files",
  ...(snapshot.knownRootFiles.length ? snapshot.knownRootFiles.map((file) => `- ${file}`) : ["- none mapped yet"]),
  "",
  "## Known directories",
  ...(snapshot.knownDirectories.length ? snapshot.knownDirectories.map((directory) => `- ${directory}`) : ["- none mapped yet"]),
  "",
  "## Planned files",
  ...(snapshot.plannedFiles.length ? snapshot.plannedFiles.map((file) => `- ${file}`) : ["- no planned files yet"]),
  "",
  "## Touched areas",
  ...(snapshot.touchedAreas.length ? snapshot.touchedAreas.map((area) => `- ${area}`) : ["- no touched areas yet"]),
  "",
  "## Repo gaps",
  ...(snapshot.gaps.length ? snapshot.gaps.flatMap((gap) => [
    `### ${gap.title}`,
    `Severity: ${gap.severity}`,
    `Area: ${gap.area}`,
    gap.relatedSkillIds?.length ? `Related skills: ${getSkillNames(gap.relatedSkillIds).join(", ")}` : "",
    gap.recommendation,
    "Related paths:",
    ...(gap.relatedPaths.length ? gap.relatedPaths.map((path) => `- ${path}`) : ["- none"]),
    "",
  ]) : ["- no open repo gaps detected"]),
  "## Next recommended actions",
  ...snapshot.nextRecommendedActions.map((action) => `- ${action}`),
  "",
  "## Validation commands",
  ...snapshot.validationCommands.map((command) => `- ${command}`),
  "",
  "## Handoff notes",
  ...snapshot.handoffNotes.map((note) => `- ${note}`),
].join("\n");


const workPlanToMarkdown = (projectName: string, plan: RepoWorkPlan) => [
  `# ${plan.title}`,
  "",
  `Project: ${projectName}`,
  `Status: ${plan.status}`,
  `Scope: ${plan.scope}`,
  `Updated: ${plan.updatedAt}`,
  "",
  "## Summary",
  plan.summary,
  "",
  "## Source delivery packages",
  ...(plan.sourceDeliveryPackageIds.length ? plan.sourceDeliveryPackageIds.map((id) => `- ${id}`) : ["- none yet"]),
  "",
  "## Roadmap items",
  ...plan.roadmapItems.flatMap((item, index) => [
    `### ${index + 1}. ${item.title}`,
    "",
    `Phase: ${item.phase}`,
    `Priority: ${item.priority}`,
    `Status: ${item.status}`,
    `Target area: ${item.targetArea}`,
    `Skills: ${item.skillIds?.length ? getSkillNames(item.skillIds).join(", ") : "none recorded"}`,
    "",
    "Files:",
    ...(item.filePaths.length ? item.filePaths.map((file) => `- ${file}`) : ["- no files listed yet"]),
    "",
    "Acceptance checks:",
    ...item.acceptanceChecks.map((check) => `- [ ] ${check}`),
    "",
    "Validation commands:",
    ...item.validationCommands.map((command) => `- ${command}`),
    "",
  ]),
  "## Codex batch plan",
  ...plan.codexBatchPlan.map((step) => `- ${step}`),
  "",
  "## Validation strategy",
  ...plan.validationStrategy.map((command) => `- ${command}`),
  "",
  "## Handoff sequence",
  ...plan.handoffSequence.map((step, index) => `${index + 1}. ${step}`),
  "",
  "## Skill set",
  ...(plan.skillIds?.length ? getSkillNames(plan.skillIds).map((name) => `- ${name}`) : ["- none recorded"]),
].join("\n");

const modeLabel: Record<RepoBuilderMode, string> = {
  foundation: "Repositorybasis",
  "design-expansion": "Uitbreiden vanuit ontwerp",
  "feature-expansion": "Feature-uitbreiding",
  "validation-hardening": "Validatie versterken",
};

const modeExample: Record<RepoBuilderMode, string> = {
  foundation: "Bijvoorbeeld: README, AGENTS.md, omgevingssjabloon, validatiescripts en de eerste mappenstructuur.",
  "design-expansion": "Bijvoorbeeld: vertaal architectuurdocumentatie en API-contracten naar één kleine implementatiesnede.",
  "feature-expansion": "Bijvoorbeeld: voeg één afgebakend featuregebied toe met bestanden, controles, rollback en handoffscope.",
  "validation-hardening": "Bijvoorbeeld: voeg auditscripts, QA-controles, regressiegeheugen en releasebewijzen toe.",
};

const RepoBuilder = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const {
    findProjectById,
    generateRepoBlueprint,
    archiveRepoBlueprint,
    generateRepoExpansionBrief,
    archiveRepoExpansionBrief,
    generateRepoDeliveryPackage,
    archiveRepoDeliveryPackage,
    generateRepoWorkPlan,
    archiveRepoWorkPlan,
    generateRepoStateSnapshot,
    archiveRepoStateSnapshot,
    saveRepositoryIntake,
    archiveRepositoryIntake,
    createRepoExpansionFromGap,
    createRepoDeliveryPackageFromGap,
    generateCodexHandoff,
  } = useProject();
  const project = projectId ? findProjectById(projectId) : undefined;
  const [mode, setMode] = useState<RepoBuilderMode>("foundation");
  const [targetArea, setTargetArea] = useState("");
  const [objective, setObjective] = useState("");
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [preview, setPreview] = useState("");
  const [previewSource, setPreviewSource] = useState("Geselecteerd artefact");
  const [intakeTitle, setIntakeTitle] = useState("");
  const [intakeSourceType, setIntakeSourceType] = useState<RepositoryImportMode>("mixed");
  const [intakeRawInput, setIntakeRawInput] = useState("");

  const activeBlueprints = useMemo(() => (project?.repoBlueprints ?? []).filter((blueprint) => blueprint.status !== "archived"), [project]);
  const latestBlueprint = activeBlueprints[0];
  const [selectedBlueprintId, setSelectedBlueprintId] = useState(latestBlueprint?.id ?? "");
  const selectedBlueprint = activeBlueprints.find((blueprint) => blueprint.id === selectedBlueprintId) ?? latestBlueprint;
  const activeExpansionBriefs = useMemo(() => (project?.repoExpansionBriefs ?? []).filter((brief) => brief.status !== "archived"), [project]);
  const latestBrief = activeExpansionBriefs[0];
  const [selectedBriefId, setSelectedBriefId] = useState(latestBrief?.id ?? "");
  const selectedBrief = activeExpansionBriefs.find((brief) => brief.id === selectedBriefId) ?? latestBrief;
  const activeDeliveryPackages = useMemo(() => (project?.repoDeliveryPackages ?? []).filter((deliveryPackage) => deliveryPackage.status !== "archived"), [project]);
  const latestDeliveryPackage = activeDeliveryPackages[0];
  const [selectedDeliveryPackageId, setSelectedDeliveryPackageId] = useState(latestDeliveryPackage?.id ?? "");
  const selectedDeliveryPackage = activeDeliveryPackages.find((deliveryPackage) => deliveryPackage.id === selectedDeliveryPackageId) ?? latestDeliveryPackage;
  const activeWorkPlans = useMemo(() => (project?.repoWorkPlans ?? []).filter((plan) => plan.status !== "archived"), [project]);
  const latestWorkPlan = activeWorkPlans[0];
  const [selectedWorkPlanId, setSelectedWorkPlanId] = useState(latestWorkPlan?.id ?? "");
  const selectedWorkPlan = activeWorkPlans.find((plan) => plan.id === selectedWorkPlanId) ?? latestWorkPlan;
  const activeRepoStateSnapshots = useMemo(() => (project?.repoStateSnapshots ?? []).filter((snapshot) => snapshot.status !== "archived"), [project]);
  const latestRepoStateSnapshot = activeRepoStateSnapshots[0];
  const [selectedRepoStateSnapshotId, setSelectedRepoStateSnapshotId] = useState(latestRepoStateSnapshot?.id ?? "");
  const selectedRepoStateSnapshot = activeRepoStateSnapshots.find((snapshot) => snapshot.id === selectedRepoStateSnapshotId) ?? latestRepoStateSnapshot;
  const activeRepositoryIntakes = useMemo(() => (project?.repositoryIntakes ?? []).filter((intake) => intake.status !== "archived"), [project]);
  const latestRepositoryIntake = activeRepositoryIntakes[0];
  const [selectedRepositoryIntakeId, setSelectedRepositoryIntakeId] = useState(latestRepositoryIntake?.id ?? "");
  const selectedRepositoryIntake = activeRepositoryIntakes.find((intake) => intake.id === selectedRepositoryIntakeId) ?? latestRepositoryIntake;
  const repositoryScannerKit = useMemo(() => createRepositoryScannerCommandKit(project?.name ?? "ProjectBrain project"), [project?.name]);
  const scannerReadiness = useMemo(() => evaluateRepositoryScannerReadiness(selectedRepositoryIntake), [selectedRepositoryIntake]);
  const activeCodexHandoffs = useMemo(() => (project?.codexHandoffs ?? []).filter((handoff) => !handoff.archived), [project]);
  const activeHandoffReviews = useMemo(() => (project?.handoffReviews ?? []).filter((review) => !review.archived), [project]);
  const activeExecutionFeedback = useMemo(() => (project?.codexExecutionFeedback ?? []).filter((feedback) => !feedback.archived), [project]);
  const [openRepoSectionIds, setOpenRepoSectionIds] = useState<string[]>([]);
  const [showRepoContext, setShowRepoContext] = useState(false);

  if (!project) return <ProjectRouteFallback projectId={projectId} />;

  const activeSkills = getActiveProjectSkills(project);
  const skillCoverage = getSkillCoverageSummary(project, activeSkills);
  const skillBlock = formatSkillsForCodexHandoff(activeSkills);
  const acceptedReviewItems = (project.starterReviewItems ?? []).filter((item) => ["accepted", "edited", "merged", "converted"].includes(item.attribution?.approvalState ?? "pending"));
  const sourceCount = (project.sourceLibrary ?? []).filter((source) => source.status !== "archived").length;
  const contextPackCount = (project.starterContextPacks ?? []).length;
  const designDocs = (project.starterDocumentationItems ?? []).filter((doc) => ["architecture docs", "feature specs", "API contract docs", "Codex instructions", "current state report", "README summary"].includes(doc.kind));
  const approvedDesignDocs = designDocs.filter((doc) => ["approved", "current"].includes(doc.status) || doc.approvalState === "approved");
  const selectedDesignDocIds = selectedDocIds.length ? selectedDocIds : approvedDesignDocs.slice(0, 3).map((doc) => doc.id);
  const effectiveTargetArea = targetArea.trim() || project.firstRun?.firstSlice || project.workspaceState?.primaryObjective || "volgende repository-uitbreiding";
  const moduleExplanation = getBuildLoopModuleExplanation("repo-builder");
  const canPersistRepoArtifacts = projectBrainClientMode !== "real";
  const requireRepoArtifactPersistence = () => {
    if (canPersistRepoArtifacts) return true;
    showError("Repositoryartefacten zijn in de live-omgeving alleen-lezen totdat duurzame opslag beschikbaar is.");
    return false;
  };

  const blueprintReadinessChecks = [
    { label: "Projectbrief aanwezig", passed: Boolean(project.firstRun), route: `/projects/${project.id}/workspace` },
    { label: "Bronmateriaal bewaard", passed: sourceCount > 0, route: `/projects/${project.id}/source-library` },
    { label: "Reviewinvoer goedgekeurd", passed: acceptedReviewItems.length > 0, route: `/projects/${project.id}/review-queue` },
    { label: "Ontwerpdocumentatie aanwezig", passed: designDocs.length > 0, route: `/projects/${project.id}/documentation` },
    { label: "Repositoryplan opgesteld", passed: Boolean(selectedBlueprint || selectedBrief), route: `/projects/${project.id}/repo-builder` },
    { label: "Deliverypakket gereed", passed: Boolean(selectedDeliveryPackage), route: `/projects/${project.id}/repo-builder` },
    { label: "Werkplan geordend", passed: Boolean(selectedWorkPlan), route: `/projects/${project.id}/repo-builder` },
    { label: "Repositorystatus vernieuwd", passed: Boolean(selectedRepoStateSnapshot), route: `/projects/${project.id}/repo-builder` },
  ];
  const readinessScore = Math.round((blueprintReadinessChecks.filter((check) => check.passed).length / blueprintReadinessChecks.length) * 100);
  const repoBuilderSections = [
    { id: "repository-intake", label: "Intake", state: activeRepositoryIntakes.length ? "ready" : "next" },
    { id: "foundation-blueprint", label: "Basis", state: activeBlueprints.length ? "ready" : "next" },
    { id: "expansion-briefs", label: "Uitbreiding", state: activeExpansionBriefs.length ? "ready" : "next" },
    { id: "delivery-package", label: "Deliverypakket", state: activeDeliveryPackages.length ? "ready" : "next" },
    { id: "work-plan", label: "Werkplan", state: activeWorkPlans.length ? "ready" : "next" },
    { id: "repo-state-snapshot", label: "Repositorystatus", state: activeRepoStateSnapshots.length ? "ready" : "next" },
    { id: "active-codex-handoff", label: "Handoff", state: activeCodexHandoffs.length ? "ready" : "next" },
  ];
  const artifactChain = [
    {
      label: "1. Intake",
      owner: "Aangeleverde informatie",
      truth: activeRepositoryIntakes.length ? "informatie bewaard" : "nog nodig",
      route: "repository-intake",
    },
    {
      label: "2. Repositorybasis",
      owner: "ProjectBrain-concept",
      truth: selectedBlueprint ? "basis geselecteerd" : "nog niet gemaakt",
      route: "foundation-blueprint",
    },
    {
      label: "3. Uitbreiding",
      owner: "ProjectBrain-concept",
      truth: selectedBrief ? "brief geselecteerd" : "optioneel",
      route: "expansion-briefs",
    },
    {
      label: "4. Deliverypakket",
      owner: "Uitvoeringsgrens",
      truth: selectedDeliveryPackage ? "pakket geselecteerd" : "nog niet verpakt",
      route: "delivery-package",
    },
    {
      label: "5. Werkplan",
      owner: "Volgorde",
      truth: selectedWorkPlan ? "plan geselecteerd" : "nog niet geordend",
      route: "work-plan",
    },
    {
      label: "6. Repositorystatus",
      owner: "Afgeleide kaart",
      truth: selectedRepoStateSnapshot ? "planningskaart" : "nog niet vernieuwd",
      route: "repo-state-snapshot",
    },
    {
      label: "7. Handoff",
      owner: "Codex-invoer",
      truth: activeCodexHandoffs.length ? "klaar voor uitvoering" : "nog niet gemaakt",
      route: "active-codex-handoff",
    },
  ];
  const repoBuilderNextAction = !activeRepositoryIntakes.length
    ? "Leg eerst de actuele repositorystructuur vast. Zo baseer je vervolgstappen op controleerbare informatie."
    : !selectedBlueprint
      ? "Maak vanuit de bewaarde intake een repositorybasis met structuur, documentatie en validatie."
      : !selectedBrief
        ? "Baken de eerstvolgende uitbreiding af vanuit de goedgekeurde ontwerpdocumentatie."
        : !selectedDeliveryPackage
          ? "Bundel de geselecteerde uitbreiding tot een concreet, uitvoerbaar deliverypakket."
          : !selectedWorkPlan
            ? "Orden de deliverypakketten tot een klein en uitvoerbaar repositorywerkplan."
            : !selectedRepoStateSnapshot
              ? "Vernieuw de repositorystatus voordat je de uitvoering overdraagt."
              : !activeCodexHandoffs.length
                ? "Maak de gecontroleerde Codex-handoff voor de volgende uitvoeringssessie."
                : "De keten is voorbereid. Controleer de handoff en ga daarna verder in de buildloop.";
  const repoSequenceReadyCount = repoBuilderSections.filter((section) => section.state === "ready").length;
  const currentRepoPhase = !activeRepositoryIntakes.length
    ? "Repository-intake"
    : !selectedBlueprint
      ? "Repositorybasis"
      : !selectedBrief
        ? "Uitbreiding afbakenen"
        : !selectedDeliveryPackage
          ? "Deliverypakket"
          : !selectedWorkPlan
            ? "Werkplan"
            : !selectedRepoStateSnapshot
              ? "Repositorystatus"
              : !activeCodexHandoffs.length
                ? "Codex-handoff"
                : "Klaar voor uitvoering";
  const nextRepoSectionId = !activeRepositoryIntakes.length
    ? "repository-intake"
    : !selectedBlueprint
      ? "foundation-blueprint"
      : !selectedBrief
        ? "expansion-briefs"
        : !selectedDeliveryPackage
          ? "delivery-package"
          : !selectedWorkPlan
            ? "work-plan"
            : !selectedRepoStateSnapshot
              ? "repo-state-snapshot"
              : "active-codex-handoff";
  const repoFlowReady = Boolean(activeRepositoryIntakes.length && selectedBlueprint && selectedBrief && selectedDeliveryPackage && selectedWorkPlan && selectedRepoStateSnapshot && activeCodexHandoffs.length);
  const recommendedActionLabel = repoFlowReady ? "Verder in de buildloop" : `Open ${repoBuilderSections.find((section) => section.id === nextRepoSectionId)?.label.toLowerCase() ?? "volgende stap"}`;
  const handleRecommendedAction = () => {
    if (repoFlowReady) {
      navigate(`/projects/${project.id}/build-loop`);
      return;
    }
    openRepoSection(nextRepoSectionId);
  };
  const selectedArtifactPreview = selectedRepoStateSnapshot
    ? { source: `Repositorystatus: ${selectedRepoStateSnapshot.title}`, text: repoStateSnapshotToMarkdown(project.name, selectedRepoStateSnapshot) }
    : selectedWorkPlan
      ? { source: `Werkplan: ${selectedWorkPlan.title}`, text: workPlanToMarkdown(project.name, selectedWorkPlan) }
      : selectedDeliveryPackage
        ? { source: `Deliverypakket: ${selectedDeliveryPackage.title}`, text: deliveryPackageToMarkdown(project.name, selectedDeliveryPackage) }
        : selectedBrief
          ? { source: `Uitbreidingsbrief: ${selectedBrief.title}`, text: expansionBriefToMarkdown(project.name, selectedBrief) }
          : selectedBlueprint
            ? { source: `Repositorybasis: ${selectedBlueprint.title}`, text: blueprintToMarkdown(project.name, selectedBlueprint) }
            : selectedRepositoryIntake
              ? { source: `Repository-intake: ${selectedRepositoryIntake.title}`, text: formatRepositoryIntakeMarkdown(selectedRepositoryIntake) }
              : { source: "Geen artefact geselecteerd", text: "Er is nog geen repositoryartefact gegenereerd." };
  const setPreviewArtifact = (text: string, source: string) => {
    setPreview(text);
    setPreviewSource(source);
  };
  const resetPreviewToSelectedArtifact = () => {
    setPreviewArtifact(selectedArtifactPreview.text, selectedArtifactPreview.source);
    showSuccess("Voorbeeld teruggezet naar het geselecteerde artefact");
  };
  const openRepoSection = (sectionId: string) => {
    if (sectionId === "foundation-blueprint") setMode("foundation");
    if (sectionId === "expansion-briefs") setMode((current) => current === "foundation" ? "design-expansion" : current);
    setOpenRepoSectionIds((current) => current.includes(sectionId) ? current : [...current, sectionId]);
    window.requestAnimationFrame(() => {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };
  const toggleRepoSection = (sectionId: string) => {
    if (sectionId === "foundation-blueprint") setMode("foundation");
    if (sectionId === "expansion-briefs") setMode((current) => current === "foundation" ? "design-expansion" : current);
    setOpenRepoSectionIds((current) =>
      current.includes(sectionId)
        ? current.filter((id) => id !== sectionId)
        : [...current, sectionId],
    );
  };
  const isRepoSectionOpen = (sectionId: string) => openRepoSectionIds.includes(sectionId);

  const generateFoundation = () => {
    if (!requireRepoArtifactPersistence()) return;
    const blueprint = generateRepoBlueprint(project.id);
    if (blueprint) {
      setSelectedBlueprintId(blueprint.id);
      setMode("foundation");
      setPreviewArtifact(blueprintToMarkdown(project.name, blueprint), `Repositorybasis: ${blueprint.title}`);
      setOpenRepoSectionIds((current) => current.includes("foundation-blueprint") ? current : [...current, "foundation-blueprint"]);
      showSuccess("Repositorybasis gegenereerd");
    }
  };

  const generateExpansion = () => {
    if (!requireRepoArtifactPersistence()) return;
    const brief = generateRepoExpansionBrief(project.id, {
      expansionType: mode === "foundation" ? "design-expansion" : mode,
      targetArea: effectiveTargetArea,
      designDocumentationIds: selectedDesignDocIds,
      objective,
    });
    if (brief) {
      setSelectedBriefId(brief.id);
      setMode(brief.expansionType);
      setPreviewArtifact(expansionBriefToMarkdown(project.name, brief), `Uitbreidingsbrief: ${brief.title}`);
      setOpenRepoSectionIds((current) => current.includes("expansion-briefs") ? current : [...current, "expansion-briefs"]);
      showSuccess("Uitbreidingsbrief gegenereerd");
    }
  };

  const copyText = async (text: string, message: string, source = "Gekopieerd artefact") => {
    setPreviewArtifact(text, source);
    try {
      await navigator.clipboard?.writeText(text);
      showSuccess(message);
    } catch {
      showSuccess("Voorbereid; het klembord is niet beschikbaar");
    }
  };

  const analyzeRepositoryIntake = () => {
    if (!requireRepoArtifactPersistence()) return;
    const intake = saveRepositoryIntake(project.id, {
      title: intakeTitle,
      rawInput: intakeRawInput,
      sourceType: intakeSourceType,
    });
    if (intake) {
      setSelectedRepositoryIntakeId(intake.id);
      setPreviewArtifact(formatRepositoryIntakeMarkdown(intake), `Repository-intake: ${intake.title}`);
      setIntakeRawInput("");
      setIntakeTitle("");
      setOpenRepoSectionIds((current) => current.includes("repository-intake") ? current : [...current, "repository-intake"]);
      showSuccess("Repository-intake geanalyseerd en bewaard");
    }
  };

  const copyRepositoryIntake = (intake: RepositoryIntake | undefined = selectedRepositoryIntake) =>
    intake && copyText(formatRepositoryIntakeMarkdown(intake), "Repository-intake gekopieerd", `Repository-intake: ${intake.title}`);

  const downloadRepositoryIntake = () => {
    if (!selectedRepositoryIntake) return;
    const markdown = formatRepositoryIntakeMarkdown(selectedRepositoryIntake);
    setPreviewArtifact(markdown, `Gedownloade repository-intake: ${selectedRepositoryIntake.title}`);
    downloadText(`${project.id}-repository-intake.md`, markdown);
    showSuccess("Repository-intake gedownload");
  };

  const copyRepositoryScannerKit = () =>
    copyText(
      formatRepositoryScannerKitMarkdown(project.name),
      "Repository-scannerpakket gekopieerd",
      "Repository-scannerpakket",
    );

  const downloadRepositoryScannerKit = () => {
    const markdown = formatRepositoryScannerKitMarkdown(project.name);
    setPreviewArtifact(markdown, "Gedownload repository-scannerpakket");
    downloadText(`${project.id}-repository-scanner-handoff-kit.md`, markdown);
    showSuccess("Repository-scannerpakket gedownload");
  };

  const archiveSelectedRepositoryIntake = () => {
    if (!selectedRepositoryIntake) return;
    if (!requireRepoArtifactPersistence()) return;
    archiveRepositoryIntake(project.id, selectedRepositoryIntake.id);
    setSelectedRepositoryIntakeId("");
    showSuccess("Repository-intake gearchiveerd");
  };

  const createExpansionFromGap = (intakeId: string, gapId: string) => {
    if (!requireRepoArtifactPersistence()) return;
    const brief = createRepoExpansionFromGap(project.id, intakeId, gapId);
    if (brief) {
      setSelectedBriefId(brief.id);
      setPreviewArtifact(expansionBriefToMarkdown(project.name, brief), `Uitbreidingsbrief vanuit hiaat: ${brief.title}`);
      setOpenRepoSectionIds((current) => current.includes("expansion-briefs") ? current : [...current, "expansion-briefs"]);
      showSuccess("Uitbreidingsbrief vanuit repositoryhiaat gemaakt");
    }
  };

  const createDeliveryFromGap = (intakeId: string, gapId: string) => {
    if (!requireRepoArtifactPersistence()) return;
    const deliveryPackage = createRepoDeliveryPackageFromGap(project.id, intakeId, gapId);
    if (deliveryPackage) {
      setSelectedDeliveryPackageId(deliveryPackage.id);
      setPreviewArtifact(deliveryPackageToMarkdown(project.name, deliveryPackage), `Deliverypakket vanuit hiaat: ${deliveryPackage.title}`);
      setOpenRepoSectionIds((current) => current.includes("delivery-package") ? current : [...current, "delivery-package"]);
      showSuccess("Deliverypakket vanuit repositoryhiaat gemaakt");
    }
  };

  const createHandoffFromSource = (sourceType: "delivery-package" | "repo-gap" | "work-plan" | "repo-state-snapshot", sourceId: string) => {
    if (!requireRepoArtifactPersistence()) return;
    const handoff = generateCodexHandoff(project.id, { sourceType, sourceId });
    if (handoff) {
      setPreviewArtifact(handoff.promptText, `Codex-handoff: ${sourceType}`);
      setOpenRepoSectionIds((current) => current.includes("active-codex-handoff") ? current : [...current, "active-codex-handoff"]);
      showSuccess("Codex-handoff gegenereerd");
    }
  };

  const copyBlueprint = () => selectedBlueprint && copyText(blueprintToMarkdown(project.name, selectedBlueprint), "Repositorybasis gekopieerd", `Repositorybasis: ${selectedBlueprint.title}`);
  const downloadBlueprint = () => {
    if (!selectedBlueprint) return;
    const markdown = blueprintToMarkdown(project.name, selectedBlueprint);
    setPreviewArtifact(markdown, `Gedownloade repositorybasis: ${selectedBlueprint.title}`);
    downloadText(`${project.id}-repo-foundation-blueprint.md`, markdown);
    showSuccess("Repositorybasis gedownload");
  };
  const copyExpansion = () => selectedBrief && copyText(expansionBriefToMarkdown(project.name, selectedBrief), "Uitbreidingsbrief gekopieerd", `Uitbreidingsbrief: ${selectedBrief.title}`);
  const downloadExpansion = () => {
    if (!selectedBrief) return;
    const markdown = expansionBriefToMarkdown(project.name, selectedBrief);
    setPreviewArtifact(markdown, `Gedownloade uitbreidingsbrief: ${selectedBrief.title}`);
    downloadText(`${project.id}-repo-expansion-brief.md`, markdown);
    showSuccess("Uitbreidingsbrief gedownload");
  };

  const generateDeliveryPackage = (packageType?: RepoDeliveryPackage["packageType"]) => {
    if (!requireRepoArtifactPersistence()) return;
    const deliveryPackage = generateRepoDeliveryPackage(project.id, {
      packageType: packageType ?? (selectedBrief ? "expansion-handoff" : "foundation-handoff"),
      blueprintId: selectedBlueprint?.id,
      expansionBriefId: selectedBrief?.id,
      targetArea: selectedBrief?.targetArea ?? effectiveTargetArea,
    });
    if (deliveryPackage) {
      setSelectedDeliveryPackageId(deliveryPackage.id);
      const markdown = deliveryPackageToMarkdown(project.name, deliveryPackage);
      setPreviewArtifact(markdown, `Deliverypakket: ${deliveryPackage.title}`);
      setOpenRepoSectionIds((current) => current.includes("delivery-package") ? current : [...current, "delivery-package"]);
      showSuccess("Deliverypakket gegenereerd");
    }
  };

  const copyDeliveryPackage = () => selectedDeliveryPackage && copyText(deliveryPackageToMarkdown(project.name, selectedDeliveryPackage), "Deliverypakket gekopieerd", `Deliverypakket: ${selectedDeliveryPackage.title}`);
  const downloadDeliveryPackage = () => {
    if (!selectedDeliveryPackage) return;
    const markdown = deliveryPackageToMarkdown(project.name, selectedDeliveryPackage);
    setPreviewArtifact(markdown, `Gedownload deliverypakket: ${selectedDeliveryPackage.title}`);
    downloadText(`${project.id}-repo-delivery-package.md`, markdown);
    showSuccess("Deliverypakket gedownload");
  };

  const archiveBlueprint = () => {
    if (!selectedBlueprint) return;
    if (!requireRepoArtifactPersistence()) return;
    archiveRepoBlueprint(project.id, selectedBlueprint.id);
    setSelectedBlueprintId("");
    showSuccess("Repositorybasis gearchiveerd");
  };
  const archiveExpansion = () => {
    if (!selectedBrief) return;
    if (!requireRepoArtifactPersistence()) return;
    archiveRepoExpansionBrief(project.id, selectedBrief.id);
    setSelectedBriefId("");
    showSuccess("Uitbreidingsbrief gearchiveerd");
  };

  const archiveDeliveryPackage = () => {
    if (!selectedDeliveryPackage) return;
    if (!requireRepoArtifactPersistence()) return;
    archiveRepoDeliveryPackage(project.id, selectedDeliveryPackage.id);
    setSelectedDeliveryPackageId("");
    showSuccess("Deliverypakket gearchiveerd");
  };

  const generateWorkPlan = () => {
    if (!requireRepoArtifactPersistence()) return;
    const plan = generateRepoWorkPlan(project.id, {
      deliveryPackageIds: activeDeliveryPackages.map((deliveryPackage) => deliveryPackage.id),
      expansionBriefIds: activeExpansionBriefs.map((brief) => brief.id),
    });
    if (plan) {
      setSelectedWorkPlanId(plan.id);
      const markdown = workPlanToMarkdown(project.name, plan);
      setPreviewArtifact(markdown, `Werkplan: ${plan.title}`);
      setOpenRepoSectionIds((current) => current.includes("work-plan") ? current : [...current, "work-plan"]);
      showSuccess("Repositorywerkplan gegenereerd");
    }
  };

  const copyWorkPlan = () => selectedWorkPlan && copyText(workPlanToMarkdown(project.name, selectedWorkPlan), "Repositorywerkplan gekopieerd", `Werkplan: ${selectedWorkPlan.title}`);
  const downloadWorkPlan = () => {
    if (!selectedWorkPlan) return;
    const markdown = workPlanToMarkdown(project.name, selectedWorkPlan);
    setPreviewArtifact(markdown, `Gedownload werkplan: ${selectedWorkPlan.title}`);
    downloadText(`${project.id}-repo-work-plan.md`, markdown);
    showSuccess("Repositorywerkplan gedownload");
  };

  const archiveWorkPlan = () => {
    if (!selectedWorkPlan) return;
    if (!requireRepoArtifactPersistence()) return;
    archiveRepoWorkPlan(project.id, selectedWorkPlan.id);
    setSelectedWorkPlanId("");
    showSuccess("Repositorywerkplan gearchiveerd");
  };

  const generateStateSnapshot = () => {
    if (!requireRepoArtifactPersistence()) return;
    const snapshot = generateRepoStateSnapshot(project.id);
    if (snapshot) {
      setSelectedRepoStateSnapshotId(snapshot.id);
      const markdown = repoStateSnapshotToMarkdown(project.name, snapshot);
      setPreviewArtifact(markdown, `Repositorystatus: ${snapshot.title}`);
      setOpenRepoSectionIds((current) => current.includes("repo-state-snapshot") ? current : [...current, "repo-state-snapshot"]);
      showSuccess("Repositorystatus gegenereerd");
    }
  };

  const copyStateSnapshot = () => selectedRepoStateSnapshot && copyText(repoStateSnapshotToMarkdown(project.name, selectedRepoStateSnapshot), "Repositorystatus gekopieerd", `Repositorystatus: ${selectedRepoStateSnapshot.title}`);
  const downloadStateSnapshot = () => {
    if (!selectedRepoStateSnapshot) return;
    const markdown = repoStateSnapshotToMarkdown(project.name, selectedRepoStateSnapshot);
    setPreviewArtifact(markdown, `Gedownloade repositorystatus: ${selectedRepoStateSnapshot.title}`);
    downloadText(`${project.id}-repo-state-snapshot.md`, markdown);
    showSuccess("Repositorystatus gedownload");
  };

  const archiveStateSnapshot = () => {
    if (!selectedRepoStateSnapshot) return;
    if (!requireRepoArtifactPersistence()) return;
    archiveRepoStateSnapshot(project.id, selectedRepoStateSnapshot.id);
    setSelectedRepoStateSnapshotId("");
    showSuccess("Repositorystatus gearchiveerd");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Repositorybouwer"
        subtitle="Koppel de echte repository, leg de huidige structuur vast en bouw gecontroleerd door tot een uitvoerbare Codex-handoff."
        actions={
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
            <Workflow size={14} className="mr-2" />Naar de buildloop
          </Button>
        }
      />

      {!canPersistRepoArtifacts ? (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardContent className="p-4 text-sm">
            <p className="font-medium">Repositoryplanning is in de live-omgeving alleen-lezen</p>
            <p className="mt-1 text-muted-foreground">Repositories koppelen blijft beschikbaar. Nieuwe intakes, plannen, pakketten en handoffs worden pas opgeslagen zodra duurzame backendopslag beschikbaar is.</p>
          </CardContent>
        </Card>
      ) : null}

      <Card className="overflow-hidden border-primary/30 bg-gradient-to-br from-primary/10 via-background to-background">
        <CardContent className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:p-6">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Badge>Huidige fase: {currentRepoPhase}</Badge>
              <Badge variant="outline">{repoSequenceReadyCount}/{repoBuilderSections.length} stappen klaar</Badge>
              <Badge variant="outline">{readinessScore}% voorbereid</Badge>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Aanbevolen volgende stap</p>
              <h2 className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">{recommendedActionLabel}</h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{repoBuilderNextAction}</p>
            </div>
            <p className="text-xs text-muted-foreground">
              Volgorde: intake → basis → uitbreiding → deliverypakket → werkplan → repositorystatus → handoff.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row lg:flex-col lg:items-stretch">
            <Button className="w-full sm:w-auto lg:min-w-52" onClick={handleRecommendedAction}>
              {recommendedActionLabel}<ArrowRight size={15} className="ml-2" />
            </Button>
            {selectedDeliveryPackage ? (
              <Button className="w-full sm:w-auto" size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>
                Handoffs bekijken
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <GiteaProjectConnection projectId={project.id} />

      <div className="rounded-2xl border bg-background/95 p-2 shadow-sm backdrop-blur md:sticky md:top-3 md:z-20">
        <div className="mb-2 flex items-center justify-between gap-3 px-1 md:hidden">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Repositorystappen</p>
          <Badge variant="outline">tik om te openen</Badge>
        </div>
        <div className="flex snap-x gap-2 overflow-x-auto">
          {repoBuilderSections.map((section) => (
            <button
              key={section.id}
              type="button"
              onClick={() => toggleRepoSection(section.id)}
              aria-expanded={isRepoSectionOpen(section.id)}
              aria-controls={section.id}
              className={`flex min-w-max snap-start items-center gap-2 rounded-xl border px-3 py-2 text-sm transition hover:border-primary/50 hover:bg-muted/50 ${isRepoSectionOpen(section.id) ? "border-primary bg-primary/5" : ""}`}
            >
              <span>{section.label}</span>
              <Badge variant={section.state === "ready" ? "secondary" : "outline"}>{section.state === "ready" ? "klaar" : "volgende"}</Badge>
              {isRepoSectionOpen(section.id) ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
            </button>
          ))}
        </div>
      </div>

      <Card className="border-dashed bg-muted/20">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">Technische context en dekking</p>
            <p className="text-sm text-muted-foreground">Open de lifecycle, skilldekking en diagnostische status wanneer je die nodig hebt.</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => setShowRepoContext((value) => !value)} aria-expanded={showRepoContext} aria-controls="repo-context-details">
            {showRepoContext ? <ChevronUp size={14} className="mr-2" /> : <ChevronDown size={14} className="mr-2" />}
            {showRepoContext ? "Details verbergen" : "Details tonen"}
          </Button>
        </CardContent>
      </Card>

      <div id="repo-context-details" className={showRepoContext ? "space-y-6" : "hidden"}>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Workflow size={18} /> Lifecycle van repositoryartefacten
          </CardTitle>
          <CardDescription>
            Bekijk welk artefact op dit moment de basis vormt en wat nog informatie, concept, uitvoeringsgrens, planningskaart of Codex-invoer is.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-xs text-muted-foreground md:hidden">Veeg zijwaarts om de latere fasen te bekijken.</p>
          <div className="overflow-x-auto pb-2">
            <div className="grid min-w-[980px] grid-cols-7 gap-2 md:min-w-0">
              {artifactChain.map((artifact) => (
                <button
                  key={artifact.label}
                  type="button"
                  onClick={() => openRepoSection(artifact.route)}
                  className="rounded-lg border bg-background p-3 text-left text-sm transition hover:border-primary/50"
                >
                  <p className="font-semibold">{artifact.label}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{artifact.owner}</p>
                  <Badge className="mt-3" variant={artifact.truth.includes("nog") ? "outline" : "secondary"}>
                    {artifact.truth}
                  </Badge>
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <ProjectOperatingStepCard
        project={project}
        actionLabel="Projectstap volgen"
        onOpen={(route) => navigate(route)}
      />
      <Card className="border-l-4 border-l-violet-500 bg-violet-50/40">
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle>{moduleExplanation.title}</CardTitle>
              <CardDescription className="mt-1 max-w-3xl">
                Gebruik dit wanneer: {moduleExplanation.useWhen} Uitvoer: {moduleExplanation.outputs} Volgende stap: {moduleExplanation.nextStep}
              </CardDescription>
            </div>
            <Button variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
              <Workflow size={14} className="mr-2" />Verder in de buildloop
            </Button>
          </div>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-4 xl:grid-cols-7">
          {[
            ["Repository-intake", activeRepositoryIntakes.length ? "ready" : "next", "Repository-informatie importeren"],
            ["Repositorybasis", activeBlueprints.length ? "ready" : "next", "Basis genereren"],
            ["Uitbreidingsbrief", activeExpansionBriefs.length ? "ready" : "next", "Doelgebied afbakenen"],
            ["Deliverypakket", activeDeliveryPackages.length ? "ready" : "next", "Deliverypakket maken"],
            ["Werkplan", activeWorkPlans.length ? "ready" : "next", "Pakketten ordenen"],
            ["Repositorystatus", activeRepoStateSnapshots.length ? "ready" : "next", "Status vernieuwen"],
            ["Handoff", activeCodexHandoffs.length ? "ready" : "next", "Codex-handoff maken"],
          ].map(([label, state, helper]) => (
            <div key={label} className="rounded-lg border bg-background p-3 text-sm">
              <Badge variant={state === "ready" ? "secondary" : "outline"}>{state === "ready" ? "klaar" : "volgende"}</Badge>
              <p className="mt-2 font-semibold">{label}</p>
              <p className="mt-1 text-xs text-muted-foreground">{helper}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="border-l-4 border-l-primary bg-primary/5">
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><TerminalSquare size={18} /> Skillset</CardTitle>
              <CardDescription>
                Actieve Codex-skills sturen de repositorybasis, uitbreidingsbrieven, deliveryprompts, werkplannen en gevonden hiaten.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/skills`)}>Skills configureren</Button>
              <Button size="sm" variant="outline" onClick={() => copyText(skillBlock, "Skillblok gekopieerd", "Actief Codex-skillblok")}>Skillblok kopiëren</Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="rounded-lg border bg-background p-3 text-sm"><p className="text-xs text-muted-foreground">Actieve skills</p><p className="text-2xl font-semibold">{activeSkills.length}</p></div>
            <div className="rounded-lg border bg-background p-3 text-sm"><p className="text-xs text-muted-foreground">Categorieën</p><p className="text-2xl font-semibold">{skillCoverage.categories.length}</p></div>
            <div className="rounded-lg border bg-background p-3 text-sm"><p className="text-xs text-muted-foreground">Commando's</p><p className="text-2xl font-semibold">{skillCoverage.validationCommands.length}</p></div>
            <div className="rounded-lg border bg-background p-3 text-sm"><p className="text-xs text-muted-foreground">QA/QC</p><p className="font-semibold">{skillCoverage.hasQaSkill ? "gedekt" : "ontbreekt"}</p></div>
          </div>
          <div className="flex flex-wrap gap-2">
            {activeSkills.slice(0, 8).map((skill) => <Badge key={skill.id} variant="secondary">{skill.name}</Badge>)}
            {activeSkills.length > 8 ? <Badge variant="outline">+{activeSkills.length - 8}</Badge> : null}
          </div>
          <div className="rounded-lg border bg-background p-3 text-sm">
            <p className="font-semibold">Ontbrekende skilldekking</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Vul ontbrekende dekking gericht aan voordat je de repository laat aanpassen.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/skills?targetArea=repo-builder`)}>
                Repositoryskills configureren
              </Button>
              {!skillCoverage.hasQaSkill ? (
                <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/skills?category=quality`)}>
                  QA/QC-skill toevoegen
                </Button>
              ) : null}
              {!skillCoverage.validationCommands.length ? (
                <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/skills?needs=validation`)}>
                  Validatiecommando's toevoegen
                </Button>
              ) : null}
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/skills?recommended=repo-builder`)}>
                Aanbevolen skills bekijken
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
      </div>

      <RepoBuilderWorkflowSection
        id="repository-intake"
        title="Bestaande repository inventariseren"
        description="Voeg eerst controleerbare repository-informatie toe; leid daar pas daarna hiaten, skills en veilige vervolgstappen uit af."
        status={activeRepositoryIntakes.length ? "klaar" : "volgende"}
        open={isRepoSectionOpen("repository-intake")}
        onToggle={() => toggleRepoSection("repository-intake")}
      >
      <Card className="border-l-4 border-l-amber-500 bg-amber-50/40 dark:bg-amber-950/10">
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><FileSearch size={18} /> Bestaande repository inventariseren</CardTitle>
              <CardDescription>
                Plak een bestandsboom, package-manifest, repositorysamenvatting of notities over de huidige staat. ProjectBrain gebruikt dit als geïmporteerde informatie, niet als bewijs van de live-bestanden.
              </CardDescription>
            </div>
            <Badge variant="outline">{activeRepositoryIntakes.length} {activeRepositoryIntakes.length === 1 ? "intake" : "intakes"}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <details className="rounded-xl border border-dashed bg-background/70">
            <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium outline-none transition hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring">
              <span className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2"><TerminalSquare size={16} /> Scannercommando's voor betrouwbare invoer</span>
                <span className="text-xs font-normal text-muted-foreground">optioneel</span>
              </span>
            </summary>
          <Card className="rounded-t-none border-x-0 border-b-0 bg-transparent shadow-none">
            <CardHeader className="pb-3">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base"><TerminalSquare size={17} /> Scannerpakket voor repository-informatie</CardTitle>
                  <CardDescription>
                    Voer deze alleen-lezencommando's buiten ProjectBrain uit, plak de uitvoer hieronder en bewaar de intake. Zo blijft de herkomst controleerbaar.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={copyRepositoryScannerKit}>
                    <ClipboardCopy size={14} className="mr-2" />Scannerpakket kopiëren
                  </Button>
                  <Button size="sm" variant="outline" onClick={downloadRepositoryScannerKit}>
                    <Download size={14} className="mr-2" />Scannerpakket downloaden
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-3 lg:grid-cols-3">
                {repositoryScannerKit.map((item) => (
                  <div key={item.id} className="rounded-lg border bg-muted/20 p-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">{item.platform}</Badge>
                      <Badge variant="outline">alleen-lezen</Badge>
                    </div>
                    <p className="mt-3 font-semibold">{item.label}</p>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.purpose}</p>
                    <pre className="mt-3 max-h-36 overflow-auto whitespace-pre-wrap rounded-md bg-background p-2 text-[11px] text-muted-foreground">{item.command}</pre>
                    <p className="mt-2 text-xs text-muted-foreground">{item.expectedOutput}</p>
                  </div>
                ))}
              </div>
              <div className="rounded-lg border bg-amber-50/60 p-3 text-xs text-muted-foreground dark:bg-amber-950/10">
                Afbakening: ProjectBrain leest je bestandssysteem niet rechtstreeks. Jij verzamelt de informatie en plakt die hier; tot controle blijft ze gemarkeerd als geïmporteerde informatie.
              </div>
            </CardContent>
          </Card>
          </details>

          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px]">
            <Input value={intakeTitle} onChange={(event) => setIntakeTitle(event.target.value)} placeholder="Optionele titel voor deze intake" />
            <select value={intakeSourceType} onChange={(event) => setIntakeSourceType(event.target.value as RepositoryImportMode)} className="rounded-md border bg-background px-3 py-2 text-sm">
              <option value="mixed">Gemengde informatie</option>
              <option value="pasted-tree">Geplakte bestandsboom</option>
              <option value="file-list">Bestandslijst</option>
              <option value="package-json">package.json / manifest</option>
              <option value="repo-summary">Repositorysamenvatting</option>
            </select>
          </div>
          <Textarea
            value={intakeRawInput}
            onChange={(event) => setIntakeRawInput(event.target.value)}
            className="min-h-40 font-mono text-xs"
            placeholder={"Plak een bestandsboom, bestandslijst, package.json-fragment of samenvatting...\n\nVoorbeeld:\npackage.json\nsrc/main.tsx\nsrc/features/projects/pages/Projects.tsx\nbackend/src/app.ts\nbackend/prisma/schema.prisma\ndocker-compose.yml\ndocs/README.md"}
          />
          <ActionGroup
            primary={
              <>
                <Button onClick={analyzeRepositoryIntake} disabled={!intakeRawInput.trim()} aria-label="Repository-intake analyseren en bewaren">
                  <Sparkles size={14} className="mr-2" />Analyseren en bewaren
                </Button>
                <Button variant="outline" onClick={generateStateSnapshot} aria-label="Repositorystatus uit de huidige informatie opstellen">
                  <GitBranch size={14} className="mr-2" />Repositorystatus opstellen
                </Button>
              </>
            }
            secondary={
              <>
                <Button variant="outline" disabled={!selectedRepositoryIntake} onClick={() => copyRepositoryIntake()} aria-label="Geselecteerde repository-intake kopiëren">
                  <ClipboardCopy size={14} className="mr-2" />Intake kopiëren
                </Button>
                <Button variant="outline" disabled={!selectedRepositoryIntake} onClick={downloadRepositoryIntake} aria-label="Geselecteerde repository-intake downloaden">
                  <Download size={14} className="mr-2" />Intake downloaden
                </Button>
              </>
            }
            danger={
              <ConfirmActionButton
                title="Geselecteerde repository-intake archiveren?"
                description="De intake verdwijnt uit de actieve informatielijst. Bestaande hiaten, handoffs en geschiedenis blijven beschikbaar."
                confirmLabel="Intake archiveren"
                cancelLabel="Intake behouden"
                onConfirm={archiveSelectedRepositoryIntake}
                buttonProps={{ variant: "outline", disabled: !selectedRepositoryIntake, "aria-label": "Geselecteerde repository-intake archiveren" }}
              >
                <Archive size={14} className="mr-2" />Intake archiveren
              </ConfirmActionButton>
            }
            note="Primaire acties maken of vernieuwen repositorykennis. Kopiëren en downloaden leveren controleerbare uitvoer; archiveren staat apart omdat het de geselecteerde informatie verbergt."
          />
          {!intakeRawInput.trim() || !selectedRepositoryIntake ? (
            <div className="rounded-lg border bg-muted/20 p-3 text-sm text-muted-foreground">
              {!intakeRawInput.trim()
                ? "Plak een bestandsboom, package-manifest of repositorysamenvatting om de analyse te starten. Een eerder bewaarde intake blijft bruikbaar voor status en planning."
                : "Bewaar de geanalyseerde intake voordat je ze kopieert, downloadt of archiveert."}
            </div>
          ) : null}

          {selectedRepositoryIntake ? (
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
              <div className="space-y-3">
                <div className="grid gap-3 md:grid-cols-4">
                  <div className="rounded-lg border bg-background p-3 text-sm"><p className="text-xs text-muted-foreground">Geïmporteerde regels</p><p className="text-2xl font-semibold">{selectedRepositoryIntake.parsedEntries.length}</p></div>
                  <div className="rounded-lg border bg-background p-3 text-sm"><p className="text-xs text-muted-foreground">Repositoryhiaten</p><p className="text-2xl font-semibold">{selectedRepositoryIntake.gaps.length}</p></div>
                  <div className="rounded-lg border bg-background p-3 text-sm"><p className="text-xs text-muted-foreground">Gekoppelde skills</p><p className="text-2xl font-semibold">{selectedRepositoryIntake.linkedSkillIds.length}</p></div>
                  <div className="rounded-lg border bg-background p-3 text-sm"><p className="text-xs text-muted-foreground">Zekerheid</p><p className="text-2xl font-semibold">{selectedRepositoryIntake.confidence}%</p></div>
                </div>
                <div className="rounded-lg border bg-background p-3 text-sm">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-semibold">Kwaliteit van de scannerinformatie</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Controleer of de geïmporteerde intake voldoende op een echte repositoryscan lijkt om er betrouwbaar een status uit af te leiden.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge>{scannerReadiness.score}%</Badge>
                      <Badge variant={scannerReadiness.score >= 84 ? "secondary" : "outline"}>{scannerReadiness.verdict}</Badge>
                    </div>
                  </div>
                  <div className="mt-3 grid gap-2 md:grid-cols-2">
                    {scannerReadiness.checks.map((check) => (
                      <div key={check.id} className="rounded-md border bg-muted/20 p-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-medium">{check.label}</p>
                          <Badge variant={check.passed ? "secondary" : "outline"}>{check.passed ? "in orde" : "meer informatie nodig"}</Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">{check.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-lg border bg-background p-3 text-sm">
                  <p className="font-semibold">Herkende stack en configuratie</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {[...selectedRepositoryIntake.detectedStack, ...selectedRepositoryIntake.detectedPackageManagers, ...selectedRepositoryIntake.detectedFrameworks].slice(0, 18).map((item) => <Badge key={item} variant="secondary">{item}</Badge>)}
                    {selectedRepositoryIntake.detectedDockerSetup.length ? <Badge variant="outline">Docker-informatie</Badge> : null}
                    {selectedRepositoryIntake.detectedDatabaseSetup.length ? <Badge variant="outline">Database-informatie</Badge> : null}
                    {selectedRepositoryIntake.detectedTestSetup.length ? <Badge variant="outline">Testinformatie</Badge> : null}
                    {selectedRepositoryIntake.detectedCiSetup.length ? <Badge variant="outline">CI-informatie</Badge> : null}
                  </div>
                </div>
                <div className="rounded-lg border bg-background p-3 text-sm">
                  <p className="font-semibold">Gekoppelde Codex-skills</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {selectedRepositoryIntake.linkedSkillIds.length ? getSkillNames(selectedRepositoryIntake.linkedSkillIds).map((name) => <Badge key={name}>{name}</Badge>) : <Badge variant="outline">Nog geen passende skill</Badge>}
                  </div>
                </div>
                <div className="rounded-lg border bg-background p-3 text-sm">
                  <p className="font-semibold">Vervolgstappen uit de analyse</p>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                    {recommendRepoBuilderActionsFromIntake(selectedRepositoryIntake).map((action) => <li key={action}>{action}</li>)}
                  </ul>
                </div>
              </div>
              <div className="space-y-3">
                <div className="rounded-lg border bg-background p-3 text-sm">
                  <p className="font-semibold">Betrouwbaarheidsgrens</p>
                  <p className="mt-1 text-muted-foreground">Geïmporteerde repository-informatie is geen bewijs van het live-bestandssysteem. Ze helpt bij de planning, maar telt pas na controle als actuele waarheid.</p>
                </div>
                <div className="space-y-2">
                  {selectedRepositoryIntake.gaps.slice(0, 5).map((gap) => (
                    <div key={gap.id} className="rounded-lg border bg-background p-3 text-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold">{gap.title}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{gap.description}</p>
                        </div>
                        <Badge variant={gap.severity === "blocking" ? "destructive" : "outline"}>{gap.severity}</Badge>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" disabled={!gap.canCreateExpansionBrief} onClick={() => createExpansionFromGap(selectedRepositoryIntake.id, gap.id)}>Uitbreidingsbrief maken</Button>
                        <Button size="sm" variant="outline" disabled={!gap.canCreateDeliveryPackage} onClick={() => createDeliveryFromGap(selectedRepositoryIntake.id, gap.id)}>Deliverypakket maken</Button>
                        <Button size="sm" variant="outline" onClick={() => createHandoffFromSource("repo-gap", gap.id)}>Codex-handoff maken</Button>
                        <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/skills?gapId=${gap.id}`)}>Bijbehorende skills instellen</Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed bg-background p-6 text-sm text-muted-foreground">
              Begin bij een bestaande repository hier: plak controleerbare informatie, bewaar de intake en vernieuw daarna de repositorystatus vóór je uitbreidingen of deliverypakketten maakt.
            </div>
          )}
        </CardContent>
      </Card>
      </RepoBuilderWorkflowSection>

      <div className={showRepoContext ? "space-y-6" : "hidden"}>
      <Card className="border-l-4 border-l-violet-500 bg-violet-50/40 dark:bg-violet-950/10">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><TerminalSquare size={18} /> Controle van handoffs</CardTitle>
          <CardDescription>Controleer de impact van een gegenereerde handoff vóór de uitvoering. Dit is een ProjectBrain-simulatie, geen live git-diff.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant="outline">{activeCodexHandoffs.length} handoffs</Badge>
          <Badge variant="outline">{activeHandoffReviews.length} impactcontroles</Badge>
          <Badge variant={activeHandoffReviews.some((review) => review.riskSummary.highestRisk === "high") ? "destructive" : "secondary"}>
            {activeHandoffReviews.filter((review) => review.riskSummary.highestRisk === "high").length} controles met hoog risico
          </Badge>
          <Badge variant="outline">{activeExecutionFeedback.length} feedbackitems</Badge>
          <Badge variant={activeExecutionFeedback.some((feedback) => feedback.evidenceStatus === "needs-review" || feedback.outcome === "failed") ? "destructive" : "secondary"}>
            {activeExecutionFeedback.filter((feedback) => feedback.evidenceStatus === "accepted").length} bewijsitems aanvaard
          </Badge>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>
            Handoffcontroles openen
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/execution-feedback`)}>
            Uitvoeringsfeedback openen
          </Button>
        </CardContent>
      </Card>

      <Card className="border-l-4 border-l-primary bg-primary/5">
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><GitBranch size={18} /> Repositorybouwer in de projectflow</CardTitle>
              <CardDescription className="mt-1 max-w-4xl">
                De repositorybouwer bewaakt de volledige lifecycle: eerst de algemene basis, daarna gerichte uitbreidingen vanuit goedgekeurde ontwerpdocumentatie en gecontroleerde context.
              </CardDescription>
            </div>
            <Badge className="w-fit text-sm">{readinessScore}% voorbereid</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-6">
            {blueprintReadinessChecks.map((check, index) => (
              <button key={check.label} type="button" onClick={() => navigate(check.route)} className="rounded-xl border bg-background p-3 text-left transition hover:border-primary/50">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-muted text-xs font-semibold">{index + 1}</span>
                  <Badge variant={check.passed ? "secondary" : "outline"}>{check.passed ? "klaar" : "nodig"}</Badge>
                </div>
                <p className="mt-3 text-sm font-semibold">{check.label}</p>
              </button>
            ))}
          </div>
          <div className="grid gap-3 lg:grid-cols-4">
            {[
              { title: "1. Repositorybasis", body: "Maak de repositorystructuur, AGENTS.md, README, validatiescripts, omgevingssjabloon en statusdocumentatie.", active: mode === "foundation" },
              { title: "2. Uitbreiden vanuit ontwerp", body: "Gebruik architectuur, featurespecificaties, API-contracten en de huidige staat om de volgende wijziging af te bakenen.", active: mode === "design-expansion" },
              { title: "3. Deliverypakket", body: "Vertaal de gekozen basis of uitbreiding naar een bestandsmanifest, validatieplan en Codex-klare prompt.", active: Boolean(selectedDeliveryPackage) },
              { title: "4. Werkplan", body: "Orden deliverypakketten tot een kleine roadmap die Codex zonder contextverlies kan uitvoeren.", active: Boolean(selectedWorkPlan) },
            ].map((step) => (
              <div key={step.title} className={`rounded-xl border p-4 ${step.active ? "border-primary bg-primary/5" : "bg-background"}`}>
                <p className="font-semibold">{step.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{step.body}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      </div>

      <div className={isRepoSectionOpen("foundation-blueprint") || isRepoSectionOpen("expansion-briefs") ? "grid gap-4" : "hidden"}>
        <Card id="foundation-blueprint">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Layers3 size={18} /> Repository opbouwen of uitbreiden</CardTitle>
            <CardDescription>Kies een basisopzet of baken één gerichte uitbreiding af vanuit de ontwerpdocumentatie.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-4">
              {(Object.keys(modeLabel) as RepoBuilderMode[]).map((item) => (
                <button key={item} type="button" onClick={() => setMode(item)} className={`rounded-xl border p-3 text-left text-sm transition hover:border-primary/50 ${mode === item ? "border-primary bg-primary/5" : "bg-background"}`}>
                  <p className="font-semibold">{modeLabel[item]}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item === "foundation" ? "Eerste repositoryopzet" : item === "design-expansion" ? "Vanuit ontwerpdocumentatie" : item === "feature-expansion" ? "Afgebakend featuregebied" : "QA- en validatielaag"}
                  </p>
                  <p className="mt-3 rounded-md border bg-muted/20 p-2 text-xs leading-5 text-muted-foreground">
                    {modeExample[item]}
                  </p>
                </button>
              ))}
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <label className="space-y-2 text-sm font-medium">
                Doelgebied
                <Input value={targetArea} onChange={(event) => setTargetArea(event.target.value)} placeholder={effectiveTargetArea} />
              </label>
              <label className="space-y-2 text-sm font-medium">
                Doel van de uitbreiding
                <Input value={objective} onChange={(event) => setObjective(event.target.value)} placeholder="Wat moet deze repository-uitbreiding opleveren?" />
              </label>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-semibold">Ontwerpdocumentatie voor deze uitbreiding</p>
              <div className="grid gap-2 md:grid-cols-2">
                {designDocs.length ? designDocs.map((doc) => {
                  const selected = selectedDesignDocIds.includes(doc.id);
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setSelectedDocIds((current) => current.includes(doc.id) ? current.filter((id) => id !== doc.id) : [...current, doc.id])}
                      className={`rounded-lg border p-3 text-left text-sm transition hover:border-primary/50 ${selected ? "border-primary bg-primary/5" : "bg-background"}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold">{doc.title}</p>
                        <Badge variant={selected ? "secondary" : "outline"}>{selected ? "geselecteerd" : doc.status}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{doc.kind} | {doc.approvalState}</p>
                    </button>
                  );
                }) : (
                  <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground md:col-span-2">
                    Nog geen ontwerpdocumentatie. Maak of keur eerst architectuurdocumentatie, featurespecificaties of een rapport van de huidige staat goed.
                  </div>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={mode === "foundation" ? generateFoundation : generateExpansion}>
                <Sparkles size={14} className="mr-2" />{mode === "foundation" ? "Repositorybasis genereren" : "Uitbreiding uit selectie maken"}
              </Button>
              <Button variant="outline" onClick={() => navigate(`/projects/${project.id}/documentation`)}><FileText size={14} className="mr-2" />Ontwerpdocumentatie openen</Button>
              <Button variant="outline" onClick={() => navigate(`/projects/${project.id}/execution`)}><Rocket size={14} className="mr-2" />Uitvoering openen</Button>
              <Button variant="outline" onClick={() => generateDeliveryPackage()}><PackageCheck size={14} className="mr-2" />Codex-pakket maken</Button>
            </div>
          </CardContent>
        </Card>

        <Card className={showRepoContext ? undefined : "hidden"}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ShieldCheck size={18} /> Veiligheidsgrenzen</CardTitle>
            <CardDescription>De afspraken die de repositoryflow controleerbaar houden.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="rounded-lg border bg-muted/20 p-3">De repositorybasis bepaalt het contract; uitbreidingsbrieven wijzigen dat contract in kleine, afgebakende stappen.</div>
            <div className="rounded-lg border bg-muted/20 p-3">Ontwerpdocumentatie vormt de brug tussen productintentie en implementatie op bestandsniveau.</div>
            <div className="rounded-lg border bg-muted/20 p-3">Open reviewitems blijven zichtbaar als context, maar alleen goedgekeurde invoer mag de uitvoering sturen.</div>
            <div className="rounded-lg border bg-muted/20 p-3">Elke Codex-handoff bevat gewijzigde bestanden, validatiecommando's, risico's en rollbacknotities.</div>
            <div className="rounded-lg border bg-muted/20 p-3">Het deliverypakket is de uiteindelijke overdrachtsgrens voor één controleerbare repositorypass.</div>
          </CardContent>
        </Card>
      </div>

      <div className={isRepoSectionOpen("foundation-blueprint") || isRepoSectionOpen("expansion-briefs") ? "grid gap-4" : "hidden"}>
        <Card className={isRepoSectionOpen("foundation-blueprint") ? undefined : "hidden"}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><FolderTree size={18} /> Repositorybasis</CardTitle>
            <CardDescription>Algemene opzet met structuur, documentatie, validatie en instructies voor AI-agents.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!selectedBlueprint ? (
              <div className="rounded-xl border border-dashed p-8 text-center">
                <FolderTree size={34} className="mx-auto text-muted-foreground" />
                <h2 className="mt-3 font-semibold">Nog geen repositorybasis</h2>
                <p className="mt-1 text-sm text-muted-foreground">Maak eerst een heldere basis voordat je specifieke uitbreidingen plant.</p>
                <Button className="mt-4" onClick={generateFoundation}><Sparkles size={14} className="mr-2" />Repositorybasis genereren</Button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{selectedBlueprint.title}</p>
                    <p className="text-sm text-muted-foreground">{selectedBlueprint.artifacts.length} artifacts | {selectedBlueprint.implementationSlices.length} slices | {selectedBlueprint.status}</p>
                  </div>
                  <ActionGroup
                    className="w-full lg:w-auto"
                    secondary={
                      <>
                        <Button size="sm" variant="outline" onClick={copyBlueprint} aria-label={`${selectedBlueprint.title} kopiëren`}>
                          <ClipboardCopy size={14} className="mr-2" />Kopiëren
                        </Button>
                        <Button size="sm" variant="outline" onClick={downloadBlueprint} aria-label={`${selectedBlueprint.title} downloaden`}>
                          <Download size={14} className="mr-2" />Downloaden
                        </Button>
                      </>
                    }
                    danger={
                      <ConfirmActionButton
                        title="Deze repositorybasis archiveren?"
                        description="De basis verdwijnt uit de actieve lijst. Bestaande handoffs, geschiedenis en geëxporteerde bestanden blijven beschikbaar."
                        confirmLabel="Basis archiveren"
                        cancelLabel="Basis behouden"
                        onConfirm={archiveBlueprint}
                        buttonProps={{ size: "sm", variant: "outline", "aria-label": `${selectedBlueprint.title} archiveren` }}
                      >
                        <Archive size={14} className="mr-2" />Archiveren
                      </ConfirmActionButton>
                    }
                  />
                </div>
                <div className="space-y-2">
                  {selectedBlueprint.artifacts.slice(0, 7).map((artifact) => (
                    <div key={artifact.id} className="rounded-lg border bg-background p-3 text-sm">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-mono font-semibold">{artifact.path}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{artifact.purpose}</p>
                        </div>
                        <Badge variant={artifactStatusVariant(artifact.status)}>{artifact.status}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card id="expansion-briefs" className={isRepoSectionOpen("expansion-briefs") ? undefined : "hidden"}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Boxes size={18} /> Uitbreidingsbrieven</CardTitle>
            <CardDescription>Afgebakende repository-uitbreidingen vanuit ontwerpdocumentatie, bronnen en gecontroleerde context.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!selectedBrief ? (
              <div className="rounded-xl border border-dashed p-8 text-center">
                <Layers3 size={34} className="mx-auto text-muted-foreground" />
                <h2 className="mt-3 font-semibold">Nog geen uitbreidingsbrief</h2>
                <p className="mt-1 text-sm text-muted-foreground">Maak er één voor een ontwerpdocument, featuregebied of validatielaag.</p>
                <Button className="mt-4" onClick={generateExpansion}><Sparkles size={14} className="mr-2" />Eerste uitbreidingsbrief maken</Button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{selectedBrief.title}</p>
                    <p className="text-sm text-muted-foreground">{modeLabel[selectedBrief.expansionType]} | {selectedBrief.repositoryChanges.length} repo changes | {selectedBrief.status}</p>
                  </div>
                  <ActionGroup
                    className="w-full lg:w-auto"
                    secondary={
                      <>
                        <Button size="sm" variant="outline" onClick={copyExpansion} aria-label={`${selectedBrief.title} kopiëren`}>
                          <ClipboardCopy size={14} className="mr-2" />Kopiëren
                        </Button>
                        <Button size="sm" variant="outline" onClick={downloadExpansion} aria-label={`${selectedBrief.title} downloaden`}>
                          <Download size={14} className="mr-2" />Downloaden
                        </Button>
                      </>
                    }
                    danger={
                      <ConfirmActionButton
                        title="Deze uitbreidingsbrief archiveren?"
                        description="De brief verdwijnt uit de actieve lijst. Bestaande deliverypakketten, handoffs en geschiedenis blijven beschikbaar."
                        confirmLabel="Brief archiveren"
                        cancelLabel="Brief behouden"
                        onConfirm={archiveExpansion}
                        buttonProps={{ size: "sm", variant: "outline", "aria-label": `${selectedBrief.title} archiveren` }}
                      >
                        <Archive size={14} className="mr-2" />Archiveren
                      </ConfirmActionButton>
                    }
                  />
                </div>
                <div className="space-y-2">
                  {selectedBrief.repositoryChanges.map((change) => (
                    <div key={change.id} className="rounded-lg border bg-background p-3 text-sm">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-mono font-semibold">{change.path}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{change.rationale}</p>
                        </div>
                        <Badge variant="outline">{change.action}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Card id="delivery-package" className={isRepoSectionOpen("delivery-package") ? undefined : "hidden"}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><PackageCheck size={18} /> Repository-deliverypakket</CardTitle>
          <CardDescription>De laatste brug van repositoryplanning naar één uitvoerbare Codex-pass.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!selectedDeliveryPackage ? (
            <div className="rounded-xl border border-dashed p-8 text-center">
              <PackageCheck size={34} className="mx-auto text-muted-foreground" />
              <h2 className="mt-3 font-semibold">Nog geen deliverypakket</h2>
              <p className="mt-1 text-sm text-muted-foreground">Maak dit nadat de repositorybasis of uitbreidingsbrief klaar is. Het wordt de concrete uitvoeringsgrens.</p>
              <Button className="mt-4" onClick={() => generateDeliveryPackage()}><Sparkles size={14} className="mr-2" />Deliverypakket genereren</Button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">{selectedDeliveryPackage.title}</p>
                  <p className="text-sm text-muted-foreground">{selectedDeliveryPackage.packageType} | {selectedDeliveryPackage.fileManifest.length} files | {selectedDeliveryPackage.status}</p>
                </div>
                <ActionGroup
                  className="w-full lg:w-auto"
                  primary={
                    <Button size="sm" variant="outline" onClick={() => createHandoffFromSource("delivery-package", selectedDeliveryPackage.id)} aria-label={`Codex-handoff maken vanuit ${selectedDeliveryPackage.title}`}>
                      <TerminalSquare size={14} className="mr-2" />Codex-handoff maken
                    </Button>
                  }
                  secondary={
                    <>
                      <Button size="sm" variant="outline" onClick={copyDeliveryPackage} aria-label={`${selectedDeliveryPackage.title} kopiëren`}>
                        <ClipboardCopy size={14} className="mr-2" />Kopiëren
                      </Button>
                      <Button size="sm" variant="outline" onClick={downloadDeliveryPackage} aria-label={`${selectedDeliveryPackage.title} downloaden`}>
                        <Download size={14} className="mr-2" />Downloaden
                      </Button>
                    </>
                  }
                  danger={
                    <ConfirmActionButton
                      title="Dit deliverypakket archiveren?"
                      description="Het pakket verdwijnt uit de actieve lijst. Bestaande handoffs, sessiepakketten en geschiedenis blijven beschikbaar."
                      confirmLabel="Pakket archiveren"
                      cancelLabel="Pakket behouden"
                      onConfirm={archiveDeliveryPackage}
                      buttonProps={{ size: "sm", variant: "outline", "aria-label": `${selectedDeliveryPackage.title} archiveren` }}
                    >
                      <Archive size={14} className="mr-2" />Archiveren
                    </ConfirmActionButton>
                  }
                />
              </div>
              <div className="grid gap-2 md:grid-cols-2">
                {selectedDeliveryPackage.fileManifest.slice(0, 8).map((file) => (
                  <div key={file.id} className="rounded-lg border bg-background p-3 text-sm">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-mono font-semibold">{file.path}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{file.purpose}</p>
                      </div>
                      <Badge variant="outline">{file.changeType}</Badge>
                    </div>
                  </div>
                ))}
              </div>
              <div className="rounded-lg border bg-muted/20 p-3 text-sm">
                <p className="font-semibold">Validatieplan</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                  {selectedDeliveryPackage.validationCommands.slice(0, 5).map((command) => <li key={command}><code>{command}</code></li>)}
                </ul>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card id="work-plan" className={isRepoSectionOpen("work-plan") ? undefined : "hidden"}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ListChecks size={18} /> Repositorywerkplan</CardTitle>
          <CardDescription>Orden deliverypakketten en uitbreidingen tot de eerstvolgende uitvoerbare repositorypassen.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!selectedWorkPlan ? (
            <div className="rounded-xl border border-dashed p-8 text-center">
              <ListChecks size={34} className="mx-auto text-muted-foreground" />
              <h2 className="mt-3 font-semibold">Nog geen repositorywerkplan</h2>
              <p className="mt-1 text-sm text-muted-foreground">Maak dit zodra er een basis, uitbreidingsbrief of deliverypakket is. Het bepaalt de volgorde voor de volgende repositorypassen.</p>
              <Button className="mt-4" onClick={generateWorkPlan}><Sparkles size={14} className="mr-2" />Werkplan genereren</Button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">{selectedWorkPlan.title}</p>
                  <p className="text-sm text-muted-foreground">{selectedWorkPlan.scope} | {selectedWorkPlan.roadmapItems.length} roadmap items | {selectedWorkPlan.status}</p>
                </div>
                <ActionGroup
                  className="w-full lg:w-auto"
                  primary={
                    <Button size="sm" variant="outline" onClick={() => createHandoffFromSource("work-plan", selectedWorkPlan.id)} aria-label={`Handoff maken vanuit ${selectedWorkPlan.title}`}>
                      <TerminalSquare size={14} className="mr-2" />Handoff vanuit werkplan maken
                    </Button>
                  }
                  secondary={
                    <>
                      <Button size="sm" variant="outline" onClick={copyWorkPlan} aria-label={`${selectedWorkPlan.title} kopiëren`}>
                        <ClipboardCopy size={14} className="mr-2" />Kopiëren
                      </Button>
                      <Button size="sm" variant="outline" onClick={downloadWorkPlan} aria-label={`${selectedWorkPlan.title} downloaden`}>
                        <Download size={14} className="mr-2" />Downloaden
                      </Button>
                    </>
                  }
                  danger={
                    <ConfirmActionButton
                      title="Dit repositorywerkplan archiveren?"
                      description="Het werkplan verdwijnt uit de actieve lijst. Bestaande deliverypakketten, handoffs en geschiedenis blijven beschikbaar."
                      confirmLabel="Werkplan archiveren"
                      cancelLabel="Werkplan behouden"
                      onConfirm={archiveWorkPlan}
                      buttonProps={{ size: "sm", variant: "outline", "aria-label": `${selectedWorkPlan.title} archiveren` }}
                    >
                      <Archive size={14} className="mr-2" />Archiveren
                    </ConfirmActionButton>
                  }
                />
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                {selectedWorkPlan.roadmapItems.slice(0, 8).map((item) => (
                  <div key={item.id} className="rounded-lg border bg-background p-3 text-sm">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{item.title}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{item.phase} | {item.targetArea}</p>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant="outline">{item.priority}</Badge>
                        <Badge variant={item.status === "ready" ? "secondary" : item.status === "blocked" ? "destructive" : "outline"}>{item.status}</Badge>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1">
                      {item.filePaths.slice(0, 4).map((file) => <Badge key={file} variant="outline" className="font-mono text-[10px]">{file}</Badge>)}
                    </div>
                  </div>
                ))}
              </div>
              <div className="rounded-lg border bg-muted/20 p-3 text-sm">
                <p className="font-semibold">Aanbevolen volgende handoff</p>
                <p className="mt-1 text-muted-foreground">{selectedWorkPlan.recommendedNextPackageId ?? "Maak eerst een deliverypakket gereed voordat je de volgende repositorypass uitvoert."}</p>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card id="repo-state-snapshot" className={isRepoSectionOpen("repo-state-snapshot") ? undefined : "hidden"}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><GitBranch size={18} /> Repositorystatus</CardTitle>
          <CardDescription>Een afgeleide inventaris van bekende en geplande bestanden, geraakte gebieden, hiaten en veilige vervolgstappen.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!selectedRepoStateSnapshot ? (
            <div className="rounded-xl border border-dashed p-8 text-center">
              <GitBranch size={34} className="mx-auto text-muted-foreground" />
              <h2 className="mt-3 font-semibold">Nog geen repositorystatus</h2>
              <p className="mt-1 text-sm text-muted-foreground">Vernieuw de status na een basis, uitbreidingsbrief, pakket of werkplan, zodat Codex een realistische repositorykaart krijgt.</p>
              <Button className="mt-4" onClick={generateStateSnapshot}><Sparkles size={14} className="mr-2" />Repositorystatus vernieuwen</Button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">{selectedRepoStateSnapshot.title}</p>
                  <p className="text-sm text-muted-foreground">{selectedRepoStateSnapshot.plannedFiles.length} bestanden · {selectedRepoStateSnapshot.knownDirectories.length} mappen · {selectedRepoStateSnapshot.gaps.length} open hiaten</p>
                </div>
                <ActionGroup
                  className="w-full lg:w-auto"
                  primary={
                    <>
                      <Button size="sm" variant="outline" onClick={generateStateSnapshot} aria-label="Repositorystatus vernieuwen">
                        <RefreshCw size={14} className="mr-2" />Vernieuwen
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => createHandoffFromSource("repo-state-snapshot", selectedRepoStateSnapshot.id)} aria-label={`Handoff maken vanuit ${selectedRepoStateSnapshot.title}`}>
                        <TerminalSquare size={14} className="mr-2" />Handoff vanuit status maken
                      </Button>
                    </>
                  }
                  secondary={
                    <>
                      <Button size="sm" variant="outline" onClick={copyStateSnapshot} aria-label={`${selectedRepoStateSnapshot.title} kopiëren`}>
                        <ClipboardCopy size={14} className="mr-2" />Kopiëren
                      </Button>
                      <Button size="sm" variant="outline" onClick={downloadStateSnapshot} aria-label={`${selectedRepoStateSnapshot.title} downloaden`}>
                        <Download size={14} className="mr-2" />Downloaden
                      </Button>
                    </>
                  }
                  danger={
                    <ConfirmActionButton
                      title="Deze repositorystatus archiveren?"
                      description="De status verdwijnt uit de actieve lijst. Bestaande handoffs, pakketten en geschiedenis blijven beschikbaar."
                      confirmLabel="Status archiveren"
                      cancelLabel="Status behouden"
                      onConfirm={archiveStateSnapshot}
                      buttonProps={{ size: "sm", variant: "outline", "aria-label": `${selectedRepoStateSnapshot.title} archiveren` }}
                    >
                      <Archive size={14} className="mr-2" />Archiveren
                    </ConfirmActionButton>
                  }
                />
              </div>
              <div className="rounded-lg border bg-amber-50/60 p-3 text-sm dark:bg-amber-950/10">
                <p className="font-semibold">Betrouwbaarheidsgrens</p>
                <p className="mt-1 text-muted-foreground">
                  Geïmporteerde informatie en gegenereerde statusbeelden zijn geen live-bestandssysteem. Gebruik dit als planningskaart totdat een mens of runtimecontrole de repository heeft geverifieerd.
                </p>
              </div>
              <div className="grid gap-3 lg:grid-cols-3">
                <div className="rounded-lg border bg-background p-3 text-sm">
                  <p className="font-semibold">Bekende mappen</p>
                  <p className="mt-1 text-2xl font-semibold">{selectedRepoStateSnapshot.knownDirectories.length}</p>
                  <p className="text-xs text-muted-foreground">Afgeleid uit de repositorybasis, deliverypakketten en werkplannen.</p>
                </div>
                <div className="rounded-lg border bg-background p-3 text-sm">
                  <p className="font-semibold">Geplande bestanden</p>
                  <p className="mt-1 text-2xl font-semibold">{selectedRepoStateSnapshot.plannedFiles.length}</p>
                  <p className="text-xs text-muted-foreground">Doelkaart voor de opbouw, geen bewijs van de schijfstatus.</p>
                </div>
                <div className="rounded-lg border bg-background p-3 text-sm">
                  <p className="font-semibold">Open hiaten</p>
                  <p className="mt-1 text-2xl font-semibold">{selectedRepoStateSnapshot.gaps.length}</p>
                  <p className="text-xs text-muted-foreground">Ontbrekende grenzen voor planning of validatie.</p>
                </div>
              </div>
              <div className="space-y-2">
                {selectedRepoStateSnapshot.gaps.slice(0, 5).map((gap) => (
                  <div key={gap.id} className="rounded-lg border bg-background p-3 text-sm">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{gap.title}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{gap.recommendation}</p>
                      </div>
                      <Badge variant={gap.severity === "blocking" ? "destructive" : "outline"}>{gap.severity}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <div className={isRepoSectionOpen("active-codex-handoff") ? "grid gap-4 lg:grid-cols-2" : "hidden"}>
        <Card id="active-codex-handoff">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><FileCode2 size={18} /> Actieve Codex-handoff</CardTitle>
            <CardDescription>Kopieer de geselecteerde repositoryplanning rechtstreeks naar een bouwsessie.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={!selectedBlueprint} onClick={() => selectedBlueprint && copyText(selectedBlueprint.codexHandoff, "Handoff van repositorybasis gekopieerd", `Handoff van repositorybasis: ${selectedBlueprint.title}`)}><TerminalSquare size={14} className="mr-2" />Basishandoff kopiëren</Button>
              <Button size="sm" variant="outline" disabled={!selectedBrief} onClick={() => selectedBrief && copyText(selectedBrief.codexHandoff, "Uitbreidingshandoff gekopieerd", `Uitbreidingshandoff: ${selectedBrief.title}`)}><TerminalSquare size={14} className="mr-2" />Uitbreidingshandoff kopiëren</Button>
              <Button size="sm" variant="outline" disabled={!selectedDeliveryPackage} onClick={() => selectedDeliveryPackage && copyText(selectedDeliveryPackage.codexPrompt, "Prompt van deliverypakket gekopieerd", `Prompt van deliverypakket: ${selectedDeliveryPackage.title}`)}><PackageCheck size={14} className="mr-2" />Pakketprompt kopiëren</Button>
              <Button size="sm" variant="outline" disabled={!selectedDeliveryPackage} onClick={() => selectedDeliveryPackage && createHandoffFromSource("delivery-package", selectedDeliveryPackage.id)}><TerminalSquare size={14} className="mr-2" />Codex-handoff maken</Button>
              <Button size="sm" variant="outline" disabled={!selectedWorkPlan} onClick={() => selectedWorkPlan && copyText(selectedWorkPlan.codexBatchPlan.join("\n"), "Repositorywerkplan gekopieerd", `Werkplanbatch: ${selectedWorkPlan.title}`)}><ListChecks size={14} className="mr-2" />Werkplan kopiëren</Button>
            </div>
            {!selectedBlueprint && !selectedBrief && !selectedDeliveryPackage && !selectedWorkPlan ? (
              <div className="rounded-lg border bg-muted/20 p-3 text-sm text-muted-foreground">
                Maak eerst een repositorybasis, uitbreidingsbrief, deliverypakket of werkplan. Daarna verschijnt hier de kopieerbare invoer voor de volgende Codex-sessie.
              </div>
            ) : null}
            <Textarea readOnly value={selectedDeliveryPackage?.codexPrompt ?? (selectedWorkPlan ? selectedWorkPlan.codexBatchPlan.join("\n") : undefined) ?? selectedBrief?.codexHandoff ?? selectedBlueprint?.codexHandoff ?? "Maak eerst een repositorybasis, uitbreidingsbrief, deliverypakket of werkplan."} className="min-h-64 font-mono text-xs" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline">Voorbeeldbron: {preview ? previewSource : selectedArtifactPreview.source}</Badge>
                </div>
                <CardTitle className="mt-2">Markdownvoorbeeld</CardTitle>
                <CardDescription>Voorbeeld van het geselecteerde of laatst gekopieerde repositoryartefact.</CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={resetPreviewToSelectedArtifact}>
                <RefreshCw size={14} className="mr-2" />
                Terug naar selectie
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
              {preview || selectedArtifactPreview.text}
            </pre>
          </CardContent>
        </Card>
      </div>

      <Card className={showRepoContext ? undefined : "hidden"}>
        <CardHeader>
          <CardTitle>Gekoppelde projectcontext</CardTitle>
          <CardDescription>Deze repositoryplanning gebruikt informatie uit de rest van ProjectBrain.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2 text-sm">
          <Badge variant="outline">{acceptedReviewItems.length} aanvaarde reviewitems</Badge>
          <Badge variant="outline">{designDocs.length} ontwerpdocumenten</Badge>
          <Badge variant="outline">{sourceCount} bewaarde bronnen</Badge>
          <Badge variant="outline">{contextPackCount} contextpakketten</Badge>
          <Badge variant="outline">{activeBlueprints.length} basisplannen</Badge>
          <Badge variant="outline">{activeExpansionBriefs.length} uitbreidingsbrieven</Badge>
          <Badge variant="outline">{activeDeliveryPackages.length} deliverypakketten</Badge>
          <Badge variant="outline">{activeWorkPlans.length} werkplannen</Badge>
          <Badge variant="outline">{activeCodexHandoffs.length} Codex handoffs</Badge>
          <Badge variant="outline">{activeHandoffReviews.length} impactcontroles</Badge>
          <Link to={`/projects/${project.id}/history`} className="text-sm font-medium text-primary hover:underline">Geschiedenis openen</Link>
        </CardContent>
      </Card>
    </div>
  );
};

export default RepoBuilder;
